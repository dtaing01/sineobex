import { z } from '@hono/zod-openapi';
import { BODY_SCHEMAS, type BagBody, type SettingsBody } from '@sineobex/presets';
import type { TeamScope } from '../auth/context.ts';
import type { Tx } from '../db/database.ts';
import { conflict, invalid, notFound } from '../lib/errors.ts';
import { Uuid } from '../routes/schemas.ts';
import { lockTeamWrites } from '../sync/locks.ts';
import { ensureLocation } from './movements.ts';
import { openAlertsShown } from './alerts.ts';

/**
 * Where a team's stock is kept, as the portal's Inventory page lists it (phase 6 design 4.1, 5.2, 7):
 * team stock and every bag preset, with its owner, whether it was set up, whether it is due a recount,
 * how many items it lists and how many of its open alerts the caller is shown on the portal. A bag's
 * location ID is its preset's ID; team stock's is the server's, made at the team's first movement,
 * so until then it has none. Every read and write names the team in its own SQL (D146).
 *
 * The helpers below are the inventory routes' shared reads: a team's bags, items and settings as
 * their current versions say, and a location named by a route.
 */

// ------------------------------------------------------------------------------------------------
// The team's presets, as the inventory routes read them
// ------------------------------------------------------------------------------------------------

export interface TeamBag {
  id: string;
  name: string;
  state: 'active' | 'archived';
  /** The bag's minimums, or none when its body does not parse (a minimum is then no rule to guess). */
  minimums: BagBody['minimums'];
}

/** The team's bag presets, active and archived, by ID. */
export async function teamBags(tx: Tx, teamId: string): Promise<Map<string, TeamBag>> {
  const rows = await tx<{ id: string; name: string; state: 'active' | 'archived'; body: unknown }[]>`
    select p.id, p.name, p.state, v.body from sineobex.team_presets p
    join sineobex.team_preset_versions v
      on v.team_id = p.team_id and v.preset_id = p.id and v.version = p.current_version
    where p.team_id = ${teamId} and p.kind = 'bag'`;
  return new Map(
    rows.map((r) => {
      const parsed = BODY_SCHEMAS.bag.safeParse(r.body);
      return [
        r.id,
        { id: r.id, name: r.name, state: r.state, minimums: parsed.success ? parsed.data.minimums : [] },
      ];
    }),
  );
}

export interface TeamItem {
  id: string;
  name: string;
  state: 'active' | 'archived';
  unit: string | null;
}

/** The team's item presets, by ID; [ids] narrows the read. */
export async function teamItems(
  tx: Tx,
  teamId: string,
  ids?: readonly string[],
): Promise<Map<string, TeamItem>> {
  if (ids && ids.length === 0) return new Map();
  const rows = await tx<{ id: string; name: string; state: 'active' | 'archived'; body: unknown }[]>`
    select p.id, p.name, p.state, v.body from sineobex.team_presets p
    join sineobex.team_preset_versions v
      on v.team_id = p.team_id and v.preset_id = p.id and v.version = p.current_version
    where p.team_id = ${teamId} and p.kind = 'item'
      ${ids ? tx`and p.id = any (${[...ids]}::uuid[])` : tx``}`;
  return new Map(
    rows.map((r) => {
      const parsed = BODY_SCHEMAS.item.safeParse(r.body);
      return [
        r.id,
        { id: r.id, name: r.name, state: r.state, unit: parsed.success ? parsed.data.unit : null },
      ];
    }),
  );
}

/** What the inventory routes read of the team's settings; a team without the preset holds neither. */
export interface InventorySettings {
  bagMinimumsOn: boolean;
  recountDays: number | null;
}

export async function inventorySettings(tx: Tx, teamId: string): Promise<InventorySettings> {
  const [row] = await tx<{ body: unknown }[]>`
    select v.body from sineobex.team_presets p
    join sineobex.team_preset_versions v
      on v.team_id = p.team_id and v.preset_id = p.id and v.version = p.current_version
    where p.team_id = ${teamId} and p.kind = 'settings'`;
  const parsed = row ? BODY_SCHEMAS.settings.safeParse(row.body) : null;
  if (!parsed?.success) return { bagMinimumsOn: false, recountDays: null };
  const body: SettingsBody = parsed.data;
  return { bagMinimumsOn: body.bagMinimumsOn, recountDays: body.recountDays ?? null };
}

/** A bag's current minimum for an item while minimums are on (5.2), else null. */
export function minimumOf(
  settings: InventorySettings,
  bag: TeamBag | undefined,
  itemId: string,
): number | null {
  if (!settings.bagMinimumsOn || !bag) return null;
  const wanted = itemId.toLowerCase();
  return bag.minimums.find((m) => m.itemId.toLowerCase() === wanted)?.min ?? null;
}

// ------------------------------------------------------------------------------------------------
// Locations
// ------------------------------------------------------------------------------------------------

export interface LocationRow {
  id: string;
  kind: 'bag' | 'team_stock';
  bagId: string | null;
  ownerUserId: string | null;
}

/** The team's stock location rows. */
export async function locationRows(tx: Tx, teamId: string): Promise<LocationRow[]> {
  return tx<LocationRow[]>`
    select id, kind, bag_id, owner_user_id from sineobex.stock_locations where team_id = ${teamId}`;
}

/**
 * The location a route names by its ID: a location row of the team, or a bag of the team whose
 * location is not made yet (its ID is its preset's). Null when the team holds neither.
 */
export async function namedLocation(
  tx: Tx,
  teamId: string,
  id: string,
): Promise<{ locationId: string | null; kind: 'bag' | 'team_stock'; bagId: string | null } | null> {
  const wanted = id.toLowerCase();
  const [row] = await tx<LocationRow[]>`
    select id, kind, bag_id, owner_user_id from sineobex.stock_locations
    where team_id = ${teamId} and id = ${wanted}`;
  if (row) return { locationId: row.id, kind: row.kind, bagId: row.bagId };
  const [bag] = await tx<{ id: string }[]>`
    select id from sineobex.team_presets where team_id = ${teamId} and id = ${wanted} and kind = 'bag'`;
  return bag ? { locationId: null, kind: 'bag', bagId: bag.id } : null;
}

export const UserRef = z.object({ userId: Uuid, displayName: z.string() }).openapi('InventoryUserRef');

export const InventoryLocation = z
  .object({
    id: Uuid.nullable().openapi({
      description:
        'The location’s ID: a bag’s is its preset’s. Null for team stock until its first movement makes it; it holds nothing until then, and a count names it by null',
    }),
    kind: z.enum(['team_stock', 'bag']),
    bagId: Uuid.nullable(),
    name: z.string().nullable().openapi({ description: 'The bag’s name now; null for team stock' }),
    state: z
      .enum(['active', 'archived'])
      .nullable()
      .openapi({ description: 'The bag preset’s; null for team stock' }),
    // A union, not UserRef.nullable(), which for a registered schema drops the null (outings.ts).
    owner: z.union([UserRef, z.null()]).openapi({
      description: 'Who carries the bag themselves (PRD main 474); null for none, and for team stock',
    }),
    setUp: z.boolean().openapi({ description: 'A set-up count was recorded here' }),
    recountDue: z.boolean().openapi({
      description:
        'The team’s recountDays is set and the last set-up count or correction here is older than it (design 5.2)',
    }),
    itemCount: z.number().int().nonnegative().openapi({ description: 'The items it lists (carries)' }),
    openAlerts: z.number().int().nonnegative().openapi({
      description:
        'Its open stock alerts the caller is shown on the portal now (design 5.6): none while they are on a run',
    }),
  })
  .openapi('InventoryLocation');
export type InventoryLocationValue = z.infer<typeof InventoryLocation>;

export const InventoryLocations = z
  .object({
    locations: z.array(InventoryLocation).openapi({ description: 'Team stock first, then the bags A–Z' }),
  })
  .openapi('InventoryLocations');

export const LocationParam = z.object({
  id: Uuid.openapi({
    param: { name: 'id', in: 'path' },
    description: 'A location’s ID; a bag’s is its preset’s',
  }),
});

export const SetBagOwner = z
  .object({
    id: Uuid.openapi({
      description:
        'The change’s ID, made once per form. An owner change stores none, so the same change sent again finds the owner already set and writes nothing',
    }),
    ownerUserId: Uuid.nullable().openapi({ description: 'A member of the team, or null for none' }),
  })
  .openapi('SetBagOwner');

/** A–Z as a person reads names, the same name in another case by code point, so the order is total. */
export const byName = (a: string, b: string) =>
  a.localeCompare(b, 'en', { sensitivity: 'base' }) || (a < b ? -1 : a > b ? 1 : 0);

const DAY_MS = 86_400_000;

/**
 * Each location of the team as the Inventory page lists it, as [scope] reads it now: team stock
 * first, then every bag preset A–Z by name, then ID. [only] narrows it to one location's row.
 */
export async function locationsAsListed(
  tx: Tx,
  scope: TeamScope,
  only?: { locationId: string | null; bagId: string | null },
): Promise<InventoryLocationValue[]> {
  const teamId = scope.team.teamId;
  const [bags, rows, settings] = await Promise.all([
    teamBags(tx, teamId),
    locationRows(tx, teamId),
    inventorySettings(tx, teamId),
  ]);
  const stats = await tx<{ locationId: string; setUp: boolean; lastCount: Date | null; itemCount: number }[]>`
    select l.id as location_id,
      exists (select 1 from sineobex.stock_movements m
              where m.team_id = l.team_id and m.location_id = l.id and m.reason = 'setup_count') as set_up,
      (select max(m.effective_at) from sineobex.stock_movements m
       where m.team_id = l.team_id and m.location_id = l.id and m.reason in ('setup_count', 'recount')) as last_count,
      (select count(*)::int from sineobex.stock_balances b
       where b.team_id = l.team_id and b.location_id = l.id and b.carried) as item_count
    from sineobex.stock_locations l where l.team_id = ${teamId}`;
  const statOf = new Map(stats.map((s) => [s.locationId, s]));
  const alerts = await openAlertsShown(tx, scope, 'portal');
  const shownAt = new Map<string, number>();
  for (const a of alerts.rows)
    if (a.shown === 'shown') shownAt.set(a.locationId, (shownAt.get(a.locationId) ?? 0) + 1);
  const owners = await userRefs(
    tx,
    rows.map((r) => r.ownerUserId),
  );
  const now = scope.deps.now().getTime();
  // PLAN-OPEN (BM-97): do teams require periodic recounts, and how often? A team setting, off; when
  // set, a location whose last set-up count or correction (a line that matched included) is older
  // than it is due. A location never set up is shown as not set up, not as due; nothing blocks, and
  // nothing of it reaches a phone.
  const due = (lastCount: Date | null) =>
    settings.recountDays !== null &&
    lastCount !== null &&
    lastCount.getTime() < now - settings.recountDays * DAY_MS;
  const view = (row: LocationRow | undefined, kind: 'bag' | 'team_stock', bagId: string | null) => {
    const s = row ? statOf.get(row.id) : undefined;
    const bag = bagId ? bags.get(bagId) : undefined;
    return {
      id: row?.id ?? (kind === 'bag' ? bagId : null),
      kind,
      bagId,
      name: bag?.name ?? null,
      state: bag?.state ?? null,
      owner: row?.ownerUserId ? (owners.get(row.ownerUserId) ?? null) : null,
      setUp: s?.setUp ?? false,
      recountDue: due(s?.lastCount ?? null),
      itemCount: s?.itemCount ?? 0,
      openAlerts: row ? (shownAt.get(row.id) ?? 0) : 0,
    } satisfies InventoryLocationValue;
  };
  const byBag = new Map(rows.filter((r) => r.kind === 'bag').map((r) => [r.bagId!, r]));
  const out: InventoryLocationValue[] = [];
  if (!only || only.bagId === null)
    out.push(
      view(
        rows.find((r) => r.kind === 'team_stock'),
        'team_stock',
        null,
      ),
    );
  const listed = [...bags.values()]
    .filter((b) => !only || b.id === only.bagId)
    .sort((a, b) => byName(a.name, b.name) || (a.id < b.id ? -1 : 1));
  for (const b of listed) out.push(view(byBag.get(b.id), 'bag', b.id));
  return out;
}

/** Display names now, by user ID. */
export async function userRefs(
  tx: Tx,
  ids: Iterable<string | null>,
): Promise<Map<string, { userId: string; displayName: string }>> {
  const wanted = [...new Set([...ids].filter((x): x is string => x !== null))];
  if (wanted.length === 0) return new Map();
  const rows = await tx<{ id: string; displayName: string }[]>`
    select id, display_name from sineobex.users where id = any (${wanted}::uuid[])`;
  return new Map(rows.map((r) => [r.id, { userId: r.id, displayName: r.displayName }]));
}

/** GET /v1/inventory/locations: inventory.view, which the route checked. Names no patient: no audit. */
export function listLocations(scope: TeamScope): Promise<{ locations: InventoryLocationValue[] }> {
  return scope.tx(async (tx) => ({ locations: await locationsAsListed(tx, scope) }));
}

/**
 * PATCH /v1/inventory/locations/{id}: gives a bag an owner, or takes it away. Team stock has none
 * (409 team_stock_fixed); the owner is an active member of the team (422 owner_not_member). A bag
 * with no location has no owner. The owner it already has, none for such a bag among them, writes
 * nothing and logs nothing, so a form sent again changes nothing; only a change of owner makes a
 * bag's location, after the team lock, as its first movement or outing would (4.1). This is the one
 * write of a location's row after it is made, and it changes only its owner.
 *
 * PLAN-OPEN (PL-29): who may give a bag an owner? team.manage_presets, the key that adds a bag in
 * phase 5 ("Admins can add bags", PRD main 474); the route checks it before it reads anything.
 */
export async function setBagOwner(
  scope: TeamScope,
  id: string,
  input: z.infer<typeof SetBagOwner>,
): Promise<InventoryLocationValue> {
  const teamId = scope.team.teamId;
  return scope.tx(async (tx, audit) => {
    await lockTeamWrites(tx, teamId);
    const named = await namedLocation(tx, teamId, id);
    if (!named) throw notFound('location');
    if (named.kind === 'team_stock')
      throw conflict('team_stock_fixed', 'Team stock stays with the team, so it has no owner.');
    const owner = input.ownerUserId?.toLowerCase() ?? null;
    if (owner !== null) {
      const [member] = await tx`
        select 1 from sineobex.team_memberships
        where team_id = ${teamId} and user_id = ${owner} and status = 'active'`;
      if (!member) throw invalid('owner_not_member', 'Choose someone on your team.');
    }
    const [before] =
      named.locationId === null
        ? []
        : await tx<{ ownerUserId: string | null }[]>`
            select owner_user_id from sineobex.stock_locations
            where team_id = ${teamId} and id = ${named.locationId}`;
    const previous = before?.ownerUserId ?? null;
    if (previous !== owner) {
      const locationId = await ensureLocation(tx, teamId, named.bagId);
      await tx`
        update sineobex.stock_locations set owner_user_id = ${owner}
        where team_id = ${teamId} and id = ${locationId}`;
      await audit({
        action: 'inventory.bag_owner_set',
        entity: 'stock_location',
        entityId: locationId,
        details: { locationId, ownerUserId: owner, previousOwnerUserId: previous },
      });
    }
    const [row] = await locationsAsListed(tx, scope, named);
    return row!;
  });
}

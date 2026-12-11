import { z } from '@hono/zod-openapi';
import type { TeamScope } from '../auth/context.ts';
import { Uuid } from '../routes/schemas.ts';
import { byName } from './locations.ts';
import { Outing, outingsWhere } from './outings.ts';

/**
 * The field bundle (phase 6 design 6.4, 7; D164): what a phone holds to choose, offline, where an
 * order's supplies come from. The team's outings whose service date is the server's UTC date or a day
 * either side, each with its lead, members and bags (Bags today shows those of the phone's own date
 * that the person is on, 8.1); the bags the caller owns; and for each bag either names, the items it
 * lists, each with whether it holds any. No number, neither a balance nor a minimum. Names no
 * patient, so nothing is logged. A phone reads it whole after each sync and keeps it whole.
 */

const DAY_MS = 86_400_000;

const FieldBundleItem = z
  .object({
    itemId: Uuid,
    inStock: z.boolean().openapi({ description: 'The bag holds one or more now' }),
  })
  .openapi('FieldBundleItem');

const FieldBundleBag = z
  .object({
    bagId: Uuid.openapi({ description: 'The bag preset, whose ID is its location’s' }),
    name: z.string().openapi({ description: 'The bag’s name now' }),
    state: z.enum(['active', 'archived']).openapi({ description: 'The bag preset’s' }),
    items: z.array(FieldBundleItem).openapi({
      description: 'The items it lists (carries), by item ID: one it no longer carries is not among them',
    }),
  })
  .openapi('FieldBundleBag');

export const FieldBundle = z
  .object({
    serverDate: z.string().openapi({
      description: 'The server’s UTC date: the outings are of it and of the day either side',
      example: '2026-10-20',
    }),
    outings: z.array(Outing).openapi({ description: 'By service date, then as they were made' }),
    ownBagIds: z.array(Uuid).openapi({
      description:
        'The active bags the caller owns, A–Z: each carried by its owner on a day no outing takes it (BM-101)',
    }),
    bags: z.array(FieldBundleBag).openapi({
      description: 'Each bag the outings or ownBagIds name, A–Z, with the items it lists',
    }),
  })
  .openapi('FieldBundle');
export type FieldBundleValue = z.infer<typeof FieldBundle>;

interface NamedBag {
  bagId: string;
  name: string;
  state: 'active' | 'archived';
}

/** GET /v1/inventory/field-bundle: encounters.chart or inventory.view, which the route checked. */
export function fieldBundle(scope: TeamScope): Promise<FieldBundleValue> {
  const teamId = scope.team.teamId;
  const now = scope.deps.now().getTime();
  const dayAt = (days: number) => new Date(now + days * DAY_MS).toISOString().slice(0, 10);
  const serverDate = dayAt(0);
  return scope.tx(async (tx) => {
    const outings = await outingsWhere(tx, teamId, { dates: [dayAt(-1), serverDate, dayAt(1)] });
    // PLAN-OPEN (BM-101): is a bag with an owner carried by its owner? Yes, on any day no outing
    // takes it: the bundle names the active bags the caller owns, and the phone offers each ticked on
    // a day none of its outings takes it, looking in it after the outing's bags (8.1).
    const owned = await tx<NamedBag[]>`
      select p.id as bag_id, p.name, p.state
      from sineobex.stock_locations l
      join sineobex.team_presets p on p.team_id = l.team_id and p.id = l.bag_id
      where l.team_id = ${teamId} and l.owner_user_id = ${scope.principal.userId} and p.state = 'active'`;
    const named = new Map<string, NamedBag>();
    for (const bag of [...outings.flatMap((o) => o.bags), ...owned]) named.set(bag.bagId, bag);
    const aToZ = (a: string, b: string) => byName(named.get(a)!.name, named.get(b)!.name) || (a < b ? -1 : 1);
    const bagIds = [...named.keys()].sort(aToZ);
    // A bag's location ID is its preset's, so a bag not moved yet simply lists nothing.
    const listed =
      bagIds.length === 0
        ? []
        : await tx<{ locationId: string; itemId: string; inStock: boolean }[]>`
            select location_id, item_id, quantity > 0 as in_stock from sineobex.stock_balances
            where team_id = ${teamId} and location_id = any (${bagIds}::uuid[]) and carried
            order by item_id`;
    return {
      serverDate,
      outings,
      ownBagIds: owned.map((o) => o.bagId).sort(aToZ),
      bags: bagIds.map((bagId) => ({
        bagId,
        name: named.get(bagId)!.name,
        state: named.get(bagId)!.state,
        items: listed
          .filter((l) => l.locationId === bagId)
          .map((l) => ({ itemId: l.itemId, inStock: l.inStock })),
      })),
    };
  });
}

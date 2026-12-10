import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import type { AuditFn } from '../src/auth/context.ts';
import type { Permission } from '../src/auth/permissions.ts';
import type { Tx } from '../src/db/database.ts';
import { writeMovement, type MovementInput, type MovementWritten } from '../src/inventory/movements.ts';
import type { Harness } from './harness.ts';
import { createTeam, memberWith, type Member } from './patient-fixtures.ts';
import { editDirect, insertPreset } from './presets-fixtures.ts';
import { createEncounter } from './sync-fixtures.ts';

/**
 * The inventory routes' tests' shared setup (phase 6 design 7; I2's): a team with an item category
 * and settings, its items and bags as phase 5's presets, stock moved as the one writer moves it, an
 * outing as POST /v1/inventory/outings stores one, and an audit chain that refuses one action. Every
 * team, person, item and bag is made up.
 */

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

export interface InventoryTeam {
  teamId: string;
  categoryId: string;
  settingsId: string;
  /** Every key the inventory routes ask for: presets, users, inventory and routes. */
  admin: Member;
}

export interface SettingsShape {
  bagMinimumsOn?: boolean;
  recountDays?: number | null;
}

export const settingsBody = (s: SettingsShape = {}) => ({
  name: 'Team settings',
  bagMinimumsOn: s.bagMinimumsOn ?? true,
  newBagMinimums: [],
  problemCheckDays: 90,
  ...(s.recountDays === undefined ? {} : { recountDays: s.recountDays }),
});

export const ADMIN_KEYS: readonly Permission[] = [
  'team.manage_presets',
  'team.manage_users',
  'inventory.view',
  'inventory.manage',
  'routes.view',
  'routes.manage',
];

/** A team with an item category, its settings ([settings]) and a member who holds every key here. */
export async function inventoryTeam(
  h: Harness,
  name: string,
  settings: SettingsShape = {},
): Promise<InventoryTeam> {
  const teamId = await createTeam(h, name);
  const admin = await memberWith(h, teamId, ADMIN_KEYS, { displayName: `Demo Admin ${name.slice(0, 12)}` });
  const categoryId = (
    await insertPreset(
      h,
      teamId,
      'order_category',
      { name: 'Demo: supplies', behaviour: 'supply', sort: 0 },
      admin.userId,
    )
  ).id;
  const settingsId = (await insertPreset(h, teamId, 'settings', settingsBody(settings), admin.userId)).id;
  return { teamId, categoryId, settingsId, admin };
}

export const setSettings = (h: Harness, team: InventoryTeam, s: SettingsShape) =>
  editDirect(h, team.teamId, team.settingsId, settingsBody(s), team.admin.userId);

/** An item preset of the team: no medicine, so any member may be given it, unless [marks] say so. */
export async function newItem(
  h: Harness,
  team: InventoryTeam,
  name: string,
  marks: { unit?: string; medical?: boolean; sensitivity?: 'none' | 'sensitive' | 'treatment' } = {},
): Promise<string> {
  const body = {
    name,
    categoryId: team.categoryId,
    unit: marks.unit ?? 'each',
    medical: marks.medical ?? false,
    captureLot: false,
    result: null,
    ...(marks.sensitivity ? { sensitivity: marks.sensitivity } : {}),
  };
  return (await insertPreset(h, team.teamId, 'item', body, team.admin.userId)).id;
}

export async function newBag(
  h: Harness,
  team: InventoryTeam,
  name: string,
  minimums: { itemId: string; min: number }[] = [],
): Promise<string> {
  return (await insertPreset(h, team.teamId, 'bag', { name, minimums }, team.admin.userId)).id;
}

/** An audit function as a request's, appending to the team's chain as [userId]. */
export const auditOf =
  (tx: Tx, teamId: string, userId: string): AuditFn =>
  async (e) => {
    await tx`
      select sineobex.append_audit(${teamId}, ${userId}, null, null, ${e.action}, ${e.entity ?? null},
        ${e.entityId ?? null}, ${e.patientId ?? null}, null, null, null, null, null,
        ${tx.json((e.details ?? {}) as never)})`;
  };

export type Move = Partial<MovementInput> & Pick<MovementInput, 'itemId' | 'quantity' | 'reason'>;

/** A movement written as the API writes one, as the app role, in the team's transaction, received now. */
export function move(h: Harness, team: InventoryTeam, m: Move): Promise<MovementWritten> {
  const input: MovementInput = {
    teamId: team.teamId,
    bagId: null,
    at: null,
    receivedAt: h.clock.now,
    recordedBy: team.admin.userId,
    clockVerified: true,
    deviceId: null,
    changeId: null,
    namedOuting: null,
    ...m,
  };
  return h.db.tx({ teamId: team.teamId, userId: input.recordedBy }, (tx) =>
    writeMovement(tx, auditOf(tx, team.teamId, input.recordedBy), input),
  );
}

/** A set-up count of one line: the movement that makes the balance [counted] from [current]. */
export const setUp = (
  h: Harness,
  team: InventoryTeam,
  bagId: string | null,
  itemId: string,
  counted: number,
  options: { current?: number; receivedAt?: Date } = {},
) =>
  move(h, team, {
    bagId,
    itemId,
    quantity: counted - (options.current ?? 0),
    reason: 'setup_count',
    counted,
    ...(options.receivedAt ? { receivedAt: options.receivedAt } : {}),
  });

/**
 * An order stored as the sync write stores one, on a visit of [patientId] (none by default), and its
 * dispense as the writer moves it: dated [at] (the harness clock), received [receivedAt] (the same).
 */
export async function dispensed(
  h: Harness,
  team: InventoryTeam,
  o: {
    itemId: string;
    bagId: string | null;
    quantity: number;
    author: string;
    patientId?: string | null;
    at?: Date;
    receivedAt?: Date;
  },
): Promise<{ orderId: string; encounterId: string; movement: MovementWritten }> {
  const encounterId = await createEncounter(h, team.teamId, o.author, o.patientId ?? null);
  const orderId = randomUUID();
  const at = o.at ?? h.clock.now;
  const receivedAt = o.receivedAt ?? at;
  await h.scratch.owner`
    insert into sineobex.encounter_orders (id, team_id, encounter_id, item_id, item_version, quantity,
      location_id, source, ordered_at, author_user_id, received_at)
    values (${orderId}, ${team.teamId}, ${encounterId}, ${o.itemId}, 1, ${o.quantity}, ${o.bagId}, 'manual',
      ${at}, ${o.author}, ${receivedAt})`;
  const movement = await move(h, team, {
    bagId: o.bagId,
    itemId: o.itemId,
    quantity: -o.quantity,
    reason: 'dispense',
    orderId,
    at,
    receivedAt,
    recordedBy: o.author,
  });
  return { orderId, encounterId, movement };
}

/** The UTC date [days] from the harness's clock. */
export const dayOf = (h: Harness, days = 0) =>
  new Date(h.clock.now.getTime() + days * DAY).toISOString().slice(0, 10);

/** An outing as POST /v1/inventory/outings stores one, written on the owner's connection. */
export async function newOuting(
  h: Harness,
  teamId: string,
  o: {
    serviceDate: string;
    lead: string;
    members: readonly string[];
    bags: readonly string[];
    name?: string | null;
  },
): Promise<string> {
  const id = randomUUID();
  const sql = h.scratch.owner;
  await sql`
    insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id, name)
    values (${id}, ${teamId}, ${o.serviceDate}, ${o.lead}, ${o.name ?? null})`;
  for (const userId of o.members)
    await sql`
      insert into sineobex.bag_outing_members (team_id, outing_id, user_id) values (${teamId}, ${id}, ${userId})`;
  for (const [position, bagId] of o.bags.entries())
    await sql`
      insert into sineobex.bag_outing_bags (team_id, outing_id, location_id, service_date, position)
      values (${teamId}, ${id}, ${bagId}, ${o.serviceDate}, ${position})`;
  return id;
}

/** Makes a bag's location as its first movement would, so an outing can name it. */
export async function locationOf(h: Harness, teamId: string, bagId: string): Promise<string> {
  await h.scratch.owner`
    insert into sineobex.stock_locations (id, team_id, kind, bag_id) values (${bagId}, ${teamId}, 'bag', ${bagId})
    on conflict do nothing`;
  return bagId;
}

export interface Answer {
  status: number;
  body: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

/** A request as [member] of [teamId]; the answer's body as JSON, or null when it has none. */
export async function send(
  h: Harness,
  member: Pick<Member, 'token'>,
  teamId: string,
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  json?: unknown,
): Promise<Answer> {
  const res = await h.request(path, {
    method,
    token: member.token,
    teamId,
    ...(json === undefined ? {} : { json }),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

/**
 * Runs [act] while the audit chain refuses [action] (on [entity] alone, when named), and answers what
 * [act] answers.
 */
export async function withAuditRefused<T>(
  h: Harness,
  action: string,
  act: () => Promise<T>,
  entity?: string,
): Promise<T> {
  const on = entity === undefined ? '' : ` and new.entity = '${entity}'`;
  await h.scratch.owner.unsafe(`
    create function sineobex.test_fail_inventory_audit() returns trigger language plpgsql as $$
    begin
      if new.action = '${action}'${on} then raise exception 'refused for the test'; end if;
      return new;
    end $$;
    create trigger test_fail_inventory_audit before insert on sineobex.audit_events
      for each row execute function sineobex.test_fail_inventory_audit()`);
  try {
    return await act();
  } finally {
    await h.scratch.owner.unsafe(`
      drop trigger test_fail_inventory_audit on sineobex.audit_events;
      drop function sineobex.test_fail_inventory_audit()`);
  }
}

/** Every inventory row of the team, so a refused write can be seen to leave none behind. */
export async function inventoryFootprint(h: Harness, teamId: string): Promise<string> {
  const sql = h.scratch.owner;
  const [row] = await sql<{ print: string }[]>`
    select jsonb_build_object(
      'locations', (select coalesce(jsonb_agg(l order by l.id), '[]') from sineobex.stock_locations l where l.team_id = ${teamId}),
      'movements', (select coalesce(jsonb_agg(m order by m.id), '[]') from sineobex.stock_movements m where m.team_id = ${teamId}),
      'balances', (select coalesce(jsonb_agg(b order by b.location_id, b.item_id), '[]') from sineobex.stock_balances b where b.team_id = ${teamId}),
      'alerts', (select coalesce(jsonb_agg(a order by a.id), '[]') from sineobex.stock_alerts a where a.team_id = ${teamId}),
      'outings', (select coalesce(jsonb_agg(o order by o.id), '[]') from sineobex.bag_outings o where o.team_id = ${teamId}),
      'members', (select coalesce(jsonb_agg(m order by m.outing_id, m.user_id), '[]') from sineobex.bag_outing_members m where m.team_id = ${teamId}),
      'bags', (select coalesce(jsonb_agg(b order by b.outing_id, b.position), '[]') from sineobex.bag_outing_bags b where b.team_id = ${teamId}),
      'events', (select count(*) from sineobex.audit_events e where e.team_id = ${teamId})
    )::text as print`;
  return row!.print;
}

/** Asserts a write refused for its audit event answered 500 and left the team's rows as they were. */
export async function expectUndone(
  h: Harness,
  teamId: string,
  before: string,
  answer: Answer,
): Promise<void> {
  expect(answer.status, JSON.stringify(answer.body)).toBe(500);
  expect(await inventoryFootprint(h, teamId)).toBe(before);
}

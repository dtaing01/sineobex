import { lockTeam } from '@sineobex/forms';
import { BODY_SCHEMAS } from '@sineobex/presets';
import type { TransactionSql } from 'postgres';
import { demoId } from './demo-patients.ts';
import { demoPresetId } from './demo-presets.ts';

/**
 * The demo team's stock (phase 6 design 4.1, 4.2, card I2-seed; 9, "demo additions start Demo:"):
 * its bag, "Demo: Outreach backpack" (demo-presets.ts), set up with each item it lists, given an
 * owner, and taken out on a past evening's outing by three of the team, its lead among them, who
 * ended it. The people are the Done when's (design 10.1): Logistics counts the bag and goes out, the
 * attending charts on the run, and the resident leads it and carries the bag on days no outing takes
 * it.
 *
 * Each row is written as the inventory routes write it (design 4.1, 4.2, 7): the bag's location
 * under its preset's ID with its owner, as the owner route leaves it; a set-up count as the counts
 * route writes one, a row per line under one act's ID, each of counted less the balance before,
 * dated by its receipt, its clock the server's; and the outing with its members and its bag, ended
 * by its lead. The seed cannot import the API (the API imports this package), so the few rules it
 * needs are restated here; db/test/demo-inventory.test.ts holds every row to the API's own
 * functions (countDelta, outingOf, alertEffect) and reads. Nothing is audited: the seed is not
 * anyone's act, as its patients, visits, presets and flags are not.
 *
 * Every line is left above its minimum, so no stock alert opens: the demo team holds none, and the
 * Done when's walks against the seeded database (the phone against the real API, the portal) count
 * their own alert alone. The outing is weeks past for the same reason: today's field bundle, and
 * Bags today, hold only the outings people make.
 */

/** Seeded IDs are fixed, so the seed is idempotent and tests can name what they need. */
export const demoMovementId = (n: number) => demoId('32', n);
/** The set-up count's act ID, made once per form (D115): every row of the count holds it. */
export const DEMO_SET_UP_ACT_ID = demoId('33', 1);
export const demoOutingId = (n: number) => demoId('34', n);
/** The bag the stock is in; its location's ID is its preset's (design 4.1). */
export const DEMO_BAG_ID = demoPresetId(3);

/** An item by its platform origin key (packages/presets/data/platform.json), or a demo item. */
type ItemRef = { platform: string } | { demo: number };

interface CountLine {
  n: number;
  item: ItemRef;
  counted: number;
}

/** The set-up count: each item the bag lists (demo-presets.ts), above its minimum. */
export const DEMO_SET_UP: { by: string; at: string; lines: readonly CountLine[] } = {
  /** The staff email of whoever counted it, on the portal. */
  by: 'logistics@example.com',
  /** When the server received it: an online act is dated by its receipt. */
  at: '2026-10-23T18:00:00Z',
  lines: [
    { n: 1, item: { demo: 1 }, counted: 6 },
    { n: 2, item: { platform: 'item.socks' }, counted: 12 },
    { n: 3, item: { platform: 'item.gauze' }, counted: 25 },
    { n: 4, item: { platform: 'item.bandage' }, counted: 24 },
    { n: 5, item: { platform: 'item.naloxone_kit' }, counted: 3 },
  ],
};

/** Who carries the bag on a day no outing takes it (BM-101). */
export const DEMO_BAG_OWNER = 'resident@example.com';

/**
 * The evening of the demo wound visit (demo-encounters.ts, visit 3), the day after the set-up, so the
 * count is on no outing: an outing's window opens at its service date's UTC midnight (TM-37).
 */
export const DEMO_OUTING: {
  n: number;
  serviceDate: string;
  name: string;
  lead: string;
  members: readonly string[];
  madeAt: string;
  endedAt: string;
} = {
  n: 1,
  serviceDate: '2026-10-24',
  name: 'Demo: River path loop',
  lead: 'resident@example.com',
  members: ['clinician@example.com', 'resident@example.com', 'logistics@example.com'],
  /** When it was made, that morning, after the set-up: its members and its bag with it. */
  madeAt: '2026-10-24T16:00:00Z',
  /** When its lead ended it, the bags back, inside its window. */
  endedAt: '2026-10-25T03:10:00Z',
};

/** The most one movement holds (0028), so the most a set-up line may count (count_out_of_range). */
const QUANTITY_MAX = 9999;
/** One to three go out, the lead among them (PRD main 327; outings.ts OUTING_MEMBERS_MAX). */
const MEMBERS_MAX = 3;

interface Member {
  userId: string;
  permissions: ReadonlySet<string>;
}

/**
 * Writes the demo team's stock, its bag's owner and its outing once; a second run writes nothing.
 * Where the demo staff are members (local and test databases), as the visits and flags are written:
 * counted by Logistics, owned by the resident, and taken out by the three of them. Where they aren't
 * (the preview, where people are invited), [seedAuthorId], the seed's own author, counts it, as it
 * made the bag, and the bag has no owner and goes on no outing, since both need members. Everything
 * is worked out first, under the team lock: a run that finds a rule of the routes refusing any of it
 * writes none of it, and says why, naming no one. Each row is a plain insert, as the routes write
 * them (no `on conflict (id)` on a table added since phase 6): an outing another team makes under
 * the demo outing's ID while a run works fails that run at the outing's own key.
 */
export async function seedDemoInventory(
  tx: TransactionSql,
  teamId: string,
  seedAuthorId: string,
): Promise<{ movements: number; outings: number; skipped?: string }> {
  // The team lock first, as every inventory route takes it (design 4.2), before anything is read: a
  // writer at the same moment commits first, and is seen.
  await lockTeam(tx, teamId);
  const [counted] = await tx`
    select 1 from sineobex.stock_movements where team_id = ${teamId} and act_id = ${DEMO_SET_UP_ACT_ID} limit 1`;
  if (counted) return { movements: 0, outings: 0 };
  // A location is made by its bag's first movement, owner or outing (4.1): one that is there already
  // is a person's doing, so the seed leaves the bag to them.
  const [made] = await tx`
    select 1 from sineobex.stock_locations where team_id = ${teamId} and bag_id = ${DEMO_BAG_ID}`;
  if (made) return none('the demo bag was moved, owned or taken out already');

  const bag = await bagOf(tx, teamId);
  if (!bag) return none('the team does not hold the demo bag');
  // An archived bag goes on no outing (bag_archived).
  if (bag.state !== 'active') return none('the demo bag is archived');
  const items = await itemIds(tx, teamId);
  const minimumOf = await minimumsOf(tx, teamId, bag.body);
  if (!minimumOf) return none('the team’s settings or the demo bag do not read as their kinds');

  // A set-up count, as the counts route writes one (4.2): each line a row of countDelta, counted less
  // the balance before, which is 0 at a bag with no location yet, and its alerts by alertEffect where
  // the line then stands, none being open. The lines are this file's own, so one the route would
  // refuse is a fault here, and throws; a line the team's minimums would alert on is the team's doing,
  // and stops the run.
  for (const line of DEMO_SET_UP.lines) {
    if (!Number.isInteger(line.counted) || line.counted < 0 || line.counted > QUANTITY_MAX)
      throw new Error(`demo set-up line ${line.n}: not a count the counts route takes`);
    if (opensAlert(line.counted, minimumOf(items.get(line.n)!)))
      return none('a line of the set-up would open a stock alert');
  }

  if (DEMO_OUTING.members.length > MEMBERS_MAX || !DEMO_OUTING.members.includes(DEMO_OUTING.lead))
    throw new Error('the demo outing would be refused (team_size, lead_not_member)');
  // The demo staff where every one of them is a member; else the seed's own author, who is no member,
  // records the count, and no one owns the bag or takes it out.
  const staff = await membersOf(tx, teamId);
  const byStaff = [DEMO_SET_UP.by, DEMO_BAG_OWNER, ...DEMO_OUTING.members].every((email) => staff.has(email));
  if (byStaff) {
    // The keys the routes ask of the acts the rows name: a set-up's counter holds inventory.manage;
    // each who goes out holds routes.view (member_not_field), its lead too, who ends it with that key.
    if (!staff.get(DEMO_SET_UP.by)!.permissions.has('inventory.manage'))
      return none('the set-up’s counter may not count (inventory.manage)');
    if (DEMO_OUTING.members.some((m) => !staff.get(m)!.permissions.has('routes.view')))
      return none('the outing would be refused (member_not_field)');
    // An outing's ID is its form's, so another team can hold the demo outing's, and the outings
    // route refuses it (id_taken). This reads the row by its ID alone, whoever's it is, on purpose:
    // the seed works as the schema's owner at the platform's scope, which sees every team's rows.
    // No other team can hold the location's ID, its bag preset's, which is one across every team,
    // or a movement's, the server's own elsewhere; the team's own are what the first checks find.
    const [held] = await tx`select 1 from sineobex.bag_outings where id = ${demoOutingId(DEMO_OUTING.n)}`;
    if (held) return none('the outing would be refused (id_taken)');
  }

  // The location, made with its first movement under its preset's ID, in its transaction, with the
  // owner the owner route gives it: an active member of the team (owner_not_member).
  await tx`
    insert into sineobex.stock_locations (id, team_id, kind, bag_id, owner_user_id, created_at)
    values (${DEMO_BAG_ID}, ${teamId}, 'bag', ${DEMO_BAG_ID},
      ${byStaff ? staff.get(DEMO_BAG_OWNER)!.userId : null}, ${DEMO_SET_UP.at})`;
  // Each row as the movement writer writes an online act's: dated by its receipt, written then, its
  // clock the server's, no phone or sync change named, and on no outing, since no outing takes a bag
  // with no location and the seed's own is made after it. 0028's trigger keeps the balance.
  const recorder = byStaff ? staff.get(DEMO_SET_UP.by)!.userId : seedAuthorId;
  for (const line of DEMO_SET_UP.lines)
    await tx`
      insert into sineobex.stock_movements (id, team_id, location_id, item_id, quantity, reason, order_id,
        absorbs_movement_id, pair_id, counted, note, act_id, outing_id, effective_at, recorded_by,
        clock_verified, device_id, change_id, received_at, created_at)
      values (${demoMovementId(line.n)}, ${teamId}, ${DEMO_BAG_ID}, ${items.get(line.n)!}, ${line.counted},
        'setup_count', null, null, null, ${line.counted}, null, ${DEMO_SET_UP_ACT_ID}, null, ${DEMO_SET_UP.at},
        ${recorder}, true, null, null, ${DEMO_SET_UP.at}, ${DEMO_SET_UP.at})`;
  const movements = DEMO_SET_UP.lines.length;
  if (!byStaff) return { movements, outings: 0 };

  // The outing as the outings route makes it, its members and its bag with it in its transaction, and
  // as its lead ends it.
  const lead = staff.get(DEMO_OUTING.lead)!.userId;
  const outingId = demoOutingId(DEMO_OUTING.n);
  await tx`
    insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id, name, ended_at, ended_by,
      created_at)
    values (${outingId}, ${teamId}, ${DEMO_OUTING.serviceDate}, ${lead}, ${DEMO_OUTING.name},
      ${DEMO_OUTING.endedAt}, ${lead}, ${DEMO_OUTING.madeAt})`;
  for (const email of DEMO_OUTING.members)
    await tx`
      insert into sineobex.bag_outing_members (team_id, outing_id, user_id, created_at)
      values (${teamId}, ${outingId}, ${staff.get(email)!.userId}, ${DEMO_OUTING.madeAt})
      on conflict do nothing`;
  await tx`
    insert into sineobex.bag_outing_bags (team_id, outing_id, location_id, service_date, position, created_at)
    values (${teamId}, ${outingId}, ${DEMO_BAG_ID}, ${DEMO_OUTING.serviceDate}, 0, ${DEMO_OUTING.madeAt})
    on conflict do nothing`;
  return { movements, outings: 1 };
}

const none = (skipped: string) => ({ movements: 0, outings: 0, skipped });

/**
 * Whether alertEffect opens an alert on a line with none open (rules.ts): a kind opens where its line
 * is under, below 0 or below a minimum that counts.
 */
const opensAlert = (after: number, minimum: number | null) =>
  after < 0 || (minimum !== null && after < minimum);

/** The demo bag preset of the team, as the routes find a bag (locations.ts teamBags): its state and body. */
async function bagOf(tx: TransactionSql, teamId: string): Promise<{ state: string; body: unknown } | null> {
  const [row] = await tx<{ state: string; body: unknown }[]>`
    select p.state, v.body from sineobex.team_presets p
    join sineobex.team_preset_versions v
      on v.team_id = p.team_id and v.preset_id = p.id and v.version = p.current_version
    where p.team_id = ${teamId} and p.id = ${DEMO_BAG_ID} and p.kind = 'bag'`;
  return row ?? null;
}

/**
 * The bag's minimum for an item as a movement's alerts count it (movements.ts currentMinimum): none
 * where the team holds no settings or its minimums are off, else the bag's own for the item, IDs
 * compared as the database writes them, or none where it lists none. Null where the settings, or the
 * bag while minimums count, do not read as their kinds: the counts route fails on that.
 */
async function minimumsOf(
  tx: TransactionSql,
  teamId: string,
  bagBody: unknown,
): Promise<((itemId: string) => number | null) | null> {
  const [row] = await tx<{ body: unknown }[]>`
    select v.body from sineobex.team_presets p
    join sineobex.team_preset_versions v
      on v.team_id = p.team_id and v.preset_id = p.id and v.version = p.current_version
    where p.team_id = ${teamId} and p.kind = 'settings'`;
  if (!row) return () => null;
  const settings = BODY_SCHEMAS.settings.safeParse(row.body);
  if (!settings.success) return null;
  if (!settings.data.bagMinimumsOn) return () => null;
  const bag = BODY_SCHEMAS.bag.safeParse(bagBody);
  if (!bag.success) return null;
  const { minimums } = bag.data;
  return (itemId) => minimums.find((m) => m.itemId.toLowerCase() === itemId.toLowerCase())?.min ?? null;
}

/**
 * Each set-up line's item, by line: one of the team's item presets. The bag lists each of them, and a
 * preset is never deleted, so one the team does not hold is a fault here.
 */
async function itemIds(tx: TransactionSql, teamId: string): Promise<Map<number, string>> {
  const rows = await tx<{ id: string; originKey: string | null }[]>`
    select id, origin_key as "originKey" from sineobex.team_presets where team_id = ${teamId} and kind = 'item'`;
  const ids = new Map<number, string>();
  for (const { n, item } of DEMO_SET_UP.lines) {
    const held =
      'demo' in item
        ? rows.find((r) => r.id === demoPresetId(item.demo))
        : rows.find((r) => r.originKey === item.platform);
    if (!held) throw new Error(`demo set-up line ${n}: its item is not one of the team’s`);
    ids.set(n, held.id);
  }
  return ids;
}

/** The team's active members by email, with their role's permissions as they are now. */
async function membersOf(tx: TransactionSql, teamId: string): Promise<Map<string, Member>> {
  const rows = await tx<{ email: string; userId: string; permissions: string[] }[]>`
    select u.email, u.id as "userId", r.permissions
    from sineobex.team_memberships m
    join sineobex.users u on u.id = m.user_id
    join sineobex.roles r on r.id = m.role_id
    where m.team_id = ${teamId} and m.status = 'active'`;
  return new Map(rows.map((r) => [r.email, { userId: r.userId, permissions: new Set(r.permissions) }]));
}

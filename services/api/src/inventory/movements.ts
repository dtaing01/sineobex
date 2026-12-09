import { BODY_SCHEMAS, type PresetBodyOf } from '@sineobex/presets';
import type { AuditFn } from '../auth/context.ts';
import type { Tx } from '../db/database.ts';
import { lockTeamWrites } from '../sync/locks.ts';
import { DefinitionError } from '../sync/records.ts';
import { absorbs, alertEffect, outingOf, type StockAlertKind } from './rules.ts';

/**
 * The one writer of stock movements (phase 6 design 4.2, 5.2): an order's dispense and its void,
 * synced, and the portal's restocks, receipts and counts. Stock is the sum of its movements, kept
 * beside them by 0028's trigger, so this writes a movement and reads what it left. Under the team
 * lock, in the caller's transaction: it makes the location on its first movement, finds the outing
 * the movement is on, follows a late dispense or void with the count that already held it, and opens
 * and closes the line's stock alerts where the balance now stands, each with its audit event.
 *
 * Every read and write names the movement's team (D146): another team's bag, outing or alert is
 * found nowhere. Every preset body it reads is read whole and parsed with the presets package's
 * schemas: a body that does not parse is a DefinitionError, which a push stores as definition_error
 * and its queue goes on (design 6).
 */

export const MOVEMENT_REASONS = [
  'dispense',
  'void',
  'restock_out',
  'restock_in',
  'received',
  'setup_count',
  'recount',
  'not_carried',
  'count_absorbed',
] as const;
export type MovementReason = (typeof MOVEMENT_REASONS)[number];

/** What a caller moves. The writer finds the location, the outing and what follows. */
export interface MovementInput {
  teamId: string;
  /** The bag, by its preset's ID (which its location's is), or null for the team's stock. */
  bagId: string | null;
  itemId: string;
  /** Signed: a dispense and a restock out take away; a count line may be 0 (4.2). */
  quantity: number;
  reason: Exclude<MovementReason, 'count_absorbed'>;
  /** The order a dispense or a void moves for. */
  orderId?: string | null;
  pairId?: string | null;
  counted?: number | null;
  note?: string | null;
  actId?: string | null;
  /**
   * When it happened, by the phone's clock: an order's or a void's own time, never later than its
   * receipt. Null: when the server received it.
   */
  at: Date | null;
  /** When the server received it: a held change's hold time (receivedAtOf). Null: now. */
  receivedAt: Date | null;
  recordedBy: string;
  clockVerified: boolean;
  deviceId: string | null;
  changeId: string | null;
  /**
   * The outing the phone chose: it only picks among the outings the server finds (outingOf). A void
   * is on its dispense's outing whatever it names, so for a void this only finds its count_absorbed's.
   */
  namedOuting: string | null;
}

/** What the writer wrote, for its caller and its tests; never an answer to a phone (6.1). */
export interface MovementWritten {
  id: string;
  locationId: string;
  outingId: string | null;
  effectiveAt: Date;
  /** The count_absorbed row that followed it, when a count already held what it moved. */
  absorbedBy: string | null;
  opened: StockAlertKind[];
  closed: StockAlertKind[];
}

/**
 * The location of a bag, or of the team's stock when `bagId` is null, made the first time it is
 * needed (4.1): a location is the server's, never a person's. Call it after the team lock, which
 * every writer of a location takes first, so two writers never both find none: the row is read,
 * then written, one row a statement, never by `on conflict`. A bag's location is its preset's ID,
 * and only a bag preset of the team makes one; anything else is a fault of the caller, which checks
 * the bag before it moves anything (unknown_bag).
 */
export async function ensureLocation(tx: Tx, teamId: string, bagId: string | null): Promise<string> {
  const [found] =
    bagId === null
      ? await tx<{ id: string }[]>`
          select id from sineobex.stock_locations where team_id = ${teamId} and kind = 'team_stock'`
      : await tx<{ id: string }[]>`
          select id from sineobex.stock_locations where team_id = ${teamId} and bag_id = ${bagId}`;
  if (found) return found.id;
  const [made] =
    bagId === null
      ? await tx<{ id: string }[]>`
          insert into sineobex.stock_locations (id, team_id, kind)
          values (gen_random_uuid(), ${teamId}, 'team_stock') returning id`
      : await tx<{ id: string }[]>`
          insert into sineobex.stock_locations (id, team_id, kind, bag_id)
          select p.id, p.team_id, 'bag', p.id from sineobex.team_presets p
          where p.team_id = ${teamId} and p.id = ${bagId} and p.kind = 'bag'
          returning id`;
  if (!made) throw new Error('A stock location is made only for a bag of its own team.');
  return made.id;
}

/** A preset body parsed as its kind's schema; one that does not parse is no rule's to guess at. */
function bodyOf<K extends 'bag' | 'settings'>(kind: K, body: unknown): PresetBodyOf<K> {
  const parsed = BODY_SCHEMAS[kind].safeParse(body);
  if (!parsed.success) throw new DefinitionError();
  return parsed.data as PresetBodyOf<K>;
}

/**
 * The bag's current minimum for an item, as it counts for its alerts (5.2): null for team stock, while
 * the team's minimums are off, or when the bag lists none for the item. Whether the bag still carries
 * the item is the balance's, which the caller reads.
 */
async function currentMinimum(tx: Tx, teamId: string, bagId: string, itemId: string): Promise<number | null> {
  const rows = await tx<{ kind: 'bag' | 'settings'; body: unknown }[]>`
    select p.kind, v.body from sineobex.team_presets p
    join sineobex.team_preset_versions v
      on v.team_id = p.team_id and v.preset_id = p.id and v.version = p.current_version
    where p.team_id = ${teamId} and (p.kind = 'settings' or (p.kind = 'bag' and p.id = ${bagId}))`;
  // Every team holds one settings preset (phase 5 4.4); one without counts no minimum.
  const settings = rows.find((r) => r.kind === 'settings');
  if (!settings || !bodyOf('settings', settings.body).bagMinimumsOn) return null;
  const bag = rows.find((r) => r.kind === 'bag');
  if (!bag) throw new DefinitionError();
  const wanted = itemId.toLowerCase();
  return bodyOf('bag', bag.body).minimums.find((m) => m.itemId.toLowerCase() === wanted)?.min ?? null;
}

/**
 * The outing a movement is on (5.2): of the outings whose window can hold its time, those that take
 * its bag, or for the team's stock those its recorder goes on, as outingOf chooses among them. A
 * window runs 36 hours from its service date's UTC midnight, so only the two days before the
 * movement's UTC date and that date can hold it; outingOf reads each one exactly.
 */
async function outingFor(
  tx: Tx,
  teamId: string,
  on: { locationId: string } | { member: string },
  at: Date,
  named: string | null,
): Promise<string | null> {
  const day = at.toISOString().slice(0, 10);
  const outings =
    'locationId' in on
      ? await tx<{ id: string; serviceDate: string; endedAt: Date | null }[]>`
          select o.id, o.service_date::text as service_date, o.ended_at from sineobex.bag_outings o
          join sineobex.bag_outing_bags b on b.team_id = o.team_id and b.outing_id = o.id
          where o.team_id = ${teamId} and b.location_id = ${on.locationId}
            and o.service_date between ${day}::date - 2 and ${day}::date`
      : await tx<{ id: string; serviceDate: string; endedAt: Date | null }[]>`
          select o.id, o.service_date::text as service_date, o.ended_at from sineobex.bag_outings o
          join sineobex.bag_outing_members m on m.team_id = o.team_id and m.outing_id = o.id
          where o.team_id = ${teamId} and m.user_id = ${on.member}
            and o.service_date between ${day}::date - 2 and ${day}::date`;
  return outingOf({ at, named: named?.toLowerCase() ?? null, outings });
}

/**
 * The outing an order's dispense is on (5.2), which its void is on too: none when the dispense is on
 * none. The order's ID is the order's own key, so it names one order of this team or none.
 */
async function dispenseOuting(tx: Tx, teamId: string, orderId: string | null): Promise<string | null> {
  const [dispense] = await tx<{ outingId: string | null }[]>`
    select outing_id from sineobex.stock_movements
    where team_id = ${teamId} and order_id = ${orderId}::uuid and reason = 'dispense'`;
  return dispense?.outingId ?? null;
}

interface MovementRow {
  teamId: string;
  locationId: string;
  itemId: string;
  quantity: number;
  reason: MovementReason;
  orderId: string | null;
  absorbs: string | null;
  pairId: string | null;
  counted: number | null;
  note: string | null;
  actId: string | null;
  outingId: string | null;
  /** Null: the transaction's time. */
  effectiveAt: Date | null;
  recordedBy: string;
  clockVerified: boolean;
  deviceId: string | null;
  changeId: string | null;
  /** Null: the transaction's time. */
  receivedAt: Date | null;
}

async function insertMovement(tx: Tx, m: MovementRow): Promise<string> {
  const [row] = await tx<{ id: string }[]>`
    insert into sineobex.stock_movements (team_id, location_id, item_id, quantity, reason, order_id,
      absorbs_movement_id, pair_id, counted, note, act_id, outing_id, effective_at, recorded_by,
      clock_verified, device_id, change_id, received_at)
    values (${m.teamId}, ${m.locationId}, ${m.itemId}, ${m.quantity}, ${m.reason}, ${m.orderId}::uuid,
      ${m.absorbs}::uuid, ${m.pairId}::uuid, ${m.counted}::integer, ${m.note}, ${m.actId}::uuid,
      ${m.outingId}::uuid, coalesce(${m.effectiveAt}::timestamptz, now()), ${m.recordedBy},
      ${m.clockVerified}, ${m.deviceId}::uuid, ${m.changeId}::uuid,
      coalesce(${m.receivedAt}::timestamptz, now()))
    returning id`;
  return row!.id;
}

/**
 * Writes one movement and what follows from it (5.2), under the team lock, in the caller's
 * transaction: the location on its first movement, the movement on the outing the server finds (a
 * void on its dispense's), then, for a dispense or a void dated before a count of its line, the
 * `count_absorbed` row that
 * gives back what the count already held, and last the line's alerts where its balance now stands.
 * A movement is dated by its own time, never later than its receipt; one with no time of its own,
 * by the receipt.
 */
export async function writeMovement(tx: Tx, audit: AuditFn, m: MovementInput): Promise<MovementWritten> {
  await lockTeamWrites(tx, m.teamId);
  const locationId = await ensureLocation(tx, m.teamId, m.bagId);
  // The receipt as the database's clock gives it, as an order's is: 0028 holds the movement's time to
  // it, and the API's clock can run ahead of the database's.
  const [receipt] = await tx<{ at: Date }[]>`select coalesce(${m.receivedAt}::timestamptz, now()) as at`;
  const receivedAt = receipt!.at;
  const effectiveAt = m.at === null || m.at > receivedAt ? receivedAt : m.at;
  const on = m.bagId === null ? { member: m.recordedBy } : { locationId };
  const row = {
    teamId: m.teamId,
    locationId,
    itemId: m.itemId,
    recordedBy: m.recordedBy,
    deviceId: m.deviceId,
    changeId: m.changeId,
    pairId: null,
    counted: null,
    note: null,
    actId: null,
  };
  // A void gives back what its dispense took on the outing the dispense is on, whoever voids it and
  // whenever (review finding A-4): an outing's record of what it used holds both or neither.
  const outingId =
    m.reason === 'void'
      ? await dispenseOuting(tx, m.teamId, m.orderId ?? null)
      : await outingFor(tx, m.teamId, on, effectiveAt, m.namedOuting);
  const id = await insertMovement(tx, {
    ...row,
    quantity: m.quantity,
    reason: m.reason,
    orderId: m.orderId ?? null,
    absorbs: null,
    pairId: m.pairId ?? null,
    counted: m.counted ?? null,
    note: m.note ?? null,
    actId: m.actId ?? null,
    outingId,
    effectiveAt,
    clockVerified: m.clockVerified,
    receivedAt,
  });

  // A count records what was there when it was taken; a dispense or a void dated before it already
  // happened by then, so the count held it and the sum must not take it twice (absorbs, 5.2).
  let last = { id, outingId };
  let absorbedBy: string | null = null;
  if (m.reason === 'dispense' || m.reason === 'void') {
    const [count] = await tx<{ at: Date | null }[]>`
      select max(effective_at) as at from sineobex.stock_movements
      where team_id = ${m.teamId} and location_id = ${locationId} and item_id = ${m.itemId}
        and reason in ('setup_count', 'recount', 'not_carried')`;
    if (count?.at && absorbs({ movementAt: effectiveAt, countsAt: [count.at] })) {
      // The server's own act on the change that carried the movement: dated by its receipt, and
      // found on an outing by that time.
      const absorbedOuting = await outingFor(tx, m.teamId, on, receivedAt, m.namedOuting);
      absorbedBy = await insertMovement(tx, {
        ...row,
        quantity: -m.quantity,
        reason: 'count_absorbed',
        orderId: null,
        absorbs: id,
        outingId: absorbedOuting,
        effectiveAt: receivedAt,
        clockVerified: true,
        receivedAt,
      });
      last = { id: absorbedBy, outingId: absorbedOuting };
    }
  }

  const effect = await followBalance(tx, audit, {
    teamId: m.teamId,
    locationId,
    bagId: m.bagId,
    itemId: m.itemId,
    movementId: last.id,
    outingId: last.outingId,
    recordedBy: m.recordedBy,
  });
  return { id, locationId, outingId, effectiveAt, absorbedBy, ...effect };
}

/**
 * Opens and closes a line's alerts where its balance now stands (alertEffect, 5.2), read under the
 * team lock after the line's last movement, which opens or closes them. An alert's events name the
 * alert, its kind and the balance, and nothing of its line: its item and bag are read from the alert
 * by whoever may read stock, and the event may be written in a patient's order's transaction, beside
 * its `order.created` (design 9).
 */
async function followBalance(
  tx: Tx,
  audit: AuditFn,
  line: {
    teamId: string;
    locationId: string;
    bagId: string | null;
    itemId: string;
    movementId: string;
    outingId: string | null;
    recordedBy: string;
  },
): Promise<{ opened: StockAlertKind[]; closed: StockAlertKind[] }> {
  const [balance] = await tx<{ quantity: number; carried: boolean }[]>`
    select quantity, carried from sineobex.stock_balances
    where team_id = ${line.teamId} and location_id = ${line.locationId} and item_id = ${line.itemId}`;
  const minimum =
    line.bagId === null || !balance!.carried
      ? null
      : await currentMinimum(tx, line.teamId, line.bagId, line.itemId);
  const open = await tx<{ id: string; kind: StockAlertKind }[]>`
    select id, kind from sineobex.stock_alerts
    where team_id = ${line.teamId} and location_id = ${line.locationId} and item_id = ${line.itemId}
      and closed_at is null`;
  const effect = alertEffect({ openKinds: open.map((a) => a.kind), after: balance!.quantity, minimum });
  for (const kind of effect.close) {
    const alert = open.find((a) => a.kind === kind)!;
    await tx`
      update sineobex.stock_alerts set closed_at = now(), closed_by_movement_id = ${line.movementId}
      where team_id = ${line.teamId} and id = ${alert.id}`;
    await audit({
      action: 'inventory.alert_closed',
      entity: 'stock_alert',
      entityId: alert.id,
      details: { alertId: alert.id, kind, balance: balance!.quantity },
    });
  }
  for (const kind of effect.open) {
    const [alert] = await tx<{ id: string }[]>`
      insert into sineobex.stock_alerts (team_id, location_id, item_id, kind, opened_at, opened_by_movement_id,
        opened_by_user_id, outing_id)
      values (${line.teamId}, ${line.locationId}, ${line.itemId}, ${kind}, now(), ${line.movementId},
        ${line.recordedBy}, ${line.outingId}::uuid)
      returning id`;
    await audit({
      action: 'inventory.alert_opened',
      entity: 'stock_alert',
      entityId: alert!.id,
      details: { alertId: alert!.id, kind, balance: balance!.quantity },
    });
  }
  return { opened: effect.open, closed: effect.close };
}

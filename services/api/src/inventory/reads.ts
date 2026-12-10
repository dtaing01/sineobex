import { z } from '@hono/zod-openapi';
import type { TeamScope } from '../auth/context.ts';
import type { Tx } from '../db/database.ts';
import { notFound } from '../lib/errors.ts';
import { Uuid } from '../routes/schemas.ts';
import { RULES } from '../sync/entities/index.ts';
import { orderShown, scopeReader } from '../sync/read-rules.ts';
import { openAlertsShown } from './alerts.ts';
import {
  byName,
  InventoryLocation,
  inventorySettings,
  locationsAsListed,
  minimumOf,
  namedLocation,
  teamBags,
  teamItems,
  userRefs,
} from './locations.ts';
import { MOVEMENT_REASONS, type MovementReason } from './movements.ts';
import { STOCK_ALERT_KINDS } from './rules.ts';

/**
 * What a location holds, and the supply log (phase 6 design 4.2, 5.2, 7), both for inventory.view,
 * which the routes checked. A location's stock names no patient, so it logs nothing. The supply log
 * is `stock_movements` itself: a dispense or a void shows its visit only to a reader `orderShown`
 * gives its order, and a read that showed one is logged with every patient it showed, in its
 * transaction, so one whose event cannot be written shows nothing. Every read names the team
 * (D146).
 */

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// ------------------------------------------------------------------------------------------------
// A location's stock
// ------------------------------------------------------------------------------------------------

const AlertRef = z.object({
  id: Uuid,
  kind: z.enum(STOCK_ALERT_KINDS),
  since: z.string().openapi({ format: 'date-time', description: 'When it opened' }),
});

export const StockLine = z
  .object({
    itemId: Uuid,
    name: z.string().nullable().openapi({ description: 'The item’s name now' }),
    unit: z.string().nullable(),
    state: z.enum(['active', 'archived']).nullable().openapi({ description: 'The item preset’s' }),
    balance: z.number().int().openapi({ description: 'The sum of its movements here; it may be under 0' }),
    carried: z.boolean().openapi({
      description:
        'The location lists it. One not carried is listed only while its balance is not 0, and is shown as Not carried (4.2)',
    }),
    minimum: z.number().int().nullable().openapi({
      description:
        'The bag’s minimum for it while the team’s minimums are on and the bag carries it; null otherwise, and for team stock',
    }),
    alerts: z.array(AlertRef).openapi({
      description: 'Its open alerts the caller is shown on the portal now (5.6), oldest first',
    }),
  })
  .openapi('StockLine');

export const LocationStock = z
  .object({
    location: InventoryLocation,
    items: z.array(StockLine).openapi({ description: 'A–Z by name; the page searches them' }),
  })
  .openapi('LocationStock');
export type LocationStockValue = z.infer<typeof LocationStock>;

/**
 * A location's page as [scope] reads it now: the location as the list gives it, and each item it
 * carries, or holds a balance of without carrying it, with its balance, its minimum and its open
 * alerts as alertVisibleTo shows them on the portal. A bag nothing has moved at holds nothing yet.
 */
export async function stockAt(
  tx: Tx,
  scope: TeamScope,
  named: { locationId: string | null; bagId: string | null },
): Promise<LocationStockValue> {
  const teamId = scope.team.teamId;
  const [location] = await locationsAsListed(tx, scope, named);
  if (named.locationId === null) return { location: location!, items: [] };
  const balances = await tx<{ itemId: string; quantity: number; carried: boolean }[]>`
    select item_id, quantity, carried from sineobex.stock_balances
    where team_id = ${teamId} and location_id = ${named.locationId} and (carried or quantity <> 0)`;
  const [items, settings, bags, alerts] = await Promise.all([
    teamItems(
      tx,
      teamId,
      balances.map((b) => b.itemId),
    ),
    inventorySettings(tx, teamId),
    teamBags(tx, teamId),
    openAlertsShown(tx, scope, 'portal'),
  ]);
  const bag = named.bagId ? bags.get(named.bagId) : undefined;
  const shown = alerts.rows
    .filter((a) => a.shown === 'shown' && a.locationId === named.locationId)
    .sort((a, b) => a.openedAt.getTime() - b.openedAt.getTime() || cmp(a.id, b.id));
  const lines = balances.map((b) => {
    const item = items.get(b.itemId);
    return {
      itemId: b.itemId,
      name: item?.name ?? null,
      unit: item?.unit ?? null,
      state: item?.state ?? null,
      balance: b.quantity,
      carried: b.carried,
      minimum: b.carried ? minimumOf(settings, bag, b.itemId) : null,
      alerts: shown
        .filter((a) => a.itemId === b.itemId)
        .map((a) => ({ id: a.id, kind: a.kind, since: a.openedAt.toISOString() })),
    };
  });
  lines.sort((a, b) => byName(a.name ?? '', b.name ?? '') || cmp(a.itemId, b.itemId));
  return { location: location!, items: lines };
}

/** GET /v1/inventory/locations/{id}/stock. 404 for a location the team does not hold. */
export function locationStock(scope: TeamScope, id: string): Promise<LocationStockValue> {
  return scope.tx(async (tx) => {
    const named = await namedLocation(tx, scope.team.teamId, id);
    if (!named) throw notFound('location');
    return stockAt(tx, scope, named);
  });
}

// ------------------------------------------------------------------------------------------------
// The supply log
// ------------------------------------------------------------------------------------------------

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/**
 * A date that is a day the database holds: 2026-02-30 is not one, though it has the shape, and nor
 * is any day of year 0, which Postgres has no place for (it counts 1 BC).
 */
const isDay = (s: string) => {
  const ms = Date.parse(`${s}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === s && !s.startsWith('0000');
};
/** A UTC day, as a query's or a form's date: `YYYY-MM-DD`, a real one. */
export const Day = z.string().regex(DATE).refine(isDay, { message: 'not a day' });

export const MovementsQuery = z.object({
  locationId: Uuid.optional().openapi({
    param: { name: 'locationId', in: 'query' },
    description: 'One location’s lines',
  }),
  itemId: Uuid.optional().openapi({
    param: { name: 'itemId', in: 'query' },
    description: 'One item’s lines',
  }),
  reason: z
    .enum(MOVEMENT_REASONS)
    .optional()
    .openapi({ param: { name: 'reason', in: 'query' }, description: 'One reason’s lines' }),
  from: Day.optional().openapi({
    param: { name: 'from', in: 'query' },
    description: 'The first day (UTC) the log reaches back to',
  }),
  to: Day.optional().openapi({
    param: { name: 'to', in: 'query' },
    description: 'The last day (UTC) a page starts from: the previous page’s nextTo',
  }),
});
export type MovementsQueryValue = z.infer<typeof MovementsQuery>;

const UserRef = z.object({ userId: Uuid, displayName: z.string() });

export const SupplyLogLine = z
  .object({
    id: Uuid.nullable().openapi({ description: 'The movement’s; null on a line shown by its day only' }),
    day: z.string().openapi({ description: 'The UTC date it happened' }),
    at: z.string().nullable().openapi({
      format: 'date-time',
      description: 'When it happened; null on a line shown by its day only',
    }),
    reason: z.enum(MOVEMENT_REASONS),
    quantity: z.number().int(),
    counted: z.number().int().nullable().openapi({ description: 'What a count found' }),
    note: z.string().nullable().openapi({ description: 'Why: a correction’s or a removal’s reason' }),
    location: z.object({
      id: Uuid,
      kind: z.enum(['team_stock', 'bag']),
      bagId: Uuid.nullable(),
      name: z.string().nullable().openapi({ description: 'The bag’s name now; null for team stock' }),
    }),
    item: z.object({ id: Uuid, name: z.string().nullable(), unit: z.string().nullable() }),
    user: UserRef.nullable().openapi({
      description: 'Who recorded it; null on a line shown by its day only',
    }),
    encounterId: Uuid.nullable().openapi({
      description: 'The visit of the order it moved for, when the caller may read that order',
    }),
    orderId: Uuid.nullable().openapi({ description: 'That order, under the same rule' }),
    hidden: z.boolean().openapi({
      description:
        'A dispense or void whose order the caller may not read, or the count_absorbed that followed one: shown by its location, item, quantity, reason and day only, after that day’s other lines, by item, so neither its place nor a page tells its time (CO-19)',
    }),
  })
  .openapi('SupplyLogLine');
export type SupplyLogLineValue = z.infer<typeof SupplyLogLine>;

export const SupplyLog = z
  .object({
    lines: z.array(SupplyLogLine).openapi({
      description:
        'Whole UTC days, newest first; in a day, its lines newest first, then those shown by their day only',
    }),
    nextTo: z.string().nullable().openapi({
      description: 'Pass as to for the next page: the next older day with a line; null on the last page',
    }),
  })
  .openapi('SupplyLog');

/** A page holds whole days, as many as reach this many lines, and always at least one. */
export const LOG_PAGE_LINES = 100;

interface LogRow {
  id: string;
  locationId: string;
  locationKind: 'bag' | 'team_stock';
  bagId: string | null;
  itemId: string;
  quantity: number;
  reason: MovementReason;
  orderId: string | null;
  absorbsMovementId: string | null;
  counted: number | null;
  note: string | null;
  effectiveAt: Date;
  day: string;
  recordedBy: string;
}

/**
 * GET /v1/inventory/movements: the supply log, filtered, a page of whole UTC days at a time. A line
 * of an order the caller may read names its visit and order; one of an order they may not read, and
 * the count_absorbed that followed one, is shown by its location, item, quantity, reason and day
 * only, after that day's other lines, by item: its user and minute are its visit's author and time,
 * which a reader of the timeline holds (CO-19).
 *
 * PLAN-OPEN (CO-19): what does the supply log show of a dispense whose order the reader may not
 * read? Its location, item, quantity, reason and day, and nothing that tells its time or who gave it.
 */
export function supplyLog(scope: TeamScope, q: MovementsQueryValue): Promise<z.infer<typeof SupplyLog>> {
  return scope.tx(async (tx, audit) => {
    const teamId = scope.team.teamId;
    const filter = tx`
      m.team_id = ${teamId}
      ${q.locationId ? tx`and m.location_id = ${q.locationId}` : tx``}
      ${q.itemId ? tx`and m.item_id = ${q.itemId}` : tx``}
      ${q.reason ? tx`and m.reason = ${q.reason}` : tx``}
      ${q.from ? tx`and m.effective_at >= ${q.from}::date::timestamp at time zone 'UTC'` : tx``}
      ${q.to ? tx`and m.effective_at < (${q.to}::date + 1)::timestamp at time zone 'UTC'` : tx``}`;
    const dayRows = await tx<{ day: string; n: number }[]>`
      select to_char((m.effective_at at time zone 'UTC')::date, 'YYYY-MM-DD') as day, count(*)::int as n
      from sineobex.stock_movements m where ${filter}
      group by 1 order by 1 desc limit ${LOG_PAGE_LINES + 1}`;
    const days: string[] = [];
    let total = 0;
    for (const d of dayRows) {
      if (total >= LOG_PAGE_LINES) break;
      days.push(d.day);
      total += d.n;
    }
    const nextTo = dayRows[days.length]?.day ?? null;
    if (days.length === 0) return { lines: [], nextTo };
    const first = days[0]!;
    const last = days[days.length - 1]!;
    const rows = await tx<LogRow[]>`
      select m.id, m.location_id, l.kind as location_kind, l.bag_id, m.item_id, m.quantity, m.reason,
             m.order_id, m.absorbs_movement_id, m.counted, m.note, m.effective_at, m.recorded_by,
             to_char((m.effective_at at time zone 'UTC')::date, 'YYYY-MM-DD') as day
      from sineobex.stock_movements m
      join sineobex.stock_locations l on l.team_id = m.team_id and l.id = m.location_id
      where ${filter}
        and m.effective_at >= ${last}::date::timestamp at time zone 'UTC'
        and m.effective_at < (${first}::date + 1)::timestamp at time zone 'UTC'
      -- Lines of one instant in an order that holds from read to read: a restock's in above its out.
      order by m.effective_at desc, m.received_at desc, m.reason collate "C", m.location_id, m.item_id, m.id`;

    // The order each line moved for: its own, or for a count_absorbed row the order of the movement
    // it gives back.
    const absorbedIds = [...new Set(rows.flatMap((r) => (r.absorbsMovementId ? [r.absorbsMovementId] : [])))];
    const absorbed =
      absorbedIds.length === 0
        ? []
        : await tx<{ id: string; orderId: string | null }[]>`
            select id, order_id from sineobex.stock_movements
            where team_id = ${teamId} and id = any (${absorbedIds}::uuid[])`;
    const orderOfAbsorbed = new Map(absorbed.map((a) => [a.id, a.orderId]));
    const orderOf = (r: LogRow) =>
      r.orderId ?? (r.absorbsMovementId ? (orderOfAbsorbed.get(r.absorbsMovementId) ?? null) : null);
    const reader = scopeReader(scope);
    const orders = new Map<string, { encounterId: string; patientId: string | null } | null>();
    for (const orderId of new Set(rows.flatMap((r) => [orderOf(r)].filter((x): x is string => x !== null)))) {
      const record = await RULES.encounter_order.load(tx, teamId, orderId, false);
      const shown = record ? await orderShown(tx, reader, record) : null;
      orders.set(
        orderId,
        shown ? { encounterId: shown.attributes.encounterId as string, patientId: shown.patientId } : null,
      );
    }
    // An order line the caller may not read, the absorbing row of one included; and one whose order
    // the read could not find, which tells nothing either.
    const hiddenRow = (r: LogRow) => {
      const orderId = orderOf(r);
      const isOrderLine = r.reason === 'dispense' || r.reason === 'void' || r.reason === 'count_absorbed';
      return isOrderLine && (orderId === null || orders.get(orderId) === null);
    };

    const [bags, items, people] = await Promise.all([
      teamBags(tx, teamId),
      teamItems(tx, teamId, [...new Set(rows.map((r) => r.itemId))]),
      userRefs(
        tx,
        rows.filter((r) => !hiddenRow(r)).map((r) => r.recordedBy),
      ),
    ]);
    const lineOf = (r: LogRow): SupplyLogLineValue => {
      const item = items.get(r.itemId);
      const base = {
        day: r.day,
        reason: r.reason,
        quantity: r.quantity,
        location: {
          id: r.locationId,
          kind: r.locationKind,
          bagId: r.bagId,
          name: r.bagId ? (bags.get(r.bagId)?.name ?? null) : null,
        },
        item: { id: r.itemId, name: item?.name ?? null, unit: item?.unit ?? null },
      };
      if (hiddenRow(r))
        return {
          ...base,
          id: null,
          at: null,
          counted: null,
          note: null,
          user: null,
          encounterId: null,
          orderId: null,
          hidden: true,
        };
      const orderId = orderOf(r);
      const order = orderId ? orders.get(orderId) : null;
      return {
        ...base,
        id: r.id,
        at: r.effectiveAt.toISOString(),
        counted: r.counted,
        note: r.note,
        user: people.get(r.recordedBy) ?? null,
        encounterId: order?.encounterId ?? null,
        orderId: order ? orderId : null,
        hidden: false,
      };
    };
    const lines: SupplyLogLineValue[] = [];
    for (const day of days) {
      const ofDay = rows.filter((r) => r.day === day);
      lines.push(...ofDay.filter((r) => !hiddenRow(r)).map(lineOf));
      lines.push(
        ...ofDay
          .filter(hiddenRow)
          .map(lineOf)
          .sort(
            (a, b) =>
              byName(a.item.name ?? '', b.item.name ?? '') ||
              cmp(a.item.id, b.item.id) ||
              cmp(a.reason, b.reason) ||
              cmp(a.location.id, b.location.id) ||
              a.quantity - b.quantity,
          ),
      );
    }

    // Every patient whose visit the page showed, in its transaction (D33's shape).
    const visits = lines.filter((l) => l.encounterId !== null);
    if (visits.length > 0) {
      const patientIds = [
        ...new Set(
          visits.flatMap((l) => {
            const p = orders.get(l.orderId!)?.patientId;
            return p ? [p] : [];
          }),
        ),
      ].sort();
      await audit({ action: 'inventory.log_viewed', details: { patientIds, count: visits.length } });
    }
    return { lines, nextTo };
  });
}

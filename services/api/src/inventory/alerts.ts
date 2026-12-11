import { z } from '@hono/zod-openapi';
import type { TeamScope } from '../auth/context.ts';
import type { Tx } from '../db/database.ts';
import { Uuid } from '../routes/schemas.ts';
import { RULES } from '../sync/entities/index.ts';
import { orderShown, scopeReader } from '../sync/read-rules.ts';
import { byName, inventorySettings, minimumOf, teamBags, teamItems, userRefs } from './locations.ts';
import type { MovementReason } from './movements.ts';
import {
  alertVisibleTo,
  OUTING_WINDOW_HOURS,
  outingUnderway,
  STOCK_ALERT_KINDS,
  type AlertShown,
  type AlertSurface,
  type StockAlertKind,
} from './rules.ts';

/**
 * Stock alerts as each reader is shown them (phase 6 design 5.6, 7): "the field user sees no alert
 * during the run; the count goes negative, and the Program Admin, Logistics and the route lead are
 * alerted" (PRD main 126). Every read of an open alert asks alertVisibleTo, once, here: the
 * portal's Restock alerts and its counts on the Inventory page and a location's page, a phone's
 * list, and Home's Supplies to restock number (counts.ts), so none can show what another would not.
 * An alert opened by an order line its reader may not read is shown by its day only, by the supply
 * log's own predicate (orderLinesRead, CO-19). Names a bag and an item, never a patient: nothing is
 * logged.
 *
 * PLAN-OPEN (PL-27): who counts as "Program Admin" and "Logistics" when a stock alert is sent, with
 * custom roles and no new keys? On a phone, whoever holds inventory.manage, and the lead of the
 * alert's outing; on the portal, whoever holds inventory.view.
 * PLAN-OPEN (BM-86): is someone on the run told of a stock alert at once? No: every member of an
 * outing under way, its lead included, is held until it is over.
 * PLAN-OPEN (BM-87): does "nothing shown to the field user during the run" cover the portal? Yes:
 * the portal holds a stock alert from anyone on an outing under way, as a phone does.
 */

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * How many days before now's UTC date an outing's window can still hold now: a window runs
 * OUTING_WINDOW_HOURS from its service date's UTC midnight (TM-37), so 36 hours reach the next day's
 * noon and no further.
 */
const WINDOW_DAYS_BACK = Math.ceil(OUTING_WINDOW_HOURS / 24) - 1;

/**
 * Whether [userId] is on an outing under way at [now]: a member, the lead included, of an outing of
 * the team whose window holds now and that is not ended (outingUnderway, TM-37). Only the outings of
 * now's UTC date and the WINDOW_DAYS_BACK days before it can hold now; outingUnderway reads each
 * one exactly.
 */
export async function onRunNow(tx: Tx, teamId: string, userId: string, now: Date): Promise<boolean> {
  const day = now.toISOString().slice(0, 10);
  const outings = await tx<{ serviceDate: string; endedAt: Date | null }[]>`
    select o.service_date::text as service_date, o.ended_at from sineobex.bag_outings o
    join sineobex.bag_outing_members m on m.team_id = o.team_id and m.outing_id = o.id
    where o.team_id = ${teamId} and m.user_id = ${userId}
      and o.service_date between ${day}::date - ${WINDOW_DAYS_BACK}::int and ${day}::date`;
  return outings.some((o) => outingUnderway({ serviceDate: o.serviceDate, endedAt: o.endedAt, at: now }));
}

export interface OpenAlert {
  id: string;
  locationId: string;
  locationKind: 'bag' | 'team_stock';
  bagId: string | null;
  itemId: string;
  kind: StockAlertKind;
  openedAt: Date;
  outingId: string | null;
  balance: number;
  carried: boolean;
  /** The movement that opened it (0028's opened_by_movement_id), as orderLinesRead reads one. */
  openerReason: MovementReason;
  openerOrderId: string | null;
  openerAbsorbsMovementId: string | null;
}

export interface AlertAsShown extends OpenAlert {
  shown: AlertShown;
}

/**
 * The team's open stock alerts, each with what alertVisibleTo gives [scope]'s person on [surface]
 * now, and whether they are on an outing under way (`onRun`), which is the same whether or not
 * anything is held. Every read names the team (D146).
 */
export async function openAlertsShown(
  tx: Tx,
  scope: TeamScope,
  surface: AlertSurface,
): Promise<{ onRun: boolean; rows: AlertAsShown[] }> {
  const teamId = scope.team.teamId;
  const userId = scope.principal.userId;
  const open = await tx<OpenAlert[]>`
    select a.id, a.location_id, l.kind as location_kind, l.bag_id, a.item_id, a.kind, a.opened_at,
           a.outing_id, coalesce(b.quantity, 0)::int as balance, coalesce(b.carried, false) as carried,
           m.reason as opener_reason, m.order_id as opener_order_id,
           m.absorbs_movement_id as opener_absorbs_movement_id
    from sineobex.stock_alerts a
    join sineobex.stock_locations l on l.team_id = a.team_id and l.id = a.location_id
    join sineobex.stock_movements m on m.team_id = a.team_id and m.id = a.opened_by_movement_id
    left join sineobex.stock_balances b
      on b.team_id = a.team_id and b.location_id = a.location_id and b.item_id = a.item_id
    where a.team_id = ${teamId} and a.closed_at is null`;
  const onRun = await onRunNow(tx, teamId, userId, scope.deps.now());
  if (open.length === 0) return { onRun, rows: [] };
  const outings = [...new Set(open.flatMap((a) => (a.outingId ? [a.outingId] : [])))];
  const leads =
    outings.length === 0
      ? []
      : await tx<{ id: string; leadUserId: string }[]>`
          select id, lead_user_id from sineobex.bag_outings
          where team_id = ${teamId} and id = any (${outings}::uuid[])`;
  const leadOf = new Map(leads.map((o) => [o.id, o.leadUserId]));
  const [settings, bags] = await Promise.all([inventorySettings(tx, teamId), teamBags(tx, teamId)]);
  const rows = open.map((a) => {
    const minimum =
      a.locationKind === 'bag' && a.carried ? minimumOf(settings, bags.get(a.bagId ?? ''), a.itemId) : null;
    const shown = alertVisibleTo({
      surface,
      hasInventoryView: scope.can('inventory.view'),
      hasInventoryManage: scope.can('inventory.manage'),
      leadsAlertOuting: a.outingId !== null && leadOf.get(a.outingId) === userId,
      onOutingUnderway: onRun,
      kind: a.kind,
      minimumHolds: minimum !== null && minimum > a.balance,
    });
    return { ...a, shown };
  });
  return { onRun, rows };
}

/** A movement as CO-19 reads it: why it moved, the order it moved for, and the movement it gives back. */
export interface OrderLine {
  reason: MovementReason;
  orderId: string | null;
  absorbsMovementId: string | null;
}

/** What [scope]'s person reads of the orders some movements moved for (orderLinesRead). */
export interface OrderLinesRead {
  /** The order a movement moved for: its own, or for a count_absorbed row the order of the one it gives back. */
  orderOf: (line: OrderLine) => string | null;
  /** Each such order's visit and patient as orderShown gives them; null for one they may not read or the read did not find. */
  orders: ReadonlyMap<string, { encounterId: string; patientId: string | null } | null>;
  /**
   * Whether a movement is shown by its day only: a dispense, a void or a count_absorbed whose order
   * the reader may not read, or whose order the read could not find, which tells nothing either.
   */
  hidden: (line: OrderLine) => boolean;
}

/**
 * The one predicate the supply log and the alerts ask (CO-19, D99): which of [lines] are order lines
 * [scope]'s person may not read, and what they read of the others' orders. Such a line's minute and
 * user are its visit's time and author, which a reader of the timeline holds, so it, and an alert it
 * opened, is shown by its day only. Each order is read once, by the read rule (orderShown), and every
 * read names the team.
 */
export async function orderLinesRead(
  tx: Tx,
  scope: TeamScope,
  lines: readonly OrderLine[],
): Promise<OrderLinesRead> {
  const teamId = scope.team.teamId;
  const absorbedIds = [...new Set(lines.flatMap((l) => (l.absorbsMovementId ? [l.absorbsMovementId] : [])))];
  const absorbed =
    absorbedIds.length === 0
      ? []
      : await tx<{ id: string; orderId: string | null }[]>`
          select id, order_id from sineobex.stock_movements
          where team_id = ${teamId} and id = any (${absorbedIds}::uuid[])`;
  const orderOfAbsorbed = new Map(absorbed.map((a) => [a.id, a.orderId]));
  const orderOf = (l: OrderLine) =>
    l.orderId ?? (l.absorbsMovementId ? (orderOfAbsorbed.get(l.absorbsMovementId) ?? null) : null);
  const reader = scopeReader(scope);
  const orders = new Map<string, { encounterId: string; patientId: string | null } | null>();
  for (const orderId of new Set(lines.flatMap((l) => [orderOf(l)].filter((x): x is string => x !== null)))) {
    const record = await RULES.encounter_order.load(tx, teamId, orderId, false);
    const shown = record ? await orderShown(tx, reader, record) : null;
    orders.set(
      orderId,
      shown ? { encounterId: shown.attributes.encounterId as string, patientId: shown.patientId } : null,
    );
  }
  const hidden = (l: OrderLine) => {
    const orderId = orderOf(l);
    const isOrderLine = l.reason === 'dispense' || l.reason === 'void' || l.reason === 'count_absorbed';
    return isOrderLine && (orderId === null || orders.get(orderId) === null);
  };
  return { orderOf, orders, hidden };
}

/**
 * Which of [rows] [scope]'s person is shown by its day only: an alert whose opening movement is an
 * order line they may not read (orderLinesRead), since the minute it opened is that line's own, or
 * when the server received it. Such an alert has no `since`, only its `day`, and is listed after its
 * day's alerts with a minute. Home's number counts it as any other.
 *
 * PLAN-OPEN (CO-19): An alert opened by an order line the reader may not read is shown by its day
 * only, as its supply log line is.
 */
export async function alertsByDay(
  tx: Tx,
  scope: TeamScope,
  rows: readonly OpenAlert[],
): Promise<Set<string>> {
  const opener = (a: OpenAlert): OrderLine => ({
    reason: a.openerReason,
    orderId: a.openerOrderId,
    absorbsMovementId: a.openerAbsorbsMovementId,
  });
  const read = await orderLinesRead(tx, scope, rows.map(opener));
  return new Set(rows.filter((a) => read.hidden(opener(a))).map((a) => a.id));
}

/** The UTC date an alert opened: all of its time an alert shown by its day only tells. */
export const dayOpened = (a: { openedAt: Date }) => a.openedAt.toISOString().slice(0, 10);

const Named = z.object({ id: Uuid, name: z.string().nullable() });
const Person = z.object({ userId: Uuid, displayName: z.string() });

export const StockAlert = z
  .object({
    id: Uuid,
    kind: z.enum(STOCK_ALERT_KINDS),
    since: z.string().nullable().openapi({
      format: 'date-time',
      description: 'When it opened; null on an alert shown by its day only',
    }),
    day: z.string().openapi({ description: 'The UTC date it opened' }),
    hidden: z.boolean().openapi({
      description:
        'Opened by a dispense or void whose order the caller may not read, or by the count_absorbed that followed one: shown by its day only, after that day’s alerts with a minute, by location (team stock first, then bags A–Z), item, kind and ID, so neither its place nor the list tells its time (CO-19)',
    }),
    location: z.object({
      id: Uuid,
      kind: z.enum(['team_stock', 'bag']),
      bagId: Uuid.nullable(),
      name: z.string().nullable().openapi({ description: 'The bag’s name now; null for team stock' }),
    }),
    item: Named.extend({ unit: z.string().nullable() }),
    balance: z
      .number()
      .int()
      .optional()
      .openapi({ description: 'On the portal only: where the line stands now' }),
    outing: z
      .object({
        id: Uuid,
        name: z.string().nullable(),
        serviceDate: z.string(),
        lead: Person,
        members: z.array(Person).openapi({ description: 'Who went out, the lead among them, A–Z' }),
      })
      .nullable()
      .optional()
      .openapi({ description: 'On the portal only: who was out with the bag when it opened; null for none' }),
  })
  .openapi('StockAlert');
export type StockAlertValue = z.infer<typeof StockAlert>;

export const StockAlerts = z
  .object({
    onRun: z.boolean().openapi({
      description:
        'Whether the caller is on an outing under way: the same whether or not an alert waits for them, so a page can say why it is empty without telling that one does',
    }),
    alerts: z.array(StockAlert).openapi({
      description:
        'By UTC day, newest first; in a day, its alerts with a minute newest first, then by ID, then those shown by their day only',
    }),
  })
  .openapi('StockAlerts');

export const AlertsQuery = z.object({
  surface: z.enum(['portal', 'phone']).openapi({
    param: { name: 'surface', in: 'query' },
    description: 'Where the list is read: each is told by its own rule (design 5.6)',
  }),
});

/**
 * The rows the alerts list shows [scope]'s person on [surface]: its `shown` alerts, which listAlerts
 * places. Home's number is their count (counts.ts), so the two never drift.
 */
export async function alertsListed(tx: Tx, scope: TeamScope, surface: AlertSurface) {
  const { onRun, rows } = await openAlertsShown(tx, scope, surface);
  return { onRun, rows: rows.filter((r) => r.shown === 'shown') };
}

/**
 * GET /v1/inventory/alerts?surface=: the portal's for inventory.view, which the route checked; a
 * phone's for any member. Each alert names its bag and item; the portal's also its balance and who
 * was out with the bag. One opened by an order line the caller may not read is shown by its day
 * only (alertsByDay). Names no patient: no audit.
 */
export function listAlerts(scope: TeamScope, surface: AlertSurface): Promise<z.infer<typeof StockAlerts>> {
  return scope.tx(async (tx) => {
    const teamId = scope.team.teamId;
    const { onRun, rows } = await alertsListed(tx, scope, surface);
    const [bags, items, byDay] = await Promise.all([
      teamBags(tx, teamId),
      teamItems(
        tx,
        teamId,
        rows.map((r) => r.itemId),
      ),
      alertsByDay(tx, scope, rows),
    ]);
    const bagName = (r: OpenAlert) => (r.bagId ? (bags.get(r.bagId)?.name ?? '') : '');
    const itemName = (r: OpenAlert) => items.get(r.itemId)?.name ?? '';
    // By day, newest first; in a day, the alerts with a minute newest first, then those shown by their
    // day only, by where and what they are, so neither their place nor the list tells their time.
    const listed = [...rows].sort(
      (a, b) =>
        cmp(dayOpened(b), dayOpened(a)) ||
        Number(byDay.has(a.id)) - Number(byDay.has(b.id)) ||
        (byDay.has(a.id)
          ? Number(a.locationKind === 'bag') - Number(b.locationKind === 'bag') ||
            byName(bagName(a), bagName(b)) ||
            cmp(a.locationId, b.locationId) ||
            byName(itemName(a), itemName(b)) ||
            cmp(a.itemId, b.itemId) ||
            cmp(a.kind, b.kind) ||
            cmp(a.id, b.id)
          : b.openedAt.getTime() - a.openedAt.getTime() || cmp(a.id, b.id)),
    );
    const outingIds = [...new Set(listed.flatMap((r) => (r.outingId ? [r.outingId] : [])))];
    const outings =
      surface === 'portal' && outingIds.length > 0
        ? await tx<{ id: string; name: string | null; serviceDate: string; leadUserId: string }[]>`
            select id, name, service_date::text as service_date, lead_user_id from sineobex.bag_outings
            where team_id = ${teamId} and id = any (${outingIds}::uuid[])`
        : [];
    const members =
      outings.length > 0
        ? await tx<{ outingId: string; userId: string }[]>`
            select outing_id, user_id from sineobex.bag_outing_members
            where team_id = ${teamId} and outing_id = any (${outings.map((o) => o.id)}::uuid[])`
        : [];
    const people = await userRefs(tx, [...outings.map((o) => o.leadUserId), ...members.map((m) => m.userId)]);
    const person = (id: string) => people.get(id) ?? { userId: id, displayName: '' };
    const alerts = listed.map((r): StockAlertValue => {
      const item = items.get(r.itemId);
      const hidden = byDay.has(r.id);
      const base: StockAlertValue = {
        id: r.id,
        kind: r.kind,
        since: hidden ? null : r.openedAt.toISOString(),
        day: dayOpened(r),
        hidden,
        location: {
          id: r.locationId,
          kind: r.locationKind,
          bagId: r.bagId,
          name: r.bagId ? (bags.get(r.bagId)?.name ?? null) : null,
        },
        item: { id: r.itemId, name: item?.name ?? null, unit: item?.unit ?? null },
      };
      if (surface === 'phone') return base;
      const outing = r.outingId ? outings.find((o) => o.id === r.outingId) : undefined;
      return {
        ...base,
        balance: r.balance,
        outing: outing
          ? {
              id: outing.id,
              name: outing.name,
              serviceDate: outing.serviceDate,
              lead: person(outing.leadUserId),
              // A–Z, as the outings list orders them.
              members: members
                .filter((m) => m.outingId === outing.id)
                .map((m) => person(m.userId))
                .sort((a, b) => byName(a.displayName, b.displayName) || (a.userId < b.userId ? -1 : 1)),
            }
          : null,
      };
    });
    return { onRun, alerts };
  });
}

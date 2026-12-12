/**
 * The rules of stock, its alerts and the outings a movement falls on (phase 6 design 5.2, 5.3, 5.6).
 * Pure: no database, no clock, no network. packages/contract/test-vectors/stock-rules.json holds
 * every answer; the phone's apps/mobile/lib/inventory/rules.dart gives the same ones for the three
 * it needs too (outingOver, outingUnderway, alertVisibleTo).
 */

/** The kinds of stock alert, in the order alertEffect lists them (0028's check). */
export const STOCK_ALERT_KINDS = ['negative', 'below_minimum'] as const;
export type StockAlertKind = (typeof STOCK_ALERT_KINDS)[number];

/** How long an outing's window runs from its service date's UTC midnight, unless it ends sooner (TM-37). */
export const OUTING_WINDOW_HOURS = 36;

/** An instant as a phone sends it or the database reads it: ISO 8601 text, or a Date. */
export type Instant = string | Date;

// An instant to the millisecond: Date.parse keeps three digits of a second, and the phone floors to
// the same, so an instant the database kept to the microsecond gets one answer on both sides.
const msOf = (t: Instant): number => {
  const ms = typeof t === 'string' ? Date.parse(t) : t.getTime();
  // A time read wrong would hold an outing open, or close it, for good: refused, never guessed at.
  if (Number.isNaN(ms)) throw new RangeError('not an instant');
  return ms;
};

/** A service date's UTC midnight: teams have no time zone yet (TM-37). */
const midnightOf = (serviceDate: string): number => {
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(serviceDate) ? Date.parse(`${serviceDate}T00:00:00Z`) : Number.NaN;
  // A date read wrong would hold an outing open, or close it, for good: refused, never guessed at.
  // Date.parse takes some days that are no day as others (30 February as 2 March), so it must read back.
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== serviceDate)
    throw new RangeError('not a service date');
  return ms;
};

export interface AlertEffect {
  open: StockAlertKind[];
  close: StockAlertKind[];
}

/** Whether a kind's line is under: below 0, or below a minimum that counts. */
const under = (kind: StockAlertKind, after: number, minimum: number | null) =>
  kind === 'negative' ? after < 0 : minimum !== null && after < minimum;

/**
 * Which alerts a movement opens and closes (5.2), read under the team lock after the movement, with
 * the balance it left (`after`) and the bag's current minimum for the item: null when none is set,
 * minimums are off or the bag does not carry the item. An alert follows where the line stands, not
 * only a crossing: a kind opens when its line is under and no alert of the kind is open, and an open
 * one closes when its line no longer is. So a minimum raised or lowered in the portal counts at the
 * item's next movement, and no movement meets 0028's one-open index.
 */
export function alertEffect(i: {
  openKinds: readonly StockAlertKind[];
  after: number;
  minimum: number | null;
}): AlertEffect {
  return {
    open: STOCK_ALERT_KINDS.filter((k) => under(k, i.after, i.minimum) && !i.openKinds.includes(k)),
    close: STOCK_ALERT_KINDS.filter((k) => !under(k, i.after, i.minimum) && i.openKinds.includes(k)),
  };
}

/** A count line's movement: what makes the balance the count. A line that matches is a row of 0 (4.2). */
export function countDelta(i: { counted: number; current: number }): number {
  return i.counted - i.current;
}

/**
 * Whether a dispense or a void that arrives late was already held by a count (5.2): a set-up,
 * recount or not-carried row of its item at its location taken after the movement's own time. Sums
 * commute and a count does not, so such a movement is followed by its `count_absorbed`. A count at
 * the movement's own instant is not after it.
 */
export function absorbs(i: { movementAt: Instant; countsAt: readonly Instant[] }): boolean {
  const at = msOf(i.movementAt);
  return i.countsAt.some((count) => msOf(count) > at);
}

/** An outing as its window reads it: its service date (YYYY-MM-DD) and when it was ended, if it was. */
export interface OutingWindow {
  serviceDate: string;
  endedAt: Instant | null;
}

/**
 * Whether an outing is over at `at`: ended then or before, or 36 hours past its service date's UTC
 * midnight (TM-37). Read with now for who is on a run, and with a movement's time for which outing
 * the movement is on.
 */
export function outingOver(i: OutingWindow & { at: Instant }): boolean {
  // Read first, so a date that is no day is refused even for an outing that has ended.
  const closes = midnightOf(i.serviceDate) + OUTING_WINDOW_HOURS * 3_600_000;
  const at = msOf(i.at);
  if (i.endedAt !== null && msOf(i.endedAt) <= at) return true;
  return at >= closes;
}

/**
 * Whether an outing is under way at `at`: its window has begun and it is not over. In US zones a
 * run's evening is already inside the next day's window, so two can be under way at once.
 */
export function outingUnderway(i: OutingWindow & { at: Instant }): boolean {
  return msOf(i.at) >= midnightOf(i.serviceDate) && !outingOver(i);
}

/**
 * The outing a movement is on (5.2): of the outings the server found for it (by its bag, or by the
 * order's author for team stock), those under way at the movement's time; the one the order names
 * when it is among them, else the one with the earliest service date, the lower ID on a tie. The
 * phone's word only chooses among what the server found. Read at the movement's time, so an order
 * given during a run that synced after it ended is on that run.
 */
export function outingOf(i: {
  at: Instant;
  named: string | null;
  outings: readonly (OutingWindow & { id: string })[];
}): string | null {
  const underway = i.outings.filter((o) => outingUnderway({ ...o, at: i.at }));
  if (i.named !== null && underway.some((o) => o.id === i.named)) return i.named;
  const first = underway.reduce<(typeof underway)[number] | null>(
    (best, o) =>
      best === null ||
      o.serviceDate < best.serviceDate ||
      (o.serviceDate === best.serviceDate && o.id < best.id)
        ? o
        : best,
    null,
  );
  return first?.id ?? null;
}

/** Where an alert is read: the portal, or a phone (a push asks as a phone). */
export type AlertSurface = 'portal' | 'phone';
/** Held: the reader is told once their run is over. Hidden: never. */
export type AlertShown = 'shown' | 'held' | 'hidden';

/**
 * Who is shown a stock alert, and when (5.6): "the field user sees no alert during the run; ... the
 * Program Admin, Logistics and the route lead are alerted" (PRD main 126). A below-minimum alert
 * whose minimum no longer holds (minimums off, the bag no longer carrying the item, its current
 * minimum not above its balance) is hidden everywhere, so lowering a minimum quiets it at once. The
 * portal shows an alert to inventory.view; a phone and a push to whoever holds inventory.manage and
 * to the lead of the alert's outing (PL-27). Anyone on an outing under way, its lead included, is
 * held until it is over, on every surface (BM-86, BM-87).
 */
export function alertVisibleTo(i: {
  surface: AlertSurface;
  hasInventoryView: boolean;
  hasInventoryManage: boolean;
  leadsAlertOuting: boolean;
  onOutingUnderway: boolean;
  kind: StockAlertKind;
  /** Read for a below_minimum alert only: its line is still under its current minimum. */
  minimumHolds: boolean;
}): AlertShown {
  if (i.kind === 'below_minimum' && !i.minimumHolds) return 'hidden';
  const told = i.surface === 'portal' ? i.hasInventoryView : i.hasInventoryManage || i.leadsAlertOuting;
  if (!told) return 'hidden';
  return i.onOutingUnderway ? 'held' : 'shown';
}

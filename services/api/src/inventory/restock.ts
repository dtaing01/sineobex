import { randomUUID } from 'node:crypto';
import { z } from '@hono/zod-openapi';
import type { AuditFn, TeamScope } from '../auth/context.ts';
import type { Tx } from '../db/database.ts';
import { conflict, invalid, notFound } from '../lib/errors.ts';
import { Uuid } from '../routes/schemas.ts';
import { lockTeamWrites } from '../sync/locks.ts';
import { teamBags, teamItems } from './locations.ts';
import { writeMovement, type MovementInput, type MovementReason } from './movements.ts';

/**
 * The portal's restocks and receipts (phase 6 design 4.2, 5.2, 7), for inventory.manage, which the
 * routes checked. Each is an act whose form makes its ID once (D115): every row it writes holds the
 * ID (`stock_movements.act_id`), so the same act sent again answers the balances it moved and writes
 * nothing more, and an ID another act of the team holds is 409 `id_taken`. Each takes the team lock
 * first, writes its movements through the one writer, one row a statement, and audits in its
 * transaction. Every read names the team (D146). The act's helpers here are the counts' too.
 */

/** How many of an item one line moves: 0028's check holds a movement to it. */
export const LINE_QUANTITY_MAX = 9999;
/** The most lines one act holds: as many items as a bag's minimums can list (phase 5's bag body). */
export const ACT_LINES_MAX = 200;

export const ActId = Uuid.openapi({
  description: 'The act’s ID, made once per form (D115): the same act sent again writes nothing more',
});

const eachItemOnce = (lines: readonly { itemId: string }[]) =>
  new Set(lines.map((l) => l.itemId.toLowerCase())).size === lines.length;

/** An act's lines: one item at least, each item once, so no two rows of an act are of one line. */
export const actLines = <T extends z.ZodType<{ itemId: string }>>(line: T) =>
  z.array(line).min(1).max(ACT_LINES_MAX).refine(eachItemOnce, { message: 'each item once' });

const MoveLine = z.object({
  itemId: Uuid,
  quantity: z.number().int().min(1).max(LINE_QUANTITY_MAX).openapi({ description: 'In the item’s unit' }),
});

export const RestockBody = z
  .object({
    id: ActId,
    bagId: Uuid,
    source: z.enum(['team_stock', 'outside']).openapi({
      description:
        'team_stock: team stock gives what the bag gains. outside: the bag gains it and team stock gives nothing (TM-38)',
    }),
    lines: actLines(MoveLine),
  })
  .openapi('RestockBody');
export type RestockInput = z.infer<typeof RestockBody>;

export const ReceiptBody = z.object({ id: ActId, lines: actLines(MoveLine) }).openapi('ReceiptBody');
export type ReceiptInput = z.infer<typeof ReceiptBody>;

export const StockBalance = z
  .object({
    locationId: Uuid,
    itemId: Uuid,
    quantity: z
      .number()
      .int()
      .openapi({ description: 'The sum of its movements there now; it may be under 0' }),
  })
  .openapi('StockBalance');
export type StockBalanceValue = z.infer<typeof StockBalance>;

export const StockBalances = z
  .object({
    balances: z.array(StockBalance).openapi({
      description:
        'Each line’s balance now, at every location the act moved it, in the order of its lines (a restock’s bag first)',
    }),
  })
  .openapi('StockBalances');
export type StockBalancesValue = z.infer<typeof StockBalances>;

// ------------------------------------------------------------------------------------------------
// An act and the rows it wrote
// ------------------------------------------------------------------------------------------------

/** A movement an act wrote, as the same act sent again is compared with it. */
export interface ActRow {
  locationId: string;
  bagId: string | null;
  itemId: string;
  reason: MovementReason;
  quantity: number;
  counted: number | null;
  note: string | null;
  recordedBy: string;
}

/**
 * The rows the team's act under [actId] wrote: none when no act of the team holds the ID. Another
 * team's act under it is none of this team's (0028's one_per_act names the team). A count_absorbed
 * row holds no act's ID, so these are the act's own rows. Read after the team lock, so no act of the
 * team takes the ID between this read and the act's writes.
 */
export async function actRows(tx: Tx, teamId: string, actId: string): Promise<ActRow[]> {
  return tx<ActRow[]>`
    select m.location_id, l.bag_id, m.item_id, m.reason, m.quantity, m.counted, m.note, m.recorded_by
    from sineobex.stock_movements m
    join sineobex.stock_locations l on l.team_id = m.team_id and l.id = m.location_id
    where m.team_id = ${teamId} and m.act_id = ${actId}`;
}

/** Whether [rows] are the rows an act would write as [want] says, each by [userId]: its own form sent again. */
export function sameAct(
  rows: readonly ActRow[],
  want: readonly string[],
  keyOf: (r: ActRow) => string,
  userId: string,
): boolean {
  if (rows.some((r) => r.recordedBy !== userId)) return false;
  const have = rows.map(keyOf).sort();
  const wanted = [...want].sort();
  return have.length === wanted.length && have.every((k, i) => k === wanted[i]);
}

export const idTaken = () =>
  conflict('id_taken', 'This form was already sent with other lines. Open the page again to start afresh.');

/** A row's key as a restock or a receipt compares it: where, what, how many and why. */
const moveKey = (r: Pick<ActRow, 'reason' | 'bagId' | 'itemId' | 'quantity'>) =>
  `${r.reason}|${r.bagId ?? 'team_stock'}|${r.itemId}|${r.quantity}`;

/** The balances of [pairs], in their order; a line that never moved there holds 0. */
export async function balancesOf(
  tx: Tx,
  teamId: string,
  pairs: readonly { locationId: string; itemId: string }[],
): Promise<StockBalanceValue[]> {
  const rows = await tx<StockBalanceValue[]>`
    select location_id, item_id, quantity from sineobex.stock_balances
    where team_id = ${teamId}
      and (location_id, item_id) in (
        select * from unnest(${pairs.map((p) => p.locationId)}::uuid[], ${pairs.map((p) => p.itemId)}::uuid[]))`;
  const held = new Map(rows.map((r) => [`${r.locationId}|${r.itemId}`, r.quantity]));
  return pairs.map((p) => ({ ...p, quantity: held.get(`${p.locationId}|${p.itemId}`) ?? 0 }));
}

/**
 * The items of an act's lines, each an active item preset of the team: an item it retired, or one it
 * never held, is 422 `item_unknown` (a stock of an item the team no longer offers is a count's to
 * correct, not a restock's to add to).
 */
async function activeItems(tx: Tx, teamId: string, itemIds: readonly string[]): Promise<void> {
  const items = await teamItems(tx, teamId, itemIds);
  if (itemIds.some((id) => items.get(id)?.state !== 'active'))
    throw invalid(
      'item_unknown',
      'An item in this list isn’t one of your team’s supplies now. Open the page again.',
    );
}

/** A movement the desk makes: at the server's time, by its clock, on no device or change. */
const deskMove = (
  scope: TeamScope,
  m: Pick<MovementInput, 'bagId' | 'itemId' | 'quantity' | 'reason' | 'pairId' | 'actId'>,
): MovementInput => ({
  teamId: scope.team.teamId,
  ...m,
  at: null,
  receivedAt: null,
  recordedBy: scope.principal.userId,
  clockVerified: true,
  deviceId: null,
  changeId: null,
  namedOuting: null,
});

// ------------------------------------------------------------------------------------------------
// Restock and receive
// ------------------------------------------------------------------------------------------------

/**
 * POST /v1/inventory/restocks: a bag gains each line's quantity. From team stock, each line is two
 * rows sharing a `pair_id`, team stock's `restock_out` (taken away) and the bag's `restock_in`; from
 * outside, the bag's `restock_in` alone, with none. 404 for a bag the team does not hold, 409
 * `bag_archived` for one it archived, 422 `item_unknown`. Logged as `inventory.restocked` with the
 * bag's location, the source, the line count and the total.
 *
 * PLAN-OPEN (TM-38): do restocks ever come from outside team stock (PRD main 967)? Allowed, as
 * `source: outside`: the bag gains the items and team stock loses none.
 */
export function restock(scope: TeamScope, input: RestockInput): Promise<StockBalancesValue> {
  const teamId = scope.team.teamId;
  // IDs as the database writes them, so a capital never makes another act or line.
  const actId = input.id.toLowerCase();
  const bagId = input.bagId.toLowerCase();
  const lines = input.lines.map((l) => ({ itemId: l.itemId.toLowerCase(), quantity: l.quantity }));
  const fromStock = input.source === 'team_stock';
  const want = lines.flatMap((l) => [
    ...(fromStock ? [moveKey({ reason: 'restock_out', bagId: null, ...l, quantity: -l.quantity })] : []),
    moveKey({ reason: 'restock_in', bagId, ...l }),
  ]);
  return scope.tx(async (tx, audit) => {
    await lockTeamWrites(tx, teamId);
    const sent = await actRows(tx, teamId, actId);
    if (sent.length > 0) {
      if (!sameAct(sent, want, moveKey, scope.principal.userId)) throw idTaken();
      return { balances: await balancesOf(tx, teamId, linePairs(lines, sent)) };
    }
    const bag = (await teamBags(tx, teamId)).get(bagId);
    if (!bag) throw notFound('bag');
    if (bag.state === 'archived')
      throw conflict('bag_archived', 'This bag is archived, so it can’t be restocked. Restore it first.');
    await activeItems(
      tx,
      teamId,
      lines.map((l) => l.itemId),
    );
    const written: { locationId: string; bagId: string | null }[] = [];
    for (const l of lines) {
      const pairId = fromStock ? randomUUID() : null;
      if (fromStock) {
        const out = await writeMovement(
          tx,
          audit,
          deskMove(scope, { bagId: null, ...l, quantity: -l.quantity, reason: 'restock_out', pairId, actId }),
        );
        written.push({ locationId: out.locationId, bagId: null });
      }
      const into = await writeMovement(
        tx,
        audit,
        deskMove(scope, { bagId, ...l, reason: 'restock_in', pairId, actId }),
      );
      written.push({ locationId: into.locationId, bagId });
    }
    await logAct(audit, 'inventory.restocked', bagId, {
      locationId: bagId,
      source: input.source,
      lineCount: lines.length,
      total: lines.reduce((sum, l) => sum + l.quantity, 0),
    });
    return { balances: await balancesOf(tx, teamId, linePairs(lines, written)) };
  });
}

/** POST /v1/inventory/receipts: team stock gains each line's quantity, a `received` row each. */
export function receive(scope: TeamScope, input: ReceiptInput): Promise<StockBalancesValue> {
  const teamId = scope.team.teamId;
  const actId = input.id.toLowerCase();
  const lines = input.lines.map((l) => ({ itemId: l.itemId.toLowerCase(), quantity: l.quantity }));
  const want = lines.map((l) => moveKey({ reason: 'received', bagId: null, ...l }));
  return scope.tx(async (tx, audit) => {
    await lockTeamWrites(tx, teamId);
    const sent = await actRows(tx, teamId, actId);
    if (sent.length > 0) {
      if (!sameAct(sent, want, moveKey, scope.principal.userId)) throw idTaken();
      return { balances: await balancesOf(tx, teamId, linePairs(lines, sent)) };
    }
    await activeItems(
      tx,
      teamId,
      lines.map((l) => l.itemId),
    );
    const written: { locationId: string; bagId: null }[] = [];
    for (const l of lines) {
      const moved = await writeMovement(
        tx,
        audit,
        deskMove(scope, { bagId: null, ...l, reason: 'received', actId }),
      );
      written.push({ locationId: moved.locationId, bagId: null });
    }
    await logAct(audit, 'inventory.received', written[0]!.locationId, {
      locationId: written[0]!.locationId,
      lineCount: lines.length,
      total: lines.reduce((sum, l) => sum + l.quantity, 0),
    });
    return { balances: await balancesOf(tx, teamId, linePairs(lines, written)) };
  });
}

/**
 * Each line's (location, item), the bag's before team stock's, from the locations an act wrote at:
 * its rows, or the rows it found sent already.
 */
function linePairs(
  lines: readonly { itemId: string }[],
  rows: readonly { locationId: string; bagId: string | null }[],
): { locationId: string; itemId: string }[] {
  const bag = rows.find((r) => r.bagId !== null)?.locationId;
  const stock = rows.find((r) => r.bagId === null)?.locationId;
  return lines.flatMap((l) => [
    ...(bag ? [{ locationId: bag, itemId: l.itemId }] : []),
    ...(stock ? [{ locationId: stock, itemId: l.itemId }] : []),
  ]);
}

/** An act's event: its location, and counts and listed values only (design 9). */
export const logAct = (
  audit: AuditFn,
  action: string,
  locationId: string,
  details: Record<string, unknown>,
) => audit({ action, entity: 'stock_location', entityId: locationId, details });

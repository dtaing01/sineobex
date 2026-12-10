import { z } from '@hono/zod-openapi';
import type { TeamScope } from '../auth/context.ts';
import type { Tx } from '../db/database.ts';
import { conflict, invalid, notFound } from '../lib/errors.ts';
import { Uuid } from '../routes/schemas.ts';
import { lockTeamWrites } from '../sync/locks.ts';
import { namedLocation, teamItems } from './locations.ts';
import { writeMovement } from './movements.ts';
import { stockAt, type LocationStockValue } from './reads.ts';
import {
  ActId,
  actLines,
  actRows,
  balancesOf,
  idTaken,
  LINE_QUANTITY_MAX,
  logAct,
  sameAct,
  type ActRow,
  type StockBalancesValue,
} from './restock.ts';
import { countDelta } from './rules.ts';

/**
 * The portal's counts (phase 6 design 4.2, 5.2, 7): a location's set-up count, a count correction
 * and an item taken off a location's list (Not carried). Each is an act whose ID its rows hold
 * (D115), under the team lock first, audited in its transaction. A count records what was there when
 * it was taken: under the lock it reads each line's balance and writes one row of counted − that
 * balance (countDelta), a line that matches as a row of 0, so every count holds its act's ID, ends
 * Recount due and absorbs a late order of its items (5.2). Every read names the team (D146).
 *
 * PLAN-OPEN (PL-31): who may correct a count, or take an item off a bag's list, with no new keys?
 * `inventory.manage` and `team.manage_users`, PL-19's Program Admin; Logistics records set-up counts
 * and corrects nothing. The reason is kept with each row and shown in the supply log, never audited.
 *
 * PLAN-OPEN (BM-97): do teams require periodic recounts, and how often? Every count, a line that
 * matched included, ends a location's Recount due, which the team's `recountDays` sets (locations.ts).
 */

/**
 * The most a count may say it counted of an item. A line whose row would move its balance by more
 * than a movement holds (0028: 9999) is refused as count_out_of_range, never left to the check.
 */
const COUNTED_MAX = 99_999;

/** A correction's or a removal's reason: 3 to 300 characters once trimmed (PL-14's rule). */
const ReasonText = z
  .string()
  .max(1000)
  .openapi({ description: 'Why: 3 to 300 characters once trimmed; shown in the supply log, never audited' });

export const CountBody = z
  .object({
    id: ActId,
    locationId: Uuid.nullable().openapi({ description: 'The location counted; null for team stock' }),
    kind: z.enum(['setup', 'correction']).openapi({
      description:
        'setup: the location’s first count, once. correction: a count of a location set up, with a reason',
    }),
    reason: ReasonText.nullable()
      .optional()
      .openapi({ description: 'A correction’s, and only a correction’s' }),
    lines: actLines(
      z.object({
        itemId: Uuid,
        counted: z.number().int().min(0).max(COUNTED_MAX).openapi({ description: 'In the item’s unit' }),
      }),
    ),
  })
  .openapi('CountBody');
export type CountInput = z.infer<typeof CountBody>;

export const NotCarriedParams = z.object({
  id: Uuid.openapi({ param: { name: 'id', in: 'path' }, description: 'The location' }),
  itemId: Uuid.openapi({ param: { name: 'itemId', in: 'path' } }),
});

export const NotCarriedBody = z.object({ id: ActId, reason: ReasonText }).openapi('NotCarriedBody');
export type NotCarriedInput = z.infer<typeof NotCarriedBody>;

/** A reason as stored: trimmed, 3 to 300 characters as Postgres counts them, or a refusal. */
function reasonOf(text: string | null | undefined): string {
  const reason = text?.trim() ?? '';
  const length = [...reason].length;
  if (length < 3 || length > 300)
    throw invalid('reason_invalid', 'Say why in 3 to 300 characters. Don’t put patient names here.');
  return reason;
}

/** A row's key as a count compares it: where, what, what was counted, why and its kind. */
const countKey = (r: Pick<ActRow, 'reason' | 'bagId' | 'itemId' | 'counted' | 'note'>) =>
  `${r.reason}|${r.bagId ?? 'team_stock'}|${r.itemId}|${r.counted}|${r.note ?? ''}`;

/** The location a count names: team stock for null, else a location or bag of the team, or none. */
async function countedLocation(
  tx: Tx,
  teamId: string,
  id: string | null,
): Promise<{ locationId: string | null; bagId: string | null } | null> {
  if (id === null) {
    const [stock] = await tx<{ id: string }[]>`
      select id from sineobex.stock_locations where team_id = ${teamId} and kind = 'team_stock'`;
    return { locationId: stock?.id ?? null, bagId: null };
  }
  const named = await namedLocation(tx, teamId, id);
  return named && { locationId: named.locationId, bagId: named.bagId };
}

/** Each line's balance at [locationId] now, 0 where it never moved; read under the team lock. */
async function balancesAt(
  tx: Tx,
  teamId: string,
  locationId: string | null,
  itemIds: readonly string[],
): Promise<Map<string, number>> {
  const rows =
    locationId === null
      ? []
      : await tx<{ itemId: string; quantity: number }[]>`
          select item_id, quantity from sineobex.stock_balances
          where team_id = ${teamId} and location_id = ${locationId} and item_id = any (${[...itemIds]}::uuid[])`;
  const held = new Map(rows.map((r) => [r.itemId, r.quantity]));
  return new Map(itemIds.map((id) => [id, held.get(id) ?? 0]));
}

const outOfRange = () =>
  invalid(
    'count_out_of_range',
    `A count can change a balance by at most ${LINE_QUANTITY_MAX.toLocaleString('en-US')} at once.`,
  );

/**
 * POST /v1/inventory/counts: a set-up count (kind `setup`, once per location: 409 `already_set_up`
 * when it was set up since the form opened) or a correction (kind `correction`, of a location set
 * up: 409 `not_set_up`, with a reason kept on each row). The route asked for `team.manage_users`
 * before a correction, as for every key a count names. 404 for a location the team does not hold,
 * 422 `item_unknown` for an item that is not one of its item presets, `reason_invalid` for a set-up
 * with a reason or a correction without one, `count_out_of_range` for a line that would move more
 * than a movement holds. Logged as `inventory.set_up {locationId, lineCount}`, or as
 * `inventory.recounted` with each line's `{itemId, before, after}` and never the reason.
 */
export function recordCount(scope: TeamScope, input: CountInput): Promise<StockBalancesValue> {
  const teamId = scope.team.teamId;
  const actId = input.id.toLowerCase();
  const setup = input.kind === 'setup';
  if (setup && (input.reason ?? '').trim() !== '')
    throw invalid('reason_invalid', 'A set-up count has no reason. Leave it empty.');
  const note = setup ? null : reasonOf(input.reason);
  const reason = setup ? 'setup_count' : 'recount';
  const lines = input.lines.map((l) => ({ itemId: l.itemId.toLowerCase(), counted: l.counted }));
  return scope.tx(async (tx, audit) => {
    await lockTeamWrites(tx, teamId);
    const sent = await actRows(tx, teamId, actId);
    const at = await countedLocation(tx, teamId, input.locationId?.toLowerCase() ?? null);
    if (sent.length > 0) {
      const want = lines.map((l) => countKey({ reason, bagId: at?.bagId ?? null, ...l, note }));
      if (!at || !sameAct(sent, want, countKey, scope.principal.userId)) throw idTaken();
      return { balances: await balancesOf(tx, teamId, linesAt(sent[0]!.locationId, lines)) };
    }
    if (!at) throw notFound('location');
    const [counted] =
      at.locationId === null
        ? []
        : await tx`
            select 1 from sineobex.stock_movements
            where team_id = ${teamId} and location_id = ${at.locationId} and reason = 'setup_count' limit 1`;
    if (setup && counted)
      throw conflict(
        'already_set_up',
        'Someone set this up while you were counting. Open it again to see its count.',
      );
    if (!setup && !counted)
      throw conflict(
        'not_set_up',
        'This hasn’t been set up yet, so there’s no count to correct. Set it up first.',
      );
    const items = await teamItems(
      tx,
      teamId,
      lines.map((l) => l.itemId),
    );
    if (lines.some((l) => !items.has(l.itemId)))
      throw invalid(
        'item_unknown',
        'An item in this list isn’t one of your team’s supplies. Open the page again.',
      );
    // Read under the team lock: a movement written while this count waited for it is counted.
    const before = await balancesAt(
      tx,
      teamId,
      at.locationId,
      lines.map((l) => l.itemId),
    );
    const moves = lines.map((l) => ({
      ...l,
      before: before.get(l.itemId)!,
      quantity: countDelta({ counted: l.counted, current: before.get(l.itemId)! }),
    }));
    if (moves.some((m) => Math.abs(m.quantity) > LINE_QUANTITY_MAX)) throw outOfRange();
    let locationId = at.locationId;
    for (const m of moves) {
      const written = await writeMovement(tx, audit, {
        teamId,
        bagId: at.bagId,
        itemId: m.itemId,
        quantity: m.quantity,
        reason,
        counted: m.counted,
        note,
        actId,
        at: null,
        receivedAt: null,
        recordedBy: scope.principal.userId,
        clockVerified: true,
        deviceId: null,
        changeId: null,
        namedOuting: null,
      });
      locationId = written.locationId;
    }
    await logAct(
      audit,
      setup ? 'inventory.set_up' : 'inventory.recounted',
      locationId!,
      setup
        ? { locationId, lineCount: lines.length }
        : { locationId, lines: moves.map((m) => ({ itemId: m.itemId, before: m.before, after: m.counted })) },
    );
    return { balances: await balancesOf(tx, teamId, linesAt(locationId!, lines)) };
  });
}

const linesAt = (locationId: string, lines: readonly { itemId: string }[]) =>
  lines.map((l) => ({ locationId, itemId: l.itemId }));

/**
 * POST /v1/inventory/locations/{id}/items/{itemId}/not-carried: the location no longer lists the
 * item. One `not_carried` row of −its balance, counted 0, the reason its note: what is left of it is
 * taken off with it. Needs what a correction needs, which the route asked for. 404 for a location the
 * team does not hold or an item it never held there; 422 `reason_invalid`. Logged as
 * `inventory.not_carried {locationId, itemId, before}`, never the reason. Answers the location's stock.
 */
export function markNotCarried(
  scope: TeamScope,
  id: string,
  itemId: string,
  input: NotCarriedInput,
): Promise<LocationStockValue> {
  const teamId = scope.team.teamId;
  const actId = input.id.toLowerCase();
  const item = itemId.toLowerCase();
  const note = reasonOf(input.reason);
  return scope.tx(async (tx, audit) => {
    await lockTeamWrites(tx, teamId);
    const sent = await actRows(tx, teamId, actId);
    const named = await namedLocation(tx, teamId, id);
    if (sent.length > 0) {
      const want = [
        countKey({ reason: 'not_carried', bagId: named?.bagId ?? null, itemId: item, counted: 0, note }),
      ];
      if (!named || !sameAct(sent, want, countKey, scope.principal.userId)) throw idTaken();
      return stockAt(tx, scope, { locationId: sent[0]!.locationId, bagId: named.bagId });
    }
    if (!named) throw notFound('location');
    const [held] =
      named.locationId === null
        ? []
        : await tx<{ quantity: number }[]>`
            select quantity from sineobex.stock_balances
            where team_id = ${teamId} and location_id = ${named.locationId} and item_id = ${item}`;
    if (!held) throw notFound('item');
    if (Math.abs(held.quantity) > LINE_QUANTITY_MAX) throw outOfRange();
    const written = await writeMovement(tx, audit, {
      teamId,
      bagId: named.bagId,
      itemId: item,
      quantity: -held.quantity,
      reason: 'not_carried',
      counted: 0,
      note,
      actId,
      at: null,
      receivedAt: null,
      recordedBy: scope.principal.userId,
      clockVerified: true,
      deviceId: null,
      changeId: null,
      namedOuting: null,
    });
    await logAct(audit, 'inventory.not_carried', written.locationId, {
      locationId: written.locationId,
      itemId: item,
      before: held.quantity,
    });
    return stockAt(tx, scope, { locationId: written.locationId, bagId: named.bagId });
  });
}

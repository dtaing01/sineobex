import { z } from '@hono/zod-openapi';
import type { TeamScope } from '../auth/context.ts';
import { Uuid } from '../routes/schemas.ts';
import { RULES } from '../sync/entities/index.ts';
import { orderShown, scopeReader } from '../sync/read-rules.ts';
import type { StoredRecord } from '../sync/records.ts';
import { REVIEW_FLAGS } from './rules.ts';

/**
 * The orders to review (phase 6 design 7, 8, 9): GET /v1/team/orders-to-review, for team.view_audit,
 * which the route checked. Each order the server flagged when it took it, or whose orderer overrode
 * an allergy stop, that the one order rule (orderShown) gives the reader: its IDs, flags, author and
 * time, never a reason, neither the override's nor a void's, which the visit read gives whoever may
 * read them. Listed newest first by the order's own time, a page at a time. Each read is logged
 * order.review_viewed with every patient its page names (D33's shape), in its transaction, so one
 * whose event cannot be written shows nothing. Every read names the team (D146).
 */

/** A page holds this many orders, and reads on past those left out until it does or the list ends. */
export const ORDERS_TO_REVIEW_PAGE = 50;

export const OrdersToReviewQuery = z.object({
  afterId: Uuid.optional().openapi({ description: 'The previous page’s nextAfterId' }),
});
export type OrdersToReviewQueryValue = z.infer<typeof OrdersToReviewQuery>;

export const OrderToReview = z
  .object({
    id: Uuid.openapi({ description: 'The order' }),
    encounterId: Uuid.openapi({ description: 'Its visit, which the list links to' }),
    patientId: Uuid.nullable().openapi({ description: 'Its visit’s patient; null for a visit with none' }),
    itemId: Uuid,
    flags: z.array(z.enum(REVIEW_FLAGS)).openapi({
      description: 'What the server flagged when it took the order; empty for an override alone',
    }),
    overriddenAllergyIds: z.array(Uuid).nullable().openapi({
      description: 'The allergies its orderer overrode at the allergy stop; null for none. Never the reason',
    }),
    voided: z.boolean().openapi({ description: 'Whether it has been voided; never why' }),
    author: z.object({ userId: Uuid, displayName: z.string() }),
    orderedAt: z.string().openapi({ format: 'date-time', description: 'The order’s own time' }),
  })
  .openapi('OrderToReview');
export type OrderToReviewValue = z.infer<typeof OrderToReview>;

export const OrdersToReview = z
  .object({
    orders: z.array(OrderToReview).openapi({ description: 'Newest first by the order’s own time' }),
    nextAfterId: Uuid.nullable().openapi({
      description: 'Pass as afterId for the next page; null on the last',
    }),
  })
  .openapi('OrdersToReview');

/**
 * GET /v1/team/orders-to-review.
 *
 * PLAN-OPEN (BM-108): who reviews a flagged order no reviewer in the team may read? Nobody: the list
 * leaves out each order the order rule hides from its reader, so a treatment item's flagged order
 * (read only with a credential that charts Medical) in a team with no reviewer who holds one is
 * never reviewed, as a held one is never decided (sync/review.ts leftOut).
 */
export function ordersToReview(
  scope: TeamScope,
  { afterId }: OrdersToReviewQueryValue,
): Promise<z.infer<typeof OrdersToReview>> {
  return scope.tx(async (tx, audit) => {
    const teamId = scope.team.teamId;
    const reader = scopeReader(scope);
    // Paged in SQL by (ordered_at, id), newest first, and read on until a page is listed or the
    // list ends, so what is left out for this reader never shortens a page while more is listed
    // after it, and the cursor follows what was listed. A cursor naming an order the team does not
    // hold reads as one it never had, so the page is empty.
    const page: { order: StoredRecord; authorName: string }[] = [];
    let more = false;
    for (let after = afterId ?? null; ;) {
      const rows = await tx<{ id: string; authorName: string }[]>`
        select o.id, u.display_name as author_name
        from sineobex.encounter_orders o
        join sineobex.users u on u.id = o.author_user_id
        where o.team_id = ${teamId}
          and (cardinality(o.review_flags) > 0 or o.override_allergy_ids is not null)
          ${
            after
              ? tx`and (o.ordered_at, o.id) < (
                  select a.ordered_at, a.id from sineobex.encounter_orders a
                  where a.team_id = ${teamId} and a.id = ${after})`
              : tx``
          }
        order by o.ordered_at desc, o.id desc
        limit ${ORDERS_TO_REVIEW_PAGE + 1}`;
      for (const r of rows) {
        const stored = await RULES.encounter_order.load(tx, teamId, r.id, false);
        const order = stored ? await orderShown(tx, reader, stored) : null;
        if (!order) continue;
        if (page.length === ORDERS_TO_REVIEW_PAGE) {
          more = true;
          break;
        }
        page.push({ order, authorName: r.authorName });
      }
      if (more || rows.length <= ORDERS_TO_REVIEW_PAGE) break;
      after = rows.at(-1)!.id;
    }

    const orders = page.map(({ order, authorName }): OrderToReviewValue => {
      const a = order.attributes;
      const override = a.allergyOverride as { allergyIds: string[] } | null;
      return {
        id: order.id,
        encounterId: a.encounterId as string,
        patientId: order.patientId,
        itemId: a.itemId as string,
        flags: a.flags as OrderToReviewValue['flags'],
        overriddenAllergyIds: override ? override.allergyIds : null,
        voided: order.values.voided !== null,
        author: { userId: order.authorUserId, displayName: authorName },
        orderedAt: a.orderedAt as string,
      };
    });
    // Every patient the page names, in its transaction; the list is read whatever it holds.
    const patientIds = [...new Set(orders.flatMap((o) => (o.patientId ? [o.patientId] : [])))].sort();
    await audit({ action: 'order.review_viewed', details: { patientIds, count: orders.length } });
    return { orders, nextAfterId: more ? orders.at(-1)!.id : null };
  });
}

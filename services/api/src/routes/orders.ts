import type { z } from '@hono/zod-openapi';
import { createRoute } from '@hono/zod-openapi';
import { teamScope } from '../auth/context.ts';
import { OrdersToReview, OrdersToReviewQuery, ordersToReview } from '../orders/reads.ts';
import type { App } from '../app.ts';
import type { Deps } from '../types.ts';
import { errors } from './schemas.ts';

/**
 * Orders read at a desk (phase 6 design 7): the orders to review. An order is placed and voided
 * only through sync; nothing here writes one. The key is an existing catalog key, checked before
 * anything is read, and a refusal is logged as access.denied.
 */

const json = <T extends z.ZodType>(schema: T) => ({ content: { 'application/json': { schema } } });

const ordersToReviewRoute = createRoute({
  method: 'get',
  path: '/v1/team/orders-to-review',
  operationId: 'listOrdersToReview',
  tags: ['orders'],
  summary: 'Flagged and overridden orders the caller may read, newest first, a page at a time',
  description:
    'Needs team.view_audit. Each order the server flagged when it took it, or whose orderer overrode an allergy ' +
    'stop, that the order read rule gives the caller: its IDs, flags, author and time, never a reason (neither ' +
    'the override’s nor a void’s). An order the rule hides from the caller is left out of their list. Logged as ' +
    'order.review_viewed with every patient the page names, and refused when that event cannot be written.',
  security: [{ bearer: [] }],
  request: { query: OrdersToReviewQuery },
  responses: { 200: { description: 'A page of orders', ...json(OrdersToReview) }, ...errors(401, 403, 422) },
});

export function registerOrderRoutes(app: App, deps: Deps) {
  app.openapi(ordersToReviewRoute, async (c) => {
    const scope = await teamScope(c, deps, { permissions: ['team.view_audit'] });
    return c.json(await ordersToReview(scope, c.req.valid('query')), 200);
  });
}

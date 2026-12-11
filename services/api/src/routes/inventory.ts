import type { z } from '@hono/zod-openapi';
import { createRoute } from '@hono/zod-openapi';
import { teamScope } from '../auth/context.ts';
import {
  CountBody,
  markNotCarried,
  NotCarriedBody,
  NotCarriedParams,
  recordCount,
} from '../inventory/counts.ts';
import { AlertsQuery, listAlerts, StockAlerts } from '../inventory/alerts.ts';
import { FieldBundle, fieldBundle } from '../inventory/field-bundle.ts';
import {
  InventoryLocation,
  InventoryLocations,
  listLocations,
  LocationParam,
  SetBagOwner,
  setBagOwner,
} from '../inventory/locations.ts';
import {
  createOuting,
  EndOutingBody,
  endOuting,
  listOutings,
  Outing,
  OutingBody,
  OutingParam,
  Outings,
  OutingsQuery,
} from '../inventory/outings.ts';
import { LocationStock, locationStock, MovementsQuery, SupplyLog, supplyLog } from '../inventory/reads.ts';
import { ReceiptBody, receive, restock, RestockBody, StockBalances } from '../inventory/restock.ts';
import type { App } from '../app.ts';
import type { Deps } from '../types.ts';
import { errors } from './schemas.ts';

/**
 * Inventory: where stock is kept, the supply log, restocks, receipts and counts, outings, the
 * phone's field bundle and stock alerts (phase 6 design 7). Every permission is an existing catalog
 * key, checked before anything is read, and a refusal is logged as access.denied. Every write takes
 * the team lock first and audits in its transaction; its form makes its act's ID once (D115). No
 * path or query names a patient or an item's name: IDs, listed values and, on the paths named in
 * the contract's test, dates.
 */

const json = <T extends z.ZodType>(schema: T) => ({ content: { 'application/json': { schema } } });

const listLocationsRoute = createRoute({
  method: 'get',
  path: '/v1/inventory/locations',
  operationId: 'listInventoryLocations',
  tags: ['inventory'],
  summary: 'Team stock and every bag, with owner, set-up state, Recount due, items and open alerts',
  description:
    'Needs inventory.view. Team stock first, then every bag preset A–Z, archived ones included. Each location’s ' +
    'open alerts are those alertVisibleTo shows the caller on the portal now (none while they are on a run). Names ' +
    'no patient, so nothing is logged.',
  security: [{ bearer: [] }],
  responses: { 200: { description: 'The locations', ...json(InventoryLocations) }, ...errors(401, 403) },
});

const setOwnerRoute = createRoute({
  method: 'patch',
  path: '/v1/inventory/locations/{id}',
  operationId: 'setBagOwner',
  tags: ['inventory'],
  summary: 'Give a bag an owner, who carries it themselves, or take the owner away',
  description:
    'Needs team.manage_presets. A bag is added, renamed and removed by the preset routes, not here. 404 for a ' +
    'location the team does not hold; 409 team_stock_fixed for team stock; 422 owner_not_member for someone who ' +
    'is not an active member. Setting the owner a bag already has writes nothing. Logged as inventory.bag_owner_set.',
  security: [{ bearer: [] }],
  request: { params: LocationParam, body: { required: true, ...json(SetBagOwner) } },
  responses: {
    200: { description: 'The location', ...json(InventoryLocation) },
    ...errors(401, 403, 404, 409, 422),
  },
});

const stockRoute = createRoute({
  method: 'get',
  path: '/v1/inventory/locations/{id}/stock',
  operationId: 'getLocationStock',
  tags: ['inventory'],
  summary: 'What a location holds: its items A–Z with balance, minimum and open alerts',
  description:
    'Needs inventory.view. The items the location carries, and any other whose balance is not 0, shown as not ' +
    'carried; each with its balance, its minimum while minimums are on and the bag carries it, and the open ' +
    'alerts alertVisibleTo shows the caller on the portal. A bag nothing has moved at holds nothing. 404 for a ' +
    'location the team does not hold. Names no patient, so nothing is logged.',
  security: [{ bearer: [] }],
  request: { params: LocationParam },
  responses: {
    200: { description: 'The location and its items', ...json(LocationStock) },
    ...errors(401, 403, 404),
  },
});

const movementsRoute = createRoute({
  method: 'get',
  path: '/v1/inventory/movements',
  operationId: 'listMovements',
  tags: ['inventory'],
  summary: 'The supply log: every movement, filtered, a page of whole days at a time',
  description:
    'Needs inventory.view. Who, where, what, how many, why and when, newest first, by UTC day; a count’s note ' +
    'with it. A dispense or void names its visit and order only to a caller who may read that order; one they ' +
    'may not, and the count_absorbed that followed one, is shown by its location, item, quantity, reason and day ' +
    'only, after that day’s other lines (CO-19). A page that showed a visit is logged as inventory.log_viewed ' +
    'with every patient it showed, and is refused when that event cannot be written.',
  security: [{ bearer: [] }],
  request: { query: MovementsQuery },
  responses: { 200: { description: 'A page of the log', ...json(SupplyLog) }, ...errors(401, 403) },
});

const restockRoute = createRoute({
  method: 'post',
  path: '/v1/inventory/restocks',
  operationId: 'restockBag',
  tags: ['inventory'],
  summary: 'Restock a bag, from team stock or from outside',
  description:
    'Needs inventory.manage. From team stock, team stock gives each line and the bag gains it; from outside, ' +
    'the bag gains it alone. The same act sent again answers its balances and writes nothing more; an id another ' +
    'act holds is 409 id_taken. 404 for a bag the team does not hold; 409 bag_archived; 422 item_unknown for an ' +
    'item that is not one of the team’s active supplies. Logged as inventory.restocked.',
  security: [{ bearer: [] }],
  request: { body: { required: true, ...json(RestockBody) } },
  responses: {
    200: { description: 'The balances it moved', ...json(StockBalances) },
    ...errors(401, 403, 404, 409, 422),
  },
});

const receiptRoute = createRoute({
  method: 'post',
  path: '/v1/inventory/receipts',
  operationId: 'receiveStock',
  tags: ['inventory'],
  summary: 'Receive supplies into team stock',
  description:
    'Needs inventory.manage. Team stock gains each line. The same act sent again answers its balances and writes ' +
    'nothing more; an id another act holds is 409 id_taken. 422 item_unknown for an item that is not one of the ' +
    'team’s active supplies. Logged as inventory.received.',
  security: [{ bearer: [] }],
  request: { body: { required: true, ...json(ReceiptBody) } },
  responses: {
    200: { description: 'The balances it moved', ...json(StockBalances) },
    ...errors(401, 403, 409, 422),
  },
});

const countRoute = createRoute({
  method: 'post',
  path: '/v1/inventory/counts',
  operationId: 'recordCount',
  tags: ['inventory'],
  summary: 'Set a location up with its first count, or correct its count',
  description:
    'Needs inventory.manage; a correction also needs team.manage_users (PL-31), asked before anything is read. Under ' +
    'the team lock each line’s balance is read and one row of counted − balance written, a line that matches as a ' +
    'row of 0. The same act sent again answers its balances and writes nothing more; an id another act holds is ' +
    '409 id_taken. 404 for a location the team does not hold; 409 already_set_up for a set-up of a location set up ' +
    'since the form opened, not_set_up for a correction of one never set up; 422 item_unknown, reason_invalid (a ' +
    'correction’s reason is 3 to 300 characters, a set-up has none) and count_out_of_range. Logged as ' +
    'inventory.set_up, or inventory.recounted with each line’s before and after and never the reason.',
  security: [{ bearer: [] }],
  request: { body: { required: true, ...json(CountBody) } },
  responses: {
    200: { description: 'The balances it counted', ...json(StockBalances) },
    ...errors(401, 403, 404, 409, 422),
  },
});

const notCarriedRoute = createRoute({
  method: 'post',
  path: '/v1/inventory/locations/{id}/items/{itemId}/not-carried',
  operationId: 'markNotCarried',
  tags: ['inventory'],
  summary: 'Take an item off a location’s list, with what is left of it',
  description:
    'Needs inventory.manage and team.manage_users, as a correction (PL-31). One not_carried row of −its balance, ' +
    'counted 0, with the reason kept on it. The same act sent again answers the stock and writes nothing more; an ' +
    'id another act holds is 409 id_taken. 404 for a location the team does not hold or an item it never held ' +
    'there; 422 reason_invalid. Logged as inventory.not_carried with the item and its balance before, never the ' +
    'reason.',
  security: [{ bearer: [] }],
  request: { params: NotCarriedParams, body: { required: true, ...json(NotCarriedBody) } },
  responses: {
    200: { description: 'The location and its items', ...json(LocationStock) },
    ...errors(401, 403, 404, 409, 422),
  },
});

const listOutingsRoute = createRoute({
  method: 'get',
  path: '/v1/inventory/outings',
  operationId: 'listOutings',
  tags: ['inventory'],
  summary: 'The outings of a day: who goes out, who leads, and the bags they take',
  description:
    'Needs routes.view. The team’s outings whose service date is the day asked, as they were made, each with its ' +
    'lead, its members A–Z, its bags in the order a phone offers them and its end. Names no patient, so nothing ' +
    'is logged.',
  security: [{ bearer: [] }],
  request: { query: OutingsQuery },
  responses: { 200: { description: 'The day’s outings', ...json(Outings) }, ...errors(401, 403, 422) },
});

const createOutingRoute = createRoute({
  method: 'post',
  path: '/v1/inventory/outings',
  operationId: 'createOuting',
  tags: ['inventory'],
  summary: 'Send bags out on a day, with who goes and who leads',
  description:
    'Needs routes.manage. One to three members, the lead among them, each an active member whose role holds ' +
    'routes.view; the bags in the order a phone offers them, none when supplies come from team stock. The same ' +
    'form sent again answers the outing it made and writes nothing more; an id another act holds is 409 ' +
    'id_taken. 422 team_size, lead_not_member and member_not_field; 404 for a bag the team does not hold; 409 ' +
    'bag_archived, and bag_taken for a bag out on another outing that day. Logged as inventory.outing_created ' +
    'with its day, lead, members and bags, never its name.',
  security: [{ bearer: [] }],
  request: { body: { required: true, ...json(OutingBody) } },
  responses: {
    201: { description: 'Made, now or by an earlier send of the same form', ...json(Outing) },
    ...errors(401, 403, 404, 409, 422),
  },
});

const endOutingRoute = createRoute({
  method: 'post',
  path: '/v1/inventory/outings/{id}/end',
  operationId: 'endOuting',
  tags: ['inventory'],
  summary: 'End an outing: its bags are back',
  description:
    'Needs routes.manage, or routes.view for the outing’s own lead; anyone else is refused routes.manage, logged. ' +
    'Its members are on the run no more, for their stock alerts, from now (TM-37). An outing its sender already ' +
    'ended answers as ended; one someone else ended is 409 already_ended. 404 for an outing the team does not ' +
    'hold. Logged as inventory.outing_ended.',
  security: [{ bearer: [] }],
  request: { params: OutingParam, body: { required: true, ...json(EndOutingBody) } },
  responses: {
    200: { description: 'The outing, ended', ...json(Outing) },
    ...errors(401, 403, 404, 409, 422),
  },
});

const fieldBundleRoute = createRoute({
  method: 'get',
  path: '/v1/inventory/field-bundle',
  operationId: 'getFieldBundle',
  tags: ['inventory'],
  summary: 'What a phone holds to choose where an order’s supplies come from',
  description:
    'Needs encounters.chart or inventory.view (D164). The team’s outings whose service date is the server’s UTC ' +
    'date or a day either side, each with its lead, members and bags; the active bags the caller owns; and for ' +
    'each bag those name, the items it lists, each with whether it holds any. No number. Names no patient, so ' +
    'nothing is logged.',
  security: [{ bearer: [] }],
  responses: { 200: { description: 'The field bundle', ...json(FieldBundle) }, ...errors(401, 403) },
});

const listAlertsRoute = createRoute({
  method: 'get',
  path: '/v1/inventory/alerts',
  operationId: 'listStockAlerts',
  tags: ['inventory'],
  summary: 'The open stock alerts the caller is shown, on the portal or a phone',
  description:
    'surface=portal needs inventory.view; surface=phone is open to every member. The open alerts alertVisibleTo ' +
    'gives the caller shown on that surface now (design 5.6), newest first: bag, item, kind and since when, and on ' +
    'the portal the balance and who was out with the bag. onRun says whether the caller is on an outing under way, ' +
    'the same whether or not an alert waits for them. Names no patient, so nothing is logged.',
  security: [{ bearer: [] }],
  request: { query: AlertsQuery },
  responses: { 200: { description: 'The alerts', ...json(StockAlerts) }, ...errors(401, 403, 422) },
});

export function registerInventoryRoutes(app: App, deps: Deps) {
  app.openapi(listLocationsRoute, async (c) => {
    const scope = await teamScope(c, deps, { permissions: ['inventory.view'] });
    return c.json(await listLocations(scope), 200);
  });

  app.openapi(setOwnerRoute, async (c) => {
    const scope = await teamScope(c, deps, { permissions: ['team.manage_presets'] });
    return c.json(await setBagOwner(scope, c.req.valid('param').id, c.req.valid('json')), 200);
  });

  app.openapi(stockRoute, async (c) => {
    const scope = await teamScope(c, deps, { permissions: ['inventory.view'] });
    return c.json(await locationStock(scope, c.req.valid('param').id), 200);
  });

  app.openapi(movementsRoute, async (c) => {
    const scope = await teamScope(c, deps, { permissions: ['inventory.view'] });
    return c.json(await supplyLog(scope, c.req.valid('query')), 200);
  });

  app.openapi(restockRoute, async (c) => {
    const scope = await teamScope(c, deps, { permissions: ['inventory.manage'] });
    return c.json(await restock(scope, c.req.valid('json')), 200);
  });

  app.openapi(receiptRoute, async (c) => {
    const scope = await teamScope(c, deps, { permissions: ['inventory.manage'] });
    return c.json(await receive(scope, c.req.valid('json')), 200);
  });

  app.openapi(countRoute, async (c) => {
    const scope = await teamScope(c, deps, { permissions: ['inventory.manage'] });
    const body = c.req.valid('json');
    // A count names its kind, so its keys are known before anything is read (D98, PL-31).
    if (body.kind === 'correction') await scope.require('team.manage_users', c.req.routePath);
    return c.json(await recordCount(scope, body), 200);
  });

  app.openapi(notCarriedRoute, async (c) => {
    const scope = await teamScope(c, deps, { permissions: ['inventory.manage', 'team.manage_users'] });
    const { id, itemId } = c.req.valid('param');
    return c.json(await markNotCarried(scope, id, itemId, c.req.valid('json')), 200);
  });

  app.openapi(listOutingsRoute, async (c) => {
    const scope = await teamScope(c, deps, { permissions: ['routes.view'] });
    return c.json(await listOutings(scope, c.req.valid('query').date), 200);
  });

  app.openapi(createOutingRoute, async (c) => {
    const scope = await teamScope(c, deps, { permissions: ['routes.manage'] });
    return c.json(await createOuting(scope, c.req.valid('json')), 201);
  });

  app.openapi(endOutingRoute, async (c) => {
    const scope = await teamScope(c, deps);
    // routes.manage ends any outing, and its lead their own with routes.view: one of the two is
    // known to be needed before anything is read; which, only once the outing is (endOuting).
    await scope.requireAny(['routes.manage', 'routes.view'], c.req.routePath);
    return c.json(await endOuting(scope, c.req.valid('param').id, c.req.routePath), 200);
  });

  app.openapi(fieldBundleRoute, async (c) => {
    const scope = await teamScope(c, deps);
    // A phone that charts orders from it, and a desk that sees stock reads it too (D164): the one
    // read that answers either key.
    await scope.requireAny(['encounters.chart', 'inventory.view'], c.req.routePath);
    return c.json(await fieldBundle(scope), 200);
  });

  app.openapi(listAlertsRoute, async (c) => {
    const { surface } = c.req.valid('query');
    // The query names the surface, so its key is known before anything is read: the portal's list
    // is inventory.view's, a phone's every member's, each told only what alertVisibleTo gives them.
    const scope = await teamScope(c, deps, surface === 'portal' ? { permissions: ['inventory.view'] } : {});
    return c.json(await listAlerts(scope, surface), 200);
  });
}

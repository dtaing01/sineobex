import type { z } from '@hono/zod-openapi';
import { createRoute } from '@hono/zod-openapi';
import { teamScope } from '../auth/context.ts';
import {
  InventoryLocation,
  InventoryLocations,
  listLocations,
  LocationParam,
  SetBagOwner,
  setBagOwner,
} from '../inventory/locations.ts';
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

export function registerInventoryRoutes(app: App, deps: Deps) {
  app.openapi(listLocationsRoute, async (c) => {
    const scope = await teamScope(c, deps, { permissions: ['inventory.view'] });
    return c.json(await listLocations(scope), 200);
  });

  app.openapi(setOwnerRoute, async (c) => {
    const scope = await teamScope(c, deps, { permissions: ['team.manage_presets'] });
    return c.json(await setBagOwner(scope, c.req.valid('param').id, c.req.valid('json')), 200);
  });
}

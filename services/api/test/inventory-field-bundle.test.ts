import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fieldBundle } from '../src/inventory/field-bundle.ts';
import { bypassRowSecurity } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import {
  dayOf,
  dispensed,
  inventoryTeam,
  locationOf,
  move,
  newBag,
  newItem,
  newOuting,
  send,
  setUp,
  type InventoryTeam,
} from './inventory-fixtures.ts';
import { auditMark, expectAudit, memberWith, type Member } from './patient-fixtures.ts';
import { archiveDirect } from './presets-fixtures.ts';

/**
 * The field bundle (phase 6 design 6.4, 7; I2-field-bundle): what a phone holds to choose, offline,
 * where an order's supplies come from. The outings of the server's date and the day either side, the
 * bags the caller owns (BM-101), and each bag's listed items with whether it holds any, never a
 * number. It names no patient and logs nothing. Every team, person, bag and item is made up.
 */

let h: Harness;

beforeAll(async () => {
  h = await createHarness();
});

afterAll(async () => {
  await h?.close();
});

const bundleOf = (m: Pick<Member, 'token'>, teamId: string) =>
  send(h, m, teamId, 'GET', '/v1/inventory/field-bundle');

/** A member who goes out on runs: routes.view, and what a field role charts with. */
const fieldMember = (teamId: string, displayName: string) =>
  memberWith(h, teamId, ['routes.view', 'encounters.chart'], { displayName });

/** Every number in [value], however deep: a phone's bundle holds none. */
const numbersIn = (value: unknown): unknown[] =>
  typeof value === 'number'
    ? [value]
    : Array.isArray(value)
      ? value.flatMap(numbersIn)
      : value && typeof value === 'object'
        ? Object.values(value).flatMap(numbersIn)
        : [];

const eventsAfter = async (teamId: string, mark: string) =>
  (
    await h.scratch.owner<{ n: number }[]>`
      select count(*)::int as n from sineobex.audit_events where team_id = ${teamId} and id > ${mark}::bigint`
  )[0]!.n;

const giveTo = (team: InventoryTeam, bagId: string, ownerUserId: string | null) =>
  send(h, team.admin, team.teamId, 'PATCH', `/v1/inventory/locations/${bagId}`, {
    id: randomUUID(),
    ownerUserId,
  });

describe('GET /v1/inventory/field-bundle', () => {
  it('holds the team’s outings of the server’s date and the day either side, as the outings list answers them, and no other day’s or team’s', async () => {
    const t = await inventoryTeam(h, 'Bundle Outing Team (demo)');
    const lead = await fieldMember(t.teamId, 'Demo Bundle Lead');
    const rider = await fieldMember(t.teamId, 'Demo Bundle Rider');
    const bag = await newBag(h, t, 'Demo: bundle run bag');
    const other = await inventoryTeam(h, 'Other Bundle Outing Team (demo)');
    const theirLead = await fieldMember(other.teamId, 'Demo Their Bundle Lead');
    const make = async (team: InventoryTeam, days: number, over: Record<string, unknown> = {}) => {
      const r = await send(h, team.admin, team.teamId, 'POST', '/v1/inventory/outings', {
        id: randomUUID(),
        serviceDate: dayOf(h, days),
        leadUserId: lead.userId,
        memberIds: [lead.userId, rider.userId],
        name: `Demo: run ${days}`,
        bagIds: [],
        ...over,
      });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      return r.body;
    };
    await make(t, -2);
    const yesterday = await make(t, -1);
    const today = await make(t, 0, { bagIds: [bag] });
    const alsoToday = await make(t, 0, { leadUserId: rider.userId, memberIds: [rider.userId] });
    const tomorrow = await make(t, 1);
    await make(t, 2);
    await make(other, 0, { leadUserId: theirLead.userId, memberIds: [theirLead.userId] });
    // Yesterday's run is back: the bundle shows it ended.
    const ended = await send(h, t.admin, t.teamId, 'POST', `/v1/inventory/outings/${yesterday.id}/end`, {
      id: randomUUID(),
    });
    expect(ended.status).toBe(200);

    const mark = await auditMark(h);
    const r = await bundleOf(rider, t.teamId);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.serverDate).toBe(dayOf(h));
    expect(r.body.outings).toEqual([ended.body, today, alsoToday, tomorrow]);
    expect(r.body.ownBagIds).toEqual([]);
    expect(r.body.bags).toEqual([{ bagId: bag, name: 'Demo: bundle run bag', state: 'active', items: [] }]);
    // Names no patient, so it logs nothing.
    expect(await eventsAfter(t.teamId, mark)).toBe(0);
  });

  it('lists each bag’s carried items by item ID, each with whether it holds any, and no number anywhere', async () => {
    const t = await inventoryTeam(h, 'Bundle Items Team (demo)');
    const lead = await fieldMember(t.teamId, 'Demo Items Lead');
    const bag = await newBag(h, t, 'Demo: items bag');
    const elsewhere = await newBag(h, t, 'Demo: bag at home');
    const items = await Promise.all(
      ['Demo: socks', 'Demo: gloves', 'Demo: wipes', 'Demo: blankets', 'Demo: soap'].map((n) =>
        newItem(h, t, n),
      ),
    );
    const [socks, gloves, wipes, blankets, soap] = items as [string, string, string, string, string];
    await setUp(h, t, bag, socks, 3);
    await setUp(h, t, bag, gloves, 0);
    await setUp(h, t, bag, wipes, 2);
    await dispensed(h, t, { itemId: wipes, bagId: bag, quantity: 2, author: lead.userId });
    // Given from the bag though it lists none: a balance below 0, not carried, so not listed.
    await dispensed(h, t, { itemId: blankets, bagId: bag, quantity: 2, author: lead.userId });
    // Taken off the bag: not carried.
    await setUp(h, t, elsewhere, soap, 4);
    await setUp(h, t, bag, soap, 5);
    await move(h, t, {
      bagId: bag,
      itemId: soap,
      quantity: -5,
      reason: 'not_carried',
      counted: 0,
      note: 'Demo: not carried',
    });
    await setUp(h, t, null, socks, 40);
    await newOuting(h, t.teamId, {
      serviceDate: dayOf(h),
      lead: lead.userId,
      members: [lead.userId],
      bags: [await locationOf(h, t.teamId, bag)],
    });

    const r = await bundleOf(lead, t.teamId);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const byId = (a: { itemId: string }, b: { itemId: string }) => (a.itemId < b.itemId ? -1 : 1);
    expect(r.body.bags).toEqual([
      {
        bagId: bag,
        name: 'Demo: items bag',
        state: 'active',
        items: [
          { itemId: socks, inStock: true },
          { itemId: gloves, inStock: false },
          { itemId: wipes, inStock: false },
        ].sort(byId),
      },
    ]);
    expect(numbersIn(r.body)).toEqual([]);
  });

  it('names the active bags the caller owns A–Z, with their items, and not another’s or an archived one (BM-101)', async () => {
    const t = await inventoryTeam(h, 'Bundle Owner Team (demo)');
    const carrier = await fieldMember(t.teamId, 'Demo Carrier');
    const neighbour = await fieldMember(t.teamId, 'Demo Neighbour');
    const zed = await newBag(h, t, 'Demo: zed pack');
    const alpha = await newBag(h, t, 'Demo: alpha pack');
    const theirs = await newBag(h, t, 'Demo: neighbour pack');
    const shelved = await newBag(h, t, 'Demo: shelved pack');
    const item = await newItem(h, t, 'Demo: owner socks');
    await setUp(h, t, alpha, item, 2);
    for (const [bag, who] of [
      [zed, carrier],
      [alpha, carrier],
      [theirs, neighbour],
      [shelved, carrier],
    ] as const)
      expect((await giveTo(t, bag, who.userId)).status).toBe(200);
    await archiveDirect(h, t.teamId, shelved, t.admin.userId);
    // Out on today's run too: listed once.
    await newOuting(h, t.teamId, {
      serviceDate: dayOf(h),
      lead: neighbour.userId,
      members: [neighbour.userId],
      bags: [zed],
    });

    const r = await bundleOf(carrier, t.teamId);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.ownBagIds).toEqual([alpha, zed]);
    expect(r.body.bags).toEqual([
      { bagId: alpha, name: 'Demo: alpha pack', state: 'active', items: [{ itemId: item, inStock: true }] },
      { bagId: zed, name: 'Demo: zed pack', state: 'active', items: [] },
    ]);
    // Given away, it is the neighbour's.
    expect((await giveTo(t, alpha, neighbour.userId)).status).toBe(200);
    expect((await bundleOf(carrier, t.teamId)).body.ownBagIds).toEqual([zed]);
    expect((await bundleOf(neighbour, t.teamId)).body.ownBagIds).toEqual([alpha, theirs]);
  });

  it('answers encounters.chart or inventory.view, and refuses anyone with neither, logged with both keys', async () => {
    const t = await inventoryTeam(h, 'Bundle Keys Team (demo)');
    const charting = await memberWith(h, t.teamId, ['encounters.chart']);
    const viewing = await memberWith(h, t.teamId, ['inventory.view']);
    const routing = await memberWith(h, t.teamId, ['routes.view', 'routes.manage']);
    const empty = { serverDate: dayOf(h), outings: [], ownBagIds: [], bags: [] };
    for (const m of [charting, viewing]) {
      const r = await bundleOf(m, t.teamId);
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body).toEqual(empty);
    }
    const mark = await auditMark(h);
    const refused = await bundleOf(routing, t.teamId);
    expect(refused.status).toBe(403);
    const [denied] = await expectAudit(h, 'access.denied', { after: mark, teamId: t.teamId, count: 1 });
    expect(denied).toMatchObject({ actorUserId: routing.userId });
    expect(denied!.details).toEqual({
      anyOf: ['encounters.chart', 'inventory.view'],
      route: '/v1/inventory/field-bundle',
    });
  });
});

describe('the field bundle names its team in its own SQL', () => {
  it('holds only the team’s own outings and the bags its caller owns there, on the bypass scope', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const own = await inventoryTeam(h, 'Own Bundle Bypass Team (demo)');
      const other = await inventoryTeam(h, 'Other Bundle Bypass Team (demo)');
      const email = `bundle-${randomUUID().slice(0, 8)}@example.com`;
      const me = await memberWith(h, own.teamId, ['encounters.chart', 'routes.view'], { email });
      // The same person on the other team, owning a bag there and on its run today.
      const [role] = await h.scratch.owner<{ id: string }[]>`
        insert into sineobex.roles (team_id, key, name, permissions)
        values (${other.teamId}, ${`field_${randomUUID().slice(0, 8)}`}, 'Demo field', ${['routes.view']})
        returning id`;
      await h.scratch.owner`
        insert into sineobex.team_memberships (team_id, user_id, role_id) values (${other.teamId}, ${me.userId}, ${role!.id})`;
      const theirBag = await newBag(h, other, 'Demo: their owned bag');
      const theirItem = await newItem(h, other, 'Demo: their socks');
      await setUp(h, other, theirBag, theirItem, 4);
      await h.scratch.owner`
        update sineobex.stock_locations set owner_user_id = ${me.userId}
        where team_id = ${other.teamId} and id = ${theirBag}`;
      await newOuting(h, other.teamId, {
        serviceDate: dayOf(h),
        lead: me.userId,
        members: [me.userId],
        bags: [theirBag],
      });
      const myBag = await newBag(h, own, 'Demo: my own bag');
      expect((await giveTo(own, myBag, me.userId)).status).toBe(200);

      const scope = await bypass.scope(own.teamId, email);
      expect(await fieldBundle(scope)).toEqual({
        serverDate: dayOf(h),
        outings: [],
        ownBagIds: [myBag],
        bags: [{ bagId: myBag, name: 'Demo: my own bag', state: 'active', items: [] }],
      });
    } finally {
      await bypass.end();
    }
  });
});

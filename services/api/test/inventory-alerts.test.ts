import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listAlerts } from '../src/inventory/alerts.ts';
import { bypassRowSecurity } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import {
  dayOf,
  dispensed,
  inventoryTeam,
  locationOf,
  newBag,
  newItem,
  newOuting,
  send,
  setSettings,
  setUp,
  type InventoryTeam,
} from './inventory-fixtures.ts';
import { auditMark, expectAudit, memberWith, type Member } from './patient-fixtures.ts';
import { editDirect } from './presets-fixtures.ts';

/**
 * Stock alerts as each reader is shown them (phase 6 design 5.6, 7; I2-alerts): the portal's for
 * inventory.view, a phone's for inventory.manage and the lead of the alert's outing (PL-27), and
 * nothing for anyone on an outing under way, on either surface (BM-86, BM-87), with onRun the same
 * whether or not an alert waits. Every team, person, bag and item is made up.
 */

let h: Harness;

beforeAll(async () => {
  h = await createHarness();
});

afterAll(async () => {
  await h?.close();
});

const alertsOf = (m: Pick<Member, 'token'>, teamId: string, surface: string) =>
  send(h, m, teamId, 'GET', `/v1/inventory/alerts?surface=${surface}`);

interface StoredAlert {
  id: string;
  locationId: string;
  openedAt: Date;
}

/** The team's open alert of [kind] for [itemId], as stored. */
const storedAlert = async (teamId: string, itemId: string, kind = 'negative') => {
  const [row] = await h.scratch.owner<StoredAlert[]>`
    select id, location_id as "locationId", opened_at as "openedAt" from sineobex.stock_alerts
    where team_id = ${teamId} and item_id = ${itemId} and kind = ${kind} and closed_at is null`;
  return row!;
};

interface AlertTeam {
  t: InventoryTeam;
  lead: Member;
  rider: Member;
  desk: Member;
  logistics: Member;
  bag: string;
  socks: string;
  gloves: string;
  outingId: string;
  /** Opened by the rider's dispense from the bag, on today's run. */
  bagAlert: StoredAlert;
  /** Opened after it by Logistics' dispense from team stock, on no outing. */
  stockAlert: StoredAlert;
}

/**
 * A team with today's run (its lead and a rider, [runners] beside them) taking a bag the rider
 * empties below 0, and team stock below 0 after, by Logistics: two open negative alerts. Its readers
 * hold patients.view, so each may read the orders that opened them and reads each alert's minute;
 * one they may not read is CO-19's, below.
 */
async function alertTeam(name: string, runners: (teamId: string) => Promise<Member[]> = async () => []) {
  const t = await inventoryTeam(h, name);
  const lead = await memberWith(h, t.teamId, ['routes.view', 'encounters.chart', 'patients.view'], {
    displayName: 'Demo Alert Lead',
  });
  const rider = await memberWith(h, t.teamId, ['routes.view', 'encounters.chart'], {
    displayName: 'Demo Alert Rider',
  });
  const desk = await memberWith(h, t.teamId, ['inventory.view', 'patients.view'], {
    displayName: 'Demo Alert Desk',
  });
  const logistics = await memberWith(h, t.teamId, ['inventory.view', 'inventory.manage', 'patients.view'], {
    displayName: 'Demo Alert Logistics',
  });
  const extra = await runners(t.teamId);
  const bag = await newBag(h, t, 'Demo: alert bag');
  const socks = await newItem(h, t, 'Demo: alert socks', { unit: 'pair' });
  const gloves = await newItem(h, t, 'Demo: alert gloves');
  const outingId = await newOuting(h, t.teamId, {
    serviceDate: dayOf(h),
    lead: lead.userId,
    members: [rider.userId, lead.userId, ...extra.map((m) => m.userId)],
    bags: [await locationOf(h, t.teamId, bag)],
    name: 'Demo: alert run',
  });
  await setUp(h, t, bag, socks, 1);
  await dispensed(h, t, { itemId: socks, bagId: bag, quantity: 3, author: rider.userId });
  await dispensed(h, t, { itemId: gloves, bagId: null, quantity: 1, author: logistics.userId });
  const stockAlert = await storedAlert(t.teamId, gloves);
  const bagAlert = await storedAlert(t.teamId, socks);
  // Opened by two transactions one after the other, so the list's order is theirs.
  expect(stockAlert.openedAt.getTime()).toBeGreaterThan(bagAlert.openedAt.getTime());
  const team: AlertTeam = {
    t,
    lead,
    rider,
    desk,
    logistics,
    bag,
    socks,
    gloves,
    outingId,
    bagAlert,
    stockAlert,
  };
  return { ...team, extra };
}

/** Each alert as a phone is sent it: its bag, item, kind and since when, nothing more. */
const onPhone = (a: AlertTeam, which: 'bag' | 'stock') =>
  which === 'bag'
    ? {
        id: a.bagAlert.id,
        kind: 'negative',
        since: a.bagAlert.openedAt.toISOString(),
        day: a.bagAlert.openedAt.toISOString().slice(0, 10),
        hidden: false,
        location: { id: a.bag, kind: 'bag', bagId: a.bag, name: 'Demo: alert bag' },
        item: { id: a.socks, name: 'Demo: alert socks', unit: 'pair' },
      }
    : {
        id: a.stockAlert.id,
        kind: 'negative',
        since: a.stockAlert.openedAt.toISOString(),
        day: a.stockAlert.openedAt.toISOString().slice(0, 10),
        hidden: false,
        location: { id: a.stockAlert.locationId, kind: 'team_stock', bagId: null, name: null },
        item: { id: a.gloves, name: 'Demo: alert gloves', unit: 'each' },
      };

/** As the portal is sent it: also the balance now and who was out with the bag. */
const onPortal = (a: AlertTeam, which: 'bag' | 'stock') =>
  which === 'bag'
    ? {
        ...onPhone(a, 'bag'),
        balance: -2,
        outing: {
          id: a.outingId,
          name: 'Demo: alert run',
          serviceDate: dayOf(h),
          lead: { userId: a.lead.userId, displayName: 'Demo Alert Lead' },
          members: [
            { userId: a.lead.userId, displayName: 'Demo Alert Lead' },
            { userId: a.rider.userId, displayName: 'Demo Alert Rider' },
          ],
        },
      }
    : { ...onPhone(a, 'stock'), balance: -1, outing: null };

const endRun = async (a: AlertTeam) => {
  const r = await send(h, a.lead, a.t.teamId, 'POST', `/v1/inventory/outings/${a.outingId}/end`, {
    id: randomUUID(),
  });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
};

describe('GET /v1/inventory/alerts?surface=portal', () => {
  it('lists the open alerts for inventory.view, newest first, each with its bag, item, balance and who was out with it', async () => {
    const a = await alertTeam('Portal Alerts Team (demo)');
    const mark = await auditMark(h);
    for (const m of [a.desk, a.logistics]) {
      const r = await alertsOf(m, a.t.teamId, 'portal');
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body).toEqual({ onRun: false, alerts: [onPortal(a, 'stock'), onPortal(a, 'bag')] });
    }
    // Names no patient, so it logs nothing.
    const logged = await h.scratch.owner<{ action: string }[]>`
      select action from sineobex.audit_events where team_id = ${a.t.teamId} and id > ${mark}::bigint`;
    expect(logged).toEqual([]);
    // A second run today, with its own bag and people: each alert names its own run.
    const third = await memberWith(h, a.t.teamId, ['routes.view', 'encounters.chart'], {
      displayName: 'Demo Alert Third',
    });
    const bag2 = await newBag(h, a.t, 'Demo: second alert bag');
    const cups = await newItem(h, a.t, 'Demo: alert cups');
    const second = await newOuting(h, a.t.teamId, {
      serviceDate: dayOf(h),
      lead: third.userId,
      members: [third.userId],
      bags: [await locationOf(h, a.t.teamId, bag2)],
    });
    await dispensed(h, a.t, { itemId: cups, bagId: bag2, quantity: 1, author: third.userId });
    const cupsAlert = await storedAlert(a.t.teamId, cups);
    const thirdRef = { userId: third.userId, displayName: 'Demo Alert Third' };
    const r = await alertsOf(a.desk, a.t.teamId, 'portal');
    expect(r.body.alerts).toEqual([
      {
        id: cupsAlert.id,
        kind: 'negative',
        since: cupsAlert.openedAt.toISOString(),
        day: cupsAlert.openedAt.toISOString().slice(0, 10),
        hidden: false,
        location: { id: bag2, kind: 'bag', bagId: bag2, name: 'Demo: second alert bag' },
        item: { id: cups, name: 'Demo: alert cups', unit: 'each' },
        balance: -1,
        outing: { id: second, name: null, serviceDate: dayOf(h), lead: thirdRef, members: [thirdRef] },
      },
      onPortal(a, 'stock'),
      onPortal(a, 'bag'),
    ]);
  });

  it('needs inventory.view, refused and logged without it; a phone’s list is any member’s, and another surface is 422', async () => {
    const a = await alertTeam('Keyed Alerts Team (demo)');
    const nobody = await memberWith(h, a.t.teamId, []);
    const mark = await auditMark(h);
    expect((await alertsOf(a.lead, a.t.teamId, 'portal')).status).toBe(403);
    const [denied] = await expectAudit(h, 'access.denied', { after: mark, teamId: a.t.teamId, count: 1 });
    expect(denied).toMatchObject({ actorUserId: a.lead.userId });
    expect(denied!.details).toEqual({ permission: 'inventory.view', route: '/v1/inventory/alerts' });
    const phone = await alertsOf(nobody, a.t.teamId, 'phone');
    expect(phone.status, JSON.stringify(phone.body)).toBe(200);
    expect(phone.body).toEqual({ onRun: false, alerts: [] });
    for (const path of ['/v1/inventory/alerts?surface=desk', '/v1/inventory/alerts'])
      expect((await send(h, a.logistics, a.t.teamId, 'GET', path)).status, path).toBe(422);
  });
});

describe('GET /v1/inventory/alerts?surface=phone', () => {
  it('lists them for inventory.manage with no balance or outing, the lead their run’s once it is over, and nobody else', async () => {
    const a = await alertTeam('Phone Alerts Team (demo)');
    const r = await alertsOf(a.logistics, a.t.teamId, 'phone');
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toEqual({ onRun: false, alerts: [onPhone(a, 'stock'), onPhone(a, 'bag')] });
    expect(Object.keys(r.body.alerts[0]).sort()).toEqual([
      'day',
      'hidden',
      'id',
      'item',
      'kind',
      'location',
      'since',
    ]);
    // inventory.view without inventory.manage tells the portal, not a phone.
    expect((await alertsOf(a.desk, a.t.teamId, 'phone')).body).toEqual({ onRun: false, alerts: [] });
    // On the run, the lead and the rider are told nothing, and know only that they are on it.
    for (const m of [a.lead, a.rider])
      expect((await alertsOf(m, a.t.teamId, 'phone')).body).toEqual({ onRun: true, alerts: [] });
    await endRun(a);
    // The lead is told their own run's alert, not team stock's; the rider nothing.
    expect((await alertsOf(a.lead, a.t.teamId, 'phone')).body).toEqual({
      onRun: false,
      alerts: [onPhone(a, 'bag')],
    });
    expect((await alertsOf(a.rider, a.t.teamId, 'phone')).body).toEqual({ onRun: false, alerts: [] });
  });

  it('holds every alert from anyone on an outing under way, on the portal too, with the same answer whether or not one waits (BM-86, BM-87)', async () => {
    let runner!: Member;
    const a = await alertTeam('Held Alerts Team (demo)', async (teamId) => {
      runner = await memberWith(
        h,
        teamId,
        ['routes.view', 'inventory.view', 'inventory.manage', 'patients.view'],
        { displayName: 'Demo Alert Runner' },
      );
      return [runner];
    });
    const held = { onRun: true, alerts: [] };
    expect((await alertsOf(runner, a.t.teamId, 'portal')).body).toEqual(held);
    expect((await alertsOf(runner, a.t.teamId, 'phone')).body).toEqual(held);
    // A rider who would be told nothing anyway gets the same answer, as does someone on a run of a
    // team with no alert open at all.
    expect((await alertsOf(a.rider, a.t.teamId, 'phone')).body).toEqual(held);
    const quiet = await inventoryTeam(h, 'Quiet Run Team (demo)');
    const out = await memberWith(h, quiet.teamId, ['routes.view', 'inventory.view', 'inventory.manage']);
    await newOuting(h, quiet.teamId, {
      serviceDate: dayOf(h),
      lead: out.userId,
      members: [out.userId],
      bags: [],
    });
    expect((await alertsOf(out, quiet.teamId, 'phone')).body).toEqual(held);
    expect((await alertsOf(out, quiet.teamId, 'portal')).body).toEqual(held);
    await endRun(a);
    expect((await alertsOf(runner, a.t.teamId, 'phone')).body).toEqual({
      onRun: false,
      alerts: [onPhone(a, 'stock'), onPhone(a, 'bag')],
    });
    const portal = await alertsOf(runner, a.t.teamId, 'portal');
    expect(portal.body.onRun).toBe(false);
    expect(portal.body.alerts.map((x: { id: string }) => x.id)).toEqual([a.stockAlert.id, a.bagAlert.id]);
  });

  it('holds them through the outing’s window, 36 hours from its date’s UTC midnight, though no one ends it (TM-37)', async () => {
    const a = await alertTeam('Window Alerts Team (demo)');
    const next = dayOf(h, 1);
    const was = h.clock.now;
    try {
      // The next morning the run is still under way.
      h.clock.set(new Date(`${next}T11:59:00.000Z`));
      expect((await alertsOf(a.lead, a.t.teamId, 'phone')).body).toEqual({ onRun: true, alerts: [] });
      // Past noon it is over, and its lead is told.
      h.clock.set(new Date(`${next}T12:01:00.000Z`));
      expect((await alertsOf(a.lead, a.t.teamId, 'phone')).body).toEqual({
        onRun: false,
        alerts: [onPhone(a, 'bag')],
      });
    } finally {
      h.clock.set(was);
    }
  });

  it('lists the alerts one act opened by ID, and not one whose line has come back', async () => {
    const a = await alertTeam('Restocked Alerts Team (demo)');
    const plasters = await newItem(h, a.t, 'Demo: alert plasters');
    // Team stock gives what it does not hold: two alerts open in the restock's transaction, and the
    // bag's socks come back above 0.
    const r = await send(h, a.logistics, a.t.teamId, 'POST', '/v1/inventory/restocks', {
      id: randomUUID(),
      bagId: a.bag,
      source: 'team_stock',
      lines: [
        { itemId: a.socks, quantity: 3 },
        { itemId: plasters, quantity: 2 },
      ],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const socksOut = await storedAlert(a.t.teamId, a.socks);
    const plastersOut = await storedAlert(a.t.teamId, plasters);
    expect(socksOut.openedAt).toEqual(plastersOut.openedAt);
    expect(socksOut.locationId).toBe(a.stockAlert.locationId);
    const together = [socksOut.id, plastersOut.id].sort();
    const shown = (await alertsOf(a.logistics, a.t.teamId, 'phone')).body.alerts.map(
      (x: { id: string }) => x.id,
    );
    expect(shown).toEqual([...together, a.stockAlert.id]);
  });

  it('hides a below-minimum alert while its minimum does not hold: minimums off, or the bag’s minimum lowered', async () => {
    const a = await alertTeam('Minimum Alerts Team (demo)');
    const wipes = await newItem(h, a.t, 'Demo: alert wipes');
    const kit = await newBag(h, a.t, 'Demo: minimum kit', [{ itemId: wipes, min: 5 }]);
    await setUp(h, a.t, kit, wipes, 6);
    await dispensed(h, a.t, { itemId: wipes, bagId: kit, quantity: 2, author: a.logistics.userId });
    const low = await storedAlert(a.t.teamId, wipes, 'below_minimum');
    const shownIds = async () =>
      (await alertsOf(a.logistics, a.t.teamId, 'phone')).body.alerts.map((x: { id: string }) => x.id);
    expect(await shownIds()).toContain(low.id);
    await setSettings(h, a.t, { bagMinimumsOn: false });
    expect(await shownIds()).not.toContain(low.id);
    await setSettings(h, a.t, { bagMinimumsOn: true });
    expect(await shownIds()).toContain(low.id);
    await editDirect(
      h,
      a.t.teamId,
      kit,
      { name: 'Demo: minimum kit', minimums: [{ itemId: wipes, min: 4 }] },
      a.t.admin.userId,
    );
    expect(await shownIds()).not.toContain(low.id);
    await editDirect(
      h,
      a.t.teamId,
      kit,
      { name: 'Demo: minimum kit', minimums: [{ itemId: wipes, min: 5 }] },
      a.t.admin.userId,
    );
    expect(await shownIds()).toContain(low.id);
    const portal = (await alertsOf(a.logistics, a.t.teamId, 'portal')).body.alerts;
    expect(portal.find((x: { id: string }) => x.id === low.id)).toMatchObject({
      kind: 'below_minimum',
      balance: 4,
      outing: null,
    });
  });
});

describe('an alert opened by an order line its reader may not read (CO-19)', () => {
  interface Co19World {
    t: InventoryTeam;
    lead: Member;
    logistics: Member;
    programAdmin: Member;
    keeper: Member;
    outingId: string;
    /** The kit's orders, by where each was given from. */
    orders: Map<Place, string>;
  }
  type Place = 'stock' | 'A' | 'B';

  /**
   * A team whose Logistics may not read a sensitive kit's orders, as review B's probe has it: with
   * patients.view, inventory.view and inventory.manage, without patients.view_sensitive. On today's
   * run, which takes bags A and B, a count takes bag A's water below its minimum and a restock takes
   * team stock's water below 0, each with its minute; then a member of the run gives 2 of the kit
   * from team stock and from each bag, which hold 1, in [order]: three alerts Logistics reads by
   * their day. Run on the database's clock (the case sets it), so every alert opens on the day its
   * order was given.
   */
  async function co19World(name: string, order: readonly Place[]): Promise<Co19World> {
    const t = await inventoryTeam(h, name, { bagMinimumsOn: true });
    const giver = await memberWith(
      h,
      t.teamId,
      ['patients.view', 'patients.view_sensitive', 'encounters.chart', 'inventory.view'],
      { displayName: 'Demo co19 giver', credential: 'attending' },
    );
    const lead = await memberWith(h, t.teamId, ['routes.view', 'patients.view', 'encounters.chart'], {
      displayName: 'Demo co19 lead',
    });
    const logistics = await memberWith(h, t.teamId, ['patients.view', 'inventory.view', 'inventory.manage'], {
      displayName: 'Demo co19 logistics',
    });
    const programAdmin = await memberWith(
      h,
      t.teamId,
      ['team.manage_users', 'patients.view', 'patients.view_sensitive', 'encounters.chart', 'inventory.view'],
      { displayName: 'Demo co19 program admin' },
    );
    // Holds inventory.manage and may read the kit's orders.
    const keeper = await memberWith(
      h,
      t.teamId,
      ['patients.view', 'patients.view_sensitive', 'encounters.chart', 'inventory.manage'],
      { displayName: 'Demo co19 keeper' },
    );
    const kit = await newItem(h, t, 'Demo: co19 safer use kit', { sensitivity: 'sensitive' });
    const water = await newItem(h, t, 'Demo: co19 water');
    const bags = {
      A: await newBag(h, t, 'Demo: co19 bag A', [{ itemId: water, min: 5 }]),
      B: await newBag(h, t, 'Demo: co19 bag B'),
    };
    const outingId = await newOuting(h, t.teamId, {
      serviceDate: dayOf(h),
      lead: lead.userId,
      members: [lead.userId, giver.userId],
      bags: [await locationOf(h, t.teamId, bags.A), await locationOf(h, t.teamId, bags.B)],
    });
    // Counted a second before the kit is given, so no count holds a dispense (absorbs, 5.2).
    const counted = { receivedAt: new Date(h.clock.now.getTime() - 1000) };
    expect((await setUp(h, t, bags.A, water, 2, counted)).opened).toEqual(['below_minimum']);
    for (const bagId of [null, bags.A, bags.B]) await setUp(h, t, bagId, kit, 1, counted);
    const restocked = await send(h, logistics, t.teamId, 'POST', '/v1/inventory/restocks', {
      id: randomUUID(),
      bagId: bags.B,
      source: 'team_stock',
      lines: [{ itemId: water, quantity: 1 }],
    });
    expect(restocked.status, JSON.stringify(restocked.body)).toBe(200);
    const orders = new Map<Place, string>();
    for (const place of order) {
      const given = await dispensed(h, t, {
        itemId: kit,
        bagId: place === 'stock' ? null : bags[place],
        quantity: 2,
        author: giver.userId,
      });
      expect(given.movement.opened, place).toEqual(['negative']);
      orders.set(place, given.orderId);
    }
    return { t, lead, logistics, programAdmin, keeper, outingId, orders };
  }

  interface Listed {
    location: { kind: string; name: string | null };
    item: { name: string | null };
    kind: string;
    since: string | null;
    day: string;
    hidden: boolean;
  }
  /** An alert as a list places it and tells its time. */
  const told = (a: Listed) => [
    a.location.kind,
    a.location.name,
    a.item.name,
    a.kind,
    a.since,
    a.day,
    a.hidden,
  ];

  it('an alert opened by a dispense the reader may not read is shown by its day only', async () => {
    const was = h.clock.now;
    try {
      // One clock, the database's, as production has it: an alert opens by it, an order here by the
      // harness's.
      const [database] = await h.scratch.owner<{ now: Date }[]>`select now() as now`;
      h.clock.set(database!.now);
      const w = await co19World('CO-19 Alerts Team (demo)', ['stock', 'A', 'B']);
      const stored = await h.scratch.owner<{ id: string; openedAt: Date }[]>`
        select id, opened_at as "openedAt" from sineobex.stock_alerts
        where team_id = ${w.t.teamId} and closed_at is null order by opened_at`;
      // Opened in this order: the count's, the restock's, then the kit's from team stock, A and B.
      expect(stored).toHaveLength(5);
      const [counted, restocked, kitAtStock, kitAtA, kitAtB] = stored.map((a) => ({
        since: a.openedAt.toISOString(),
        day: a.openedAt.toISOString().slice(0, 10),
      }));
      const [given] = await h.scratch.owner<{ orderedAt: Date }[]>`
        select ordered_at as "orderedAt" from sineobex.encounter_orders
        where team_id = ${w.t.teamId} and id = ${w.orders.get('A')!}`;
      // Each opened on the day its order was given.
      const orderDay = given!.orderedAt.toISOString().slice(0, 10);
      expect([kitAtStock!.day, kitAtA!.day, kitAtB!.day]).toEqual([orderDay, orderDay, orderDay]);
      const kit = 'Demo: co19 safer use kit';
      const water = 'Demo: co19 water';

      // Logistics reads the kit's three by their day, after that day's alerts with a minute, team
      // stock's first, then the bags A–Z; the count's and the restock's keep their minute.
      const byDay = [
        ['team_stock', null, water, 'negative', restocked!.since, restocked!.day, false],
        ['bag', 'Demo: co19 bag A', water, 'below_minimum', counted!.since, counted!.day, false],
        ['team_stock', null, kit, 'negative', null, orderDay, true],
        ['bag', 'Demo: co19 bag A', kit, 'negative', null, orderDay, true],
        ['bag', 'Demo: co19 bag B', kit, 'negative', null, orderDay, true],
      ];
      const portal = await alertsOf(w.logistics, w.t.teamId, 'portal');
      expect(portal.status, JSON.stringify(portal.body)).toBe(200);
      expect(portal.body.alerts.map(told)).toEqual(byDay);
      // The rest of a hidden alert is as the portal shows any other.
      expect(portal.body.alerts[3]).toMatchObject({
        since: null,
        hidden: true,
        balance: -1,
        outing: { id: w.outingId },
      });
      // A Program Admin with patients.view_sensitive reads every minute, newest first.
      const everyMinute = [
        ['bag', 'Demo: co19 bag B', kit, 'negative', kitAtB!.since, orderDay, false],
        ['bag', 'Demo: co19 bag A', kit, 'negative', kitAtA!.since, orderDay, false],
        ['team_stock', null, kit, 'negative', kitAtStock!.since, orderDay, false],
        byDay[0],
        byDay[1],
      ];
      expect((await alertsOf(w.programAdmin, w.t.teamId, 'portal')).body.alerts.map(told)).toEqual(
        everyMinute,
      );

      // The kit given in the other order lists in the same order.
      const again = await co19World('CO-19 Alerts Again Team (demo)', ['B', 'A', 'stock']);
      const placed = (alerts: Listed[]) => alerts.map((a) => told(a).filter((_, i) => i !== 4 && i !== 5));
      expect(placed((await alertsOf(again.logistics, again.t.teamId, 'portal')).body.alerts)).toEqual(
        placed(portal.body.alerts),
      );

      // A phone: Logistics reads them as the portal does; an inventory.manage holder who may read the
      // orders reads every minute.
      const phone = await alertsOf(w.logistics, w.t.teamId, 'phone');
      expect(phone.body.alerts.map(told)).toEqual(byDay);
      expect(Object.keys(phone.body.alerts[2]).sort()).toEqual([
        'day',
        'hidden',
        'id',
        'item',
        'kind',
        'location',
        'since',
      ]);
      expect((await alertsOf(w.keeper, w.t.teamId, 'phone')).body.alerts.map(told)).toEqual(everyMinute);
      // The run's lead, without patients.view_sensitive: told nothing while it is under way, then its
      // alerts once it is over, the kit's by their day. Team stock's water fell on no run.
      expect((await alertsOf(w.lead, w.t.teamId, 'phone')).body).toEqual({ onRun: true, alerts: [] });
      const ended = await send(h, w.lead, w.t.teamId, 'POST', `/v1/inventory/outings/${w.outingId}/end`, {
        id: randomUUID(),
      });
      expect(ended.status, JSON.stringify(ended.body)).toBe(200);
      const led = await alertsOf(w.lead, w.t.teamId, 'phone');
      expect(led.body.onRun).toBe(false);
      expect(led.body.alerts.map(told)).toEqual(byDay.slice(1));
    } finally {
      h.clock.set(was);
    }
  });
});

describe('stock alerts name their team in their own SQL', () => {
  it('lists only the team’s own alerts, and onRun only for the team’s own outings, on the bypass scope', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const own = await inventoryTeam(h, 'Own Alerts Bypass Team (demo)');
      const email = `alerts-${randomUUID().slice(0, 8)}@example.com`;
      const me = await memberWith(h, own.teamId, ['inventory.view', 'inventory.manage'], { email });
      // The same person on the other team too, out on its run today, which its bag's alert opened on.
      const theirs = await alertTeam('Other Alerts Bypass Team (demo)', async (teamId) => {
        const [role] = await h.scratch.owner<{ id: string }[]>`
          insert into sineobex.roles (team_id, key, name, permissions)
          values (${teamId}, ${`field_${randomUUID().slice(0, 8)}`}, 'Demo field', ${['routes.view', 'inventory.view', 'inventory.manage']})
          returning id`;
        await h.scratch.owner`
          insert into sineobex.team_memberships (team_id, user_id, role_id) values (${teamId}, ${me.userId}, ${role!.id})`;
        return [me];
      });
      // There, they are on its run.
      const there = await bypass.scope(theirs.t.teamId, email);
      expect(await listAlerts(there, 'phone')).toEqual({ onRun: true, alerts: [] });

      const scope = await bypass.scope(own.teamId, email);
      for (const surface of ['phone', 'portal'] as const)
        expect(await listAlerts(scope, surface)).toEqual({ onRun: false, alerts: [] });
    } finally {
      await bypass.end();
    }
  });
});

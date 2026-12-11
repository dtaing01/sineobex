import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { locationStock, LOG_PAGE_LINES, supplyLog } from '../src/inventory/reads.ts';
import { bypassRowSecurity } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import {
  dayOf,
  dispensed,
  HOUR,
  inventoryTeam,
  move,
  newBag,
  newItem,
  newOuting,
  send,
  setSettings,
  setUp,
  withAuditRefused,
  type Answer,
  type InventoryTeam,
} from './inventory-fixtures.ts';
import {
  auditMark,
  createPatient,
  expectAudit,
  logSpy,
  memberWith,
  type Member,
} from './patient-fixtures.ts';

/**
 * What a location holds and the supply log (phase 6 design 4.2, 5.2, 7; I2-stock-log): a location's
 * items A–Z with balance, minimum and the alerts the caller is shown; the log of every movement, a
 * dispense or void naming its visit only to a reader of its order, and shown by its day alone to
 * anyone else (CO-19), each read that showed a visit logged with its patients. Every team, person,
 * patient, item and bag is made up.
 */

const spy = logSpy();
let h: Harness;

beforeAll(async () => {
  h = await createHarness({ log: spy.log });
});

afterAll(async () => {
  await h?.close();
});

const stockOf = (m: Member, teamId: string, id: string) =>
  send(h, m, teamId, 'GET', `/v1/inventory/locations/${id}/stock`);
const logOf = (m: Member, teamId: string, query: Record<string, string> = {}) =>
  send(h, m, teamId, 'GET', `/v1/inventory/movements?${new URLSearchParams(query)}`);
const at = (hours: number) => new Date(h.clock.now.getTime() + hours * HOUR);

describe('GET /v1/inventory/locations/{id}/stock', () => {
  it('lists what a location holds A–Z, with its balance, minimum and the alerts the caller is shown', async () => {
    const t = await inventoryTeam(h, 'Stock Team (demo)', { bagMinimumsOn: true });
    // Reads patients too, so the order that took masks below 0 is one they may read.
    const viewer = await memberWith(h, t.teamId, ['inventory.view', 'patients.view']);
    const [water, socks, apples, masks, wipes] = [
      await newItem(h, t, 'Demo: water', { unit: 'bottle' }),
      await newItem(h, t, 'Demo: socks', { unit: 'pair' }),
      await newItem(h, t, 'demo: apples'),
      await newItem(h, t, 'Demo: masks'),
      await newItem(h, t, 'Demo: wipes'),
    ];
    const bag = await newBag(h, t, 'Demo: stocked bag', [
      { itemId: water, min: 5 },
      { itemId: socks, min: 2 },
      { itemId: masks, min: 4 },
    ]);
    const below = await setUp(h, t, bag, water, 2);
    await setUp(h, t, bag, socks, 3);
    await setUp(h, t, bag, apples, 0);
    await setUp(h, t, bag, wipes, 4);
    // Taken out of the bag: no longer listed, its balance 0.
    await move(h, t, {
      bagId: bag,
      itemId: wipes,
      quantity: -4,
      reason: 'not_carried',
      counted: 0,
      note: 'Demo: gone',
    });
    // Given from the bag without being listed in it: shown as not carried, with its minimum not counting.
    const given = await dispensed(h, t, { itemId: masks, bagId: bag, quantity: 1, author: t.admin.userId });
    expect(given.movement.opened).toEqual(['negative']);

    const r = await stockOf(viewer, t.teamId, bag);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.location).toMatchObject({
      id: bag,
      kind: 'bag',
      name: 'Demo: stocked bag',
      itemCount: 3,
      openAlerts: 2,
    });
    const alertOf = async (itemId: string) => {
      const [a] = await h.scratch.owner<{ id: string; kind: string; openedAt: Date }[]>`
        select id, kind, opened_at as "openedAt" from sineobex.stock_alerts
        where team_id = ${t.teamId} and location_id = ${bag} and item_id = ${itemId} and closed_at is null`;
      const since = a!.openedAt.toISOString();
      return [{ id: a!.id, kind: a!.kind, since, day: since.slice(0, 10), hidden: false }];
    };
    expect(below.opened).toEqual(['below_minimum']);
    expect(r.body.items).toEqual([
      {
        itemId: apples,
        name: 'demo: apples',
        unit: 'each',
        state: 'active',
        balance: 0,
        carried: true,
        minimum: null,
        alerts: [],
      },
      {
        itemId: masks,
        name: 'Demo: masks',
        unit: 'each',
        state: 'active',
        balance: -1,
        carried: false,
        minimum: null,
        alerts: await alertOf(masks),
      },
      {
        itemId: socks,
        name: 'Demo: socks',
        unit: 'pair',
        state: 'active',
        balance: 3,
        carried: true,
        minimum: 2,
        alerts: [],
      },
      {
        itemId: water,
        name: 'Demo: water',
        unit: 'bottle',
        state: 'active',
        balance: 2,
        carried: true,
        minimum: 5,
        alerts: await alertOf(water),
      },
    ]);

    // Minimums off: none counts, and the reminder is shown to no one.
    await setSettings(h, t, { bagMinimumsOn: false });
    const off = await stockOf(viewer, t.teamId, bag);
    expect(
      off.body.items.map((i: { minimum: number | null; alerts: unknown[] }) => [i.minimum, i.alerts.length]),
    ).toEqual([
      [null, 0],
      [null, 1],
      [null, 0],
      [null, 0],
    ]);
    // On a run under way, no alert is shown on the portal (BM-87).
    await setSettings(h, t, { bagMinimumsOn: true });
    const runner = await memberWith(h, t.teamId, ['inventory.view', 'routes.view']);
    await newOuting(h, t.teamId, {
      serviceDate: dayOf(h),
      lead: runner.userId,
      members: [runner.userId],
      bags: [],
    });
    const onRun = await stockOf(runner, t.teamId, bag);
    expect(onRun.body.items.flatMap((i: { alerts: unknown[] }) => i.alerts)).toEqual([]);
  });

  // A line holds an alert of each kind at once (0028 stock_alerts_one_open): review A's I2A-5 found
  // no case with two, so the order of a line's alerts was held by nothing.
  it('lists a line’s two alerts oldest first, each with its minute: below its minimum, then below 0', async () => {
    const t = await inventoryTeam(h, 'Two Alerts Team (demo)', { bagMinimumsOn: true });
    // Reads patients too, so the order that took the line below 0 is one they may read.
    const viewer = await memberWith(h, t.teamId, ['inventory.view', 'patients.view']);
    const water = await newItem(h, t, 'Demo: alert water');
    const bag = await newBag(h, t, 'Demo: two alerts bag', [{ itemId: water, min: 5 }]);
    const below = await setUp(h, t, bag, water, 2, { receivedAt: at(-3) });
    expect(below.opened).toEqual(['below_minimum']);
    const given = await dispensed(h, t, {
      itemId: water,
      bagId: bag,
      quantity: 3,
      author: t.admin.userId,
      at: at(-1),
    });
    expect(given.movement.opened).toEqual(['negative']);
    const opened = await h.scratch.owner<{ id: string; kind: string; openedAt: Date }[]>`
      select id, kind, opened_at as "openedAt" from sineobex.stock_alerts
      where team_id = ${t.teamId} and location_id = ${bag} and item_id = ${water} and closed_at is null
      order by opened_at`;
    expect(opened.map((a) => a.kind)).toEqual(['below_minimum', 'negative']);

    const r = await stockOf(viewer, t.teamId, bag);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.items).toHaveLength(1);
    expect(r.body.items[0]).toMatchObject({ itemId: water, balance: -1, minimum: 5 });
    expect(
      r.body.items[0].alerts.map((a: { id: string; kind: string; since: string | null }) => [
        a.id,
        a.kind,
        a.since,
      ]),
    ).toEqual(opened.map((a) => [a.id, a.kind, a.openedAt.toISOString()]));
  });

  it('an alert opened by a dispense the reader may not read is shown by its day only', async () => {
    const was = h.clock.now;
    try {
      // One clock, the database's, as production has it: an alert opens by it, an order here by the
      // harness's.
      const [database] = await h.scratch.owner<{ now: Date }[]>`select now() as now`;
      h.clock.set(database!.now);
      const t = await inventoryTeam(h, 'CO-19 Stock Team (demo)', { bagMinimumsOn: false });
      const giver = await memberWith(
        h,
        t.teamId,
        ['patients.view', 'patients.view_sensitive', 'encounters.chart', 'inventory.view'],
        { displayName: 'Demo co19 giver', credential: 'attending' },
      );
      // Review B's probe's reader: Logistics without patients.view_sensitive, who may not read the
      // kit's order.
      const logistics = await memberWith(h, t.teamId, [
        'patients.view',
        'inventory.view',
        'inventory.manage',
      ]);
      const programAdmin = await memberWith(h, t.teamId, [
        'team.manage_users',
        'patients.view',
        'patients.view_sensitive',
        'encounters.chart',
        'inventory.view',
      ]);
      const kit = await newItem(h, t, 'Demo: co19 safer use kit', { sensitivity: 'sensitive' });
      const bag = await newBag(h, t, 'Demo: co19 stock bag', [{ itemId: kit, min: 5 }]);
      // Two more bags whose kit line the kit's orders take below its minimum and below 0, one in each
      // order.
      const first = await newBag(h, t, 'Demo: co19 reminder first bag', [{ itemId: kit, min: 5 }]);
      const last = await newBag(h, t, 'Demo: co19 reminder last bag', [{ itemId: kit, min: 5 }]);
      const give = (bagId: string, quantity: number) =>
        dispensed(h, t, { itemId: kit, bagId, quantity, author: giver.userId });
      await setUp(h, t, bag, kit, 1, { receivedAt: at(-1) });
      await setUp(h, t, last, kit, 1, { receivedAt: at(-1) });
      const given = await give(bag, 3);
      expect(given.movement.opened).toEqual(['negative']);
      expect((await give(last, 3)).movement.opened).toEqual(['negative']);
      // Minimums on: the last bag's line opens its reminder; the first bag's opens it, then goes below
      // 0. Then a restock that leaves the stock bag's line below 0 opens its reminder after, with its
      // minute, and takes team stock below 0.
      await setSettings(h, t, { bagMinimumsOn: true });
      expect((await give(last, 1)).movement.opened).toEqual(['below_minimum']);
      await setUp(h, t, first, kit, 6, { receivedAt: at(-1) });
      expect((await give(first, 2)).movement.opened).toEqual(['below_minimum']);
      expect((await give(first, 5)).movement.opened).toEqual(['negative']);
      const restocked = await send(h, logistics, t.teamId, 'POST', '/v1/inventory/restocks', {
        id: randomUUID(),
        bagId: bag,
        source: 'team_stock',
        lines: [{ itemId: kit, quantity: 1 }],
      });
      expect(restocked.status, JSON.stringify(restocked.body)).toBe(200);
      const stored = await h.scratch.owner<
        { id: string; locationId: string; kind: string; openedAt: Date }[]
      >`
        select id, location_id as "locationId", kind, opened_at as "openedAt" from sineobex.stock_alerts
        where team_id = ${t.teamId} and item_id = ${kit} and closed_at is null order by opened_at`;
      const ofBag = stored.filter((a) => a.locationId === bag);
      expect(ofBag.map((a) => a.kind)).toEqual(['negative', 'below_minimum']);
      const [negative, below] = ofBag.map((a) => ({
        id: a.id,
        kind: a.kind,
        since: a.openedAt.toISOString(),
        day: a.openedAt.toISOString().slice(0, 10),
      }));
      const [order] = await h.scratch.owner<{ orderedAt: Date }[]>`
        select ordered_at as "orderedAt" from sineobex.encounter_orders
        where team_id = ${t.teamId} and id = ${given.orderId}`;
      const orderDay = order!.orderedAt.toISOString().slice(0, 10);
      expect(negative!.day).toBe(orderDay);

      // Logistics reads the dispense's by its day, after the line's alert with a minute that day.
      const page = await stockOf(logistics, t.teamId, bag);
      expect(page.status, JSON.stringify(page.body)).toBe(200);
      expect(page.body.items).toHaveLength(1);
      expect(page.body.items[0].alerts).toEqual([
        { ...below!, hidden: false },
        { id: negative!.id, kind: 'negative', since: null, day: orderDay, hidden: true },
      ]);
      // A Program Admin with patients.view_sensitive reads both minutes, oldest first.
      const admin = await stockOf(programAdmin, t.teamId, bag);
      expect(admin.body.items[0].alerts).toEqual([
        { ...negative!, hidden: false },
        { ...below!, hidden: false },
      ]);
      // Two it reads by their day on one line list by kind, whichever opened first.
      const openedAt = (bagId: string) => stored.filter((a) => a.locationId === bagId);
      expect(openedAt(first).map((a) => a.kind)).toEqual(['below_minimum', 'negative']);
      expect(openedAt(last).map((a) => a.kind)).toEqual(['negative', 'below_minimum']);
      for (const bagId of [first, last]) {
        const line = await stockOf(logistics, t.teamId, bagId);
        expect(line.body.items[0].alerts).toEqual(
          ['below_minimum', 'negative'].map((kind) => ({
            id: openedAt(bagId).find((a) => a.kind === kind)!.id,
            kind,
            since: null,
            day: orderDay,
            hidden: true,
          })),
        );
      }
      // Team stock's line went below 0 by the restock, which keeps its minute.
      const ofTeamStock = stored.filter((a) => ![bag, first, last].includes(a.locationId));
      expect(ofTeamStock).toHaveLength(1);
      const [teamStock] = ofTeamStock;
      const stock = await stockOf(logistics, t.teamId, teamStock!.locationId);
      expect(stock.body.items.map((i: { alerts: unknown[] }) => i.alerts)).toEqual([
        [
          {
            id: teamStock!.id,
            kind: 'negative',
            since: teamStock!.openedAt.toISOString(),
            day: teamStock!.openedAt.toISOString().slice(0, 10),
            hidden: false,
          },
        ],
      ]);
    } finally {
      h.clock.set(was);
    }
  });

  it('shows team stock by its ID, a bag nothing has moved at as holding nothing, and 404 for anything else', async () => {
    const t = await inventoryTeam(h, 'Empty Stock Team (demo)');
    const viewer = await memberWith(h, t.teamId, ['inventory.view']);
    const bag = await newBag(h, t, 'Demo: unmoved bag');
    const empty = await stockOf(viewer, t.teamId, bag);
    expect(empty.status).toBe(200);
    expect(empty.body).toMatchObject({ location: { id: bag, kind: 'bag', setUp: false }, items: [] });

    const item = await newItem(h, t, 'Demo: soap');
    const stock = await move(h, t, { bagId: null, itemId: item, quantity: 6, reason: 'received' });
    const held = await stockOf(viewer, t.teamId, stock.locationId);
    expect(held.body).toMatchObject({
      location: { id: stock.locationId, kind: 'team_stock', bagId: null },
      items: [{ itemId: item, balance: 6, carried: true, minimum: null }],
    });

    for (const id of [randomUUID(), item]) {
      const r = await stockOf(viewer, t.teamId, id);
      expect(r.status, id).toBe(404);
    }
  });

  it('finds no other team’s location, with row-level security out of the way (D146)', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const t = await inventoryTeam(h, 'Own Stock Team (demo)');
      const other = await inventoryTeam(h, 'Other Stock Team (demo)');
      const theirs = await newBag(h, other, 'Demo: their stocked bag');
      await setUp(h, other, theirs, await newItem(h, other, 'Demo: their soap'), 3);
      const email = `stock-${randomUUID().slice(0, 8)}@example.com`;
      await memberWith(h, t.teamId, ['inventory.view'], { email });
      const scope = await bypass.scope(t.teamId, email);
      const outcome = await locationStock(scope, theirs).then(
        (s) => s.items.length,
        (e: { status?: number }) => e.status,
      );
      expect(outcome).toBe(404);
    } finally {
      await bypass.end();
    }
  });
});

describe('GET /v1/inventory/movements', () => {
  let t: InventoryTeam;
  let clerk: Member; // reads patients: an order of a plain item
  let stockOnly: Member; // reads stock, no patient
  let author: Member; // gives orders, and reads their own
  let bag: string;
  let soap: string;
  let kit: string;
  let gauze: string;

  beforeAll(async () => {
    t = await inventoryTeam(h, 'Log Team (demo)');
    clerk = await memberWith(h, t.teamId, ['inventory.view', 'patients.view'], { displayName: 'Demo Clerk' });
    stockOnly = await memberWith(h, t.teamId, ['inventory.view'], { displayName: 'Demo Stocker' });
    author = await memberWith(h, t.teamId, ['inventory.view', 'patients.view', 'encounters.chart'], {
      displayName: 'Demo Giver',
    });
    bag = await newBag(h, t, 'Demo: log bag');
    soap = await newItem(h, t, 'Demo: b soap');
    kit = await newItem(h, t, 'Demo: a kit', { sensitivity: 'sensitive' });
    gauze = await newItem(h, t, 'Demo: gauze');
  });

  it('lists who moved what, where, how many, why and when, newest first, with a count’s note', async () => {
    const day = dayOf(h, -20);
    const base = new Date(`${day}T08:00:00Z`).getTime();
    const when = (hours: number) => new Date(base + hours * HOUR);
    const pair = randomUUID();
    await setUp(h, t, bag, gauze, 2, { receivedAt: when(0) });
    await move(h, t, { bagId: null, itemId: gauze, quantity: 10, reason: 'received', receivedAt: when(1) });
    await move(h, t, {
      bagId: null,
      itemId: gauze,
      quantity: -3,
      reason: 'restock_out',
      pairId: pair,
      receivedAt: when(2),
    });
    await move(h, t, {
      bagId: bag,
      itemId: gauze,
      quantity: 3,
      reason: 'restock_in',
      pairId: pair,
      receivedAt: when(2),
    });
    await move(h, t, {
      bagId: bag,
      itemId: gauze,
      quantity: -1,
      reason: 'recount',
      counted: 4,
      note: 'Demo: one was torn',
      receivedAt: when(3),
    });

    const r = await logOf(clerk, t.teamId, { from: day, to: day });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const admin = { userId: t.admin.userId, displayName: expect.any(String) };
    const bagAt = { kind: 'bag', bagId: bag, name: 'Demo: log bag', id: bag };
    const item = { id: gauze, name: 'Demo: gauze', unit: 'each' };
    expect(r.body.nextTo).toBeNull();
    expect(r.body.lines).toMatchObject([
      {
        reason: 'recount',
        quantity: -1,
        counted: 4,
        note: 'Demo: one was torn',
        location: bagAt,
        at: when(3).toISOString(),
      },
      { reason: 'restock_in', quantity: 3, counted: null, note: null, location: bagAt },
      { reason: 'restock_out', quantity: -3, location: { kind: 'team_stock', bagId: null, name: null } },
      { reason: 'received', quantity: 10, location: { kind: 'team_stock' } },
      { reason: 'setup_count', quantity: 2, counted: 2, location: bagAt, at: when(0).toISOString() },
    ]);
    for (const line of r.body.lines)
      expect(line).toMatchObject({
        day,
        item,
        user: admin,
        hidden: false,
        encounterId: null,
        orderId: null,
        id: expect.any(String),
      });

    // Each filter narrows it.
    const reasons = async (query: Record<string, string>) =>
      (await logOf(clerk, t.teamId, { from: day, to: day, ...query })).body.lines.map(
        (l: { reason: string }) => l.reason,
      );
    expect(await reasons({ locationId: bag })).toEqual(['recount', 'restock_in', 'setup_count']);
    expect(await reasons({ reason: 'restock_out' })).toEqual(['restock_out']);
    expect(await reasons({ itemId: soap })).toEqual([]);
    expect((await logOf(clerk, t.teamId, { from: dayOf(h, -19), to: dayOf(h, -19) })).body.lines).toEqual([]);
  });

  it('shows a dispense’s visit only to a reader of its order, and anyone else its day alone, after the day’s other lines (CO-19)', async () => {
    const day = dayOf(h, -10);
    const base = new Date(`${day}T08:00:00Z`).getTime();
    const when = (hours: number) => new Date(base + hours * HOUR);
    const plain = await createPatient(h, t.teamId, author.userId, { preferredName: 'Demo Wren' });
    const quiet = await createPatient(h, t.teamId, author.userId, { preferredName: 'Demo Lark' });
    await move(h, t, { bagId: bag, itemId: soap, quantity: 5, reason: 'restock_in', receivedAt: when(0) });
    await move(h, t, { bagId: bag, itemId: kit, quantity: 5, reason: 'restock_in', receivedAt: when(0) });
    // The kit, which only a reader of sensitive details reads, given before the soap, but listed by its item.
    const kitOrder = await dispensed(h, t, {
      itemId: kit,
      bagId: bag,
      quantity: 1,
      author: author.userId,
      patientId: quiet.id,
      at: when(1),
    });
    const soapOrder = await dispensed(h, t, {
      itemId: soap,
      bagId: bag,
      quantity: 2,
      author: author.userId,
      patientId: plain.id,
      at: when(2),
    });
    await move(h, t, { bagId: bag, itemId: gauze, quantity: 1, reason: 'restock_in', receivedAt: when(3) });

    const hiddenLine = (itemId: string, name: string, quantity: number) => ({
      id: null,
      day,
      at: null,
      reason: 'dispense',
      quantity,
      counted: null,
      note: null,
      location: { id: bag, kind: 'bag', bagId: bag, name: 'Demo: log bag' },
      item: { id: itemId, name, unit: 'each' },
      user: null,
      encounterId: null,
      orderId: null,
      hidden: true,
    });
    const shownLine = (
      o: { orderId: string; encounterId: string },
      itemId: string,
      hours: number,
      quantity: number,
    ) =>
      expect.objectContaining({
        id: expect.any(String),
        at: when(hours).toISOString(),
        reason: 'dispense',
        quantity,
        item: expect.objectContaining({ id: itemId }),
        user: { userId: author.userId, displayName: 'Demo Giver' },
        encounterId: o.encounterId,
        orderId: o.orderId,
        hidden: false,
      });
    const query = { from: day, to: day };

    // The clerk reads the soap's order, not the kit's.
    let mark = await auditMark(h);
    const asClerk = await logOf(clerk, t.teamId, query);
    expect(asClerk.body.lines.map((l: { reason: string; hidden: boolean }) => [l.reason, l.hidden])).toEqual([
      ['restock_in', false],
      ['dispense', false],
      ['restock_in', false],
      ['restock_in', false],
      ['dispense', true],
    ]);
    expect(asClerk.body.lines[1]).toEqual(shownLine(soapOrder, soap, 2, -2));
    expect(asClerk.body.lines[4]).toEqual(hiddenLine(kit, 'Demo: a kit', -1));
    const [seen] = await expectAudit(h, 'inventory.log_viewed', { after: mark, teamId: t.teamId, count: 1 });
    expect(seen).toMatchObject({
      actorUserId: clerk.userId,
      patientId: null,
      details: { patientIds: [plain.id], count: 1 },
    });

    // Stock alone reads no order: both by their day, A–Z by item, after the day's other lines, and nothing logged.
    mark = await auditMark(h);
    const asStocker = await logOf(stockOnly, t.teamId, query);
    expect(asStocker.body.lines.slice(3)).toEqual([
      hiddenLine(kit, 'Demo: a kit', -1),
      hiddenLine(soap, 'Demo: b soap', -2),
    ]);
    await expectAudit(h, 'inventory.log_viewed', { after: mark, teamId: t.teamId, count: 0 });

    // Their author reads both, and the event names both patients.
    mark = await auditMark(h);
    const asAuthor = await logOf(author, t.teamId, query);
    expect(asAuthor.body.lines.filter((l: { hidden: boolean }) => l.hidden)).toEqual([]);
    expect(asAuthor.body.lines[2]).toEqual(shownLine(kitOrder, kit, 1, -1));
    const [both] = await expectAudit(h, 'inventory.log_viewed', { after: mark, teamId: t.teamId, count: 1 });
    expect(both!.details).toEqual({ patientIds: [plain.id, quiet.id].sort(), count: 2 });

    // No line, log or event names a patient or the kit, and the query names neither.
    spy.expectClean(['Demo Wren', 'Demo Lark', 'Demo: a kit', 'Demo: b soap']);
  });

  it('shows the count_absorbed that followed a dispense its reader may not read by its day alone', async () => {
    const day = dayOf(h, -5);
    const base = new Date(`${day}T08:00:00Z`).getTime();
    const when = (hours: number) => new Date(base + hours * HOUR);
    const lateBag = await newBag(h, t, 'Demo: late bag');
    await setUp(h, t, lateBag, kit, 4, { receivedAt: when(2) });
    // Given at 1, synced at 3: the count at 2 already held it.
    const late = await dispensed(h, t, {
      itemId: kit,
      bagId: lateBag,
      quantity: 1,
      author: author.userId,
      at: when(1),
      receivedAt: when(3),
    });
    expect(late.movement.absorbedBy).not.toBeNull();

    const query = { from: day, to: day, locationId: lateBag };
    const asClerk = await logOf(clerk, t.teamId, query);
    expect(
      asClerk.body.lines.map((l: { reason: string; hidden: boolean; at: string | null }) => [
        l.reason,
        l.hidden,
        l.at,
      ]),
    ).toEqual([
      ['setup_count', false, when(2).toISOString()],
      ['count_absorbed', true, null],
      ['dispense', true, null],
    ]);
    const asAuthor = await logOf(author, t.teamId, query);
    expect(
      asAuthor.body.lines.map((l: { reason: string; orderId: string | null }) => [l.reason, l.orderId]),
    ).toEqual([
      ['count_absorbed', late.orderId],
      ['setup_count', null],
      ['dispense', late.orderId],
    ]);
  });

  it('shows nothing when its event cannot be written, and needs none when it showed no visit', async () => {
    const day = dayOf(h, -10);
    const refused: Answer = await withAuditRefused(h, 'inventory.log_viewed', () =>
      logOf(clerk, t.teamId, { from: day, to: day }),
    );
    expect(refused.status).toBe(500);
    expect(JSON.stringify(refused.body)).not.toContain('dispense');
    const quiet = await withAuditRefused(h, 'inventory.log_viewed', () =>
      logOf(stockOnly, t.teamId, { from: day, to: day }),
    );
    expect(quiet.status).toBe(200);
  });

  it('refuses a day that is not one', async () => {
    const notDays: Record<string, string>[] = [
      { from: '2026-02-30' },
      { to: '20261020' },
      { from: '2026-10-20T00:00:00Z' },
      // A day of year 0 has the shape and JavaScript reads it, but the database has no place for it.
      { from: '0000-01-01' },
      { to: '0000-12-31' },
    ];
    for (const query of notDays) {
      const r = await logOf(clerk, t.teamId, query);
      expect(r.status, JSON.stringify(query)).toBe(422);
    }
  });

  // Review A's I2A-5: a line at the first instant of the from day was held by no case.
  it('lists the from day from its first instant and the to day to its last, and nothing past either', async () => {
    const [before, from, to, after] = [dayOf(h, -31), dayOf(h, -30), dayOf(h, -29), dayOf(h, -28)];
    for (const instant of [
      `${before}T23:59:59.999Z`,
      `${from}T00:00:00.000Z`,
      `${to}T23:59:59.999Z`,
      `${after}T00:00:00.000Z`,
    ])
      await move(h, t, {
        bagId: null,
        itemId: soap,
        quantity: 1,
        reason: 'received',
        receivedAt: new Date(instant),
      });
    const r = await logOf(clerk, t.teamId, { from, to });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.lines.map((l: { day: string; at: string | null }) => [l.day, l.at])).toEqual([
      [to, `${to}T23:59:59.999Z`],
      [from, `${from}T00:00:00.000Z`],
    ]);
  });

  it('pages by whole days, at least one a page, and names the next day to ask for', async () => {
    const p = await inventoryTeam(h, 'Paged Log Team (demo)');
    const item = await newItem(h, p, 'Demo: paged item');
    const stock = await move(h, p, {
      bagId: null,
      itemId: item,
      quantity: 1,
      reason: 'received',
      receivedAt: at(-24 * 40),
    });
    const days = [dayOf(h, -1), dayOf(h, -2), dayOf(h, -3), dayOf(h, -4)];
    const sizes = [LOG_PAGE_LINES - 40, 50, 5, LOG_PAGE_LINES + 20];
    for (const [i, day] of days.entries())
      await h.scratch.owner`
        insert into sineobex.stock_movements (team_id, location_id, item_id, quantity, reason, effective_at,
          recorded_by, clock_verified, received_at)
        select ${p.teamId}, ${stock.locationId}, ${item}, 1, 'received',
          (${day}::date + n * interval '1 minute') at time zone 'UTC', ${p.admin.userId}, true,
          (${day}::date + n * interval '1 minute') at time zone 'UTC'
        from generate_series(1, ${sizes[i]!}) n`;
    const page = async (to?: string) => {
      const r = await logOf(p.admin, p.teamId, { from: days[3]!, ...(to ? { to } : {}) });
      const counts = new Map<string, number>();
      for (const l of r.body.lines) counts.set(l.day, (counts.get(l.day) ?? 0) + 1);
      return { counts: [...counts.entries()], nextTo: r.body.nextTo };
    };
    // The first two days reach a page; the next starts at the third.
    expect(await page()).toEqual({
      counts: [
        [days[0], sizes[0]],
        [days[1], sizes[1]],
      ],
      nextTo: days[2],
    });
    expect(await page(days[2])).toEqual({
      counts: [
        [days[2], sizes[2]],
        [days[3], sizes[3]],
      ],
      nextTo: null,
    });
    // A day longer than a page is a page of its own, whole.
    expect(await page(days[3])).toEqual({ counts: [[days[3], sizes[3]]], nextTo: null });
  });

  it('reads no other team’s movements or orders, with row-level security out of the way (D146)', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const own = await inventoryTeam(h, 'Own Log Team (demo)');
      const other = await inventoryTeam(h, 'Other Log Team (demo)');
      const email = `log-${randomUUID().slice(0, 8)}@example.com`;
      await memberWith(h, own.teamId, ['inventory.view', 'patients.view'], { email });
      const theirs = await newItem(h, other, 'Demo: their log item');
      const theirBag = await newBag(h, other, 'Demo: their log bag');
      await setUp(h, other, theirBag, theirs, 3, { receivedAt: at(-2) });
      // A late order of theirs, whose count_absorbed names it.
      await dispensed(h, other, {
        itemId: theirs,
        bagId: theirBag,
        quantity: 1,
        author: other.admin.userId,
        at: at(-3),
        receivedAt: at(-1),
      });
      const mine = await newItem(h, own, 'Demo: own log item');
      await move(h, own, { bagId: null, itemId: mine, quantity: 2, reason: 'received', receivedAt: at(-1) });

      const log = await supplyLog(await bypass.scope(own.teamId, email), {});
      expect(log.lines.map((l) => [l.reason, l.item.id])).toEqual([['received', mine]]);
    } finally {
      await bypass.end();
    }
  });
});

import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '../src/db/database.ts';
import { markNotCarried, recordCount } from '../src/inventory/counts.ts';
import { writeMovement } from '../src/inventory/movements.ts';
import { bypassRowSecurity } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import {
  auditOf,
  DAY,
  dispensed,
  expectUndone,
  inventoryFootprint,
  inventoryTeam,
  move,
  newBag,
  newItem,
  send,
  setUp,
  withAuditRefused,
  type InventoryTeam,
} from './inventory-fixtures.ts';
import { auditMark, expectAudit, expectAuditClean, memberWith, type Member } from './patient-fixtures.ts';
import { whileLocked } from './presets-fixtures.ts';
import { createEncounter } from './sync-fixtures.ts';

/**
 * Counts (phase 6 design 4.2, 5.2, 7; I2-counts): a location's set-up count, once; a correction,
 * with its reason kept on each row and never audited (PL-31, PL-14); an item taken off a location's
 * list (Not carried). Under the team lock each line's balance is read and a row of counted − that
 * balance written, a line that matches as a row of 0. Every team, person, item and bag is made up.
 */

let h: Harness;

beforeAll(async () => {
  h = await createHarness();
});

afterAll(async () => {
  await h?.close();
});

const countOf = (m: Member, teamId: string, body: unknown) =>
  send(h, m, teamId, 'POST', '/v1/inventory/counts', body);
const notCarriedOf = (m: Member, teamId: string, locationId: string, itemId: string, body: unknown) =>
  send(h, m, teamId, 'POST', `/v1/inventory/locations/${locationId}/items/${itemId}/not-carried`, body);

interface Row {
  itemId: string;
  quantity: number;
  reason: string;
  counted: number | null;
  note: string | null;
  recordedBy: string;
}

const actRowsOf = (teamId: string, actId: string) =>
  h.scratch.owner<Row[]>`
    select item_id as "itemId", quantity, reason, counted, note, recorded_by as "recordedBy"
    from sineobex.stock_movements where team_id = ${teamId} and act_id = ${actId}`;

const balanceOf = async (teamId: string, locationId: string, itemId: string) => {
  const [row] = await h.scratch.owner<{ quantity: number; carried: boolean }[]>`
    select quantity, carried from sineobex.stock_balances
    where team_id = ${teamId} and location_id = ${locationId} and item_id = ${itemId}`;
  return row ?? null;
};

/** The rows of an act by item, as [reason, quantity, counted, note]. */
const byItem = (rows: Row[]) =>
  Object.fromEntries(rows.map((r) => [r.itemId, [r.reason, r.quantity, r.counted, r.note]]));

describe('POST /v1/inventory/counts', () => {
  let t: InventoryTeam;
  let logistics: Member;
  let water: string;
  let socks: string;
  let masks: string;

  beforeAll(async () => {
    t = await inventoryTeam(h, 'Count Team (demo)');
    logistics = await memberWith(h, t.teamId, ['inventory.view', 'inventory.manage'], {
      displayName: 'Demo Logistics',
    });
    water = await newItem(h, t, 'Demo: water');
    socks = await newItem(h, t, 'Demo: socks');
    masks = await newItem(h, t, 'Demo: masks');
  });

  it('sets a location up, a setup_count row a line of counted − its balance before, 0 included, and logs the location and its line count', async () => {
    const bag = await newBag(h, t, 'Demo: set-up bag');
    // Given from before it was counted: the count already holds what it took.
    await dispensed(h, t, { itemId: water, bagId: bag, quantity: 2, author: t.admin.userId });
    expect(await balanceOf(t.teamId, bag, water)).toEqual({ quantity: -2, carried: false });
    const id = randomUUID();
    const mark = await auditMark(h);

    const r = await countOf(logistics, t.teamId, {
      id,
      locationId: bag,
      kind: 'setup',
      lines: [
        { itemId: water, counted: 5 },
        { itemId: socks, counted: 3 },
        { itemId: masks, counted: 0 },
      ],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toEqual({
      balances: [
        { locationId: bag, itemId: water, quantity: 5 },
        { locationId: bag, itemId: socks, quantity: 3 },
        { locationId: bag, itemId: masks, quantity: 0 },
      ],
    });
    const rows = await actRowsOf(t.teamId, id);
    expect(byItem(rows)).toEqual({
      [water]: ['setup_count', 7, 5, null],
      [socks]: ['setup_count', 3, 3, null],
      [masks]: ['setup_count', 0, 0, null],
    });
    for (const row of rows) expect(row.recordedBy).toBe(logistics.userId);
    expect(await balanceOf(t.teamId, bag, water)).toEqual({ quantity: 5, carried: true });
    expect(await balanceOf(t.teamId, bag, masks)).toEqual({ quantity: 0, carried: true });
    const [event] = await expectAudit(h, 'inventory.set_up', { after: mark, teamId: t.teamId, count: 1 });
    expect(event).toMatchObject({
      actorUserId: logistics.userId,
      entity: 'stock_location',
      entityId: bag,
      patientId: null,
      details: { locationId: bag, lineCount: 3 },
    });
    await expectAudit(h, 'access.denied', { after: mark, teamId: t.teamId, count: 0 });
  });

  it('sets team stock up by no ID, making its location at its first count', async () => {
    const s = await inventoryTeam(h, 'Stock Count Team (demo)');
    const soap = await newItem(h, s, 'Demo: soap');
    const r = await countOf(s.admin, s.teamId, {
      id: randomUUID(),
      locationId: null,
      kind: 'setup',
      lines: [{ itemId: soap, counted: 12 }],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const [stock] = await h.scratch.owner<{ id: string }[]>`
      select id from sineobex.stock_locations where team_id = ${s.teamId} and kind = 'team_stock'`;
    expect(r.body).toEqual({ balances: [{ locationId: stock!.id, itemId: soap, quantity: 12 }] });
    // Named by its ID now, team stock is the location counted.
    const again = await countOf(s.admin, s.teamId, {
      id: randomUUID(),
      locationId: stock!.id,
      kind: 'correction',
      reason: 'Demo: recounted the shelf',
      lines: [{ itemId: soap, counted: 11 }],
    });
    expect(again.status, JSON.stringify(again.body)).toBe(200);
    expect(again.body.balances).toEqual([{ locationId: stock!.id, itemId: soap, quantity: 11 }]);
  });

  it('corrects a count with its reason on each recount row, and logs each line’s before and after, never the reason (PL-31)', async () => {
    const bag = await newBag(h, t, 'Demo: corrected bag');
    await setUp(h, t, bag, water, 5);
    await setUp(h, t, bag, socks, 3);
    // The form opens on the page's balances; a restock lands before it is sent.
    const page = await send(h, t.admin, t.teamId, 'GET', `/v1/inventory/locations/${bag}/stock`);
    expect(page.body.items.map((i: { balance: number }) => i.balance)).toEqual([3, 5]);
    await move(h, t, { bagId: bag, itemId: water, quantity: 2, reason: 'restock_in' });
    const id = randomUUID();
    const mark = await auditMark(h);

    const r = await countOf(t.admin, t.teamId, {
      id,
      locationId: bag,
      kind: 'correction',
      reason: '  Demo: one was torn  ',
      lines: [
        { itemId: water, counted: 4 },
        { itemId: socks, counted: 3 },
      ],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    // Each row is what was counted less the balance when it was sent, not when the form opened.
    expect(byItem(await actRowsOf(t.teamId, id))).toEqual({
      [water]: ['recount', -3, 4, 'Demo: one was torn'],
      [socks]: ['recount', 0, 3, 'Demo: one was torn'],
    });
    expect(await balanceOf(t.teamId, bag, water)).toEqual({ quantity: 4, carried: true });
    const [event] = await expectAudit(h, 'inventory.recounted', { after: mark, teamId: t.teamId, count: 1 });
    expect(event).toMatchObject({ actorUserId: t.admin.userId, entity: 'stock_location', entityId: bag });
    expect(event!.details).toEqual({
      locationId: bag,
      lines: [
        { itemId: water, before: 7, after: 4 },
        { itemId: socks, before: 3, after: 3 },
      ],
    });
    await expectAuditClean(h, ['one was torn'], mark);
  });

  it('answers the same count sent again with its balances now and writes nothing more; another act under its ID is 409 id_taken', async () => {
    const bag = await newBag(h, t, 'Demo: twice-counted bag');
    const id = randomUUID();
    const body = { id, locationId: bag, kind: 'setup', lines: [{ itemId: water, counted: 6 }] };
    expect((await countOf(logistics, t.teamId, body)).status).toBe(200);
    await move(h, t, { bagId: bag, itemId: water, quantity: 1, reason: 'restock_in' });
    const before = await inventoryFootprint(h, t.teamId);

    const again = await countOf(logistics, t.teamId, {
      ...body,
      id: id.toUpperCase(),
      locationId: bag.toUpperCase(),
    });
    expect(again.status, JSON.stringify(again.body)).toBe(200);
    expect(again.body).toEqual({ balances: [{ locationId: bag, itemId: water, quantity: 7 }] });
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);

    for (const [who, other] of [
      [logistics, { ...body, lines: [{ itemId: water, counted: 5 }] }],
      [logistics, { ...body, lines: [{ itemId: socks, counted: 6 }] }],
      [t.admin, { ...body, kind: 'correction', reason: 'Demo: a reason' }],
      [t.admin, body],
    ] as const) {
      const r = await countOf(who, t.teamId, other);
      expect(r.status, JSON.stringify(other)).toBe(409);
      expect(r.body).toMatchObject({ error: { code: 'id_taken' } });
    }
    const asRemoval = await notCarriedOf(t.admin, t.teamId, bag, water, { id, reason: 'Demo: a reason' });
    expect(asRemoval.status).toBe(409);
    expect(asRemoval.body).toMatchObject({ error: { code: 'id_taken' } });
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('refuses a second set-up of one bag as already_set_up, for Logistics as for a Program Admin, logging no refusal', async () => {
    const bag = await newBag(h, t, 'Demo: twice set-up bag');
    const form = () => ({
      id: randomUUID(),
      locationId: bag,
      kind: 'setup',
      lines: [{ itemId: socks, counted: 2 }],
    });
    expect((await countOf(logistics, t.teamId, form())).status).toBe(200);
    const before = await inventoryFootprint(h, t.teamId);
    const mark = await auditMark(h);
    for (const who of [logistics, t.admin]) {
      const r = await countOf(who, t.teamId, form());
      expect(r.status).toBe(409);
      expect(r.body).toMatchObject({ error: { code: 'already_set_up' } });
    }
    await expectAudit(h, 'access.denied', { after: mark, teamId: t.teamId, count: 0 });
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('writes a row of 0 for each line that matches, so the count ends Recount due and absorbs a late dispense of its items', async () => {
    const r7 = await inventoryTeam(h, 'Recount Team (demo)', { recountDays: 7 });
    const soap = await newItem(h, r7, 'Demo: recounted soap');
    const bag = await newBag(h, r7, 'Demo: recounted bag');
    await setUp(h, r7, bag, soap, 4, { receivedAt: new Date(h.clock.now.getTime() - 10 * DAY) });
    const due = async () =>
      (await send(h, r7.admin, r7.teamId, 'GET', '/v1/inventory/locations')).body.locations.find(
        (l: { id: string }) => l.id === bag,
      ).recountDue;
    expect(await due()).toBe(true);
    const id = randomUUID();

    const form = {
      id,
      locationId: bag,
      kind: 'correction',
      reason: 'Demo: all as it was',
      lines: [{ itemId: soap, counted: 4 }],
    };
    const r = await countOf(r7.admin, r7.teamId, form);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(byItem(await actRowsOf(r7.teamId, id))).toEqual({
      [soap]: ['recount', 0, 4, 'Demo: all as it was'],
    });
    expect(await due()).toBe(false);
    // Its retry finds its rows of 0, and answers as the first did, writing nothing more.
    const written = await inventoryFootprint(h, r7.teamId);
    const again = await countOf(r7.admin, r7.teamId, form);
    expect(again.status, JSON.stringify(again.body)).toBe(200);
    expect(again.body).toEqual(r.body);
    expect(await inventoryFootprint(h, r7.teamId)).toBe(written);

    // Given before the count, synced after it: the count already held it.
    const late = await dispensed(h, r7, {
      itemId: soap,
      bagId: bag,
      quantity: 1,
      author: r7.admin.userId,
      at: new Date(h.clock.now.getTime() - DAY),
      receivedAt: new Date(),
    });
    expect(late.movement.absorbedBy).not.toBeNull();
    expect(await balanceOf(r7.teamId, bag, soap)).toEqual({ quantity: 4, carried: true });
  });

  it('refuses a correction of a location never set up, a reason where none goes or none where one must, an item or location it does not hold and a count beyond a movement, writing nothing', async () => {
    const other = await inventoryTeam(h, 'Other Count Team (demo)');
    const theirBag = await newBag(h, other, 'Demo: their counted bag');
    const theirItem = await newItem(h, other, 'Demo: their counted item');
    const fresh = await newBag(h, t, 'Demo: never set-up bag');
    const counted = await newBag(h, t, 'Demo: set-up refusing bag');
    await setUp(h, t, counted, water, 2);
    const before = await inventoryFootprint(h, t.teamId);
    const form = (over: Record<string, unknown>) => ({
      id: randomUUID(),
      locationId: counted,
      kind: 'correction',
      reason: 'Demo: a reason',
      lines: [{ itemId: water, counted: 1 }],
      ...over,
    });
    const expectRefused = async (body: unknown, status: number, code: string) => {
      const r = await countOf(t.admin, t.teamId, body);
      expect(r.status, JSON.stringify(body)).toBe(status);
      expect(r.body).toMatchObject({ error: { code } });
    };

    await expectRefused(form({ locationId: fresh }), 409, 'not_set_up');
    await expectRefused(form({ kind: 'setup', locationId: fresh }), 422, 'reason_invalid');
    for (const reason of [undefined, null, '', '  ab  ', 'x'.repeat(301)])
      await expectRefused(form({ reason }), 422, 'reason_invalid');
    for (const locationId of [randomUUID(), theirBag, water])
      await expectRefused(form({ locationId }), 404, 'not_found');
    for (const itemId of [randomUUID(), theirItem, counted])
      await expectRefused(form({ lines: [{ itemId, counted: 1 }] }), 422, 'item_unknown');
    await expectRefused(
      form({ kind: 'setup', reason: null, locationId: fresh, lines: [{ itemId: water, counted: 10000 }] }),
      422,
      'count_out_of_range',
    );
    await expectRefused(form({ lines: [] }), 422, 'validation_failed');
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('refuses a correction to anyone without team.manage_users, Logistics among them, logging it in its own transaction before reading anything', async () => {
    const bag = await newBag(h, t, 'Demo: guarded bag');
    const fresh = await newBag(h, t, 'Demo: guarded fresh bag');
    await setUp(h, t, bag, water, 2);
    const taken = randomUUID();
    expect(
      (
        await countOf(logistics, t.teamId, {
          id: taken,
          locationId: fresh,
          kind: 'setup',
          lines: [{ itemId: socks, counted: 1 }],
        })
      ).status,
    ).toBe(200);
    const correction = (over: Record<string, unknown>) => ({
      id: randomUUID(),
      locationId: bag,
      kind: 'correction',
      reason: 'Demo: a reason',
      lines: [{ itemId: water, counted: 1 }],
      ...over,
    });
    const before = await inventoryFootprint(h, t.teamId);
    const mark = await auditMark(h);
    // Refused before anything is read: a location it does not hold, one never set up, an ID another
    // act holds and an item it does not hold all answer as the key does.
    const tries = [
      correction({}),
      correction({ locationId: randomUUID() }),
      correction({ locationId: await newBag(h, t, 'Demo: guarded unset bag') }),
      correction({ id: taken }),
      correction({ lines: [{ itemId: randomUUID(), counted: 1 }] }),
    ];
    for (const body of tries) {
      const r = await countOf(logistics, t.teamId, body);
      expect(r.status, JSON.stringify(body)).toBe(403);
    }
    const refusals = await expectAudit(h, 'access.denied', {
      after: mark,
      teamId: t.teamId,
      count: tries.length,
    });
    for (const refusal of refusals)
      expect(refusal).toMatchObject({
        actorUserId: logistics.userId,
        details: { permission: 'team.manage_users', route: '/v1/inventory/counts' },
      });
    const last = refusals[refusals.length - 1]!.id;
    for (const [locationId, itemId] of [
      [bag, water],
      [randomUUID(), water],
    ]) {
      const removal = await notCarriedOf(logistics, t.teamId, locationId!, itemId!, {
        id: randomUUID(),
        reason: 'Demo: gone',
      });
      expect(removal.status).toBe(403);
    }
    const removals = await expectAudit(h, 'access.denied', { after: last, teamId: t.teamId, count: 2 });
    for (const refusal of removals)
      expect(refusal.details).toMatchObject({ permission: 'team.manage_users' });
    // Nothing but the refusals' own events was written.
    const after = JSON.parse(await inventoryFootprint(h, t.teamId));
    const was = JSON.parse(before);
    expect({ ...after, events: 0 }).toEqual({ ...was, events: 0 });
    expect(after.events - was.events).toBe(tries.length + 2);
  });

  it('takes the team lock first and reads each balance under it, so a dispense pushed while it waited is counted', async () => {
    const bag = await newBag(h, t, 'Demo: raced bag');
    await setUp(h, t, bag, water, 5);
    const encounterId = await createEncounter(h, t.teamId, t.admin.userId, null);
    const orderId = randomUUID();
    const id = randomUUID();
    const { waited, relations, answer } = await whileLocked(
      h,
      t.teamId,
      () =>
        countOf(t.admin, t.teamId, {
          id,
          locationId: bag,
          kind: 'correction',
          reason: 'Demo: counted again',
          lines: [{ itemId: water, counted: 1 }],
        }),
      // A sync change commits an order of 2 from the bag while the count waits for the lock.
      async (sql) => {
        const tx = sql as unknown as Tx;
        await tx`
          insert into sineobex.encounter_orders (id, team_id, encounter_id, item_id, item_version, quantity,
            location_id, source, ordered_at, author_user_id, received_at)
          values (${orderId}, ${t.teamId}, ${encounterId}, ${water}, 1, 2, ${bag}, 'manual', ${h.clock.now},
            ${t.admin.userId}, ${h.clock.now})`;
        await writeMovement(tx, auditOf(tx, t.teamId, t.admin.userId), {
          teamId: t.teamId,
          bagId: bag,
          itemId: water,
          quantity: -2,
          reason: 'dispense',
          orderId,
          at: null,
          receivedAt: null,
          recordedBy: t.admin.userId,
          clockVerified: true,
          deviceId: null,
          changeId: null,
          namedOuting: null,
        });
      },
    );
    expect(waited).toBe(true);
    expect(relations).toEqual([]);
    expect(answer.status, JSON.stringify(answer.body)).toBe(200);
    // 5 set up, 2 given while it waited: 1 counted is 2 taken away, and the line ends at the count.
    expect(byItem(await actRowsOf(t.teamId, id))).toEqual({
      [water]: ['recount', -2, 1, 'Demo: counted again'],
    });
    expect(await balanceOf(t.teamId, bag, water)).toEqual({ quantity: 1, carried: true });
  });

  it('writes nothing when its audit event cannot be written', async () => {
    const bag = await newBag(h, t, 'Demo: unlogged count bag');
    const before = await inventoryFootprint(h, t.teamId);
    const setup = await withAuditRefused(h, 'inventory.set_up', () =>
      countOf(t.admin, t.teamId, {
        id: randomUUID(),
        locationId: bag,
        kind: 'setup',
        lines: [{ itemId: water, counted: 1 }],
      }),
    );
    await expectUndone(h, t.teamId, before, setup);
    await setUp(h, t, bag, water, 1);
    const counted = await inventoryFootprint(h, t.teamId);
    const correction = await withAuditRefused(h, 'inventory.recounted', () =>
      countOf(t.admin, t.teamId, {
        id: randomUUID(),
        locationId: bag,
        kind: 'correction',
        reason: 'Demo: a reason',
        lines: [{ itemId: water, counted: 2 }],
      }),
    );
    await expectUndone(h, t.teamId, counted, correction);
  });
});

describe('POST /v1/inventory/locations/{id}/items/{itemId}/not-carried', () => {
  let t: InventoryTeam;
  let socks: string;

  beforeAll(async () => {
    t = await inventoryTeam(h, 'Not Carried Team (demo)');
    socks = await newItem(h, t, 'Demo: worn socks');
  });

  it('takes an item off a location with what is left of it, the reason its note, and logs the item and its balance before', async () => {
    const bag = await newBag(h, t, 'Demo: emptied bag');
    const kept = await newItem(h, t, 'Demo: kept gauze');
    await setUp(h, t, bag, socks, 3);
    await setUp(h, t, bag, kept, 1);
    const id = randomUUID();
    const mark = await auditMark(h);

    const r = await notCarriedOf(t.admin, t.teamId, bag, socks, { id, reason: ' Demo: worn out ' });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.location).toMatchObject({ id: bag, kind: 'bag' });
    expect(r.body.items.map((i: { itemId: string }) => i.itemId)).toEqual([kept]);
    expect(byItem(await actRowsOf(t.teamId, id))).toEqual({
      [socks]: ['not_carried', -3, 0, 'Demo: worn out'],
    });
    expect(await balanceOf(t.teamId, bag, socks)).toEqual({ quantity: 0, carried: false });
    const [event] = await expectAudit(h, 'inventory.not_carried', {
      after: mark,
      teamId: t.teamId,
      count: 1,
    });
    expect(event).toMatchObject({ actorUserId: t.admin.userId, entity: 'stock_location', entityId: bag });
    expect(event!.details).toEqual({ locationId: bag, itemId: socks, before: 3 });
    await expectAuditClean(h, ['worn out'], mark);

    // Sent again: the stock, and nothing more; the same ID with another reason is another act.
    const before = await inventoryFootprint(h, t.teamId);
    const again = await notCarriedOf(t.admin, t.teamId, bag, socks, { id, reason: 'Demo: worn out' });
    expect(again.status).toBe(200);
    expect(again.body).toEqual(r.body);
    const other = await notCarriedOf(t.admin, t.teamId, bag, socks, { id, reason: 'Demo: lost' });
    expect(other.status).toBe(409);
    expect(other.body).toMatchObject({ error: { code: 'id_taken' } });
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('refuses an item the location never held, a location the team does not hold and a reason out of range, writing nothing', async () => {
    const bag = await newBag(h, t, 'Demo: refusing removal bag');
    const unmoved = await newBag(h, t, 'Demo: unmoved removal bag');
    const never = await newItem(h, t, 'Demo: never held');
    await setUp(h, t, bag, socks, 2);
    const before = await inventoryFootprint(h, t.teamId);
    for (const [locationId, itemId] of [
      [bag, never],
      [unmoved, socks],
      [randomUUID(), socks],
      [socks, socks],
    ]) {
      const r = await notCarriedOf(t.admin, t.teamId, locationId!, itemId!, {
        id: randomUUID(),
        reason: 'Demo: gone',
      });
      expect(r.status, `${locationId} ${itemId}`).toBe(404);
    }
    for (const reason of ['ab', '   ', 'x'.repeat(301)]) {
      const r = await notCarriedOf(t.admin, t.teamId, bag, socks, { id: randomUUID(), reason });
      expect(r.status).toBe(422);
      expect(r.body).toMatchObject({ error: { code: 'reason_invalid' } });
    }
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('takes the team lock before it reads anything, and writes nothing when its audit event cannot be written', async () => {
    const bag = await newBag(h, t, 'Demo: locked removal bag');
    await setUp(h, t, bag, socks, 2);
    const before = await inventoryFootprint(h, t.teamId);
    const refused = await withAuditRefused(h, 'inventory.not_carried', () =>
      notCarriedOf(t.admin, t.teamId, bag, socks, { id: randomUUID(), reason: 'Demo: gone' }),
    );
    await expectUndone(h, t.teamId, before, refused);
    const { waited, relations, answer } = await whileLocked(h, t.teamId, () =>
      notCarriedOf(t.admin, t.teamId, bag, socks, { id: randomUUID(), reason: 'Demo: gone' }),
    );
    expect(waited).toBe(true);
    expect(relations).toEqual([]);
    expect(answer.status).toBe(200);
  });
});

describe('counts across teams', () => {
  it('find no other team’s location or item, with row-level security out of the way (D146)', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const own = await inventoryTeam(h, 'Own Count Team (demo)');
      const other = await inventoryTeam(h, 'Other Count Bypass Team (demo)');
      const email = `count-${randomUUID().slice(0, 8)}@example.com`;
      await memberWith(h, own.teamId, ['inventory.manage', 'team.manage_users'], { email });
      const scope = await bypass.scope(own.teamId, email);
      const mine = await newItem(h, own, 'Demo: own counted item');
      const myBag = await newBag(h, own, 'Demo: own counted bag');
      const theirs = await newItem(h, other, 'Demo: their bypass item');
      const theirBag = await newBag(h, other, 'Demo: their bypass bag');
      await setUp(h, other, theirBag, theirs, 3);
      // Their team stock, counted, is not this team's.
      await setUp(h, other, null, theirs, 9);
      const outcome = (p: Promise<unknown>) =>
        p.then(
          () => 'written',
          (e: { status?: number; code?: string }) => `${e.status} ${e.code}`,
        );

      expect(
        await outcome(
          recordCount(scope, {
            id: randomUUID(),
            locationId: theirBag,
            kind: 'setup',
            lines: [{ itemId: mine, counted: 1 }],
          }),
        ),
      ).toBe('404 not_found');
      expect(
        await outcome(
          recordCount(scope, {
            id: randomUUID(),
            locationId: myBag,
            kind: 'setup',
            lines: [{ itemId: theirs, counted: 1 }],
          }),
        ),
      ).toBe('422 item_unknown');
      expect(
        await outcome(markNotCarried(scope, theirBag, theirs, { id: randomUUID(), reason: 'Demo: gone' })),
      ).toBe('404 not_found');
      // Team stock by no ID is this team's: not set up, though theirs is.
      expect(
        await outcome(
          recordCount(scope, {
            id: randomUUID(),
            locationId: null,
            kind: 'correction',
            reason: 'Demo: a reason',
            lines: [{ itemId: mine, counted: 1 }],
          }),
        ),
      ).toBe('409 not_set_up');
      // Set up, its own team stock is the one corrected, whichever team's row is read first.
      await setUp(h, own, null, mine, 2);
      expect(
        await outcome(
          recordCount(scope, {
            id: randomUUID(),
            locationId: null,
            kind: 'correction',
            reason: 'Demo: a reason',
            lines: [{ itemId: mine, counted: 1 }],
          }),
        ),
      ).toBe('written');
      const [stock] = await h.scratch.owner<{ id: string }[]>`
        select id from sineobex.stock_locations where team_id = ${own.teamId} and kind = 'team_stock'`;
      expect(await balanceOf(own.teamId, stock!.id, mine)).toEqual({ quantity: 1, carried: true });
    } finally {
      await bypass.end();
    }
  });
});

import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { receive, restock } from '../src/inventory/restock.ts';
import { bypassRowSecurity } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import {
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
import { auditMark, expectAudit, memberWith, type Member } from './patient-fixtures.ts';
import { archiveDirect, whileLocked } from './presets-fixtures.ts';

/**
 * Restocks and receipts (phase 6 design 4.2, 5.2, 7; I2-restock): a bag restocked from team stock,
 * each line two rows of one pair, or from outside, a restock_in alone (TM-38); supplies received
 * into team stock; each an act whose ID its rows hold (D115), under the team lock first, audited in
 * its transaction. Every team, person, item and bag is made up.
 */

let h: Harness;

beforeAll(async () => {
  h = await createHarness();
});

afterAll(async () => {
  await h?.close();
});

const restockOf = (m: Member, teamId: string, body: unknown) =>
  send(h, m, teamId, 'POST', '/v1/inventory/restocks', body);
const receiptOf = (m: Member, teamId: string, body: unknown) =>
  send(h, m, teamId, 'POST', '/v1/inventory/receipts', body);

interface Row {
  locationId: string;
  itemId: string;
  quantity: number;
  reason: string;
  pairId: string | null;
  actId: string | null;
  recordedBy: string;
  counted: number | null;
  note: string | null;
}

const actRowsOf = (teamId: string, actId: string) =>
  h.scratch.owner<Row[]>`
    select location_id as "locationId", item_id as "itemId", quantity, reason, pair_id as "pairId",
           act_id as "actId", recorded_by as "recordedBy", counted, note
    from sineobex.stock_movements where team_id = ${teamId} and act_id = ${actId}
    order by reason collate "C", item_id`;

const stockLocation = async (teamId: string) => {
  const [row] = await h.scratch.owner<{ id: string }[]>`
    select id from sineobex.stock_locations where team_id = ${teamId} and kind = 'team_stock'`;
  return row?.id ?? null;
};

describe('POST /v1/inventory/restocks', () => {
  let t: InventoryTeam;
  let stocker: Member;
  let water: string;
  let socks: string;

  beforeAll(async () => {
    t = await inventoryTeam(h, 'Restock Team (demo)');
    stocker = await memberWith(h, t.teamId, ['inventory.view', 'inventory.manage'], {
      displayName: 'Demo Stocker',
    });
    water = await newItem(h, t, 'Demo: water');
    socks = await newItem(h, t, 'Demo: socks');
    await move(h, t, { bagId: null, itemId: water, quantity: 10, reason: 'received' });
  });

  it('restocks a bag from team stock, each line two rows of one pair, and logs the bag, source, lines and total', async () => {
    const bag = await newBag(h, t, 'Demo: restocked bag', [{ itemId: water, min: 4 }]);
    const opened = await setUp(h, t, bag, water, 1);
    expect(opened.opened).toEqual(['below_minimum']);
    const stock = (await stockLocation(t.teamId))!;
    const id = randomUUID();
    const mark = await auditMark(h);

    const r = await restockOf(stocker, t.teamId, {
      id,
      bagId: bag,
      source: 'team_stock',
      lines: [
        { itemId: water, quantity: 3 },
        { itemId: socks, quantity: 2 },
      ],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toEqual({
      balances: [
        { locationId: bag, itemId: water, quantity: 4 },
        { locationId: stock, itemId: water, quantity: 7 },
        { locationId: bag, itemId: socks, quantity: 2 },
        { locationId: stock, itemId: socks, quantity: -2 },
      ],
    });
    const rows = await actRowsOf(t.teamId, id);
    expect(rows.map((m) => [m.reason, m.locationId, m.itemId, m.quantity]).sort()).toEqual(
      [
        ['restock_in', bag, water, 3],
        ['restock_in', bag, socks, 2],
        ['restock_out', stock, water, -3],
        ['restock_out', stock, socks, -2],
      ].sort(),
    );
    for (const m of rows)
      expect(m).toMatchObject({ actId: id, recordedBy: stocker.userId, counted: null, note: null });
    // Each line's two rows share a pair of their own.
    const pairOf = (itemId: string) => new Set(rows.filter((m) => m.itemId === itemId).map((m) => m.pairId));
    expect(pairOf(water).size).toBe(1);
    expect(pairOf(socks).size).toBe(1);
    expect([...pairOf(water)][0]).not.toBeNull();
    expect([...pairOf(water)][0]).not.toBe([...pairOf(socks)][0]);

    const [event] = await expectAudit(h, 'inventory.restocked', { after: mark, teamId: t.teamId, count: 1 });
    expect(event).toMatchObject({
      actorUserId: stocker.userId,
      entity: 'stock_location',
      entityId: bag,
      patientId: null,
      details: { locationId: bag, source: 'team_stock', lineCount: 2, total: 5 },
    });
    // The bag reached its minimum, so its reminder closed in the restock's transaction.
    await expectAudit(h, 'inventory.alert_closed', { after: mark, teamId: t.teamId, count: 1 });
    // The bag now carries what it gained.
    const [carried] = await h.scratch.owner<{ carried: boolean }[]>`
      select carried from sineobex.stock_balances
      where team_id = ${t.teamId} and location_id = ${bag} and item_id = ${socks}`;
    expect(carried!.carried).toBe(true);
  });

  it('restocks from outside with a restock_in alone, of no pair, and team stock gives nothing (TM-38)', async () => {
    const bag = await newBag(h, t, 'Demo: donated-to bag');
    const stock = (await stockLocation(t.teamId))!;
    const [before] = await h.scratch.owner<{ quantity: number }[]>`
      select quantity from sineobex.stock_balances
      where team_id = ${t.teamId} and location_id = ${stock} and item_id = ${water}`;
    const id = randomUUID();
    const mark = await auditMark(h);

    const r = await restockOf(stocker, t.teamId, {
      id,
      bagId: bag,
      source: 'outside',
      lines: [{ itemId: water, quantity: 6 }],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toEqual({ balances: [{ locationId: bag, itemId: water, quantity: 6 }] });
    expect(await actRowsOf(t.teamId, id)).toEqual([
      {
        locationId: bag,
        itemId: water,
        quantity: 6,
        reason: 'restock_in',
        pairId: null,
        actId: id,
        recordedBy: stocker.userId,
        counted: null,
        note: null,
      },
    ]);
    const [after] = await h.scratch.owner<{ quantity: number }[]>`
      select quantity from sineobex.stock_balances
      where team_id = ${t.teamId} and location_id = ${stock} and item_id = ${water}`;
    expect(after!.quantity).toBe(before!.quantity);
    const [event] = await expectAudit(h, 'inventory.restocked', { after: mark, teamId: t.teamId, count: 1 });
    expect(event!.details).toEqual({ locationId: bag, source: 'outside', lineCount: 1, total: 6 });
  });

  it('answers the same restock sent again with its balances now and writes nothing more; another act under its ID is 409 id_taken', async () => {
    const bag = await newBag(h, t, 'Demo: twice-sent bag');
    const stock = (await stockLocation(t.teamId))!;
    const id = randomUUID();
    const body = { id, bagId: bag, source: 'team_stock', lines: [{ itemId: water, quantity: 2 }] };
    const first = await restockOf(stocker, t.teamId, body);
    expect(first.status).toBe(200);
    // Something moved since: the answer is the balance now.
    await move(h, t, { bagId: bag, itemId: water, quantity: 1, reason: 'restock_in' });
    const before = await inventoryFootprint(h, t.teamId);

    const again = await restockOf(stocker, t.teamId, {
      ...body,
      id: id.toUpperCase(),
      bagId: bag.toUpperCase(),
    });
    expect(again.status, JSON.stringify(again.body)).toBe(200);
    expect(again.body.balances).toEqual([
      { locationId: bag, itemId: water, quantity: 3 },
      { locationId: stock, itemId: water, quantity: first.body.balances[1].quantity },
    ]);
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);

    // The same ID with anything else, or from anyone else, is another act.
    for (const [who, other] of [
      [stocker, { ...body, lines: [{ itemId: water, quantity: 3 }] }],
      [stocker, { ...body, source: 'outside' }],
      [stocker, { ...body, lines: [{ itemId: socks, quantity: 2 }] }],
      [t.admin, body],
    ] as const) {
      const r = await restockOf(who, t.teamId, other);
      expect(r.status, JSON.stringify(other)).toBe(409);
      expect(r.body).toMatchObject({ error: { code: 'id_taken' } });
    }
    const asReceipt = await receiptOf(stocker, t.teamId, { id, lines: body.lines });
    expect(asReceipt.status).toBe(409);
    expect(asReceipt.body).toMatchObject({ error: { code: 'id_taken' } });
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('refuses a bag it does not hold or archived and an item it does not offer, at the desk, writing nothing', async () => {
    const other = await inventoryTeam(h, 'Other Restock Team (demo)');
    const theirBag = await newBag(h, other, 'Demo: their bag');
    const theirItem = await newItem(h, other, 'Demo: their soap');
    const bag = await newBag(h, t, 'Demo: refusing bag');
    const shelved = await newBag(h, t, 'Demo: shelved bag');
    await archiveDirect(h, t.teamId, shelved, t.admin.userId);
    const retired = await newItem(h, t, 'Demo: retired item');
    await archiveDirect(h, t.teamId, retired, t.admin.userId);
    const before = await inventoryFootprint(h, t.teamId);
    const body = (over: Record<string, unknown>) => ({
      id: randomUUID(),
      bagId: bag,
      source: 'team_stock',
      lines: [{ itemId: water, quantity: 1 }],
      ...over,
    });

    for (const bagId of [randomUUID(), theirBag, water]) {
      const r = await restockOf(stocker, t.teamId, body({ bagId }));
      expect(r.status, bagId).toBe(404);
    }
    const archived = await restockOf(stocker, t.teamId, body({ bagId: shelved }));
    expect(archived.status).toBe(409);
    expect(archived.body).toMatchObject({ error: { code: 'bag_archived' } });
    for (const itemId of [randomUUID(), theirItem, retired, bag]) {
      const r = await restockOf(
        stocker,
        t.teamId,
        body({
          lines: [
            { itemId: water, quantity: 1 },
            { itemId, quantity: 1 },
          ],
        }),
      );
      expect(r.status, itemId).toBe(422);
      expect(r.body).toMatchObject({ error: { code: 'item_unknown' } });
    }
    // A form the page never sends: no line, an item twice, nothing to move, more than a movement holds.
    for (const lines of [
      [],
      [
        { itemId: water, quantity: 1 },
        { itemId: water.toUpperCase(), quantity: 1 },
      ],
      [{ itemId: water, quantity: 0 }],
      [{ itemId: water, quantity: 10000 }],
    ]) {
      const r = await restockOf(stocker, t.teamId, body({ lines }));
      expect(r.status, JSON.stringify(lines)).toBe(422);
      expect(r.body).toMatchObject({ error: { code: 'validation_failed' } });
    }
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('takes the team lock before it reads anything', async () => {
    const bag = await newBag(h, t, 'Demo: locked bag');
    const { waited, relations, answer } = await whileLocked(h, t.teamId, () =>
      restockOf(stocker, t.teamId, {
        id: randomUUID(),
        bagId: bag,
        source: 'outside',
        lines: [{ itemId: socks, quantity: 1 }],
      }),
    );
    expect(waited).toBe(true);
    expect(relations).toEqual([]);
    expect(answer.status).toBe(200);
  });

  it('writes nothing when its audit event cannot be written', async () => {
    const bag = await newBag(h, t, 'Demo: unlogged bag');
    const before = await inventoryFootprint(h, t.teamId);
    const answer = await withAuditRefused(h, 'inventory.restocked', () =>
      restockOf(stocker, t.teamId, {
        id: randomUUID(),
        bagId: bag,
        source: 'team_stock',
        lines: [{ itemId: water, quantity: 1 }],
      }),
    );
    await expectUndone(h, t.teamId, before, answer);
  });
});

describe('POST /v1/inventory/receipts', () => {
  it('receives into team stock, a received row a line, making team stock at its first movement', async () => {
    const t = await inventoryTeam(h, 'Receipt Team (demo)');
    const clerk = await memberWith(h, t.teamId, ['inventory.manage']);
    const [gauze, masks] = [await newItem(h, t, 'Demo: gauze'), await newItem(h, t, 'Demo: masks')];
    expect(await stockLocation(t.teamId)).toBeNull();
    const id = randomUUID();
    const mark = await auditMark(h);

    const r = await receiptOf(clerk, t.teamId, {
      id,
      lines: [
        { itemId: masks, quantity: 20 },
        { itemId: gauze, quantity: 5 },
      ],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const stock = await stockLocation(t.teamId);
    expect(stock).not.toBeNull();
    expect(r.body).toEqual({
      balances: [
        { locationId: stock, itemId: masks, quantity: 20 },
        { locationId: stock, itemId: gauze, quantity: 5 },
      ],
    });
    const rows = await actRowsOf(t.teamId, id);
    expect(rows.map((m) => [m.reason, m.locationId, m.quantity, m.pairId, m.recordedBy]).sort()).toEqual(
      [
        ['received', stock, 20, null, clerk.userId],
        ['received', stock, 5, null, clerk.userId],
      ].sort(),
    );
    const [event] = await expectAudit(h, 'inventory.received', { after: mark, teamId: t.teamId, count: 1 });
    expect(event).toMatchObject({
      actorUserId: clerk.userId,
      entity: 'stock_location',
      entityId: stock,
      details: { locationId: stock, lineCount: 2, total: 25 },
    });

    // Sent again: its balances, and nothing more.
    const before = await inventoryFootprint(h, t.teamId);
    const again = await receiptOf(clerk, t.teamId, {
      id,
      lines: [
        { itemId: masks, quantity: 20 },
        { itemId: gauze, quantity: 5 },
      ],
    });
    expect(again.status).toBe(200);
    expect(again.body).toEqual(r.body);
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
    const changed = await receiptOf(clerk, t.teamId, { id, lines: [{ itemId: masks, quantity: 20 }] });
    expect(changed.status).toBe(409);
    expect(changed.body).toMatchObject({ error: { code: 'id_taken' } });
    const unknown = await receiptOf(clerk, t.teamId, {
      id: randomUUID(),
      lines: [{ itemId: randomUUID(), quantity: 1 }],
    });
    expect(unknown.status).toBe(422);
    expect(unknown.body).toMatchObject({ error: { code: 'item_unknown' } });
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('takes the team lock before it reads anything, and writes nothing when its audit event cannot be written', async () => {
    const t = await inventoryTeam(h, 'Locked Receipt Team (demo)');
    const item = await newItem(h, t, 'Demo: locked soap');
    const { waited, relations, answer } = await whileLocked(h, t.teamId, () =>
      receiptOf(t.admin, t.teamId, { id: randomUUID(), lines: [{ itemId: item, quantity: 1 }] }),
    );
    expect(waited).toBe(true);
    expect(relations).toEqual([]);
    expect(answer.status).toBe(200);

    const before = await inventoryFootprint(h, t.teamId);
    const refused = await withAuditRefused(h, 'inventory.received', () =>
      receiptOf(t.admin, t.teamId, { id: randomUUID(), lines: [{ itemId: item, quantity: 1 }] }),
    );
    await expectUndone(h, t.teamId, before, refused);
  });
});

describe('restocks and receipts across teams', () => {
  it('find no other team’s bag, item or act, with row-level security out of the way (D146)', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const own = await inventoryTeam(h, 'Own Restock Team (demo)');
      const other = await inventoryTeam(h, 'Other Restock Bypass Team (demo)');
      const email = `restock-${randomUUID().slice(0, 8)}@example.com`;
      await memberWith(h, own.teamId, ['inventory.manage'], { email });
      const scope = await bypass.scope(own.teamId, email);
      const mine = await newItem(h, own, 'Demo: own restock item');
      const myBag = await newBag(h, own, 'Demo: own restock bag');
      const theirs = await newItem(h, other, 'Demo: their restock item');
      const theirBag = await newBag(h, other, 'Demo: their restock bag');
      const outcome = (p: Promise<unknown>) =>
        p.then(
          () => 'written',
          (e: { status?: number; code?: string }) => `${e.status} ${e.code}`,
        );

      expect(
        await outcome(
          restock(scope, {
            id: randomUUID(),
            bagId: theirBag,
            source: 'outside',
            lines: [{ itemId: mine, quantity: 1 }],
          }),
        ),
      ).toBe('404 not_found');
      expect(
        await outcome(
          restock(scope, {
            id: randomUUID(),
            bagId: myBag,
            source: 'outside',
            lines: [{ itemId: theirs, quantity: 1 }],
          }),
        ),
      ).toBe('422 item_unknown');
      expect(
        await outcome(receive(scope, { id: randomUUID(), lines: [{ itemId: theirs, quantity: 1 }] })),
      ).toBe('422 item_unknown');
      // Their act's ID is theirs alone: the same ID is a new act here.
      const shared = randomUUID();
      const theirAct = await receiptOf(other.admin, other.teamId, {
        id: shared,
        lines: [{ itemId: theirs, quantity: 4 }],
      });
      expect(theirAct.status).toBe(200);
      expect(await outcome(receive(scope, { id: shared, lines: [{ itemId: mine, quantity: 2 }] }))).toBe(
        'written',
      );
      expect((await actRowsOf(own.teamId, shared)).map((m) => [m.itemId, m.quantity])).toEqual([[mine, 2]]);
      expect((await actRowsOf(other.teamId, shared)).map((m) => [m.itemId, m.quantity])).toEqual([
        [theirs, 4],
      ]);
    } finally {
      await bypass.end();
    }
  });
});

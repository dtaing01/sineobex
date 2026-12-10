import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuditFn } from '../src/auth/context.ts';
import type { Tx } from '../src/db/database.ts';
import { writeMovement, type MovementInput, type MovementWritten } from '../src/inventory/movements.ts';
import { bypassRowSecurity } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import { createTeam, memberWith, type Member } from './patient-fixtures.ts';
import { editDirect, insertPreset, whileLocked } from './presets-fixtures.ts';
import { createEncounter } from './sync-fixtures.ts';

/**
 * The one writer of stock movements (phase 6 design 4.2, 5.2; I1-movements): the location made on a
 * bag's first movement, the movement on the outing the server finds, a late dispense or void
 * followed by the count that already held it, and the line's alerts opened and closed where its
 * balance stands, each with an event that names its kind and nothing of its line. Every time a case
 * reads is built from the harness clock: a receipt is passed as a held change's would be. Every team,
 * person, item and bag is made up.
 */

const HOUR = 3_600_000;

let h: Harness;
let teamId: string;
let staff: Member;
let lead: Member;
let elsewhere: Member;
let categoryId: string;
let settingsId: string;

/** Hours from the harness's start (2026-10-20 15:00 UTC). */
const at = (hours: number) => new Date(h.clock.now.getTime() + hours * HOUR);
/** The harness's UTC date, plus `days`. */
const dayOf = (days: number) => new Date(h.clock.now.getTime() + days * 24 * HOUR).toISOString().slice(0, 10);

/** An audit function as a request's, appending to the team's chain as `userId`. */
const auditOf =
  (tx: Tx, team: string, userId: string): AuditFn =>
  async (e) => {
    await tx`
      select sineobex.append_audit(${team}, ${userId}, null, null, ${e.action}, ${e.entity ?? null},
        ${e.entityId ?? null}, ${e.patientId ?? null}, null, null, null, null, null,
        ${tx.json((e.details ?? {}) as never)})`;
  };

type Move = Partial<MovementInput> & Pick<MovementInput, 'itemId' | 'quantity' | 'reason'>;

/** A movement written as the API writes one, as the app role, in the team's transaction. */
function move(m: Move, team = teamId): Promise<MovementWritten> {
  const input: MovementInput = {
    teamId: team,
    bagId: null,
    at: null,
    receivedAt: at(0),
    recordedBy: staff.userId,
    clockVerified: true,
    deviceId: null,
    changeId: null,
    namedOuting: null,
    ...m,
  };
  return h.db.tx({ teamId: team, userId: input.recordedBy }, (tx) =>
    writeMovement(tx, auditOf(tx, team, input.recordedBy), input),
  );
}

const count = (bagId: string | null, itemId: string, counted: number, current: number, receivedAt: Date) =>
  move({ bagId, itemId, quantity: counted - current, reason: 'setup_count', counted, receivedAt });

async function newItem(name: string): Promise<string> {
  const { id } = await insertPreset(
    h,
    teamId,
    'item',
    { name, categoryId, unit: 'each', medical: false, captureLot: false, result: null },
    lead.userId,
  );
  return id;
}

async function newBag(name: string, minimums: { itemId: string; min: number }[]): Promise<string> {
  return (await insertPreset(h, teamId, 'bag', { name, minimums }, lead.userId)).id;
}

const setMinimums = (bagId: string, name: string, minimums: { itemId: string; min: number }[]) =>
  editDirect(h, teamId, bagId, { name, minimums }, lead.userId);

const settingsBody = (bagMinimumsOn: boolean) => ({
  name: 'Team settings',
  bagMinimumsOn,
  newBagMinimums: [],
  problemCheckDays: 90,
});
const setMinimumsOn = (on: boolean) => editDirect(h, teamId, settingsId, settingsBody(on), lead.userId);

/** An order written as its row is stored, so a dispense or a void has one to name. */
async function orderOf(o: {
  itemId: string;
  bagId: string | null;
  quantity: number;
  orderedAt: Date;
  receivedAt: Date;
  author?: string;
}): Promise<string> {
  const author = o.author ?? staff.userId;
  const encounterId = await createEncounter(h, teamId, author, null);
  const id = randomUUID();
  await h.scratch.owner`
    insert into sineobex.encounter_orders (id, team_id, encounter_id, item_id, item_version, quantity,
      location_id, source, ordered_at, author_user_id, received_at)
    values (${id}, ${teamId}, ${encounterId}, ${o.itemId}, 1, ${o.quantity}, ${o.bagId}, 'manual',
      ${o.orderedAt}, ${author}, ${o.receivedAt})`;
  return id;
}

/** An order voided as the sync write voids one: why, who and when, and its bookkeeping. */
async function voidOrder(orderId: string, by: string, when: Date) {
  await h.scratch.owner`
    update sineobex.encounter_orders
    set void_reason = 'Demo: wrong bag', voided_by = ${by}, voided_at = ${when}, version = version + 1,
        field_versions = field_versions || '{"voided": 1}'::jsonb,
        field_meta = field_meta || jsonb_build_object('voided',
          jsonb_build_object('by', ${by}::text, 'at', ${when.toISOString()}::text, 'changeId', null))
    where team_id = ${teamId} and id = ${orderId}`;
}

async function balanceOf(locationId: string, itemId: string, team = teamId) {
  const [b] = await h.scratch.owner<{ quantity: number; carried: boolean }[]>`
    select quantity, carried from sineobex.stock_balances
    where team_id = ${team} and location_id = ${locationId} and item_id = ${itemId}`;
  return b ?? null;
}

interface AlertRow {
  id: string;
  kind: string;
  closed: boolean;
  outingId: string | null;
  openedBy: string;
  closedBy: string | null;
}

async function alertsOf(locationId: string, itemId: string): Promise<AlertRow[]> {
  return h.scratch.owner<AlertRow[]>`
    select id, kind, closed_at is not null as closed, outing_id as "outingId",
           opened_by_movement_id as "openedBy", closed_by_movement_id as "closedBy"
    from sineobex.stock_alerts
    where team_id = ${teamId} and location_id = ${locationId} and item_id = ${itemId}
    order by created_at, id`;
}

const openKinds = async (locationId: string, itemId: string) =>
  (await alertsOf(locationId, itemId)).filter((a) => !a.closed).map((a) => a.kind);

async function newOuting(
  serviceDate: string,
  leadId: string,
  members: string[],
  bags: string[],
): Promise<string> {
  const id = randomUUID();
  const sql = h.scratch.owner;
  await sql`
    insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id)
    values (${id}, ${teamId}, ${serviceDate}, ${leadId})`;
  for (const userId of members)
    await sql`insert into sineobex.bag_outing_members (team_id, outing_id, user_id) values (${teamId}, ${id}, ${userId})`;
  for (const [position, bagId] of bags.entries())
    await sql`
      insert into sineobex.bag_outing_bags (team_id, outing_id, location_id, service_date, position)
      values (${teamId}, ${id}, ${bagId}, ${serviceDate}, ${position})`;
  return id;
}

beforeAll(async () => {
  h = await createHarness();
  teamId = await createTeam(h, 'Movements Team (demo)');
  staff = await memberWith(h, teamId, ['encounters.chart', 'patients.view'], { displayName: 'Robin (demo)' });
  lead = await memberWith(h, teamId, ['team.manage_presets', 'inventory.manage', 'inventory.view'], {
    displayName: 'Quinn (demo)',
  });
  elsewhere = await memberWith(h, teamId, ['encounters.chart', 'patients.view'], {
    displayName: 'Ari (demo)',
  });
  categoryId = (
    await insertPreset(
      h,
      teamId,
      'order_category',
      { name: 'Demo: wound care', behaviour: 'supply', sort: 0 },
      lead.userId,
    )
  ).id;
  settingsId = (await insertPreset(h, teamId, 'settings', settingsBody(true), lead.userId)).id;
});

afterAll(async () => {
  await h?.close();
});

describe('a movement and its location', () => {
  it('makes a bag’s location on its first movement, and the team’s stock’s once', async () => {
    const item = await newItem('Demo: gauze pads');
    const bag = await newBag('Demo: north bag', []);
    const first = await count(bag, item, 5, 0, at(0));
    expect(first.locationId).toBe(bag);
    const again = await move({
      bagId: bag,
      itemId: item,
      quantity: 2,
      reason: 'restock_in',
      receivedAt: at(1),
    });
    expect(again.locationId).toBe(bag);
    const stock = await move({
      bagId: null,
      itemId: item,
      quantity: 10,
      reason: 'received',
      receivedAt: at(1),
    });
    const stockAgain = await move({
      bagId: null,
      itemId: item,
      quantity: 1,
      reason: 'received',
      receivedAt: at(2),
    });
    expect(stockAgain.locationId).toBe(stock.locationId);
    const rows = await h.scratch.owner<{ kind: string; bagId: string | null }[]>`
      select kind, bag_id as "bagId" from sineobex.stock_locations where team_id = ${teamId} order by kind`;
    expect(rows.filter((r) => r.kind === 'team_stock')).toHaveLength(1);
    expect(rows.filter((r) => r.bagId === bag)).toHaveLength(1);
    expect(await balanceOf(bag, item)).toEqual({ quantity: 7, carried: true });
    expect(await balanceOf(stock.locationId, item)).toEqual({ quantity: 11, carried: true });
  });

  it('takes the team lock before it reads or writes anything', async () => {
    const item = await newItem('Demo: tape');
    const { waited, relations, answer } = await whileLocked(h, teamId, () =>
      move({ bagId: null, itemId: item, quantity: 3, reason: 'received', receivedAt: at(0) }),
    );
    expect(waited).toBe(true);
    expect(relations).toEqual([]);
    expect(answer.effectiveAt).toEqual(at(0));
  });

  it('dates a movement by its own time, never after its receipt, and one with none by the receipt', async () => {
    const item = await newItem('Demo: saline');
    const bag = await newBag('Demo: dating bag', []);
    await count(bag, item, 9, 0, at(0));
    const early = await orderOf({
      itemId: item,
      bagId: bag,
      quantity: 1,
      orderedAt: at(1),
      receivedAt: at(2),
    });
    expect(
      (
        await move({
          bagId: bag,
          itemId: item,
          quantity: -1,
          reason: 'dispense',
          orderId: early,
          at: at(1),
          receivedAt: at(2),
        })
      ).effectiveAt,
    ).toEqual(at(1));
    const ahead = await orderOf({
      itemId: item,
      bagId: bag,
      quantity: 1,
      orderedAt: at(3),
      receivedAt: at(3),
    });
    // A phone whose clock runs ahead never dates a movement after its receipt.
    expect(
      (
        await move({
          bagId: bag,
          itemId: item,
          quantity: -1,
          reason: 'dispense',
          orderId: ahead,
          at: at(9),
          receivedAt: at(3),
        })
      ).effectiveAt,
    ).toEqual(at(3));
  });
});

describe('the line’s alerts follow its balance', () => {
  it('reads an item the bag never held as not carried, and opens only its negative alert', async () => {
    const item = await newItem('Demo: blister kit');
    // The bag's minimums name the item, but it was never restocked or counted into the bag: given
    // from it, it is an item that isn't recorded in the bag (PRD main 126), and no minimum counts.
    const bag = await newBag('Demo: unlisted bag', [{ itemId: item, min: 4 }]);
    const order = await orderOf({
      itemId: item,
      bagId: bag,
      quantity: 2,
      orderedAt: at(1),
      receivedAt: at(1),
    });
    const written = await move({
      bagId: bag,
      itemId: item,
      quantity: -2,
      reason: 'dispense',
      orderId: order,
      at: at(1),
      receivedAt: at(1),
    });
    expect(await balanceOf(bag, item)).toEqual({ quantity: -2, carried: false });
    expect(written.opened).toEqual(['negative']);
    expect(await openKinds(bag, item)).toEqual(['negative']);
  });

  it('opens the restock reminder only while the team’s minimums are on, and closes it when they go off', async () => {
    const item = await newItem('Demo: socks');
    const bag = await newBag('Demo: socks bag', [{ itemId: item, min: 3 }]);
    await count(bag, item, 5, 0, at(0));
    const first = await orderOf({
      itemId: item,
      bagId: bag,
      quantity: 3,
      orderedAt: at(1),
      receivedAt: at(1),
    });
    await move({
      bagId: bag,
      itemId: item,
      quantity: -3,
      reason: 'dispense',
      orderId: first,
      at: at(1),
      receivedAt: at(1),
    });
    expect(await openKinds(bag, item)).toEqual(['below_minimum']);

    await setMinimumsOn(false);
    try {
      const second = await orderOf({
        itemId: item,
        bagId: bag,
        quantity: 1,
        orderedAt: at(2),
        receivedAt: at(2),
      });
      const off = await move({
        bagId: bag,
        itemId: item,
        quantity: -1,
        reason: 'dispense',
        orderId: second,
        at: at(2),
        receivedAt: at(2),
      });
      expect(off.closed).toEqual(['below_minimum']);
      expect(await openKinds(bag, item)).toEqual([]);
    } finally {
      await setMinimumsOn(true);
    }
    const third = await orderOf({
      itemId: item,
      bagId: bag,
      quantity: 1,
      orderedAt: at(3),
      receivedAt: at(3),
    });
    await move({
      bagId: bag,
      itemId: item,
      quantity: -1,
      reason: 'dispense',
      orderId: third,
      at: at(3),
      receivedAt: at(3),
    });
    expect(await openKinds(bag, item)).toEqual(['below_minimum']);
    // The first reminder stays as history; the second is its own row.
    expect((await alertsOf(bag, item)).map((a) => [a.kind, a.closed])).toEqual([
      ['below_minimum', true],
      ['below_minimum', false],
    ]);
  });

  it('counts a minimum changed in the portal at the line’s next movement, and never opens a kind twice', async () => {
    const item = await newItem('Demo: water bottles');
    const name = 'Demo: water bag';
    const bag = await newBag(name, [{ itemId: item, min: 3 }]);
    await count(bag, item, 5, 0, at(0));
    expect(await openKinds(bag, item)).toEqual([]);

    // Raised above the balance: nothing until the line moves, then the reminder opens.
    await setMinimums(bag, name, [{ itemId: item, min: 8 }]);
    expect(await openKinds(bag, item)).toEqual([]);
    const recount = (hours: number) =>
      move({
        bagId: bag,
        itemId: item,
        quantity: 0,
        reason: 'recount',
        counted: 5,
        note: 'Demo: checked again',
        receivedAt: at(hours),
      });
    expect((await recount(1)).opened).toEqual(['below_minimum']);
    // Still under: the open one stays, and no second opens beside it.
    expect((await recount(2)).opened).toEqual([]);
    expect(await alertsOf(bag, item)).toHaveLength(1);

    // Lowered under the balance: the open one closes at the next movement, not before.
    await setMinimums(bag, name, [{ itemId: item, min: 2 }]);
    expect(await openKinds(bag, item)).toEqual(['below_minimum']);
    const closing = await recount(3);
    expect(closing.closed).toEqual(['below_minimum']);
    const [alert] = await alertsOf(bag, item);
    expect(alert!.closedBy).toBe(closing.id);
  });

  it('goes negative from team stock, which has no minimum, and closes when a receipt brings it back', async () => {
    const item = await newItem('Demo: hand warmers');
    const order = await orderOf({
      itemId: item,
      bagId: null,
      quantity: 2,
      orderedAt: at(1),
      receivedAt: at(1),
    });
    const given = await move({
      bagId: null,
      itemId: item,
      quantity: -2,
      reason: 'dispense',
      orderId: order,
      at: at(1),
      receivedAt: at(1),
    });
    expect(given.opened).toEqual(['negative']);
    expect(await balanceOf(given.locationId, item)).toEqual({ quantity: -2, carried: false });
    const back = await move({
      bagId: null,
      itemId: item,
      quantity: 5,
      reason: 'received',
      receivedAt: at(2),
      recordedBy: lead.userId,
    });
    expect(back.closed).toEqual(['negative']);
    expect(await balanceOf(given.locationId, item)).toEqual({ quantity: 3, carried: true });
  });

  it('names the alert, its kind and the balance in each event, and nothing of its line, order or patient', async () => {
    const item = await newItem('Demo: ponchos');
    const bag = await newBag('Demo: poncho bag', []);
    const [mark] = await h.scratch.owner<
      { last: string }[]
    >`select coalesce(max(id), 0)::text as last from sineobex.audit_events`;
    const order = await orderOf({
      itemId: item,
      bagId: bag,
      quantity: 1,
      orderedAt: at(1),
      receivedAt: at(1),
    });
    const opened = await move({
      bagId: bag,
      itemId: item,
      quantity: -1,
      reason: 'dispense',
      orderId: order,
      at: at(1),
      receivedAt: at(1),
    });
    const closed = await move({
      bagId: bag,
      itemId: item,
      quantity: 4,
      reason: 'restock_in',
      receivedAt: at(2),
      recordedBy: lead.userId,
    });
    expect(opened.opened).toEqual(['negative']);
    expect(closed.closed).toEqual(['negative']);
    const events = await h.scratch.owner<
      { action: string; entity: string; entityId: string; patientId: string | null; details: unknown }[]
    >`
      select action, entity, entity_id as "entityId", patient_id as "patientId", details from sineobex.audit_events
      where id > ${mark!.last}::bigint and team_id = ${teamId} order by id`;
    const [alert] = await alertsOf(bag, item);
    expect(events).toEqual([
      {
        action: 'inventory.alert_opened',
        entity: 'stock_alert',
        entityId: alert!.id,
        patientId: null,
        details: { alertId: alert!.id, kind: 'negative', balance: -1 },
      },
      {
        action: 'inventory.alert_closed',
        entity: 'stock_alert',
        entityId: alert!.id,
        patientId: null,
        details: { alertId: alert!.id, kind: 'negative', balance: 3 },
      },
    ]);
  });
});

describe('a late dispense or void and a count', () => {
  it('follows a dispense dated before a count with the count that already held it', async () => {
    const item = await newItem('Demo: bandages');
    const bag = await newBag('Demo: late bag', [{ itemId: item, min: 2 }]);
    await count(bag, item, 5, 0, at(2));
    const order = await orderOf({
      itemId: item,
      bagId: bag,
      quantity: 2,
      orderedAt: at(1),
      receivedAt: at(3),
    });
    const late = await move({
      bagId: bag,
      itemId: item,
      quantity: -2,
      reason: 'dispense',
      orderId: order,
      at: at(1),
      receivedAt: at(3),
    });
    expect(late.absorbedBy).not.toBeNull();
    expect(await balanceOf(bag, item)).toEqual({ quantity: 5, carried: true });
    const [absorbed] = await h.scratch.owner<
      { quantity: number; reason: string; absorbs: string; effectiveAt: Date }[]
    >`
      select quantity, reason, absorbs_movement_id as absorbs, effective_at as "effectiveAt" from sineobex.stock_movements
      where team_id = ${teamId} and id = ${late.absorbedBy}`;
    expect(absorbed).toEqual({ quantity: 2, reason: 'count_absorbed', absorbs: late.id, effectiveAt: at(3) });
    expect(late.opened).toEqual([]);

    // A dispense dated after the count is no part of it, and moves the sum.
    const after = await orderOf({
      itemId: item,
      bagId: bag,
      quantity: 1,
      orderedAt: at(4),
      receivedAt: at(4),
    });
    const later = await move({
      bagId: bag,
      itemId: item,
      quantity: -1,
      reason: 'dispense',
      orderId: after,
      at: at(4),
      receivedAt: at(4),
    });
    expect(later.absorbedBy).toBeNull();
    expect(await balanceOf(bag, item)).toEqual({ quantity: 4, carried: true });
  });

  it('absorbs a late void by a count line of 0, and the pair opens only what a changed minimum calls for', async () => {
    const item = await newItem('Demo: wipes');
    const name = 'Demo: wipes bag';
    const bag = await newBag(name, [{ itemId: item, min: 2 }]);
    await count(bag, item, 6, 0, at(0));
    const order = await orderOf({
      itemId: item,
      bagId: bag,
      quantity: 1,
      orderedAt: at(1),
      receivedAt: at(1),
    });
    await move({
      bagId: bag,
      itemId: item,
      quantity: -1,
      reason: 'dispense',
      orderId: order,
      at: at(1),
      receivedAt: at(1),
    });
    // A recount that matches the balance is a row of 0, and still holds what came before it.
    await move({
      bagId: bag,
      itemId: item,
      quantity: 0,
      reason: 'recount',
      counted: 5,
      note: 'Demo: all there',
      receivedAt: at(3),
    });
    await setMinimums(bag, name, [{ itemId: item, min: 9 }]);
    await voidOrder(order, staff.userId, at(2));
    const voided = await move({
      bagId: bag,
      itemId: item,
      quantity: 1,
      reason: 'void',
      orderId: order,
      at: at(2),
      receivedAt: at(4),
    });
    expect(voided.absorbedBy).not.toBeNull();
    expect(await balanceOf(bag, item)).toEqual({ quantity: 5, carried: true });
    // The minimum raised since the last movement opens its reminder, by the pair's last row.
    expect(voided.opened).toEqual(['below_minimum']);
    const [alert] = await alertsOf(bag, item);
    expect(alert!.openedBy).toBe(voided.absorbedBy);
  });

  it('follows a dispense dated before a not carried mark with the count that already held it', async () => {
    const item = await newItem('Demo: splints');
    const bag = await newBag('Demo: mark bag', []);
    await count(bag, item, 3, 0, at(0));
    // Taken off the bag in the portal: a count of 0 that takes out what was there (5.2).
    await move({
      bagId: bag,
      itemId: item,
      quantity: -3,
      reason: 'not_carried',
      counted: 0,
      note: 'Demo: no longer carried',
      receivedAt: at(2),
    });
    expect(await balanceOf(bag, item)).toEqual({ quantity: 0, carried: false });
    const order = await orderOf({
      itemId: item,
      bagId: bag,
      quantity: 1,
      orderedAt: at(1),
      receivedAt: at(3),
    });
    const late = await move({
      bagId: bag,
      itemId: item,
      quantity: -1,
      reason: 'dispense',
      orderId: order,
      at: at(1),
      receivedAt: at(3),
    });
    // Both rows written, the dispense at its own time and the absorbed row at its receipt, and the
    // line left where the mark set it, with nothing to warn of (review finding A-5).
    const rows = await h.scratch.owner<{ id: string; reason: string; quantity: number; effectiveAt: Date }[]>`
      select id, reason, quantity, effective_at as "effectiveAt" from sineobex.stock_movements
      where team_id = ${teamId} and (id = ${late.id} or absorbs_movement_id = ${late.id}) order by reason`;
    expect(rows).toEqual([
      { id: late.absorbedBy, reason: 'count_absorbed', quantity: 1, effectiveAt: at(3) },
      { id: late.id, reason: 'dispense', quantity: -1, effectiveAt: at(1) },
    ]);
    expect(await balanceOf(bag, item)).toEqual({ quantity: 0, carried: false });
    expect(await openKinds(bag, item)).toEqual([]);
  });
});

describe('the outing a movement is on', () => {
  let item: string;
  let bag: string;
  let today: string;
  let tomorrow: string;

  beforeAll(async () => {
    item = await newItem('Demo: granola bars');
    bag = await newBag('Demo: route bag', []);
    await count(bag, item, 50, 0, at(-10));
    // The bag goes out today and again tomorrow, each run with its own lead.
    today = await newOuting(dayOf(0), lead.userId, [lead.userId, staff.userId], [bag]);
    tomorrow = await newOuting(dayOf(1), elsewhere.userId, [elsewhere.userId], [bag]);
  });

  const given = async (
    when: Date,
    received: Date,
    named: string | null,
    bagId: string | null = bag,
    by = staff.userId,
  ) => {
    const order = await orderOf({
      itemId: item,
      bagId,
      quantity: 1,
      orderedAt: when,
      receivedAt: received,
      author: by,
    });
    return move({
      bagId,
      itemId: item,
      quantity: -1,
      reason: 'dispense',
      orderId: order,
      at: when,
      receivedAt: received,
      namedOuting: named,
      recordedBy: by,
    });
  };
  // Today's UTC midnight, from the harness's 15:00.
  const midnight = () => at(-15);

  it('finds a bag’s outing by the bag', async () => {
    expect((await given(at(3), at(3), null)).outingId).toBe(today);
    // Yesterday's run, which takes another bag, holds 06:00 today too and would come first by its
    // date: the bag is what finds today's.
    const otherBag = await newBag('Demo: other route bag', []);
    await h.scratch.owner`
      insert into sineobex.stock_locations (id, team_id, kind, bag_id) values (${otherBag}, ${teamId}, 'bag', ${otherBag})`;
    await newOuting(dayOf(-1), elsewhere.userId, [elsewhere.userId], [otherBag]);
    expect((await given(at(-9), at(-9), null)).outingId).toBe(today);
  });

  it('puts an evening order on today’s run when the bag is on tomorrow’s too', async () => {
    // 20:00 in Detroit (UTC−4 in October) is tomorrow's UTC midnight: both windows hold it.
    const evening = new Date(midnight().getTime() + 24 * HOUR);
    expect((await given(evening, evening, null)).outingId).toBe(today);
    expect((await given(evening, evening, today)).outingId).toBe(today);
    // The phone's word picks among the outings the server found.
    expect((await given(evening, evening, tomorrow)).outingId).toBe(tomorrow);
    expect((await given(at(3), at(3), tomorrow)).outingId).toBe(today);
  });

  it('finds team stock’s outing by its recorder, and none for someone on no run', async () => {
    expect((await given(at(3), at(3), null, null)).outingId).toBe(today);
    expect((await given(at(3), at(3), null, null, elsewhere.userId)).outingId).toBeNull();
  });

  it('keeps an order given during a run on it when it syncs after the run ended', async () => {
    await h.scratch.owner`
      update sineobex.bag_outings set ended_at = ${at(5)}, ended_by = ${lead.userId}
      where team_id = ${teamId} and id = ${today}`;
    expect((await given(at(4), at(30), null)).outingId).toBe(today);
    // One given after the end is on no run of today's.
    expect((await given(at(6), at(6), null)).outingId).toBeNull();
  });
});

describe('another team’s rows (D146)', () => {
  it('finds no other team’s bag or outing, with row-level security out of the way', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const other = await createTeam(h, 'Other Movements Team (demo)');
      const otherAdmin = await memberWith(h, other, ['team.manage_presets'], { displayName: 'Lee (demo)' });
      // Someone on both teams, out with the other team's bag today.
      const email = `both-teams-${randomUUID().slice(0, 8)}@example.com`;
      const both = await memberWith(h, teamId, ['encounters.chart', 'patients.view'], {
        email,
        displayName: 'Kim (demo)',
      });
      await h.scratch.owner`
        insert into sineobex.team_memberships (team_id, user_id, role_id, credential)
        values (${other}, ${both.userId}, ${otherAdmin.roleId}, 'none')`;
      const otherBag = (
        await insertPreset(h, other, 'bag', { name: 'Demo: other bag', minimums: [] }, otherAdmin.userId)
      ).id;
      const otherOuting = randomUUID();
      const sql = h.scratch.owner;
      await sql`
        insert into sineobex.stock_locations (id, team_id, kind, bag_id) values (${otherBag}, ${other}, 'bag', ${otherBag})`;
      await sql`
        insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id)
        values (${otherOuting}, ${other}, ${dayOf(0)}, ${both.userId})`;
      await sql`
        insert into sineobex.bag_outing_members (team_id, outing_id, user_id) values (${other}, ${otherOuting}, ${both.userId})`;
      await sql`
        insert into sineobex.bag_outing_bags (team_id, outing_id, location_id, service_date, position)
        values (${other}, ${otherOuting}, ${otherBag}, ${dayOf(0)}, 0)`;

      const item = await newItem('Demo: gloves');
      const scope = await bypass.scope(teamId, email);
      const asBypass = (m: Move) =>
        scope.tx((tx, audit) =>
          writeMovement(tx, audit, {
            teamId,
            bagId: null,
            at: null,
            receivedAt: at(3),
            recordedBy: both.userId,
            clockVerified: true,
            deviceId: null,
            changeId: null,
            namedOuting: null,
            ...m,
          }),
        );

      // The other team's bag makes no location here, and nothing is written anywhere.
      await expect(
        asBypass({ bagId: otherBag, itemId: item, quantity: 4, reason: 'restock_in' }),
      ).rejects.toThrow('A stock location is made only for a bag of its own team.');
      expect(await balanceOf(otherBag, item, other)).toBeNull();
      // Team stock given by someone out on the other team's run is on no run of this team's.
      const order = await orderOf({
        itemId: item,
        bagId: null,
        quantity: 1,
        orderedAt: at(3),
        receivedAt: at(3),
        author: both.userId,
      });
      // Found on the other team's run, the movement would be refused by its key, so the outcome is
      // compared whole, a refusal included.
      const given = await asBypass({
        itemId: item,
        quantity: -1,
        reason: 'dispense',
        orderId: order,
        at: at(3),
        namedOuting: otherOuting,
      }).then(
        (w) => ({ outingId: w.outingId, absorbedBy: w.absorbedBy }),
        (e: unknown) => ({ refused: String(e) }),
      );
      expect(given).toEqual({ outingId: null, absorbedBy: null });
    } finally {
      await bypass.end();
    }
  });

  it('reads a bag’s minimum by its own team’s settings, another team’s set the other way, with row-level security out of the way', async () => {
    const bypass = bypassRowSecurity(h);
    // Review finding A-6. The two teams' settings are each written last once, so a read that took
    // whichever team's row came first would take the other team's in one of the two steps.
    try {
      const other = await createTeam(h, 'Minimums Team (demo)');
      const otherAdmin = await memberWith(h, other, ['team.manage_presets'], { displayName: 'Noor (demo)' });
      const email = `minimums-${randomUUID().slice(0, 8)}@example.com`;
      const counter = await memberWith(h, teamId, ['inventory.manage', 'inventory.view'], {
        email,
        displayName: 'Sol (demo)',
      });
      const item = await newItem('Demo: masks');
      const bag = await newBag('Demo: minimums bag', [{ itemId: item, min: 5 }]);
      const scope = await bypass.scope(teamId, email);
      const asBypass = (m: Pick<MovementInput, 'quantity' | 'reason'> & Partial<MovementInput>) =>
        scope.tx((tx, audit) =>
          writeMovement(tx, audit, {
            teamId,
            bagId: bag,
            itemId: item,
            at: null,
            receivedAt: at(3),
            recordedBy: counter.userId,
            clockVerified: true,
            deviceId: null,
            changeId: null,
            namedOuting: null,
            ...m,
          }),
        );

      // This team counts its minimums; the other team's settings, written after, count none.
      const otherSettings = (await insertPreset(h, other, 'settings', settingsBody(false), otherAdmin.userId))
        .id;
      const counted = await asBypass({ quantity: 2, reason: 'setup_count', counted: 2 });
      expect(counted).toMatchObject({ opened: ['below_minimum'], closed: [] });

      // The other team turns its minimums on, then this team turns its own off: the reminder
      // closes at the line's next movement, still below the bag's minimum.
      await editDirect(h, other, otherSettings, settingsBody(true), otherAdmin.userId);
      await setMinimumsOn(false);
      const restocked = await asBypass({ quantity: 1, reason: 'restock_in' });
      expect(restocked).toMatchObject({ opened: [], closed: ['below_minimum'] });
      expect(await openKinds(bag, item)).toEqual([]);
    } finally {
      await setMinimumsOn(true);
      await bypass.end();
    }
  });
});

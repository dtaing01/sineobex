import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { listAlerts } from '../src/inventory/alerts.ts';
import { listLocations, setBagOwner } from '../src/inventory/locations.ts';
import { locationStock } from '../src/inventory/reads.ts';
import { bypassRowSecurity } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import {
  DAY,
  dayOf,
  expectUndone,
  inventoryFootprint,
  inventoryTeam,
  move,
  newBag,
  newItem,
  newOuting,
  send,
  setSettings,
  setUp,
  withAuditRefused,
  type InventoryTeam,
} from './inventory-fixtures.ts';
import { auditMark, expectAudit, memberWith, type Member } from './patient-fixtures.ts';
import { archiveDirect, whileLocked } from './presets-fixtures.ts';

/**
 * Where a team's stock is kept (phase 6 design 4.1, 5.2, 7; I2-locations): the Inventory page's list
 * of team stock and every bag, and a bag's owner, set by team.manage_presets (PL-29). Every team,
 * person, item and bag is made up.
 */

let h: Harness;

beforeAll(async () => {
  h = await createHarness();
});

afterAll(async () => {
  await h?.close();
});

const list = (member: Member, teamId: string) => send(h, member, teamId, 'GET', '/v1/inventory/locations');
const setOwner = (
  member: Member,
  teamId: string,
  locationId: string,
  ownerUserId: string | null,
  id = randomUUID(),
) => send(h, member, teamId, 'PATCH', `/v1/inventory/locations/${locationId}`, { id, ownerUserId });

async function ownerRow(teamId: string, bagId: string) {
  const [row] = await h.scratch.owner<{ ownerUserId: string | null }[]>`
    select owner_user_id as "ownerUserId" from sineobex.stock_locations
    where team_id = ${teamId} and bag_id = ${bagId}`;
  return row ?? null;
}

describe('GET /v1/inventory/locations', () => {
  it('lists team stock first, with no ID before its first movement, then every bag A–Z, archived ones too', async () => {
    const t = await inventoryTeam(h, 'List Team (demo)');
    const viewer = await memberWith(h, t.teamId, ['inventory.view']);
    const bravo = await newBag(h, t, 'Demo: bravo bag');
    const alpha = await newBag(h, t, 'demo: alpha bag');
    const charlie = await newBag(h, t, 'Demo: charlie bag');
    await archiveDirect(h, t.teamId, charlie, t.admin.userId);

    const r = await list(viewer, t.teamId);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.locations).toEqual([
      {
        id: null,
        kind: 'team_stock',
        bagId: null,
        name: null,
        state: null,
        owner: null,
        setUp: false,
        recountDue: false,
        itemCount: 0,
        openAlerts: 0,
      },
      ...[
        [alpha, 'demo: alpha bag', 'active'],
        [bravo, 'Demo: bravo bag', 'active'],
        [charlie, 'Demo: charlie bag', 'archived'],
      ].map(([id, name, state]) => ({
        id,
        kind: 'bag',
        bagId: id,
        name,
        state,
        owner: null,
        setUp: false,
        recountDue: false,
        itemCount: 0,
        openAlerts: 0,
      })),
    ]);

    // Team stock has its ID once its first movement makes it.
    const item = await newItem(h, t, 'Demo: socks');
    const stock = await move(h, t, { bagId: null, itemId: item, quantity: 4, reason: 'received' });
    const again = await list(viewer, t.teamId);
    expect(again.body.locations[0]).toMatchObject({ id: stock.locationId, kind: 'team_stock', itemCount: 1 });
  });

  it('says who carries each bag, whether it was set up and how many items it carries', async () => {
    const t = await inventoryTeam(h, 'Carry Team (demo)');
    const carrier = await memberWith(h, t.teamId, ['encounters.chart'], { displayName: 'Demo Carrier' });
    const counted = await newBag(h, t, 'Demo: counted bag');
    const topped = await newBag(h, t, 'Demo: topped bag');
    const [socks, wipes] = [await newItem(h, t, 'Demo: socks'), await newItem(h, t, 'Demo: wipes')];
    await setUp(h, t, counted, socks, 3);
    await setUp(h, t, counted, wipes, 0);
    // A restock is no set-up: the bag carries what it gave it all the same.
    await move(h, t, { bagId: topped, itemId: socks, quantity: 2, reason: 'restock_in' });
    expect((await setOwner(t.admin, t.teamId, counted, carrier.userId)).status).toBe(200);

    const byId = async () =>
      new Map<string, unknown>(
        (await list(t.admin, t.teamId)).body.locations.map((l: { id: string }) => [l.id, l]),
      );
    expect((await byId()).get(counted)).toMatchObject({
      owner: { userId: carrier.userId, displayName: 'Demo Carrier' },
      setUp: true,
      itemCount: 2,
    });
    expect((await byId()).get(topped)).toMatchObject({ owner: null, setUp: false, itemCount: 1 });

    // An item marked not carried is no longer counted among the bag's.
    await move(h, t, {
      bagId: counted,
      itemId: socks,
      quantity: -3,
      reason: 'not_carried',
      counted: 0,
      note: 'Demo: not in this bag any more',
    });
    expect((await byId()).get(counted)).toMatchObject({ setUp: true, itemCount: 1 });
  });

  it('marks a location due a recount once its last count is older than the team’s recountDays (BM-97)', async () => {
    const t = await inventoryTeam(h, 'Recount Team (demo)', { recountDays: 7 });
    const item = await newItem(h, t, 'Demo: bandages');
    const stale = await newBag(h, t, 'Demo: stale bag');
    const recounted = await newBag(h, t, 'Demo: recounted bag');
    const fresh = await newBag(h, t, 'Demo: fresh bag');
    const never = await newBag(h, t, 'Demo: never counted bag');
    const ago = (days: number) => new Date(h.clock.now.getTime() - days * DAY);
    await setUp(h, t, stale, item, 4, { receivedAt: ago(8) });
    await setUp(h, t, recounted, item, 4, { receivedAt: ago(8) });
    await move(h, t, {
      bagId: recounted,
      itemId: item,
      quantity: 0,
      reason: 'recount',
      counted: 4,
      note: 'Demo: counted again',
      receivedAt: ago(2),
    });
    await setUp(h, t, fresh, item, 4, { receivedAt: ago(6) });
    // A restock since is no count: the stale bag stays due.
    await move(h, t, { bagId: stale, itemId: item, quantity: 1, reason: 'restock_in' });

    const due = async () =>
      new Map(
        (await list(t.admin, t.teamId)).body.locations.map((l: { id: string; recountDue: boolean }) => [
          l.id,
          l.recountDue,
        ]),
      );
    expect(await due()).toEqual(
      new Map<string | null, boolean>([
        [null, false],
        [stale, true],
        [recounted, false],
        [fresh, false],
        [never, false],
      ]),
    );
    // Off: nothing is due.
    await setSettings(h, t, { recountDays: null });
    expect([...(await due()).values()].every((d) => d === false)).toBe(true);
  });

  it('counts the open alerts the caller is shown on the portal, and none while they are on a run (5.6)', async () => {
    const t = await inventoryTeam(h, 'Alerted Team (demo)', { bagMinimumsOn: true });
    const viewer = await memberWith(h, t.teamId, ['inventory.view']);
    const runner = await memberWith(h, t.teamId, ['inventory.view', 'routes.view']);
    const item = await newItem(h, t, 'Demo: water');
    const other = await newItem(h, t, 'Demo: snacks');
    const bag = await newBag(h, t, 'Demo: alerted bag', [{ itemId: item, min: 5 }]);
    // Below its minimum, and under 0 at team stock.
    expect((await setUp(h, t, bag, item, 2)).opened).toEqual(['below_minimum']);
    const stock = await move(h, t, { bagId: null, itemId: other, quantity: -2, reason: 'restock_out' });
    expect(stock.opened).toEqual(['negative']);

    const counts = async (m: Member) =>
      (await list(m, t.teamId)).body.locations.map((l: { kind: string; openAlerts: number }) => [
        l.kind,
        l.openAlerts,
      ]);
    expect(await counts(viewer)).toEqual([
      ['team_stock', 1],
      ['bag', 1],
    ]);

    // On a run under way, nothing is shown on the portal either (BM-87).
    await newOuting(h, t.teamId, {
      serviceDate: dayOf(h),
      lead: runner.userId,
      members: [runner.userId],
      bags: [],
    });
    expect(await counts(runner)).toEqual([
      ['team_stock', 0],
      ['bag', 0],
    ]);
    expect(await counts(viewer)).toEqual([
      ['team_stock', 1],
      ['bag', 1],
    ]);

    // A reminder whose minimum no longer counts is shown to no one.
    await setSettings(h, t, { bagMinimumsOn: false });
    expect(await counts(viewer)).toEqual([
      ['team_stock', 1],
      ['bag', 0],
    ]);
  });

  it('lists only its own team’s locations and bags, with row-level security out of the way (D146)', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const t = await inventoryTeam(h, 'Own Locations Team (demo)');
      const other = await inventoryTeam(h, 'Other Locations Team (demo)');
      const email = `locations-${randomUUID().slice(0, 8)}@example.com`;
      await memberWith(h, t.teamId, ['inventory.view'], { email });
      const mine = await newBag(h, t, 'Demo: own bag');
      const theirs = await newBag(h, other, 'Demo: a bag of theirs');
      const item = await newItem(h, other, 'Demo: their gloves');
      await move(h, other, { bagId: null, itemId: item, quantity: 2, reason: 'received' });
      await setUp(h, other, theirs, item, 3);

      const { locations } = await listLocations(await bypass.scope(t.teamId, email));
      expect(locations.map((l) => [l.kind, l.id, l.itemCount])).toEqual([
        ['team_stock', null, 0],
        ['bag', mine, 0],
      ]);
    } finally {
      await bypass.end();
    }
  });

  it('reads only its own team’s settings: its minimums, Recount due and alerts, with row-level security out of the way (D146)', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      // Two teams whose settings differ: minimums on and a recount every 7 days in one; in the
      // other, no recount, and minimums turned off after its bag's reminder opened.
      const on = await inventoryTeam(h, 'Settings On Team (demo)', { bagMinimumsOn: true, recountDays: 7 });
      const off = await inventoryTeam(h, 'Settings Off Team (demo)', { bagMinimumsOn: true });
      const sides: { t: InventoryTeam; email: string; bag: string }[] = [];
      for (const t of [on, off]) {
        const email = `settings-${randomUUID().slice(0, 8)}@example.com`;
        await memberWith(h, t.teamId, ['inventory.view'], { email });
        const item = await newItem(h, t, 'Demo: settings water');
        const bag = await newBag(h, t, 'Demo: settings bag', [{ itemId: item, min: 5 }]);
        const counted = await setUp(h, t, bag, item, 2, {
          receivedAt: new Date(h.clock.now.getTime() - 8 * DAY),
        });
        expect(counted.opened).toEqual(['below_minimum']);
        sides.push({ t, email, bag });
      }
      await setSettings(h, off, { bagMinimumsOn: false });

      const read = async ({ t, email, bag }: (typeof sides)[number]) => {
        const scope = await bypass.scope(t.teamId, email);
        const listed = (await listLocations(scope)).locations.find((l) => l.id === bag)!;
        const [line] = (await locationStock(scope, bag)).items;
        return {
          listed: { recountDue: listed.recountDue, openAlerts: listed.openAlerts },
          line: { minimum: line!.minimum, alerts: line!.alerts.map((a) => a.kind) },
          portal: (await listAlerts(scope, 'portal')).alerts.map((a) => [a.kind, a.location.id]),
        };
      };
      expect(await read(sides[0]!)).toEqual({
        listed: { recountDue: true, openAlerts: 1 },
        line: { minimum: 5, alerts: ['below_minimum'] },
        portal: [['below_minimum', sides[0]!.bag]],
      });
      expect(await read(sides[1]!)).toEqual({
        listed: { recountDue: false, openAlerts: 0 },
        line: { minimum: null, alerts: [] },
        portal: [],
      });
    } finally {
      await bypass.end();
    }
  });
});

describe('PATCH /v1/inventory/locations/{id} (PL-29)', () => {
  let t: InventoryTeam;
  let carrier: Member;

  beforeAll(async () => {
    t = await inventoryTeam(h, 'Owner Team (demo)');
    carrier = await memberWith(h, t.teamId, ['encounters.chart'], { displayName: 'Demo Owner' });
  });

  it('gives a bag an owner, making its location, and logs who it was and who it is now', async () => {
    const bag = await newBag(h, t, 'Demo: owned bag');
    const mark = await auditMark(h);
    const r = await setOwner(t.admin, t.teamId, bag, carrier.userId);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toMatchObject({
      id: bag,
      kind: 'bag',
      bagId: bag,
      name: 'Demo: owned bag',
      owner: { userId: carrier.userId, displayName: 'Demo Owner' },
    });
    expect(await ownerRow(t.teamId, bag)).toEqual({ ownerUserId: carrier.userId });
    const [made] = await expectAudit(h, 'inventory.bag_owner_set', {
      after: mark,
      teamId: t.teamId,
      count: 1,
    });
    expect(made).toMatchObject({
      actorUserId: t.admin.userId,
      entity: 'stock_location',
      entityId: bag,
      patientId: null,
      details: { locationId: bag, ownerUserId: carrier.userId, previousOwnerUserId: null },
    });

    // Another owner, then none: each names the one before.
    const next = await auditMark(h);
    expect((await setOwner(t.admin, t.teamId, bag, t.admin.userId)).body.owner.userId).toBe(t.admin.userId);
    const cleared = await setOwner(t.admin, t.teamId, bag, null);
    expect(cleared.body.owner).toBeNull();
    expect(await ownerRow(t.teamId, bag)).toEqual({ ownerUserId: null });
    const events = await expectAudit(h, 'inventory.bag_owner_set', {
      after: next,
      teamId: t.teamId,
      count: 2,
    });
    expect(events.map((e) => e.details)).toEqual([
      { locationId: bag, ownerUserId: t.admin.userId, previousOwnerUserId: carrier.userId },
      { locationId: bag, ownerUserId: null, previousOwnerUserId: t.admin.userId },
    ]);
  });

  it('writes and logs nothing for the owner a bag already has, so a form sent again changes nothing', async () => {
    const bag = await newBag(h, t, 'Demo: twice bag');
    const id = randomUUID();
    expect((await setOwner(t.admin, t.teamId, bag, carrier.userId, id)).status).toBe(200);
    const mark = await auditMark(h);
    const before = await inventoryFootprint(h, t.teamId);
    const again = await setOwner(t.admin, t.teamId, bag, carrier.userId, id);
    expect(again.status).toBe(200);
    expect(again.body.owner.userId).toBe(carrier.userId);
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
    const events = await h.scratch.owner`
      select 1 from sineobex.audit_events where team_id = ${t.teamId} and id > ${mark}::bigint`;
    expect(events).toHaveLength(0);
    // A bag with no owner given none makes no location either.
    const bare = await newBag(h, t, 'Demo: bare bag');
    const none = await setOwner(t.admin, t.teamId, bare, null);
    expect(none.status).toBe(200);
    expect(none.body).toMatchObject({ id: bare, owner: null });
  });

  it('an owner set to none on a bag with no location writes no row without its event', async () => {
    // A bag with no location has no owner, so none is no owner change: the location is made only at
    // a bag's first movement, owner change or outing (4.1), and every write logs its event.
    const bag = await newBag(h, t, 'Demo: never moved bag');
    const mark = await auditMark(h);
    const before = await inventoryFootprint(h, t.teamId);
    const none = await setOwner(t.admin, t.teamId, bag, null);
    expect(none.status, JSON.stringify(none.body)).toBe(200);
    expect(none.body).toMatchObject({ id: bag, kind: 'bag', bagId: bag, owner: null, setUp: false });
    expect(await ownerRow(t.teamId, bag)).toBeNull();
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
    await expectAudit(h, 'inventory.bag_owner_set', { after: mark, teamId: t.teamId, count: 0 });

    // A real owner change makes the location, with its event.
    const given = await setOwner(t.admin, t.teamId, bag, carrier.userId);
    expect(given.status, JSON.stringify(given.body)).toBe(200);
    expect(given.body).toMatchObject({ id: bag, owner: { userId: carrier.userId } });
    expect(await ownerRow(t.teamId, bag)).toEqual({ ownerUserId: carrier.userId });
    const [made] = await expectAudit(h, 'inventory.bag_owner_set', {
      after: mark,
      teamId: t.teamId,
      count: 1,
    });
    expect(made!.details).toEqual({
      locationId: bag,
      ownerUserId: carrier.userId,
      previousOwnerUserId: null,
    });
  });

  it('refuses team stock and someone who is not an active member, at the desk, writing nothing', async () => {
    const item = await newItem(h, t, 'Demo: blankets');
    const stock = await move(h, t, { bagId: null, itemId: item, quantity: 1, reason: 'received' });
    const bag = await newBag(h, t, 'Demo: refused bag');
    const gone = await memberWith(h, t.teamId, ['encounters.chart']);
    await h.scratch.owner`
      update sineobex.team_memberships set status = 'removed', removed_at = now()
      where team_id = ${t.teamId} and user_id = ${gone.userId}`;
    const elsewhere = await inventoryTeam(h, 'Elsewhere Team (demo)');
    const before = await inventoryFootprint(h, t.teamId);

    const fixed = await setOwner(t.admin, t.teamId, stock.locationId, carrier.userId);
    expect(fixed.status).toBe(409);
    expect(fixed.body).toMatchObject({ error: { code: 'team_stock_fixed' } });
    for (const who of [gone.userId, elsewhere.admin.userId, randomUUID()]) {
      const r = await setOwner(t.admin, t.teamId, bag, who);
      expect(r.status, who).toBe(422);
      expect(r.body).toMatchObject({ error: { code: 'owner_not_member' } });
    }
    const missing = await setOwner(t.admin, t.teamId, randomUUID(), carrier.userId);
    expect(missing.status).toBe(404);
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('finds no other team’s bag or member, with row-level security out of the way (D146)', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const other = await inventoryTeam(h, 'Other Owner Team (demo)');
      const theirs = await newBag(h, other, 'Demo: their owned bag');
      const theirItem = await newItem(h, other, 'Demo: their socks');
      await setUp(h, other, theirs, theirItem, 2);
      const email = `owners-${randomUUID().slice(0, 8)}@example.com`;
      await memberWith(h, t.teamId, ['team.manage_presets'], { email });
      const scope = await bypass.scope(t.teamId, email);
      const outcome = (p: Promise<unknown>) =>
        p.then(
          () => 'written',
          (e: { status?: number; code?: string }) => `${e.status} ${e.code ?? ''}`.trim(),
        );

      // Another team's bag, made or not: not this team's to find.
      expect(await outcome(setBagOwner(scope, theirs, { id: randomUUID(), ownerUserId: null }))).toBe(
        '404 not_found',
      );
      expect(await ownerRow(other.teamId, theirs)).toEqual({ ownerUserId: null });
      // Someone active on another team only is not a member of this one.
      const mine = await newBag(h, t, 'Demo: bypass owned bag');
      expect(
        await outcome(setBagOwner(scope, mine, { id: randomUUID(), ownerUserId: other.admin.userId })),
      ).toBe('422 owner_not_member');
      expect(await ownerRow(t.teamId, mine)).toBeNull();
    } finally {
      await bypass.end();
    }
  });

  it('takes the team lock before it reads anything', async () => {
    const bag = await newBag(h, t, 'Demo: locked bag');
    const { waited, relations, answer } = await whileLocked(h, t.teamId, () =>
      setOwner(t.admin, t.teamId, bag, carrier.userId),
    );
    expect(waited).toBe(true);
    expect(relations).toEqual([]);
    expect(answer.status).toBe(200);
  });

  it('writes nothing when its audit event cannot be written', async () => {
    const bag = await newBag(h, t, 'Demo: unaudited bag');
    const before = await inventoryFootprint(h, t.teamId);
    const answer = await withAuditRefused(h, 'inventory.bag_owner_set', () =>
      setOwner(t.admin, t.teamId, bag, carrier.userId),
    );
    await expectUndone(h, t.teamId, before, answer);
    expect(await ownerRow(t.teamId, bag)).toBeNull();
  });
});

describe('a location’s row (design 4.1)', () => {
  it('is changed by no route but the owner’s, and only in its owner', () => {
    const root = join(import.meta.dirname, '..', 'src');
    const files = (readdirSync(root, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts'));
    const writes: string[] = [];
    for (const f of files) {
      const text = readFileSync(join(root, f), 'utf8');
      for (const m of text.matchAll(/update\s+sineobex\.stock_locations\s+set\s+([^\n]*)/gi))
        writes.push(`${f.split('\\').join('/')}: ${m[1]!.trim()}`);
    }
    expect(writes).toEqual(['inventory/locations.ts: owner_user_id = ${owner}']);
  });
});

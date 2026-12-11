import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { homeCounts } from '../src/encounters/counts.ts';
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
  setUp,
  type InventoryTeam,
} from './inventory-fixtures.ts';
import { auditMark, memberWith, type Member } from './patient-fixtures.ts';

/**
 * Home's Supplies to restock number (phase 6 design 7, 8.7; I2-home-count): `stockAlerts` in GET
 * /v1/me/counts, the length of the phone's own alert list, built by that list's function, so the
 * two never disagree. Sent to every member, since that list is open to every member, and 0 for
 * anyone on an outing under way. Names no patient and logs nothing. Every team, person, bag and item
 * is made up.
 */

let h: Harness;

beforeAll(async () => {
  h = await createHarness();
});

afterAll(async () => {
  await h?.close();
});

const countsOf = async (m: Pick<Member, 'token'>, teamId: string) => {
  const r = await send(h, m, teamId, 'GET', '/v1/me/counts');
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body as Record<string, number>;
};

const phoneList = async (m: Pick<Member, 'token'>, teamId: string) => {
  const r = await send(h, m, teamId, 'GET', '/v1/inventory/alerts?surface=phone');
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return r.body.alerts as unknown[];
};

/**
 * A team whose run today (its lead, a rider and [runners]) empties a bag below 0, and whose team
 * stock goes below 0 by Logistics after: two open alerts.
 */
async function stockTeam(name: string, runners: (teamId: string) => Promise<Member[]> = async () => []) {
  const t: InventoryTeam = await inventoryTeam(h, name);
  const lead = await memberWith(h, t.teamId, ['routes.view', 'encounters.chart']);
  const rider = await memberWith(h, t.teamId, ['routes.view', 'encounters.chart']);
  const logistics = await memberWith(h, t.teamId, ['inventory.view', 'inventory.manage']);
  const extra = await runners(t.teamId);
  const bag = await newBag(h, t, 'Demo: counted bag');
  const socks = await newItem(h, t, 'Demo: counted socks');
  const gloves = await newItem(h, t, 'Demo: counted gloves');
  const outingId = await newOuting(h, t.teamId, {
    serviceDate: dayOf(h),
    lead: lead.userId,
    members: [lead.userId, rider.userId, ...extra.map((m) => m.userId)],
    bags: [await locationOf(h, t.teamId, bag)],
  });
  await setUp(h, t, bag, socks, 1);
  await dispensed(h, t, { itemId: socks, bagId: bag, quantity: 3, author: rider.userId });
  await dispensed(h, t, { itemId: gloves, bagId: null, quantity: 1, author: logistics.userId });
  return { t, lead, rider, logistics, outingId };
}

describe('GET /v1/me/counts: stockAlerts', () => {
  it('counts the alerts a phone shows the caller, as that list does, for every member, 0 on a run', async () => {
    let runner!: Member;
    const s = await stockTeam('Counted Alerts Team (demo)', async (teamId) => {
      runner = await memberWith(h, teamId, ['routes.view', 'inventory.view', 'inventory.manage']);
      return [runner];
    });
    const desk = await memberWith(h, s.t.teamId, ['inventory.view']);
    const nobody = await memberWith(h, s.t.teamId, []);
    const expectCounts = async (want: [Member, number][]) => {
      for (const [m, n] of want) {
        const counts = await countsOf(m, s.t.teamId);
        expect(counts.stockAlerts).toBe(n);
        expect(counts.stockAlerts).toBe((await phoneList(m, s.t.teamId)).length);
      }
    };
    // During the run, nobody on it is told; Logistics at the desk is told both.
    await expectCounts([
      [s.lead, 0],
      [s.rider, 0],
      [runner, 0],
      [s.logistics, 2],
      [desk, 0],
      [nobody, 0],
    ]);
    // Every member gets the number, one who may open no other list included.
    expect(await countsOf(nobody, s.t.teamId)).toEqual({ stockAlerts: 0 });
    const ended = await send(h, s.lead, s.t.teamId, 'POST', `/v1/inventory/outings/${s.outingId}/end`, {
      id: randomUUID(),
    });
    expect(ended.status, JSON.stringify(ended.body)).toBe(200);
    // Once it is over, the lead is told their run's alert, and the runner who restocks both.
    await expectCounts([
      [s.lead, 1],
      [s.rider, 0],
      [runner, 2],
      [s.logistics, 2],
    ]);
  });

  it('names no patient, and logs nothing', async () => {
    const s = await stockTeam('Quiet Count Team (demo)');
    const mark = await auditMark(h);
    for (const m of [s.lead, s.rider, s.logistics]) await countsOf(m, s.t.teamId);
    const logged = await h.scratch.owner<{ action: string }[]>`
      select action from sineobex.audit_events where team_id = ${s.t.teamId} and id > ${mark}::bigint`;
    expect(logged).toEqual([]);
  });
});

describe('Home’s stock alerts name their team', () => {
  it('counts only the team’s own alerts, and holds them only for a run of the team, on the bypass scope', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const own = await inventoryTeam(h, 'Own Count Bypass Team (demo)');
      const email = `counts-${randomUUID().slice(0, 8)}@example.com`;
      const me = await memberWith(h, own.teamId, ['inventory.view', 'inventory.manage'], { email });
      // The same person restocks the other team too, and is on its run today.
      const theirs = await stockTeam('Other Count Bypass Team (demo)', async (teamId) => {
        const [role] = await h.scratch.owner<{ id: string }[]>`
          insert into sineobex.roles (team_id, key, name, permissions)
          values (${teamId}, ${`field_${randomUUID().slice(0, 8)}`}, 'Demo field', ${['routes.view', 'inventory.view', 'inventory.manage']})
          returning id`;
        await h.scratch.owner`
          insert into sineobex.team_memberships (team_id, user_id, role_id) values (${teamId}, ${me.userId}, ${role!.id})`;
        return [me];
      });
      expect(await homeCounts(await bypass.scope(theirs.t.teamId, email))).toEqual({ stockAlerts: 0 });
      // Their own team has no alert open, and they are on no run of it.
      expect(await homeCounts(await bypass.scope(own.teamId, email))).toEqual({ stockAlerts: 0 });
      // Back from the run, the other team's count is theirs again, and their own team's still 0.
      const ended = await send(
        h,
        theirs.lead,
        theirs.t.teamId,
        'POST',
        `/v1/inventory/outings/${theirs.outingId}/end`,
        {
          id: randomUUID(),
        },
      );
      expect(ended.status, JSON.stringify(ended.body)).toBe(200);
      expect(await homeCounts(await bypass.scope(theirs.t.teamId, email))).toEqual({ stockAlerts: 2 });
      expect(await homeCounts(await bypass.scope(own.teamId, email))).toEqual({ stockAlerts: 0 });
    } finally {
      await bypass.end();
    }
  });
});

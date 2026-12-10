// Verification probe for I1b-fix3, check 3 (not committed): the same changes handed over twice in a
// row, twice at once on two connections, and again after a reviewer's accept. One change the chart
// holds as sent (X), one never sent (Y). Every person and value is made up. Writes a JSON summary.
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness } from './harness.ts';
import { createPatient } from './patient-fixtures.ts';
import { platformIds } from './presets-fixtures.ts';
import { call, clinician, handOver, setupTeam, visitOf, type Change, type Team } from './sync-fixtures.ts';

const OUT = process.env.TWICE_OUT ?? 'zz-ver3-twice.json';

describe('ver3: the same change handed over twice', () => {
  let h: Harness;
  let t: Team;
  let ids: Record<string, string>;
  const out: Record<string, unknown> = {};
  beforeAll(async () => {
    h = await createHarness();
    t = await setupTeam(h);
    ids = await platformIds(h, t.teamId);
  });
  afterAll(async () => {
    writeFileSync(OUT, JSON.stringify(out, null, 1));
    await h.close();
  });

  const gauze = (encounterId: string, quantity: number) => ({
    encounterId,
    itemId: ids['item.gauze']!,
    itemVersion: 1,
    quantity,
    locationId: null,
    outingId: null,
    source: 'manual',
    bundleId: null,
    bundleVersion: null,
    mapId: null,
    noteId: null,
    labResult: null,
    lot: null,
    expiry: null,
    allergyOverride: null,
  });
  const answers = (body: { results?: unknown }) =>
    ((body.results ?? []) as { changeId: string; status: string; hash?: string }[]).map((r) => [r.status, r.hash]);

  it('twice in a row, twice at once, and after an accept', async () => {
    const cara = await clinician(h, t, 'cara.ver3@example.com', 'Cara (demo)', 'attending');
    const patientId = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Linden' })).id;
    const visit = await visitOf(cara, patientId);
    const x = await cara.phone.change({ entity: 'encounter_order', op: 'create', value: gauze(visit.encounterId, 1) });
    expect((await cara.send(x)).map((r) => r.status)).toEqual(['accepted']);
    const y = await cara.phone.change({ entity: 'encounter_order', op: 'create', value: gauze(visit.encounterId, 2) });
    const both: Change[] = [x, y];
    const state = async () => {
      const items = await h.scratch.owner<{ changeId: string; status: string; hashOk: boolean }[]>`
        select change_id as "changeId", status, value_hash = any(${h.scratch.owner.array([x.valueHash, y.valueHash])}) as "hashOk"
        from sineobex.quarantine_items where change_id in ${h.scratch.owner([x.changeId, y.changeId])} order by change_id`;
      const [{ n: events }] = await h.scratch.owner<{ n: number }[]>`
        select count(*)::int as n from sineobex.audit_events
        where action = 'sync.quarantined' and details->>'changeId' in ${h.scratch.owner([x.changeId, y.changeId])}`;
      const [{ n: receipts }] = await h.scratch.owner<{ n: number }[]>`
        select count(*)::int as n from sineobex.sync_changes where change_id in ${h.scratch.owner([x.changeId, y.changeId])}`;
      const queue = await call(h, '/v1/team/quarantine', { token: t.adminToken, teamId: t.teamId });
      const queued = (queue.body as unknown as { items: { changeId: string }[] }).items
        .map((i) => i.changeId)
        .filter((id) => id === x.changeId || id === y.changeId)
        .map((id) => (id === x.changeId ? 'X' : 'Y'));
      const orders = await h.scratch.owner<{ quantity: number }[]>`
        select quantity from sineobex.encounter_orders where id in ${h.scratch.owner([x.recordId, y.recordId])} order by quantity`;
      return {
        items: items.map((i) => [i.changeId === x.changeId ? 'X' : 'Y', i.status, i.hashOk]),
        events,
        receipts,
        queued,
        chart: orders.map((o) => o.quantity),
      };
    };
    const steps: Record<string, unknown> = {};
    const removed = await call(h, `/v1/team/members/${cara.membershipId}/remove`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { reason: 'Left the program' },
    });
    steps.removed = removed.status;
    const first = await handOver(h, cara.phone, both);
    steps.first = [first.status, answers(first.body)];
    steps.afterFirst = await state();
    const second = await handOver(h, cara.phone, both);
    steps.second = [second.status, answers(second.body)];
    steps.afterSecond = await state();
    const [a, b] = await Promise.all([handOver(h, cara.phone, both), handOver(h, cara.phone, both)]);
    steps.atOnce = [
      [a.status, answers(a.body)],
      [b.status, answers(b.body)],
    ];
    steps.afterAtOnce = await state();
    const [item] = await h.scratch.owner<{ id: string }[]>`
      select id from sineobex.quarantine_items where change_id = ${y.changeId}`;
    const accept = await call(h, `/v1/team/quarantine/${item!.id}/decision`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { decision: 'accept', reason: 'Demo: checked with the team' },
    });
    steps.accept = accept.status;
    steps.afterAccept = await state();
    const fourth = await handOver(h, cara.phone, both);
    steps.afterAcceptHandOver = [fourth.status, answers(fourth.body)];
    steps.afterFourth = await state();
    steps.hashes = { x: x.valueHash, y: y.valueHash };
    out.twice = steps;
    console.log('TWICE', JSON.stringify(steps));
    expect(steps.afterFourth).toMatchObject({ queued: [] });
  }, 120_000);
});

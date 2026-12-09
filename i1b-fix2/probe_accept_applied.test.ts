// Probe (not committed): what the decide route's accept would do, without its already_applied check
// (review.ts decideQuarantine), with a handed-over change the chart holds, under its value and
// another. Run with the check taken out. Every person and value is made up.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { valueHash } from '../src/sync/canonical.ts';
import { createHarness, type Harness } from './harness.ts';
import { createPatient } from './patient-fixtures.ts';
import {
  addMember,
  call,
  FakePhone,
  handOver,
  push,
  register,
  results,
  setupTeam,
  type Change,
  type Team,
} from './sync-fixtures.ts';

describe('probe N-1: an accept of a held change the chart holds, unchecked', () => {
  let h: Harness;
  let t: Team;
  beforeAll(async () => {
    h = await createHarness();
    t = await setupTeam(h);
  });
  afterAll(() => h.close());

  it('accepts', async () => {
    const tam = await addMember(h, t, 'tam@example.com', 'Tam (demo)');
    const phone = await FakePhone.create();
    await register(h, phone, tam.token, t.teamId);
    const charted: Change[] = [];
    for (let i = 0; i < 2; i++) {
      const { id } = await createPatient(h, t.teamId, t.adminId, { usualArea: 'Demo: Elm Street underpass' });
      charted.push(
        await phone.change({
          entity: 'patient',
          recordId: id,
          op: 'set',
          field: 'usualArea',
          value: 'Demo: Oak Street lot',
          baseVersion: 1,
        }),
      );
    }
    expect(results((await push(h, phone, tam.token, t.teamId, charted)).body).map((r) => r.status)).toEqual([
      'accepted',
      'accepted',
    ]);
    const removed = await call(h, `/v1/team/members/${tam.membershipId}/remove`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { reason: 'Left the program' },
    });
    expect(removed.status).toBe(200);
    const [same, taken] = charted as [Change, Change];
    const other = { ...taken, value: 'Demo: south lot', valueHash: await valueHash('Demo: south lot') };
    await handOver(h, phone, [same, other]);
    for (const c of [same, other]) {
      const [item] = await h.scratch.owner<{ id: string }[]>`
        select id from sineobex.quarantine_items where change_id = ${c.changeId}`;
      const [mark] = await h.scratch.owner<{ n: string }[]>`select max(id)::text as n from sineobex.audit_events`;
      const [p0] = await h.scratch.owner<{ area: string; version: unknown; by: unknown }[]>`
        select usual_area as area, field_versions->'usualArea' as version, field_meta->'usualArea'->>'changeId' as by
        from sineobex.patients where id = ${c.recordId}`;
      const accepted = await call(h, `/v1/team/quarantine/${item!.id}/decision`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { decision: 'accept', reason: 'Demo: checked with the team' },
      });
      const [p1] = await h.scratch.owner<{ area: string; version: unknown; by: unknown }[]>`
        select usual_area as area, field_versions->'usualArea' as version, field_meta->'usualArea'->>'changeId' as by
        from sineobex.patients where id = ${c.recordId}`;
      const events = await h.scratch.owner<{ action: string }[]>`
        select action from sineobex.audit_events where id > ${mark!.n}::bigint order by id`;
      const [item1] = await h.scratch.owner<{ status: string }[]>`
        select status from sineobex.quarantine_items where id = ${item!.id}`;
      const [receipt] = await h.scratch.owner<{ status: string; hash: string }[]>`
        select status, value_hash as hash from sineobex.sync_changes where change_id = ${c.changeId}`;
      const reviews = await h.scratch.owner<{ n: number }[]>`
        select count(*)::int as n from sineobex.field_reviews where patient_id = ${c.recordId}`;
      console.log(
        'PROBE',
        c === same ? 'same' : 'other',
        accepted.status,
        JSON.stringify(accepted.body),
        '| chart before',
        JSON.stringify({ ...p0, by: p0!.by === c.changeId }),
        'after',
        JSON.stringify({ ...p1, by: p1!.by === c.changeId }),
        '| events',
        JSON.stringify(events.map((e) => e.action)),
        '| item',
        item1!.status,
        '| receipt',
        receipt!.status,
        receipt!.hash === same.valueHash || receipt!.hash === taken.valueHash ? 'the push’s hash' : 'another hash',
        '| field reviews',
        reviews[0]!.n,
      );
    }
  });
});

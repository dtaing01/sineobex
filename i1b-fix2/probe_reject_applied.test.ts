// Probe for review finding N-1's question (not committed): what the decide route's reject does with a
// held change the chart already holds, and whether its sender is told it wasn't applied. Copied into
// services/api/test/ to run, then removed. Every person and alert is made up.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
  type Team,
} from './sync-fixtures.ts';

describe('probe N-1: a reject of a held change the chart holds', () => {
  let h: Harness;
  let t: Team;
  beforeAll(async () => {
    h = await createHarness();
    t = await setupTeam(h);
  });
  afterAll(() => h.close());

  it('rejects it and tells its sender it was not applied, though the chart holds it', async () => {
    const pia = await addMember(h, t, 'pia@example.com', 'Pia (demo)');
    const phone = await FakePhone.create();
    await register(h, phone, pia.token, t.teamId);
    const { id: patientId } = await createPatient(h, t.teamId, t.adminId, {});
    const created = await phone.change({
      entity: 'patient_alert',
      op: 'create',
      value: { patientId, kind: 'safety', text: 'Demo: ask before any exam', sensitive: false },
    });
    const ended = await phone.change({
      entity: 'patient_alert',
      recordId: created.recordId,
      op: 'set',
      field: 'ended',
      value: { reason: 'Demo: moved indoors last week' },
    });
    const pushed = results((await push(h, phone, pia.token, t.teamId, [created, ended])).body);
    console.log('PROBE push', JSON.stringify(pushed.map((r) => [r.status, r.serverVersion])));
    expect(pushed.map((r) => r.status)).toEqual(['accepted', 'accepted']);

    const removed = await call(h, `/v1/team/members/${pia.membershipId}/remove`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { reason: 'Left the program' },
    });
    expect(removed.status).toBe(200);
    const handed = await handOver(h, phone, [created, ended]);
    console.log('PROBE hand-over', handed.status, JSON.stringify(handed.body.results));

    for (const c of [created, ended]) {
      const [item] = await h.scratch.owner<{ id: string }[]>`
        select id from sineobex.quarantine_items where change_id = ${c.changeId}`;
      const accept = await call(h, `/v1/team/quarantine/${item!.id}/decision`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { decision: 'accept', reason: 'Demo: checked with the team' },
      });
      console.log('PROBE accept', c.op, accept.status, accept.body.error?.code);
      const reject = await call(h, `/v1/team/quarantine/${item!.id}/decision`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { decision: 'reject', reason: 'Demo: already on the chart' },
      });
      console.log('PROBE reject', c.op, reject.status, JSON.stringify(reject.body));
      const [held] = await h.scratch.owner<{ status: string; reason: string | null }[]>`
        select status, decision_reason as reason from sineobex.quarantine_items where id = ${item!.id}`;
      console.log('PROBE item after reject', c.op, JSON.stringify(held));
      const events = await h.scratch.owner<{ action: string }[]>`
        select action from sineobex.audit_events where details->>'itemId' = ${item!.id} order by id`;
      console.log('PROBE item events', c.op, JSON.stringify(events.map((e) => e.action)));
    }
    const [alertRow] = await h.scratch.owner<{ status: string; endReason: string | null; version: number }[]>`
      select status, end_reason as "endReason", version from sineobex.patient_alerts where id = ${created.recordId}`;
    console.log('PROBE the chart holds', JSON.stringify(alertRow));
    const notices = await h.scratch.owner<
      { kind: string; entity: string; recordId: string; patientId: string | null }[]
    >`
      select kind, entity, record_id as "recordId", patient_id as "patientId" from sineobex.user_notices
      where team_id = ${t.teamId} and user_id = ${pia.id} order by created_at`;
    console.log(
      'PROBE notices written to the sender',
      JSON.stringify(
        notices.map((n) => ({
          kind: n.kind,
          entity: n.entity,
          isTheAlert: n.recordId === created.recordId,
          isThePatient: n.patientId === patientId,
        })),
      ),
    );

    // Restored by an invite: the notice is theirs to read.
    const back = await addMember(h, t, 'pia@example.com', 'Pia (demo)');
    const listed = await call(h, '/v1/team/notices', { token: back.token, teamId: t.teamId });
    console.log(
      'PROBE notices listed after restore',
      listed.status,
      JSON.stringify(
        (listed.body as unknown as { kind: string; recordId: string }[]).map((n) => ({
          kind: n.kind,
          isTheAlert: n.recordId === created.recordId,
        })),
      ),
    );
  });
});

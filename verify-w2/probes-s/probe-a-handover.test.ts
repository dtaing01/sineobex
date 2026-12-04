// Review A probe (not for commit): a hand-over of a change ID the server already holds for review,
// under another value, is answered "quarantined" naming the hash the phone sent now, not the hash of
// what the server holds. The phone counts it handed over (uploadToQuarantine: kept && hash matches)
// and the removal's wipe deletes the only copy of its value.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness } from './harness.ts';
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

describe('probe A: a hand-over under an ID held for this phone under another value', () => {
  let h: Harness;
  let t: Team;

  beforeAll(async () => {
    h = await createHarness();
    t = await setupTeam(h);
  });
  afterAll(() => h.close());

  it('answers with the hash of what the server holds, not the hash the phone sent now', async () => {
    const member = await addMember(
      h,
      t,
      'rue@example.com',
      'Rue (demo)',
      'community_health_worker',
      'chw',
    );
    const phone = await FakePhone.create();
    await register(h, phone, member.token, t.teamId);
    // Held at push: a community health worker can't chart a visit.
    const first = await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'non_medical' } });
    const pushed = await push(h, phone, member.token, t.teamId, [first]);
    expect(results(pushed.body)[0]).toMatchObject({
      status: 'rejected',
      quarantined: true,
      hash: first.valueHash,
    });
    // The person is removed while the phone still holds the change, now under another value (plan
    // risk 16's premise: the server holds something else under the change's ID).
    const removed = await call(h, `/v1/team/members/${member.membershipId}/remove`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { reason: 'Left the program' },
    });
    expect(removed.status).toBe(200);
    const sentNow = {
      ...(await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } })),
      changeId: first.changeId,
      recordId: first.recordId,
    };
    expect(sentNow.valueHash).not.toBe(first.valueHash);
    const handed = await handOver(h, phone, [sentNow]);
    expect(handed.status).toBe(200);
    const stored = await h.scratch.owner<{ valueHash: string; value: unknown }[]>`
      select value_hash as "valueHash", value from sineobex.quarantine_items where change_id = ${first.changeId}`;
    expect(stored.map((s) => s.valueHash)).toEqual([first.valueHash]);
    // D147: the answer names the server's hash of what it holds. Here it names the phone's.
    expect(handed.body.results).toEqual([
      { changeId: first.changeId, status: 'quarantined', hash: first.valueHash },
    ]);
  });

  it('an activity log entry the server took under another value is not "recorded" on the phone’s hash', async () => {
    const member = await addMember(h, t, 'sol@example.com', 'Sol (demo)', 'community_health_worker', 'chw');
    const phone = await FakePhone.create();
    await register(h, phone, member.token, t.teamId);
    const first = await phone.change({ entity: 'audit', op: 'append', value: { action: 'note.viewed' } });
    const pushed = await push(h, phone, member.token, t.teamId, [first]);
    expect(results(pushed.body)[0]).toMatchObject({ status: 'accepted', hash: first.valueHash });
    const removed = await call(h, `/v1/team/members/${member.membershipId}/remove`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { reason: 'Left the program' },
    });
    expect(removed.status).toBe(200);
    // The same ID, another value: the phone's sync fault under plan risk 16's premise.
    const sentNow = {
      ...(await phone.change({ entity: 'audit', op: 'append', value: { action: 'patient.viewed' } })),
      changeId: first.changeId,
    };
    expect(sentNow.valueHash).not.toBe(first.valueHash);
    const handed = await handOver(h, phone, [sentNow]);
    expect(handed.status).toBe(200);
    const stored = await h.scratch.owner<{ action: string }[]>`
      select action from sineobex.audit_events where details->>'changeId' = ${first.changeId}`;
    expect(stored.map((s) => s.action)).toEqual(['note.viewed']);
    // D147: "recorded" may name only the hash of what the chain holds (or the answer is a refusal).
    expect(handed.body.results[0].hash ?? null).not.toBe(sentNow.valueHash);
  });
});

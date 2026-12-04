// Review A probe (not for commit), for I0-held's open question 5: the receipt check compares the
// value hash only. Under plan risk 16's premise (the server holds another change under a change ID),
// a change to another record carrying the same value is answered from that receipt with a hash the
// phone did send, so the phone confirms and deletes a change the server never applied.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness } from './harness.ts';
import { addMember, FakePhone, push, register, results, setupTeam, type Team } from './sync-fixtures.ts';

describe('probe A: a receipt for another record answers a change with the same value', () => {
  let h: Harness;
  let t: Team;

  beforeAll(async () => {
    h = await createHarness();
    t = await setupTeam(h);
  });
  afterAll(() => h.close());

  it('does not answer from a receipt whose record or field differs from the change sent', async () => {
    const member = await addMember(h, t, 'wren@example.com', 'Wren (demo)');
    const phone = await FakePhone.create();
    await register(h, phone, member.token, t.teamId);
    const a = await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
    const b = await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
    const created = await push(h, phone, member.token, t.teamId, [a, b]);
    expect(results(created.body).map((r) => r.status)).toEqual(['accepted', 'accepted']);
    const onA = await phone.change({
      entity: 'encounter',
      recordId: a.recordId,
      op: 'set',
      field: 'summary',
      value: 'Demo: seen at the shelter door',
      baseVersion: 1,
    });
    expect(results((await push(h, phone, member.token, t.teamId, [onA])).body)[0]).toMatchObject({
      status: 'accepted',
      hash: onA.valueHash,
    });
    // The same value for the other visit, under the first change's ID (the premise).
    const onB = {
      ...(await phone.change({
        entity: 'encounter',
        recordId: b.recordId,
        op: 'set',
        field: 'summary',
        value: 'Demo: seen at the shelter door',
        baseVersion: 1,
      })),
      changeId: onA.changeId,
    };
    expect(onB.valueHash).toBe(onA.valueHash);
    const answered = results((await push(h, phone, member.token, t.teamId, [onB])).body)[0];
    const stored = await h.scratch.owner<{ id: string; summary: string | null }[]>`
      select id, summary from sineobex.encounters where id in (${a.recordId}, ${b.recordId})`;
    const summaryOf = (id: string) => stored.find((r) => r.id === id)?.summary ?? null;
    expect(summaryOf(a.recordId)).toBe('Demo: seen at the shelter door');
    expect(summaryOf(b.recordId)).toBeNull();
    // The phone confirms on `accepted` naming its own hash: here it would delete the change to B.
    expect(answered).not.toMatchObject({ status: 'accepted', hash: onB.valueHash });
  });
});

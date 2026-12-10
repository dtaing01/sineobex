// I1b-fix3's probe of the brief's two tries (not committed): routes by which a change the chart
// holds as sent might still reach the review queue after R1.
//   1. A push racing the hand-over, both ways round, each forced with locks held from another
//      session: (a) the push holds the change's lock and the hand-over waits on it; (b) the hand-over
//      holds it and the push waits on it.
//   2. A hand-over whose answer is lost, then a re-invite and a push of the same changes, then a
//      reviewer's decision and a second removal and hand-over.
// Every person and value is made up. Writes a JSON summary.
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness } from './harness.ts';
import { createPatient } from './patient-fixtures.ts';
import { platformIds } from './presets-fixtures.ts';
import {
  addMember,
  call,
  clinician,
  handOver,
  push,
  setupTeam,
  visitOf,
  type Change,
  type Clinician,
  type Team,
} from './sync-fixtures.ts';

const OUT = process.env.STAYS_OUT ?? 'f1-stays-api.json';

describe('F1: routes back into the queue after R1', () => {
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

  const gauze = (encounterId: string, quantity = 1) => ({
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

  /** A transaction on its own connection, held open until released. */
  const hold = (what: (sql: typeof h.scratch.owner) => Promise<unknown>) => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let ready!: () => void;
    const isReady = new Promise<void>((r) => (ready = r));
    const done = h.scratch.owner.begin(async (sql) => {
      await what(sql as unknown as typeof h.scratch.owner);
      ready();
      await gate;
    });
    return {
      ready: isReady,
      release: async () => {
        release();
        await done;
      },
    };
  };
  const chainLock = (sql: typeof h.scratch.owner) =>
    sql`select pg_advisory_xact_lock(hashtextextended('sineobex.audit:' || ${t.teamId}::uuid::text, 0))`;
  const idLock = (sql: typeof h.scratch.owner, changeId: string) =>
    sql`select pg_advisory_xact_lock(hashtextextended(${changeId}, 0))`;

  /** Backends of this database waiting on a lock, once at least [n] are, or after 10 s. */
  const waiting = async (n: number) => {
    let rows: { query: string; event: string }[] = [];
    for (let k = 0; k < 200; k++) {
      rows = await h.scratch.owner<{ query: string; event: string }[]>`
        select left(regexp_replace(query, '\s+', ' ', 'g'), 90) as query, wait_event as event
        from pg_stat_activity where datname = current_database() and wait_event_type = 'Lock'
        order by pid`;
      if (rows.length >= n) return rows;
      await new Promise((r) => setTimeout(r, 50));
    }
    return rows;
  };
  /** Who holds and who waits on a change ID's advisory lock. */
  const holders = async (changeId: string) =>
    (
      await h.scratch.owner<{ granted: boolean; query: string }[]>`
        select l.granted, left(regexp_replace(a.query, '\s+', ' ', 'g'), 90) as query
        from pg_locks l join pg_stat_activity a on a.pid = l.pid
        where l.locktype = 'advisory' and l.objsubid = 1
          and l.database = (select oid from pg_database where datname = current_database())
          and l.classid::bigint = ((hashtextextended(${changeId}, 0) >> 32) & 4294967295)
          and l.objid::bigint = (hashtextextended(${changeId}, 0) & 4294967295)
        order by l.granted desc`
    ).map((r) => [r.granted ? 'holds' : 'waits', r.query]);

  const remove = (c: Clinician) =>
    call(h, `/v1/team/members/${c.membershipId}/remove`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { reason: 'Left the program' },
    });
  const answers = (body: { results?: unknown }) =>
    ((body.results ?? []) as { changeId: string; status: string; hash?: string; details?: unknown }[]).map(
      (r) => ({ changeId: r.changeId, status: r.status, hash: r.hash, details: r.details }),
    );
  /** What the server holds of [c]: its receipt, its held item, the queue's listing and the chart. */
  const state = async (c: Change) => {
    const [receipt] = await h.scratch.owner<
      { status: string; valueHash: string; userId: string; deviceId: string }[]
    >`select status, value_hash as "valueHash", user_id as "userId", device_id as "deviceId"
      from sineobex.sync_changes where change_id = ${c.changeId}`;
    const items = await h.scratch.owner<{ status: string; valueHash: string; reason: string }[]>`
      select status, value_hash as "valueHash", reason from sineobex.quarantine_items where change_id = ${c.changeId}`;
    const [order] = await h.scratch.owner<{ quantity: number }[]>`
      select quantity from sineobex.encounter_orders where id = ${c.recordId}`;
    const queue = await call(h, '/v1/team/quarantine', { token: t.adminToken, teamId: t.teamId });
    const queued = (queue.body as unknown as { items: { changeId: string }[] }).items.some(
      (x) => x.changeId === c.changeId,
    );
    const quarantinedEvents = Number(
      (
        await h.scratch.owner<{ n: number }[]>`
          select count(*)::int as n from sineobex.audit_events
          where action = 'sync.quarantined' and details->>'changeId' = ${c.changeId}`
      )[0]!.n,
    );
    return {
      receipt: receipt
        ? [receipt.status, receipt.valueHash === c.valueHash ? 'its hash' : 'another hash', receipt.deviceId]
        : null,
      items: items.map((i) => [i.status, i.reason, i.valueHash === c.valueHash ? 'its hash' : 'another hash']),
      queued,
      quarantinedEvents,
      inChart: order ? order.quantity : null,
    };
  };

  it('1a: the push holds the change’s lock while the removal commits; the hand-over waits on it', async () => {
    const cara = await clinician(h, t, 'cara@example.com', 'Cara (demo)', 'attending');
    const patientId = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Rowan' })).id;
    const visit = await visitOf(cara, patientId);
    const x = await cara.phone.change({ entity: 'encounter_order', op: 'create', value: gauze(visit.encounterId) });
    const steps: Record<string, unknown> = {};
    // The audit chain's lock, held: the removal waits on it at its event, uncommitted.
    const chain = hold(chainLock);
    await chain.ready;
    const removing = remove(cara);
    steps.removalWaits = await waiting(1);
    // The push signs in while the removal is uncommitted, takes the change's lock and waits for the
    // chain behind the removal.
    const pushing = push(h, cara.phone, cara.token, t.teamId, [x]);
    steps.pushWaits = await waiting(2);
    // The visit's row, held: once the push has the chain, its order waits on it, the change's lock
    // still held.
    const row = hold((sql) => sql`select id from sineobex.encounters where id = ${visit.encounterId} for update`);
    await row.ready;
    await chain.release();
    const removed = await removing;
    steps.removed = removed.status;
    steps.pushWaitsOnRow = await waiting(1);
    const handing = handOver(h, cara.phone, [x]);
    steps.bothWait = await waiting(2);
    steps.changeLock = await holders(x.changeId);
    await row.release();
    const [pushed, handed] = await Promise.all([pushing, handing]);
    steps.push = [pushed.status, answers(pushed.body)];
    steps.handOver = [handed.status, answers(handed.body)];
    steps.after = await state(x);
    out.try1a = steps;
    console.log('TRY 1a', JSON.stringify(steps));
    expect(steps.after).toMatchObject({ items: [], queued: false });
  }, 120_000);

  it('1b: the hand-over holds the change’s lock; the push, signed in before the removal, waits on it', async () => {
    const dee = await clinician(h, t, 'dee@example.com', 'Dee (demo)', 'attending');
    const patientId = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Alder' })).id;
    const visit = await visitOf(dee, patientId);
    // An activity log entry already taken: sent again, its receipt answers it with no chain lock.
    const w = await dee.phone.change({ entity: 'audit', op: 'append', value: { action: 'note.viewed' } });
    expect((await dee.send(w)).map((r) => r.status)).toEqual(['accepted']);
    const x = await dee.phone.change({ entity: 'encounter_order', op: 'create', value: gauze(visit.encounterId) });
    const steps: Record<string, unknown> = {};
    // The entry's lock, held: the push signs in and waits on it, before the order.
    const wLock = hold((sql) => idLock(sql, w.changeId));
    await wLock.ready;
    const pushing = push(h, dee.phone, dee.token, t.teamId, [w, x]);
    steps.pushWaitsOnEntry = await waiting(1);
    const removed = await remove(dee);
    steps.removed = removed.status;
    // The chain, held: the hand-over waits on it at its event, the order held and its lock taken.
    const chain = hold(chainLock);
    await chain.ready;
    const handing = handOver(h, dee.phone, [x]);
    steps.handOverWaits = await waiting(2);
    await wLock.release();
    steps.bothWait = await waiting(2);
    steps.changeLock = await holders(x.changeId);
    await chain.release();
    const [pushed, handed] = await Promise.all([pushing, handing]);
    steps.push = [pushed.status, answers(pushed.body)];
    steps.handOver = [handed.status, answers(handed.body)];
    steps.after = await state(x);
    out.try1b = steps;
    console.log('TRY 1b', JSON.stringify(steps));
    expect(steps.after).toMatchObject({ inChart: null });
  }, 120_000);

  it('2: a hand-over’s answer lost, a re-invite and a push; a decision, a second removal and hand-over', async () => {
    const eve = await clinician(h, t, 'eve@example.com', 'Eve (demo)', 'attending');
    const patientId = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Hazel' })).id;
    const visit = await visitOf(eve, patientId);
    // Taken at push, its answer lost.
    const taken = await eve.phone.change({ entity: 'encounter_order', op: 'create', value: gauze(visit.encounterId) });
    expect((await eve.send(taken)).map((r) => r.status)).toEqual(['accepted']);
    // Never sent before the removal: one a reviewer will accept, one they will reject.
    const toAccept = await eve.phone.change({
      entity: 'encounter_order',
      op: 'create',
      value: gauze(visit.encounterId, 2),
    });
    const toReject = await eve.phone.change({
      entity: 'encounter_order',
      op: 'create',
      value: gauze(visit.encounterId, 3),
    });
    const all = [taken, toAccept, toReject];
    const steps: Record<string, unknown> = {};
    const snapshot = async () =>
      Object.fromEntries(
        await Promise.all(all.map(async (c, i) => [['taken', 'toAccept', 'toReject'][i], await state(c)])),
      );
    expect((await remove(eve)).status).toBe(200);
    const first = await handOver(h, eve.phone, all);
    steps.firstHandOver = [first.status, answers(first.body).map((a) => a.status)];
    steps.afterFirstHandOver = await snapshot();
    // The answer never reached the phone: it still holds all three. Invited back, it pushes them.
    const back = await addMember(h, t, 'eve@example.com', 'Eve (demo)', 'healthcare_staff', 'attending');
    const again = await push(h, eve.phone, back.token, t.teamId, all);
    steps.pushAfterReinvite = [again.status, answers(again.body)];
    steps.afterPush = await snapshot();
    // A reviewer decides the two held ones.
    const items = await h.scratch.owner<{ id: string; changeId: string }[]>`
      select id, change_id as "changeId" from sineobex.quarantine_items where team_id = ${t.teamId}
      and change_id in ${h.scratch.owner([toAccept.changeId, toReject.changeId])}`;
    const decide = (changeId: string, decision: 'accept' | 'reject') =>
      call(h, `/v1/team/quarantine/${items.find((i) => i.changeId === changeId)!.id}/decision`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { decision, reason: 'Demo: checked with the team' },
      });
    steps.decisions = [(await decide(toAccept.changeId, 'accept')).status, (await decide(toReject.changeId, 'reject')).status];
    steps.afterDecisions = await snapshot();
    // The phone pushes them again, then its person is removed again and it hands them over again.
    const third = await push(h, eve.phone, back.token, t.teamId, all);
    steps.pushAfterDecisions = [third.status, answers(third.body)];
    const membership = await h.scratch.owner<{ id: string }[]>`
      select id from sineobex.team_memberships where team_id = ${t.teamId} and user_id = ${eve.id} and status = 'active'`;
    const removedAgain = await call(h, `/v1/team/members/${membership[0]!.id}/remove`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { reason: 'Left the program' },
    });
    steps.removedAgain = removedAgain.status;
    const second = await handOver(h, eve.phone, all);
    steps.secondHandOver = [second.status, answers(second.body)];
    steps.afterSecondHandOver = await snapshot();
    out.try2 = steps;
    console.log('TRY 2', JSON.stringify(steps));
    // No change the chart holds as sent sits in the queue.
    for (const s of Object.values(steps.afterSecondHandOver as Record<string, { inChart: unknown; queued: boolean }>)) {
      expect(s.inChart !== null && s.queued).toBe(false);
    }
  }, 120_000);
});

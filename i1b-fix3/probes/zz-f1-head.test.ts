// I1b-fix3's probe of review finding F1 at the unit's head (not committed), from I1b-fix2's
// verification probe (verify-i1b-fix2/probes/zz-ver-n1-kinds.test.ts). A handed-over change the
// chart already holds, for an order, an alert's end, a flag change, a visit's field and a Complete,
// each once under its own value and once under another under its ID (PL-36's fault). Records what
// the hand-over answers, what is held, what the queue lists, and what a reject of each held item
// tells its sender. Every person and value is made up. Writes a JSON summary.
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { valueHash } from '../src/sync/canonical.ts';
import { createHarness, type Harness } from './harness.ts';
import { createPatient } from './patient-fixtures.ts';
import { platformIds } from './presets-fixtures.ts';
import {
  addMember,
  call,
  clinician,
  handOver,
  setupTeam,
  finishNote,
  noteOn,
  TEST_NOTE_TYPES,
  visitOf,
  type Change,
  type Clinician,
  type Team,
} from './sync-fixtures.ts';

const OUT = process.env.F1_OUT ?? 'f1-head-api.json';
type Kind = 'order' | 'alertEnd' | 'flag' | 'visitField' | 'complete';
const KINDS: Kind[] = ['order', 'alertEnd', 'flag', 'visitField', 'complete'];
type Variant = 'same' | 'other';

describe('F1 at the head, by kind', () => {
  let h: Harness;
  let t: Team;
  let ids: Record<string, string>;
  let ana: Clinician;
  const problems: string[] = [];
  const check = (cond: boolean, what: string) => {
    if (!cond) problems.push(what);
  };
  beforeAll(async () => {
    h = await createHarness();
    t = await setupTeam(h);
    ids = await platformIds(h, t.teamId);
    ana = await clinician(h, t, 'ana@example.com', 'Ana (demo)', 'attending');
  });
  afterAll(() => h.close());

  const count = async (table: string, where = 'true') =>
    Number((await h.scratch.owner.unsafe(`select count(*)::int as n from sineobex.${table} where ${where}`))[0]!.n);

  /** The record as the chart holds it, without its bookkeeping times. */
  const chartOf = async (kind: Kind, recordId: string, noteId?: string) => {
    switch (kind) {
      case 'order':
        return (
          await h.scratch.owner`
            select quantity, voided_at is not null as voided, version from sineobex.encounter_orders where id = ${recordId}`
        )[0];
      case 'alertEnd':
        return (
          await h.scratch.owner`
            select status, end_reason as "endReason", version from sineobex.patient_alerts where id = ${recordId}`
        )[0];
      case 'flag':
        return (
          await h.scratch.owner`
            select action, reason, status, version from sineobex.patient_flag_changes where id = ${recordId}`
        )[0];
      case 'visitField':
        return (
          await h.scratch.owner`
            select location_text as "locationText", field_versions->'locationText' as version
            from sineobex.encounters where id = ${recordId}`
        )[0];
      case 'complete':
        return (await h.scratch.owner`select status from sineobex.encounter_notes where id = ${noteId!}`)[0];
    }
  };

  it('what the hand-over answers and holds, and what a reject tells the sender, by kind', async () => {
    const made: {
      kind: Kind;
      variant: Variant;
      change: Change;
      handed: Change;
      patientId: string;
      noteId?: string;
    }[] = [];
    let i = 0;
    for (const kind of KINDS) {
      for (const variant of ['same', 'other'] as Variant[]) {
        const patientId = (await createPatient(h, t.teamId, t.adminId, { preferredName: `Demo P${++i}` })).id;
        let change: Change;
        let other: unknown;
        let noteId: string | undefined;
        let pushedAlready = false;
        switch (kind) {
          case 'order': {
            const visit = await visitOf(ana, patientId);
            const value = {
              encounterId: visit.encounterId,
              itemId: ids['item.gauze']!,
              itemVersion: 1,
              quantity: 1,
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
            };
            change = await ana.phone.change({ entity: 'encounter_order', op: 'create', value });
            other = { ...value, quantity: 2 };
            break;
          }
          case 'alertEnd': {
            const alert = await ana.phone.change({
              entity: 'patient_alert',
              op: 'create',
              value: { patientId, kind: 'safety', text: 'Demo: ask before any exam', sensitive: false },
            });
            expect((await ana.send(alert)).map((r) => r.status)).toEqual(['accepted']);
            change = await ana.phone.change({
              entity: 'patient_alert',
              recordId: alert.recordId,
              op: 'set',
              field: 'ended',
              value: { reason: 'Demo: moved indoors last week' },
            });
            other = { reason: 'Demo: another reason' };
            break;
          }
          case 'flag': {
            const value = { patientId, flagId: ids['flag.high']!, action: 'set', reason: 'Demo: seen unwell twice' };
            change = await ana.phone.change({ entity: 'patient_flag_change', op: 'create', value });
            other = { ...value, reason: 'Demo: another reason' };
            break;
          }
          case 'visitField': {
            const visit = await visitOf(ana, patientId);
            change = await ana.phone.change({
              entity: 'encounter',
              recordId: visit.encounterId,
              op: 'set',
              field: 'locationText',
              value: 'Demo: by the river',
              baseVersion: 0,
            });
            other = 'Demo: under the bridge';
            break;
          }
          case 'complete': {
            const visit = await visitOf(ana, patientId);
            const note = await noteOn(ana, visit, TEST_NOTE_TYPES[0]!, { 'care.plan': 'Demo: dressing changed' });
            change = await finishNote(ana, note, 'complete', 'completed');
            pushedAlready = true;
            noteId = note.noteId;
            other = { ...(change.value as Record<string, unknown>), statementVersion: 'complete-2026-10' };
            break;
          }
        }
        if (!pushedAlready) {
          const pushed = await ana.send(change);
          check(pushed[0]?.status === 'accepted', `${kind}/${variant}: push ${JSON.stringify(pushed)}`);
        }
        const handed =
          variant === 'same' ? change : { ...change, value: other, valueHash: await valueHash(other) };
        made.push({ kind, variant, change, handed, patientId, noteId });
      }
    }
    const before: Record<string, unknown> = {};
    for (const m of made) before[`${m.kind}/${m.variant}`] = await chartOf(m.kind, m.change.recordId, m.noteId);

    const removed = await call(h, `/v1/team/members/${ana.membershipId}/remove`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { reason: 'Left the program' },
    });
    expect(removed.status).toBe(200);
    const eventsBefore = await count('audit_events');
    const handedOver = await handOver(
      h,
      ana.phone,
      made.map((m) => m.handed),
    );
    expect(handedOver.status, JSON.stringify(handedOver.body)).toBe(200);
    const handResults = handedOver.body.results as { changeId: string; status: string; hash: string }[];
    const handEvents = await h.scratch.owner<{ action: string; changeId: string | null }[]>`
      select action, details->>'changeId' as "changeId" from sineobex.audit_events order by id offset ${eventsBefore}`;
    const queue = await call(h, `/v1/team/quarantine?${new URLSearchParams({ userId: ana.id })}`, {
      token: t.adminToken,
      teamId: t.teamId,
    });
    expect(queue.status).toBe(200);
    const queued = (queue.body as unknown as { items: { changeId: string }[] }).items.map((x) => x.changeId);

    const cells: Record<string, unknown>[] = [];
    for (const [n, m] of made.entries()) {
      const label = `${m.kind}/${m.variant}`;
      const cell: Record<string, unknown> = { label, kind: m.kind, variant: m.variant };
      cell.handOver = [
        handResults[n]?.status,
        handResults[n]?.hash === m.handed.valueHash ? 'its own hash' : 'another hash',
        handResults[n]?.hash === m.change.valueHash ? 'the stored hash' : 'not the stored hash',
      ];
      cell.events = handEvents.filter((e) => e.changeId === m.change.changeId).map((e) => e.action);
      cell.queued = queued.includes(m.change.changeId);
      const [item] = await h.scratch.owner<{ id: string; reason: string; status: string }[]>`
        select id, reason, status from sineobex.quarantine_items where change_id = ${m.change.changeId}`;
      cell.item = item ? [item.reason, item.status] : null;
      if (m.variant === 'same') {
        check(handResults[n]?.status === 'recorded', `${label}: answered ${handResults[n]?.status}`);
        check(handResults[n]?.hash === m.change.valueHash, `${label}: answer names another hash`);
        check(!item, `${label}: held`);
        check((cell.events as string[]).length === 0, `${label}: events ${JSON.stringify(cell.events)}`);
        check(!cell.queued, `${label}: queued`);
      } else {
        check(handResults[n]?.status === 'quarantined', `${label}: answered ${handResults[n]?.status}`);
        check(handResults[n]?.hash === m.handed.valueHash, `${label}: held answer names another hash`);
        check(!!item, `${label}: not held`);
        check(
          JSON.stringify(cell.events) === JSON.stringify(['sync.quarantined']),
          `${label}: events ${JSON.stringify(cell.events)}`,
        );
        check(cell.queued === true, `${label}: not queued`);
      }
      if (!item) {
        cell.reject = 'no item to reject';
      } else {
        const decide = (decision: 'accept' | 'reject') =>
          call(h, `/v1/team/quarantine/${item.id}/decision`, {
            method: 'POST',
            token: t.adminToken,
            teamId: t.teamId,
            json: { decision, reason: 'Demo: checked with the team' },
          });
        const accepts: unknown[] = [];
        for (let k = 0; k < 2; k++) {
          const events = await count('audit_events');
          const notices = await count('user_notices');
          const r = await decide('accept');
          accepts.push([r.status, r.body.error?.code]);
          check(r.status === 409 && r.body.error?.code === 'already_applied', `${label}: accept ${k} ${r.status}`);
          check((await count('audit_events')) === events, `${label}: accept ${k} wrote an event`);
          check((await count('user_notices')) === notices, `${label}: accept ${k} wrote a notice`);
        }
        cell.accepts = accepts;
        const events = await count('audit_events');
        const r = await decide('reject');
        cell.reject = r.status;
        const after = await h.scratch.owner<{ action: string }[]>`
          select action from sineobex.audit_events order by id offset ${events}`;
        cell.rejectEvents = after.map((e) => e.action);
        const [decided] = await h.scratch.owner<{ status: string }[]>`
          select status from sineobex.quarantine_items where id = ${item.id}`;
        cell.itemAfter = decided?.status;
      }
      cell.chartUnchanged =
        JSON.stringify(await chartOf(m.kind, m.change.recordId, m.noteId)) === JSON.stringify(before[label]);
      check(cell.chartUnchanged === true, `${label}: chart changed`);
      cells.push(cell);
    }
    const notices = await h.scratch.owner<
      { kind: string; entity: string; recordId: string; patientId: string | null; noteId: string | null }[]
    >`
      select kind, entity, record_id as "recordId", patient_id as "patientId", note_id as "noteId"
      from sineobex.user_notices where team_id = ${t.teamId} and user_id = ${ana.id} order by created_at, id`;
    for (const cell of cells) {
      const m = made.find((x) => `${x.kind}/${x.variant}` === cell.label)!;
      cell.notices = notices
        .filter((x) => x.recordId === m.change.recordId || (m.noteId && x.noteId === m.noteId))
        .map((x) => [x.kind, x.entity, x.patientId === m.patientId]);
      cell.chart = await chartOf(m.kind, m.change.recordId, m.noteId);
      // The finding's claim: the chart holds this very change, so no not-applied notice is true.
      check(
        m.variant !== 'same' || (cell.notices as unknown[]).length === 0,
        `${cell.label as string}: the chart holds it, yet its sender is told ${JSON.stringify(cell.notices)}`,
      );
    }
    // Restored by an invite: what the sender's notices list holds.
    const back = await addMember(h, t, 'ana@example.com', 'Ana (demo)', 'healthcare_staff', 'attending');
    const listed = await call(h, '/v1/team/notices', { token: back.token, teamId: t.teamId });
    const listedKinds = (listed.body as unknown as { kind: string; recordId: string; noteId?: string }[]).map((x) => {
      const m = made.find((y) => y.change.recordId === x.recordId || (y.noteId && y.noteId === x.noteId));
      return [x.kind, m ? `${m.kind}/${m.variant}` : 'other'];
    });
    writeFileSync(OUT, JSON.stringify({ cells, listed: [listed.status, listedKinds] }, null, 1));
    console.log('F1 PROBLEMS', JSON.stringify(problems));
    console.log('F1 LISTED', JSON.stringify(listedKinds));
    for (const c of cells) console.log('F1 CELL', JSON.stringify(c));
    expect(problems).toEqual([]);
  });
});

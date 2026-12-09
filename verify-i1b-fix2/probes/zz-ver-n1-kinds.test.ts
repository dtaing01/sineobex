// Verification probe for I1b-fix2's N-1 (not committed): a handed-over change the chart already
// holds, for an order, an alert's end, a flag change and a visit's field, each once under its own
// value and once under another under its ID (PL-36's fault). Both accepts answer 409 already_applied,
// writing nothing and leaving the item pending; a reject then decides it. Records what the reject
// tells the sender for each kind while the chart holds the change, and what a restored sender lists.
// Every person and value is made up. Writes a JSON summary for the test server's twin.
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
  signoffOf,
  TEST_NOTE_TYPES,
  visitOf,
  type Change,
  type Clinician,
  type Team,
} from './sync-fixtures.ts';

const OUT = process.env.N1_OUT ?? 'n1-api-kinds.json';
type Kind = 'order' | 'alertEnd' | 'flag' | 'visitField';
const KINDS: Kind[] = ['order', 'alertEnd', 'flag', 'visitField'];
type Variant = 'same' | 'other';

describe('ver N-1 by kind', () => {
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
  const chartOf = async (kind: Kind, recordId: string) => {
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
    }
  };

  it('accept answers already_applied twice; reject decides; what the sender is told', async () => {
    const patients: Record<string, string> = {};
    const made: { kind: Kind; variant: Variant; change: Change; handed: Change; patientId: string }[] = [];
    let i = 0;
    for (const kind of KINDS) {
      for (const variant of ['same', 'other'] as Variant[]) {
        const patientId = (await createPatient(h, t.teamId, t.adminId, { preferredName: `Demo P${++i}` })).id;
        patients[`${kind}/${variant}`] = patientId;
        let change: Change;
        let other: unknown;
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
        }
        const pushed = await ana.send(change);
        check(pushed[0]?.status === 'accepted', `${kind}/${variant}: push ${JSON.stringify(pushed)}`);
        const handed =
          variant === 'same' ? change : { ...change, value: other, valueHash: await valueHash(other) };
        made.push({ kind, variant, change, handed, patientId });
      }
    }
    const before: Record<string, unknown> = {};
    for (const m of made) before[`${m.kind}/${m.variant}`] = await chartOf(m.kind, m.change.recordId);

    const removed = await call(h, `/v1/team/members/${ana.membershipId}/remove`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { reason: 'Left the program' },
    });
    expect(removed.status).toBe(200);
    const handedOver = await handOver(
      h,
      ana.phone,
      made.map((m) => m.handed),
    );
    expect(handedOver.status, JSON.stringify(handedOver.body)).toBe(200);
    const handResults = handedOver.body.results as { changeId: string; status: string; hash: string }[];

    const cells: Record<string, unknown>[] = [];
    for (const [n, m] of made.entries()) {
      const label = `${m.kind}/${m.variant}`;
      const cell: Record<string, unknown> = { label, kind: m.kind, variant: m.variant };
      cell.handOver = [handResults[n]?.status, handResults[n]?.hash === m.handed.valueHash];
      const [item] = await h.scratch.owner<{ id: string; reason: string; status: string }[]>`
        select id, reason, status from sineobex.quarantine_items where change_id = ${m.change.changeId}`;
      cell.itemReason = item?.reason;
      const decide = (decision: 'accept' | 'reject') =>
        call(h, `/v1/team/quarantine/${item!.id}/decision`, {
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
        check(
          (await count('quarantine_items', `id = '${item!.id}' and status = 'pending'`)) === 1,
          `${label}: accept ${k} left it not pending`,
        );
      }
      cell.accepts = accepts;
      const events = await count('audit_events');
      const r = await decide('reject');
      cell.reject = r.status;
      const after = await h.scratch.owner<{ action: string }[]>`
        select action from sineobex.audit_events order by id offset ${events}`;
      cell.rejectEvents = after.map((e) => e.action);
      const [decided] = await h.scratch.owner<{ status: string }[]>`
        select status from sineobex.quarantine_items where id = ${item!.id}`;
      cell.itemAfter = decided?.status;
      const again = await decide('accept');
      cell.acceptAfterReject = [again.status, again.body.error?.code];
      cell.chartUnchanged =
        JSON.stringify(await chartOf(m.kind, m.change.recordId)) === JSON.stringify(before[label]);
      check(cell.chartUnchanged === true, `${label}: chart changed`);
      cells.push(cell);
    }
    const notices = await h.scratch.owner<
      { kind: string; entity: string; recordId: string; patientId: string | null }[]
    >`
      select kind, entity, record_id as "recordId", patient_id as "patientId" from sineobex.user_notices
      where team_id = ${t.teamId} and user_id = ${ana.id} order by created_at, id`;
    for (const cell of cells) {
      const m = made.find((x) => `${x.kind}/${x.variant}` === cell.label)!;
      cell.notices = notices
        .filter((x) => x.recordId === m.change.recordId)
        .map((x) => [x.kind, x.entity, x.patientId === m.patientId]);
      cell.chart = await chartOf(m.kind, m.change.recordId);
      // The finding's claim: the chart holds this very change, so no not-applied notice is true.
      check(
        m.variant !== 'same' || (cell.notices as unknown[]).length === 0,
        `${cell.label as string}: the chart holds it, yet its sender is told ${JSON.stringify(cell.notices)}`,
      );
    }
    // Restored by an invite: what the sender's notices list holds.
    const back = await addMember(h, t, 'ana@example.com', 'Ana (demo)');
    const listed = await call(h, '/v1/team/notices', { token: back.token, teamId: t.teamId });
    const listedKinds = (listed.body as unknown as { kind: string; recordId: string }[]).map((x) => {
      const m = made.find((y) => y.change.recordId === x.recordId);
      return [x.kind, m ? `${m.kind}/${m.variant}` : 'other'];
    });
    writeFileSync(OUT, JSON.stringify({ cells, listed: [listed.status, listedKinds] }, null, 1));
    console.log('N1 PROBLEMS', JSON.stringify(problems));
    console.log('N1 LISTED', JSON.stringify(listedKinds));
    for (const c of cells) console.log('N1 CELL', JSON.stringify(c));
    expect(problems).toEqual([]);
  });
  it('a handed-over Complete the chart holds: rejected, its sender is told to complete the note again', async () => {
    const bo = await clinician(h, t, 'bo@example.com', 'Bo (demo)', 'attending');
    const patientId = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Signoff' })).id;
    const visit = await visitOf(bo, patientId);
    const note = await noteOn(bo, visit, TEST_NOTE_TYPES[0]!, { 'care.plan': 'Demo: dressing changed' });
    const signoff = await finishNote(bo, note, 'complete', 'completed');
    const [noteRow] = await h.scratch.owner<{ status: string }[]>`
      select status from sineobex.encounter_notes where id = ${note.noteId}`;
    const removed = await call(h, `/v1/team/members/${bo.membershipId}/remove`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { reason: 'Left the program' },
    });
    expect(removed.status).toBe(200);
    const handed = await handOver(h, bo.phone, [signoff]);
    const [item] = await h.scratch.owner<{ id: string }[]>`
      select id from sineobex.quarantine_items where change_id = ${signoff.changeId}`;
    const decide = (decision: 'accept' | 'reject') =>
      call(h, `/v1/team/quarantine/${item!.id}/decision`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { decision, reason: 'Demo: checked with the team' },
      });
    const accept = await decide('accept');
    const reject = await decide('reject');
    const [after] = await h.scratch.owner<{ status: string }[]>`
      select status from sineobex.encounter_notes where id = ${note.noteId}`;
    const notices = await h.scratch.owner<{ kind: string; noteId: string | null }[]>`
      select kind, note_id as "noteId" from sineobex.user_notices where team_id = ${t.teamId} and user_id = ${bo.id}`;
    const out = {
      noteBefore: noteRow?.status,
      handOver: (handed.body.results as { status: string }[]).map((r) => r.status),
      accept: [accept.status, accept.body.error?.code],
      reject: reject.status,
      noteAfter: after?.status,
      notices: notices.map((n) => [n.kind, n.noteId === note.noteId]),
    };
    console.log('N1 SIGNOFF', JSON.stringify(out));
    writeFileSync(`${OUT}.signoff.json`, JSON.stringify(out, null, 1));
    expect(out.notices).toEqual([]);
  });
});

// Verification probe of I1b-fix3's R1 (not committed). The hand-over's answer by kind, by the value
// handed over, by the receipt the push left and by whose receipt it is; what it holds, what it
// writes to the audit chain and what the review queue lists; then, for this phone's own change
// taken under another value, what two accepts and a reject do (N-1, PL-36). Each cell has its own
// change and its own records. Every person and value is made up. Writes a JSON summary.
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { valueHash } from '../src/sync/canonical.ts';
import { createHarness, type Harness } from './harness.ts';
import { createPatient } from './patient-fixtures.ts';
import { platformIds } from './presets-fixtures.ts';
import {
  call,
  clinician,
  FakePhone,
  handOver,
  heldHash,
  push,
  register,
  results,
  secondTeam,
  setRole,
  setupTeam,
  TEST_NOTE_TYPES,
  type Change,
  type HeldNote,
  type Result,
  type Team,
} from './sync-fixtures.ts';

const OUT = process.env.MATRIX_OUT ?? 'matrix-api.json';
const KINDS = [
  'order',
  'orderVoid',
  'alert',
  'alertEnd',
  'flag',
  'complete',
  'correction',
  'visitField',
  'audit',
] as const;
type Kind = (typeof KINDS)[number];
const WHOSE = ['this', 'otherPhone', 'otherPerson', 'otherTeam'] as const;
type Whose = (typeof WHOSE)[number];
const RECEIPTS = ['accepted', 'refused', 'held'] as const;
type Receipt = (typeof RECEIPTS)[number];
type Variant = 'same' | 'other' | 'otherRecord';

interface Pusher {
  phone: FakePhone;
  token: string;
  teamId: string;
  adminToken: string;
  adminId: string;
  membershipId: string;
  ids: Record<string, string>;
}

interface Spec {
  entity: string;
  recordId: string;
  op: 'create' | 'set' | 'append';
  field?: string;
  baseVersion?: number;
  good: unknown;
  other: unknown;
  bad: unknown;
}

interface Cell {
  label: string;
  kind: Kind;
  whose: Whose;
  receipt: Receipt;
  variant: Variant;
  pusher: Pusher;
  pushed: Change;
  handed: Change;
  out: Record<string, unknown>;
}

describe('R1 matrix', () => {
  let h: Harness;
  let t: Team;
  const sql = () => h.scratch.owner;
  beforeAll(async () => {
    h = await createHarness();
  });
  afterAll(() => h.close());

  it('answers recorded exactly for this phone’s own change, taken, the same change and the same hash', { timeout: 900_000 }, async () => {
    t = await setupTeam(h);
    const idsA = await platformIds(h, t.teamId);
    const nell = await clinician(h, t, 'nell@example.com', 'Nell (demo)', 'attending');
    const olive = await clinician(h, t, 'olive@example.com', 'Olive (demo)', 'attending');
    const b = await secondTeam(h);
    const bAdminId = (await sql()<{ id: string }[]>`select id from sineobex.users where email = 'second-admin@example.com'`)[0]!.id;
    const idsB = await platformIds(h, b.teamId);
    const xena = await clinician(h, { teamId: b.teamId, adminToken: b.adminToken }, 'xena@example.com', 'Xena (demo)', 'attending');
    const phone2 = await FakePhone.create();
    await register(h, phone2, nell.token, t.teamId);
    const inA = { teamId: t.teamId, adminToken: t.adminToken, adminId: t.adminId, ids: idsA };
    const pushers: Record<Whose, Pusher> = {
      this: { ...inA, phone: nell.phone, token: nell.token, membershipId: nell.membershipId },
      otherPhone: { ...inA, phone: phone2, token: nell.token, membershipId: nell.membershipId },
      otherPerson: { ...inA, phone: olive.phone, token: olive.token, membershipId: olive.membershipId },
      otherTeam: {
        teamId: b.teamId,
        adminToken: b.adminToken,
        adminId: bAdminId,
        ids: idsB,
        phone: xena.phone,
        token: xena.token,
        membershipId: xena.membershipId,
      },
    };
    const send = async (p: Pusher, ...changes: Change[]) =>
      results((await push(h, p.phone, p.token, p.teamId, changes)).body);
    const ok = async (p: Pusher, c: Change, what: string) => {
      const r = await send(p, c);
      expect(r.map((x) => x.status), `${what}: ${JSON.stringify(r)}`).toEqual(['accepted']);
      return r[0]!;
    };
    let n = 0;
    const patient = async (p: Pusher) =>
      (await createPatient(h, p.teamId, p.adminId, { preferredName: `Demo P${++n}` })).id;
    const visit = async (p: Pusher, patientId: string) => {
      const c = await p.phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical', patientId } });
      await ok(p, c, 'visit');
      return c.recordId;
    };
    const note = async (p: Pusher, encounterId: string, patientId: string): Promise<HeldNote> => {
      const type = TEST_NOTE_TYPES[0]!;
      const answers = { 'care.plan': 'Demo: dressing changed' };
      const c = await p.phone.change({
        entity: 'encounter_note',
        op: 'create',
        value: { encounterId, noteTypeKey: type.key, noteTypeVersion: type.version, data: answers },
      });
      await ok(p, c, 'note');
      return { encounterId, patientId, summary: null, noteId: c.recordId, type, answers };
    };
    const completeValue = async (held: HeldNote) => ({
      noteId: held.noteId,
      act: 'complete',
      contentHash: await heldHash(held),
      claimedCredential: null,
      statementVersion: 'complete-2026-11',
    });
    const orderValue = (p: Pusher, encounterId: string, quantity: number) => ({
      encounterId,
      itemId: p.ids['item.gauze']!,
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

    const prepare = async (kind: Kind, p: Pusher): Promise<Spec> => {
      switch (kind) {
        case 'order': {
          const enc = await visit(p, await patient(p));
          return {
            entity: 'encounter_order',
            recordId: randomUUID(),
            op: 'create',
            good: orderValue(p, enc, 1),
            other: orderValue(p, enc, 2),
            bad: orderValue(p, enc, 0),
          };
        }
        case 'orderVoid': {
          const enc = await visit(p, await patient(p));
          const order = await p.phone.change({ entity: 'encounter_order', op: 'create', value: orderValue(p, enc, 1) });
          await ok(p, order, 'order to void');
          return {
            entity: 'encounter_order',
            recordId: order.recordId,
            op: 'set',
            field: 'voided',
            good: { reason: 'Demo: given in error' },
            other: { reason: 'Demo: another reason' },
            bad: { reason: 'x' },
          };
        }
        case 'alert': {
          const pid = await patient(p);
          const good = { patientId: pid, kind: 'safety', text: 'Demo: ask before any exam', sensitive: false };
          return {
            entity: 'patient_alert',
            recordId: randomUUID(),
            op: 'create',
            good,
            other: { ...good, text: 'Demo: another text' },
            bad: { ...good, kind: 'bogus' },
          };
        }
        case 'alertEnd': {
          const pid = await patient(p);
          const alert = await p.phone.change({
            entity: 'patient_alert',
            op: 'create',
            value: { patientId: pid, kind: 'safety', text: 'Demo: ask before any exam', sensitive: false },
          });
          await ok(p, alert, 'alert to end');
          return {
            entity: 'patient_alert',
            recordId: alert.recordId,
            op: 'set',
            field: 'ended',
            good: { reason: 'Demo: moved indoors last week' },
            other: { reason: 'Demo: another reason' },
            bad: { reason: 'x' },
          };
        }
        case 'flag': {
          const pid = await patient(p);
          const good = { patientId: pid, flagId: p.ids['flag.high']!, action: 'set', reason: 'Demo: seen unwell twice' };
          return {
            entity: 'patient_flag_change',
            recordId: randomUUID(),
            op: 'create',
            good,
            other: { ...good, reason: 'Demo: another reason' },
            bad: { ...good, action: 'bogus' },
          };
        }
        case 'complete': {
          const pid = await patient(p);
          const held = await note(p, await visit(p, pid), pid);
          const good = await completeValue(held);
          return {
            entity: 'note_signoff',
            recordId: randomUUID(),
            op: 'create',
            good,
            other: { ...good, statementVersion: 'complete-2026-10' },
            bad: { ...good, act: 'bogus' },
          };
        }
        case 'correction': {
          const pid = await patient(p);
          const held = await note(p, await visit(p, pid), pid);
          const done = await p.phone.change({ entity: 'note_signoff', op: 'create', value: await completeValue(held) });
          const r = await ok(p, done, 'complete before a correction');
          expect(r.details?.effect).toBe('completed');
          const good = {
            noteId: held.noteId,
            changes: [{ field: 'data.care.plan', newValue: 'Demo: rest, fluids and a recheck', baseVersion: 1 }],
            reason: 'Demo: the recheck was left out',
            requestedByPatient: false,
            declined: false,
            claimedCredential: null,
            signoffId: null,
          };
          return {
            entity: 'note_correction',
            recordId: randomUUID(),
            op: 'create',
            good,
            other: { ...good, reason: 'Demo: another reason' },
            bad: { ...good, reason: 'x' },
          };
        }
        case 'visitField': {
          const enc = await visit(p, await patient(p));
          return {
            entity: 'encounter',
            recordId: enc,
            op: 'set',
            field: 'locationText',
            baseVersion: 0,
            good: 'Demo: by the river',
            other: 'Demo: under the bridge',
            bad: 42,
          };
        }
        case 'audit':
          return {
            entity: 'audit',
            recordId: randomUUID(),
            op: 'append',
            good: { action: 'patient.searched', resultCount: 3 },
            other: { action: 'patient.searched', resultCount: 4 },
            bad: { action: 'bogus.action' },
          };
      }
    };

    // Every cell, its records made while its pusher may chart.
    const cells: Cell[] = [];
    for (const whose of WHOSE) {
      for (const receipt of RECEIPTS) {
        for (const kind of KINDS) {
          if (kind === 'audit' && receipt === 'held') continue;
          const variants: Variant[] =
            whose === 'this' && receipt === 'accepted' ? ['same', 'other', 'otherRecord'] : ['same', 'other'];
          for (const variant of variants) {
            const p = pushers[whose];
            const spec = await prepare(kind, p);
            const pushed = await p.phone.change({
              entity: spec.entity as never,
              recordId: spec.recordId,
              op: spec.op,
              ...(spec.field ? { field: spec.field } : {}),
              ...(spec.baseVersion !== undefined ? { baseVersion: spec.baseVersion } : {}),
              value: receipt === 'refused' ? spec.bad : spec.good,
            });
            const otherValue = receipt === 'refused' ? spec.good : spec.other;
            const handed =
              variant === 'same'
                ? pushed
                : variant === 'other'
                  ? { ...pushed, value: otherValue, valueHash: await valueHash(otherValue) }
                  : { ...pushed, recordId: randomUUID() };
            cells.push({
              label: `${kind}/${whose}/${receipt}/${variant}`,
              kind,
              whose,
              receipt,
              variant,
              pusher: p,
              pushed,
              handed,
              out: {},
            });
          }
        }
      }
    }
    const pushOne = async (c: Cell) => {
      const r = await send(c.pusher, c.pushed);
      const x = r[0] as Result | undefined;
      c.out.push = x ? [x.status, x.reason ?? null, x.quarantined ?? false] : ['none'];
    };
    for (const c of cells.filter((x) => x.receipt !== 'held')) await pushOne(c);
    // Permission holds: each pusher's role lowered, its held cells sent, its role put back.
    const roleOf = async (p: Pusher, role: string) =>
      setRole(h, { teamId: p.teamId, adminToken: p.adminToken }, p.membershipId, role);
    for (const group of [['this', 'otherPhone'], ['otherPerson'], ['otherTeam']] as Whose[][]) {
      const p = pushers[group[0]!];
      await roleOf(p, 'billing_data');
      for (const c of cells.filter((x) => x.receipt === 'held' && group.includes(x.whose))) await pushOne(c);
      await roleOf(p, 'healthcare_staff');
    }
    for (const c of cells) {
      const [row] = await sql()<{ status: string; reason: string | null; quarantined: boolean }[]>`
        select status, reason, coalesce((details->>'quarantined')::boolean, false) as quarantined
        from sineobex.sync_changes where change_id = ${c.pushed.changeId}`;
      c.out.receiptRow = row ? [row.status, row.reason, row.quarantined] : null;
    }

    // Nell is removed; her first phone hands each cell's change over on its own.
    const removed = await call(h, `/v1/team/members/${nell.membershipId}/remove`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { reason: 'Left the program' },
    });
    expect(removed.status).toBe(200);
    const pendingOf = async () =>
      Number(
        (
          await sql()<{ n: number }[]>`
            select count(*)::int as n from sineobex.quarantine_items
            where team_id = ${t.teamId} and user_id = ${nell.id} and status = 'pending'`
        )[0]!.n,
      );
    const receiptsOf = async () =>
      Number(
        (await sql()<{ n: number }[]>`select count(*)::int as n from sineobex.sync_changes where user_id = ${nell.id}`)[0]!
          .n,
      );
    const lastEvent = async () =>
      String((await sql()<{ id: string }[]>`select coalesce(max(id), 0)::text as id from sineobex.audit_events`)[0]!.id);
    for (const c of cells) {
      const pendingBefore = await pendingOf();
      const receiptsBefore = await receiptsOf();
      const eventBefore = await lastEvent();
      const r = await handOver(h, nell.phone, [c.handed]);
      const res = (r.body.results as { status: string; reason?: string; hash?: string }[] | undefined)?.[0];
      const hashIs = !res?.hash
        ? 'none'
        : res.hash === c.handed.valueHash && res.hash === c.pushed.valueHash
          ? 'handed=pushed'
          : res.hash === c.handed.valueHash
            ? 'handed'
            : res.hash === c.pushed.valueHash
              ? 'pushed'
              : 'another';
      c.out.handOver = [r.status, res?.status ?? r.body.error?.code ?? null, res?.reason ?? null, hashIs];
      c.out.recordedNamesStoredHash =
        res?.status === 'recorded' ? res.hash === c.pushed.valueHash && res.hash === c.handed.valueHash : null;
      const events = await sql()<{ action: string; changeId: string | null }[]>`
        select action, details->>'changeId' as "changeId" from sineobex.audit_events
        where id > ${eventBefore}::bigint order by id`;
      c.out.events = events.map((e) => `${e.action}${e.changeId === c.pushed.changeId ? '' : ' (other change)'}`);
      c.out.pendingDelta = (await pendingOf()) - pendingBefore;
      c.out.receiptsDelta = (await receiptsOf()) - receiptsBefore;
      const items = await sql()<
        { team: string; user: string; device: string; reason: string; status: string; valueHash: string }[]
      >`
        select team_id as team, user_id as user, device_id as device, reason, status, value_hash as "valueHash"
        from sineobex.quarantine_items where change_id = ${c.pushed.changeId}`;
      const who = (u: string) =>
        u === nell.id ? 'nell' : u === olive.id ? 'olive' : u === xena.id ? 'xena' : 'someone';
      const dev = (d: string) =>
        d === nell.phone.deviceId ? 'P' : d === phone2.deviceId ? 'P2' : d === olive.phone.deviceId ? 'O' : d === xena.phone.deviceId ? 'X' : '?';
      c.out.items = items.map((i) => [
        i.team === t.teamId ? 'A' : 'B',
        who(i.user),
        dev(i.device),
        i.reason,
        i.status,
        i.valueHash === c.handed.valueHash ? 'handed' : i.valueHash === c.pushed.valueHash ? 'pushed' : 'another',
      ]);
    }

    // What the review queue lists for Nell.
    const listed = new Set<string>();
    let afterId: string | null = null;
    for (;;) {
      const q = new URLSearchParams({ userId: nell.id, ...(afterId ? { afterId } : {}) });
      const page = await call(h, `/v1/team/quarantine?${q}`, { token: t.adminToken, teamId: t.teamId });
      expect(page.status).toBe(200);
      for (const item of page.body.items as { changeId: string }[]) listed.add(item.changeId);
      afterId = page.body.nextAfterId as string | null;
      if (!afterId) break;
    }
    for (const c of cells) c.out.queued = listed.has(c.pushed.changeId);

    // N-1 and PL-36: this phone's own change, taken, handed over under another value.
    const counts = async () => {
      const [r] = await sql()<{ events: number; notices: number }[]>`
        select (select count(*)::int from sineobex.audit_events) as events,
               (select count(*)::int from sineobex.user_notices) as notices`;
      return r!;
    };
    // Every item Nell's hand-overs left pending in her team: N-1's cells accepted twice, then
    // rejected; every other accepted once, then rejected when the accept didn't apply it.
    for (const c of cells) {
      const [item] = await sql()<{ id: string }[]>`
        select id from sineobex.quarantine_items
        where change_id = ${c.pushed.changeId} and team_id = ${t.teamId} and user_id = ${nell.id}
          and status = 'pending'`;
      if (!item) {
        c.out.decisions = 'no item';
        continue;
      }
      const n1 = c.whose === 'this' && c.receipt === 'accepted' && c.variant === 'other';
      const decide = (decision: 'accept' | 'reject') =>
        call(h, `/v1/team/quarantine/${item.id}/decision`, {
          method: 'POST',
          token: t.adminToken,
          teamId: t.teamId,
          json: { decision, reason: 'Demo: checked with the team' },
        });
      const steps: unknown[] = [];
      const noticesOf = async () =>
        sql()<{ id: string; kind: string; entity: string; recordId: string }[]>`
          select id, kind, entity, record_id as "recordId" from sineobex.user_notices where user_id = ${nell.id}`;
      const seen = new Set((await noticesOf()).map((x) => x.id));
      for (const decision of n1 ? (['accept', 'accept', 'reject'] as const) : (['accept', 'reject'] as const)) {
        if (decision === 'reject' && !n1 && (steps[0] as unknown[])[1] === 200) break;
        const before = await counts();
        const r = await decide(decision);
        const after = await counts();
        const [state] = await sql()<{ status: string }[]>`select status from sineobex.quarantine_items where id = ${item.id}`;
        steps.push([
          decision,
          r.status,
          r.body.error?.code ?? null,
          after.events - before.events,
          after.notices - before.notices,
          state!.status,
        ]);
      }
      c.out.decisions = steps;
      c.out.notices = (await noticesOf())
        .filter((x) => !seen.has(x.id))
        .map((x) => `${x.kind} ${x.entity}${x.recordId === c.pushed.recordId ? '' : ' (another record)'}`);
    }

    const summary = cells.map((c) => ({ label: c.label, ...c.out }));
    writeFileSync(OUT, JSON.stringify(summary, null, 1));
    for (const s of summary) console.log('CELL', JSON.stringify(s));
  });
});

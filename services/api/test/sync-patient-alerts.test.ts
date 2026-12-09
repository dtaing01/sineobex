import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { push as pushOnBypass } from '../src/sync/push.ts';
import { bypassRowSecurity, type Bypass } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import {
  auditMark,
  createPatient,
  expectAudit,
  expectAuditClean,
  logSpy,
  mergeDirect,
} from './patient-fixtures.ts';
import { whileLocked } from './presets-fixtures.ts';
import {
  addMember,
  call,
  clinician,
  intakeValue,
  push,
  results,
  secondTeam,
  setRole,
  setupTeam,
  type Change,
  type Clinician,
  type Team,
} from './sync-fixtures.ts';

// Phase 6's patient alerts through sync (design 4.4, 5.5, 6.2; I1-alert-entity): a short line kept on
// a chart, a safety, clinical or other concern, added by anyone who charts and ended once, with a
// reason, by anyone who charts and may read it (BM-96). No rule refuses one: the only refusals are
// the wire's. A sender without the key is held for a Program Admin, as any change is, and an end
// waits behind its held alert; an end from a sender the alert is hidden from is held for a reviewer
// who may read it, as a hidden flag's change is (D137, H1). Its events name its kind, never its
// text, its end reason or whether it is marked sensitive. Who reads one is the read rule's
// (I1-read-rule). Every person and alert is made up.

const TEXT = 'Demo: a dog sleeps in the tent, ask before opening it';
const MARKED = 'Demo: takes daily pills, ask about them in private';
const END_REASON = 'Demo: moved indoors last week';

/** A time `minutes` from now on the database's clock, which is the receipt's. */
const fromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

interface AlertValue {
  patientId: string;
  kind: 'safety' | 'clinical' | 'other';
  text: string;
  sensitive: boolean;
}

interface More {
  recordId?: string;
  deviceTime?: string;
  correctedTime?: string;
  clockVerified?: boolean;
}

interface AlertRow {
  id: string;
  teamId: string;
  patientId: string;
  kind: string;
  text: string;
  sensitive: boolean;
  status: string;
  endReason: string | null;
  endedBy: string | null;
  endedAt: Date | null;
  authorUserId: string;
  recordedAt: Date;
  clockVerified: boolean;
  createdDeviceId: string | null;
  changeId: string | null;
  approvedBy: string | null;
  version: number;
  fieldVersions: Record<string, number>;
  fieldMeta: Record<string, { by: string; at: string; changeId: string | null }>;
  receivedAt: Date;
}

/** Whoever pushes: a member with a registered phone. */
type Sender = Pick<Clinician, 'phone'>;

describe('phase 6 sync: patient alerts', () => {
  const spy = logSpy();
  let h: Harness;
  let t: Team;
  /** Healthcare Staff: charts, and reads sensitive details. */
  let ana: Clinician;
  let bo: Clinician;
  /** Healthcare Staff, whose role a test lowers while their phone is offline. */
  let rae: Clinician;
  /** The community health worker preset: no encounters.chart. */
  let lee: Clinician;
  let plain: string;
  /** One person, two records: the twin is merged into the survivor. */
  let survivor: string;
  let twin: string;
  let start: string;

  const valueOf = (patientId: string, more: Partial<AlertValue> = {}): AlertValue => ({
    patientId,
    kind: 'safety',
    text: TEXT,
    sensitive: false,
    ...more,
  });

  const alert = (c: Sender, value: AlertValue, more: More = {}) =>
    c.phone.change({ entity: 'patient_alert', op: 'create', value, ...more });

  const ending = (c: Sender, alertId: string, more: More & { reason?: string } = {}) => {
    const { reason, ...change } = more;
    return c.phone.change({
      entity: 'patient_alert',
      recordId: alertId,
      op: 'set',
      field: 'ended',
      value: { reason: reason ?? END_REASON },
      ...change,
    });
  };

  const taken = (c: Change) => ({
    changeId: c.changeId,
    status: 'accepted',
    serverVersion: 1,
    hash: c.valueHash,
  });

  const refusedAs = (c: Change, reason: string, details: Record<string, unknown>) => ({
    changeId: c.changeId,
    status: 'rejected',
    reason,
    message: expect.any(String),
    details,
  });

  /** Held for a Program Admin (lifecycle 4.2): the phone may let go of it. */
  const heldFor = (c: Change, reason: 'permission' | 'awaiting_review' = 'permission') => ({
    changeId: c.changeId,
    status: 'rejected',
    reason,
    message: expect.any(String),
    quarantined: true,
    hash: c.valueHash,
  });

  const row = async (id: string) =>
    (
      await h.scratch.owner<AlertRow[]>`
        select id, team_id as "teamId", patient_id as "patientId", kind, text, sensitive, status,
               end_reason as "endReason", ended_by as "endedBy", ended_at as "endedAt",
               author_user_id as "authorUserId", recorded_at as "recordedAt", clock_verified as "clockVerified",
               created_device_id as "createdDeviceId", change_id as "changeId", approved_by as "approvedBy",
               version, field_versions as "fieldVersions", field_meta as "fieldMeta", received_at as "receivedAt"
        from sineobex.patient_alerts where id = ${id}`
    )[0];

  const historyOf = (recordId: string) =>
    h.scratch.owner<Record<string, unknown>[]>`
      select field, version, value, previous_value as "previousValue", kind, changed_by as "changedBy",
             approved_by as "approvedBy"
      from sineobex.field_history where record_id = ${recordId} order by id`;

  /** The transactions that last wrote an alert's row and an event about it. */
  const xids = async (alertId: string, action: string) =>
    (
      await h.scratch.owner<{ xid: string }[]>`
        select xmin::text as xid from sineobex.patient_alerts where id = ${alertId}
        union all
        (select xmin::text from sineobex.audit_events where action = ${action} and entity_id = ${alertId}
         order by id desc limit 1)`
    ).map((r) => r.xid);

  const itemOf = async (c: Change) =>
    (
      await h.scratch.owner<{ id: string; status: string; receivedAt: Date }[]>`
        select id, status, received_at as "receivedAt" from sineobex.quarantine_items
        where change_id = ${c.changeId}`
    )[0]!;

  const decide = (itemId: string, decision: 'accept' | 'reject') =>
    call(h, `/v1/team/quarantine/${itemId}/decision`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { decision, reason: 'Demo: checked with the team' },
    });

  beforeAll(async () => {
    h = await createHarness({ log: spy.log });
    t = await setupTeam(h);
    ana = await clinician(h, t, 'ana@example.com', 'Ana (demo)', 'none');
    bo = await clinician(h, t, 'bo@example.com', 'Bo (demo)', 'none');
    rae = await clinician(h, t, 'rae@example.com', 'Rae (demo)', 'none');
    lee = await clinician(h, t, 'lee@example.com', 'Lee (demo)', 'chw', 'community_health_worker');
    plain = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Ash' })).id;
    survivor = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Cedar' })).id;
    twin = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Cedar two' })).id;
    await mergeDirect(h, t.teamId, twin, survivor, t.adminId);
    start = await auditMark(h);
  });
  afterAll(() => h.close());

  it('is taken from anyone who charts, at its own time, and logged in its transaction with its kind alone', async () => {
    const before = await auditMark(h);
    const deviceTime = fromNow(-30);
    const correctedTime = new Date(Date.parse(deviceTime) + 4_000).toISOString();
    const made = await alert(ana, valueOf(plain), { deviceTime, correctedTime });
    const [answer] = await ana.send(made);
    expect(answer).toEqual(taken(made));
    const stored = (await row(made.recordId))!;
    expect(stored).toEqual({
      id: made.recordId,
      teamId: t.teamId,
      patientId: plain,
      kind: 'safety',
      text: TEXT,
      sensitive: false,
      status: 'active',
      endReason: null,
      endedBy: null,
      endedAt: null,
      authorUserId: ana.id,
      // The corrected time, as an allergy's (D35).
      recordedAt: new Date(correctedTime),
      clockVerified: true,
      createdDeviceId: ana.phone.deviceId,
      changeId: made.changeId,
      approvedBy: null,
      version: 1,
      fieldVersions: {},
      fieldMeta: {},
      receivedAt: expect.any(Date),
    });
    expect(stored.receivedAt.getTime()).toBeGreaterThan(stored.recordedAt.getTime());
    // Its one field is the end: the create writes no history of its own.
    expect(await historyOf(made.recordId)).toEqual([]);
    const [event] = await expectAudit(h, 'patient_alert.created', { after: before, count: 1 });
    expect(event).toMatchObject({
      actorUserId: ana.id,
      entity: 'patient_alert',
      entityId: made.recordId,
      patientId: plain,
    });
    expect(event!.details).toEqual({ changeId: made.changeId, clockVerified: true, alertKind: 'safety' });
    expect(new Set(await xids(made.recordId, 'patient_alert.created')).size).toBe(1);

    // Sent again, it answers from its receipt and writes nothing more.
    expect(await ana.send(made)).toEqual([answer]);
    await expectAudit(h, 'patient_alert.created', { after: before, count: 1 });
  });

  it('a sensitive alert is stored marked and logged as any alert is: its kind, never its text or its mark', async () => {
    const before = await auditMark(h);
    const made = await alert(ana, valueOf(plain, { kind: 'clinical', text: MARKED, sensitive: true }));
    expect(await ana.send(made)).toEqual([taken(made)]);
    expect(await row(made.recordId)).toMatchObject({ kind: 'clinical', text: MARKED, sensitive: true });
    const [event] = await expectAudit(h, 'patient_alert.created', { after: before, count: 1 });
    expect(event!.details).toEqual({ changeId: made.changeId, clockVerified: true, alertKind: 'clinical' });
  });

  it('a late create naming a merged patient is stored as sent, and logged on the record it names (D27)', async () => {
    const before = await auditMark(h);
    const made = await alert(bo, valueOf(twin, { kind: 'other' }), { clockVerified: false });
    expect(await bo.send(made)).toEqual([taken(made)]);
    // Reads group by canonical_id (D27): the row keeps the record it named.
    expect(await row(made.recordId)).toMatchObject({
      patientId: twin,
      authorUserId: bo.id,
      clockVerified: false,
    });
    const [event] = await expectAudit(h, 'patient_alert.created', { after: before, count: 1 });
    expect(event).toMatchObject({ entityId: made.recordId, patientId: twin });
    expect(event!.details).toEqual({ changeId: made.changeId, clockVerified: false, alertKind: 'other' });
  });

  it('is ended once, with a reason, by anyone who charts, logged with its kind; a second end is kept in history', async () => {
    const made = await alert(ana, valueOf(plain, { kind: 'other' }), { deviceTime: fromNow(-20) });
    expect(await ana.send(made)).toEqual([taken(made)]);
    const before = await auditMark(h);
    const endTime = fromNow(-10);
    const ended = await ending(bo, made.recordId, { deviceTime: endTime });
    expect(await bo.send(ended)).toEqual([taken(ended)]);
    expect(await row(made.recordId)).toMatchObject({
      kind: 'other',
      text: TEXT,
      status: 'ended',
      endReason: END_REASON,
      endedBy: bo.id,
      endedAt: new Date(endTime),
      authorUserId: ana.id,
      version: 2,
      fieldVersions: { ended: 1 },
      fieldMeta: { ended: { by: bo.id, at: endTime, changeId: ended.changeId } },
    });
    expect(await historyOf(made.recordId)).toEqual([
      {
        field: 'ended',
        version: 1,
        value: { reason: END_REASON },
        previousValue: null,
        kind: 'set',
        changedBy: bo.id,
        approvedBy: null,
      },
    ]);
    const [event] = await expectAudit(h, 'patient_alert.ended', { after: before, count: 1 });
    expect(event).toMatchObject({
      actorUserId: bo.id,
      entity: 'patient_alert',
      entityId: made.recordId,
      patientId: plain,
    });
    expect(event!.details).toEqual({
      changeId: ended.changeId,
      field: 'ended',
      kind: 'set',
      version: 1,
      alertKind: 'other',
    });
    expect(new Set(await xids(made.recordId, 'patient_alert.ended')).size).toBe(1);

    // Its author ends it too, offline: the first end stands, and the second is history.
    const again = await ending(ana, made.recordId, { reason: 'Demo: no longer needed' });
    const [answer] = await ana.send(again);
    expect(answer).toMatchObject({ changeId: again.changeId, status: 'accepted', serverVersion: 1 });
    expect(await row(made.recordId)).toMatchObject({ endReason: END_REASON, endedBy: bo.id, version: 2 });
    expect((await historyOf(made.recordId)).map((r) => [r.kind, r.changedBy])).toEqual([
      ['set', bo.id],
      ['kept_both', ana.id],
    ]);
    await expectAudit(h, 'patient_alert.ended', { after: before, count: 1 });
  });

  it('a patient the server lacks is a stale reference; one whose create waits for review holds the alert, and its end waits behind the alert', async () => {
    const nobody = await alert(ana, valueOf(randomUUID()));
    expect(await ana.send(nobody)).toEqual([
      refusedAs(nobody, 'stale_reference', { problem: 'patient_missing' }),
    ]);
    expect(await row(nobody.recordId)).toBeUndefined();

    // Rae registers someone while her role is lowered, then adds an alert and ends it once it is back.
    await setRole(h, t, rae.membershipId, 'billing_data');
    const intake = await rae.phone.change({
      entity: 'patient',
      op: 'create',
      value: intakeValue({ preferredName: 'Demo Mo' }),
    });
    expect(await rae.send(intake)).toEqual([heldFor(intake)]);
    await setRole(h, t, rae.membershipId, 'healthcare_staff');
    const alertTime = fromNow(-8);
    const made = await alert(rae, valueOf(intake.recordId), { deviceTime: alertTime });
    const endTime = fromNow(-6);
    const ended = await ending(rae, made.recordId, { deviceTime: endTime });
    expect(await rae.send(made, ended)).toEqual([
      heldFor(made, 'awaiting_review'),
      heldFor(ended, 'awaiting_review'),
    ]);
    expect(await row(made.recordId)).toBeUndefined();

    // Each is decided after what it waits on: the end after its alert, the alert after its patient.
    expect((await decide((await itemOf(ended)).id, 'accept')).status).toBe(409);
    expect((await decide((await itemOf(made)).id, 'accept')).status).toBe(409);
    expect((await decide((await itemOf(intake)).id, 'accept')).status).toBe(200);
    const before = await auditMark(h);
    const heldAt = (await itemOf(made)).receivedAt;
    expect((await decide((await itemOf(made)).id, 'accept')).status).toBe(200);
    expect(await row(made.recordId)).toMatchObject({
      patientId: intake.recordId,
      status: 'active',
      authorUserId: rae.id,
      approvedBy: t.adminId,
      recordedAt: new Date(alertTime),
      // When the server first received it: the hold's time, not the accept's.
      receivedAt: heldAt,
    });
    const [created] = await expectAudit(h, 'patient_alert.created', { after: before, count: 1 });
    expect(created).toMatchObject({ actorUserId: t.adminId, patientId: intake.recordId });
    expect(created!.details).toMatchObject({
      onBehalfOf: rae.id,
      changeId: made.changeId,
      alertKind: 'safety',
    });
    expect((await decide((await itemOf(ended)).id, 'accept')).status).toBe(200);
    expect(await row(made.recordId)).toMatchObject({
      status: 'ended',
      endReason: END_REASON,
      endedBy: rae.id,
      endedAt: new Date(endTime),
    });
    expect(await historyOf(made.recordId)).toEqual([
      expect.objectContaining({ field: 'ended', kind: 'set', changedBy: rae.id, approvedBy: t.adminId }),
    ]);
  });

  it('a held alert rejected while its patient’s create still waits tells its sender, naming no patient, and the patient accepted after adds nothing', async () => {
    const noticesAbout = (recordId: string) =>
      h.scratch.owner<{ userId: string; kind: string; entity: string; patientId: string | null }[]>`
        select user_id as "userId", kind, entity, patient_id as "patientId"
        from sineobex.user_notices where record_id = ${recordId} order by created_at, id`;
    await setRole(h, t, rae.membershipId, 'billing_data');
    const intake = await rae.phone.change({
      entity: 'patient',
      op: 'create',
      value: intakeValue({ preferredName: 'Demo Wren' }),
    });
    expect(await rae.send(intake)).toEqual([heldFor(intake)]);
    await setRole(h, t, rae.membershipId, 'healthcare_staff');
    const made = await alert(rae, valueOf(intake.recordId));
    expect(await rae.send(made)).toEqual([heldFor(made, 'awaiting_review')]);
    // The reviewer rejects the alert first: its phone let go of it when it was held, and its patient
    // is on no chart yet to name.
    expect((await decide((await itemOf(made)).id, 'reject')).status).toBe(200);
    const told = [
      { userId: rae.id, kind: 'patient_alert_not_applied', entity: 'patient_alert', patientId: null },
    ];
    expect(await noticesAbout(made.recordId)).toEqual(told);
    // The patient reaches the chart after; the alert never does, and nothing more is told.
    expect((await decide((await itemOf(intake)).id, 'accept')).status).toBe(200);
    expect(await row(made.recordId)).toBeUndefined();
    expect(await noticesAbout(made.recordId)).toEqual(told);
  });

  it('a change naming its sender’s own create a reviewer rejected is refused stale_reference, not held', async () => {
    // Only a create still waiting for review holds what names it (heldCreate reads a pending item,
    // whatever case its ID is sent in): one a reviewer rejected never reaches the chart, so an alert
    // naming its patient, or the end of an alert rejected, is refused at once, for the phone to keep
    // and show.
    await setRole(h, t, rae.membershipId, 'billing_data');
    const intake = await rae.phone.change({
      entity: 'patient',
      op: 'create',
      value: intakeValue({ preferredName: 'Demo Nell' }),
    });
    const made = await alert(rae, valueOf(plain));
    expect(await rae.send(intake, made)).toEqual([heldFor(intake), heldFor(made)]);
    await setRole(h, t, rae.membershipId, 'healthcare_staff');
    // While each waits, what names it waits with it, named in capitals too.
    const waiting = [
      await alert(rae, valueOf(intake.recordId.toUpperCase())),
      await ending(rae, made.recordId.toUpperCase()),
    ];
    expect(await rae.send(...waiting)).toEqual(waiting.map((c) => heldFor(c, 'awaiting_review')));
    for (const c of [intake, made]) expect((await decide((await itemOf(c)).id, 'reject')).status).toBe(200);
    const named = await alert(rae, valueOf(intake.recordId));
    const ended = await ending(rae, made.recordId);
    expect(await rae.send(named, ended)).toEqual([
      refusedAs(named, 'stale_reference', { problem: 'patient_missing' }),
      refusedAs(ended, 'stale_reference', { problem: 'record_missing' }),
    ]);
    for (const c of [named, ended]) expect(await itemOf(c)).toBeUndefined();
    for (const c of [named, made]) expect(await row(c.recordId)).toBeUndefined();
  });

  it('a member without encounters.chart is held for a Program Admin, an alert or an end, never refused: an accept applies it, a reject writes nothing', async () => {
    const anas = await alert(ana, valueOf(plain));
    expect(await ana.send(anas)).toEqual([taken(anas)]);
    const before = await auditMark(h);
    const made = await alert(lee, valueOf(plain, { kind: 'clinical' }), { deviceTime: fromNow(-5) });
    const ended = await ending(lee, anas.recordId);
    expect(await lee.send(made, ended)).toEqual([heldFor(made), heldFor(ended)]);
    expect(await row(made.recordId)).toBeUndefined();
    expect(await row(anas.recordId)).toMatchObject({ status: 'active', version: 1 });
    const events = await expectAudit(h, 'sync.quarantined', { after: before, count: 2 });
    expect(events.map((e) => e.details)).toEqual([
      { changeId: made.changeId, reason: 'permission' },
      { changeId: ended.changeId, reason: 'permission' },
    ]);
    await expectAudit(h, 'sync.rejected', { after: before, count: 0 });

    const held = await itemOf(made);
    expect((await decide(held.id, 'accept')).status).toBe(200);
    expect(await row(made.recordId)).toMatchObject({
      kind: 'clinical',
      authorUserId: lee.id,
      approvedBy: t.adminId,
      receivedAt: held.receivedAt,
    });
    const [created] = await expectAudit(h, 'patient_alert.created', { after: before, count: 1 });
    expect(created!.details).toEqual({
      onBehalfOf: lee.id,
      quarantineItem: held.id,
      changeId: made.changeId,
      clockVerified: true,
      alertKind: 'clinical',
    });

    expect((await decide((await itemOf(ended)).id, 'reject')).status).toBe(200);
    expect(await row(anas.recordId)).toMatchObject({ status: 'active', endReason: null, version: 1 });
    expect(await historyOf(anas.recordId)).toEqual([]);
    await expectAudit(h, 'patient_alert.ended', { after: before, count: 0 });
  });

  it('an end from a sender a sensitive alert is hidden from is held, and applied on a reviewer’s accept', async () => {
    // I1b's open question 1 (H1): an end is taken only from a sender who may read the alert
    // (patient-alert.ts mayChange, alertShown), as a hidden flag's change is held (D137). Kit charts
    // with no sensitive key, so a sensitive alert Ana wrote is hidden from him; a phone that held it
    // before his role lost the key may still show it with its End.
    const role = async (name: string, permissions: string[]) => {
      const r = await call(h, '/v1/team/roles', {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { name, permissions },
      });
      expect(r.status).toBe(201);
      return r.body.key as string;
    };
    const charting = await role('Charting', ['patients.view', 'patients.edit', 'encounters.chart']);
    const kit = await clinician(h, t, 'kit@example.com', 'Kit (demo)', 'none', charting);
    const marked = await alert(ana, valueOf(plain, { kind: 'clinical', text: MARKED, sensitive: true }));
    const open = await alert(ana, valueOf(plain));
    expect(await ana.send(marked, open)).toEqual([taken(marked), taken(open)]);

    const before = await auditMark(h);
    const ended = await ending(kit, marked.recordId);
    expect(await kit.send(ended)).toEqual([heldFor(ended)]);
    expect(await row(marked.recordId)).toMatchObject({
      status: 'active',
      endReason: null,
      endedBy: null,
      version: 1,
    });
    expect(await historyOf(marked.recordId)).toEqual([]);
    await expectAudit(h, 'patient_alert.ended', { after: before, count: 0 });
    const [hold] = await expectAudit(h, 'sync.quarantined', { after: before, count: 1 });
    expect(hold!.details).toEqual({ changeId: ended.changeId, reason: 'permission' });

    // The queue leaves it out for a reviewer the alert is hidden from (D145), and lists it for a
    // Program Admin, who may read it.
    const reviewing = await role('Charting reviewer', [
      'quarantine.review',
      'patients.view',
      'encounters.chart',
    ]);
    const ida = await addMember(h, t, 'ida@example.com', 'Ida (demo)', reviewing);
    const listed = async (token: string) => {
      const r = await call(h, `/v1/team/quarantine?userId=${kit.id}`, { token, teamId: t.teamId });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      return (r.body.items as { changeId: string }[]).map((i) => i.changeId);
    };
    expect(await listed(ida.token)).toEqual([]);
    expect(await listed(t.adminToken)).toEqual([ended.changeId]);

    // The Program Admin's accept ends it as Kit sent it, logged in the accept's transaction.
    const held = await itemOf(ended);
    const accepted = await decide(held.id, 'accept');
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
    expect(await row(marked.recordId)).toMatchObject({
      status: 'ended',
      endReason: END_REASON,
      endedBy: kit.id,
      version: 2,
    });
    expect(await historyOf(marked.recordId)).toEqual([
      expect.objectContaining({ field: 'ended', kind: 'set', changedBy: kit.id, approvedBy: t.adminId }),
    ]);
    const [event] = await expectAudit(h, 'patient_alert.ended', { after: before, count: 1 });
    expect(event).toMatchObject({ actorUserId: t.adminId, entityId: marked.recordId, patientId: plain });
    expect(event!.details).toEqual({
      onBehalfOf: kit.id,
      quarantineItem: held.id,
      changeId: ended.changeId,
      field: 'ended',
      kind: 'set',
      version: 1,
      alertKind: 'clinical',
    });
    expect(new Set(await xids(marked.recordId, 'patient_alert.ended')).size).toBe(1);

    // An alert not marked sensitive is his to end at once.
    const openEnd = await ending(kit, open.recordId);
    expect(await kit.send(openEnd)).toEqual([taken(openEnd)]);
    expect(await row(open.recordId)).toMatchObject({ status: 'ended', endedBy: kit.id });

    // So is its author's own end of a sensitive alert after her role lost the key: an author always
    // reads her alert (CO-18).
    const wyn = await clinician(h, t, 'wyn@example.com', 'Wyn (demo)', 'none');
    const hers = await alert(wyn, valueOf(plain, { text: MARKED, sensitive: true }));
    expect(await wyn.send(hers)).toEqual([taken(hers)]);
    await setRole(h, t, wyn.membershipId, charting);
    const own = await ending(wyn, hers.recordId);
    expect(await wyn.send(own)).toEqual([taken(own)]);
    expect(await row(hers.recordId)).toMatchObject({ status: 'ended', endedBy: wyn.id });
  });

  it('reads IDs sent in capitals as the database writes them', async () => {
    const before = await auditMark(h);
    const made = await alert(ana, valueOf(plain.toUpperCase()));
    expect(await ana.send(made)).toEqual([taken(made)]);
    expect(await row(made.recordId)).toMatchObject({ patientId: plain });
    const [event] = await expectAudit(h, 'patient_alert.created', { after: before, count: 1 });
    expect(event!.patientId).toBe(plain);
    const ended = await ending(ana, made.recordId.toUpperCase());
    expect(await ana.send(ended)).toEqual([taken(ended)]);
    expect(await row(made.recordId)).toMatchObject({ status: 'ended', endedBy: ana.id });
  });

  it('takes the team’s write lock before anything else, to add one or to end one (D32)', async () => {
    const made = await alert(ana, valueOf(plain));
    const added = await whileLocked(h, t.teamId, () => ana.send(made));
    expect(added).toEqual({ waited: true, relations: [], answer: [taken(made)] });
    const ended = await ending(ana, made.recordId);
    const end = await whileLocked(h, t.teamId, () => ana.send(ended));
    expect(end).toEqual({ waited: true, relations: [], answer: [taken(ended)] });
  });

  it('writes nothing when its event cannot be written, and the change is left unanswered for the phone to send again', async () => {
    const failing = async (action: string, run: () => Promise<unknown>) => {
      await h.scratch.owner.unsafe(`
        create function sineobex.test_fail_alert_audit() returns trigger language plpgsql as $$
        begin
          if new.action = '${action}' then raise exception 'refused for the test'; end if;
          return new;
        end $$;
        create trigger test_fail_alert_audit before insert on sineobex.audit_events
          for each row execute function sineobex.test_fail_alert_audit()`);
      try {
        await run();
      } finally {
        await h.scratch.owner.unsafe(`
          drop trigger test_fail_alert_audit on sineobex.audit_events;
          drop function sineobex.test_fail_alert_audit()`);
      }
    };
    // The push stops at the change it could not store and answers the ones before it (none here).
    const pushed = async (change: Change) =>
      results((await push(h, ana.phone, ana.token, t.teamId, [change])).body);
    const made = await alert(ana, valueOf(plain));
    await failing('patient_alert.created', async () => expect(await pushed(made)).toEqual([]));
    expect(await row(made.recordId)).toBeUndefined();
    expect(await ana.send(made)).toEqual([taken(made)]);
    const ended = await ending(ana, made.recordId);
    await failing('patient_alert.ended', async () => expect(await pushed(ended)).toEqual([]));
    expect(await row(made.recordId)).toMatchObject({ status: 'active', version: 1 });
    expect(await historyOf(made.recordId)).toEqual([]);
    expect(await ana.send(ended)).toEqual([taken(ended)]);
    expect(await row(made.recordId)).toMatchObject({ status: 'ended', version: 2 });
  });

  describe('on a connection that bypasses row-level security', () => {
    let bypass: Bypass;
    let other: Awaited<ReturnType<typeof secondTeam>>;
    let theirPatient: string;
    let theirAlert: string;

    /** Their team's alerts and the events about them, as one digest. */
    const theirRows = () =>
      h.scratch.owner`
        select md5(coalesce(string_agg(x::text, ',' order by x::text), '')) as rows
        from sineobex.patient_alerts x where team_id = ${other.teamId}
        union all
        select md5(coalesce(string_agg(x::text, ',' order by x::text), ''))
        from sineobex.audit_events x where team_id = ${other.teamId}`;

    beforeAll(async () => {
      other = await secondTeam(h, 'Riverside (demo)', 'riverside');
      const [theirStaff] = await h.scratch.owner<{ id: string }[]>`
        select id from sineobex.users where email = 'riverside-staff@example.com'`;
      theirPatient = (await createPatient(h, other.teamId, theirStaff!.id, { preferredName: 'Demo Wren' }))
        .id;
      const theirs = await other.phone.change({
        entity: 'patient_alert',
        op: 'create',
        value: valueOf(theirPatient),
      });
      const answer = await push(h, other.phone, other.token, other.teamId, [theirs]);
      expect(results(answer.body).map((r) => r.status)).toEqual(['accepted']);
      theirAlert = theirs.recordId;
      bypass = bypassRowSecurity(h);
    });
    afterAll(() => bypass.end());

    it('finds nothing of another team’s by its ID: their patient, their alert, or an alert under their alert’s ID', async () => {
      const scope = await bypass.scope(t.teamId, 'ana@example.com');
      const before = await theirRows();
      const changes = [
        await alert(ana, valueOf(theirPatient)),
        await ending(ana, theirAlert),
        await alert(ana, valueOf(plain), { recordId: theirAlert }),
      ];
      const answer = await pushOnBypass(scope, {
        deviceId: ana.phone.deviceId,
        clock: { deviceTime: h.clock.now.toISOString() },
        unsynced: { counts: {} },
        changes,
      }).then(
        (a) =>
          a.results.map((r) => [
            r.status,
            r.status === 'rejected' ? r.reason : null,
            r.details?.problem ?? null,
          ]),
        (e: unknown) => e,
      );
      expect(answer).toEqual([
        ['rejected', 'stale_reference', 'patient_missing'],
        ['rejected', 'stale_reference', 'record_missing'],
        // Met by the key, as it is with row-level security on: no alert of ours holds the ID.
        ['rejected', 'validation', 'server_constraint'],
      ]);
      expect(await theirRows()).toEqual(before);
      expect(await row(theirAlert)).toMatchObject({ teamId: other.teamId, status: 'active', version: 1 });
    });
  });

  it('names no alert’s text, end reason or mark in any event or log line', async () => {
    const terms = [TEXT, MARKED, END_REASON, 'no longer needed', 'sensitive'];
    await expectAuditClean(h, terms, start);
    spy.expectClean(terms);
  });
});

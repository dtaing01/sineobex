import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness } from './harness.ts';
import { createPatient } from './patient-fixtures.ts';
import { platformIds } from './presets-fixtures.ts';
import {
  call,
  clinician,
  intakeValue,
  setRole,
  setupTeam,
  visitOf,
  type Change,
  type Clinician,
  type Team,
} from './sync-fixtures.ts';

// Review probe (I1b review A, item 4): what a rejected held alert, order or void leaves its sender.
// Made-up people and reasons only.

describe('review probe: notices of rejected held work', () => {
  let h: Harness;
  let t: Team;
  let rae: Clinician;
  let ana: Clinician;
  let kim: Clinician;
  let gauze: string;
  let plain: string;

  const itemOf = async (c: Change) =>
    (
      await h.scratch.owner<{ id: string; status: string }[]>`
        select id, status from sineobex.quarantine_items where change_id = ${c.changeId}`
    )[0]!;
  const decide = (itemId: string, decision: 'accept' | 'reject') =>
    call(h, `/v1/team/quarantine/${itemId}/decision`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { decision, reason: 'Demo: checked with the team' },
    });
  const noticesAbout = (recordId: string) =>
    h.scratch.owner<{ userId: string; kind: string; patientId: string | null }[]>`
      select user_id as "userId", kind, patient_id as "patientId" from sineobex.user_notices
      where record_id = ${recordId} order by created_at, id`;
  const orderValue = (encounterId: string) => ({
    encounterId,
    itemId: gauze,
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
  });

  beforeAll(async () => {
    h = await createHarness();
    t = await setupTeam(h);
    gauze = (await platformIds(h, t.teamId))['item.gauze']!;
    rae = await clinician(h, t, 'rae@example.com', 'Rae (demo)', 'attending');
    ana = await clinician(h, t, 'ana@example.com', 'Ana (demo)', 'attending');
    kim = await clinician(h, t, 'kim@example.com', 'Kim (demo)', 'none');
    plain = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Ash' })).id;
  });
  afterAll(() => h.close());

  it('a held alert rejected while its patient’s create is still held tells its sender (6.2)', async () => {
    await setRole(h, t, rae.membershipId, 'billing_data');
    const intake = await rae.phone.change({ entity: 'patient', op: 'create', value: intakeValue({ preferredName: 'Demo Mo' }) });
    expect((await rae.send(intake))[0]).toMatchObject({ status: 'rejected', quarantined: true });
    await setRole(h, t, rae.membershipId, 'healthcare_staff');
    const made = await rae.phone.change({
      entity: 'patient_alert',
      op: 'create',
      value: { patientId: intake.recordId, kind: 'safety', text: 'Demo: ask before any exam', sensitive: false },
    });
    expect((await rae.send(made))[0]).toMatchObject({ status: 'rejected', reason: 'awaiting_review', quarantined: true });
    // The reviewer rejects the alert first; the phone let go of it when it was held.
    expect((await decide((await itemOf(made)).id, 'reject')).status).toBe(200);
    const afterReject = await noticesAbout(made.recordId);
    // Then the patient is accepted onto the chart: the alert is not on it.
    expect((await decide((await itemOf(intake)).id, 'accept')).status).toBe(200);
    const afterAccept = await noticesAbout(made.recordId);
    console.log(JSON.stringify({ afterReject, afterAccept }));
    expect(afterAccept).toEqual([
      { userId: rae.id, kind: 'patient_alert_not_applied', patientId: expect.anything() },
    ]);
  });

  it('for comparison: a held order rejected at a visit whose create is still held tells its sender, naming no patient', async () => {
    await setRole(h, t, rae.membershipId, 'billing_data');
    const visit = await rae.phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical', patientId: plain } });
    expect((await rae.send(visit))[0]).toMatchObject({ status: 'rejected', quarantined: true });
    await setRole(h, t, rae.membershipId, 'healthcare_staff');
    const made = await rae.phone.change({ entity: 'encounter_order', op: 'create', value: orderValue(visit.recordId) });
    expect((await rae.send(made))[0]).toMatchObject({ status: 'rejected', quarantined: true });
    expect((await decide((await itemOf(made)).id, 'reject')).status).toBe(200);
    console.log(JSON.stringify(await noticesAbout(made.recordId)));
    expect(await noticesAbout(made.recordId)).toHaveLength(1);
  });

  it('a second held void of one order, by someone else, rejected after the first: is its sender told again?', async () => {
    const visit = await visitOf(ana, plain);
    const made = await ana.phone.change({ entity: 'encounter_order', op: 'create', value: orderValue(visit.encounterId) });
    expect((await ana.send(made))[0]).toMatchObject({ status: 'accepted' });
    const first = await kim.phone.change({ entity: 'encounter_order', recordId: made.recordId, op: 'set', field: 'voided', value: { reason: 'Demo: not given' } });
    expect((await kim.send(first))[0]).toMatchObject({ quarantined: true });
    expect((await decide((await itemOf(first)).id, 'reject')).status).toBe(200);
    // Kim reads the notice; the order is still on the chart, so she removes it again.
    await h.scratch.owner`update sineobex.user_notices set read_at = now() where record_id = ${made.recordId}`;
    const second = await kim.phone.change({ entity: 'encounter_order', recordId: made.recordId, op: 'set', field: 'voided', value: { reason: 'Demo: not given, again' } });
    expect((await kim.send(second))[0]).toMatchObject({ quarantined: true });
    expect((await decide((await itemOf(second)).id, 'reject')).status).toBe(200);
    const notices = await noticesAbout(made.recordId);
    console.log(JSON.stringify(notices));
    expect(notices.filter((n) => n.userId === kim.id)).toHaveLength(2);
  });
});

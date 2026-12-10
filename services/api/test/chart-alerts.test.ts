import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chartBanners, NEW_RESULT_HOURS, type PatientAlertKind } from '../src/alerts/banners.ts';
import { fetchCharts, getChart } from '../src/patients/charts.ts';
import { bypassRowSecurity } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import { withAuditRefused } from './inventory-fixtures.ts';
import {
  auditMark,
  createPatient,
  expectAudit,
  memberWith,
  mergeDirect,
  type Member,
} from './patient-fixtures.ts';
import { platformIds } from './presets-fixtures.ts';
import {
  call,
  clinician,
  secondTeam,
  setRole,
  setupTeam,
  type Change,
  type Clinician,
  type Team,
} from './sync-fixtures.ts';

// The chart answer's patient alerts and lab orders (phase 6 design 5.5, 6.4, 7; I2-chart-alerts):
// every alert of the merged group, active and ended, that the alert rule (patientAlertShown) gives
// the reader, and the group's lab orders of the last 7 days, or recorded after now by a phone whose
// clock ran ahead, that the order rule (orderShown) gives them, voided ones too, each as a record
// snapshot with its versions, alike on the portal's chart and in the phone's cache, so both draw "New
// test result" from the same orders (DK16). Each lab order sent is logged patient.viewed on its
// entity and ID, and a chart whose lab order's view can't be logged is refused. Every person, alert
// and result is made up.

const HOUR = 3_600_000;
const END_REASON = 'Demo: moved indoors last week';
const VOID_REASON = 'Demo: charted on the wrong person';

interface Snapshot {
  entity: string;
  id: string;
  status: string;
  fields: Record<string, { value: unknown; version: number }>;
  attributes: Record<string, unknown>;
}

interface ChartAnswer {
  canonicalId: string;
  alerts?: Snapshot[];
  labOrders?: Snapshot[];
  recentVisits?: { encounterId: string; records: Snapshot[] }[];
}

describe('the chart’s alerts and lab orders', () => {
  let h: Harness;
  let t: Team;
  let ids: Record<string, string>;
  /** Healthcare Staff: charts, and reads sensitive details. */
  let ana: Clinician;
  let bo: Clinician;
  /** Healthcare Staff, whose role a test lowers to Billing/Data. */
  let rae: Clinician;
  /** Views patients and charts, with no sensitive key. */
  let dee: Member;
  /** Billing/Data's keys: reads Medical items by its codes, nothing sensitive. */
  let billing: Member;
  /** One person, two records: the twin is merged into ash. */
  let ash: string;
  let twin: string;
  /** Only a sensitive item's result. */
  let cy: string;
  /** The Done when's patient: a result five days ago, in the fourth visit back. */
  let dot: string;
  /** Nothing ordered. */
  let eve: string;
  const alerts: Record<string, string> = {};
  const labs: Record<string, string> = {};
  let gauze = '';

  const at = (hoursAgo: number) => new Date(h.clock.now.getTime() - hoursAgo * HOUR).toISOString();

  const taken = async (c: Clinician, ...changes: Change[]) => {
    const answers = await c.send(...changes);
    expect(
      answers.map((r) => r.status),
      JSON.stringify(answers),
    ).toEqual(changes.map(() => 'accepted'));
  };
  const visitAt = async (c: Clinician, patientId: string, hoursAgo: number) => {
    const create = await c.phone.change({
      entity: 'encounter',
      op: 'create',
      value: { kind: 'medical', patientId },
      deviceTime: at(hoursAgo),
    });
    await taken(c, create);
    return create.recordId;
  };
  const order = (
    c: Clinician,
    encounterId: string,
    item: string,
    labResult: string | null,
    deviceTime: string,
  ) =>
    c.phone.change({
      entity: 'encounter_order',
      op: 'create',
      value: {
        encounterId,
        itemId: ids[item]!,
        itemVersion: 1,
        quantity: 1,
        locationId: null,
        outingId: null,
        source: 'manual',
        bundleId: null,
        bundleVersion: null,
        mapId: null,
        noteId: null,
        labResult,
        lot: null,
        expiry: null,
        allergyOverride: null,
      },
      deviceTime,
    });
  const alert = (
    c: Clinician,
    patientId: string,
    kind: PatientAlertKind,
    hoursAgo: number,
    sensitive = false,
  ) =>
    c.phone.change({
      entity: 'patient_alert',
      op: 'create',
      value: { patientId, kind, text: `Demo: a ${kind} alert`, sensitive },
      deviceTime: at(hoursAgo),
    });

  const chartAs = async (token: string, patientId: string): Promise<ChartAnswer> => {
    const r = await call(h, `/v1/patients/${patientId}`, { token, teamId: t.teamId });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body as unknown as ChartAnswer;
  };
  const cachedAs = async (token: string, patientId: string): Promise<ChartAnswer> => {
    const r = await call(h, '/v1/patients/charts', {
      method: 'POST',
      token,
      teamId: t.teamId,
      json: { patientIds: [patientId], reason: 'opened' },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const charts = (r.body as unknown as { charts: ChartAnswer[] }).charts;
    expect(charts).toHaveLength(1);
    return charts[0]!;
  };
  const syncedAs = async (token: string, entity: string, recordIds: readonly string[]) => {
    const r = await call(h, '/v1/sync/records', {
      method: 'POST',
      token,
      teamId: t.teamId,
      json: { records: recordIds.map((id) => ({ entity, id })) },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return (r.body as unknown as { records: Snapshot[] }).records;
  };
  const idsOf = (records: readonly Snapshot[] | undefined) => (records ?? []).map((r) => r.id);
  const bannersOf = (chart: ChartAnswer) =>
    chartBanners({
      alerts: (chart.alerts ?? []).map((a) => ({
        id: a.id,
        kind: a.attributes.kind as PatientAlertKind,
        status: a.status as 'active' | 'ended',
        recordedAt: a.attributes.recordedAt as string,
      })),
      labOrders: (chart.labOrders ?? []).map((o) => ({
        orderedAt: o.attributes.orderedAt as string,
        voided: o.fields.voided!.value !== null,
      })),
      now: h.clock.now,
    });

  beforeAll(async () => {
    h = await createHarness();
    t = await setupTeam(h);
    ids = await platformIds(h, t.teamId);
    ana = await clinician(h, t, 'ana@example.com', 'Ana (demo)', 'attending');
    bo = await clinician(h, t, 'bo@example.com', 'Bo (demo)', 'attending');
    rae = await clinician(h, t, 'rae@example.com', 'Rae (demo)', 'attending');
    dee = await memberWith(h, t.teamId, ['patients.view', 'encounters.chart'], { credential: 'attending' });
    billing = await memberWith(h, t.teamId, [
      'patients.view',
      'billing.view_codes',
      'inventory.view',
      'exports.billing',
      'exports.grant',
    ]);
    const patient = async (name: string) =>
      (await createPatient(h, t.teamId, t.adminId, { preferredName: name })).id;
    ash = await patient('Demo Ash');
    twin = await patient('Demo Ash Twin');
    cy = await patient('Demo Cy');
    dot = await patient('Demo Dot');
    eve = await patient('Demo Eve');

    // The twin's record, made before the merge, is on ash's chart after it.
    const twinVisit = await visitAt(bo, twin, 30);
    const twinLab = await order(bo, twinVisit, 'item.glucose_test', '98', at(29));
    const twinAlert = await alert(bo, twin, 'safety', 7);
    await taken(bo, twinLab, twinAlert);
    labs.twin = twinLab.recordId;
    alerts.twin = twinAlert.recordId;
    await mergeDirect(h, t.teamId, twin, ash, t.adminId);

    // Ash's alerts: active, ended and one marked sensitive.
    const safety = await alert(ana, ash, 'safety', 10);
    const clinical = await alert(ana, ash, 'clinical', 9);
    const marked = await alert(ana, ash, 'other', 8, true);
    await taken(ana, safety, clinical, marked);
    await taken(
      ana,
      await ana.phone.change({
        entity: 'patient_alert',
        recordId: clinical.recordId,
        op: 'set',
        field: 'ended',
        value: { reason: END_REASON },
      }),
    );
    alerts.safety = safety.recordId;
    alerts.clinical = clinical.recordId;
    alerts.marked = marked.recordId;

    // Ash's orders, about the 7 days' edges: one 168 hours old, one a millisecond younger.
    const old = await visitAt(ana, ash, 200);
    const tooOld = await order(ana, old, 'item.glucose_test', '120', at(199.5));
    const edge = await visitAt(ana, ash, 169);
    const edgeOut = await order(ana, edge, 'item.glucose_test', '121', at(NEW_RESULT_HOURS));
    const edgeIn = await order(
      ana,
      edge,
      'item.glucose_test',
      '122',
      new Date(h.clock.now.getTime() - NEW_RESULT_HOURS * HOUR + 1).toISOString(),
    );
    const v3 = await visitAt(ana, ash, 72);
    const supply = await order(ana, v3, 'item.gauze', null, at(71.5));
    const voided = await order(ana, v3, 'item.glucose_test', '123', at(71));
    const v2 = await visitAt(ana, ash, 48);
    const sensitive = await order(ana, v2, 'item.pregnancy_test', 'Negative', at(47));
    const v1 = await visitAt(ana, ash, 24);
    // A phone whose clock ran two hours ahead.
    const ahead = await order(ana, v1, 'item.glucose_test', '124', at(-2));
    await taken(ana, tooOld, edgeOut, edgeIn, supply, voided, sensitive, ahead);
    await taken(
      ana,
      await ana.phone.change({
        entity: 'encounter_order',
        recordId: voided.recordId,
        op: 'set',
        field: 'voided',
        value: { reason: VOID_REASON },
      }),
    );
    labs.tooOld = tooOld.recordId;
    labs.edgeOut = edgeOut.recordId;
    labs.edgeIn = edgeIn.recordId;
    labs.voided = voided.recordId;
    labs.sensitive = sensitive.recordId;
    labs.ahead = ahead.recordId;
    gauze = supply.recordId;

    // Cy: a sensitive item's result alone, and Rae's sensitive alert.
    const cyVisit = await visitAt(ana, cy, 20);
    const cyLab = await order(ana, cyVisit, 'item.pregnancy_test', 'Positive', at(19));
    await taken(ana, cyLab);
    labs.cy = cyLab.recordId;
    const raes = await alert(rae, cy, 'clinical', 6, true);
    await taken(rae, raes);
    alerts.rae = raes.recordId;

    // Dot: a result five days ago in the fourth visit back, and three visits since with none.
    const fourth = await visitAt(ana, dot, 121);
    const result = await order(ana, fourth, 'item.glucose_test', '131', at(120));
    await taken(ana, result);
    labs.dot = result.recordId;
    for (const hoursAgo of [72, 48, 24]) await visitAt(ana, dot, hoursAgo);
  });
  afterAll(() => h.close());

  it('carries the group’s alerts, active and ended, oldest first, as records with their versions, alike on the chart and in the phone’s cache', async () => {
    const chart = await chartAs(ana.token, ash);
    const expected = [alerts.safety!, alerts.clinical!, alerts.marked!, alerts.twin!];
    expect(idsOf(chart.alerts)).toEqual(expected);
    // Whole, as the records read sends each, so the phone imports it as a record and can end it.
    const synced = await syncedAs(ana.token, 'patient_alert', expected);
    expect(chart.alerts).toEqual(expected.map((id) => synced.find((s) => s.id === id)));
    const ended = chart.alerts!.find((a) => a.id === alerts.clinical)!;
    expect(ended.status).toBe('ended');
    expect(ended.fields.ended!.value).toEqual({ reason: END_REASON });
    // The phone's cache, and the twin's ID, answer the group's alerts alike.
    expect((await cachedAs(ana.token, ash)).alerts).toEqual(chart.alerts);
    expect((await chartAs(ana.token, twin)).alerts).toEqual(chart.alerts);
    expect((await cachedAs(ana.token, twin)).alerts).toEqual(chart.alerts);
    // A chart with none sends an empty list, so a phone lets go of the alerts it held.
    expect((await chartAs(ana.token, eve)).alerts).toEqual([]);
    expect((await cachedAs(ana.token, eve)).alerts).toEqual([]);
  });

  it('leaves out an alert marked sensitive for a reader without the sensitive projection, and keeps it for its author', async () => {
    const unmarked = [alerts.safety!, alerts.clinical!, alerts.twin!];
    expect(idsOf((await chartAs(dee.token, ash)).alerts)).toEqual(unmarked);
    expect(idsOf((await cachedAs(dee.token, ash)).alerts)).toEqual(unmarked);
    expect(idsOf((await chartAs(billing.token, ash)).alerts)).toEqual(unmarked);
    // The sensitive projection reads it, whoever wrote it.
    expect(idsOf((await chartAs(bo.token, ash)).alerts)).toContain(alerts.marked);
    // Rae wrote one, then lost the projection: theirs stays theirs to read, and no one else's shows.
    await setRole(h, t, rae.membershipId, 'billing_data');
    expect(idsOf((await chartAs(rae.token, cy)).alerts)).toEqual([alerts.rae]);
    expect(idsOf((await chartAs(rae.token, ash)).alerts)).toEqual(unmarked);
    expect(idsOf((await chartAs(billing.token, cy)).alerts)).toEqual([]);
    expect(idsOf((await chartAs(bo.token, cy)).alerts)).toEqual([alerts.rae]);
  });

  it('carries the group’s lab orders of the last 7 days the reader may read, voided ones too, oldest first, and no other order', async () => {
    const chart = await chartAs(ana.token, ash);
    const expected = [labs.edgeIn!, labs.voided!, labs.sensitive!, labs.twin!, labs.ahead!];
    expect(idsOf(chart.labOrders)).toEqual(expected);
    expect(idsOf(chart.labOrders)).not.toContain(gauze);
    // Whole, as the records read sends each.
    const synced = await syncedAs(ana.token, 'encounter_order', expected);
    expect(chart.labOrders).toEqual(expected.map((id) => synced.find((s) => s.id === id)));
    expect(chart.labOrders!.find((o) => o.id === labs.voided)!.fields.voided!.value).toEqual({
      reason: VOID_REASON,
    });
    expect((await cachedAs(ana.token, ash)).labOrders).toEqual(chart.labOrders);
    expect((await chartAs(ana.token, twin)).labOrders).toEqual(chart.labOrders);

    // Without the sensitive key, the pregnancy test is left out, and a void's reason with it.
    const unmarked = expected.filter((id) => id !== labs.sensitive);
    for (const reader of [dee, billing]) {
      const theirs = await chartAs(reader.token, ash);
      expect(idsOf(theirs.labOrders)).toEqual(unmarked);
      expect(theirs.labOrders!.find((o) => o.id === labs.voided)!.fields.voided!.value).toEqual({});
      expect(JSON.stringify(theirs)).not.toContain(VOID_REASON);
      expect((await cachedAs(reader.token, ash)).labOrders).toEqual(theirs.labOrders);
    }
    const dees = await syncedAs(dee.token, 'encounter_order', unmarked);
    expect((await chartAs(dee.token, ash)).labOrders).toEqual(
      unmarked.map((id) => dees.find((s) => s.id === id)),
    );
    expect((await chartAs(ana.token, eve)).labOrders).toEqual([]);
  });

  it('draws New test result from a result five days ago in the fourth visit back, on the chart and in the cache, and from no sensitive one for Billing/Data', async () => {
    const cached = await cachedAs(ana.token, dot);
    // The phone holds the last three visits in full; the result is in none of them.
    expect(cached.recentVisits).toHaveLength(3);
    expect(cached.recentVisits!.flatMap((v) => idsOf(v.records))).not.toContain(labs.dot);
    expect(idsOf(cached.labOrders)).toEqual([labs.dot]);
    expect(bannersOf(cached)).toEqual([{ key: 'new_test_result', tone: 'info' }]);
    const chart = await chartAs(ana.token, dot);
    expect(idsOf(chart.labOrders)).toEqual([labs.dot]);
    expect(bannersOf(chart)).toEqual([{ key: 'new_test_result', tone: 'info' }]);
    // Billing/Data reads Medical results by their codes, but no sensitive item's.
    expect(bannersOf(await chartAs(billing.token, dot))).toEqual([{ key: 'new_test_result', tone: 'info' }]);
    for (const answer of [await chartAs(billing.token, cy), await cachedAs(billing.token, cy)]) {
      expect(answer.labOrders).toEqual([]);
      expect(bannersOf(answer)).toEqual([]);
    }
    expect(idsOf((await cachedAs(bo.token, cy)).labOrders)).toEqual([labs.cy]);
  });

  it('logs each lab order sent as a view of its own patient, and none it leaves out', async () => {
    const portal = await auditMark(h);
    const chart = await chartAs(dee.token, ash);
    const views = (await expectAudit(h, 'patient.viewed', { after: portal, teamId: t.teamId })).filter(
      (v) => v.entity === 'encounter_order',
    );
    expect(idsOf(chart.labOrders)).toEqual([labs.edgeIn, labs.voided, labs.twin, labs.ahead]);
    expect(views.map((v) => v.entityId)).toEqual(idsOf(chart.labOrders));
    for (const v of views) {
      expect(v.actorUserId).toBe(dee.userId);
      expect(v.patientId).toBe(v.entityId === labs.twin ? twin : ash);
      expect(v.details).toEqual({ source: 'portal' });
    }
    const cache = await auditMark(h);
    const cached = await cachedAs(dee.token, ash);
    const cacheViews = (await expectAudit(h, 'patient.viewed', { after: cache, teamId: t.teamId })).filter(
      (v) => v.entity === 'encounter_order',
    );
    for (const id of idsOf(cached.labOrders))
      expect(cacheViews.filter((v) => v.entityId === id).map((v) => v.details)).toContainEqual({
        source: 'cache',
      });
    // Nothing of what dee may not read: the pregnancy test, the old results and the gauze line.
    const named = cacheViews.map((v) => v.entityId);
    for (const id of [labs.sensitive, labs.tooOld, labs.edgeOut]) expect(named).not.toContain(id);
    expect(views.map((v) => v.entityId)).not.toContain(gauze);
  });

  it('refuses the chart when a lab order’s view cannot be logged', async () => {
    const refused = await withAuditRefused(
      h,
      'patient.viewed',
      async () => [
        await call(h, `/v1/patients/${ash}`, { token: dee.token, teamId: t.teamId }),
        await call(h, '/v1/patients/charts', {
          method: 'POST',
          token: dee.token,
          teamId: t.teamId,
          json: { patientIds: [dot], reason: 'opened' },
        }),
      ],
      'encounter_order',
    );
    for (const r of refused) {
      expect(r.status).toBe(500);
      expect(JSON.stringify(r.body)).not.toContain(labs.edgeIn);
      expect(JSON.stringify(r.body)).not.toContain(labs.dot);
    }
    // A chart with no lab order logs none, so it still reads.
    const quiet = await withAuditRefused(
      h,
      'patient.viewed',
      () => call(h, `/v1/patients/${eve}`, { token: dee.token, teamId: t.teamId }),
      'encounter_order',
    );
    expect(quiet.status).toBe(200);
  });

  it('reads only the team’s own alerts and lab orders, on the bypass scope', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const other = await secondTeam(h);
      const zed = await clinician(h, other, 'zed@example.com', 'Zed (demo)', 'attending');
      const theirIds = await platformIds(h, other.teamId);
      const theirs = (await createPatient(h, other.teamId, zed.id, { preferredName: 'Demo Bo' })).id;
      const theirVisit = await zed.phone.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'medical', patientId: theirs },
        deviceTime: at(3),
      });
      await taken(zed, theirVisit);
      await taken(
        zed,
        await zed.phone.change({
          entity: 'encounter_order',
          op: 'create',
          value: {
            encounterId: theirVisit.recordId,
            itemId: theirIds['item.glucose_test']!,
            itemVersion: 1,
            quantity: 1,
            locationId: null,
            outingId: null,
            source: 'manual',
            bundleId: null,
            bundleVersion: null,
            mapId: null,
            noteId: null,
            labResult: '140',
            lot: null,
            expiry: null,
            allergyOverride: null,
          },
          deviceTime: at(2),
        }),
        await alert(zed, theirs, 'safety', 2),
      );
      const scope = () => bypass.scope(t.teamId, 'ana@example.com');
      const mine = await getChart(await scope(), dot);
      expect(idsOf(mine.labOrders as Snapshot[])).toEqual([labs.dot]);
      expect(mine.alerts).toEqual([]);
      const bundle = await fetchCharts(await scope(), { patientIds: [ash, theirs], reason: 'opened' });
      expect(bundle.charts.map((c) => c.canonicalId)).toEqual([ash]);
      expect(bundle.missing).toEqual([theirs]);
      expect(idsOf(bundle.charts[0]!.alerts as Snapshot[])).toEqual([
        alerts.safety,
        alerts.clinical,
        alerts.marked,
        alerts.twin,
      ]);
      await expect(getChart(await scope(), theirs)).rejects.toThrow();
    } finally {
      await bypass.end();
    }
  });
});

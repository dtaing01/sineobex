import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readVisit } from '../src/encounters/read.ts';
import { bypassRowSecurity } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import { withAuditRefused } from './inventory-fixtures.ts';
import { auditMark, createPatient, expectAudit, memberWith, type Member } from './patient-fixtures.ts';
import { platformIds } from './presets-fixtures.ts';
import {
  call,
  clinician,
  secondTeam,
  setupTeam,
  visitOf,
  type Change,
  type Clinician,
  type Team,
  type Visit,
} from './sync-fixtures.ts';

// The orders made at a visit, in the visit read's records (phase 6 design 5.1, 7; I2-visit-orders):
// each order the one order rule (orderShown) gives the reader, as a record snapshot with its
// versions, so a void can be sent from it; one the reader may not see is absent; a void's reason
// goes to the order's author and a Program Admin only. Each order shown is logged patient.viewed on
// its entity and id, as every record made at a visit is, and the phone's cached chart carries the
// same in its recent visits. Every person, item and reason is made up.

const VOID_REASON = 'Demo: charted on the wrong person';

interface Snapshot {
  entity: string;
  id: string;
  fields: Record<string, { value: unknown; version: number }>;
  attributes: Record<string, unknown>;
}

describe('the visit read’s orders', () => {
  let h: Harness;
  let t: Team;
  let ids: Record<string, string>;
  let ana: Clinician;
  /** Views patients and charts, with no sensitive key and no team.manage_users. */
  let dee: Member;
  /** A Program Admin's key besides: reads a void's reason. */
  let mgr: Member;
  let patientId: string;
  let visit: Visit;
  const made: Record<'plain' | 'sensitive' | 'voided', string> = { plain: '', sensitive: '', voided: '' };

  const orderValue = (itemId: string, at: Visit = visit) => ({
    encounterId: at.encounterId,
    itemId,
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
  const order = (c: Clinician, itemId: string, at: Visit = visit) =>
    c.phone.change({ entity: 'encounter_order', op: 'create', value: orderValue(itemId, at) });
  const taken = async (c: Clinician, ...changes: Change[]) => {
    const answers = await c.send(...changes);
    expect(
      answers.map((r) => r.status),
      JSON.stringify(answers),
    ).toEqual(changes.map(() => 'accepted'));
  };

  const visitAs = async (token: string, encounterId = visit.encounterId) => {
    const r = await call(h, `/v1/encounters/${encounterId}`, { token, teamId: t.teamId });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body as unknown as { records: Snapshot[]; recordsOnAnotherChart: string[] };
  };
  const ordersOf = (records: Snapshot[]) =>
    Object.fromEntries(records.filter((r) => r.entity === 'encounter_order').map((r) => [r.id, r]));

  beforeAll(async () => {
    h = await createHarness();
    t = await setupTeam(h);
    ids = await platformIds(h, t.teamId);
    ana = await clinician(h, t, 'ana@example.com', 'Ana (demo)', 'attending');
    dee = await memberWith(h, t.teamId, ['patients.view', 'encounters.chart'], { credential: 'attending' });
    mgr = await memberWith(h, t.teamId, ['team.manage_users', 'patients.view', 'encounters.chart'], {
      credential: 'attending',
    });
    patientId = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Ash' })).id;
    visit = await visitOf(ana, patientId);
    const plain = await order(ana, ids['item.gauze']!);
    const sensitive = await order(ana, ids['item.injection_kit']!);
    const voided = await order(ana, ids['item.gauze']!);
    await taken(ana, plain, sensitive, voided);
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
    made.plain = plain.recordId;
    made.sensitive = sensitive.recordId;
    made.voided = voided.recordId;
  });
  afterAll(() => h.close());

  it('lists each order made at the visit as a record with its versions, as its author may see it', async () => {
    const read = await visitAs(ana.token);
    const orders = ordersOf(read.records);
    expect(Object.keys(orders).sort()).toEqual([made.plain, made.sensitive, made.voided].sort());
    // Whole, as the records read sends it, so a void can be sent from it.
    const synced = await call(h, '/v1/sync/records', {
      method: 'POST',
      token: ana.token,
      teamId: t.teamId,
      json: { records: Object.keys(orders).map((id) => ({ entity: 'encounter_order', id })) },
    });
    expect(synced.status).toBe(200);
    for (const s of (synced.body as unknown as { records: Snapshot[] }).records)
      expect(orders[s.id]).toEqual(s);
    expect(orders[made.voided]!.fields.voided!.value).toEqual({ reason: VOID_REASON });
    expect(orders[made.plain]!.fields.voided!.value).toBeNull();
    expect(read.recordsOnAnotherChart).toEqual([]);
  });

  it('leaves out an order the reader may not see, and a void’s reason that is not theirs to read', async () => {
    const dees = ordersOf((await visitAs(dee.token)).records);
    expect(Object.keys(dees).sort()).toEqual([made.plain, made.voided].sort());
    expect(dees[made.voided]!.fields.voided!.value).toEqual({});
    // A Program Admin reads why it was voided.
    const mgrs = ordersOf((await visitAs(mgr.token)).records);
    expect(Object.keys(mgrs).sort()).toEqual([made.plain, made.voided].sort());
    expect(mgrs[made.voided]!.fields.voided!.value).toEqual({ reason: VOID_REASON });
    expect(JSON.stringify(await visitAs(dee.token))).not.toContain(VOID_REASON);
  });

  it('logs each order shown as a view of its patient, and none it leaves out', async () => {
    const mark = await auditMark(h);
    await visitAs(dee.token);
    const views = await expectAudit(h, 'patient.viewed', { after: mark, teamId: t.teamId });
    const orderViews = views.filter((v) => v.entity === 'encounter_order');
    expect(orderViews.map((v) => v.entityId).sort()).toEqual([made.plain, made.voided].sort());
    for (const v of orderViews) {
      expect(v).toMatchObject({ actorUserId: dee.userId, patientId });
      expect(v.details).toEqual({ source: 'portal' });
    }
  });

  it('refuses the read when an order’s view cannot be logged', async () => {
    const bare = await visitOf(ana, patientId);
    const refused = await withAuditRefused(h, 'patient.viewed', () =>
      call(h, `/v1/encounters/${visit.encounterId}`, { token: dee.token, teamId: t.teamId }),
    );
    expect(refused.status).toBe(500);
    expect(JSON.stringify(refused.body)).not.toContain(made.plain);
    // A visit with no record made at it logs no patient.viewed, so it still reads.
    const quiet = await withAuditRefused(h, 'patient.viewed', () =>
      call(h, `/v1/encounters/${bare.encounterId}`, { token: dee.token, teamId: t.teamId }),
    );
    expect(quiet.status).toBe(200);
  });

  it('carries the same orders in the phone’s cached chart, each visit as the visit read answers it', async () => {
    const r = await call(h, '/v1/patients/charts', {
      method: 'POST',
      token: dee.token,
      teamId: t.teamId,
      json: { patientIds: [patientId], reason: 'opened' },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    const charts = (
      r.body as unknown as { charts: { recentVisits: { encounterId: string; records: Snapshot[] }[] }[] }
    ).charts;
    const cached = charts[0]!.recentVisits.find((v) => v.encounterId === visit.encounterId)!;
    expect(Object.keys(ordersOf(cached.records)).sort()).toEqual([made.plain, made.voided].sort());
  });

  it('reads only the team’s own visit and its orders, on the bypass scope', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const other = await secondTeam(h);
      const zed = await clinician(h, other, 'zed@example.com', 'Zed (demo)', 'attending');
      const theirPatient = (await createPatient(h, other.teamId, zed.id, { preferredName: 'Demo Bo' })).id;
      const theirVisit = await visitOf(zed, theirPatient);
      const theirIds = await platformIds(h, other.teamId);
      await taken(zed, await order(zed, theirIds['item.gauze']!, theirVisit));
      const scope = await bypass.scope(t.teamId, 'ana@example.com');
      const mine = await readVisit(scope, visit.encounterId);
      expect(
        mine.records
          .filter((r) => r.entity === 'encounter_order')
          .map((r) => r.id)
          .sort(),
      ).toEqual([made.plain, made.sensitive, made.voided].sort());
      await expect(
        readVisit(await bypass.scope(t.teamId, 'ana@example.com'), theirVisit.encounterId),
      ).rejects.toThrow();
    } finally {
      await bypass.end();
    }
  });
});

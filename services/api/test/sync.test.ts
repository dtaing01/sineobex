import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TeamScope } from '../src/auth/context.ts';
import { PERMISSION_KEYS } from '../src/auth/permissions.ts';
import { ApiError } from '../src/lib/errors.ts';
import type * as FieldReviews from '../src/patients/field-reviews.ts';
import type * as Flags from '../src/patients/flags.ts';
import type * as IdLinks from '../src/patients/id-links.ts';
import type * as ProblemsAdmin from '../src/patients/problems-admin.ts';
import { valueHash } from '../src/sync/canonical.ts';
import { listDevices, MAX_PENDING_PER_PERSON, registerDevice, requestWipe } from '../src/sync/devices.ts';
import { RULES } from '../src/sync/entities/index.ts';
import { push as pushOnBypass } from '../src/sync/push.ts';
import { MAX_NOTE_FIELDS } from '../src/sync/records.ts';
import {
  decideQuarantine,
  fetchRecords,
  listNotices,
  listQuarantine,
  markNoticeRead,
  QUARANTINE_PAGE_SIZE,
} from '../src/sync/review.ts';
import type { AnyRecordEntityName } from '../src/sync/schemas.ts';
import { bypassRowSecurity, type Bypass } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import { createPatient } from './patient-fixtures.ts';
import { platformIds } from './presets-fixtures.ts';
import {
  addMember,
  call,
  clinician,
  createProblem,
  FakePhone,
  finishNote,
  handOver,
  heldHash,
  intakeValue,
  noteOn,
  push,
  register,
  removedPhone,
  removedPhones,
  results,
  secondTeam,
  setRole,
  setupTeam,
  TEST_MEDICAL,
  TEST_NOTE,
  TEST_NOTE_TYPES,
  visitOf,
  type Change,
  type Clinician,
  type HeldNote,
  type Team,
} from './sync-fixtures.ts';

describe('phase 2 sync: receipts, reconciliation, quarantine, devices', () => {
  let h: Harness;
  let t: Team;
  let phoneA: FakePhone;
  let phoneB: FakePhone;

  beforeAll(async () => {
    h = await createHarness();
    t = await setupTeam(h);
    phoneA = await FakePhone.create();
    phoneB = await FakePhone.create();
    await register(h, phoneA, t.aToken, t.teamId);
    await register(h, phoneB, t.bToken, t.teamId);
  });
  afterAll(() => h.close());

  const count = async (table: string, where = 'true') =>
    Number(
      (await h.scratch.owner.unsafe(`select count(*)::int as n from sineobex.${table} where ${where}`))[0]!.n,
    );

  const auditActions = async (prefix: string) => {
    const r = await call(h, '/v1/team/audit/search', {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { actionPrefix: prefix, limit: 200 },
    });
    expect(r.status).toBe(200);
    return r.body.entries as {
      action: string;
      details: Record<string, unknown>;
      deviceTime: string | null;
    }[];
  };

  type QueueItem = { id: string; changeId: string; reason: string; value: unknown; user: { userId: string } };
  type QueuePage = {
    items: QueueItem[];
    nextAfterId: string | null;
    people: { userId: string; displayName: string }[];
  };

  /** One page of the review queue, as the admin (or whoever [token] is) sees it. */
  const queuePage = async (query: Record<string, string> = {}, token = t.adminToken) => {
    const r = await call(h, `/v1/team/quarantine?${new URLSearchParams(query)}`, { token, teamId: t.teamId });
    expect(r.status).toBe(200);
    return r.body as unknown as QueuePage;
  };

  /** Rejections the devices page shows as open for [phone]. */
  const openRejections = async (phone: FakePhone) =>
    (
      (await call(h, '/v1/team/devices', { token: t.adminToken, teamId: t.teamId })).body as unknown as {
        id: string;
        openRejections: number;
      }[]
    ).find((d) => d.id === phone.deviceId)!.openRejections;

  /** The change that settled each of these receipts, or null while it is open. */
  const resolvedBy = async (...changes: { changeId: string }[]) =>
    Promise.all(
      changes.map(
        async (c) =>
          (
            await h.scratch.owner<{ by: string | null }[]>`
              select resolved_by_change as by from sineobex.sync_changes where change_id = ${c.changeId}`
          )[0]!.by,
      ),
    );

  /** The answer for a change under an ID the server holds for another change: never stored. */
  const reused = (changeId: string) => ({
    changeId,
    status: 'rejected',
    reason: 'validation',
    message:
      'The server already holds another change under this one’s ID, so it can’t take this one. Tell a Program Admin.',
    details: { problem: 'change_id_reused' },
  });

  /** Removes a member from the team, as the members page does. */
  const remove = async (membershipId: string) => {
    const r = await call(h, `/v1/team/members/${membershipId}/remove`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { reason: 'Left the program' },
    });
    expect(r.status).toBe(200);
  };

  /** A draft encounter with one note on phone A, synced. Returns the IDs. */
  async function syncedDraft(data: Record<string, unknown> = {}) {
    const encounter = await phoneA.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
    const note = await phoneA.change({
      entity: 'encounter_note',
      op: 'create',
      value: { encounterId: encounter.recordId, ...TEST_NOTE, data },
    });
    const r = await push(h, phoneA, t.aToken, t.teamId, [encounter, note]);
    expect(results(r.body).map((x) => x.status)).toEqual(['accepted', 'accepted']);
    return { encounterId: encounter.recordId, noteId: note.recordId };
  }

  describe('devices', () => {
    it('registers once per key; a retry is fine, a different key or person is refused', async () => {
      const phone = await FakePhone.create();
      expect((await register(h, phone, t.aToken, t.teamId)).status).toBe(201);
      expect((await register(h, phone, t.aToken, t.teamId)).status).toBe(200);
      const other = await FakePhone.create();
      const swapped = await call(h, '/v1/devices', {
        method: 'POST',
        token: t.aToken,
        teamId: t.teamId,
        json: {
          deviceId: phone.deviceId,
          platform: 'android',
          appVersion: '0.2.0',
          publicKey: other.publicKey,
        },
      });
      expect(swapped.status).toBe(409);
      const stolen = await call(h, '/v1/devices', {
        method: 'POST',
        token: t.bToken,
        teamId: t.teamId,
        json: {
          deviceId: phone.deviceId,
          platform: 'android',
          appVersion: '0.2.0',
          publicKey: phone.publicKey,
        },
      });
      expect(stolen.status).toBe(409);
    });

    it('refuses a push from a phone that is not registered to this person', async () => {
      const unknown = await FakePhone.create();
      const r = await push(h, unknown, t.aToken, t.teamId, []);
      expect(r.status).toBe(409);
      expect(r.body.error?.code).toBe('device_not_registered');
      const notMine = await push(h, phoneB, t.aToken, t.teamId, []);
      expect(notMine.status).toBe(409);
    });

    it('a push with no changes replaces what the phone last reported holding', async () => {
      // Each push reports what the phone held before its batch, so after a batch is confirmed the
      // phone pushes once more with nothing in it. Otherwise the devices page, and the wipe panel,
      // go on showing work the server already has as waiting on the phone.
      const phone = await FakePhone.create();
      await register(h, phone, t.aToken, t.teamId);
      const listed = async () =>
        (
          (await call(h, '/v1/team/devices', { token: t.adminToken, teamId: t.teamId })).body as unknown as {
            id: string;
            unsyncedCounts: Record<string, number>;
            oldestUnsyncedAt: string | null;
            unsyncedStale: boolean;
          }[]
        ).find((d) => d.id === phone.deviceId)!;
      const encounter = await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      const sent = await push(h, phone, t.aToken, t.teamId, [encounter], {
        counts: { encounters: 1 },
        oldest: new Date(h.clock.now.getTime() - 30 * 60 * 60_000).toISOString(),
      });
      expect(results(sent.body).map((x) => x.status)).toEqual(['accepted']);
      expect(await listed()).toMatchObject({ unsyncedCounts: { encounters: 1 }, unsyncedStale: true });

      const report = await push(h, phone, t.aToken, t.teamId, [], { counts: {} });
      expect(report.status).toBe(200);
      expect(results(report.body)).toEqual([]);
      const after = await listed();
      expect(after.unsyncedCounts).toEqual({});
      expect(after.oldestUnsyncedAt).toBeNull();
      expect(after.unsyncedStale).toBe(false);
    });
  });

  describe('confirmed receipts', () => {
    it('charting offline: a batch of creates gets one receipt each, with the server’s hash', async () => {
      const encounter = await phoneA.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'medical', location: { lat: 42.33, lng: -83.05, accuracyM: 12 } },
        deviceTime: '2026-10-20T13:10:00.000Z',
        correctedTime: '2026-10-20T13:10:02.000Z',
      });
      const note = await phoneA.change({
        entity: 'encounter_note',
        op: 'create',
        value: {
          encounterId: encounter.recordId,
          ...TEST_NOTE,
          data: { 'wound.site': 'left forearm' },
        },
      });
      const set = await phoneA.change({
        entity: 'encounter_note',
        recordId: note.recordId,
        op: 'set',
        field: 'data.wound.length_cm',
        value: 2.5,
      });
      const r = await push(h, phoneA, t.aToken, t.teamId, [encounter, note, set]);
      expect(r.status).toBe(200);
      const got = results(r.body);
      expect(got.map((x) => [x.status, x.serverVersion])).toEqual([
        ['accepted', 1],
        ['accepted', 1],
        ['accepted', 1],
      ]);
      expect(got.map((x) => x.hash)).toEqual([encounter.valueHash, note.valueHash, set.valueHash]);

      const [row] = await h.scratch.owner<
        { startedAt: Date; startedDeviceTime: Date; clockVerified: boolean }[]
      >`
        select started_at as "startedAt", started_device_time as "startedDeviceTime", clock_verified as "clockVerified"
        from sineobex.encounters where id = ${encounter.recordId}`;
      // Both times are kept: the corrected time is the record's time, the raw device time stays alongside.
      expect(row!.startedAt.toISOString()).toBe('2026-10-20T13:10:02.000Z');
      expect(row!.startedDeviceTime.toISOString()).toBe('2026-10-20T13:10:00.000Z');
      expect(row!.clockVerified).toBe(true);

      const created = await auditActions('note.');
      expect(created.some((e) => e.action === 'note.created' && e.details.changeId === note.changeId)).toBe(
        true,
      );
    });

    it('killing the app mid-sync: resending what the server already committed returns the same receipts', async () => {
      const encounter = await phoneA.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'non_medical' },
      });
      const audit = await phoneA.change({
        entity: 'audit',
        op: 'append',
        value: { action: 'patient.searched', resultCount: 3 },
      });
      const first = await push(h, phoneA, t.aToken, t.teamId, [encounter]);
      const auditBefore = await count('audit_events');
      // The app died before storing the receipt; it sends the same change again with one more.
      const again = await push(h, phoneA, t.aToken, t.teamId, [encounter, audit]);
      expect(results(again.body)[0]).toEqual(results(first.body)[0]);
      expect(results(again.body)[1]!.status).toBe('accepted');
      expect(await count('encounters', `id = '${encounter.recordId}'`)).toBe(1);
      // Only the new change was audited.
      expect(await count('audit_events')).toBe(auditBefore + 1);
      const third = await push(h, phoneA, t.aToken, t.teamId, [encounter, audit]);
      expect(results(third.body)).toEqual(results(again.body));
      expect(await count('audit_events')).toBe(auditBefore + 1);
    });

    it('a server failure mid-batch keeps order: nothing after the failure is processed', async () => {
      const ok = await phoneA.change({ entity: 'audit', op: 'append', value: { action: 'note.viewed' } });
      const failing = await phoneA.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      const after = await phoneA.change({ entity: 'audit', op: 'append', value: { action: 'note.viewed' } });
      await h.scratch.owner.unsafe('revoke insert on sineobex.field_history from sineobex_app');
      try {
        const r = await push(h, phoneA, t.aToken, t.teamId, [ok, failing, after]);
        expect(r.status).toBe(200);
        expect(results(r.body).map((x) => x.changeId)).toEqual([ok.changeId]);
      } finally {
        await h.scratch.owner.unsafe('grant insert on sineobex.field_history to sineobex_app');
      }
      const retry = await push(h, phoneA, t.aToken, t.teamId, [ok, failing, after]);
      expect(results(retry.body).map((x) => x.status)).toEqual(['accepted', 'accepted', 'accepted']);
      expect(await count('encounters', `id = '${failing.recordId}'`)).toBe(1);
    });

    it('a value that arrives with the wrong hash is not stored, so it can be sent again', async () => {
      const change = await phoneA.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      const damaged = { ...change, valueHash: await valueHash({ kind: 'non_medical' }) };
      const r = await push(h, phoneA, t.aToken, t.teamId, [damaged]);
      expect(results(r.body)[0]).toMatchObject({ status: 'rejected', reason: 'hash_mismatch' });
      expect(await count('sync_changes', `change_id = '${change.changeId}'`)).toBe(0);
      const fixed = await push(h, phoneA, t.aToken, t.teamId, [change]);
      expect(results(fixed.body)[0]).toMatchObject({ status: 'accepted', hash: change.valueHash });
    });

    it('a receipt answers only its own change: the same value for another record, field, op or entity under its ID is refused', async () => {
      // Review finding SA-3: the hash covers only the value, so a change naming another record (or
      // field, op or entity) with an equal value, under an ID the server already held, was answered
      // "accepted" with the phone's own hash, and the phone let go of a change never applied.
      const a = await phoneA.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      const b = await phoneA.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      const created = await push(h, phoneA, t.aToken, t.teamId, [a, b]);
      expect(results(created.body).map((r) => r.status)).toEqual(['accepted', 'accepted']);
      const value = 'Demo: seen at the shelter door';
      const onA = await phoneA.change({
        entity: 'encounter',
        recordId: a.recordId,
        op: 'set',
        field: 'summary',
        value,
        baseVersion: 1,
      });
      const [answer] = results((await push(h, phoneA, t.aToken, t.teamId, [onA])).body);
      expect(answer).toMatchObject({ status: 'accepted', hash: onA.valueHash });

      // Each names something other than onA in one place only.
      const elsewhere = {
        entity: { entity: 'patient', recordId: a.recordId, op: 'set', field: 'summary' },
        record: { entity: 'encounter', recordId: b.recordId, op: 'set', field: 'summary' },
        op: { entity: 'encounter', recordId: a.recordId, op: 'create', field: 'summary' },
        field: { entity: 'encounter', recordId: a.recordId, op: 'set', field: 'locationText' },
      } as const;
      for (const [differs, target] of Object.entries(elsewhere)) {
        const sent = {
          ...(await phoneA.change({ ...target, value, baseVersion: 1 })),
          changeId: onA.changeId,
        };
        expect(sent.valueHash).toBe(onA.valueHash);
        const [got] = results((await push(h, phoneA, t.aToken, t.teamId, [sent])).body);
        expect(got, `another ${differs}`).toEqual(reused(onA.changeId));
      }
      const visits = await h.scratch.owner<
        { id: string; summary: string | null; locationText: string | null }[]
      >`
        select id, summary, location_text as "locationText" from sineobex.encounters
        where id in (${a.recordId}, ${b.recordId})`;
      expect(Object.fromEntries(visits.map((v) => [v.id, [v.summary, v.locationText]]))).toEqual({
        [a.recordId]: [value, null],
        [b.recordId]: [null, null],
      });
      expect(await count('patients', `id = '${a.recordId}'`)).toBe(0);

      // Its own change is still answered from its receipt, however the phone spells its record's ID.
      for (const again of [onA, { ...onA, recordId: onA.recordId.toUpperCase() }]) {
        expect(results((await push(h, phoneA, t.aToken, t.teamId, [again])).body)).toEqual([answer]);
      }
    });

    it('offline reads join the audit chain with their device time', async () => {
      const read = await phoneA.change({
        entity: 'audit',
        op: 'append',
        value: { action: 'patient.viewed', entity: 'patient', entityId: randomUUID() },
        deviceTime: '2026-10-20T12:00:00.000Z',
      });
      await push(h, phoneA, t.aToken, t.teamId, [read]);
      const viewed = (await auditActions('patient.viewed')).find((e) => e.details.changeId === read.changeId);
      expect(viewed?.details.offline).toBe(true);
      expect(new Date(viewed!.deviceTime!).toISOString()).toBe('2026-10-20T12:00:00.000Z');
      const verify = await call(h, '/v1/team/audit/verify', {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: {},
      });
      expect(verify.body.ok).toBe(true);
    });
  });

  describe('rejections', () => {
    it('a rejected change is kept with its reason; the fix links to it and closes it', async () => {
      const bad = await phoneA.change({ entity: 'encounter', op: 'create', value: { kind: 'telehealth' } });
      const r = await push(h, phoneA, t.aToken, t.teamId, [bad]);
      expect(results(r.body)[0]).toMatchObject({ status: 'rejected', reason: 'validation' });
      expect(results(r.body)[0]!.details?.problems).toBeDefined();

      const devices = async () =>
        (
          (await call(h, '/v1/team/devices', { token: t.adminToken, teamId: t.teamId })).body as unknown as {
            id: string;
            openRejections: number;
          }[]
        ).find((d) => d.id === phoneA.deviceId)!;
      expect((await devices()).openRejections).toBe(1);

      const fix = await phoneA.change({
        entity: 'encounter',
        recordId: bad.recordId,
        op: 'create',
        value: { kind: 'medical' },
        supersedes: bad.changeId,
      });
      const fixed = await push(h, phoneA, t.aToken, t.teamId, [fix]);
      expect(results(fixed.body)[0]!.status).toBe('accepted');
      expect((await devices()).openRejections).toBe(0);
      const actions = (await auditActions('sync.')).map((e) => e.action);
      expect(actions).toEqual(expect.arrayContaining(['sync.rejected', 'sync.rejection_fixed']));
    });

    it('values Postgres cannot store are lasting rejections, never a stuck queue', async () => {
      const { noteId } = await syncedDraft();
      const nul = await phoneA.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.extra.a',
        value: 'x\u0000y',
      });
      const lone = await phoneA.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.extra.b',
        value: 'x\ud800',
      });
      const fine = await phoneA.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.extra.c',
        value: 'ok',
      });
      const r = await push(h, phoneA, t.aToken, t.teamId, [nul, lone, fine]);
      expect(results(r.body).map((x) => [x.status, x.details?.problem])).toEqual([
        ['rejected', 'unstorable_value'],
        ['rejected', 'unstorable_value'],
        ['accepted', undefined],
      ]);
    });

    it('a base version or a time Postgres can’t hold is refused by name, and the rest of the queue goes on', async () => {
      // Review finding S6: these reached the receipt's insert, failed there with SQLSTATE class 22,
      // which no savepoint turns into a rejection, and stopped the phone's queue on every retry.
      const { noteId } = await syncedDraft();
      const set = (field: string, more: Record<string, unknown> = {}) =>
        phoneA.change({ entity: 'encounter_note', recordId: noteId, op: 'set', field, value: 'ok', ...more });
      const unreadable = [
        await set('data.extra.a', { baseVersion: 2_147_483_648 }),
        await set('data.extra.b', { deviceTime: '0000-01-01T00:00:00.000Z', clockVerified: false }),
        // An offset that carries a time into year 0000, or past 9999.
        await set('data.extra.c', { correctedTime: '0001-01-01T00:30:00+01:00' }),
        await set('data.extra.d', { deviceTime: '9999-12-31T23:30:00-01:00' }),
      ];
      const fine = await set('data.extra.e');
      // The phone reports its oldest unsynced change, which can be one of those.
      const oldest = '0000-01-01T00:00:00.000Z';
      const refused = await push(h, phoneA, t.aToken, t.teamId, [...unreadable, fine], { oldest });
      expect(refused.status).toBe(422);
      expect(refused.body.error?.details?.fields).toEqual([
        { path: 'changes.0.baseVersion', problem: 'too_big' },
        { path: 'changes.1.deviceTime', problem: 'custom' },
        { path: 'changes.2.correctedTime', problem: 'custom' },
        { path: 'changes.3.deviceTime', problem: 'custom' },
      ]);
      // The phone keeps those as rejections it can't send, and sends the rest.
      const rest = await push(h, phoneA, t.aToken, t.teamId, [fine], { oldest });
      expect(rest.status).toBe(200);
      expect(results(rest.body).map((x) => x.status)).toEqual(['accepted']);
      const [device] = await h.scratch.owner<{ oldest: Date | null }[]>`
        select oldest_unsynced_at as oldest from sineobex.devices where id = ${phoneA.deviceId}`;
      expect(device!.oldest).toBeNull();

      // The edges are a phone's: a reset clock reads the epoch, and the largest version fits.
      const edges = [
        await set('data.extra.f', { deviceTime: '1970-01-01T00:00:00.000Z', baseVersion: 2_147_483_647 }),
        await set('data.extra.g', { correctedTime: '9999-12-31T23:59:59.999Z' }),
      ];
      const stored = await push(h, phoneA, t.aToken, t.teamId, edges);
      expect(results(stored.body).map((x) => x.status)).toEqual(['accepted', 'accepted']);
    });

    it('fixing a rejected create also settles the edits that were rejected with it', async () => {
      const note = await phoneA.change({
        entity: 'encounter_note',
        op: 'create',
        value: { encounterId: randomUUID(), ...TEST_NOTE },
      });
      const edit = await phoneA.change({
        entity: 'encounter_note',
        recordId: note.recordId,
        op: 'set',
        field: 'data.care.plan',
        value: 'rest',
        follows: note.changeId,
      });
      const r = await push(h, phoneA, t.aToken, t.teamId, [note, edit]);
      expect(results(r.body).map((x) => x.reason)).toEqual(['stale_reference', 'stale_reference']);
      const { encounterId } = await syncedDraft();
      const fix = await phoneA.change({
        entity: 'encounter_note',
        recordId: note.recordId,
        op: 'create',
        value: { encounterId, ...TEST_NOTE, data: { 'care.plan': 'rest' } },
        supersedes: note.changeId,
      });
      expect(results((await push(h, phoneA, t.aToken, t.teamId, [fix])).body)[0]!.status).toBe('accepted');
      const open = await count(
        'sync_changes',
        `record_id = '${note.recordId}' and status = 'rejected' and resolved_by_change is null`,
      );
      expect(open).toBe(0);
    });

    describe('settling a fix settles everything it covers', () => {
      // Review finding: an accepted fix settled only the change it named, so after a fix of a fix
      // (or a choice made on a fix that met a conflict) the first rejection stayed open, and the
      // devices page said "1 rejected" for a phone that held nothing.
      const place = (lat: number) => ({ lat, lng: -83.05 });
      const setLocation = (phone: FakePhone, recordId: string, lat: number, more = {}) =>
        phone.change({
          entity: 'encounter',
          recordId,
          op: 'set',
          field: 'location',
          value: place(lat),
          ...more,
        });

      /** A fresh phone for [token]'s person, with one synced encounter. */
      async function freshEncounter(token = t.aToken) {
        const phone = await FakePhone.create();
        await register(h, phone, token, t.teamId);
        const encounter = await phone.change({
          entity: 'encounter',
          op: 'create',
          value: { kind: 'medical' },
        });
        expect(results((await push(h, phone, token, t.teamId, [encounter])).body)[0]!.status).toBe(
          'accepted',
        );
        return { phone, recordId: encounter.recordId };
      }

      const statuses = (body: Parameters<typeof results>[0]) => results(body).map((r) => r.status);

      it('a fix of a fix settles the first rejection too', async () => {
        const { phone, recordId } = await freshEncounter();
        // Latitude 95 is off the map: refused as invalid, then refused again after the first fix.
        const first = await setLocation(phone, recordId, 95, { baseVersion: 1 });
        const fix = await setLocation(phone, recordId, 91, { baseVersion: 1, supersedes: first.changeId });
        expect(statuses((await push(h, phone, t.aToken, t.teamId, [first])).body)).toEqual(['rejected']);
        expect(statuses((await push(h, phone, t.aToken, t.teamId, [fix])).body)).toEqual(['rejected']);
        expect(await openRejections(phone)).toBe(2);

        const again = await setLocation(phone, recordId, 42.33, { baseVersion: 1, supersedes: fix.changeId });
        expect(statuses((await push(h, phone, t.aToken, t.teamId, [again])).body)).toEqual(['accepted']);
        expect(await resolvedBy(first, fix)).toEqual([again.changeId, again.changeId]);
        expect(await openRejections(phone)).toBe(0);
        const logged = (await auditActions('sync.rejection_fixed')).find(
          (e) => e.details.fixedBy === again.changeId,
        );
        expect((logged?.details.changeIds as string[]).sort()).toEqual([first.changeId, fix.changeId].sort());
      });

      it('a choice made on a fix that met a conflict settles the rejection it fixed', async () => {
        const { phone, recordId } = await freshEncounter();
        const first = await setLocation(phone, recordId, 95, { baseVersion: 1 });
        expect(statuses((await push(h, phone, t.aToken, t.teamId, [first])).body)).toEqual(['rejected']);
        // A teammate sets the location meanwhile, so the fix meets their value.
        const theirs = await setLocation(phoneB, recordId, 42.1, { baseVersion: 1 });
        expect(statuses((await push(h, phoneB, t.bToken, t.teamId, [theirs])).body)).toEqual(['accepted']);
        const fix = await setLocation(phone, recordId, 42.33, { baseVersion: 1, supersedes: first.changeId });
        expect(statuses((await push(h, phone, t.aToken, t.teamId, [fix])).body)).toEqual(['conflict']);

        const choice = await setLocation(phone, recordId, 42.33, {
          baseVersion: 2,
          conflictOf: fix.changeId,
          resolution: 'replace',
        });
        expect(statuses((await push(h, phone, t.aToken, t.teamId, [choice])).body)).toEqual(['accepted']);
        expect(await resolvedBy(first, fix)).toEqual([choice.changeId, choice.changeId]);
        expect(await openRejections(phone)).toBe(0);
      });

      it('a choice settles what the phone folded into it on that field, and nothing sent later or elsewhere', async () => {
        // The phone folds every unsettled change to the field into a fix or a choice, linked or not:
        // here an invalid edit sent with a conflicting one, both before the choice.
        const { phone, recordId } = await freshEncounter();
        const otherPhone = await FakePhone.create();
        await register(h, otherPhone, t.aToken, t.teamId);
        const theirs = await setLocation(phoneB, recordId, 42.1, { baseVersion: 1 });
        await push(h, phoneB, t.bToken, t.teamId, [theirs]);
        const mine = await setLocation(phone, recordId, 42.33, { baseVersion: 1 });
        const typo = await setLocation(phone, recordId, 95, { baseVersion: 1, follows: mine.changeId });
        const elsewhere = await setLocation(otherPhone, recordId, 96, { baseVersion: 1 });
        expect(statuses((await push(h, phone, t.aToken, t.teamId, [mine, typo])).body)).toEqual([
          'conflict',
          'rejected',
        ]);
        expect(statuses((await push(h, otherPhone, t.aToken, t.teamId, [elsewhere])).body)).toEqual([
          'rejected',
        ]);

        const choice = await setLocation(phone, recordId, 42.33, {
          baseVersion: 2,
          conflictOf: mine.changeId,
          resolution: 'replace',
        });
        const later = await setLocation(phone, recordId, 97, { baseVersion: 3 });
        expect(statuses((await push(h, phone, t.aToken, t.teamId, [choice, later])).body)).toEqual([
          'accepted',
          'rejected',
        ]);
        expect(await resolvedBy(mine, typo, later, elsewhere)).toEqual([
          choice.changeId,
          choice.changeId,
          null,
          null,
        ]);
        expect(await openRejections(phone)).toBe(1);
        expect(await openRejections(otherPhone)).toBe(1);
      });

      it('links lead to the person’s changes under the phone’s earlier ID, never to anyone else’s or another team’s', async () => {
        // A phone whose ID is spent (wiped on the server) keeps its work and sends it under a new
        // ID, so a fix can name a rejection the earlier ID got.
        const { phone: before, recordId } = await freshEncounter();
        const after = await FakePhone.create();
        await register(h, after, t.aToken, t.teamId);
        const first = await setLocation(before, recordId, 95, { baseVersion: 1 });
        expect(statuses((await push(h, before, t.aToken, t.teamId, [first])).body)).toEqual(['rejected']);
        const fix = await setLocation(after, recordId, 91, { baseVersion: 1, supersedes: first.changeId });
        expect(statuses((await push(h, after, t.aToken, t.teamId, [fix])).body)).toEqual(['rejected']);
        const again = await setLocation(after, recordId, 42.33, { baseVersion: 1, supersedes: fix.changeId });
        expect(statuses((await push(h, after, t.aToken, t.teamId, [again])).body)).toEqual(['accepted']);
        expect(await resolvedBy(first, fix)).toEqual([again.changeId, again.changeId]);
        expect(await openRejections(before)).toBe(0);

        // Through someone else's change, or by someone else's, nothing of the person's is settled.
        const other = await freshEncounter(t.bToken);
        const mine = await setLocation(after, recordId, 96, { baseVersion: 2 });
        expect(statuses((await push(h, after, t.aToken, t.teamId, [mine])).body)).toEqual(['rejected']);
        const theirFix = await setLocation(other.phone, recordId, 91, {
          baseVersion: 2,
          supersedes: mine.changeId,
        });
        expect(statuses((await push(h, other.phone, t.bToken, t.teamId, [theirFix])).body)).toEqual([
          'rejected',
        ]);
        const throughTheirs = await setLocation(after, other.recordId, 42.2, {
          baseVersion: 1,
          supersedes: theirFix.changeId,
        });
        expect(statuses((await push(h, after, t.aToken, t.teamId, [throughTheirs])).body)).toEqual([
          'accepted',
        ]);
        const byThem = await setLocation(other.phone, other.recordId, 42.3, {
          baseVersion: 2,
          supersedes: mine.changeId,
        });
        expect(statuses((await push(h, other.phone, t.bToken, t.teamId, [byThem])).body)).toEqual([
          'accepted',
        ]);
        expect(await resolvedBy(mine, theirFix)).toEqual([null, null]);

        // Links that go round in a circle (only a modified phone sends these) end the walk.
        const closing = await setLocation(after, recordId, 42.4, { baseVersion: 2 });
        const loop = await setLocation(after, other.recordId, 93, {
          baseVersion: 3,
          supersedes: closing.changeId,
        });
        expect(statuses((await push(h, after, t.aToken, t.teamId, [loop])).body)).toEqual(['rejected']);
        const closed = { ...closing, supersedes: loop.changeId };
        expect(statuses((await push(h, after, t.aToken, t.teamId, [closed])).body)).toEqual(['accepted']);
        expect(await resolvedBy(loop)).toEqual([closing.changeId]);
        const self = await setLocation(after, recordId, 42.5, { baseVersion: 3 });
        expect(
          statuses((await push(h, after, t.aToken, t.teamId, [{ ...self, supersedes: self.changeId }])).body),
        ).toEqual(['accepted']);

        // The same person's rejection in another team stays open there.
        const team2 = await secondTeam(h, 'Chain Team', 'chain');
        await addMember(h, team2, 'jordan@example.com', 'Jordan (demo)');
        const away = await FakePhone.create();
        await register(h, away, t.aToken, team2.teamId);
        const elsewhere = await away.change({
          entity: 'encounter',
          op: 'create',
          value: { kind: 'telehealth' },
        });
        expect(statuses((await push(h, away, t.aToken, team2.teamId, [elsewhere])).body)).toEqual([
          'rejected',
        ]);
        const across = await setLocation(after, recordId, 42.6, {
          baseVersion: 4,
          supersedes: elsewhere.changeId,
        });
        expect(statuses((await push(h, after, t.aToken, t.teamId, [across])).body)).toEqual(['accepted']);
        expect(await resolvedBy(elsewhere)).toEqual([null]);
      });
    });

    it('a note for an encounter the server doesn’t have is a stale reference', async () => {
      const note = await phoneA.change({
        entity: 'encounter_note',
        op: 'create',
        value: { encounterId: randomUUID(), ...TEST_NOTE },
      });
      const r = await push(h, phoneA, t.aToken, t.teamId, [note]);
      expect(results(r.body)[0]).toMatchObject({ status: 'rejected', reason: 'stale_reference' });
    });

    it('a note has at most MAX_NOTE_FIELDS data fields, at create and as fields are added', async () => {
      // Review finding: 6,400 keys per note made one push write ~96,000 permanent history rows.
      // An answer in each of many entries of the test note type's repeating section.
      const rowPath = (i: number) => `rows.e${String(i).padStart(7, '0')}.n`;
      const tooMany = Object.fromEntries(
        Array.from({ length: MAX_NOTE_FIELDS + 1 }, (_, i) => [rowPath(i), i]),
      );
      const { encounterId } = await syncedDraft();
      const big = await phoneA.change({
        entity: 'encounter_note',
        op: 'create',
        value: { encounterId, ...TEST_NOTE, data: tooMany },
      });
      expect(results((await push(h, phoneA, t.aToken, t.teamId, [big])).body)[0]).toMatchObject({
        status: 'rejected',
        reason: 'validation',
      });
      const full = Object.fromEntries(Array.from({ length: MAX_NOTE_FIELDS }, (_, i) => [rowPath(i), i]));
      const ok = await phoneA.change({
        entity: 'encounter_note',
        op: 'create',
        value: { encounterId, ...TEST_NOTE, data: full },
      });
      const change = (field: string) =>
        phoneA.change({
          entity: 'encounter_note',
          recordId: ok.recordId,
          op: 'set',
          field,
          value: 1,
          baseVersion: 1,
        });
      const r = await push(h, phoneA, t.aToken, t.teamId, [
        ok,
        await change(`data.${rowPath(0)}`),
        await change(`data.${rowPath(MAX_NOTE_FIELDS)}`),
      ]);
      expect(results(r.body).map((x) => [x.status, x.details?.problem])).toEqual([
        ['accepted', undefined],
        ['accepted', undefined],
        ['rejected', 'too_many_fields'],
      ]);
    });

    it('a signed note keeps a change in history, never applied', async () => {
      // A Medical note, by someone whose credential charts Medical (lifecycle 4.2).
      const doc = await addMember(
        h,
        t,
        'dana.signs@example.com',
        'Dana (demo)',
        'healthcare_staff',
        'attending',
      );
      const phone = await FakePhone.create();
      await register(h, phone, doc.token, t.teamId);
      // A Medical note needs a visit that names a patient (4.4).
      const { id: patientId } = await createPatient(h, t.teamId, t.adminId);
      const encounter = await phone.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'medical', patientId },
      });
      const note = await phone.change({
        entity: 'encounter_note',
        op: 'create',
        value: { encounterId: encounter.recordId, ...TEST_MEDICAL, data: { 'care.plan': 'dress daily' } },
      });
      const made = await push(h, phone, doc.token, t.teamId, [encounter, note]);
      expect(results(made.body).map((x) => x.status)).toEqual(['accepted', 'accepted']);
      const noteId = note.recordId;
      // Signed as the database requires since 0018 and 0019: the sign-off row first, then the note.
      const signoffId = randomUUID();
      await h.scratch.owner`
        insert into sineobex.note_signoffs (id, team_id, note_id, act, effect, content_hash, signer_user_id,
          signer_name, signer_credential, needs_attestation, statement_version, signed_at, clock_verified)
        select ${signoffId}, team_id, id, 'sign', 'signed', ${'ab'.repeat(32)}, author_user_id, 'Demo Signer',
          'attending', false, 'demo-1', now(), true
        from sineobex.encounter_notes where id = ${noteId}`;
      await h.scratch.owner`
        update sineobex.encounter_notes
        set medical = true, status = 'signed', completed_at = now(), completed_by = author_user_id,
            first_signed_at = now(), signoff_id = ${signoffId}
        where id = ${noteId}`;
      const change = await phone.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.care.plan',
        value: 'x',
        baseVersion: 1,
      });
      const r = await push(h, phone, doc.token, t.teamId, [change]);
      // Phase 4 keeps a late change in history instead of refusing it (lifecycle 3.6, 4.4).
      expect(results(r.body)[0]).toMatchObject({
        status: 'accepted',
        details: { outcome: 'history_only', problem: 'note_finished' },
      });
    });

    it('a field outside the record’s fields, or a status of signed, is a validation error', async () => {
      const { encounterId } = await syncedDraft();
      const unknownField = await phoneA.change({
        entity: 'encounter',
        recordId: encounterId,
        op: 'set',
        field: 'startedAt',
        value: '2026-10-20T14:00:00.000Z',
        baseVersion: 1,
      });
      const signed = await phoneA.change({
        entity: 'encounter',
        recordId: encounterId,
        op: 'set',
        field: 'status',
        value: 'signed',
        baseVersion: 1,
      });
      const r = await push(h, phoneA, t.aToken, t.teamId, [unknownField, signed]);
      expect(results(r.body).map((x) => x.reason)).toEqual(['validation', 'validation']);
    });
  });

  describe('two people editing the same draft (Oct 19 reconciliation rule)', () => {
    async function snapshotOf(token: string, noteId: string) {
      const r = await call(h, '/v1/sync/records', {
        method: 'POST',
        token,
        teamId: t.teamId,
        json: { records: [{ entity: 'encounter_note', id: noteId }] },
      });
      expect(r.status).toBe(200);
      return (
        r.body.records as {
          fields: Record<string, { value: unknown; version: number; changedBy: string | null }>;
        }[]
      )[0]!;
    }

    it('different fields merge; a blank server field fills in; the same field with a different value conflicts', async () => {
      const { noteId } = await syncedDraft({ 'care.allergies': '' });
      const seen = await snapshotOf(t.aToken, noteId);
      expect(seen.fields['data.care.allergies']).toMatchObject({ value: '', version: 1 });
      // A teammate's copy holds the answers that count (phase 4 lifecycle 4.4, 6.4): a blank is none.
      expect((await snapshotOf(t.bToken, noteId)).fields['data.care.allergies']).toBeUndefined();

      const aTemp = await phoneA.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.temp_c',
        value: 38.2,
      });
      const aAllergy = await phoneA.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.care.allergies',
        value: 'penicillin',
        baseVersion: 1,
      });
      await push(h, phoneA, t.aToken, t.teamId, [aTemp, aAllergy]);

      // B edited offline from the copy it fetched earlier.
      const bTemp = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.temp_c',
        value: 39.0,
      });
      const bPlan = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.care.plan',
        value: 'recheck in 2 days',
      });
      const bSame = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.care.allergies',
        value: 'penicillin',
        baseVersion: 1,
      });
      const r = await push(h, phoneB, t.bToken, t.teamId, [bTemp, bPlan, bSame]);
      const [temp, plan, same] = results(r.body);
      expect(temp).toMatchObject({
        status: 'conflict',
        server: { value: 38.2, version: 1, changedBy: t.aId },
      });
      expect(plan).toMatchObject({ status: 'accepted', serverVersion: 1 });
      // Already the server's value: accepted without a new version.
      expect(same).toMatchObject({ status: 'accepted', serverVersion: 2 });

      // A third phone fills a field A left blank, without having seen A's version.
      const blank = await phoneA.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.care.followup',
        value: '',
      });
      await push(h, phoneA, t.aToken, t.teamId, [blank]);
      const fill = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.care.followup',
        value: 'clinic Friday',
      });
      const filled = await push(h, phoneB, t.bToken, t.teamId, [fill]);
      expect(results(filled.body)[0]).toMatchObject({ status: 'accepted', serverVersion: 2 });
      const history = await h.scratch.owner<{ kind: string }[]>`
        select kind from sineobex.field_history where record_id = ${noteId} and field = 'data.care.followup' order by version`;
      expect(history.map((x) => x.kind)).toEqual(['set', 'filled_blank']);

      // Retrying the conflicted change shows the server's current value again.
      const retried = await push(h, phoneB, t.bToken, t.teamId, [bTemp]);
      expect(results(retried.body)[0]).toMatchObject({ status: 'conflict', server: { value: 38.2 } });
    });

    it('choosing my value replaces the server’s, logging the replaced value and who approved it', async () => {
      const { noteId } = await syncedDraft({ 'vitals.temp_c': 38.2 });
      const mine = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.temp_c',
        value: 39.1,
      });
      const conflicted = results((await push(h, phoneB, t.bToken, t.teamId, [mine])).body)[0]!;
      expect(conflicted.status).toBe('conflict');

      const choice = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.temp_c',
        value: 39.1,
        baseVersion: conflicted.server!.version,
        conflictOf: mine.changeId,
        resolution: 'replace',
      });
      const r = await push(h, phoneB, t.bToken, t.teamId, [choice]);
      expect(results(r.body)[0]).toMatchObject({ status: 'accepted', serverVersion: 2 });
      const [entry] = await h.scratch.owner<
        { kind: string; value: unknown; previousValue: unknown; approvedBy: string }[]
      >`
        select kind, value, previous_value as "previousValue", approved_by as "approvedBy"
        from sineobex.field_history where record_id = ${noteId} and field = 'data.vitals.temp_c' and version = 2`;
      expect(entry).toEqual({
        kind: 'replaced_after_review',
        value: 39.1,
        previousValue: 38.2,
        approvedBy: t.bId,
      });
      const [receipt] = await h.scratch.owner<{ resolvedBy: string }[]>`
        select resolved_by_change as "resolvedBy" from sineobex.sync_changes where change_id = ${mine.changeId}`;
      expect(receipt!.resolvedBy).toBe(choice.changeId);
    });

    it('a resolution against a value that changed again is a new conflict', async () => {
      const { noteId } = await syncedDraft({ 'vitals.temp_c': 38.2 });
      const mine = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.temp_c',
        value: 39.1,
      });
      await push(h, phoneB, t.bToken, t.teamId, [mine]);
      const aAgain = await phoneA.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.temp_c',
        value: 38.5,
        baseVersion: 1,
      });
      await push(h, phoneA, t.aToken, t.teamId, [aAgain]);
      const stale = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.temp_c',
        value: 39.1,
        baseVersion: 1,
        conflictOf: mine.changeId,
        resolution: 'replace',
      });
      const r = await push(h, phoneB, t.bToken, t.teamId, [stale]);
      expect(results(r.body)[0]).toMatchObject({ status: 'conflict', server: { value: 38.5, version: 2 } });
    });

    it('keeping the server’s value keeps both in history and tells the note’s author', async () => {
      const { noteId } = await syncedDraft({ 'vitals.temp_c': 38.2 });
      const mine = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.temp_c',
        value: 39.1,
      });
      await push(h, phoneB, t.bToken, t.teamId, [mine]);
      const keep = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.temp_c',
        value: 39.1,
        baseVersion: 1,
        conflictOf: mine.changeId,
        resolution: 'keep_server',
      });
      const r = await push(h, phoneB, t.bToken, t.teamId, [keep]);
      expect(results(r.body)[0]).toMatchObject({
        status: 'accepted',
        serverVersion: 1,
        hash: keep.valueHash,
      });
      const snap = await snapshotOf(t.aToken, noteId);
      expect(snap.fields['data.vitals.temp_c']).toMatchObject({ value: 38.2, version: 1 });
      const [kept] = await h.scratch.owner<{ value: unknown; previousValue: unknown }[]>`
        select value, previous_value as "previousValue" from sineobex.field_history
        where record_id = ${noteId} and kind = 'kept_both'`;
      expect(kept).toEqual({ value: 39.1, previousValue: 38.2 });

      const notices = await call(h, '/v1/team/notices', { token: t.aToken, teamId: t.teamId });
      const notice = (notices.body as unknown as { id: string; kind: string; recordId: string }[]).find(
        (n) => n.recordId === noteId,
      );
      expect(notice?.kind).toBe('conflict_resolved');
      expect(
        (
          await call(h, `/v1/team/notices/${notice!.id}/read`, {
            method: 'POST',
            token: t.aToken,
            teamId: t.teamId,
          })
        ).status,
      ).toBe(200);
      // Someone else's notice is not theirs to mark.
      expect(
        (
          await call(h, `/v1/team/notices/${notice!.id}/read`, {
            method: 'POST',
            token: t.bToken,
            teamId: t.teamId,
          })
        ).status,
      ).toBe(404);
    });

    it('keeping a server value that changed again since is a new conflict, and nothing is logged as kept', async () => {
      // Review finding: keep_server was accepted against any version, so a value the person never
      // saw was recorded as the one they approved, and their next edit overwrote it silently.
      const { noteId } = await syncedDraft({ 'vitals.temp_c': 38.2 });
      const mine = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.temp_c',
        value: 39.1,
      });
      await push(h, phoneB, t.bToken, t.teamId, [mine]);
      const aAgain = await phoneA.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.temp_c',
        value: 38.8,
        baseVersion: 1,
      });
      await push(h, phoneA, t.aToken, t.teamId, [aAgain]);
      const keep = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.temp_c',
        value: 39.1,
        baseVersion: 1,
        conflictOf: mine.changeId,
        resolution: 'keep_server',
      });
      const r = await push(h, phoneB, t.bToken, t.teamId, [keep]);
      expect(results(r.body)[0]).toMatchObject({ status: 'conflict', server: { value: 38.8, version: 2 } });
      expect(await count('field_history', `record_id = '${noteId}' and kind = 'kept_both'`)).toBe(0);
    });

    it('a second offline edit to the same field builds on the first instead of conflicting with it', async () => {
      const { noteId } = await syncedDraft();
      const first = await phoneA.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.care.plan',
        value: 'rest',
      });
      const second = await phoneA.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.care.plan',
        value: 'rest and fluids',
        follows: first.changeId,
      });
      const r = await push(h, phoneA, t.aToken, t.teamId, [first, second]);
      expect(results(r.body).map((x) => [x.status, x.serverVersion])).toEqual([
        ['accepted', 1],
        ['accepted', 2],
      ]);
      // An edit to a field the create filled, made before the create was confirmed, builds on it.
      const created = await phoneA.change({
        entity: 'encounter_note',
        op: 'create',
        value: {
          encounterId: (await syncedDraft()).encounterId,
          ...TEST_NOTE,
          data: { 'vitals.temp_c': 38 },
        },
      });
      const edited = await phoneA.change({
        entity: 'encounter_note',
        recordId: created.recordId,
        op: 'set',
        field: 'data.vitals.temp_c',
        value: 38.4,
        follows: created.changeId,
      });
      const both = await push(h, phoneA, t.aToken, t.teamId, [created, edited]);
      expect(results(both.body).map((x) => [x.status, x.serverVersion])).toEqual([
        ['accepted', 1],
        ['accepted', 2],
      ]);
      // Someone else's change can't be "followed".
      const sneaky = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.care.plan',
        value: 'other',
        follows: second.changeId,
      });
      expect(results((await push(h, phoneB, t.bToken, t.teamId, [sneaky])).body)[0]!.status).toBe('conflict');
    });

    it('concurrent pushes to one field are applied one after the other', async () => {
      const { noteId } = await syncedDraft();
      const fromA = await phoneA.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.pulse',
        value: 80,
      });
      const fromB = await phoneB.change({
        entity: 'encounter_note',
        recordId: noteId,
        op: 'set',
        field: 'data.vitals.pulse',
        value: 92,
      });
      const [ra, rb] = await Promise.all([
        push(h, phoneA, t.aToken, t.teamId, [fromA]),
        push(h, phoneB, t.bToken, t.teamId, [fromB]),
      ]);
      const statuses = [results(ra.body)[0]!.status, results(rb.body)[0]!.status].sort();
      expect(statuses).toEqual(['accepted', 'conflict']);
    });
  });

  describe('clock check', () => {
    it('a phone 7 minutes off is flagged once, and unflagged when its clock is right again', async () => {
      const behind = new Date(h.clock.now.getTime() - 7 * 60_000).toISOString();
      const r = await push(h, phoneA, t.aToken, t.teamId, [], { deviceTime: behind });
      expect(r.body.clock).toEqual({ offsetMs: 7 * 60_000, flagged: true });
      await push(h, phoneA, t.aToken, t.teamId, [], { deviceTime: behind });
      const flagged = (await auditActions('device.clock_flagged')).filter(
        (e) => e.details.offsetMs === 420_000,
      );
      expect(flagged).toHaveLength(1);

      const listed = async () =>
        (
          (await call(h, '/v1/team/devices', { token: t.adminToken, teamId: t.teamId })).body as unknown as {
            id: string;
            clockFlagged: boolean;
            clockOffsetMs: number;
          }[]
        ).find((d) => d.id === phoneA.deviceId)!;
      expect(await listed()).toMatchObject({ clockFlagged: true, clockOffsetMs: 420_000 });
      // Work waiting on the phone for more than a day is flagged.
      await push(h, phoneA, t.aToken, t.teamId, [], {
        deviceTime: behind,
        counts: { notes: 1 },
        oldest: new Date(h.clock.now.getTime() - 25 * 60 * 60_000).toISOString(),
      });
      expect(await listed()).toMatchObject({ unsyncedStale: true });
      const right = await push(h, phoneA, t.aToken, t.teamId, []);
      expect(right.body.clock).toEqual({ offsetMs: 0, flagged: false });
      expect((await listed()).clockFlagged).toBe(false);
    });
  });

  describe('clock claims', () => {
    it('a push measured more than 5 minutes off stores none of its times as verified', async () => {
      const ahead = new Date(h.clock.now.getTime() + 10 * 60_000).toISOString();
      const enc = await phoneA.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'medical' },
        deviceTime: ahead,
        correctedTime: ahead,
        clockVerified: true,
      });
      const r = await push(h, phoneA, t.aToken, t.teamId, [enc], { deviceTime: ahead });
      expect(r.body.clock).toMatchObject({ flagged: true });
      expect(results(r.body)[0]!.status).toBe('accepted');
      const [row] = await h.scratch.owner<{ clockVerified: boolean }[]>`
        select clock_verified as "clockVerified" from sineobex.encounters where id = ${enc.recordId}`;
      expect(row!.clockVerified).toBe(false);
      // The next push on a right clock clears the flag again.
      await push(h, phoneA, t.aToken, t.teamId, []);
    });
  });

  describe('audit attribution', () => {
    it('record reads name a phone only when it is the reader’s own', async () => {
      const { noteId } = await syncedDraft();
      const read = (deviceId: string) =>
        call(h, '/v1/sync/records', {
          method: 'POST',
          token: t.aToken,
          teamId: t.teamId,
          deviceId,
          json: { records: [{ entity: 'encounter_note', id: noteId }] },
        });
      expect((await read(phoneB.deviceId)).status).toBe(200);
      expect((await read(phoneA.deviceId)).status).toBe(200);
      const rows = await h.scratch.owner<{ deviceId: string | null }[]>`
        select device_id as "deviceId" from sineobex.audit_events
        where action = 'note.viewed' and entity_id = ${noteId} and actor_user_id = ${t.aId}
        order by seq desc limit 2`;
      // Newest first: A's own phone is named; B's phone, claimed in the header, is not.
      expect(rows.map((r) => r.deviceId)).toEqual([phoneA.deviceId, null]);
    });

    it('sign-ins, acknowledgements and owner actions name a phone only when it is the person’s own', async () => {
      // Review finding: outside a team the header was stored unchecked, so a person could pin
      // their sign-in on a teammate's phone.
      const deviceOf = async (action: string, actor: string) =>
        (
          await h.scratch.owner<{ deviceId: string | null }[]>`
            select device_id as "deviceId" from sineobex.audit_events
            where action = ${action} and actor_user_id = ${actor} order by id desc limit 1`
        )[0]?.deviceId;
      const signIn = async (deviceId: string) => {
        const token = await h.tokenFor('jordan@example.com', { sessionId: randomUUID() });
        expect((await call(h, '/v1/me', { token, deviceId })).status).toBe(200);
      };
      await signIn(phoneB.deviceId);
      expect(await deviceOf('session.started', t.aId)).toBeNull();
      await signIn(phoneA.deviceId);
      expect(await deviceOf('session.started', t.aId)).toBe(phoneA.deviceId);

      const ack = await call(h, '/v1/me/acknowledgements', {
        method: 'POST',
        token: t.aToken,
        deviceId: phoneB.deviceId,
        json: { kind: 'terms_of_use', version: '2026-10-20' },
      });
      expect(ack.status).toBe(200);
      expect(await deviceOf('user.acknowledged', t.aId)).toBeNull();

      const [owner] = await h.scratch.owner<{ id: string }[]>`
        select id from sineobex.users where email = 'owner@example.com'`;
      const created = await call(h, '/v1/owner/teams', {
        method: 'POST',
        token: await h.tokenFor('owner@example.com'),
        deviceId: phoneA.deviceId,
        json: { name: 'Attribution Team' },
      });
      expect(created.status).toBe(201);
      expect(await deviceOf('team.created', owner!.id)).toBeNull();
      const denied = await call(h, '/v1/owner/teams', { token: t.aToken, deviceId: phoneB.deviceId });
      expect(denied.status).toBe(403);
      expect(await deviceOf('access.denied', t.aId)).toBeNull();
    });
  });

  describe('permission and quarantine', () => {
    it('a change the person may no longer make goes to quarantine; an admin accepts it onto the chart', async () => {
      const phone = await FakePhone.create();
      await register(h, phone, t.chwToken, t.teamId);
      const encounter = await phone.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'non_medical' },
      });
      const r = await push(h, phone, t.chwToken, t.teamId, [encounter]);
      expect(results(r.body)[0]).toEqual({
        changeId: encounter.changeId,
        status: 'rejected',
        reason: 'permission',
        message: expect.any(String),
        quarantined: true,
        hash: encounter.valueHash,
      });
      // A retry gets the first answer: the receipt's own note that the change is held stays its own.
      const retry = await push(h, phone, t.chwToken, t.teamId, [encounter]);
      expect(results(retry.body)).toEqual(results(r.body));
      expect(await count('encounters', `id = '${encounter.recordId}'`)).toBe(0);

      const item = (await queuePage({ userId: t.chwId })).items.find(
        (i) => i.changeId === encounter.changeId,
      )!;
      expect(item).toMatchObject({ reason: 'permission', value: { kind: 'non_medical' } });

      // Without quarantine.review the queue is refused.
      expect((await call(h, '/v1/team/quarantine', { token: t.aToken, teamId: t.teamId })).status).toBe(403);

      const decided = await call(h, `/v1/team/quarantine/${item.id}/decision`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { decision: 'accept', reason: 'Visit confirmed with Sam' },
      });
      expect(decided.status).toBe(200);
      const [enc] = await h.scratch.owner<{ authorUserId: string }[]>`
        select author_user_id as "authorUserId" from sineobex.encounters where id = ${encounter.recordId}`;
      expect(enc!.authorUserId).toBe(t.chwId);
      const again = await push(h, phone, t.chwToken, t.teamId, [encounter]);
      expect(results(again.body)[0]).toMatchObject({ status: 'accepted', hash: encounter.valueHash });
      const twice = await call(h, `/v1/team/quarantine/${item.id}/decision`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { decision: 'reject', reason: 'second try' },
      });
      expect(twice.status).toBe(409);
    });

    it('nobody decides on their own quarantined change, and nobody else can take its ID', async () => {
      // Review finding: a custom role with quarantine.review but no charting could accept its
      // own change onto the chart.
      const role = await call(h, '/v1/team/roles', {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { name: 'Data reviewer', permissions: ['patients.view', 'quarantine.review'] },
      });
      expect(role.status).toBe(201);
      const invited = await call(h, '/v1/team/members', {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: {
          email: 'reviewer@example.com',
          displayName: 'Robin (demo)',
          roleId: role.body.id,
          credential: 'none',
        },
      });
      expect(invited.status).toBe(201);
      const [reviewer] = await h.scratch.owner<{ id: string }[]>`
        select id from sineobex.users where email = 'reviewer@example.com'`;
      const reviewerId = reviewer!.id;
      await h.acknowledge(reviewerId);
      const reviewerToken = await h.tokenFor('reviewer@example.com');
      const phone = await FakePhone.create();
      await register(h, phone, reviewerToken, t.teamId);
      // Encounters name a real patient of the team (migration 0013).
      const { id: patientId } = await createPatient(h, t.teamId, t.adminId);
      const own = await phone.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'medical', patientId },
      });
      expect(results((await push(h, phone, reviewerToken, t.teamId, [own])).body)[0]).toMatchObject({
        reason: 'permission',
        quarantined: true,
      });

      // A teammate pushing a change under that ID is told the ID is taken.
      const taken = {
        ...(await phoneB.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } })),
      };
      taken.changeId = own.changeId;
      expect(results((await push(h, phoneB, t.bToken, t.teamId, [taken])).body)[0]).toMatchObject({
        status: 'rejected',
        details: { problem: 'change_id_reused' },
      });

      const item = (await queuePage({ userId: reviewerId }, reviewerToken)).items.find(
        (i) => i.changeId === own.changeId,
      )!;
      // Seeing it is logged with the patient it is about.
      expect(
        await count('audit_events', `action = 'quarantine.item_viewed' and patient_id = '${patientId}'`),
      ).toBeGreaterThan(0);
      const self = await call(h, `/v1/team/quarantine/${item.id}/decision`, {
        method: 'POST',
        token: reviewerToken,
        teamId: t.teamId,
        json: { decision: 'accept', reason: 'Mine, and fine' },
      });
      expect(self.status).toBe(403);
      expect(self.body.error?.code).toBe('own_change');
      expect(await count('encounters', `id = '${own.recordId}'`)).toBe(0);
      expect(
        await count(
          'audit_events',
          `action = 'access.denied' and actor_user_id = '${reviewerId}' and details->>'itemId' = '${item.id}'`,
        ),
      ).toBe(1);
      const byAdmin = await call(h, `/v1/team/quarantine/${item.id}/decision`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { decision: 'accept', reason: 'Confirmed with Robin' },
      });
      expect(byAdmin.status).toBe(200);
      expect(await count('encounters', `id = '${own.recordId}'`)).toBe(1);
    });

    it('changes to a record held for review wait for the same review instead of being refused', async () => {
      // Review finding: a create held because the person's role couldn't chart counted as on the
      // chart, so once the role was back their edits and notes on it were refused as stale
      // references ("no longer exists"), which no fix could get past.
      const harper = await addMember(h, t, 'harper@example.com', 'Harper (demo)');
      const phone = await FakePhone.create();
      await register(h, phone, harper.token, t.teamId);
      // Encounters name a real patient of the team (migration 0013).
      const { id: patientId } = await createPatient(h, t.teamId, t.adminId);
      const encounter = await phone.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'medical', patientId },
      });
      await setRole(h, t, harper.membershipId, 'community_health_worker');
      expect(results((await push(h, phone, harper.token, t.teamId, [encounter])).body)[0]).toMatchObject({
        reason: 'permission',
        quarantined: true,
      });
      await setRole(h, t, harper.membershipId, 'healthcare_staff');

      const location = await phone.change({
        entity: 'encounter',
        recordId: encounter.recordId,
        op: 'set',
        field: 'location',
        value: { lat: 42.33, lng: -83.05 },
        baseVersion: 1,
      });
      const note = await phone.change({
        entity: 'encounter_note',
        op: 'create',
        value: { encounterId: encounter.recordId, ...TEST_NOTE, data: { 'vitals.temp_c': 38.2 } },
      });
      const pulse = await phone.change({
        entity: 'encounter_note',
        recordId: note.recordId,
        op: 'set',
        field: 'data.vitals.pulse',
        value: 96,
      });
      const waiting = (c: { changeId: string; valueHash: string }) => ({
        changeId: c.changeId,
        status: 'rejected',
        reason: 'awaiting_review',
        message: expect.any(String),
        quarantined: true,
        hash: c.valueHash,
      });
      const first = await push(h, phone, harper.token, t.teamId, [location, note, pulse]);
      expect(results(first.body)).toEqual([location, note, pulse].map(waiting));
      // The answer to the encounter was lost, so it goes again in one push with all of the above
      // and a new edit: the same answers, and the new edit waits too.
      const summary = await phone.change({
        entity: 'encounter',
        recordId: encounter.recordId,
        op: 'set',
        field: 'summary',
        value: 'Demo: seen at the shelter door',
        baseVersion: 0,
      });
      const again = await push(h, phone, harper.token, t.teamId, [encounter, location, note, pulse, summary]);
      expect(results(again.body)[0]).toMatchObject({
        reason: 'permission',
        quarantined: true,
        hash: encounter.valueHash,
      });
      expect(results(again.body).slice(1)).toEqual(
        [location, note, pulse, summary].map((c) => expect.objectContaining(waiting(c))),
      );
      expect(await count('encounters', `id = '${encounter.recordId}'`)).toBe(0);
      expect(await count('encounter_notes', `id = '${note.recordId}'`)).toBe(0);
      expect(await openRejections(phone)).toBe(0);

      // Each waits in the queue after the record it belongs to, logged with the change it waits on,
      // and seeing it is logged with its patient.
      const queue = (await queuePage({ userId: harper.id })).items;
      expect(queue.map((i) => [i.changeId, i.reason])).toEqual([
        [encounter.changeId, 'permission'],
        [location.changeId, 'awaiting_review'],
        [note.changeId, 'awaiting_review'],
        [pulse.changeId, 'awaiting_review'],
        [summary.changeId, 'awaiting_review'],
      ]);
      expect(
        await count('audit_events', `action = 'quarantine.item_viewed' and patient_id = '${patientId}'`),
      ).toBe(5);
      const held = await h.scratch.owner<{ changeId: string; waitsOn: string }[]>`
        select details->>'changeId' as "changeId", details->>'waitsOn' as "waitsOn" from sineobex.audit_events
        where action = 'sync.quarantined' and actor_user_id = ${harper.id}
          and details->>'reason' = 'awaiting_review'
        order by id`;
      expect(held).toEqual([
        { changeId: location.changeId, waitsOn: encounter.changeId },
        { changeId: note.changeId, waitsOn: encounter.changeId },
        { changeId: pulse.changeId, waitsOn: note.changeId },
        { changeId: summary.changeId, waitsOn: encounter.changeId },
      ]);

      // Accepted before the record it belongs to, nothing is applied and the admin is told why.
      const decide = (c: { changeId: string }, decision: 'accept' | 'reject', reason: string) =>
        call(h, `/v1/team/quarantine/${queue.find((i) => i.changeId === c.changeId)!.id}/decision`, {
          method: 'POST',
          token: t.adminToken,
          teamId: t.teamId,
          json: { decision, reason },
        });
      const early = await decide(note, 'accept', 'Vitals confirmed with Harper');
      expect(early.status).toBe(409);
      expect(early.body.error?.code).toBe('waiting_on_record');
      expect(await count('encounter_notes', `id = '${note.recordId}'`)).toBe(0);
      expect((await queuePage({ userId: harper.id })).items).toHaveLength(5);
      for (const c of [encounter, location, note, pulse]) {
        expect((await decide(c, 'accept', 'Visit confirmed with Harper')).status).toBe(200);
      }
      expect((await decide(summary, 'reject', 'Not finished yet')).status).toBe(200);
      const [chart] = await h.scratch.owner<{ location: unknown; status: string; data: unknown }[]>`
        select e.location, e.status, n.data from sineobex.encounters e
        join sineobex.encounter_notes n on n.encounter_id = e.id where e.id = ${encounter.recordId}`;
      expect(chart).toEqual({
        location: { lat: 42.33, lng: -83.05 },
        status: 'draft',
        data: { 'vitals.temp_c': 38.2, 'vitals.pulse': 96 },
      });
      const later = await push(h, phone, harper.token, t.teamId, [location, note, pulse]);
      expect(results(later.body).map((r) => [r.status, r.hash])).toEqual(
        [location, note, pulse].map((c) => ['accepted', c.valueHash]),
      );
    });

    it('a change naming its sender’s own create a reviewer rejected is refused stale_reference, not held', async () => {
      // Only a create still waiting for review holds what names it (heldCreate reads a pending item,
      // whatever case its ID is sent in): a patient a reviewer rejected never reaches the chart, so a
      // visit naming them is refused at once, for the phone to keep and show. sync-orders.test.ts and
      // sync-patient-alerts.test.ts hold the same for an order and an alert.
      const wren = await addMember(h, t, 'wren@example.com', 'Wren (demo)', 'billing_data');
      const phone = await FakePhone.create();
      await register(h, phone, wren.token, t.teamId);
      const intake = await phone.change({
        entity: 'patient',
        op: 'create',
        value: intakeValue({ preferredName: 'Demo Quill' }),
      });
      expect(results((await push(h, phone, wren.token, t.teamId, [intake])).body)[0]).toMatchObject({
        reason: 'permission',
        quarantined: true,
      });
      await setRole(h, t, wren.membershipId, 'healthcare_staff');
      const visitNaming = (patientId: string) =>
        phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical', patientId } });
      // While it waits, a visit naming the patient waits with it, named in capitals too.
      const waiting = await visitNaming(intake.recordId.toUpperCase());
      expect(results((await push(h, phone, wren.token, t.teamId, [waiting])).body)[0]).toMatchObject({
        reason: 'awaiting_review',
        quarantined: true,
      });
      const item = (await queuePage({ userId: wren.id })).items.find((i) => i.changeId === intake.changeId)!;
      const rejected = await call(h, `/v1/team/quarantine/${item.id}/decision`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { decision: 'reject', reason: 'Demo: not someone the team met' },
      });
      expect(rejected.status).toBe(200);
      const visit = await visitNaming(intake.recordId);
      expect(results((await push(h, phone, wren.token, t.teamId, [visit])).body)).toEqual([
        {
          changeId: visit.changeId,
          status: 'rejected',
          reason: 'stale_reference',
          message: expect.any(String),
          details: { problem: 'patient_missing' },
        },
      ]);
      expect(await count('encounters', `id = '${visit.recordId}'`)).toBe(0);
      expect(await count('quarantine_items', `change_id = '${visit.changeId}'`)).toBe(0);
    });

    it('a change ID used in another team is refused at push, at hand-over and at review', async () => {
      // Review finding: the checks saw only this team's rows, so an ID taken in another team looked
      // free, and an admin's accept failed on the hidden receipt with a server error.
      const other = await secondTeam(h);
      const { phone, userId } = await removedPhone(h, t, 'rowan@example.com', 'Rowan (demo)');
      const encounter = (p: FakePhone) =>
        p.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });

      // Held for review here first: the other team's phone can't take the ID.
      const held = await encounter(phone);
      expect((await handOver(h, phone, [held])).status).toBe(200);
      const taken = { ...(await encounter(other.phone)), changeId: held.changeId };
      const pushed = await push(h, other.phone, other.token, other.teamId, [taken]);
      expect(results(pushed.body)[0]).toMatchObject({
        status: 'rejected',
        details: { problem: 'change_id_reused' },
      });
      expect(await count('encounters', `id = '${taken.recordId}'`)).toBe(0);

      // Used by the other team first (accepted there, or rejected): the admin is told, and nothing
      // reaches the chart under the other team's receipt.
      const accepted = await encounter(other.phone);
      const refused = await other.phone.change({
        entity: 'encounter_note',
        op: 'create',
        value: { encounterId: randomUUID(), ...TEST_NOTE },
      });
      const read = await other.phone.change({
        entity: 'audit',
        op: 'append',
        value: { action: 'note.viewed' },
      });
      const firsts = await push(h, other.phone, other.token, other.teamId, [accepted, refused, read]);
      expect(results(firsts.body).map((r) => r.status)).toEqual(['accepted', 'rejected', 'accepted']);
      const late = [
        { ...(await encounter(phone)), changeId: accepted.changeId },
        { ...(await encounter(phone)), changeId: refused.changeId },
      ];
      const lateRead = {
        ...(await phone.change({ entity: 'audit', op: 'append', value: { action: 'note.viewed' } })),
        changeId: read.changeId,
      };
      const handed = await handOver(h, phone, [...late, lateRead]);
      expect(handed.status).toBe(200);
      expect(handed.body.results).toEqual([
        ...late.map((c) => ({ changeId: c.changeId, status: 'quarantined', hash: c.valueHash })),
        { changeId: lateRead.changeId, status: 'rejected', reason: 'validation' },
      ]);
      const queue = await queuePage({ userId });
      for (const c of late) {
        const item = queue.items.find((i) => i.changeId === c.changeId)!;
        const accept = await call(h, `/v1/team/quarantine/${item.id}/decision`, {
          method: 'POST',
          token: t.adminToken,
          teamId: t.teamId,
          json: { decision: 'accept', reason: 'Visit confirmed with Rowan' },
        });
        expect(accept.status).toBe(409);
        expect(accept.body.error?.code).toBe('change_id_taken');
        expect(await count('encounters', `id = '${c.recordId}'`)).toBe(0);
      }
    });

    it('a hand-over under an ID someone else’s held change already has is refused, not wiped', async () => {
      // Review (of the hand-over rewrite): the insert stored nothing but answered "quarantined",
      // so the phone would have wiped a change the server never held.
      const first = await removedPhone(h, t, 'ash@example.com', 'Ash (demo)');
      const second = await removedPhone(h, t, 'bay@example.com', 'Bay (demo)');
      const theirs = await first.phone.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'medical' },
      });
      expect((await handOver(h, first.phone, [theirs])).status).toBe(200);
      const mine = {
        ...(await second.phone.change({ entity: 'encounter', op: 'create', value: { kind: 'non_medical' } })),
        changeId: theirs.changeId,
      };
      const handed = await handOver(h, second.phone, [mine]);
      expect(handed.body.results).toEqual([
        { changeId: mine.changeId, status: 'rejected', reason: 'validation' },
      ]);
      // A re-send of the first phone's own hand-over is still answered as held.
      const again = await handOver(h, first.phone, [theirs]);
      expect(again.body.results).toEqual([
        { changeId: theirs.changeId, status: 'quarantined', hash: theirs.valueHash },
      ]);
    });

    it('a change held for review answers only itself: another record’s change under its ID is refused once its person is back', async () => {
      // Review finding SA-3, held side: the answer named the held value's hash, which an equal value
      // for another record shares, so the phone took that change as held and let go of it.
      const { phone } = await removedPhone(h, t, 'iris@example.com', 'Iris (demo)');
      const first = await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      expect((await handOver(h, phone, [first])).status).toBe(200);
      const back = await addMember(h, t, 'iris@example.com', 'Iris (demo)');
      const other = {
        ...(await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } })),
        changeId: first.changeId,
      };
      expect(other.valueHash).toBe(first.valueHash);
      expect(results((await push(h, phone, back.token, t.teamId, [other])).body)).toEqual([
        reused(first.changeId),
      ]);
      expect(results((await push(h, phone, back.token, t.teamId, [first])).body)).toEqual([
        {
          changeId: first.changeId,
          status: 'rejected',
          reason: 'permission',
          message: expect.any(String),
          details: { problem: 'held_for_review', decision: 'pending' },
          quarantined: true,
          hash: first.valueHash,
        },
      ]);
      expect(await count('encounters', `id in ('${first.recordId}', '${other.recordId}')`)).toBe(0);
    });

    it('a hand-over under an ID this phone’s held change has, for another record, is refused, not wiped', async () => {
      // Review finding SA-3 at a hand-over: the held change was this phone's, so the answer was
      // "quarantined" on the hash just sent, and the phone would have wiped a change never held.
      const { phone } = await removedPhone(h, t, 'jude@example.com', 'Jude (demo)');
      const first = await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      const held = [{ changeId: first.changeId, status: 'quarantined', hash: first.valueHash }];
      expect((await handOver(h, phone, [first])).body.results).toEqual(held);
      const other = {
        ...(await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } })),
        changeId: first.changeId,
      };
      expect(other.valueHash).toBe(first.valueHash);
      expect((await handOver(h, phone, [other])).body.results).toEqual([
        { changeId: first.changeId, status: 'rejected', reason: 'validation' },
      ]);
      const stored = await h.scratch.owner<{ recordId: string }[]>`
        select record_id as "recordId" from sineobex.quarantine_items where change_id = ${first.changeId}`;
      expect(stored).toEqual([{ recordId: first.recordId }]);
      // Its own change is still answered as held.
      expect((await handOver(h, phone, [first])).body.results).toEqual(held);
    });

    it('an activity log entry under an ID this phone’s entry has, for another record, is refused at a hand-over', async () => {
      // Review finding SA-3 at a hand-over: the entry already on the chain was this phone's, so the
      // answer was "recorded" on the hash just sent, though the chain never took this one.
      const kai = await addMember(h, t, 'kai@example.com', 'Kai (demo)');
      const phone = await FakePhone.create();
      await register(h, phone, kai.token, t.teamId);
      const first = await phone.change({ entity: 'audit', op: 'append', value: { action: 'note.viewed' } });
      expect(results((await push(h, phone, kai.token, t.teamId, [first])).body)[0]).toMatchObject({
        status: 'accepted',
        hash: first.valueHash,
      });
      await remove(kai.membershipId);
      const other = {
        ...(await phone.change({ entity: 'audit', op: 'append', value: { action: 'note.viewed' } })),
        changeId: first.changeId,
      };
      expect(other.valueHash).toBe(first.valueHash);
      expect((await handOver(h, phone, [other])).body.results).toEqual([
        { changeId: first.changeId, status: 'rejected', reason: 'validation' },
      ]);
      expect(await count('audit_events', `details->>'changeId' = '${first.changeId}'`)).toBe(1);
      // Its own entry is still answered as recorded.
      expect((await handOver(h, phone, [first])).body.results).toEqual([
        { changeId: first.changeId, status: 'recorded', hash: first.valueHash },
      ]);
    });

    it('a hand-over of a change held under another value names the hash the server holds', async () => {
      // Review finding SA-1: the answer named the hash the phone sent now, so a phone whose change the
      // server holds under another value counted it handed over, and the removal's wipe deleted the
      // only copy of the phone's value (D147: an answer names the hash of what the server holds).
      const rue = await addMember(h, t, 'rue@example.com', 'Rue (demo)', 'community_health_worker', 'chw');
      const phone = await FakePhone.create();
      await register(h, phone, rue.token, t.teamId);
      // Held at push: a community health worker can't chart a visit.
      const first = await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'non_medical' } });
      expect(results((await push(h, phone, rue.token, t.teamId, [first])).body)[0]).toMatchObject({
        status: 'rejected',
        quarantined: true,
        hash: first.valueHash,
      });
      await remove(rue.membershipId);
      // The same change as the phone holds it now, under another value (plan risk 16's premise).
      const sentNow = {
        ...(await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } })),
        changeId: first.changeId,
        recordId: first.recordId,
      };
      expect(sentNow.valueHash).not.toBe(first.valueHash);
      expect((await handOver(h, phone, [sentNow])).body.results).toEqual([
        { changeId: first.changeId, status: 'quarantined', hash: first.valueHash },
      ]);
      const stored = await h.scratch.owner<{ valueHash: string }[]>`
        select value_hash as "valueHash" from sineobex.quarantine_items where change_id = ${first.changeId}`;
      expect(stored).toEqual([{ valueHash: first.valueHash }]);
    });

    it('an activity log entry the chain holds under another value is answered with the hash the server holds', async () => {
      // Review finding SA-2: "recorded" named the hash the phone sent now, so the phone counted its
      // read logged, and the removal's wipe deleted the only copy, though the chain holds another entry.
      const sol = await addMember(h, t, 'sol@example.com', 'Sol (demo)');
      const phone = await FakePhone.create();
      await register(h, phone, sol.token, t.teamId);
      const first = await phone.change({ entity: 'audit', op: 'append', value: { action: 'note.viewed' } });
      expect(results((await push(h, phone, sol.token, t.teamId, [first])).body)[0]).toMatchObject({
        status: 'accepted',
        hash: first.valueHash,
      });
      await remove(sol.membershipId);
      const sentNow = {
        ...(await phone.change({ entity: 'audit', op: 'append', value: { action: 'patient.viewed' } })),
        changeId: first.changeId,
        recordId: first.recordId,
      };
      expect(sentNow.valueHash).not.toBe(first.valueHash);
      expect((await handOver(h, phone, [sentNow])).body.results).toEqual([
        { changeId: first.changeId, status: 'recorded', hash: first.valueHash },
      ]);
      const stored = await h.scratch.owner<{ action: string }[]>`
        select action from sineobex.audit_events where details->>'changeId' = ${first.changeId}`;
      expect(stored.map((s) => s.action)).toEqual(['note.viewed']);
    });

    it('a change handed over under another value than the chart holds: an accept answers already_applied and writes nothing, and an order’s reject tells its sender it wasn’t applied', async () => {
      // Review finding N-1: a change taken at push, whose answer never reached the phone before its
      // person was removed, handed over under another value than it was taken with (PL-36's fault;
      // under the value it was taken with, the hand-over answers it recorded, review finding F1). The
      // decide route refuses its accept (review.ts decideQuarantine, PL-36's marker): accepted, it
      // would open a review against the change's own write. The item waits for a reviewer to reject
      // it, and the reject tells its sender what a reject tells of the value they sent, which wasn't
      // applied.
      const tam = await clinician(h, t, 'tam@example.com', 'Tam (demo)', 'attending');
      const ids = await platformIds(h, t.teamId);
      const { id: patientId } = await createPatient(h, t.teamId, t.adminId, {
        usualArea: 'Demo: Elm Street underpass',
      });
      const area = await tam.phone.change({
        entity: 'patient',
        recordId: patientId,
        op: 'set',
        field: 'usualArea',
        value: 'Demo: Oak Street lot',
        baseVersion: 1,
      });
      const order = {
        encounterId: (await visitOf(tam, patientId)).encounterId,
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
      const ordered = await tam.phone.change({ entity: 'encounter_order', op: 'create', value: order });
      expect((await tam.send(area, ordered)).map((r) => r.status)).toEqual(['accepted', 'accepted']);
      const charted = async () => [
        ...(await h.scratch.owner`
          select usual_area as "usualArea", field_versions->'usualArea' as version,
                 field_meta->'usualArea' as meta
          from sineobex.patients where id = ${patientId}`),
        ...(await h.scratch.owner`
          select quantity, version, voided_at as "voidedAt" from sineobex.encounter_orders
          where id = ${ordered.recordId}`),
      ];
      const before = await charted();
      await remove(tam.membershipId);

      // The phone never heard, and hands each over under another value, as a fault would.
      const under = async (c: Change, value: unknown) => ({ ...c, value, valueHash: await valueHash(value) });
      const others = [await under(area, 'Demo: south lot'), await under(ordered, { ...order, quantity: 2 })];
      expect((await handOver(h, tam.phone, others)).body.results).toEqual(
        others.map((c) => ({ changeId: c.changeId, status: 'quarantined', hash: c.valueHash })),
      );
      const decide = (itemId: string, decision: 'accept' | 'reject') =>
        call(h, `/v1/team/quarantine/${itemId}/decision`, {
          method: 'POST',
          token: t.adminToken,
          teamId: t.teamId,
          json: { decision, reason: 'Demo: checked with the team' },
        });
      for (const c of others) {
        const [item] = await h.scratch.owner<{ id: string }[]>`
          select id from sineobex.quarantine_items where change_id = ${c.changeId}`;
        const events = await count('audit_events');
        const accepted = await decide(item!.id, 'accept');
        expect(
          [
            accepted.status,
            accepted.body.error?.code,
            (accepted.body.error as { message?: string })?.message,
          ],
          c.changeId,
        ).toEqual([409, 'already_applied', 'This change already reached the chart.']);
        // Nothing written: no event, and the item still waits.
        expect(await count('audit_events')).toBe(events);
        expect(await count('quarantine_items', `id = '${item!.id}' and status = 'pending'`)).toBe(1);
        expect((await decide(item!.id, 'reject')).status, c.changeId).toBe(200);
      }
      // Nothing reached the chart a second time, and the order's reject told its sender the value
      // they sent wasn't applied, naming it and its patient.
      expect(await charted()).toEqual(before);
      const notices = await h.scratch.owner<
        { kind: string; entity: string; recordId: string; patientId: string | null }[]
      >`
        select kind, entity, record_id as "recordId", patient_id as "patientId" from sineobex.user_notices
        where team_id = ${t.teamId} and user_id = ${tam.id} order by created_at, id`;
      expect(notices).toEqual([
        { kind: 'order_not_applied', entity: 'encounter_order', recordId: ordered.recordId, patientId },
      ]);
    });

    it('an admin decision needs a recent sign-in', async () => {
      const stale = await h.tokenFor('admin@example.com', {
        authTime: new Date(h.clock.now.getTime() - 60 * 60_000),
      });
      const r = await call(h, `/v1/team/quarantine/${randomUUID()}/decision`, {
        method: 'POST',
        token: stale,
        teamId: t.teamId,
        json: { decision: 'reject', reason: 'not needed' },
      });
      expect(r.body.error?.code).toBe('reauth_required');
    });
  });

  describe('handing work over after removal', () => {
    // Stand-ins for work a phone already handed over, so a test needn't send thousands of entries.
    const filler = '0'.repeat(64);
    const fillPending = (phone: FakePhone, userId: string, n: number) => h.scratch.owner`
      insert into sineobex.quarantine_items
        (team_id, device_id, user_id, change_id, entity, record_id, op, value, value_hash, details, device_time, reason)
      select ${t.teamId}, ${phone.deviceId}, ${userId}, gen_random_uuid(), 'encounter', gen_random_uuid(), 'create',
             '{"kind":"medical"}'::jsonb, ${filler}, '{}'::jsonb, now(), 'access_removed'
      from generate_series(1, ${n}::int)`;
    const fillRecorded = (phone: FakePhone, userId: string, n: number) => h.scratch.owner`
      insert into sineobex.sync_changes
        (change_id, team_id, device_id, user_id, device_seq, entity, record_id, op, value_hash, device_time,
         status, server_version)
      select gen_random_uuid(), ${t.teamId}, ${phone.deviceId}, ${userId}, i, 'audit', gen_random_uuid(), 'append',
             ${filler}, now(), 'accepted', 1
      from generate_series(1, ${n}::int) as i`;
    // Cleared after each test, so the queue holds only real hand-overs for the tests after it.
    const clearFillers = async (phone: FakePhone) => {
      await h.scratch.owner`
        delete from sineobex.quarantine_items where device_id = ${phone.deviceId} and value_hash = ${filler}`;
      await h.scratch.owner`
        delete from sineobex.sync_changes where device_id = ${phone.deviceId} and value_hash = ${filler}`;
    };
    const queue = async (userId: string) => (await queuePage({ userId })).items;

    it('viewing held work is logged with its patient, even when its encounter is held too', async () => {
      // Review finding: a note on a held encounter, and edits to a note or encounter the chart
      // doesn't have, were logged with no patient, so the view was missing from the patient's
      // access report.
      const { phone, userId } = await removedPhone(h, t, 'avery@example.com', 'Avery (demo)');
      // Encounters name a real patient of the team (migration 0013).
      const { id: patientId } = await createPatient(h, t.teamId, t.adminId);
      const encounter = await phone.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'medical', patientId },
      });
      const note = await phone.change({
        entity: 'encounter_note',
        op: 'create',
        value: { encounterId: encounter.recordId, ...TEST_NOTE },
      });
      const noteEdit = await phone.change({
        entity: 'encounter_note',
        recordId: note.recordId,
        op: 'set',
        field: 'data.care.plan',
        value: 'rest',
      });
      const encounterEdit = await phone.change({
        entity: 'encounter',
        recordId: encounter.recordId,
        op: 'set',
        field: 'status',
        value: 'completed',
      });
      expect((await handOver(h, phone, [encounter, note, noteEdit, encounterEdit])).status).toBe(200);

      const items = await queue(userId);
      const itemOf = (c: { changeId: string }) => items.find((i) => i.changeId === c.changeId)!.id;
      const viewed = async () =>
        (
          await h.scratch.owner<{ itemId: string }[]>`
            select details->>'itemId' as "itemId" from sineobex.audit_events
            where action = 'quarantine.item_viewed' and patient_id = ${patientId} order by id`
        ).map((r) => r.itemId);
      expect((await viewed()).sort()).toEqual([encounter, note, noteEdit, encounterEdit].map(itemOf).sort());

      // Rejecting the encounter doesn't hide whose the rest is.
      const rejected = await call(h, `/v1/team/quarantine/${itemOf(encounter)}/decision`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { decision: 'reject', reason: 'Entered twice' },
      });
      expect(rejected.status).toBe(200);
      const before = (await viewed()).length;
      await queue(userId);
      expect((await viewed()).slice(before).sort()).toEqual(
        [note, noteEdit, encounterEdit].map(itemOf).sort(),
      );
    });

    it('a hand-over is queued in the order it was made, so a record comes before what belongs to it', async () => {
      // Review finding: a hand-over's items shared one arrival time, so a note could come before
      // its encounter; accepting it failed with no reason given.
      const { phone, userId } = await removedPhone(h, t, 'sky@example.com', 'Sky (demo)');
      const encounter = await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      const note = await phone.change({
        entity: 'encounter_note',
        op: 'create',
        value: { encounterId: encounter.recordId, ...TEST_NOTE },
      });
      const edits = [];
      for (const [field, value] of Object.entries({
        'data.vitals.temp_c': 38.2,
        'data.vitals.pulse': 96,
        'data.care.plan': 'Demo: rest',
        'data.care.followup': 'Demo: clinic Friday',
      })) {
        edits.push(
          await phone.change({
            entity: 'encounter_note',
            recordId: note.recordId,
            op: 'set',
            field,
            value,
          }),
        );
      }
      const sent = [encounter, note, ...edits];
      expect((await handOver(h, phone, sent)).status).toBe(200);
      const items = await queue(userId);
      expect(items.map((i) => i.changeId)).toEqual(sent.map((c) => c.changeId));

      const decide = (c: { changeId: string }, decision: 'accept' | 'reject', reason: string) =>
        call(h, `/v1/team/quarantine/${items.find((i) => i.changeId === c.changeId)!.id}/decision`, {
          method: 'POST',
          token: t.adminToken,
          teamId: t.teamId,
          json: { decision, reason },
        });
      const early = await decide(edits[0]!, 'accept', 'Vitals confirmed with Sky');
      expect(early.status).toBe(409);
      expect(early.body.error?.code).toBe('waiting_on_record');
      // Once the encounter is rejected, its note can't reach the chart, and the admin is told so.
      expect((await decide(encounter, 'reject', 'Entered twice')).status).toBe(200);
      const orphaned = await decide(note, 'accept', 'Vitals confirmed with Sky');
      expect(orphaned.status).toBe(409);
      expect(orphaned.body.error).toMatchObject({
        code: 'cannot_apply',
        message: expect.stringContaining('isn’t on the chart'),
      });
    });

    it('a held change its phone pushes normally once the person is back stays held for review', async () => {
      // Review finding: a hand-over stores no receipt, so after a re-invite the phone's normal
      // push found nothing in its way and put the change on the chart, while the queue still
      // said it was rejected (or waiting).
      const { phone, userId } = await removedPhone(h, t, 'emery@example.com', 'Emery (demo)');
      const rejected = await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      const pending = await phone.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'non_medical' },
      });
      expect((await handOver(h, phone, [rejected, pending])).status).toBe(200);
      const items = await queue(userId);
      const itemOf = (c: { changeId: string }) => items.find((i) => i.changeId === c.changeId)!.id;
      const decide = (c: { changeId: string }, decision: 'accept' | 'reject', reason: string) =>
        call(h, `/v1/team/quarantine/${itemOf(c)}/decision`, {
          method: 'POST',
          token: t.adminToken,
          teamId: t.teamId,
          json: { decision, reason },
        });
      expect((await decide(rejected, 'reject', 'Entered twice')).status).toBe(200);

      // Re-invited, the phone syncs again and sends what it still holds the normal way.
      const back = await addMember(h, t, 'emery@example.com', 'Emery (demo)');
      const held = (c: { changeId: string; valueHash: string }, decision: string) => ({
        changeId: c.changeId,
        status: 'rejected',
        reason: 'permission',
        message: expect.any(String),
        details: { problem: 'held_for_review', decision },
        quarantined: true,
        hash: c.valueHash,
      });
      for (let i = 0; i < 2; i++) {
        const r = await push(h, phone, back.token, t.teamId, [rejected, pending]);
        expect(r.status).toBe(200);
        expect(results(r.body)).toEqual([held(rejected, 'rejected'), held(pending, 'pending')]);
      }
      expect(await count('encounters', `id in ('${rejected.recordId}', '${pending.recordId}')`)).toBe(0);
      expect(
        await count('sync_changes', `change_id in ('${rejected.changeId}', '${pending.changeId}')`),
      ).toBe(0);

      // The admin's decision is still the way onto the chart, and the phone then gets its receipt.
      expect((await decide(pending, 'accept', 'Visit confirmed with Emery')).status).toBe(200);
      expect(await count('encounters', `id = '${pending.recordId}'`)).toBe(1);
      const after = await push(h, phone, back.token, t.teamId, [pending]);
      expect(results(after.body)[0]).toMatchObject({ status: 'accepted', hash: pending.valueHash });
    });

    it('activity log entries count against the cap, so a removed person’s key can’t flood the audit chain', async () => {
      // Review finding: they were recorded without counting, so a modified phone could append
      // permanent audit events without limit.
      const { phone, userId } = await removedPhone(h, t, 'riley@example.com', 'Riley (demo)');
      await fillPending(phone, userId, 1);
      await fillRecorded(phone, userId, MAX_PENDING_PER_PERSON - 2);
      const read = () => phone.change({ entity: 'audit', op: 'append', value: { action: 'note.viewed' } });
      const last = await read();
      expect((await handOver(h, phone, [last])).body.results).toEqual([
        { changeId: last.changeId, status: 'recorded', hash: last.valueHash },
      ]);
      const over = await read();
      const refused = await handOver(h, phone, [over]);
      expect(refused.status).toBe(409);
      expect(refused.body.error?.code).toBe('quarantine_full');
      expect(await count('sync_changes', `change_id = '${over.changeId}'`)).toBe(0);
      expect(await count('audit_events', `details->>'changeId' = '${over.changeId}'`)).toBe(0);
      await clearFillers(phone);
    });

    it('parallel hand-overs share the cap instead of each finding room, from one phone or two', async () => {
      // Review findings: each request counted in its own transaction and stored in later ones, and
      // each phone was counted (and locked) on its own, so a second phone found room again.
      const { phones, userId } = await removedPhones(h, t, 'drew@example.com', 'Drew (demo)', 2);
      const phoneOf = (i: number) => phones[i % 2]!;
      await fillPending(phoneOf(0), userId, MAX_PENDING_PER_PERSON - 1);
      const encounters = await Promise.all(
        Array.from({ length: 4 }, (_, i) =>
          phoneOf(i).change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } }),
        ),
      );
      const attempts = await Promise.all(encounters.map((e, i) => handOver(h, phoneOf(i), [e])));
      expect(attempts.map((a) => a.status).sort()).toEqual([200, 409, 409, 409]);
      expect(await count('quarantine_items', `user_id = '${userId}' and status = 'pending'`)).toBe(
        MAX_PENDING_PER_PERSON,
      );
      for (const phone of phones) await clearFillers(phone);
    });

    it('the cap counts all of a person’s phones together, and their refusal is logged once', async () => {
      // Review finding: it counted each phone on its own, so a removed person could hand over
      // 5,000 items from every phone they had registered and bury someone else's hand-over.
      const { phones, userId } = await removedPhones(h, t, 'kit@example.com', 'Kit (demo)', 2);
      const [first, second] = phones as [FakePhone, FakePhone];
      const encounter = (p: FakePhone) =>
        p.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      await fillPending(first, userId, MAX_PENDING_PER_PERSON - 2);
      await fillRecorded(second, userId, 1);
      const last = await encounter(second);
      expect((await handOver(h, second, [last])).body.results).toEqual([
        { changeId: last.changeId, status: 'quarantined', hash: last.valueHash },
      ]);
      for (const phone of [second, first]) {
        const refused = await handOver(h, phone, [await encounter(phone)]);
        expect(refused.status).toBe(409);
        expect(refused.body.error?.code).toBe('quarantine_full');
      }
      const logged = await h.scratch.owner<{ details: Record<string, unknown> }[]>`
        select details from sineobex.audit_events
        where action = 'sync.quarantine_full' and actor_user_id = ${userId}`;
      expect(logged).toEqual([
        {
          details: {
            pending: MAX_PENDING_PER_PERSON - 1,
            recorded: 1,
            sent: 1,
            limit: MAX_PENDING_PER_PERSON,
          },
        },
      ]);
      for (const phone of phones) await clearFillers(phone);
    });

    it('the queue comes a page at a time, oldest first, and can be filtered to one person', async () => {
      // Review finding: it listed only the oldest 200 pending items, so one person's flood hid
      // everyone else's hand-over until the flood was decided.
      const flood = await removedPhone(h, t, 'lane@example.com', 'Lane (demo)');
      const real = await removedPhone(h, t, 'max@example.com', 'Max (demo)');
      await fillPending(flood.phone, flood.userId, QUARANTINE_PAGE_SIZE + 10);
      const theirs = [];
      for (let i = 0; i < 3; i++) {
        theirs.push(
          await real.phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } }),
        );
      }
      expect((await handOver(h, real.phone, theirs)).status).toBe(200);

      // Page after page, every pending item once, in the order they arrived.
      const arrived = await h.scratch.owner<{ id: string }[]>`
        select id from sineobex.quarantine_items where team_id = ${t.teamId} and status = 'pending'
        order by received_at, id`;
      let page = await queuePage();
      expect(page.items).toHaveLength(QUARANTINE_PAGE_SIZE);
      expect(page.people).toEqual(
        expect.arrayContaining([
          { userId: flood.userId, displayName: 'Lane (demo)' },
          { userId: real.userId, displayName: 'Max (demo)' },
        ]),
      );
      const seen: string[] = [];
      for (;;) {
        seen.push(...page.items.map((i) => i.id));
        if (!page.nextAfterId) break;
        expect(page.nextAfterId).toBe(page.items.at(-1)!.id);
        page = await queuePage({ afterId: page.nextAfterId });
      }
      expect(seen).toEqual(arrived.map((r) => r.id));

      // One person's work on its own, with each item shown logged as viewed, and no other.
      const [{ last } = { last: '0' }] = await h.scratch.owner<{ last: string }[]>`
        select coalesce(max(id), 0)::text as last from sineobex.audit_events`;
      const mine = await queuePage({ userId: real.userId });
      expect(mine.items.map((i) => i.changeId).sort()).toEqual(theirs.map((c) => c.changeId).sort());
      expect(mine.nextAfterId).toBeNull();
      const logged = await h.scratch.owner<{ itemId: string }[]>`
        select details->>'itemId' as "itemId" from sineobex.audit_events
        where id > ${last}::bigint and action = 'quarantine.item_viewed' order by id`;
      expect(logged.map((r) => r.itemId)).toEqual(mine.items.map((i) => i.id));

      // The filter and the cursor together; the person stays in the filter with nothing left.
      const floodFirst = await queuePage({ userId: flood.userId });
      expect(floodFirst.items).toHaveLength(QUARANTINE_PAGE_SIZE);
      const floodNext = await queuePage({ userId: flood.userId, afterId: floodFirst.nextAfterId! });
      expect(floodNext.items).toHaveLength(10);
      expect(new Set(floodNext.items.map((i) => i.user.userId))).toEqual(new Set([flood.userId]));
      expect(floodNext.nextAfterId).toBeNull();
      const none = await queuePage({ status: 'accepted', userId: real.userId });
      expect(none.items).toEqual([]);
      expect(none.people).toContainEqual({ userId: real.userId, displayName: 'Max (demo)' });

      const bad = await call(h, '/v1/team/quarantine?afterId=not-an-id', {
        token: t.adminToken,
        teamId: t.teamId,
      });
      expect(bad.status).toBe(422);
      await clearFillers(flood.phone);
    });

    it('a hand-over retried at the cap is answered again, and a refusal is logged for admins once', async () => {
      // Review finding: the cap counted every entry sent, including ones already here, so a phone
      // (which restarts its hand-over from the first entry) was refused forever and never wiped.
      const { phone, userId } = await removedPhone(h, t, 'quinn@example.com', 'Quinn (demo)');
      const encounter = await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      const read = await phone.change({ entity: 'audit', op: 'append', value: { action: 'note.viewed' } });
      const first = await handOver(h, phone, [encounter, read]);
      expect(first.body.results).toEqual([
        { changeId: encounter.changeId, status: 'quarantined', hash: encounter.valueHash },
        { changeId: read.changeId, status: 'recorded', hash: read.valueHash },
      ]);
      await fillPending(phone, userId, MAX_PENDING_PER_PERSON - 2);
      const retry = await handOver(h, phone, [encounter, read]);
      expect(retry.status).toBe(200);
      expect(retry.body.results).toEqual(first.body.results);

      // Something new is refused, and admins can see that work is waiting.
      const more = [await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } })];
      for (let i = 0; i < 2; i++) {
        const refused = await handOver(h, phone, more);
        expect(refused.body.error?.code).toBe('quarantine_full');
      }
      const logged = await h.scratch.owner<{ actor: string; details: Record<string, unknown> }[]>`
        select actor_user_id as actor, details from sineobex.audit_events
        where action = 'sync.quarantine_full' and device_id = ${phone.deviceId}`;
      // Once: a refused key doesn't get to fill the audit chain with refusals instead.
      expect(logged).toEqual([
        {
          actor: userId,
          details: {
            pending: MAX_PENDING_PER_PERSON - 1,
            recorded: 1,
            sent: 1,
            limit: MAX_PENDING_PER_PERSON,
          },
        },
      ]);
      await clearFillers(phone);
    });

    it('a hand-over of a change the chart already holds as sent is answered recorded and holds nothing', async () => {
      // Review finding F1 (I1b-fix2's verification): a change taken at push, whose answer never
      // reached the phone before its person was removed, was held again by the hand-over. Its accept
      // answers already_applied (review finding N-1), so the one decision left was a reject, which
      // told its sender a change the chart holds wasn't applied. It is answered as the chart holds
      // it now (devices.ts uploadQuarantine): recorded, under its receipt's hash, held for no one
      // and counted against nothing. Under another value its ID is held as before (PL-36's fault),
      // as is a change whose push was refused or in conflict.
      const nell = await clinician(h, t, 'nell@example.com', 'Nell (demo)', 'attending');
      const second = await FakePhone.create();
      await register(h, second, nell.token, t.teamId);
      const ids = await platformIds(h, t.teamId);
      const patient = async () => (await createPatient(h, t.teamId, t.adminId)).id;
      const taken = async (change: Change) =>
        expect((await nell.send(change)).map((r) => r.status)).toEqual(['accepted']);
      const under = async (c: Change, value: unknown) => ({ ...c, value, valueHash: await valueHash(value) });
      // Each kind twice, taken at push: handed over first as sent, then under another value.
      const asSent: Change[] = [];
      const held: Change[] = [];
      for (const same of [true, false]) {
        const order = {
          encounterId: (await visitOf(nell, await patient())).encounterId,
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
        const ordered = await nell.phone.change({ entity: 'encounter_order', op: 'create', value: order });
        await taken(ordered);
        const alert = await nell.phone.change({
          entity: 'patient_alert',
          op: 'create',
          value: {
            patientId: await patient(),
            kind: 'safety',
            text: 'Demo: ask before any exam',
            sensitive: false,
          },
        });
        await taken(alert);
        const ended = await nell.phone.change({
          entity: 'patient_alert',
          recordId: alert.recordId,
          op: 'set',
          field: 'ended',
          value: { reason: 'Demo: moved indoors last week' },
        });
        await taken(ended);
        const flag = {
          patientId: await patient(),
          flagId: ids['flag.high']!,
          action: 'set',
          reason: 'Demo: seen unwell twice',
        };
        const flagged = await nell.phone.change({ entity: 'patient_flag_change', op: 'create', value: flag });
        await taken(flagged);
        const note = await noteOn(nell, await visitOf(nell, await patient()), TEST_NOTE_TYPES[0]!, {
          'care.plan': 'Demo: dressing changed',
        });
        const completed = await finishNote(nell, note, 'complete', 'completed');
        if (same) {
          asSent.push(ordered, ended, flagged, completed);
        } else {
          held.push(
            await under(ordered, { ...order, quantity: 2 }),
            await under(ended, { reason: 'Demo: another reason' }),
            await under(flagged, { ...flag, reason: 'Demo: another reason' }),
            await under(completed, {
              ...(completed.value as Record<string, unknown>),
              contentHash: await heldHash({ ...note, answers: { 'care.plan': 'Demo: another plan' } }),
            }),
          );
        }
      }
      // Refused at push, its answer lost as well: held as before.
      const refused = await nell.phone.change({
        entity: 'encounter_note',
        op: 'create',
        value: { encounterId: randomUUID(), ...TEST_NOTE },
      });
      expect((await nell.send(refused)).map((r) => r.status)).toEqual(['rejected']);
      held.push(refused);
      // In conflict at push, over a teammate's answer in their draft, its answer lost as well: held as
      // before.
      const pat = await clinician(h, t, 'pat@example.com', 'Pat (demo)', 'attending');
      const draft = await noteOn(pat, await visitOf(pat, await patient()), TEST_NOTE_TYPES[0]!, {
        'care.plan': 'Demo: dressing changed',
      });
      const conflicted = await nell.phone.change({
        entity: 'encounter_note',
        recordId: draft.noteId,
        op: 'set',
        field: 'data.care.plan',
        value: 'Demo: another plan',
      });
      expect((await nell.send(conflicted)).map((r) => r.status)).toEqual(['conflict']);
      held.push(conflicted);
      await remove(nell.membershipId);
      // Room under the cap for what is held, and no more.
      await fillPending(nell.phone, nell.id, MAX_PENDING_PER_PERSON - held.length);
      const [{ last } = { last: '0' }] = await h.scratch.owner<{ last: string }[]>`
        select coalesce(max(id), 0)::text as last from sineobex.audit_events`;

      const r = await handOver(h, nell.phone, [...asSent, ...held]);
      expect(r.status).toBe(200);
      expect(r.body.results).toEqual([
        ...asSent.map((c) => ({ changeId: c.changeId, status: 'recorded', hash: c.valueHash })),
        ...held.map((c) => ({ changeId: c.changeId, status: 'quarantined', hash: c.valueHash })),
      ]);
      // Each recorded answer names the hash its receipt holds, the push's, left as the push stored it.
      const stored = await h.scratch.owner<{ changeId: string; status: string; valueHash: string }[]>`
        select change_id as "changeId", status, value_hash as "valueHash" from sineobex.sync_changes
        where change_id in ${h.scratch.owner(asSent.map((c) => c.changeId))}`;
      expect(Object.fromEntries(stored.map((s) => [s.changeId, [s.status, s.valueHash]]))).toEqual(
        Object.fromEntries(asSent.map((c) => [c.changeId, ['accepted', c.valueHash]])),
      );
      // Only those are held, or logged as held.
      const items = await h.scratch.owner<{ changeId: string; valueHash: string }[]>`
        select change_id as "changeId", value_hash as "valueHash" from sineobex.quarantine_items
        where change_id in ${h.scratch.owner([...asSent, ...held].map((c) => c.changeId))}
        order by received_at`;
      expect(items).toEqual(held.map((c) => ({ changeId: c.changeId, valueHash: c.valueHash })));
      const logged = await h.scratch.owner<{ action: string; changeId: string | null }[]>`
        select action, details->>'changeId' as "changeId" from sineobex.audit_events
        where id > ${last}::bigint order by id`;
      expect(logged).toEqual(held.map((c) => ({ action: 'sync.quarantined', changeId: c.changeId })));
      await clearFillers(nell.phone);
      expect((await queue(nell.id)).map((i) => i.changeId)).toEqual(held.map((c) => c.changeId));

      // Only this phone's own change, and this very one: another phone's hand-over under its ID, the
      // person's own or a teammate's, or this phone's of another record, is held as before.
      const olive = await removedPhone(h, t, 'olive@example.com', 'Olive (demo)');
      for (const [phone, c] of [
        [second, asSent[0]!],
        [olive.phone, asSent[1]!],
        [nell.phone, { ...asSent[2]!, recordId: randomUUID() }],
      ] as const) {
        expect((await handOver(h, phone, [c])).body.results, c.entity).toEqual([
          { changeId: c.changeId, status: 'quarantined', hash: c.valueHash },
        ]);
      }
    });
  });

  describe('remote wipe and signed device requests', () => {
    it('after a wipe request the phone gets no more changes applied and is told to wipe', async () => {
      const phone = await FakePhone.create();
      await register(h, phone, t.bToken, t.teamId);
      await push(h, phone, t.bToken, t.teamId, [], { counts: { encounters: 4 } });
      const wipe = await call(h, `/v1/team/devices/${phone.deviceId}/wipe`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { reason: 'Phone reported stolen' },
      });
      expect(wipe.status).toBe(200);
      const requested = (await auditActions('device.wipe_requested')).find(
        (e) => e.details.reason === 'Phone reported stolen',
      );
      expect(requested?.details.unsyncedCounts).toEqual({ encounters: 4 });

      const change = await phone.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      const r = await push(h, phone, t.bToken, t.teamId, [change]);
      expect(r.body).toMatchObject({ results: [], device: { status: 'wipe_requested' } });
      expect(await count('encounters', `id = '${change.recordId}'`)).toBe(0);

      const status = await call(h, `/v1/devices/${phone.deviceId}/status`, {
        method: 'POST',
        json: await phone.signed({
          purpose: 'status',
          deviceId: phone.deviceId,
          sentAt: h.clock.now.toISOString(),
        }),
      });
      expect(status.body).toMatchObject({ status: 'wipe_requested', access: 'active' });
      const wiped = await call(h, `/v1/devices/${phone.deviceId}/wiped`, {
        method: 'POST',
        json: await phone.signed({
          purpose: 'wiped',
          deviceId: phone.deviceId,
          wipedAt: h.clock.now.toISOString(),
        }),
      });
      expect(wiped.status).toBe(200);
      expect((await auditActions('device.wiped')).length).toBeGreaterThan(0);
    });

    it('signed requests are refused with a wrong key, a wrong purpose or another device’s ID', async () => {
      const stranger = await FakePhone.create();
      const payload = { purpose: 'status', deviceId: phoneA.deviceId, sentAt: h.clock.now.toISOString() };
      const wrongKey = await call(h, `/v1/devices/${phoneA.deviceId}/status`, {
        method: 'POST',
        json: { payload, signature: await stranger.sign(payload) },
      });
      expect(wrongKey.status).toBe(401);
      // A status request replayed at another endpoint fails its schema...
      const replayed = await call(h, `/v1/devices/${phoneA.deviceId}/wiped`, {
        method: 'POST',
        json: await phoneA.signed({ ...payload, wipedAt: payload.sentAt }),
      });
      expect(replayed.status).toBe(422);
      // ...and a status signature can't be reused on a well-formed wipe report.
      const reused = await call(h, `/v1/devices/${phoneA.deviceId}/wiped`, {
        method: 'POST',
        json: {
          payload: { purpose: 'wiped', deviceId: phoneA.deviceId, wipedAt: payload.sentAt },
          signature: await phoneA.sign(payload),
        },
      });
      expect(reused.status).toBe(401);
      const otherDevice = await call(h, `/v1/devices/${phoneB.deviceId}/status`, {
        method: 'POST',
        json: await phoneA.signed(payload),
      });
      expect(otherDevice.status).toBe(401);
      const tampered = await phoneA.signed(payload);
      const changed = await call(h, `/v1/devices/${phoneA.deviceId}/status`, {
        method: 'POST',
        json: { ...tampered, payload: { ...payload, sentAt: '2020-01-01T00:00:00.000Z' } },
      });
      expect(changed.status).toBe(401);
    });

    it('a phone whose user can still sync is told to use sync, not quarantine', async () => {
      const change = await phoneA.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      const r = await call(h, `/v1/devices/${phoneA.deviceId}/quarantine`, {
        method: 'POST',
        json: await phoneA.signed({ purpose: 'quarantine', deviceId: phoneA.deviceId, changes: [change] }),
      });
      expect(r.status).toBe(409);
      expect(r.body.error?.code).toBe('use_sync');
    });

    it('removed while offline: the phone hands its unsynced work to quarantine, then confirms its wipe', async () => {
      // Runs last in this file: it removes clinician A.
      const pending = await phoneA.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } });
      // A note rejected at push (its encounter was refused, then fixed) is quarantined unfixed.
      const badEncounter = await phoneA.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'medical', location: { lat: 42.3, lng: -83, accuracyM: -1 } },
      });
      const orphan = await phoneA.change({
        entity: 'encounter_note',
        op: 'create',
        value: { encounterId: badEncounter.recordId, ...TEST_NOTE, data: { 'vitals.temp_c': 38.4 } },
      });
      const first = await push(h, phoneA, t.aToken, t.teamId, [badEncounter, orphan]);
      expect(results(first.body).map((x) => x.reason)).toEqual(['validation', 'stale_reference']);
      const fixedEncounter = await phoneA.change({
        entity: 'encounter',
        recordId: badEncounter.recordId,
        op: 'create',
        value: { kind: 'medical', location: { lat: 42.3, lng: -83 } },
        supersedes: badEncounter.changeId,
      });
      expect(results((await push(h, phoneA, t.aToken, t.teamId, [fixedEncounter])).body)[0]!.status).toBe(
        'accepted',
      );

      const removed = await call(h, `/v1/team/members/${t.aMembershipId}/remove`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { reason: 'Left the program' },
      });
      expect(removed.status).toBe(200);
      const refused = await push(h, phoneA, t.aToken, t.teamId, [pending]);
      expect(refused.status).toBe(403);

      const status = await call(h, `/v1/devices/${phoneA.deviceId}/status`, {
        method: 'POST',
        json: await phoneA.signed({
          purpose: 'status',
          deviceId: phoneA.deviceId,
          sentAt: h.clock.now.toISOString(),
        }),
      });
      expect(status.body).toMatchObject({ status: 'active', access: 'removed' });

      // An offline chart view, handed over with the rest (review finding: it was quarantined,
      // so it never joined the audit chain as the person's).
      const viewedPatient = randomUUID();
      const viewed = await phoneA.change({
        entity: 'audit',
        op: 'append',
        value: {
          action: 'patient.viewed',
          entity: 'patient',
          entityId: viewedPatient,
          patientId: viewedPatient,
        },
      });
      const uploaded = await call(h, `/v1/devices/${phoneA.deviceId}/quarantine`, {
        method: 'POST',
        json: await phoneA.signed({
          purpose: 'quarantine',
          deviceId: phoneA.deviceId,
          changes: [pending, orphan, viewed],
        }),
      });
      expect(uploaded.status).toBe(200);
      expect(uploaded.body.results).toEqual([
        { changeId: pending.changeId, status: 'quarantined', hash: pending.valueHash },
        { changeId: orphan.changeId, status: 'quarantined', hash: orphan.valueHash },
        { changeId: viewed.changeId, status: 'recorded', hash: viewed.valueHash },
      ]);
      const reads = await h.scratch.owner<{ actor: string; deviceId: string; afterRemoval: unknown }[]>`
        select actor_user_id as actor, device_id as "deviceId", details->'afterRemoval' as "afterRemoval"
        from sineobex.audit_events where action = 'patient.viewed' and patient_id = ${viewedPatient}`;
      expect(reads).toEqual([{ actor: t.aId, deviceId: phoneA.deviceId, afterRemoval: true }]);
      expect(await count('quarantine_items', `change_id = '${viewed.changeId}'`)).toBe(0);
      // Sent again, it is recorded once.
      await call(h, `/v1/devices/${phoneA.deviceId}/quarantine`, {
        method: 'POST',
        json: await phoneA.signed({ purpose: 'quarantine', deviceId: phoneA.deviceId, changes: [viewed] }),
      });
      expect(
        await count('audit_events', `action = 'patient.viewed' and patient_id = '${viewedPatient}'`),
      ).toBe(1);

      // A phone can't flood the review queue.
      await h.scratch.owner`
        insert into sineobex.quarantine_items
          (team_id, device_id, user_id, change_id, entity, record_id, op, value, value_hash, details, device_time, reason)
        select ${t.teamId}, ${phoneA.deviceId}, ${t.aId}, gen_random_uuid(), 'encounter', gen_random_uuid(), 'create',
               '{"kind":"medical"}'::jsonb, repeat('0', 64), '{}'::jsonb, now(), 'access_removed'
        from generate_series(1, 4999)`;
      const flood = await call(h, `/v1/devices/${phoneA.deviceId}/quarantine`, {
        method: 'POST',
        json: await phoneA.signed({
          purpose: 'quarantine',
          deviceId: phoneA.deviceId,
          changes: [await phoneA.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } })],
        }),
      });
      expect(flood.status).toBe(409);
      expect(flood.body.error?.code).toBe('quarantine_full');
      await h.scratch.owner`
        delete from sineobex.quarantine_items where device_id = ${phoneA.deviceId} and value_hash = ${'0'.repeat(64)}`;
      // Sending it twice stores it once.
      await call(h, `/v1/devices/${phoneA.deviceId}/quarantine`, {
        method: 'POST',
        json: await phoneA.signed({ purpose: 'quarantine', deviceId: phoneA.deviceId, changes: [pending] }),
      });
      expect(await count('quarantine_items', `change_id = '${pending.changeId}'`)).toBe(1);
      expect(await count('encounters', `id = '${pending.recordId}'`)).toBe(0);

      const queue = (await queuePage({ userId: t.aId })).items;
      const item = queue.find((i) => i.changeId === pending.changeId)!;
      expect(item.reason).toBe('access_removed');
      const rejected = await call(h, `/v1/team/quarantine/${item.id}/decision`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { decision: 'reject', reason: 'Duplicate of the clinic note' },
      });
      expect(rejected.status).toBe(200);
      expect(queue).not.toContainEqual(expect.objectContaining({ changeId: viewed.changeId }));

      // Review finding: its rejection at push used to block the accept ("already reached the
      // chart"), so the admin could only throw the note away.
      const orphanItem = queue.find((i) => i.changeId === orphan.changeId)!;
      const accepted = await call(h, `/v1/team/quarantine/${orphanItem.id}/decision`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { decision: 'accept', reason: 'Vitals confirmed with Alex' },
      });
      expect(accepted.status).toBe(200);
      expect(await count('encounter_notes', `id = '${orphan.recordId}'`)).toBe(1);
      expect(await count('sync_changes', `change_id = '${orphan.changeId}' and status = 'accepted'`)).toBe(1);

      // An old signed status request, replayed, is answered but doesn't make the phone look seen.
      const [{ seenBefore } = { seenBefore: null }] = await h.scratch.owner<{ seenBefore: Date | null }[]>`
        select last_seen_at as "seenBefore" from sineobex.devices where id = ${phoneA.deviceId}`;
      h.clock.advance(60_000);
      const replay = await call(h, `/v1/devices/${phoneA.deviceId}/status`, {
        method: 'POST',
        json: await phoneA.signed({
          purpose: 'status',
          deviceId: phoneA.deviceId,
          sentAt: '2025-01-01T00:00:00.000Z',
        }),
      });
      expect(replay.status).toBe(200);
      const [{ seenAfter } = { seenAfter: null }] = await h.scratch.owner<{ seenAfter: Date | null }[]>`
        select last_seen_at as "seenAfter" from sineobex.devices where id = ${phoneA.deviceId}`;
      expect(seenAfter).toEqual(seenBefore);

      // Once an admin asks to wipe it, the phone's key hands nothing more over.
      const wipe = await call(h, `/v1/team/devices/${phoneA.deviceId}/wipe`, {
        method: 'POST',
        token: t.adminToken,
        teamId: t.teamId,
        json: { reason: 'Left the program' },
      });
      expect(wipe.status).toBe(200);
      const late = await call(h, `/v1/devices/${phoneA.deviceId}/quarantine`, {
        method: 'POST',
        json: await phoneA.signed({
          purpose: 'quarantine',
          deviceId: phoneA.deviceId,
          changes: [await phoneA.change({ entity: 'encounter', op: 'create', value: { kind: 'medical' } })],
        }),
      });
      expect(late.status).toBe(409);
      expect(late.body.error?.code).toBe('wipe_requested');

      const wiped = await call(h, `/v1/devices/${phoneA.deviceId}/wiped`, {
        method: 'POST',
        json: await phoneA.signed({
          purpose: 'wiped',
          deviceId: phoneA.deviceId,
          wipedAt: h.clock.now.toISOString(),
        }),
      });
      expect(wiped.status).toBe(200);
      const list = (await call(h, '/v1/team/devices', { token: t.adminToken, teamId: t.teamId }))
        .body as unknown as {
        id: string;
        status: string;
      }[];
      expect(list.find((d) => d.id === phoneA.deviceId)?.status).toBe('wiped');
    });
  });

  // Verification finding VS2 (D5): row-level security is the second line, not the first. The review
  // queue and the devices page name their team in their own SQL, so a handler run on a connection
  // that bypasses row-level security still answers for its own team alone.
  describe('the review queue and the devices page, on a connection that bypasses row-level security', () => {
    let ours: Awaited<ReturnType<typeof secondTeam>>;
    let theirs: Awaited<ReturnType<typeof secondTeam>>;
    let oursStaff: string;
    let theirsStaff: string;
    let bypass: Bypass;
    let scope: TeamScope;
    /** Our team's held items, oldest first, and theirs, received between them. */
    let first: string;
    let last: string;
    let theirItem: string;

    const idOf = async (email: string) =>
      (await h.scratch.owner<{ id: string }[]>`select id from sineobex.users where email = ${email}`)[0]!.id;

    /** A held encounter create in [team]'s queue, from its member's phone, received at [at]. */
    async function held(team: { teamId: string; phone: FakePhone }, at: Date): Promise<string> {
      const [row] = await h.scratch.owner<{ id: string }[]>`
        insert into sineobex.quarantine_items
          (team_id, device_id, user_id, change_id, entity, record_id, op, value, value_hash, details,
           device_time, reason, received_at)
        select ${team.teamId}, d.id, d.user_id, gen_random_uuid(), 'encounter', gen_random_uuid(), 'create',
               '{"kind": "outreach"}'::jsonb, 'Demo: no hash', '{}'::jsonb, ${at}, 'permission', ${at}
        from sineobex.devices d where d.id = ${team.phone.deviceId}
        returning id`;
      return row!.id;
    }

    beforeAll(async () => {
      ours = await secondTeam(h, 'Riverside (demo)', 'riverside');
      theirs = await secondTeam(h, 'Hillcrest (demo)', 'hillcrest');
      oursStaff = await idOf('riverside-staff@example.com');
      theirsStaff = await idOf('hillcrest-staff@example.com');
      const at = new Date('2026-11-02T09:00:00.000Z');
      first = await held(ours, at);
      theirItem = await held(theirs, new Date(at.getTime() + 1));
      last = await held(ours, new Date(at.getTime() + 2));
      bypass = bypassRowSecurity(h);
      scope = await bypass.scope(ours.teamId, 'riverside-admin@example.com');
    });
    afterAll(() => bypass.end());

    /** The team's audit events of [action] since [since], their details. */
    const events = async (action: string, since: string) =>
      (
        await h.scratch.owner<{ details: Record<string, unknown> }[]>`
          select details from sineobex.audit_events
          where team_id = ${ours.teamId} and action = ${action} and id > ${since}::bigint order by id`
      ).map((r) => r.details);
    const lastEvent = async () =>
      (
        await h.scratch.owner<
          { last: string }[]
        >`select coalesce(max(id), 0)::text as last from sineobex.audit_events`
      )[0]!.last;

    it('lists, counts and names in its people filter only the team’s own held work', async () => {
      const since = await lastEvent();
      const page = await listQuarantine(scope, { status: 'pending' });
      expect(page.items.map((i) => i.id)).toEqual([first, last]);
      expect(page.nextAfterId).toBeNull();
      expect(page.people).toEqual([{ userId: oursStaff, displayName: 'Taylor (demo)' }]);
      expect((await events('quarantine.viewed', since)).map((d) => d.count)).toEqual([2]);
      expect((await events('quarantine.item_viewed', since)).map((d) => d.itemId)).toEqual([first, last]);
      // Filtered to the other team's sender: nothing listed, and they are not named.
      const filtered = await listQuarantine(scope, { status: 'pending', userId: theirsStaff });
      expect(filtered.items).toEqual([]);
      expect(filtered.people.map((p) => p.userId)).toEqual([oursStaff]);
    });

    it('reads a cursor naming another team’s item as one the team never had: an empty page', async () => {
      const page = await listQuarantine(scope, { status: 'pending', afterId: theirItem });
      expect([page.items, page.nextAfterId]).toEqual([[], null]);
      // The team's own cursor reads on as before.
      const next = await listQuarantine(scope, { status: 'pending', afterId: first });
      expect(next.items.map((i) => i.id)).toEqual([last]);
    });

    it('decides nothing of another team’s held work: 404, its row as it was, nothing on the team’s chain', async () => {
      const since = await lastEvent();
      const outcome = await decideQuarantine(scope, theirItem, 'reject', 'Demo: not ours to decide').then(
        () => 'decided',
        (e: unknown) => e,
      );
      const [row] = await h.scratch.owner<{ status: string; decidedBy: string | null }[]>`
        select status, decided_by as "decidedBy" from sineobex.quarantine_items where id = ${theirItem}`;
      expect(row).toEqual({ status: 'pending', decidedBy: null });
      expect(await events('quarantine.rejected', since)).toEqual([]);
      expect(outcome).toBeInstanceOf(ApiError);
      expect([(outcome as ApiError).status, (outcome as ApiError).code]).toEqual([404, 'not_found']);
    });

    it('takes no write lock of the team to decide another team’s item', async () => {
      // Another session holds the team's write lock (a push, a merge) while the decision runs: an
      // encounter's item would wait on it, so another team's item must never get that far.
      let release!: () => void;
      const released = new Promise<void>((resolve) => (release = resolve));
      let locked!: () => void;
      const isLocked = new Promise<void>((resolve) => (locked = resolve));
      const holder = h.scratch.owner.begin(async (sql) => {
        await sql`select pg_advisory_xact_lock(hashtextextended('sineobex.audit:' || ${ours.teamId}::uuid::text, 0))`;
        locked();
        await released;
      });
      await isLocked;
      const decision = decideQuarantine(scope, theirItem, 'accept', 'Demo: not ours to decide').then(
        () => 'decided',
        (e: unknown) => (e instanceof ApiError ? e.status : e),
      );
      try {
        const settled = await Promise.race([
          decision,
          new Promise<string>((resolve) => setTimeout(() => resolve('waiting on the lock'), 1500)),
        ]);
        expect(settled).toBe(404);
      } finally {
        release();
        await holder;
        await decision;
      }
    });

    it('the devices page lists only the team’s own phones', async () => {
      const listed = await listDevices(scope);
      expect(listed.map((d) => d.id)).toEqual([ours.phone.deviceId]);
      expect(listed.map((d) => d.user.userId)).toEqual([oursStaff]);
    });
  });

  // Phase 6's first unit (I0-sweep; plan risk 13; D5, D146): every load by id names its team in its
  // own SQL, and so does every other read and write by id that left the team to row-level security
  // alone. On a connection that bypasses it, another team's record is not loaded, fetched,
  // flag-checked or wiped: each case here fails with the team taken out of the SQL it covers.
  describe('the API’s own team filter, on a connection that bypasses row-level security', () => {
    let ours: Awaited<ReturnType<typeof secondTeam>>;
    let theirs: Awaited<ReturnType<typeof secondTeam>>;
    let bypass: Bypass;
    /** Our Program Admin, and our member whose phone pushes. */
    let admin: TeamScope;
    let staff: TeamScope;
    /** Their clinician, and the note they finished. */
    let tess: Clinician;
    let theirNote: HeldNote;
    /** Their chart: one record of every synced entity. */
    const chart = {} as Record<AnyRecordEntityName, string>;
    /** A patient of ours. */
    let ourPatient: string;
    /** Our member's phone on their team, where they are a member too. */
    let theirPhoneOfOurs: FakePhone;
    /**
     * The patient routes' handlers, imported once the harness has loaded the app. Imported first, a
     * patient handler would load the entity registry before an entity's own rules (sync/entities/
     * patient.ts, for one, reaches the registry through patients/charts.ts), which would then lack it.
     */
    let fieldReviews: typeof FieldReviews;
    let flags: typeof Flags;
    let idLinks: typeof IdLinks;
    let problemsAdmin: typeof ProblemsAdmin;

    /** Their team's rows a request of ours could change, each table's as one digest. */
    const THEIR_TABLES = [
      'patients',
      'patient_aliases',
      'patient_allergies',
      'patient_consents',
      'encounters',
      'encounter_notes',
      'note_signoffs',
      'note_corrections',
      'note_addenda',
      'problems',
      'problem_notes',
      'patient_corrections',
      'patient_flag_changes',
      'patient_alerts',
      'encounter_orders',
      'stock_locations',
      'stock_movements',
      'stock_balances',
      'stock_alerts',
      'referrals',
      'field_history',
      'field_reviews',
      'patient_id_links',
      'devices',
      'user_notices',
      'quarantine_items',
      'sync_changes',
      'audit_events',
    ];
    const theirRows = () =>
      h.scratch.owner.unsafe(
        THEIR_TABLES.map(
          (t) => `select '${t}' as t, md5(coalesce(string_agg(x::text, ',' order by x::text), '')) as rows
                  from sineobex.${t} x where team_id = $1`,
        ).join(' union all '),
        [theirs.teamId],
      );
    const lastEvent = async () =>
      (
        await h.scratch.owner<
          { last: string }[]
        >`select coalesce(max(id), 0)::text as last from sineobex.audit_events`
      )[0]!.last;
    const ourEvents = async (since: string) =>
      h.scratch.owner<{ action: string }[]>`
        select action from sineobex.audit_events where team_id = ${ours.teamId} and id > ${since}::bigint order by id`;
    /** What a call that is refused threw, or that it went through. */
    const refusal = (call: Promise<unknown>) =>
      call.then(
        () => 'went through',
        (e: unknown) => (e instanceof ApiError ? [e.status, e.code] : e),
      );

    beforeAll(async () => {
      idLinks = await import('../src/patients/id-links.ts');
      ours = await secondTeam(h, 'Lakeside (demo)', 'lakeside');
      theirs = await secondTeam(h, 'Northgate (demo)', 'northgate');
      tess = await clinician(h, theirs, 'northgate-tess@example.com', 'Tess (demo)', 'attending');
      const patient = await createPatient(h, theirs.teamId, tess.id, {
        preferredName: 'Demo Wren',
        aliases: ['Demo Robin'],
        allergies: [{ substance: 'Demo: penicillin' }],
      });
      const visit = await visitOf(tess, patient.id);
      theirNote = await noteOn(tess, visit, TEST_NOTE_TYPES[0]!, { 'care.plan': 'Demo: water and socks' });
      const signoff = await finishNote(tess, theirNote, 'complete', 'completed');
      const problem = await createProblem(h, theirs.teamId, patient.id, tess.id);
      const theirPresets = await platformIds(h, theirs.teamId);
      const flagId = theirPresets['flag.high']!;
      const made = [
        await tess.phone.change({
          entity: 'note_addendum',
          op: 'create',
          value: {
            encounterId: visit.encounterId,
            noteId: theirNote.noteId,
            text: 'Demo: called back',
            signoffId: null,
          },
        }),
        await tess.phone.change({
          entity: 'note_correction',
          op: 'create',
          value: {
            noteId: theirNote.noteId,
            changes: [
              { field: 'data.care.plan', newValue: 'Demo: water, socks and a blanket', baseVersion: 1 },
            ],
            reason: 'Demo: the wrong field was picked',
            requestedByPatient: false,
            declined: false,
            claimedCredential: null,
            signoffId: null,
          },
        }),
        await tess.phone.change({
          entity: 'problem_note',
          op: 'create',
          value: { problemId: problem, text: 'Demo: dressing changed' },
        }),
        await tess.phone.change({
          entity: 'referral',
          op: 'create',
          value: {
            patientId: patient.id,
            referredOn: '2026-10-20',
            details: 'Demo: dental clinic on Main St',
            encounterId: visit.encounterId,
          },
        }),
        await tess.phone.change({
          entity: 'id_link',
          op: 'create',
          value: {
            patientId: patient.id,
            token: idLinks.newIdLinkToken(),
            replacesLinkId: null,
            reason: 'first_card',
          },
        }),
        await tess.phone.change({
          entity: 'patient_flag_change',
          op: 'create',
          value: { patientId: patient.id, flagId, action: 'set', reason: 'Demo: missed two follow-ups' },
        }),
        // From their team's stock, which a movement makes on first use.
        await tess.phone.change({
          entity: 'encounter_order',
          op: 'create',
          value: {
            encounterId: visit.encounterId,
            itemId: theirPresets['item.gauze']!,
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
          },
        }),
        await tess.phone.change({
          entity: 'patient_alert',
          op: 'create',
          value: { patientId: patient.id, kind: 'safety', text: 'Demo: dog in the tent', sensitive: false },
        }),
      ];
      expect((await tess.send(...made)).map((r) => r.status)).toEqual(made.map(() => 'accepted'));
      const [addendum, correction, problemNote, referral, link, flagChange, order, alert] = made.map(
        (c) => c.recordId,
      );
      Object.assign(chart, {
        patient: patient.id,
        patient_alias: patient.aliasIds[0]!,
        patient_allergy: patient.allergyIds[0]!,
        patient_consent: patient.consentIds[0]!,
        encounter: visit.encounterId,
        encounter_note: theirNote.noteId,
        note_signoff: signoff.recordId,
        note_addendum: addendum!,
        note_correction: correction!,
        problem,
        problem_note: problemNote!,
        referral: referral!,
        id_link: link!,
        patient_flag_change: flagChange!,
        encounter_order: order!,
        patient_alert: alert!,
      });
      const [ourStaff] = await h.scratch.owner<{ id: string }[]>`
        select id from sineobex.users where email = 'lakeside-staff@example.com'`;
      ourPatient = (await createPatient(h, ours.teamId, ourStaff!.id, { preferredName: 'Demo Fern' })).id;
      const both = await addMember(h, theirs, 'lakeside-staff@example.com', 'Taylor (demo)');
      theirPhoneOfOurs = await FakePhone.create();
      await register(h, theirPhoneOfOurs, both.token, theirs.teamId);
      fieldReviews = await import('../src/patients/field-reviews.ts');
      flags = await import('../src/patients/flags.ts');
      problemsAdmin = await import('../src/patients/problems-admin.ts');
      bypass = bypassRowSecurity(h);
      admin = await bypass.scope(ours.teamId, 'lakeside-admin@example.com');
      staff = await bypass.scope(ours.teamId, 'lakeside-staff@example.com');
    });
    afterAll(() => bypass.end());

    it.each(Object.keys(RULES) as AnyRecordEntityName[])(
      'loads another team’s %s as no record of the team’s, locked or not',
      async (entity) => {
        const load = (teamId: string, lock: boolean) =>
          bypass.db.tx({ teamId: ours.teamId }, (tx) => RULES[entity].load(tx, teamId, chart[entity], lock));
        expect(await load(ours.teamId, false)).toBeNull();
        expect(await load(ours.teamId, true)).toBeNull();
        // Their own team's load finds it: the team is what leaves it out.
        expect((await load(theirs.teamId, false))?.id).toBe(chart[entity]);
      },
    );

    it('a push changes nothing of another team’s chart: a set of their records, a void of their order, an end of their alert and a sign-off of their note are stale references', async () => {
      const before = await theirRows();
      const visit = await ours.phone.change({
        entity: 'encounter',
        recordId: chart.encounter,
        op: 'set',
        field: 'summary',
        value: 'Demo: not ours to write',
        baseVersion: 1,
      });
      const patient = await ours.phone.change({
        entity: 'patient',
        recordId: chart.patient,
        op: 'set',
        field: 'preferredName',
        value: 'Demo: not ours to name',
        baseVersion: 1,
      });
      // A create whose parent is their note: the parent check dispatches to the note's load.
      const signoff = await ours.phone.change({
        entity: 'note_signoff',
        op: 'create',
        value: {
          noteId: chart.encounter_note,
          act: 'complete',
          contentHash: await heldHash(theirNote),
          claimedCredential: null,
          statementVersion: 'complete-2026-11',
        },
      });
      // A void of their order: it would give their stock back.
      const voided = await ours.phone.change({
        entity: 'encounter_order',
        recordId: chart.encounter_order,
        op: 'set',
        field: 'voided',
        value: { reason: 'Demo: not ours to void' },
      });
      const ended = await ours.phone.change({
        entity: 'patient_alert',
        recordId: chart.patient_alert,
        op: 'set',
        field: 'ended',
        value: { reason: 'Demo: not ours to end' },
      });
      const answer = await pushOnBypass(staff, {
        deviceId: ours.phone.deviceId,
        clock: { deviceTime: h.clock.now.toISOString() },
        unsynced: { counts: {} },
        changes: [visit, patient, signoff, voided, ended],
      });
      expect(
        answer.results.map((r) => [r.status, r.status === 'rejected' && r.reason, r.details?.problem]),
      ).toEqual([
        ['rejected', 'stale_reference', 'record_missing'],
        ['rejected', 'stale_reference', 'record_missing'],
        ['rejected', 'stale_reference', 'encounter_note_missing'],
        ['rejected', 'stale_reference', 'record_missing'],
        ['rejected', 'stale_reference', 'record_missing'],
      ]);
      expect(await theirRows()).toEqual(before);
    });

    it('the records read fetches none of another team’s records: each is missing, and nothing is logged', async () => {
      const since = await lastEvent();
      const refs = (Object.keys(RULES) as AnyRecordEntityName[]).map((entity) => ({
        entity,
        id: chart[entity],
      }));
      const read = await fetchRecords(admin, refs);
      expect(read.records).toEqual([]);
      expect(read.missing).toEqual(refs);
      expect(await ourEvents(since)).toEqual([]);
    });

    /** A change of our staff's, held in our review queue: its ID. */
    const held = async (c: {
      entity: string;
      recordId: string;
      op: string;
      field: string | null;
      value: unknown;
    }) =>
      (
        await h.scratch.owner<{ id: string }[]>`
          insert into sineobex.quarantine_items
            (team_id, device_id, user_id, change_id, entity, record_id, op, field, value, value_hash, details,
             device_time, reason)
          select ${ours.teamId}, d.id, d.user_id, gen_random_uuid(), ${c.entity}, ${c.recordId}, ${c.op}, ${c.field},
                 ${h.scratch.owner.json(c.value as never)}, 'Demo: no hash', '{}'::jsonb, now(), 'permission'
          from sineobex.devices d where d.id = ${ours.phone.deviceId}
          returning id`
      )[0]!.id;
    /** How [reviewer] is shown the held change [item] in the queue. */
    const shownTo = async (reviewer: TeamScope, item: string) =>
      (await listQuarantine(reviewer, { status: 'pending' })).items.find((i) => i.id === item);
    const HIDDEN = { field: null, value: null, hidden: true };

    it('the review queue reads a held change naming another team’s note as one naming no note: listed, its value hidden', async () => {
      const item = await held({
        entity: 'encounter_note',
        recordId: chart.encounter_note,
        op: 'set',
        field: 'data.care.plan',
        value: 'Demo: held for review',
      });
      expect(await shownTo(admin, item)).toMatchObject(HIDDEN);
    });

    it('the review queue reads a held change naming another team’s problem or visit as one naming none, for a reviewer who may not see what either could hold', async () => {
      // Their Non-Medical visit, whose summary a reviewer who reads no Medical note would be shown.
      const visit = await tess.phone.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'non_medical' },
      });
      expect((await tess.send(visit)).map((r) => r.status)).toEqual(['accepted']);
      const summary = await held({
        entity: 'encounter',
        recordId: visit.recordId,
        op: 'set',
        field: 'summary',
        value: 'Demo: held for review',
      });
      const problemNote = await held({
        entity: 'problem_note',
        recordId: randomUUID(),
        op: 'create',
        field: null,
        value: { problemId: chart.problem, text: 'Demo: held for review' },
      });
      const noMedical = await bypass.scope(ours.teamId, 'lakeside-admin@example.com', {
        permissions: PERMISSION_KEYS.filter((p) => p !== 'patients.view'),
      });
      const noSensitive = await bypass.scope(ours.teamId, 'lakeside-admin@example.com', {
        permissions: PERMISSION_KEYS.filter((p) => p !== 'patients.view_sensitive'),
      });
      expect(await shownTo(noMedical, summary)).toMatchObject(HIDDEN);
      expect(await shownTo(noSensitive, problemNote)).toMatchObject(HIDDEN);
    });

    it('the review queue logs a held change naming another team’s record with no patient of theirs, and ours with ours', async () => {
      const ourProblem = await createProblem(h, ours.teamId, ourPatient, staff.principal.userId);
      const items = [
        await held({
          entity: 'patient_allergy',
          recordId: chart.patient_allergy,
          op: 'set',
          field: 'status',
          value: 'resolved',
        }),
        await held({
          entity: 'problem_note',
          recordId: randomUUID(),
          op: 'create',
          field: null,
          value: { problemId: chart.problem, text: 'Demo: held for review' },
        }),
        await held({
          entity: 'note_signoff',
          recordId: randomUUID(),
          op: 'create',
          field: null,
          value: { noteId: chart.encounter_note, act: 'complete' },
        }),
        await held({
          entity: 'problem_note',
          recordId: randomUUID(),
          op: 'create',
          field: null,
          value: { problemId: ourProblem, text: 'Demo: held for review' },
        }),
      ];
      // The patient each listed item is logged with (patient_of_change, migration 0026).
      const logged = async (reviewer: TeamScope) => {
        const since = await lastEvent();
        await listQuarantine(reviewer, { status: 'pending' });
        const events = await h.scratch.owner<{ item: string; patient: string | null }[]>`
          select details->>'itemId' as item, patient_id::text as patient from sineobex.audit_events
          where team_id = ${ours.teamId} and id > ${since}::bigint and action = 'quarantine.item_viewed'`;
        const patientOf = new Map(events.map((e) => [e.item, e.patient]));
        return items.map((i) => patientOf.get(i));
      };
      // On the API's own connection, under the policies, and on one no policy binds.
      const guarded = new TeamScope({ ...admin.deps, db: h.db }, admin.principal, admin.team, admin.meta);
      expect(await logged(guarded)).toEqual([null, null, null, ourPatient]);
      expect(await logged(admin)).toEqual([null, null, null, ourPatient]);
    });

    describe('a receipt another change names is one of the team’s own', () => {
      let taylor: string;
      let guardedStaff: TeamScope;
      /** A receipt of our member's on their phone on the other team, inserted as the push would store it. */
      const theirReceipt = async (r: {
        entity: string;
        recordId: string;
        field: string;
        status: 'accepted' | 'conflict';
        serverVersion: number;
        details: Record<string, unknown>;
      }) => {
        const id = randomUUID();
        await h.scratch.owner`
          insert into sineobex.sync_changes
            (change_id, team_id, device_id, user_id, device_seq, entity, record_id, op, field, value_hash,
             base_version, device_time, status, server_version, details)
          values (${id}, ${theirs.teamId}, ${theirPhoneOfOurs.deviceId}, ${taylor}, 1, ${r.entity}, ${r.recordId},
                  'set', ${r.field}, ${'0'.repeat(64)}, 0, now(), ${r.status}, ${r.serverVersion},
                  ${h.scratch.owner.json(r.details as never)})`;
        return id;
      };
      const pushed = (sender: TeamScope, change: Change) =>
        pushOnBypass(sender, {
          deviceId: ours.phone.deviceId,
          clock: { deviceTime: h.clock.now.toISOString() },
          unsynced: { counts: {} },
          changes: [change],
        });

      beforeAll(async () => {
        taylor = staff.principal.userId;
        // The API's own connection, under the policies: every answer below is the one it gives.
        guardedStaff = new TeamScope({ ...staff.deps, db: h.db }, staff.principal, staff.team, staff.meta);
      });

      it('a set following a change the other team holds is no set that saw our value', async () => {
        const stale = async (sender: TeamScope) => {
          const patient = (await createPatient(h, ours.teamId, taylor, { preferredName: 'Demo Ash' })).id;
          // Accepted there, under our patient's ID (another entity's record of theirs), at our version.
          const followed = await theirReceipt({
            entity: 'patient_alias',
            recordId: patient,
            field: 'preferredName',
            status: 'accepted',
            serverVersion: 1,
            details: {},
          });
          const set = await ours.phone.change({
            entity: 'patient',
            recordId: patient,
            op: 'set',
            field: 'preferredName',
            value: 'Demo Ash Lake',
            baseVersion: 0,
            follows: followed,
          });
          const answer = await pushed(sender, set);
          const [row] = await h.scratch.owner<{ name: string }[]>`
            select preferred_name as name from sineobex.patients where id = ${patient}`;
          return [answer.results[0]!.status, answer.results[0]!.details?.outcome, row!.name];
        };
        expect(await stale(guardedStaff)).toEqual(['accepted', 'kept_both', 'Demo Ash']);
        expect(await stale(staff)).toEqual(['accepted', 'kept_both', 'Demo Ash']);
      });

      it('an answer to a conflict the other team holds is no answer to one that showed our survivor', async () => {
        const answered = async (sender: TeamScope) => {
          // Our merged entry, whose survivor is Ongoing.
          const survivor = await createProblem(h, ours.teamId, ourPatient, taylor, {
            statuses: ['new', 'ongoing'],
          });
          const merged = await createProblem(h, ours.teamId, ourPatient, taylor);
          await h.scratch.owner`update sineobex.problems set merged_into = ${survivor} where id = ${merged}`;
          // A conflict there that showed our survivor, as the problem card's would.
          const shown = await theirReceipt({
            entity: 'problem',
            recordId: merged,
            field: 'status',
            status: 'conflict',
            serverVersion: 2,
            details: { redirectedTo: survivor },
          });
          const answer = await ours.phone.change({
            entity: 'problem',
            recordId: merged,
            op: 'set',
            field: 'status',
            value: { status: 'resolved', encounterId: null },
            baseVersion: 2,
            conflictOf: shown,
            resolution: 'replace',
          });
          const result = (await pushed(sender, answer)).results[0]!;
          const [row] = await h.scratch.owner<{ status: string }[]>`
            select status from sineobex.problems where id = ${survivor}`;
          return [result.status, row!.status];
        };
        expect(await answered(guardedStaff)).toEqual(['conflict', 'ongoing']);
        expect(await answered(staff)).toEqual(['conflict', 'ongoing']);
      });
    });

    it('a flag’s change id is checked against the team’s own changes: one another team holds is no change of ours', async () => {
      const before = await theirRows();
      const since = await lastEvent();
      // Read as row-level security reads it, the request is a new change, checked as one: a flag the
      // team lacks is refused as unknown before the id is ever tried.
      const outcome = await refusal(
        flags.setPatientFlag(
          admin,
          ourPatient,
          {
            id: chart.patient_flag_change,
            flagId: randomUUID(),
            action: 'set',
            reason: 'Demo: not our change',
          },
          '/v1/patients/:patientId/flags',
        ),
      );
      expect(outcome).toEqual([422, 'unknown_flag']);
      expect(await theirRows()).toEqual(before);
      expect(await ourEvents(since)).toEqual([]);
    });

    it('a remote wipe finds no phone of another team: 404, their phone still active, nothing logged', async () => {
      const before = await theirRows();
      const since = await lastEvent();
      const outcome = await refusal(requestWipe(admin, theirs.phone.deviceId, 'Demo: not our phone'));
      expect(outcome).toEqual([404, 'not_found']);
      expect(await theirRows()).toEqual(before);
      expect(await ourEvents(since)).toEqual([]);
    });

    it('a push names a phone of the team: one its person registered on another team is refused, and nothing is written', async () => {
      const before = await theirRows();
      const since = await lastEvent();
      const visit = await theirPhoneOfOurs.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'non_medical' },
      });
      const outcome = await refusal(
        pushOnBypass(staff, {
          deviceId: theirPhoneOfOurs.deviceId,
          clock: { deviceTime: h.clock.now.toISOString() },
          unsynced: { counts: { encounters: 1 } },
          changes: [visit],
        }),
      );
      expect(outcome).toEqual([409, 'device_not_registered']);
      expect(await theirRows()).toEqual(before);
      expect(await ourEvents(since)).toEqual([]);
      expect(
        await h.scratch.owner`select 1 from sineobex.encounters where id = ${visit.recordId}`,
      ).toHaveLength(0);
    });

    it('registering a phone another team holds is refused, even by its own person with its own key', async () => {
      const before = await theirRows();
      const outcome = await refusal(
        registerDevice(staff, {
          deviceId: theirPhoneOfOurs.deviceId,
          platform: 'android',
          appVersion: '0.3.0',
          publicKey: theirPhoneOfOurs.publicKey,
        }),
      );
      expect(outcome).toEqual([409, 'device_exists']);
      expect(await theirRows()).toEqual(before);
    });

    it('a person on two teams lists and marks read only the team’s own notices', async () => {
      const [notice] = await h.scratch.owner<{ id: string }[]>`
        insert into sineobex.user_notices (team_id, user_id, kind, entity, record_id, note_id)
        select ${theirs.teamId}, id, 'note_assigned', 'encounter_note', ${chart.encounter_note}, ${chart.encounter_note}
        from sineobex.users where email = 'lakeside-staff@example.com'
        returning id`;
      const ourNotices = await h.scratch.owner<{ id: string }[]>`
        select n.id from sineobex.user_notices n join sineobex.users u on u.id = n.user_id
        where n.team_id = ${ours.teamId} and u.email = 'lakeside-staff@example.com'
        order by n.created_at desc`;
      expect((await listNotices(staff)).map((n) => n.id)).toEqual(ourNotices.map((n) => n.id));
      const before = await theirRows();
      expect(await refusal(markNoticeRead(staff, notice!.id))).toEqual([404, 'not_found']);
      expect(await theirRows()).toEqual(before);
    });

    describe('field reviews', () => {
      let theirReview: string;
      let ourReview: string;

      beforeAll(async () => {
        const opened = async (team: string, patient: string, field: string, needs: string, at: string) =>
          (
            await h.scratch.owner<{ id: string }[]>`
              insert into sineobex.field_reviews (team_id, patient_id, entity, record_id, field, needs, opened_at)
              values (${team}, ${patient}, 'patient', ${patient}, ${field}, ${needs}, ${at})
              returning id`
          )[0]!.id;
        theirReview = await opened(
          theirs.teamId,
          chart.patient,
          'legalName',
          'patients.correct_identity',
          '2026-11-01T09:00:00Z',
        );
        ourReview = await opened(
          ours.teamId,
          ourPatient,
          'preferredName',
          'patients.edit',
          '2026-11-02T09:00:00Z',
        );
      });

      it('a decision finds no review of another team: 404, never refused by that review’s keys, nothing logged', async () => {
        // A reviewer of ours who may not correct an identity: asked by another team's review, they
        // would be refused, and the refusal logged on our chain, for a review we never had.
        const reviewer = await bypass.scope(ours.teamId, 'lakeside-admin@example.com', {
          permissions: PERMISSION_KEYS.filter((p) => p !== 'patients.correct_identity'),
        });
        const before = await theirRows();
        const since = await lastEvent();
        const outcome = await refusal(
          fieldReviews.decideFieldReview(reviewer, theirReview, {
            keep: 'current',
            baseVersion: 1,
            comment: 'Demo: not ours to decide',
          }),
        );
        expect(outcome).toEqual([404, 'not_found']);
        expect(await theirRows()).toEqual(before);
        expect(await ourEvents(since)).toEqual([]);
      });

      it('a cursor naming another team’s review reads as one the team never had: an empty page', async () => {
        const page = await fieldReviews.listFieldReviews(admin, { status: 'open', afterId: theirReview });
        expect([page.reviews, page.nextAfterId]).toEqual([[], null]);
        // The team's own review is on its first page (other cases here open reviews of their own).
        const first = await fieldReviews.listFieldReviews(admin, { status: 'open' });
        expect(first.reviews.map((r) => r.id)).toContain(ourReview);
      });
    });

    describe('problem reversals', () => {
      let theirRequest: string;
      let ourRequest: string;

      beforeAll(async () => {
        const [ourStaff] = await h.scratch.owner<{ id: string }[]>`
          select id from sineobex.users where email = 'lakeside-staff@example.com'`;
        // A Resolved entry, and a new one asking for it to be reversed (a reversal request), made at [at].
        const requested = async (team: string, patient: string, author: string, at: string) => {
          const original = await createProblem(h, team, patient, author, { statuses: ['new', 'resolved'] });
          const request = await createProblem(h, team, patient, author);
          await h.scratch.owner`
            update sineobex.problems set resolved_in_error_of = ${original}, reversal_request = 'open', created_at = ${at}
            where id = ${request}`;
          return request;
        };
        theirRequest = await requested(theirs.teamId, chart.patient, tess.id, '2026-11-01T09:00:00Z');
        ourRequest = await requested(ours.teamId, ourPatient, ourStaff!.id, '2026-11-02T09:00:00Z');
      });

      it('a decision on a reversal finds no problem of another team: 404, their request still open, nothing logged', async () => {
        const before = await theirRows();
        const since = await lastEvent();
        const outcome = await refusal(
          problemsAdmin.declineReversal(admin, theirRequest, { reason: 'Demo: not ours to decide' }),
        );
        expect(outcome).toEqual([404, 'not_found']);
        expect(await theirRows()).toEqual(before);
        expect(await ourEvents(since)).toEqual([]);
      });

      it('a cursor naming another team’s request reads as one the team never had: an empty page', async () => {
        const page = await problemsAdmin.listReversals(admin, { afterId: theirRequest });
        expect([page.requests, page.nextAfterId]).toEqual([[], null]);
        const first = await problemsAdmin.listReversals(admin, {});
        expect(first.requests.map((r) => r.request.id)).toEqual([ourRequest]);
      });
    });

    describe('ID cards', () => {
      it('the cards of a patient of another team are not read: 404, nothing logged', async () => {
        const since = await lastEvent();
        expect(await refusal(idLinks.getIdLinks(admin, chart.patient))).toEqual([404, 'not_found']);
        expect(await ourEvents(since)).toEqual([]);
      });

      it('the handshake issues a card on the issuer’s team alone: another team’s patient is missing', async () => {
        const before = await theirRows();
        // What it answers, or what the insert of a card naming another team's patient throws.
        const outcome = await admin
          .tx((tx, audit) =>
            idLinks.idLinkHandshake(
              tx,
              audit,
              {
                teamId: ours.teamId,
                linkId: randomUUID(),
                patientId: chart.patient,
                token: idLinks.newIdLinkToken(),
                replacesLinkId: null,
                reason: 'first_card',
                effectiveAt: h.clock.now,
                clockVerified: true,
                madeOffline: false,
                issuedBy: admin.principal.userId,
                deviceId: null,
                changeId: null,
              },
              'online',
            ),
          )
          .catch((e: unknown) => e);
        expect(outcome).toEqual({
          status: 'rejected',
          reason: 'stale_reference',
          problem: 'patient_missing',
        });
        expect(await theirRows()).toEqual(before);
      });

      it('a card ID another team holds is no card of ours: the key refuses it, as row-level security has it', async () => {
        const before = await theirRows();
        // A phone's card for our patient under their card's ID: stored as a rejection by the key.
        const card = await ours.phone.change({
          entity: 'id_link',
          recordId: chart.id_link,
          op: 'create',
          value: {
            patientId: ourPatient,
            token: idLinks.newIdLinkToken(),
            replacesLinkId: null,
            reason: 'first_card',
          },
        });
        const answer = await pushOnBypass(staff, {
          deviceId: ours.phone.deviceId,
          clock: { deviceTime: h.clock.now.toISOString() },
          unsynced: { counts: {} },
          changes: [card],
        });
        expect(
          answer.results.map((r) => [r.status, r.status === 'rejected' && r.reason, r.details?.problem]),
        ).toEqual([['rejected', 'validation', 'server_constraint']]);
        // The desk's issue under it: refused by the key, as an ID of the team's own is, never answered
        // from their card; on the API's own connection too (review finding RB-2: it was a 500).
        const issue = (desk: TeamScope) =>
          refusal(
            idLinks.issueIdLink(desk, ourPatient, {
              linkId: chart.id_link,
              replacesLinkId: null,
              reason: 'first_card',
            }),
          );
        const guarded = new TeamScope({ ...admin.deps, db: h.db }, admin.principal, admin.team, admin.meta);
        expect(await issue(guarded)).toEqual([409, 'link_id_taken']);
        expect(await issue(admin)).toEqual([409, 'link_id_taken']);
        expect(await theirRows()).toEqual(before);
      });
    });

    describe('a create’s record IDs', () => {
      let lou: Clinician;
      let louScope: TeamScope;
      let louNote: HeldNote;

      beforeAll(async () => {
        lou = await clinician(h, ours, 'lakeside-lou@example.com', 'Lou (demo)', 'attending');
        louNote = await noteOn(lou, await visitOf(lou, ourPatient), TEST_NOTE_TYPES[0]!, {
          'care.plan': 'Demo: water',
        });
        await finishNote(lou, louNote, 'complete', 'completed');
        louScope = await bypass.scope(ours.teamId, 'lakeside-lou@example.com');
      });

      /** Pushes [changes] from [who]'s phone on the bypass connection; each answer's status, reason and problem. */
      const answers = async (who: TeamScope, phone: FakePhone, ...changes: Change[]) =>
        (
          await pushOnBypass(who, {
            deviceId: phone.deviceId,
            clock: { deviceTime: h.clock.now.toISOString() },
            unsynced: { counts: {} },
            changes,
          })
        ).results.map((r) => [r.status, r.status === 'rejected' && r.reason, r.details?.problem]);

      it('a patient’s consent IDs another team holds are met by the key, as row-level security has it', async () => {
        const before = await theirRows();
        const value = intakeValue({ preferredName: 'Demo Ivy' });
        const intake = await ours.phone.change({
          entity: 'patient',
          op: 'create',
          value: { ...value, consent: { ...value.consent, id: chart.patient_consent } },
        });
        expect(await answers(staff, ours.phone, intake)).toEqual([
          ['rejected', 'validation', 'server_constraint'],
        ]);
        expect(await theirRows()).toEqual(before);
        expect(
          await h.scratch.owner`select 1 from sineobex.patients where id = ${intake.recordId}`,
        ).toHaveLength(0);
      });

      it('a correction’s ID another team holds is met by the key, which rolls back our note’s change', async () => {
        const ourNote = () =>
          h.scratch.owner`select data, version from sineobex.encounter_notes where id = ${louNote.noteId}`;
        const ourBefore = await ourNote();
        const before = await theirRows();
        const correction = await lou.phone.change({
          entity: 'note_correction',
          recordId: chart.note_correction,
          op: 'create',
          value: {
            noteId: louNote.noteId,
            changes: [{ field: 'data.care.plan', newValue: 'Demo: water and a blanket', baseVersion: 1 }],
            reason: 'Demo: the wrong field was picked',
            requestedByPatient: false,
            declined: false,
            claimedCredential: null,
            signoffId: null,
          },
        });
        expect(await answers(louScope, lou.phone, correction)).toEqual([
          ['rejected', 'validation', 'server_constraint'],
        ]);
        expect(await ourNote()).toEqual(ourBefore);
        expect(await theirRows()).toEqual(before);
      });

      it('an order’s or an alert’s ID another team holds is met by the key, with no stock moved', async () => {
        const before = await theirRows();
        const gauze = (await platformIds(h, ours.teamId))['item.gauze']!;
        const order = await lou.phone.change({
          entity: 'encounter_order',
          recordId: chart.encounter_order,
          op: 'create',
          value: {
            encounterId: louNote.encounterId,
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
          },
        });
        const alert = await lou.phone.change({
          entity: 'patient_alert',
          recordId: chart.patient_alert,
          op: 'create',
          value: { patientId: ourPatient, kind: 'other', text: 'Demo: ours to keep', sensitive: false },
        });
        expect(await answers(louScope, lou.phone, order, alert)).toEqual([
          ['rejected', 'validation', 'server_constraint'],
          ['rejected', 'validation', 'server_constraint'],
        ]);
        expect(await theirRows()).toEqual(before);
        expect(
          await h.scratch.owner`select 1 from sineobex.stock_movements where change_id = ${order.changeId}`,
        ).toHaveLength(0);
      });

      it('an addendum naming a sign-off our reviewer rejected names none, whatever another team holds under its ID', async () => {
        // Lou's sign-off was held and rejected; its ID is one another team's sign-off holds.
        await h.scratch.owner`
          insert into sineobex.quarantine_items
            (team_id, device_id, user_id, change_id, entity, record_id, op, value, value_hash, details, device_time,
             reason, status, decided_by, decided_at, decision_reason)
          select ${ours.teamId}, ${lou.phone.deviceId}, ${lou.id}, gen_random_uuid(), 'note_signoff', ${chart.note_signoff},
                 'create', '{}'::jsonb, 'Demo: no hash', '{}'::jsonb, now(), 'permission', 'rejected', ${lou.id}, now(),
                 'Demo: rejected in review'`;
        const before = await theirRows();
        const addendum = await lou.phone.change({
          entity: 'note_addendum',
          op: 'create',
          value: {
            encounterId: louNote.encounterId,
            noteId: louNote.noteId,
            text: 'Demo: called back',
            signoffId: chart.note_signoff,
          },
        });
        expect(await answers(louScope, lou.phone, addendum)).toEqual([['accepted', false, undefined]]);
        expect(await theirRows()).toEqual(before);
      });

      it('another team’s held sign-off under an addendum’s sign-off ID decides nothing of ours', async () => {
        /** A held sign-off create under [id], of [team]'s, in [status]. */
        const heldSignoff = async (team: 'ours' | 'theirs', id: string, status: 'rejected' | 'pending') => {
          const [teamId, who, phone] =
            team === 'ours'
              ? [ours.teamId, lou.id, lou.phone.deviceId]
              : [theirs.teamId, tess.id, theirs.phone.deviceId];
          const decided = status === 'rejected';
          await h.scratch.owner`
            insert into sineobex.quarantine_items
              (team_id, device_id, user_id, change_id, entity, record_id, op, value, value_hash, details, device_time,
               reason, status, decided_by, decided_at, decision_reason)
            values (${teamId}, ${phone}, ${who}, gen_random_uuid(), 'note_signoff', ${id}, 'create', '{}'::jsonb,
                    'Demo: no hash', '{}'::jsonb, now(), 'permission', ${status}, ${decided ? who : null},
                    ${decided ? h.clock.now : null}, ${decided ? 'Demo: rejected in review' : null})`;
        };
        const addendumNaming = (signoffId: string) =>
          lou.phone.change({
            entity: 'note_addendum',
            op: 'create',
            value: {
              encounterId: louNote.encounterId,
              noteId: louNote.noteId,
              text: 'Demo: called back',
              signoffId,
            },
          });
        // Only their reviewer rejected it: we never had it, so the addendum names a sign-off we lack.
        const rejectedThere = randomUUID();
        await heldSignoff('theirs', rejectedThere, 'rejected');
        // Our reviewer rejected it; theirs still waits under the same ID: ours is what counts.
        const pendingThere = randomUUID();
        await heldSignoff('ours', pendingThere, 'rejected');
        await heldSignoff('theirs', pendingThere, 'pending');
        expect(await answers(louScope, lou.phone, await addendumNaming(rejectedThere))).toEqual([
          ['rejected', 'stale_reference', 'note_signoff_missing'],
        ]);
        expect(await answers(louScope, lou.phone, await addendumNaming(pendingThere))).toEqual([
          ['accepted', false, undefined],
        ]);
      });
    });
  });
});

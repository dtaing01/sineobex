import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DefinitionError } from '../src/sync/records.ts';
import { orderMarks } from '../src/sync/read-rules.ts';
import { decideQuarantine, listQuarantine } from '../src/sync/review.ts';
import { bypassRowSecurity, type Bypass } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import { auditMark, createPatient, expectAudit, logSpy, memberWith } from './patient-fixtures.ts';
import type { Permission } from '../src/auth/permissions.ts';
import { editDirect, insertPreset, platformIds } from './presets-fixtures.ts';
import {
  call,
  clinician,
  FakePhone,
  installNoteTypes,
  noteOn,
  push,
  register,
  results,
  secondTeam,
  setRole,
  setupTeam,
  TEST_SENSITIVE_TYPE,
  visitOf,
  type Change,
  type Clinician,
  type Result,
  type Team,
  type Visit,
} from './sync-fixtures.ts';

// Who reads an order or a patient alert through sync (phase 6 design 5.1, 5.5, 6.1, 6.2;
// I1-read-rule): the records read, the review queue (what it lists, hides and leaves out, and who
// may decide) and a value sent back, each by read-rules.ts's one copy of the rules. An order by its
// item's marks, at the order's version and as the team holds it now, by its bundle's items and by
// the note a mapping fired on; a void's reason only to the order's author and a Program Admin; a
// sensitive alert only to its author and the sensitive projection. Every person, item, bag, reason
// and alert is made up.

const VOID_REASON = 'Demo: charted on the wrong person';
const OTHER_VOID = 'Demo: a second look';
const END_REASON = 'Demo: no longer a concern';
const TALK = { 'talk.notes': 'Demo: talked about home' };

/** Whoever pushes: a member with a registered phone. */
interface Sender {
  id: string;
  token: string;
  phone: FakePhone;
  send: (...changes: Change[]) => Promise<Result[]>;
}

interface Snapshot {
  entity: string;
  id: string;
  fields: Record<string, { value: unknown; version: number; changedBy: string | null }>;
  attributes: Record<string, unknown>;
}

interface QueueItem {
  id: string;
  changeId: string;
  field: string | null;
  value: unknown;
  hidden?: true;
}

describe('phase 6 sync: who reads an order or an alert', () => {
  const spy = logSpy();
  let h: Harness;
  let t: Team;
  let ids: Record<string, string>;
  let plain: string;
  let visit: Visit;
  /** Attending: places every order of the records read. */
  let ana: Clinician;
  /** Attending, Healthcare Staff: reads every order but those hidden by a note or a version. */
  let ty: Clinician;
  /** Healthcare Staff with a CHW credential: sensitive orders, but no treatment item's. */
  let cal: Clinician;
  /** Charts and views patients, attending, with no sensitive key. */
  let dee: Sender;
  /** Charts, attending, and sees no patient. */
  let eli: Sender;
  /** Manages the team's people (PL-19), charts and views patients; no sensitive key. */
  let mgr: Sender;
  /** Billing/Data: views patients and codes, charts nothing. */
  let bo: Clinician;
  /** Views patients with the sensitive key, and reads no problems: no sensitive projection. */
  let vic: Sender;
  /** Reviews the queue, charts and views patients; no sensitive key. */
  let rev: Sender;
  /** Reviews the queue with every key a treatment item's order asks. */
  let doc: Sender;
  let treatment: string;
  let mixedKit: string;

  const presetId = (key: string) => {
    const id = ids[key];
    if (!id) throw new Error(`the team holds no ${key}`);
    return id;
  };
  const gauze = () => presetId('item.gauze');

  async function sender(permissions: Permission[], email: string): Promise<Sender> {
    const m = await memberWith(h, t.teamId, permissions, { email, credential: 'attending' });
    const phone = await FakePhone.create();
    await register(h, phone, m.token, t.teamId);
    return {
      id: m.userId,
      token: m.token,
      phone,
      send: async (...changes) => results((await push(h, phone, m.token, t.teamId, changes)).body),
    };
  }

  const orderValue = (itemId: string, more: Record<string, unknown> = {}, at: Visit = visit) => ({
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
    ...more,
  });
  const order = (c: Pick<Sender, 'phone'>, value: unknown) =>
    c.phone.change({ entity: 'encounter_order', op: 'create', value });
  const voiding = (c: Pick<Sender, 'phone'>, orderId: string, reason = VOID_REASON) =>
    c.phone.change({
      entity: 'encounter_order',
      recordId: orderId,
      op: 'set',
      field: 'voided',
      value: { reason },
    });
  const alert = (c: Pick<Sender, 'phone'>, sensitive: boolean, patientId = plain) =>
    c.phone.change({
      entity: 'patient_alert',
      op: 'create',
      value: { patientId, kind: 'clinical', text: 'Demo: ask before any exam', sensitive },
    });
  const ending = (c: Pick<Sender, 'phone'>, alertId: string, reason = END_REASON) =>
    c.phone.change({
      entity: 'patient_alert',
      recordId: alertId,
      op: 'set',
      field: 'ended',
      value: { reason },
    });

  /** Sends each change, each taken. */
  const taken = async (c: Pick<Sender, 'send'>, ...changes: Change[]) => {
    const answers = await c.send(...changes);
    expect(
      answers.map((r) => r.status),
      JSON.stringify(answers),
    ).toEqual(changes.map(() => 'accepted'));
    return changes.map((ch) => ch.recordId);
  };

  const readAs = async (token: string, entity: string, recordIds: string[]) => {
    const r = await call(h, '/v1/sync/records', {
      method: 'POST',
      token,
      teamId: t.teamId,
      json: { records: recordIds.map((id) => ({ entity, id })) },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body as { records: Snapshot[]; missing: { entity: string; id: string }[] };
  };

  const queueFor = async (token: string, query = '') => {
    const r = await call(h, `/v1/team/quarantine${query}`, { token, teamId: t.teamId });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body as {
      items: QueueItem[];
      nextAfterId: string | null;
      people: { userId: string; displayName: string }[];
    };
  };
  const decide = (token: string, itemId: string, decision: 'accept' | 'reject') =>
    call(h, `/v1/team/quarantine/${itemId}/decision`, {
      method: 'POST',
      token,
      teamId: t.teamId,
      json: { decision, reason: 'Demo: checked with the team' },
    });
  const itemOf = async (c: Change) =>
    (
      await h.scratch.owner<{ id: string; status: string }[]>`
        select id, status from sineobex.quarantine_items where change_id = ${c.changeId}`
    )[0]!;
  const noticesAbout = (recordId: string) =>
    h.scratch.owner<{ userId: string; kind: string; entity: string; patientId: string | null }[]>`
      select user_id as "userId", kind, entity, patient_id as "patientId"
      from sineobex.user_notices where record_id = ${recordId} order by created_at, id`;

  const itemBody = (name: string, more: Record<string, unknown> = {}) => ({
    name,
    categoryId: presetId('order_category.supplies'),
    unit: 'each',
    medical: false,
    captureLot: false,
    result: null,
    ...more,
  });

  beforeAll(async () => {
    h = await createHarness({ log: spy.log });
    t = await setupTeam(h);
    ids = await platformIds(h, t.teamId);
    await installNoteTypes(h, t.teamId, [TEST_SENSITIVE_TYPE]);
    ana = await clinician(h, t, 'ana@example.com', 'Ana (demo)', 'attending');
    ty = await clinician(h, t, 'ty@example.com', 'Ty (demo)', 'attending');
    cal = await clinician(h, t, 'cal@example.com', 'Cal (demo)', 'chw');
    bo = await clinician(h, t, 'bo@example.com', 'Bo (demo)', 'none', 'billing_data');
    dee = await sender(['patients.view', 'encounters.chart'], 'dee@example.com');
    vic = await sender(['patients.view', 'patients.view_sensitive'], 'vic@example.com');
    eli = await sender(['encounters.chart'], 'eli@example.com');
    mgr = await sender(['team.manage_users', 'patients.view', 'encounters.chart'], 'mgr@example.com');
    rev = await sender(['quarantine.review', 'patients.view', 'encounters.chart'], 'rev@example.com');
    doc = await sender(
      ['quarantine.review', 'patients.view', 'patients.view_sensitive', 'encounters.chart'],
      'doc@example.com',
    );
    treatment = (
      await insertPreset(
        h,
        t.teamId,
        'item',
        itemBody('Demo: treatment item', { medical: true, sensitivity: 'treatment' }),
        t.adminId,
      )
    ).id;
    // A team's own bundle that lists an unmarked item beside a sensitive one: the platform's
    // sensitive bundles hold one item each.
    mixedKit = (
      await insertPreset(
        h,
        t.teamId,
        'bundle',
        {
          name: 'Demo: mixed kit',
          medical: false,
          prompt: '',
          lines: [
            { itemId: gauze(), qty: 1, core: true },
            { itemId: presetId('item.injection_kit'), qty: 1, core: true },
          ],
        },
        t.adminId,
      )
    ).id;
    plain = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Ash' })).id;
    visit = await visitOf(ana, plain);
  });
  afterAll(() => h.close());

  describe('the records read', () => {
    const made: Record<string, string> = {};

    beforeAll(async () => {
      const raised = (await insertPreset(h, t.teamId, 'item', itemBody('Demo: raised item'), t.adminId)).id;
      const lowered = (
        await insertPreset(
          h,
          t.teamId,
          'item',
          itemBody('Demo: lowered item', { sensitivity: 'sensitive' }),
          t.adminId,
        )
      ).id;
      const broken = (await insertPreset(h, t.teamId, 'item', itemBody('Demo: broken item'), t.adminId)).id;
      const note = await noteOn(ana, visit, TEST_SENSITIVE_TYPE, TALK);
      const changes = {
        plain: await order(ana, orderValue(gauze())),
        medical: await order(ana, orderValue(presetId('item.acetaminophen'))),
        sensitive: await order(ana, orderValue(presetId('item.injection_kit'))),
        treatment: await order(ana, orderValue(treatment)),
        bundled: await order(
          ana,
          orderValue(gauze(), { source: 'bundle', bundleId: mixedKit, bundleVersion: 1 }),
        ),
        mapped: await order(
          ana,
          orderValue(gauze(), {
            source: 'mapping',
            mapId: presetId('field_supply_map.wound_care_dressing_applied'),
            noteId: note.noteId,
          }),
        ),
        raised: await order(ana, orderValue(raised)),
        lowered: await order(ana, orderValue(lowered)),
        broken: await order(ana, orderValue(broken)),
      };
      await taken(ana, ...Object.values(changes));
      for (const [name, c] of Object.entries(changes)) made[name] = c.recordId;
      // Raised to sensitive after its order; lowered to none after its order, and ordered again at
      // the lowered version.
      await editDirect(
        h,
        t.teamId,
        raised,
        itemBody('Demo: raised item', { sensitivity: 'sensitive' }),
        t.adminId,
      );
      await editDirect(h, t.teamId, lowered, itemBody('Demo: lowered item'), t.adminId);
      // A version whose body does not parse: what it marks cannot be told.
      await editDirect(h, t.teamId, broken, { name: 'Demo: broken item' }, t.adminId);
      const again = await order(ana, orderValue(lowered, { itemVersion: 2 }));
      await taken(ana, again);
      made.loweredSince = again.recordId;
    });

    const all = [
      'plain',
      'medical',
      'sensitive',
      'treatment',
      'bundled',
      'mapped',
      'raised',
      'lowered',
      'loweredSince',
    ];
    const without = (...hidden: string[]) => all.filter((n) => !hidden.includes(n));

    it.each([
      // Its author reads their own order whatever its marks, even marks that cannot be read.
      ['its author', () => ana.token, [...all, 'broken']],
      ['an attending with the sensitive key', () => ty.token, all],
      // A CHW credential charts no Medical, which a treatment item's order asks (CO-1, CO-19).
      ['a CHW credential with the sensitive key', () => cal.token, without('treatment')],
      // A Program Admin with no credential is read as one.
      ['a Program Admin with no credential', () => t.adminToken, without('treatment')],
      // No sensitive key: not the sensitive item's, the treatment item's, the line its bundle's
      // sensitive item gives away, the line of a note they may not read, nor either marked version.
      ['a member who charts with no sensitive key', () => dee.token, ['plain', 'medical', 'loweredSince']],
      // No patients.view: no order at all, though the read itself is theirs.
      ['a member who charts and sees no patient', () => eli.token, []],
    ])(
      'gives %s the orders the rule shows them, and reports the rest missing',
      async (_who, token, expected) => {
        const names = Object.keys(made);
        const before = await auditMark(h);
        const read = await readAs(
          token(),
          'encounter_order',
          names.map((n) => made[n]!),
        );
        const nameOf = (id: string) => names.find((n) => made[n] === id);
        expect(read.records.map((r) => nameOf(r.id)).sort()).toEqual([...expected].sort());
        expect(read.missing.map((r) => nameOf(r.id)).sort()).toEqual(
          names.filter((n) => !expected.includes(n)).sort(),
        );
        // Each order shown is logged as a view of its patient; one reported missing is not.
        const viewed = expected.length
          ? (await expectAudit(h, 'patient.viewed', { after: before })).filter(
              (e) => e.entity === 'encounter_order',
            )
          : [];
        expect(viewed.map((e) => nameOf(e.entityId!)).sort()).toEqual([...expected].sort());
        for (const e of viewed) expect(e.patientId).toBe(plain);
      },
    );

    it('refuses the order read to the CHW and Billing/Data presets, which chart nothing (readNeed)', async () => {
      for (const token of [t.chwToken, bo.token]) {
        const r = await call(h, '/v1/sync/records', {
          method: 'POST',
          token,
          teamId: t.teamId,
          json: { records: [{ entity: 'encounter_order', id: made.plain }] },
        });
        expect([r.status, r.body.error?.code]).toEqual([403, 'forbidden']);
      }
    });
  });

  describe('a voided order', () => {
    let voided: string;
    let hiddenVoided: string;

    beforeAll(async () => {
      const shown = await order(ana, orderValue(gauze()));
      const hidden = await order(ana, orderValue(presetId('item.injection_kit')));
      await taken(ana, shown, hidden);
      await taken(ana, await voiding(ana, shown.recordId));
      voided = shown.recordId;
      hiddenVoided = hidden.recordId;
      await taken(ana, await voiding(ana, hidden.recordId));
    });

    it('carries its reason only to its author and to holders of team.manage_users; anyone else reads it voided, the key left out', async () => {
      const voidedFor = async (token: string) => {
        const [record] = (await readAs(token, 'encounter_order', [voided])).records;
        return record!.fields.voided;
      };
      for (const token of [ana.token, t.adminToken, mgr.token]) {
        expect(await voidedFor(token)).toMatchObject({
          value: { reason: VOID_REASON },
          version: 1,
          changedBy: ana.id,
        });
      }
      for (const token of [ty.token, cal.token, dee.token]) {
        expect(await voidedFor(token)).toEqual({
          value: {},
          version: 1,
          changedBy: ana.id,
          changedAt: expect.any(String),
        });
      }
    });

    it('reads an order at its row’s version, made when the server received it, with its void', async () => {
      const made = await order(ana, orderValue(gauze()));
      await taken(ana, made);
      const [orderRow] = await h.scratch.owner<{ receivedAt: Date }[]>`
        select received_at as "receivedAt" from sineobex.encounter_orders where id = ${made.recordId}`;
      const madeAt = orderRow!.receivedAt.toISOString();
      const [fresh] = (await readAs(ana.token, 'encounter_order', [made.recordId])).records;
      // One transaction made the row and dated its receipt.
      expect(fresh).toMatchObject({ version: 1, status: 'active', createdAt: madeAt, updatedAt: madeAt });
      expect(fresh!.fields).toEqual({
        voided: { value: null, version: 0, changedBy: null, changedAt: null },
      });
      await taken(ana, await voiding(ana, made.recordId));
      // Its last write is the void's, received with the stock the void gives back.
      const [back] = await h.scratch.owner<{ receivedAt: Date }[]>`
        select received_at as "receivedAt" from sineobex.stock_movements
        where order_id = ${made.recordId} and reason = 'void'`;
      const [read] = (await readAs(ana.token, 'encounter_order', [made.recordId])).records;
      expect(read).toMatchObject({
        version: 2,
        status: 'voided',
        createdAt: madeAt,
        updatedAt: back!.receivedAt.toISOString(),
      });
      expect(read!.fields).toEqual({
        voided: {
          value: { reason: VOID_REASON },
          version: 1,
          changedBy: ana.id,
          changedAt: expect.any(String),
        },
      });
    });

    it('sends a void kept in history back with the reason only as the sender may read the order, as they are now', async () => {
      const kept = { status: 'accepted', details: { outcome: 'history_only' } };
      // Its author's own second void is kept in history, answered with the void that stands.
      const own = await voiding(ana, voided, OTHER_VOID);
      expect((await ana.send(own))[0]).toMatchObject({
        ...kept,
        server: { value: { reason: VOID_REASON }, version: 1, changedBy: ana.id },
      });
      // Anyone else's void is held, a Program Admin accepts it into history, and the same change
      // sent again tells its sender what their read shows: voided, and nothing of why; nothing at
      // all of an order hidden from them.
      for (const [who, orderId, server] of [
        [ty, voided, { value: {}, version: 1, changedBy: ana.id, changedAt: expect.any(String) }],
        [dee, hiddenVoided, { value: null, version: 0, changedBy: null, changedAt: null }],
      ] as const) {
        const theirs = await voiding(who, orderId, OTHER_VOID);
        expect((await who.send(theirs))[0]).toMatchObject({ reason: 'permission', quarantined: true });
        const accepted = await decide(t.adminToken, (await itemOf(theirs)).id, 'accept');
        expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
        const before = await auditMark(h);
        const [retry] = await who.send(theirs);
        expect(retry).toMatchObject(kept);
        expect(retry!.server).toEqual(server);
        expect(JSON.stringify(retry)).not.toContain(VOID_REASON);
        // What it sends is a read, and logged; nothing sent is nothing read.
        const rows = await h.scratch.owner<{ entityId: string }[]>`
          select entity_id as "entityId" from sineobex.audit_events
          where action = 'patient.viewed' and id > ${before}::bigint and actor_user_id = ${who.id}`;
        expect(rows.map((r) => r.entityId)).toEqual(server.version === 0 ? [] : [orderId]);
      }
    });

    it('sends a CHW credential nothing of a treatment item’s voided order when its held void is taken into history', async () => {
      // Reads the treatment item's order (an attending credential, the sensitive key) and its void's
      // reason (team.manage_users), so may accept a held void of it.
      const boss = await sender(
        [
          'quarantine.review',
          'team.manage_users',
          'patients.view',
          'patients.view_sensitive',
          'encounters.chart',
        ],
        'boss@example.com',
      );
      const made = await order(ana, orderValue(treatment));
      await taken(ana, made);
      await taken(ana, await voiding(ana, made.recordId));
      // Cal's credential charts no Medical: the records read hides a treatment item's order from her,
      // and what the server sends her back reads her own credential (review finding A-7).
      expect((await readAs(cal.token, 'encounter_order', [made.recordId])).records).toEqual([]);
      const theirs = await voiding(cal, made.recordId, OTHER_VOID);
      expect((await cal.send(theirs))[0]).toMatchObject({ reason: 'permission', quarantined: true });
      const accepted = await decide(boss.token, (await itemOf(theirs)).id, 'accept');
      expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
      const before = await auditMark(h);
      const [retry] = await cal.send(theirs);
      expect(retry).toMatchObject({ status: 'accepted', details: { outcome: 'history_only' } });
      expect(retry!.server).toEqual({ value: null, version: 0, changedBy: null, changedAt: null });
      const rows = await h.scratch.owner<{ entityId: string }[]>`
        select entity_id as "entityId" from sineobex.audit_events
        where action = 'patient.viewed' and id > ${before}::bigint and actor_user_id = ${cal.id}`;
      expect(rows).toEqual([]);
    });
  });

  describe('patient alerts', () => {
    let open: string;
    let marked: string;
    let deesOwn: string;

    beforeAll(async () => {
      const shown = await alert(ana, false);
      const hidden = await alert(ana, true);
      const own = await alert(dee, true);
      await taken(ana, shown, hidden);
      await taken(dee, own);
      [open, marked, deesOwn] = [shown.recordId, hidden.recordId, own.recordId];
    });

    it.each([
      ['their author, and the sensitive projection', () => ana.token, ['open', 'marked', 'deesOwn']],
      ['a Program Admin', () => t.adminToken, ['open', 'marked', 'deesOwn']],
      ['a CHW credential with the sensitive key', () => cal.token, ['open', 'marked', 'deesOwn']],
      // The sensitive projection asks patients.view_sensitive: only their own marked alert.
      ['a member who charts with no sensitive key', () => dee.token, ['open', 'deesOwn']],
      // The projection asks for the problems too: the sensitive key alone reads no marked alert.
      ['a member with the sensitive key who reads no problems', () => vic.token, ['open']],
      ['the CHW preset', () => t.chwToken, ['open']],
      ['the Billing/Data preset', () => bo.token, ['open']],
    ])(
      'gives %s the alerts the rule shows them, and reports the rest missing',
      async (_who, token, expected) => {
        const names = { open, marked, deesOwn };
        const read = await readAs(token(), 'patient_alert', Object.values(names));
        const nameOf = (id: string) => Object.entries(names).find(([, v]) => v === id)![0];
        expect(read.records.map((r) => nameOf(r.id)).sort()).toEqual([...expected].sort());
        expect(read.missing.map((r) => nameOf(r.id)).sort()).toEqual(
          Object.keys(names)
            .filter((n) => !expected.includes(n))
            .sort(),
        );
      },
    );

    it('reads an alert at its row’s version, made when the server received it, with its end', async () => {
      const made = await alert(ana, false);
      await taken(ana, made);
      const [alertRow] = await h.scratch.owner<{ receivedAt: Date }[]>`
        select received_at as "receivedAt" from sineobex.patient_alerts where id = ${made.recordId}`;
      const madeAt = alertRow!.receivedAt.toISOString();
      const [fresh] = (await readAs(ana.token, 'patient_alert', [made.recordId])).records;
      // One transaction made the row and dated its receipt.
      expect(fresh).toMatchObject({ version: 1, status: 'active', createdAt: madeAt, updatedAt: madeAt });
      expect(fresh!.fields).toEqual({
        ended: { value: null, version: 0, changedBy: null, changedAt: null },
      });
      await taken(ana, await ending(ana, made.recordId));
      // Its last write is the end's.
      const [endedRow] = await h.scratch.owner<{ updatedAt: Date }[]>`
        select updated_at as "updatedAt" from sineobex.patient_alerts where id = ${made.recordId}`;
      const [read] = (await readAs(ana.token, 'patient_alert', [made.recordId])).records;
      expect(read).toMatchObject({
        version: 2,
        status: 'ended',
        createdAt: madeAt,
        updatedAt: endedRow!.updatedAt.toISOString(),
      });
      expect(read!.fields).toEqual({
        ended: {
          value: { reason: END_REASON },
          version: 1,
          changedBy: ana.id,
          changedAt: expect.any(String),
        },
      });
    });

    it('sends an end kept in history back only as the sender may read the alert', async () => {
      const ended = await ending(ana, marked);
      await taken(ana, ended);
      const kept = { status: 'accepted', details: { outcome: 'history_only' } };
      // Anyone who charts and may read an alert may end it; a second end is kept in history.
      const byCal = await ending(cal, marked, 'Demo: Cal looked again');
      expect((await cal.send(byCal))[0]).toMatchObject({
        ...kept,
        server: { value: { reason: END_REASON }, version: 1, changedBy: ana.id },
      });
      // An end from a sender the alert is hidden from is held (patient-alert.ts mayChange). A Program
      // Admin accepts it into history, and the same change sent again tells its sender nothing of the
      // alert.
      const byDee = await ending(dee, marked, 'Demo: Dee looked again');
      expect((await dee.send(byDee))[0]).toMatchObject({ reason: 'permission', quarantined: true });
      const accepted = await decide(t.adminToken, (await itemOf(byDee)).id, 'accept');
      expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
      const [answer] = await dee.send(byDee);
      expect(answer).toMatchObject(kept);
      expect(answer!.server).toEqual({ value: null, version: 0, changedBy: null, changedAt: null });
    });
  });

  describe('the review queue', () => {
    /** Attending, whose role is lowered to the CHW preset, so everything they chart is held. */
    let kai: Clinician;
    /** The same, with only a sensitive order held. */
    let lia: Clinician;
    const held: Record<string, Change> = {};

    beforeAll(async () => {
      kai = await clinician(h, t, 'kai@example.com', 'Kai (demo)', 'attending');
      lia = await clinician(h, t, 'lia@example.com', 'Lia (demo)', 'attending');
      const note = await noteOn(ana, visit, TEST_SENSITIVE_TYPE, TALK);
      const nobody = await visitOf(ana, null);
      const stored = await order(ana, orderValue(gauze()));
      const storedAlert = await alert(ana, true);
      await taken(ana, stored, storedAlert);
      await setRole(h, t, kai.membershipId, 'community_health_worker');
      await setRole(h, t, lia.membershipId, 'community_health_worker');
      Object.assign(held, {
        plain: await order(kai, orderValue(gauze())),
        sensitive: await order(kai, orderValue(presetId('item.injection_kit'))),
        treatment: await order(kai, orderValue(treatment)),
        bundled: await order(
          kai,
          orderValue(gauze(), { source: 'bundle', bundleId: mixedKit, bundleVersion: 1 }),
        ),
        mapped: await order(
          kai,
          orderValue(gauze(), {
            source: 'mapping',
            mapId: presetId('field_supply_map.wound_care_dressing_applied'),
            noteId: note.noteId,
          }),
        ),
        noPatient: await order(kai, orderValue(gauze(), {}, nobody)),
        alertOpen: await alert(kai, false),
        alertMarked: await alert(kai, true),
        end: await ending(kai, storedAlert.recordId),
        // An end of an alert neither the chart nor the queue holds: what it is for cannot be told.
        endOfNone: await ending(kai, randomUUID()),
      });
      const kais = Object.values(held);
      expect((await kai.send(...kais)).map((r) => [r.reason, r.quarantined])).toEqual(
        kais.map(() => ['permission', true]),
      );
      // Not the author: a Healthcare Staff void is held for a Program Admin (BM-94).
      held.void = await voiding(ty, stored.recordId);
      expect((await ty.send(held.void)).map((r) => [r.reason, r.quarantined])).toEqual([
        ['permission', true],
      ]);
      held.liaOnly = await order(lia, orderValue(presetId('item.injection_kit')));
      expect((await lia.send(held.liaOnly)).map((r) => [r.reason, r.quarantined])).toEqual([
        ['permission', true],
      ]);
    });

    const listed = (items: QueueItem[], name: string) =>
      items.find((i) => i.changeId === held[name]!.changeId);

    it('lists, hides and leaves out each held order, void, alert and end as the rules read it for the reviewer', async () => {
      const before = await auditMark(h);
      const { items } = await queueFor(rev.token);
      // Shown whole: what they may read.
      for (const name of ['plain', 'alertOpen']) {
        expect(listed(items, name), name).toMatchObject({ field: null, value: held[name]!.value });
        expect(listed(items, name)!.hidden, name).toBeUndefined();
      }
      // Listed, and nothing of it shown: a line of a note they may not read, whose item is marked
      // none; a void, whose reason is not theirs (PL-35); an end of no alert there is.
      for (const name of ['mapped', 'void', 'endOfNone']) {
        expect(listed(items, name), name).toMatchObject({ field: null, value: null, hidden: true });
      }
      // Left out, as a hidden flag's change is (D145): a sensitive or treatment item's order, the
      // line its bundle's sensitive item gives away, and a sensitive alert or the end of one.
      for (const name of ['sensitive', 'treatment', 'bundled', 'alertMarked', 'end', 'liaOnly']) {
        expect(listed(items, name), name).toBeUndefined();
      }
      // The view logs the items it shows, and only those.
      const views = await expectAudit(h, 'quarantine.item_viewed', { after: before });
      expect(views.map((e) => e.details.itemId).sort()).toEqual(items.map((i) => i.id).sort());
      expect(JSON.stringify(items)).not.toContain(VOID_REASON);
    });

    it('names in its people filter no one whose only held work it leaves out', async () => {
      const named = (q: Awaited<ReturnType<typeof queueFor>>) => q.people.map((p) => p.userId);
      expect(named(await queueFor(rev.token))).toContain(kai.id);
      expect(named(await queueFor(rev.token))).not.toContain(lia.id);
      const filtered = await queueFor(rev.token, `?userId=${lia.id}`);
      expect([filtered.items, filtered.nextAfterId]).toEqual([[], null]);
      expect(named(filtered)).not.toContain(lia.id);
      expect(named(await queueFor(doc.token))).toContain(lia.id);
    });

    it('lets the reviewer decide nothing it leaves out, and accept nothing it hides', async () => {
      for (const name of ['sensitive', 'treatment', 'bundled', 'alertMarked', 'end']) {
        for (const decision of ['accept', 'reject'] as const) {
          const refused = await decide(rev.token, (await itemOf(held[name]!)).id, decision);
          expect([refused.status, refused.body.error?.code], `${name} ${decision}`).toEqual([
            403,
            'change_hidden',
          ]);
        }
      }
      for (const name of ['mapped', 'void', 'endOfNone']) {
        const refused = await decide(rev.token, (await itemOf(held[name]!)).id, 'accept');
        expect([refused.status, refused.body.error?.code], name).toEqual([403, 'change_hidden']);
      }
      for (const name of ['sensitive', 'treatment', 'bundled', 'alertMarked', 'end', 'mapped', 'void']) {
        expect((await itemOf(held[name]!)).status, name).toBe('pending');
      }
    });

    it('lets a reviewer the rules show them to decide them, the void only one who may read its reason', async () => {
      // A Program Admin with no credential reads no treatment item's order: left out for them too.
      const forAdmin = (await queueFor(t.adminToken)).items;
      expect(listed(forAdmin, 'treatment')).toBeUndefined();
      expect(listed(forAdmin, 'void')).toMatchObject({ field: 'voided', value: { reason: VOID_REASON } });
      expect(listed(forAdmin, 'end')).toMatchObject({ field: 'ended', value: { reason: END_REASON } });
      for (const name of ['sensitive', 'bundled', 'alertMarked']) {
        expect(listed(forAdmin, name), name).toMatchObject({ value: held[name]!.value });
      }
      // One who reads the treatment item's order, and not the void's reason, which neither its
      // author nor a holder of team.manage_users is.
      const forDoc = (await queueFor(doc.token)).items;
      expect(listed(forDoc, 'treatment')).toMatchObject({ value: held.treatment!.value });
      expect(listed(forDoc, 'void')).toMatchObject({ value: null, hidden: true });
      expect((await decide(doc.token, (await itemOf(held.treatment!)).id, 'accept')).status).toBe(200);
      expect((await decide(t.adminToken, (await itemOf(held.void!)).id, 'accept')).status).toBe(200);
      expect((await decide(t.adminToken, (await itemOf(held.end!)).id, 'accept')).status).toBe(200);
    });

    it('tells the sender of a rejected order or alert, naming its patient, and none for a visit with no patient', async () => {
      for (const [token, name] of [
        [rev.token, 'mapped'],
        [t.adminToken, 'sensitive'],
        [t.adminToken, 'noPatient'],
        [t.adminToken, 'alertMarked'],
        [rev.token, 'alertOpen'],
      ] as const) {
        const r = await decide(token, (await itemOf(held[name]!)).id, 'reject');
        expect(r.status, `${name}: ${JSON.stringify(r.body)}`).toBe(200);
      }
      const noticeOf = async (name: string) => noticesAbout(held[name]!.recordId);
      for (const name of ['mapped', 'sensitive']) {
        expect(await noticeOf(name), name).toEqual([
          { userId: kai.id, kind: 'order_not_applied', entity: 'encounter_order', patientId: plain },
        ]);
      }
      expect(await noticeOf('noPatient')).toEqual([
        { userId: kai.id, kind: 'order_not_applied', entity: 'encounter_order', patientId: null },
      ]);
      for (const name of ['alertMarked', 'alertOpen']) {
        expect(await noticeOf(name), name).toEqual([
          { userId: kai.id, kind: 'patient_alert_not_applied', entity: 'patient_alert', patientId: plain },
        ]);
      }
      // The notice holds no text of what was held, and Kai's own list names it so.
      const notices = await call(h, '/v1/team/notices', { token: kai.token, teamId: t.teamId });
      expect(notices.status).toBe(200);
      const kinds = (
        notices.body as unknown as { kind: string; recordId: string; patientId: string | null }[]
      )
        .filter((n) => [held.mapped, held.noPatient, held.alertOpen].some((c) => c!.recordId === n.recordId))
        .map((n) => [n.kind, n.patientId]);
      expect(kinds.sort()).toEqual(
        [
          ['order_not_applied', plain],
          ['order_not_applied', null],
          ['patient_alert_not_applied', plain],
        ].sort(),
      );
      expect(JSON.stringify(notices.body)).not.toContain('Demo: ask before any exam');
      // A held void rejected tells its sender the same, naming the order's patient: the order stands,
      // on the chart, and their phone let go of the void when it was held.
      expect((await decide(t.adminToken, (await itemOf(held.plain!)).id, 'accept')).status).toBe(200);
      const theirs = await voiding(ty, held.plain!.recordId, OTHER_VOID);
      expect((await ty.send(theirs)).map((r) => [r.reason, r.quarantined])).toEqual([['permission', true]]);
      expect((await decide(t.adminToken, (await itemOf(theirs)).id, 'reject')).status).toBe(200);
      expect(await noticesAbout(held.plain!.recordId)).toEqual([
        { userId: ty.id, kind: 'order_not_applied', entity: 'encounter_order', patientId: plain },
      ]);
    });

    it('names the patient of a rejected order on a held visit, and of a rejected void of a held order, through the held creates', async () => {
      // Held together for want of a key: a visit and an order made at it, and an order and its void.
      const waitingVisit = await kai.phone.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'medical', patientId: plain },
      });
      const onIt = await order(kai, orderValue(gauze(), { encounterId: waitingVisit.recordId }));
      const waitingOrder = await order(kai, orderValue(gauze()));
      const undone = await voiding(kai, waitingOrder.recordId);
      const sent = [waitingVisit, onIt, waitingOrder, undone];
      expect((await kai.send(...sent)).map((r) => [r.reason, r.quarantined])).toEqual(
        sent.map(() => ['permission', true]),
      );
      // Each rejected while what it names still waits: the visit's held create names the order's
      // patient, and the order's held create names the void's visit.
      for (const c of [onIt, undone]) {
        const r = await decide(t.adminToken, (await itemOf(c)).id, 'reject');
        expect(r.status, JSON.stringify(r.body)).toBe(200);
      }
      const told = { userId: kai.id, kind: 'order_not_applied', entity: 'encounter_order', patientId: plain };
      expect(await noticesAbout(onIt.recordId)).toEqual([told]);
      expect(await noticesAbout(waitingOrder.recordId)).toEqual([told]);
      // Rejected after its void, the order tells its sender nothing more of the same record.
      expect((await decide(t.adminToken, (await itemOf(waitingOrder)).id, 'reject')).status).toBe(200);
      expect(await noticesAbout(waitingOrder.recordId)).toEqual([told]);
    });

    it('tells the sender of a rejected end, naming its alert’s patient, stored or held, and no patient for an end of no alert', async () => {
      const stored = await alert(ana, false);
      await taken(ana, stored);
      const waiting = await alert(kai, false);
      const ends = {
        ofStored: await ending(kai, stored.recordId),
        ofHeld: await ending(kai, waiting.recordId),
        ofNone: await ending(kai, randomUUID()),
      };
      const answers = await kai.send(waiting, ends.ofStored, ends.ofHeld, ends.ofNone);
      // Held for want of the key, the end of a held alert too.
      expect(answers.map((r) => [r.reason, r.quarantined])).toEqual(answers.map(() => ['permission', true]));
      // Each end rejected while its alert is still held.
      for (const [name, c] of Object.entries(ends)) {
        const r = await decide(t.adminToken, (await itemOf(c)).id, 'reject');
        expect(r.status, `${name}: ${JSON.stringify(r.body)}`).toBe(200);
      }
      const told = {
        userId: kai.id,
        kind: 'patient_alert_not_applied',
        entity: 'patient_alert',
        patientId: plain,
      };
      expect(await noticesAbout(stored.recordId)).toEqual([told]);
      // The held alert's patient, as the queue holds it.
      expect(await noticesAbout(waiting.recordId)).toEqual([told]);
      // What it was for cannot be told, and the phone let go of it all the same.
      expect(await noticesAbout(ends.ofNone.recordId)).toEqual([{ ...told, patientId: null }]);
      // Rejected after its end, the alert tells its sender nothing more of the same record.
      expect((await decide(t.adminToken, (await itemOf(waiting)).id, 'reject')).status).toBe(200);
      expect(await noticesAbout(waiting.recordId)).toEqual([told]);
    });

    it('tells the sender of a void or an end held after they read the notice of the same record, and nothing more while one is unread or of a change held before it', async () => {
      const readAll = async (who: Clinician, recordId: string) => {
        const unread = await h.scratch.owner<{ id: string }[]>`
          select id from sineobex.user_notices
          where record_id = ${recordId} and user_id = ${who.id} and read_at is null`;
        expect(unread.length).toBeGreaterThan(0);
        for (const { id } of unread) {
          const read = await call(h, `/v1/team/notices/${id}/read`, {
            method: 'POST',
            token: who.token,
            teamId: t.teamId,
          });
          expect(read.status).toBe(200);
        }
      };
      const rejected = async (who: Clinician, ...changes: Change[]) => {
        expect((await who.send(...changes)).map((r) => r.quarantined)).toEqual(changes.map(() => true));
        for (const c of changes) {
          const r = await decide(t.adminToken, (await itemOf(c)).id, 'reject');
          expect(r.status, JSON.stringify(r.body)).toBe(200);
        }
      };
      const stored = await order(ana, orderValue(gauze()));
      const storedAlert = await alert(ana, false);
      await taken(ana, stored, storedAlert);
      // Ty may not void Ana's order, nor Kai end an alert: each is held, and rejected.
      for (const [who, again] of [
        [ty, () => voiding(ty, stored.recordId, OTHER_VOID)],
        [kai, () => ending(kai, storedAlert.recordId)],
      ] as const) {
        const recordId = who === ty ? stored.recordId : storedAlert.recordId;
        const mine = async () => (await noticesAbout(recordId)).filter((n) => n.userId === who.id);
        await rejected(who, await again());
        await rejected(who, await again());
        expect(await mine(), who.displayName).toHaveLength(1);
        // Read, and the record still as it was: the next one held is told of.
        await readAll(who, recordId);
        await rejected(who, await again());
        expect(await mine(), who.displayName).toHaveLength(2);
      }
      // An order and its void held together, rejected one after the other with the first notice read
      // between: the sender was told of the order after both were sent, and the void tells nothing more.
      const made = await order(kai, orderValue(gauze()));
      const undone = await voiding(kai, made.recordId);
      expect((await kai.send(made, undone)).map((r) => r.quarantined)).toEqual([true, true]);
      expect((await decide(t.adminToken, (await itemOf(made)).id, 'reject')).status).toBe(200);
      await readAll(kai, made.recordId);
      expect((await decide(t.adminToken, (await itemOf(undone)).id, 'reject')).status).toBe(200);
      expect(await noticesAbout(made.recordId)).toEqual([
        { userId: kai.id, kind: 'order_not_applied', entity: 'encounter_order', patientId: plain },
      ]);
    });
  });

  describe('each read names its team', () => {
    let bypass: Bypass;
    let other: Awaited<ReturnType<typeof secondTeam>>;
    let theirs: Record<string, string>;

    beforeAll(async () => {
      other = await secondTeam(h);
      theirs = await platformIds(h, other.teamId);
      bypass = bypassRowSecurity(h);
    });
    afterAll(() => bypass.end());

    // What the read makes of an order's names: their marks, or `unreadable` when it cannot tell them.
    const marksOf = (names: { itemId: string; bundleId?: string }) =>
      bypass.db
        .tx({ teamId: t.teamId, userId: t.adminId }, (tx) =>
          orderMarks(tx, t.teamId, {
            itemId: names.itemId,
            itemVersion: 1,
            bundleId: names.bundleId ?? null,
            bundleVersion: names.bundleId ? 1 : null,
            noteId: null,
          }),
        )
        .catch((e: unknown) => {
          if (e instanceof DefinitionError) return 'unreadable';
          throw e;
        });

    it('reads an order’s item, bundle and the bundle’s items in the team only', async () => {
      // Another team's item is one this team never had.
      expect(await marksOf({ itemId: theirs['item.injection_kit']! })).toBe('unreadable');
      // Another team's bundle is none, as the order stores it.
      expect(await marksOf({ itemId: gauze(), bundleId: theirs['bundle.injection']! })).toEqual({
        medical: false,
        sensitivity: 'none',
      });
      // A bundle of the team listing another team's item marks what cannot be told.
      const odd = await insertPreset(
        h,
        t.teamId,
        'bundle',
        {
          name: 'Demo: odd kit',
          medical: false,
          prompt: '',
          lines: [{ itemId: theirs['item.injection_kit']!, qty: 1, core: true }],
        },
        t.adminId,
      );
      expect(await marksOf({ itemId: gauze(), bundleId: odd.id })).toBe('unreadable');
    });

    it('reads a held void’s order, and a rejected alert’s patient, in the team only', async () => {
      // A member of the other team who charts nothing: their order, naming this team's item, is held
      // there. A member here who charts nothing holds a void of the same record, and an alert naming
      // the other team's patient.
      const outsider = await memberWith(h, other.teamId, ['patients.view'], { email: 'out@example.com' });
      const outPhone = await FakePhone.create();
      await register(h, outPhone, outsider.token, other.teamId);
      const theirOrder = await outPhone.change({
        entity: 'encounter_order',
        op: 'create',
        value: orderValue(gauze(), {}, { encounterId: visit.encounterId } as Visit),
      });
      expect(
        results((await push(h, outPhone, outsider.token, other.teamId, [theirOrder])).body),
      ).toMatchObject([{ reason: 'permission', quarantined: true }]);
      const theirPatient = (
        await createPatient(h, other.teamId, outsider.userId, { preferredName: 'Demo Elm' })
      ).id;
      const max = await sender(['patients.view'], 'max@example.com');
      const theirVoid = await voiding(max, theirOrder.recordId);
      const theirAlert = await alert(max, false, theirPatient);
      expect((await max.send(theirVoid, theirAlert)).map((r) => [r.reason, r.quarantined])).toEqual([
        ['permission', true],
        ['permission', true],
      ]);
      const scope = await bypass.scope(t.teamId, 'admin@example.com');
      const page = await listQuarantine(scope, { status: 'pending', userId: max.id });
      const voidItem = page.items.find((i) => i.changeId === theirVoid.changeId)!;
      // The order is in neither this team's chart nor its queue: what the void is for cannot be
      // told, so nothing of it is shown.
      expect(voidItem).toMatchObject({ field: null, value: null, hidden: true });
      const alertItem = page.items.find((i) => i.changeId === theirAlert.changeId)!;
      // Naming the other team's patient in this team's notice would fail the decision on the notice's
      // key: the rejection is decided, and its sender told with no patient named.
      const decided = await decideQuarantine(scope, alertItem.id, 'reject', 'Demo: not ours').then(
        () => 'decided',
        (e: unknown) => (e as { code?: string }).code ?? String(e),
      );
      expect(decided).toBe('decided');
      expect(await noticesAbout(theirAlert.recordId)).toEqual([
        { userId: max.id, kind: 'patient_alert_not_applied', entity: 'patient_alert', patientId: null },
      ]);
    });
  });
});

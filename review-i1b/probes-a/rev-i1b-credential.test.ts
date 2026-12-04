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

describe('review probe (I1b review A): the value sent back by the sender’s credential', () => {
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

  it('sends a CHW credential nothing of a treatment item’s voided order when its held void is taken into history', async () => {
    // Reads the treatment item's order (an attending credential, the sensitive key) and its void's
    // reason (team.manage_users), so may accept a held void of it.
    const boss = await sender(
      ['quarantine.review', 'team.manage_users', 'patients.view', 'patients.view_sensitive', 'encounters.chart'],
      'boss@example.com',
    );
    const made = await order(ana, orderValue(treatment));
    await taken(ana, made);
    await taken(ana, await voiding(ana, made.recordId));
    // Cal's credential charts no Medical: the read rule hides a treatment item's order from her.
    expect((await readAs(cal.token, 'encounter_order', [made.recordId])).records).toEqual([]);
    const theirs = await voiding(cal, made.recordId, OTHER_VOID);
    expect((await cal.send(theirs))[0]).toMatchObject({ reason: 'permission', quarantined: true });
    const accepted = await decide(boss.token, (await itemOf(theirs)).id, 'accept');
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
    const before = await auditMark(h);
    const [retry] = await cal.send(theirs);
    expect(retry).toMatchObject({ status: 'accepted', details: { outcome: 'history_only' } });
    console.log(JSON.stringify(retry!.server));
    expect(retry!.server).toEqual({ value: null, version: 0, changedBy: null, changedAt: null });
    const rows = await h.scratch.owner<{ entityId: string }[]>`
      select entity_id as "entityId" from sineobex.audit_events
      where action = 'patient.viewed' and id > ${before}::bigint and actor_user_id = ${cal.id}`;
    expect(rows).toEqual([]);
  });
});

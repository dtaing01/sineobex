import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuditFn } from '../src/auth/context.ts';
import type { Tx } from '../src/db/database.ts';
import { writeMovement } from '../src/inventory/movements.ts';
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
import { archiveDirect, editDirect, insertPreset, platformIds, whileLocked } from './presets-fixtures.ts';
import {
  addMember,
  call,
  clinician,
  FakePhone,
  finishNote,
  noteOn,
  push,
  register,
  results,
  secondTeam,
  setCredential,
  setRole,
  setupTeam,
  TEST_MEDICAL,
  TEST_NOTE_TYPES,
  visitOf,
  type Change,
  type Clinician,
  type Result,
  type Team,
  type Visit,
} from './sync-fixtures.ts';

// Phase 6's orders through sync (design 4.3, 5.1, 5.4, 6.1; I1-order-entity): an item given or a
// test done at a visit, taken in every state of its visit, flagged and never refused for the
// credential it was given under or an allergy the phone did not stop, refused only for what its
// sender can fix by choosing again, and voided once with a reason by its author; anyone else's void
// waits for a Program Admin. Each moves stock once, through the movement writer, in the change's
// transaction. Every row of 6.1's table has its case here. Every person, item, bag and reason is
// made up.

const VOID_REASON = 'Demo: given from the wrong bag';
const OVERRIDE_REASON = 'Demo: took it last month with no reaction';
const LOT = 'DEMO-LOT-7';
const RESULT = '95.5';

/** A time `minutes` from now on the database's clock, which is the receipt's. */
const fromNow = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

interface OrderValue {
  encounterId: string;
  itemId: string;
  itemVersion: number;
  quantity: number;
  locationId: string | null;
  outingId: string | null;
  source: 'manual' | 'bundle' | 'mapping';
  bundleId: string | null;
  bundleVersion: number | null;
  mapId: string | null;
  noteId: string | null;
  labResult: string | null;
  lot: string | null;
  expiry: string | null;
  allergyOverride: { allergyIds: string[]; reason: string } | null;
}

interface More {
  recordId?: string;
  supersedes?: string;
  deviceTime?: string;
  correctedTime?: string;
  clockVerified?: boolean;
}

interface OrderRow {
  id: string;
  teamId: string;
  encounterId: string;
  itemId: string;
  itemVersion: number;
  quantity: number;
  locationId: string | null;
  outingId: string | null;
  source: string;
  bundleId: string | null;
  bundleVersion: number | null;
  mapId: string | null;
  noteId: string | null;
  labResult: string | null;
  lot: string | null;
  expiry: string | null;
  overrideAllergyIds: string[] | null;
  overrideReason: string | null;
  reviewFlags: string[];
  voidReason: string | null;
  voidedBy: string | null;
  voidedAt: Date | null;
  orderedAt: Date;
  authorUserId: string;
  clockVerified: boolean;
  createdDeviceId: string | null;
  changeId: string | null;
  approvedBy: string | null;
  version: number;
  fieldVersions: Record<string, number>;
  fieldMeta: Record<string, { by: string; at: string; changeId: string | null }>;
  receivedAt: Date;
}

interface Movement {
  reason: string;
  quantity: number;
  locationId: string;
  itemId: string;
  effectiveAt: Date;
  receivedAt: Date;
  recordedBy: string;
  clockVerified: boolean;
  deviceId: string | null;
  changeId: string | null;
  outingId: string | null;
}

/** Whoever pushes: a member with a registered phone. */
interface Sender {
  id: string;
  phone: FakePhone;
  send: (...changes: Change[]) => Promise<Result[]>;
}

describe('phase 6 sync: orders', () => {
  const spy = logSpy();
  let h: Harness;
  let t: Team;
  let ids: Record<string, string>;
  /** Attending: charts Medical and orders medications. */
  let ana: Clinician;
  /** A student: charts Medical, orders no medication. */
  let stu: Clinician;
  /** No credential: neither. */
  let kim: Clinician;
  /** Attending, whose role a test lowers while their phone is offline. */
  let rae: Clinician;
  let admin: Sender;
  let plain: string;
  /** Allergic to acetaminophen and latex. */
  let allergic: string;
  let acetAllergy: string;
  let latexAllergy: string;
  /** One person, two records: the allergy is on the record merged into this one. */
  let survivor: string;
  let twinAllergy: string;
  let visitPlain: Visit;
  let visitAllergic: Visit;
  let visitSurvivor: Visit;
  /** Every item and bag a case made, for the scan of events and log lines. */
  const named: string[] = [];
  let start: string;

  /** The team's copy of a platform preset, by its origin key. */
  const presetId = (key: string) => {
    const id = ids[key];
    if (!id) throw new Error(`the team holds no ${key}`);
    return id;
  };
  const gauze = () => presetId('item.gauze');
  const acetaminophen = () => presetId('item.acetaminophen');

  async function newBag(name: string, minimums: { itemId: string; min: number }[] = []) {
    const { id } = await insertPreset(h, t.teamId, 'bag', { name, minimums }, t.adminId);
    named.push(id, name);
    return id;
  }

  const valueOf = (visit: Pick<Visit, 'encounterId'>, itemId: string, more: Partial<OrderValue> = {}) => ({
    encounterId: visit.encounterId,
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

  const order = (c: Sender, value: unknown, more: More = {}) =>
    c.phone.change({ entity: 'encounter_order', op: 'create', value, ...more });

  const voiding = (c: Sender, orderId: string, more: More & { reason?: string } = {}) => {
    const { reason, ...change } = more;
    return c.phone.change({
      entity: 'encounter_order',
      recordId: orderId,
      op: 'set',
      field: 'voided',
      value: { reason: reason ?? VOID_REASON },
      ...change,
    });
  };

  const taken = (c: Change, details?: Record<string, unknown>) => ({
    changeId: c.changeId,
    status: 'accepted',
    serverVersion: 1,
    hash: c.valueHash,
    ...(details ? { details } : {}),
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
      await h.scratch.owner<OrderRow[]>`
        select id, team_id as "teamId", encounter_id as "encounterId", item_id as "itemId",
               item_version as "itemVersion", quantity, location_id as "locationId", outing_id as "outingId",
               source, bundle_id as "bundleId", bundle_version as "bundleVersion", map_id as "mapId",
               note_id as "noteId", lab_result as "labResult", lot, to_char(expiry, 'YYYY-MM-DD') as expiry,
               override_allergy_ids::text[] as "overrideAllergyIds", override_reason as "overrideReason",
               review_flags as "reviewFlags", void_reason as "voidReason", voided_by as "voidedBy",
               voided_at as "voidedAt", ordered_at as "orderedAt", author_user_id as "authorUserId",
               clock_verified as "clockVerified", created_device_id as "createdDeviceId", change_id as "changeId",
               approved_by as "approvedBy", version, field_versions as "fieldVersions",
               field_meta as "fieldMeta", received_at as "receivedAt"
        from sineobex.encounter_orders where id = ${id}`
    )[0];

  /** An order's movements: its dispense, then its void. */
  const movementsOf = (orderId: string) =>
    h.scratch.owner<Movement[]>`
      select reason, quantity, location_id as "locationId", item_id as "itemId", effective_at as "effectiveAt",
             received_at as "receivedAt", recorded_by as "recordedBy", clock_verified as "clockVerified",
             device_id as "deviceId", change_id as "changeId", outing_id as "outingId"
      from sineobex.stock_movements where order_id = ${orderId} order by reason`;
  const moves = async (orderId: string) => (await movementsOf(orderId)).map((m) => [m.reason, m.quantity]);

  /** What a count already held of an order's movements: the rows that followed them. */
  const absorbedOf = (orderId: string) =>
    h.scratch.owner<{ quantity: number; effectiveAt: Date }[]>`
      select a.quantity, a.effective_at as "effectiveAt" from sineobex.stock_movements a
      join sineobex.stock_movements m on m.team_id = a.team_id and m.id = a.absorbs_movement_id
      where m.order_id = ${orderId} order by m.reason`;

  const balanceOf = async (bagId: string, itemId: string) =>
    (
      await h.scratch.owner<{ quantity: number }[]>`
        select quantity from sineobex.stock_balances
        where team_id = ${t.teamId} and location_id = ${bagId} and item_id = ${itemId}`
    )[0]?.quantity ?? null;

  const openAlerts = async (bagId: string, itemId: string) =>
    (
      await h.scratch.owner<{ kind: string }[]>`
        select kind from sineobex.stock_alerts
        where team_id = ${t.teamId} and location_id = ${bagId} and item_id = ${itemId} and closed_at is null
        order by kind`
    ).map((a) => a.kind);

  const noticesAbout = (recordId: string) =>
    h.scratch.owner<Record<string, unknown>[]>`
      select user_id as "userId", kind, entity, record_id as "recordId", patient_id as "patientId",
             note_id as "noteId"
      from sineobex.user_notices where record_id = ${recordId} order by created_at, id`;

  const eventsAbout = (action: string, entityId: string) =>
    h.scratch.owner<{ actorUserId: string; patientId: string | null; details: Record<string, unknown> }[]>`
      select actor_user_id as "actorUserId", patient_id as "patientId", details from sineobex.audit_events
      where action = ${action} and entity_id = ${entityId} order by id`;

  /** The transactions that wrote an order's row, its movement of `reason`, and an event about it. */
  const xids = async (orderId: string, reason: string, action: string) =>
    (
      await h.scratch.owner<{ xid: string }[]>`
        select xmin::text as xid from sineobex.encounter_orders where id = ${orderId}
        union all
        select xmin::text from sineobex.stock_movements where order_id = ${orderId} and reason = ${reason}
        union all
        (select xmin::text from sineobex.audit_events where action = ${action} and entity_id = ${orderId}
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

  const resolvedBy = async (c: Change) =>
    (
      await h.scratch.owner<{ resolvedBy: string | null }[]>`
        select resolved_by_change as "resolvedBy" from sineobex.sync_changes where change_id = ${c.changeId}`
    )[0]!.resolvedBy;

  /** A count of a line, written by the movement writer as I2's count route will write one. */
  const auditOf =
    (tx: Tx, userId: string): AuditFn =>
    async (e) => {
      await tx`
        select sineobex.append_audit(${t.teamId}, ${userId}, null, null, ${e.action}, ${e.entity ?? null},
          ${e.entityId ?? null}, ${e.patientId ?? null}, null, null, null, null, null,
          ${tx.json((e.details ?? {}) as never)})`;
    };
  const countLine = (bagId: string, itemId: string, counted: number, at: Date) =>
    h.db.tx({ teamId: t.teamId, userId: t.adminId }, (tx) =>
      writeMovement(tx, auditOf(tx, t.adminId), {
        teamId: t.teamId,
        bagId,
        itemId,
        quantity: counted,
        reason: 'setup_count',
        counted,
        at: null,
        receivedAt: at,
        recordedBy: t.adminId,
        clockVerified: true,
        deviceId: null,
        changeId: null,
        namedOuting: null,
      }),
    );

  const settingsBody = (bagMinimumsOn: boolean) => ({
    name: 'Team settings',
    bagMinimumsOn,
    newBagMinimums: [],
    problemCheckDays: 90,
  });

  beforeAll(async () => {
    h = await createHarness({ log: spy.log });
    t = await setupTeam(h);
    ids = await platformIds(h, t.teamId);
    named.push(gauze(), 'gauze', acetaminophen(), 'acetaminophen', presetId('item.glucose_test'), 'glucose');
    named.push(presetId('item.pregnancy_test'), 'pregnancy');
    ana = await clinician(h, t, 'ana@example.com', 'Ana (demo)', 'attending');
    stu = await clinician(h, t, 'stu@example.com', 'Stu (demo)', 'student');
    kim = await clinician(h, t, 'kim@example.com', 'Kim (demo)', 'none');
    rae = await clinician(h, t, 'rae@example.com', 'Rae (demo)', 'attending');
    const phone = await FakePhone.create();
    await register(h, phone, t.adminToken, t.teamId);
    admin = {
      id: t.adminId,
      phone,
      send: async (...changes) => results((await push(h, phone, t.adminToken, t.teamId, changes)).body),
    };
    plain = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Ash' })).id;
    const birch = await createPatient(h, t.teamId, t.adminId, {
      preferredName: 'Demo Birch',
      allergies: [{ substance: 'Acetaminophen' }, { substance: 'Latex' }],
    });
    allergic = birch.id;
    [acetAllergy, latexAllergy] = birch.allergyIds as [string, string];
    survivor = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Cedar' })).id;
    const twin = await createPatient(h, t.teamId, t.adminId, {
      preferredName: 'Demo Cedar two',
      allergies: [{ substance: 'Acetaminophen' }],
    });
    twinAllergy = twin.allergyIds[0]!;
    await mergeDirect(h, t.teamId, twin.id, survivor, t.adminId);
    visitPlain = await visitOf(ana, plain);
    visitAllergic = await visitOf(ana, allergic);
    visitSurvivor = await visitOf(ana, survivor);
    start = await auditMark(h);
  });
  afterAll(() => h.close());

  it('takes a valid order at its own time: its row, one dispense and its event in the change’s transaction, and nothing of stock in the answer', async () => {
    const before = await auditMark(h);
    const bag = await newBag('Demo: first bag');
    const deviceTime = fromNow(-30);
    const correctedTime = new Date(Date.parse(deviceTime) + 4_000).toISOString();
    const made = await order(ana, valueOf(visitPlain, gauze(), { quantity: 2, locationId: bag }), {
      deviceTime,
      correctedTime,
    });
    expect(await ana.send(made)).toEqual([taken(made)]);
    const stored = (await row(made.recordId))!;
    expect(stored).toEqual({
      id: made.recordId,
      teamId: t.teamId,
      encounterId: visitPlain.encounterId,
      itemId: gauze(),
      itemVersion: 1,
      quantity: 2,
      locationId: bag,
      outingId: null,
      source: 'manual',
      bundleId: null,
      bundleVersion: null,
      mapId: null,
      noteId: null,
      labResult: null,
      lot: null,
      expiry: null,
      overrideAllergyIds: null,
      overrideReason: null,
      reviewFlags: [],
      voidReason: null,
      voidedBy: null,
      voidedAt: null,
      // The corrected time, earlier than the receipt.
      orderedAt: new Date(correctedTime),
      authorUserId: ana.id,
      clockVerified: true,
      createdDeviceId: ana.phone.deviceId,
      changeId: made.changeId,
      approvedBy: null,
      version: 1,
      fieldVersions: {},
      fieldMeta: {},
      receivedAt: expect.any(Date),
    });
    expect(stored.receivedAt.getTime()).toBeGreaterThan(stored.orderedAt.getTime());
    expect(await movementsOf(made.recordId)).toEqual([
      {
        reason: 'dispense',
        quantity: -2,
        locationId: bag,
        itemId: gauze(),
        effectiveAt: new Date(correctedTime),
        receivedAt: stored.receivedAt,
        recordedBy: ana.id,
        clockVerified: true,
        deviceId: ana.phone.deviceId,
        changeId: made.changeId,
        outingId: null,
      },
    ]);
    // Never counted, the bag owes what it gave: alertEffect opened the line's alert with it.
    expect(await balanceOf(bag, gauze())).toBe(-2);
    expect(await openAlerts(bag, gauze())).toEqual(['negative']);
    const [created] = await expectAudit(h, 'order.created', { after: before, count: 1 });
    expect(created).toMatchObject({
      actorUserId: ana.id,
      entity: 'encounter_order',
      entityId: made.recordId,
      patientId: plain,
    });
    expect(created!.details).toEqual({
      changeId: made.changeId,
      clockVerified: true,
      quantity: 2,
      source: 'manual',
      flags: [],
    });
    await expectAudit(h, 'order.flagged', { after: before, count: 0 });
    expect(await noticesAbout(made.recordId)).toEqual([]);
    expect(new Set(await xids(made.recordId, 'dispense', 'order.created')).size).toBe(1);
  });

  it('flags, never refuses, an item the credential may not give: the flags in its row and its answer, a notice to its author, and an event in its transaction', async () => {
    const bag = await newBag('Demo: credential bag');
    const cases: { by: Clinician; itemId: string; labResult?: string; flags: string[] }[] = [
      { by: stu, itemId: acetaminophen(), flags: ['needs_ordering_credential'] },
      { by: kim, itemId: acetaminophen(), flags: ['needs_medical_credential', 'needs_ordering_credential'] },
      {
        by: kim,
        itemId: presetId('item.pregnancy_test'),
        labResult: 'Positive',
        flags: ['needs_medical_credential'],
      },
      { by: kim, itemId: gauze(), flags: [] },
      // A test is no medication: a student may give it.
      { by: stu, itemId: presetId('item.glucose_test'), labResult: RESULT, flags: [] },
      { by: ana, itemId: acetaminophen(), flags: [] },
    ];
    for (const k of cases) {
      const made = await order(
        k.by,
        valueOf(visitPlain, k.itemId, { locationId: bag, labResult: k.labResult ?? null }),
      );
      expect(await k.by.send(made)).toEqual([
        taken(made, k.flags.length > 0 ? { flags: k.flags } : undefined),
      ]);
      expect((await row(made.recordId))!.reviewFlags).toEqual(k.flags);
      expect(await noticesAbout(made.recordId)).toEqual(
        k.flags.length > 0
          ? [
              {
                userId: k.by.id,
                kind: 'order_flagged',
                entity: 'encounter_order',
                recordId: made.recordId,
                patientId: null,
                noteId: null,
              },
            ]
          : [],
      );
      expect(await eventsAbout('order.flagged', made.recordId)).toEqual(
        k.flags.length > 0
          ? [{ actorUserId: k.by.id, patientId: plain, details: { changeId: made.changeId, flags: k.flags } }]
          : [],
      );
      expect((await eventsAbout('order.created', made.recordId))[0]!.details.flags).toEqual(k.flags);
      // The item has left the bag, flagged or not.
      expect(await moves(made.recordId)).toEqual([['dispense', -1]]);
      if (k.flags.length > 0)
        expect(new Set(await xids(made.recordId, 'dispense', 'order.flagged')).size).toBe(1);
    }
  });

  it('re-checks allergies over the patient’s merged group: a match the override leaves out flags the order, and an override is logged whatever the check finds, without its reason', async () => {
    const bag = await newBag('Demo: allergy bag');
    const override = (allergyIds: string[]) => ({ allergyIds, reason: OVERRIDE_REASON });
    const cases: {
      visit: Visit;
      itemId: string;
      allergyOverride: OrderValue['allergyOverride'];
      flags: string[];
      logged: string[] | null;
    }[] = [
      // No stop on the phone, an allergy on the server: unchecked.
      {
        visit: visitAllergic,
        itemId: acetaminophen(),
        allergyOverride: null,
        flags: ['allergy_unchecked'],
        logged: null,
      },
      // Overridden, the IDs in capitals as a phone may send them.
      {
        visit: visitAllergic,
        itemId: acetaminophen(),
        allergyOverride: override([acetAllergy.toUpperCase()]),
        flags: [],
        logged: [acetAllergy],
      },
      // An override naming another of the patient's allergies leaves the match unchecked.
      {
        visit: visitAllergic,
        itemId: acetaminophen(),
        allergyOverride: override([latexAllergy]),
        flags: ['allergy_unchecked'],
        logged: [latexAllergy],
      },
      // Clear: nothing matches now, and the override is logged all the same.
      {
        visit: visitAllergic,
        itemId: gauze(),
        allergyOverride: override([acetAllergy]),
        flags: [],
        logged: [acetAllergy],
      },
      // The allergy is on the record merged into this one.
      {
        visit: visitSurvivor,
        itemId: acetaminophen(),
        allergyOverride: null,
        flags: ['allergy_unchecked'],
        logged: null,
      },
      {
        visit: visitSurvivor,
        itemId: acetaminophen(),
        allergyOverride: override([twinAllergy]),
        flags: [],
        logged: [twinAllergy],
      },
    ];
    for (const k of cases) {
      const made = await order(
        ana,
        valueOf(k.visit, k.itemId, { locationId: bag, allergyOverride: k.allergyOverride }),
      );
      expect(await ana.send(made)).toEqual([
        taken(made, k.flags.length > 0 ? { flags: k.flags } : undefined),
      ]);
      expect(await row(made.recordId)).toMatchObject({
        reviewFlags: k.flags,
        overrideAllergyIds: k.logged,
        overrideReason: k.logged ? OVERRIDE_REASON : null,
      });
      expect(await eventsAbout('order.allergy_override', made.recordId)).toEqual(
        k.logged
          ? [
              {
                actorUserId: ana.id,
                patientId: k.visit.patientId,
                details: {
                  changeId: made.changeId,
                  allergyIds: k.logged,
                  reasonLength: [...OVERRIDE_REASON].length,
                },
              },
            ]
          : [],
      );
      expect(await eventsAbout('order.flagged', made.recordId)).toHaveLength(k.flags.length > 0 ? 1 : 0);
      if (k.logged)
        expect(new Set(await xids(made.recordId, 'dispense', 'order.allergy_override')).size).toBe(1);
    }
  });

  it('passes over an allergy entered in error, and reads a word added to the item since the phone’s copy', async () => {
    const bag = await newBag('Demo: words bag');
    const dale = await createPatient(h, t.teamId, t.adminId, {
      preferredName: 'Demo Dale',
      allergies: [{ substance: 'Acetaminophen' }],
    });
    const mark = await admin.phone.change({
      entity: 'patient_allergy',
      recordId: dale.allergyIds[0]!,
      op: 'set',
      field: 'enteredInError',
      value: { reason: 'Demo: recorded on the wrong patient' },
    });
    expect((await admin.send(mark)).map((r) => r.status)).toEqual(['accepted']);
    const erred = await order(
      ana,
      valueOf(await visitOf(ana, dale.id), acetaminophen(), { locationId: bag }),
    );
    expect(await ana.send(erred)).toEqual([taken(erred)]);

    const body = {
      name: 'Demo: fever tablets',
      categoryId: presetId('order_category.otc'),
      unit: 'tablet',
      medical: true,
      captureLot: false,
      result: null,
    };
    const fever = await insertPreset(h, t.teamId, 'item', body, t.adminId);
    named.push(fever.id, 'fever tablets');
    const elm = await createPatient(h, t.teamId, t.adminId, {
      preferredName: 'Demo Elm',
      allergies: [{ substance: 'Paracetamol' }],
    });
    const visit = await visitOf(ana, elm.id);
    const first = await order(ana, valueOf(visit, fever.id, { locationId: bag }));
    expect(await ana.send(first)).toEqual([taken(first)]);
    // The team adds the allergy word; a phone still holding version 1 found no match and sent no override.
    await editDirect(h, t.teamId, fever.id, { ...body, allergenTerms: ['Paracetamol'] }, t.adminId);
    const later = await order(ana, valueOf(visit, fever.id, { locationId: bag }));
    expect(await ana.send(later)).toEqual([taken(later, { flags: ['allergy_unchecked'] })]);
    expect(await row(later.recordId)).toMatchObject({ itemVersion: 1, reviewFlags: ['allergy_unchecked'] });
  });

  it('flags by the item’s Medical mark at the order’s version, not as the team holds it now', async () => {
    const bag = await newBag('Demo: marks bag');
    const body = {
      name: 'Demo: wound kit',
      categoryId: presetId('order_category.supplies'),
      unit: 'each',
      medical: false,
      captureLot: false,
      result: null,
    };
    const kit = await insertPreset(h, t.teamId, 'item', body, t.adminId);
    named.push(kit.id, 'wound kit');
    // Marked Medical at version 2 (review finding A-8): Kim's credential charts no Medical, so her
    // order at version 2 is flagged, and her order at version 1, sent from an older copy, is not.
    await editDirect(h, t.teamId, kit.id, { ...body, medical: true }, t.adminId);
    const atOne = await order(kim, valueOf(visitPlain, kit.id, { locationId: bag }));
    const atTwo = await order(kim, valueOf(visitPlain, kit.id, { locationId: bag, itemVersion: 2 }));
    expect(await kim.send(atOne, atTwo)).toEqual([
      taken(atOne),
      taken(atTwo, { flags: ['needs_medical_credential'] }),
    ]);
    expect((await row(atOne.recordId))!.reviewFlags).toEqual([]);
  });

  it('checks allergies by the item’s name as the team holds it now: renamed since to a word an allergy matches, the order is flagged', async () => {
    const bag = await newBag('Demo: names bag');
    const body = {
      name: 'Demo: pain tablets',
      categoryId: presetId('order_category.otc'),
      unit: 'tablet',
      medical: true,
      captureLot: false,
      result: null,
    };
    const tablets = await insertPreset(h, t.teamId, 'item', body, t.adminId);
    named.push(tablets.id, 'pain tablets', 'ibuprofen tablets');
    const fir = await createPatient(h, t.teamId, t.adminId, {
      preferredName: 'Demo Fir',
      allergies: [{ substance: 'Ibuprofen' }],
    });
    // Renamed since the phone's copy (review finding A-8): it found no match at version 1 and sent no
    // override; the server reads the name the team holds now.
    await editDirect(h, t.teamId, tablets.id, { ...body, name: 'Demo: ibuprofen tablets' }, t.adminId);
    const made = await order(ana, valueOf(await visitOf(ana, fir.id), tablets.id, { locationId: bag }));
    expect(await ana.send(made)).toEqual([taken(made, { flags: ['allergy_unchecked'] })]);
    expect(await row(made.recordId)).toMatchObject({ itemVersion: 1, reviewFlags: ['allergy_unchecked'] });
  });

  it('takes an archived item, bundle, map or bag, an older version and a finished visit, and stores a bundle, map or outing the team does not hold as none', async () => {
    const v1 = {
      name: 'Demo: wound wash',
      categoryId: presetId('order_category.supplies'),
      unit: 'each',
      medical: false,
      captureLot: false,
      result: null,
    };
    const wash = await insertPreset(h, t.teamId, 'item', v1, t.adminId);
    named.push(wash.id, 'wound wash');
    await editDirect(h, t.teamId, wash.id, { ...v1, unit: 'bottle' }, t.adminId);
    await archiveDirect(h, t.teamId, wash.id, t.adminId);
    const kit = await insertPreset(
      h,
      t.teamId,
      'bundle',
      {
        name: 'Demo: wash kit',
        medical: false,
        prompt: '',
        lines: [{ itemId: wash.id, qty: 1, core: true }],
      },
      t.adminId,
    );
    await archiveDirect(h, t.teamId, kit.id, t.adminId);
    const map = presetId('field_supply_map.wound_care_dressing_applied');
    const retired = await newBag('Demo: retired bag');
    await archiveDirect(h, t.teamId, retired, t.adminId);
    // A visit finished before its orders reached the server.
    const done = await visitOf(ana, plain);
    const note = await noteOn(ana, done, TEST_NOTE_TYPES[0]!, { 'care.plan': 'Demo: dressing changed' });
    await finishNote(ana, note, 'complete', 'completed');

    const archived = await order(
      ana,
      valueOf(done, wash.id, {
        locationId: retired,
        source: 'bundle',
        bundleId: kit.id,
        bundleVersion: 1,
        lot: LOT,
        expiry: '2027-05-31',
      }),
    );
    const mapped = await order(
      ana,
      valueOf(done, gauze(), { locationId: retired, source: 'mapping', mapId: map, noteId: note.noteId }),
    );
    const unknown = await order(
      ana,
      valueOf(done, gauze(), {
        locationId: retired,
        source: 'bundle',
        bundleId: randomUUID(),
        bundleVersion: 1,
        outingId: randomUUID(),
      }),
    );
    // A version of the bundle the team never held, a map that is no map, and one it never held.
    const notHeld = await order(
      ana,
      valueOf(done, gauze(), {
        locationId: retired,
        source: 'bundle',
        bundleId: presetId('bundle.basic_wound_care'),
        bundleVersion: 99,
      }),
    );
    const noMap = await order(
      ana,
      valueOf(done, gauze(), { locationId: retired, source: 'mapping', mapId: kit.id, noteId: note.noteId }),
    );
    const unknownMap = await order(
      ana,
      valueOf(done, gauze(), {
        locationId: retired,
        source: 'mapping',
        mapId: randomUUID(),
        noteId: note.noteId,
      }),
    );
    const all = [archived, mapped, unknown, notHeld, noMap, unknownMap];
    expect(await ana.send(...all)).toEqual(all.map((c) => taken(c)));
    expect(await row(archived.recordId)).toMatchObject({
      itemId: wash.id,
      itemVersion: 1,
      locationId: retired,
      bundleId: kit.id,
      bundleVersion: 1,
      lot: LOT,
      expiry: '2027-05-31',
    });
    expect(await row(mapped.recordId)).toMatchObject({ source: 'mapping', mapId: map, noteId: note.noteId });
    expect(await row(unknown.recordId)).toMatchObject({
      source: 'bundle',
      bundleId: null,
      bundleVersion: null,
      outingId: null,
    });
    expect(await row(notHeld.recordId)).toMatchObject({ bundleId: null, bundleVersion: null });
    // The note outlives a map that is none: the line stays the note's.
    for (const c of [noMap, unknownMap])
      expect(await row(c.recordId)).toMatchObject({ source: 'mapping', mapId: null, noteId: note.noteId });
    for (const c of all) expect(await moves(c.recordId)).toEqual([['dispense', -1]]);
  });

  it('refuses an item or a bag the team does not hold, a result the item does not take and a note of another visit, writing nothing, and the same record chosen again settles each', async () => {
    const before = await auditMark(h);
    const bag = await newBag('Demo: refusal bag');
    const glucose = presetId('item.glucose_test');
    const pregnancy = presetId('item.pregnancy_test');
    const other = await noteOn(ana, visitPlain, TEST_NOTE_TYPES[0]!, { 'care.plan': 'Demo: socks given' });
    const map = presetId('field_supply_map.wound_care_dressing_applied');
    const refused: [Change, string][] = [
      [await order(ana, valueOf(visitAllergic, randomUUID(), { locationId: bag })), 'unknown_item'],
      // A preset of another kind is no item.
      [await order(ana, valueOf(visitAllergic, bag, { locationId: bag })), 'unknown_item'],
      [
        await order(ana, valueOf(visitAllergic, presetId('order_category.otc'), { locationId: bag })),
        'unknown_item',
      ],
      [await order(ana, valueOf(visitAllergic, gauze(), { locationId: randomUUID() })), 'unknown_bag'],
      [await order(ana, valueOf(visitAllergic, gauze(), { locationId: gauze() })), 'unknown_bag'],
      [
        await order(ana, valueOf(visitAllergic, glucose, { locationId: bag, labResult: 'high' })),
        'result_invalid',
      ],
      [
        await order(ana, valueOf(visitAllergic, glucose, { locationId: bag, labResult: '1e3' })),
        'result_invalid',
      ],
      // A choice as written: another case is another answer.
      [
        await order(ana, valueOf(visitAllergic, pregnancy, { locationId: bag, labResult: 'positive' })),
        'result_invalid',
      ],
      [
        await order(ana, valueOf(visitAllergic, gauze(), { locationId: bag, labResult: 'Positive' })),
        'result_invalid',
      ],
      [await order(ana, valueOf(visitAllergic, glucose, { locationId: bag })), 'result_missing'],
      [
        await order(ana, valueOf(visitAllergic, glucose, { locationId: bag, labResult: '' })),
        'result_missing',
      ],
      [
        await order(
          ana,
          valueOf(visitAllergic, gauze(), {
            locationId: bag,
            source: 'mapping',
            mapId: map,
            noteId: other.noteId,
          }),
        ),
        'note_other_visit',
      ],
    ];
    expect(await ana.send(...refused.map(([c]) => c))).toEqual(
      refused.map(([c, problem]) => refusedAs(c, 'validation', { problem })),
    );
    for (const [c] of refused) {
      expect(await row(c.recordId)).toBeUndefined();
      expect(await movementsOf(c.recordId)).toEqual([]);
    }
    await expectAudit(h, 'order.created', { after: before, count: 0 });

    // Choose the item again, Choose the bag again, Enter the result, Send without the note: the same
    // record, sent again with what was chosen, settles the refusal.
    const fixes: Partial<OrderValue>[] = [
      { itemId: gauze() },
      { itemId: gauze() },
      { itemId: gauze() },
      { itemId: gauze(), locationId: bag },
      { itemId: gauze(), locationId: bag },
      { itemId: glucose, labResult: RESULT },
      { itemId: glucose, labResult: '187' },
      { itemId: pregnancy, labResult: 'Positive' },
      { itemId: gauze(), labResult: null },
      { itemId: glucose, labResult: RESULT },
      { itemId: glucose, labResult: RESULT },
      { itemId: gauze(), source: 'manual', mapId: null, noteId: null },
    ];
    const fixed: Change[] = [];
    for (const [i, [c]] of refused.entries()) {
      const was = c.value as OrderValue;
      fixed.push(
        await order(
          ana,
          { ...was, ...fixes[i]!, locationId: fixes[i]!.locationId ?? was.locationId },
          {
            recordId: c.recordId,
            supersedes: c.changeId,
          },
        ),
      );
    }
    expect(await ana.send(...fixed)).toEqual(fixed.map((c) => taken(c)));
    for (const [i, [c]] of refused.entries()) expect(await resolvedBy(c)).toBe(fixed[i]!.changeId);
    expect(await row(fixed[5]!.recordId)).toMatchObject({ itemId: glucose, labResult: RESULT });
    expect(await row(fixed[11]!.recordId)).toMatchObject({ source: 'manual', mapId: null, noteId: null });
  });

  it('a visit or a note the server lacks is a stale reference, and one whose create waits for review holds the order with it until it is decided', async () => {
    const bag = await newBag('Demo: parents bag');
    const map = presetId('field_supply_map.wound_care_dressing_applied');
    const noVisit = await order(ana, valueOf({ encounterId: randomUUID() }, gauze(), { locationId: bag }));
    const noNote = await order(
      ana,
      valueOf(visitPlain, gauze(), { locationId: bag, source: 'mapping', mapId: map, noteId: randomUUID() }),
    );
    expect(await ana.send(noVisit, noNote)).toEqual([
      refusedAs(noVisit, 'stale_reference', { problem: 'encounter_missing' }),
      refusedAs(noNote, 'stale_reference', { problem: 'encounter_note_missing' }),
    ]);

    // Rae's role was lowered while their phone was offline: the visit waits for a Program Admin, and
    // the order made at it, sent once the role is back, waits with it.
    await setRole(h, t, rae.membershipId, 'community_health_worker');
    const visit = await rae.phone.change({
      entity: 'encounter',
      op: 'create',
      value: { kind: 'medical', patientId: plain },
    });
    expect(await rae.send(visit)).toEqual([heldFor(visit)]);
    await setRole(h, t, rae.membershipId, 'healthcare_staff');
    const deviceTime = fromNow(-20);
    const waiting = await order(rae, valueOf({ encounterId: visit.recordId }, gauze(), { locationId: bag }), {
      deviceTime,
    });
    expect(await rae.send(waiting)).toEqual([heldFor(waiting, 'awaiting_review')]);
    expect(await movementsOf(waiting.recordId)).toEqual([]);
    const held = await itemOf(waiting);
    // Decided after its visit: before it, it waits.
    expect((await decide(held.id, 'accept')).status).toBe(409);
    expect((await decide((await itemOf(visit)).id, 'accept')).status).toBe(200);
    expect((await decide(held.id, 'accept')).status).toBe(200);
    // Applied as a push applies it, in the accept's transaction, dated by its own time and received
    // when it was held.
    expect(await row(waiting.recordId)).toMatchObject({
      authorUserId: rae.id,
      approvedBy: t.adminId,
      orderedAt: new Date(deviceTime),
      receivedAt: held.receivedAt,
    });
    expect(await movementsOf(waiting.recordId)).toEqual([
      expect.objectContaining({
        reason: 'dispense',
        quantity: -1,
        effectiveAt: new Date(deviceTime),
        receivedAt: held.receivedAt,
        recordedBy: rae.id,
        changeId: waiting.changeId,
      }),
    ]);
    expect((await eventsAbout('order.created', waiting.recordId))[0]!.details).toMatchObject({
      onBehalfOf: rae.id,
      quarantineItem: held.id,
    });
  });

  it('an order held behind its note’s held create, the note then rejected, cannot be accepted and is rejected with nothing written', async () => {
    const bag = await newBag('Demo: note bag');
    const map = presetId('field_supply_map.wound_care_dressing_applied');
    await setRole(h, t, rae.membershipId, 'community_health_worker');
    const note = await rae.phone.change({
      entity: 'encounter_note',
      op: 'create',
      value: {
        encounterId: visitPlain.encounterId,
        noteTypeKey: TEST_NOTE_TYPES[0]!.key,
        noteTypeVersion: TEST_NOTE_TYPES[0]!.version,
        data: { 'care.plan': 'Demo: dressing changed' },
      },
    });
    expect(await rae.send(note)).toEqual([heldFor(note)]);
    await setRole(h, t, rae.membershipId, 'healthcare_staff');
    const line = await order(
      rae,
      valueOf(visitPlain, gauze(), { locationId: bag, source: 'mapping', mapId: map, noteId: note.recordId }),
    );
    expect(await rae.send(line)).toEqual([heldFor(line, 'awaiting_review')]);
    expect((await decide((await itemOf(note)).id, 'reject')).status).toBe(200);
    // A mapped line is read by its note (design 5.1), and a note never on the chart is read by
    // nobody: the line is hidden from every reviewer, so no accept tries it, and anyone may reject it.
    const refusal = await decide((await itemOf(line)).id, 'accept');
    expect([refusal.status, refusal.body.error?.code]).toEqual([403, 'change_hidden']);
    expect((await decide((await itemOf(line)).id, 'reject')).status).toBe(200);
    expect(await row(line.recordId)).toBeUndefined();
    expect(await movementsOf(line.recordId)).toEqual([]);
  });

  it('a change naming its sender’s own create a reviewer rejected is refused stale_reference, not held', async () => {
    // Only a create still waiting for review holds what names it (heldCreate reads a pending item,
    // whatever case its ID is sent in): one a reviewer rejected never reaches the chart, so an order
    // naming its note, or the void of an order rejected, is refused at once, for the phone to keep and
    // show.
    const bag = await newBag('Demo: rejected parents bag');
    const map = presetId('field_supply_map.wound_care_dressing_applied');
    const mapped = (noteId: string) =>
      valueOf(visitPlain, gauze(), { locationId: bag, source: 'mapping', mapId: map, noteId });
    await setRole(h, t, rae.membershipId, 'community_health_worker');
    const note = await rae.phone.change({
      entity: 'encounter_note',
      op: 'create',
      value: {
        encounterId: visitPlain.encounterId,
        noteTypeKey: TEST_NOTE_TYPES[0]!.key,
        noteTypeVersion: TEST_NOTE_TYPES[0]!.version,
        data: { 'care.plan': 'Demo: dressing changed' },
      },
    });
    const made = await order(rae, valueOf(visitPlain, gauze(), { locationId: bag }));
    expect(await rae.send(note, made)).toEqual([heldFor(note), heldFor(made)]);
    await setRole(h, t, rae.membershipId, 'healthcare_staff');
    // While each waits, what names it waits with it, named in capitals too.
    const waiting = [
      await order(rae, mapped(note.recordId.toUpperCase())),
      await voiding(rae, made.recordId.toUpperCase()),
    ];
    expect(await rae.send(...waiting)).toEqual(waiting.map((c) => heldFor(c, 'awaiting_review')));
    for (const c of [note, made]) expect((await decide((await itemOf(c)).id, 'reject')).status).toBe(200);
    const line = await order(rae, mapped(note.recordId));
    const voided = await voiding(rae, made.recordId);
    expect(await rae.send(line, voided)).toEqual([
      refusedAs(line, 'stale_reference', { problem: 'encounter_note_missing' }),
      refusedAs(voided, 'stale_reference', { problem: 'record_missing' }),
    ]);
    for (const c of [line, voided]) expect(await itemOf(c)).toBeUndefined();
    for (const c of [line, made]) {
      expect(await row(c.recordId)).toBeUndefined();
      expect(await movementsOf(c.recordId)).toEqual([]);
    }
  });

  it('a version the team does not hold, a body that does not parse or a category it does not hold is a definition error, written nowhere, and the queue goes on', async () => {
    const bag = await newBag('Demo: definitions bag');
    const odd = await insertPreset(
      h,
      t.teamId,
      'item',
      {
        name: 'Demo: odd item',
        categoryId: presetId('order_category.supplies'),
        unit: 'each',
        medical: false,
        captureLot: false,
        result: { type: 'scale' },
      },
      t.adminId,
    );
    const orphan = await insertPreset(
      h,
      t.teamId,
      'item',
      {
        name: 'Demo: orphan item',
        categoryId: randomUUID(),
        unit: 'each',
        medical: false,
        captureLot: false,
        result: null,
      },
      t.adminId,
    );
    const potion = await insertPreset(
      h,
      t.teamId,
      'order_category',
      { name: 'Demo: potions', behaviour: 'potion', sort: 0 },
      t.adminId,
    );
    const brewed = await insertPreset(
      h,
      t.teamId,
      'item',
      {
        name: 'Demo: brewed item',
        categoryId: potion.id,
        unit: 'each',
        medical: false,
        captureLot: false,
        result: null,
      },
      t.adminId,
    );
    named.push(odd.id, orphan.id, brewed.id);
    const stuck = [
      await order(ana, valueOf(visitPlain, gauze(), { locationId: bag, itemVersion: 99 })),
      await order(ana, valueOf(visitPlain, odd.id, { locationId: bag })),
      await order(ana, valueOf(visitPlain, orphan.id, { locationId: bag })),
      await order(ana, valueOf(visitPlain, brewed.id, { locationId: bag })),
    ];
    const after = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag }));
    expect(await ana.send(...stuck, after)).toEqual([
      ...stuck.map((c) => refusedAs(c, 'validation', { problem: 'definition_error' })),
      taken(after),
    ]);
    for (const c of stuck) {
      expect(await row(c.recordId)).toBeUndefined();
      expect(await movementsOf(c.recordId)).toEqual([]);
    }
    expect(await balanceOf(bag, gauze())).toBe(-1);
  });

  it('answers a value the wire schema refuses by the change, naming its path', async () => {
    const bad = await order(ana, valueOf(visitPlain, gauze(), { quantity: 0 }));
    const [answer] = await ana.send(bad);
    expect(answer).toMatchObject({ changeId: bad.changeId, status: 'rejected', reason: 'validation' });
    expect((answer!.details!.problems as { path: string }[]).map((p) => p.path)).toEqual(['quantity']);
    expect(await row(bad.recordId)).toBeUndefined();
  });

  it('holds an order from a role lowered while offline, with no movement until a Program Admin accepts it; a rejected one moves nothing', async () => {
    const bag = await newBag('Demo: held bag');
    await setRole(h, t, rae.membershipId, 'community_health_worker');
    const deviceTime = fromNow(-15);
    const accepted = await order(rae, valueOf(visitPlain, gauze(), { locationId: bag, quantity: 2 }), {
      deviceTime,
    });
    const rejected = await order(rae, valueOf(visitPlain, gauze(), { locationId: bag }));
    expect(await rae.send(accepted, rejected)).toEqual([heldFor(accepted), heldFor(rejected)]);
    await setRole(h, t, rae.membershipId, 'healthcare_staff');
    for (const c of [accepted, rejected]) {
      expect(await row(c.recordId)).toBeUndefined();
      expect(await movementsOf(c.recordId)).toEqual([]);
    }
    expect(await balanceOf(bag, gauze())).toBeNull();
    const held = await itemOf(accepted);
    expect((await decide(held.id, 'accept')).status).toBe(200);
    expect(await row(accepted.recordId)).toMatchObject({
      approvedBy: t.adminId,
      orderedAt: new Date(deviceTime),
      receivedAt: held.receivedAt,
    });
    expect(await moves(accepted.recordId)).toEqual([['dispense', -2]]);
    expect(new Set(await xids(accepted.recordId, 'dispense', 'order.created')).size).toBe(1);
    expect((await decide((await itemOf(rejected)).id, 'reject')).status).toBe(200);
    expect(await row(rejected.recordId)).toBeUndefined();
    expect(await movementsOf(rejected.recordId)).toEqual([]);
    expect(await balanceOf(bag, gauze())).toBe(-2);
  });

  it('a void by its author gives the stock back once, logged with what its create named; a second void is kept in history', async () => {
    const bag = await newBag('Demo: void bag');
    const made = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag, quantity: 3 }), {
      deviceTime: fromNow(-40),
    });
    expect(await ana.send(made)).toEqual([taken(made)]);
    const before = await auditMark(h);
    const voidTime = fromNow(-35);
    const voided = await voiding(ana, made.recordId, { deviceTime: voidTime });
    expect(await ana.send(voided)).toEqual([taken(voided)]);
    const stored = (await row(made.recordId))!;
    expect(stored).toMatchObject({
      voidReason: VOID_REASON,
      voidedBy: ana.id,
      voidedAt: new Date(voidTime),
      version: 2,
      fieldVersions: { voided: 1 },
      fieldMeta: { voided: { by: ana.id, at: voidTime, changeId: voided.changeId } },
    });
    const [, back] = await movementsOf(made.recordId);
    expect(back).toEqual({
      reason: 'void',
      quantity: 3,
      locationId: bag,
      itemId: gauze(),
      effectiveAt: new Date(voidTime),
      receivedAt: expect.any(Date),
      recordedBy: ana.id,
      clockVerified: true,
      deviceId: ana.phone.deviceId,
      changeId: voided.changeId,
      outingId: null,
    });
    expect(await balanceOf(bag, gauze())).toBe(0);
    expect(await openAlerts(bag, gauze())).toEqual([]);
    const [event] = await expectAudit(h, 'order.voided', { after: before, count: 1 });
    expect(event).toMatchObject({ entityId: made.recordId, patientId: plain });
    expect(event!.details).toEqual({
      changeId: voided.changeId,
      field: 'voided',
      kind: 'set',
      version: 1,
      quantity: 3,
      source: 'manual',
      flags: [],
    });
    expect(new Set(await xids(made.recordId, 'void', 'order.voided')).size).toBe(1);

    const again = await voiding(ana, made.recordId, { reason: 'Demo: a second thought' });
    const [answer] = await ana.send(again);
    expect(answer).toMatchObject({ changeId: again.changeId, status: 'accepted', serverVersion: 1 });
    expect(await moves(made.recordId)).toEqual([
      ['dispense', -3],
      ['void', 3],
    ]);
    expect((await row(made.recordId))!.voidReason).toBe(VOID_REASON);
  });

  it('a void by anyone else waits for a Program Admin, with no movement until it is accepted', async () => {
    const bag = await newBag('Demo: someone else’s bag');
    const made = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag }));
    expect(await ana.send(made)).toEqual([taken(made)]);
    const theirs = await voiding(kim, made.recordId, { deviceTime: fromNow(-5) });
    expect(await kim.send(theirs)).toEqual([heldFor(theirs)]);
    expect(await moves(made.recordId)).toEqual([['dispense', -1]]);
    expect((await row(made.recordId))!.voidedAt).toBeNull();
    const held = await itemOf(theirs);
    expect((await decide(held.id, 'accept')).status).toBe(200);
    expect(await row(made.recordId)).toMatchObject({ voidReason: VOID_REASON, voidedBy: kim.id });
    const [, back] = await movementsOf(made.recordId);
    expect(back).toMatchObject({
      reason: 'void',
      quantity: 1,
      recordedBy: kim.id,
      receivedAt: held.receivedAt,
    });
    expect(await balanceOf(bag, gauze())).toBe(0);
  });

  it('the same change again is answered from its receipt and moves nothing twice', async () => {
    const bag = await newBag('Demo: replay bag');
    const made = await order(stu, valueOf(visitPlain, acetaminophen(), { locationId: bag }));
    const first = await stu.send(made);
    expect(first).toEqual([taken(made, { flags: ['needs_ordering_credential'] })]);
    expect(await stu.send(made)).toEqual(first);
    const voided = await voiding(stu, made.recordId);
    const voidAnswer = await stu.send(voided);
    expect(await stu.send(voided)).toEqual(voidAnswer);
    expect(await moves(made.recordId)).toEqual([
      ['dispense', -1],
      ['void', 1],
    ]);
    expect(await eventsAbout('order.created', made.recordId)).toHaveLength(1);
    expect(await eventsAbout('order.flagged', made.recordId)).toHaveLength(1);
    expect(await noticesAbout(made.recordId)).toHaveLength(1);
  });

  it('two phones’ orders of one line leave the same balance and one reminder, in either order', async () => {
    const settings = presetId('settings.team');
    await editDirect(h, t.teamId, settings, settingsBody(true), t.adminId);
    try {
      for (const [name, first, second] of [
        ['Demo: east bag', ana, stu],
        ['Demo: west bag', stu, ana],
      ] as const) {
        const bag = await newBag(name, [{ itemId: gauze(), min: 4 }]);
        await countLine(bag, gauze(), 5, h.clock.now);
        const a = await order(first, valueOf(visitPlain, gauze(), { locationId: bag }), {
          deviceTime: fromNow(-10),
        });
        const b = await order(second, valueOf(visitPlain, gauze(), { locationId: bag }), {
          deviceTime: fromNow(-12),
        });
        expect(await first.send(a)).toEqual([taken(a)]);
        expect(await second.send(b)).toEqual([taken(b)]);
        expect(await balanceOf(bag, gauze())).toBe(3);
        expect(await openAlerts(bag, gauze())).toEqual(['below_minimum']);
      }
    } finally {
      await editDirect(h, t.teamId, settings, settingsBody(false), t.adminId);
    }
  });

  it('a void sent behind its refused create is applied with the create’s fix: one dispense, one void', async () => {
    const bag = await newBag('Demo: fix bag');
    const made = await order(ana, valueOf(visitPlain, gauze(), { locationId: randomUUID() }));
    expect(await ana.send(made)).toEqual([refusedAs(made, 'validation', { problem: 'unknown_bag' })]);
    // The phone held the void behind the refused create, and sends both once the bag is chosen again.
    const fix = await order(
      ana,
      { ...(made.value as OrderValue), locationId: bag },
      {
        recordId: made.recordId,
        supersedes: made.changeId,
      },
    );
    const voided = await voiding(ana, made.recordId);
    expect(await ana.send(fix, voided)).toEqual([taken(fix), taken(voided)]);
    expect(await moves(made.recordId)).toEqual([
      ['dispense', -1],
      ['void', 1],
    ]);
    expect(await balanceOf(bag, gauze())).toBe(0);
  });

  it('a void held behind its held order is decided after it, and each moves stock when it is accepted', async () => {
    const bag = await newBag('Demo: follows bag');
    await setRole(h, t, rae.membershipId, 'community_health_worker');
    const made = await order(rae, valueOf(visitPlain, gauze(), { locationId: bag }), {
      deviceTime: fromNow(-25),
    });
    expect(await rae.send(made)).toEqual([heldFor(made)]);
    await setRole(h, t, rae.membershipId, 'healthcare_staff');
    const voidTime = fromNow(-24);
    const voided = await voiding(rae, made.recordId, { deviceTime: voidTime });
    expect(await rae.send(voided)).toEqual([heldFor(voided, 'awaiting_review')]);
    expect((await decide((await itemOf(voided)).id, 'accept')).status).toBe(409);
    expect((await decide((await itemOf(made)).id, 'accept')).status).toBe(200);
    expect(await moves(made.recordId)).toEqual([['dispense', -1]]);
    expect((await decide((await itemOf(voided)).id, 'accept')).status).toBe(200);
    expect(await moves(made.recordId)).toEqual([
      ['dispense', -1],
      ['void', 1],
    ]);
    expect(await row(made.recordId)).toMatchObject({ voidedBy: rae.id, voidedAt: new Date(voidTime) });
  });

  it('dates an order by its own time, never after its receipt, and its dispense with it', async () => {
    const bag = await newBag('Demo: order time bag');
    // A phone whose clock is ahead of the server's.
    const ahead = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag }), {
      deviceTime: fromNow(60),
    });
    expect(await ana.send(ahead)).toEqual([taken(ahead)]);
    const stored = (await row(ahead.recordId))!;
    expect(stored.orderedAt).toEqual(stored.receivedAt);
    const [dispense] = await movementsOf(ahead.recordId);
    expect(dispense!.effectiveAt).toEqual(stored.receivedAt);
  });

  it('dates a void by its own time, never before its order’s nor after its receipt', async () => {
    const bag = await newBag('Demo: void time bag');
    const orderedAt = fromNow(-10);
    const behind = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag }), {
      deviceTime: orderedAt,
    });
    const ahead = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag }), {
      deviceTime: orderedAt,
    });
    expect(await ana.send(behind, ahead)).toEqual([taken(behind), taken(ahead)]);
    // A phone whose clock is behind the one that placed it, and one that is ahead of the server.
    const early = await voiding(ana, behind.recordId, { deviceTime: fromNow(-20) });
    const late = await voiding(ana, ahead.recordId, { deviceTime: fromNow(60) });
    expect(await ana.send(early, late)).toEqual([taken(early), taken(late)]);
    expect((await row(behind.recordId))!.voidedAt).toEqual(new Date(orderedAt));
    const [, earlyBack] = await movementsOf(behind.recordId);
    expect(earlyBack!.effectiveAt).toEqual(new Date(orderedAt));
    const [, lateBack] = await movementsOf(ahead.recordId);
    expect((await row(ahead.recordId))!.voidedAt).toEqual(lateBack!.receivedAt);
    expect(lateBack!.effectiveAt).toEqual(lateBack!.receivedAt);
  });

  it('stores an order’s clock mark as sent, and an empty result of an item that takes none as none', async () => {
    const bag = await newBag('Demo: clock mark bag');
    // From a phone whose clock was not verified, with the result left empty on an item that takes none.
    const made = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag, labResult: '' }), {
      clockVerified: false,
    });
    expect(await ana.send(made)).toEqual([taken(made)]);
    expect(await row(made.recordId)).toMatchObject({ clockVerified: false, labResult: null });
  });

  it('a held order a count came after is absorbed when it is accepted: the balance stays the count', async () => {
    const bag = await newBag('Demo: absorbed bag');
    await setRole(h, t, rae.membershipId, 'community_health_worker');
    const deviceTime = fromNow(-50);
    const made = await order(rae, valueOf(visitPlain, gauze(), { locationId: bag, quantity: 2 }), {
      deviceTime,
    });
    expect(await rae.send(made)).toEqual([heldFor(made)]);
    await setRole(h, t, rae.membershipId, 'healthcare_staff');
    // The bag counted while the order waited: the count already holds what it gave.
    await countLine(bag, gauze(), 6, new Date(fromNow(-40)));
    expect((await decide((await itemOf(made)).id, 'accept')).status).toBe(200);
    expect(await moves(made.recordId)).toEqual([['dispense', -2]]);
    expect((await absorbedOf(made.recordId)).map((a) => a.quantity)).toEqual([2]);
    expect(await balanceOf(bag, gauze())).toBe(6);
  });

  it('PL-30: reads the credential held at the order’s time when that time is believed, and the credential now when it is not', async () => {
    const lia = await clinician(h, t, 'lia@example.com', 'Lia (demo)', 'attending');
    const bag = await newBag('Demo: credential time bag');
    const visit = await visitOf(lia, plain);
    const [made] = await h.scratch.owner<{ at: Date }[]>`
      select created_at as at from sineobex.encounters where id = ${visit.encounterId}`;
    // After the server knew the visit, and before the credential was lowered.
    const orderedAt = new Date(made!.at.getTime() + 1).toISOString();
    await setCredential(h, t, lia.membershipId, 'student');
    const believed = await order(lia, valueOf(visit, acetaminophen(), { locationId: bag }), {
      deviceTime: orderedAt,
    });
    const unverified = await order(lia, valueOf(visit, acetaminophen(), { locationId: bag }), {
      deviceTime: orderedAt,
      clockVerified: false,
    });
    const beforeVisit = await order(lia, valueOf(visit, acetaminophen(), { locationId: bag }), {
      deviceTime: new Date(made!.at.getTime() - 60_000).toISOString(),
    });
    expect(await lia.send(believed, unverified, beforeVisit)).toEqual([
      taken(believed),
      taken(unverified, { flags: ['needs_ordering_credential'] }),
      taken(beforeVisit, { flags: ['needs_ordering_credential'] }),
    ]);
    // Each movement records whether the clock of the phone that sent its change was verified
    // (review finding A-9): a dispense its order's, a void its own.
    const voids = [
      await voiding(lia, believed.recordId, { clockVerified: false }),
      await voiding(lia, unverified.recordId),
    ];
    expect(await lia.send(...voids)).toEqual(voids.map((v) => taken(v)));
    for (const [made, clocks] of [
      [believed, [true, false]],
      [unverified, [false, true]],
    ] as const) {
      expect((await movementsOf(made.recordId)).map((m) => [m.reason, m.clockVerified])).toEqual([
        ['dispense', clocks[0]],
        ['void', clocks[1]],
      ]);
    }
  });

  it('reads IDs sent in capitals as the database writes them', async () => {
    const bag = await newBag('Demo: capitals bag');
    const note = await noteOn(ana, visitAllergic, TEST_NOTE_TYPES[0]!, {
      'care.plan': 'Demo: dressing changed',
    });
    const map = presetId('field_supply_map.wound_care_dressing_applied');
    const recordId = randomUUID();
    const made = await order(
      ana,
      valueOf({ encounterId: visitAllergic.encounterId.toUpperCase() }, gauze().toUpperCase(), {
        locationId: bag.toUpperCase(),
        source: 'mapping',
        mapId: map.toUpperCase(),
        noteId: note.noteId.toUpperCase(),
        allergyOverride: { allergyIds: [acetAllergy.toUpperCase()], reason: OVERRIDE_REASON },
      }),
      { recordId: recordId.toUpperCase() },
    );
    expect(await ana.send(made)).toEqual([taken(made)]);
    expect(await row(recordId)).toMatchObject({
      encounterId: visitAllergic.encounterId,
      itemId: gauze(),
      locationId: bag,
      mapId: map,
      noteId: note.noteId,
      overrideAllergyIds: [acetAllergy],
    });
    expect(await movementsOf(recordId)).toEqual([
      expect.objectContaining({ itemId: gauze(), locationId: bag }),
    ]);
    const voided = await voiding(ana, recordId.toUpperCase());
    expect(await ana.send(voided)).toEqual([taken(voided)]);
    expect(await moves(recordId)).toEqual([
      ['dispense', -1],
      ['void', 1],
    ]);
  });

  it('receives each order of a push at its own instant, its dispense with it', async () => {
    const bag = await newBag('Demo: instants bag');
    const first = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag }));
    const second = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag }));
    expect(await ana.send(first, second)).toEqual([taken(first), taken(second)]);
    // Each change in a transaction of its own (push.ts processOne), so each its own receipt. Compared in
    // the database, to the microsecond: two receipts can fall in one millisecond.
    const [at] = await h.scratch.owner<{ later: boolean; firstDispense: boolean; secondDispense: boolean }[]>`
      select b.received_at > a.received_at as later,
             (select received_at from sineobex.stock_movements where order_id = a.id) = a.received_at
               as "firstDispense",
             (select received_at from sineobex.stock_movements where order_id = b.id) = b.received_at
               as "secondDispense"
      from sineobex.encounter_orders a, sineobex.encounter_orders b
      where a.id = ${first.recordId} and b.id = ${second.recordId}`;
    expect(at).toEqual({ later: true, firstDispense: true, secondDispense: true });
    expect(await moves(first.recordId)).toEqual([['dispense', -1]]);
    expect(await moves(second.recordId)).toEqual([['dispense', -1]]);
  });

  it('takes the team’s write lock before anything else (D32)', async () => {
    const bag = await newBag('Demo: lock bag');
    const made = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag }));
    const { waited, relations, answer } = await whileLocked(h, t.teamId, () => ana.send(made));
    expect(waited).toBe(true);
    expect(relations).toEqual([]);
    expect(answer).toEqual([taken(made)]);
  });

  it('writes nothing when one of its events cannot be written: no order, movement or alert, and the change is left unanswered for the phone to send again', async () => {
    const failing = async (action: string, run: () => Promise<unknown>) => {
      await h.scratch.owner.unsafe(`
        create function sineobex.test_fail_order_audit() returns trigger language plpgsql as $$
        begin
          if new.action = '${action}' then raise exception 'refused for the test'; end if;
          return new;
        end $$;
        create trigger test_fail_order_audit before insert on sineobex.audit_events
          for each row execute function sineobex.test_fail_order_audit()`);
      try {
        await run();
      } finally {
        await h.scratch.owner.unsafe(`
          drop trigger test_fail_order_audit on sineobex.audit_events;
          drop function sineobex.test_fail_order_audit()`);
      }
    };
    // The push stops at the change it could not store and answers the ones before it (none here).
    const pushed = async (c: Clinician, change: Change) =>
      results((await push(h, c.phone, c.token, t.teamId, [change])).body);
    const creates: [string, Clinician, Partial<OrderValue>, Visit][] = [
      ['order.created', ana, { itemId: gauze() }, visitPlain],
      ['order.flagged', kim, { itemId: acetaminophen() }, visitPlain],
      [
        'order.allergy_override',
        ana,
        { itemId: acetaminophen(), allergyOverride: { allergyIds: [acetAllergy], reason: OVERRIDE_REASON } },
        visitAllergic,
      ],
      ['inventory.alert_opened', ana, { itemId: gauze() }, visitPlain],
    ];
    for (const [action, by, more, visit] of creates) {
      const bag = await newBag(`Demo: ${action} bag`);
      const made = await order(by, valueOf(visit, more.itemId!, { ...more, locationId: bag }));
      await failing(action, async () => expect(await pushed(by, made)).toEqual([]));
      expect(await row(made.recordId)).toBeUndefined();
      expect(await movementsOf(made.recordId)).toEqual([]);
      expect(await balanceOf(bag, more.itemId!)).toBeNull();
      expect(await openAlerts(bag, more.itemId!)).toEqual([]);
      // Sent again once the event can be written, it is taken.
      expect((await by.send(made)).map((r) => r.status)).toEqual(['accepted']);
    }
    for (const action of ['order.voided', 'inventory.alert_closed']) {
      const bag = await newBag(`Demo: ${action} bag`);
      const made = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag }));
      expect(await ana.send(made)).toEqual([taken(made)]);
      const voided = await voiding(ana, made.recordId);
      await failing(action, async () => expect(await pushed(ana, voided)).toEqual([]));
      expect((await row(made.recordId))!.voidedAt).toBeNull();
      expect(await moves(made.recordId)).toEqual([['dispense', -1]]);
      expect(await openAlerts(bag, gauze())).toEqual(['negative']);
      expect(await ana.send(voided)).toEqual([taken(voided)]);
      expect(await openAlerts(bag, gauze())).toEqual([]);
    }
  });

  // Which outing an order's movements are on (5.2): the dispense on the outing the server finds at the
  // order's time, the one the order names when it is among them, and the void on its dispense's,
  // whoever voids it and whenever (review finding A-4), so an outing's record of what it used holds
  // both or neither. Every time is built from the harness's clock.
  describe('the outing an order’s movements are on', () => {
    const HOUR = 3_600_000;
    /** The harness's UTC midnight, plus `hours`. */
    const atHour = (hours: number) =>
      new Date(
        Date.parse(`${h.clock.now.toISOString().slice(0, 10)}T00:00:00.000Z`) + hours * HOUR,
      ).toISOString();
    /** The harness's UTC date, plus `days`. */
    const dayOf = (days: number) => atHour(24 * days).slice(0, 10);

    /** An outing of the team on `serviceDate`, led by the first of its members, taking `bags`. */
    async function newOuting(serviceDate: string, members: string[], bags: string[]) {
      const id = randomUUID();
      const sql = h.scratch.owner;
      await sql`
        insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id)
        values (${id}, ${t.teamId}, ${serviceDate}, ${members[0]!})`;
      for (const userId of members)
        await sql`
          insert into sineobex.bag_outing_members (team_id, outing_id, user_id)
          values (${t.teamId}, ${id}, ${userId})`;
      for (const [position, bagId] of bags.entries())
        await sql`
          insert into sineobex.bag_outing_bags (team_id, outing_id, location_id, service_date, position)
          values (${t.teamId}, ${id}, ${bagId}, ${serviceDate}, ${position})`;
      return id;
    }

    /** A bag with its location, made by a count two days before any order here. */
    async function bagOut(name: string) {
      const bag = await newBag(name);
      await countLine(bag, gauze(), 20, new Date(atHour(-48)));
      return bag;
    }

    const outingsOf = async (orderId: string) =>
      (await movementsOf(orderId)).map((m) => [m.reason, m.outingId, m.recordedBy]);

    it('puts a dispense on the outing its order names when two take its bag at its time, and its void with it', async () => {
      const bag = await bagOut('Demo: two runs bag');
      const today = await newOuting(dayOf(0), [t.adminId], [bag]);
      const tomorrow = await newOuting(dayOf(1), [t.adminId], [bag]);
      // 30 hours past today's UTC midnight, both windows hold the order's time: unnamed, it is on the
      // earlier run's, today's.
      const unnamed = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag }), {
        deviceTime: atHour(30),
      });
      const made = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag, outingId: tomorrow }), {
        deviceTime: atHour(30),
      });
      expect(await ana.send(unnamed, made)).toEqual([taken(unnamed), taken(made)]);
      const voided = await voiding(ana, made.recordId, { deviceTime: atHour(31) });
      expect(await ana.send(voided)).toEqual([taken(voided)]);
      expect((await row(made.recordId))!.outingId).toBe(tomorrow);
      expect(await outingsOf(unnamed.recordId)).toEqual([['dispense', today, ana.id]]);
      expect(await outingsOf(made.recordId)).toEqual([
        ['dispense', tomorrow, ana.id],
        ['void', tomorrow, ana.id],
      ]);
    });

    it('puts a void sent when another outing’s window holds its time on its dispense’s outing', async () => {
      const bag = await bagOut('Demo: next day bag');
      const today = await newOuting(dayOf(0), [t.adminId], [bag]);
      await newOuting(dayOf(1), [t.adminId], [bag]);
      // Given at 15:00, which only today's window holds; removed the next afternoon, when today's run
      // is over and tomorrow's is under way with the same bag.
      const made = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag }), {
        deviceTime: atHour(15),
      });
      expect(await ana.send(made)).toEqual([taken(made)]);
      const voided = await voiding(ana, made.recordId, { deviceTime: atHour(40) });
      expect(await ana.send(voided)).toEqual([taken(voided)]);
      const [dispense, back] = await movementsOf(made.recordId);
      expect([dispense!.effectiveAt, back!.effectiveAt]).toEqual([
        new Date(atHour(15)),
        new Date(atHour(40)),
      ]);
      expect(await outingsOf(made.recordId)).toEqual([
        ['dispense', today, ana.id],
        ['void', today, ana.id],
      ]);
    });

    it('puts a void by another member, held and accepted, on its dispense’s outing at team stock, recorded by the voider', async () => {
      // Lou alone is on today's run: team stock's dispense is found on its author's. Kim is on none.
      const lou = await clinician(h, t, 'lou@example.com', 'Lou (demo)', 'attending');
      const today = await newOuting(dayOf(0), [lou.id], []);
      const made = await order(lou, valueOf(visitPlain, gauze()), { deviceTime: atHour(15) });
      expect(await lou.send(made)).toEqual([taken(made)]);
      const theirs = await voiding(kim, made.recordId, { deviceTime: atHour(16) });
      expect(await kim.send(theirs)).toEqual([heldFor(theirs)]);
      expect((await decide((await itemOf(theirs)).id, 'accept')).status).toBe(200);
      expect(await outingsOf(made.recordId)).toEqual([
        ['dispense', today, lou.id],
        ['void', today, kim.id],
      ]);
    });

    it('finds a late void’s count_absorbed at its receipt, on the outing its order names when two hold that time', async () => {
      const bag = await bagOut('Demo: late void bag');
      // Today's run, the one outingOf picks among the two when the order names none.
      await newOuting(dayOf(0), [t.adminId], [bag]);
      const tomorrow = await newOuting(dayOf(1), [t.adminId], [bag]);
      const made = await order(ana, valueOf(visitPlain, gauze(), { locationId: bag, outingId: tomorrow }), {
        deviceTime: atHour(30),
      });
      expect(await ana.send(made)).toEqual([taken(made)]);
      const theirs = await voiding(kim, made.recordId, { deviceTime: atHour(31) });
      expect(await kim.send(theirs)).toEqual([heldFor(theirs)]);
      // A count after the void's time already held the item back. The void's push arrived 33 hours
      // past today's midnight, inside both runs' windows: accepted, its count_absorbed is the server's
      // own act, dated by that receipt and found on an outing there, as the order names.
      await countLine(bag, gauze(), 20, new Date(atHour(32)));
      await h.scratch.owner`
        update sineobex.quarantine_items set received_at = ${new Date(atHour(33))}
        where team_id = ${t.teamId} and change_id = ${theirs.changeId}`;
      expect((await decide((await itemOf(theirs)).id, 'accept')).status).toBe(200);
      const absorbed = await h.scratch.owner<
        { outingId: string | null; effectiveAt: Date; recordedBy: string }[]
      >`
        select a.outing_id as "outingId", a.effective_at as "effectiveAt", a.recorded_by as "recordedBy"
        from sineobex.stock_movements a
        join sineobex.stock_movements m on m.team_id = a.team_id and m.id = a.absorbs_movement_id
        where m.order_id = ${made.recordId} and m.reason = 'void'`;
      expect(absorbed).toEqual([
        { outingId: tomorrow, effectiveAt: new Date(atHour(33)), recordedBy: kim.id },
      ]);
      expect(await outingsOf(made.recordId)).toEqual([
        ['dispense', tomorrow, ana.id],
        ['void', tomorrow, kim.id],
      ]);
    });
  });

  describe('on a connection that bypasses row-level security', () => {
    let bypass: Bypass;
    let other: Awaited<ReturnType<typeof secondTeam>>;
    let theirs: Record<string, string>;
    let theirBag: string;
    let theirOuting: string;
    let theirVisit: string;
    let theirNote: string;

    beforeAll(async () => {
      other = await secondTeam(h, 'Riverside (demo)', 'riverside');
      theirs = await platformIds(h, other.teamId);
      const [theirAdmin] = await h.scratch.owner<{ id: string }[]>`
        select id from sineobex.users where email = 'riverside-admin@example.com'`;
      theirBag = (
        await insertPreset(h, other.teamId, 'bag', { name: 'Demo: their bag', minimums: [] }, theirAdmin!.id)
      ).id;
      theirOuting = randomUUID();
      await h.scratch.owner`
        insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id)
        values (${theirOuting}, ${other.teamId}, '2026-10-20', ${theirAdmin!.id})`;
      const visit = await other.phone.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'medical' },
      });
      const note = await other.phone.change({
        entity: 'encounter_note',
        op: 'create',
        value: {
          encounterId: visit.recordId,
          noteTypeKey: TEST_NOTE_TYPES[0]!.key,
          noteTypeVersion: TEST_NOTE_TYPES[0]!.version,
          data: { 'care.plan': 'Demo: water and socks' },
        },
      });
      const answer = await push(h, other.phone, other.token, other.teamId, [visit, note]);
      expect(results(answer.body).map((r) => r.status)).toEqual(['accepted', 'accepted']);
      theirVisit = visit.recordId;
      theirNote = note.recordId;
      bypass = bypassRowSecurity(h);
    });
    afterAll(() => bypass.end());

    it('finds nothing of another team’s by its ID: their item, bag, category, bundle, map, outing, visit or note', async () => {
      const scope = await bypass.scope(t.teamId, 'ana@example.com');
      const bag = await newBag('Demo: bypass bag');
      const note = await noteOn(ana, visitPlain, TEST_NOTE_TYPES[0]!, { 'care.plan': 'Demo: socks given' });
      const borrowed = await insertPreset(
        h,
        t.teamId,
        'item',
        {
          name: 'Demo: borrowed item',
          categoryId: theirs['order_category.otc']!,
          unit: 'each',
          medical: false,
          captureLot: false,
          result: null,
        },
        t.adminId,
      );
      named.push(borrowed.id);
      const changes = [
        await order(ana, valueOf(visitPlain, theirs['item.gauze']!, { locationId: bag })),
        await order(ana, valueOf(visitPlain, gauze(), { locationId: theirBag })),
        await order(ana, valueOf(visitPlain, borrowed.id, { locationId: bag })),
        await order(
          ana,
          valueOf(visitPlain, gauze(), {
            locationId: bag,
            source: 'bundle',
            bundleId: theirs['bundle.basic_wound_care']!,
            bundleVersion: 1,
          }),
        ),
        await order(
          ana,
          valueOf(visitPlain, gauze(), {
            locationId: bag,
            source: 'mapping',
            mapId: theirs['field_supply_map.wound_care_dressing_applied']!,
            noteId: note.noteId,
          }),
        ),
        await order(ana, valueOf(visitPlain, gauze(), { locationId: bag, outingId: theirOuting })),
        await order(ana, valueOf({ encounterId: theirVisit }, gauze(), { locationId: bag })),
        // Our visit and our map, with their note: the order's parents are read in the team (missingParent).
        await order(
          ana,
          valueOf(visitPlain, gauze(), {
            locationId: bag,
            source: 'mapping',
            mapId: presetId('field_supply_map.wound_care_dressing_applied'),
            noteId: theirNote,
          }),
        ),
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
        ['rejected', 'validation', 'unknown_item'],
        ['rejected', 'validation', 'unknown_bag'],
        ['rejected', 'validation', 'definition_error'],
        ['accepted', null, null],
        ['accepted', null, null],
        ['accepted', null, null],
        ['rejected', 'stale_reference', 'encounter_missing'],
        ['rejected', 'stale_reference', 'encounter_note_missing'],
      ]);
      expect(await row(changes[3]!.recordId)).toMatchObject({ bundleId: null, bundleVersion: null });
      expect(await row(changes[4]!.recordId)).toMatchObject({ mapId: null, noteId: note.noteId });
      expect(await row(changes[5]!.recordId)).toMatchObject({ outingId: null });
      // Their bag and their stock moved nothing.
      const [theirs2] = await h.scratch.owner<{ n: number }[]>`
        select count(*)::int as n from sineobex.stock_movements where team_id = ${other.teamId}`;
      expect(theirs2!.n).toBe(0);
    });

    it('a change naming its sender’s own create held in another team is refused stale_reference, not held', async () => {
      // heldCreate reads the sender's held creates in the team the change is for: Kim's Medical note,
      // held at the gate in their team, is none of this one's, so her order here naming it is refused
      // as any missing note is.
      const [theirAdmin] = await h.scratch.owner<{ id: string }[]>`
        select id from sineobex.users where email = 'riverside-admin@example.com'`;
      const theirPatient = (
        await createPatient(h, other.teamId, theirAdmin!.id, { preferredName: 'Demo Fir' })
      ).id;
      const visit = await other.phone.change({
        entity: 'encounter',
        op: 'create',
        value: { kind: 'medical', patientId: theirPatient },
      });
      const made = await push(h, other.phone, other.token, other.teamId, [visit]);
      expect(results(made.body).map((r) => r.status)).toEqual(['accepted']);
      const kimThere = await addMember(h, other, 'kim@example.com', 'Kim (demo)');
      const phone = await FakePhone.create();
      await register(h, phone, kimThere.token, other.teamId);
      const note = await phone.change({
        entity: 'encounter_note',
        op: 'create',
        value: { encounterId: visit.recordId, ...TEST_MEDICAL, data: { 'vitals.pulse': 88 } },
      });
      expect(results((await push(h, phone, kimThere.token, other.teamId, [note])).body)).toEqual([
        heldFor(note),
      ]);

      const scope = await bypass.scope(t.teamId, 'kim@example.com');
      const bag = await newBag('Demo: their note bag');
      const line = await order(
        kim,
        valueOf(visitPlain, gauze(), {
          locationId: bag,
          source: 'mapping',
          mapId: presetId('field_supply_map.wound_care_dressing_applied'),
          noteId: note.recordId,
        }),
      );
      const answer = await pushOnBypass(scope, {
        deviceId: kim.phone.deviceId,
        clock: { deviceTime: h.clock.now.toISOString() },
        unsynced: { counts: {} },
        changes: [line],
      });
      expect(answer.results).toEqual([
        refusedAs(line, 'stale_reference', { problem: 'encounter_note_missing' }),
      ]);
      expect(await itemOf(line)).toBeUndefined();
      expect(await row(line.recordId)).toBeUndefined();
    });
  });

  it('names no item, bag, result, lot, reason or sensitivity in any event or log line', async () => {
    const terms = [
      ...named,
      VOID_REASON,
      OVERRIDE_REASON,
      'a second thought',
      LOT,
      RESULT,
      'positive',
      'sensitive',
      'treatment',
    ];
    await expectAuditClean(h, terms, start);
    spy.expectClean(terms);
  });
});

// Review B probe (not for commit): one world built through the real API on a scratch database,
// hundreds of generated orders, voids, alerts and ends pushed, held ones decided, and every order and
// alert read back by each reader; written out for apps/mobile/test/zz_review/diff_replay_b_test.dart
// to replay on the phone's test server. Every person, item and reason is made up.
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { AuditFn } from '../src/auth/context.ts';
import type { Tx } from '../src/db/database.ts';
import { writeMovement } from '../src/inventory/movements.ts';
import { createHarness } from './harness.ts';
import { createPatient, memberWith, mergeDirect } from './patient-fixtures.ts';
import { archiveDirect, editDirect, insertPreset, platformIds } from './presets-fixtures.ts';
import {
  call,
  clinician,
  FakePhone,
  installNoteTypes,
  push,
  register,
  secondTeam,
  setCredential,
  setRole,
  setupTeam,
  TEST_SENSITIVE_TYPE,
  type Change,
} from './sync-fixtures.ts';

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('review B differential', () => {
  it('records the trace', { timeout: 600_000 }, async () => {
    const SEED = Number(process.env.DIFF_SEED ?? '7');
    const R = rng(SEED);
    const pick = <T>(xs: readonly T[]): T => xs[Math.floor(R() * xs.length)]!;
    const chance = (p: number) => R() < p;
    const h = await createHarness();
    // The app's clock is the database's from the start, so every token is recent and every receipt and
    // phone clock agree.
    h.clock.set(new Date());
    const steps: Record<string, unknown>[] = [];
    try {
      const t = await setupTeam(h);
      const ids = await platformIds(h, t.teamId);
      await installNoteTypes(h, t.teamId, [TEST_SENSITIVE_TYPE]);
      const ana = await clinician(h, t, 'ana@example.com', 'Ana (demo)', 'attending');
      const stu = await clinician(h, t, 'stu@example.com', 'Stu (demo)', 'student');
      const kim = await clinician(h, t, 'kim@example.com', 'Kim (demo)', 'none');
      const rae = await clinician(h, t, 'rae@example.com', 'Rae (demo)', 'attending');
      const chwPhone = await FakePhone.create();
      await register(h, chwPhone, t.chwToken, t.teamId);
      const adminPhone = await FakePhone.create();
      await register(h, adminPhone, t.adminToken, t.teamId);
      // Custom roles: no problem list, no patients.view, a Program Admin without sensitive.
      const custom = async (perms: string[], credential: string, name: string) => {
        const m = await memberWith(h, t.teamId, perms as never, { credential, displayName: name });
        const phone = await FakePhone.create();
        await register(h, phone, m.token, t.teamId);
        return { id: m.userId, token: m.token, phone };
      };
      const viewer = await custom(['patients.view', 'billing.view_codes'], 'attending', 'Vic (demo)');
      const noView = await custom(['encounters.chart'], 'attending', 'Nell (demo)');
      const sens = await custom(
        ['patients.view', 'patients.view_sensitive', 'encounters.chart'],
        'chw',
        'Sid (demo)',
      );
      const pa = await custom(
        ['patients.view', 'encounters.chart', 'team.manage_users'],
        'none',
        'Pat (demo)',
      );
      const t2 = await secondTeam(h);
      const t2Admin = (
        await h.scratch.owner<{ id: string }[]>`select id from sineobex.users where email = 'second-admin@example.com'`
      )[0]!.id;
      const t2Staff = (
        await h.scratch.owner<{ id: string }[]>`select id from sineobex.users where email = 'second-staff@example.com'`
      )[0]!.id;
      const ids2 = await platformIds(h, t2.teamId);

      // Items, bags, bundles and settings of the team (and one bag and item of the second team).
      const supplies = ids['order_category.supplies']!;
      const item = (name: string, more: Record<string, unknown> = {}) => ({
        name,
        categoryId: supplies,
        unit: 'each',
        medical: false,
        captureLot: false,
        result: null,
        ...more,
      });
      const ins = async (team: string, kind: string, body: Record<string, unknown>, by = t.adminId) =>
        (await insertPreset(h, team, kind, body as never, by)).id;
      const itemSens = await ins(t.teamId, 'item', item('Demo kit one', { sensitivity: 'sensitive' }));
      const itemTreat = await ins(
        t.teamId,
        'item',
        item('Demo kit two', { sensitivity: 'treatment', medical: true, categoryId: ids['order_category.otc'] }),
      );
      const itemTerms = await ins(
        t.teamId,
        'item',
        item('Demo balm', { medical: true, categoryId: ids['order_category.otc'], allergenTerms: ['Latex'] }),
      );
      const itemRaised = await ins(t.teamId, 'item', item('Demo kit three'));
      await editDirect(h, t.teamId, itemRaised, item('Demo kit three', { sensitivity: 'sensitive' }) as never, t.adminId);
      const itemArch = await ins(t.teamId, 'item', item('Demo kit four'));
      await archiveDirect(h, t.teamId, itemArch, t.adminId);
      const gauze = ids['item.gauze']!;
      const acet = ids['item.acetaminophen']!;
      const glucose = ids['item.glucose_test']!;
      const doxy = ids['item.doxycycline_100_mg']!;
      const naloxone = ids['item.naloxone_kit']!;
      const bagA = await ins(t.teamId, 'bag', { name: 'Demo: bag A', minimums: [{ itemId: gauze, min: 3 }] });
      const bagB = await ins(t.teamId, 'bag', { name: 'Demo: bag B', minimums: [] });
      const bundleSens = await ins(t.teamId, 'bundle', {
        name: 'Demo bundle',
        medical: false,
        prompt: '',
        lines: [{ itemId: gauze, qty: 1, core: true }],
      });
      await editDirect(
        h,
        t.teamId,
        bundleSens,
        {
          name: 'Demo bundle',
          medical: false,
          prompt: '',
          lines: [
            { itemId: gauze, qty: 1, core: true },
            { itemId: itemSens, qty: 1, core: false },
          ],
        } as never,
        t.adminId,
      );
      const bundlePlat = ids['bundle.basic_wound_care']!;
      const mapPlat = ids['field_supply_map.wound_care_dressing_applied']!;
      await editDirect(
        h,
        t.teamId,
        ids['settings.team']!,
        { name: 'Team settings', bagMinimumsOn: true, newBagMinimums: [], problemCheckDays: 90 } as never,
        t.adminId,
      );
      const bag2 = await ins(t2.teamId, 'bag', { name: 'Demo: bag two', minimums: [] }, t2Admin);
      const gauze2 = ids2['item.gauze']!;

      // Patients, allergies and a merge.
      const plain = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Ash' })).id;
      const birch = await createPatient(h, t.teamId, t.adminId, {
        preferredName: 'Demo Birch',
        allergies: [{ substance: 'Acetaminophen' }, { substance: 'Latex' }],
      });
      const survivor = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Cedar' })).id;
      const twin = await createPatient(h, t.teamId, t.adminId, {
        preferredName: 'Demo Cedar two',
        allergies: [{ substance: 'acetaminophen' }],
      });
      await mergeDirect(h, t.teamId, twin.id, survivor, t.adminId);
      const other = await createPatient(h, t2.teamId, t2Admin, {
        preferredName: 'Demo Dune',
        allergies: [{ substance: 'Latex' }],
      });

      // People and their phones, by user ID.
      type Who = { id: string; token: string; phone: FakePhone; team: string };
      const T1: Who[] = [
        { id: ana.id, token: ana.token, phone: ana.phone, team: t.teamId },
        { id: stu.id, token: stu.token, phone: stu.phone, team: t.teamId },
        { id: kim.id, token: kim.token, phone: kim.phone, team: t.teamId },
        { id: rae.id, token: rae.token, phone: rae.phone, team: t.teamId },
        { id: t.chwId, token: t.chwToken, phone: chwPhone, team: t.teamId },
        { id: t.adminId, token: t.adminToken, phone: adminPhone, team: t.teamId },
        { id: viewer.id, token: viewer.token, phone: viewer.phone, team: t.teamId },
        { id: noView.id, token: noView.token, phone: noView.phone, team: t.teamId },
        { id: sens.id, token: sens.token, phone: sens.phone, team: t.teamId },
        { id: pa.id, token: pa.token, phone: pa.phone, team: t.teamId },
      ];
      const staff2: Who = { id: t2Staff, token: t2.token, phone: t2.phone, team: t2.teamId };
      const everyone = [...T1, staff2];
      const [anaW, stuW, kimW, raeW, chwW, adminW, , , sensW, paW] = T1;

      const permsOf = async (userId: string, teamId: string) =>
        (
          await h.scratch.owner<{ permissions: string[]; credential: string }[]>`
            select r.permissions, m.credential from sineobex.team_memberships m
            join sineobex.roles r on r.id = m.role_id
            where m.user_id = ${userId} and m.team_id = ${teamId}`
        )[0]!;

      const sendPush = async (w: Who, changes: Change[]) => {
        // The app's clock is the database's, so the phone's clock reads as right (offset 0).
        h.clock.set(new Date());
        const at = h.clock.now.toISOString();
        const r = await push(h, w.phone, w.token, w.team, changes, { deviceTime: at, counts: {} });
        steps.push({
          op: 'push',
          at,
          user: w.id,
          team: w.team,
          deviceId: w.phone.deviceId,
          deviceTime: at,
          changes,
          response: { status: r.status, body: r.body },
        });
        return r;
      };

      // Visits and notes, through sync, in the trace.
      const visits: { id: string; team: string; patient: string | null }[] = [];
      const notes: { id: string; visit: string; team: string }[] = [];
      for (const [w, p] of [
        [anaW, plain],
        [anaW, birch.id],
        [anaW, survivor],
        [anaW, twin.id],
        [stuW, null],
        [anaW, plain],
        [staff2, other.id],
      ] as const) {
        const c = await w.phone.change({
          entity: 'encounter',
          op: 'create',
          value: { kind: 'medical', ...(p ? { patientId: p } : {}) },
        });
        const r = await sendPush(w, [c]);
        expect((r.body.results as { status: string }[])[0]!.status).toBe('accepted');
        visits.push({ id: c.recordId, team: w.team, patient: p });
      }
      for (const [w, v, key, data] of [
        [anaW, 0, 'test_note', { 'care.plan': 'Demo: dressing changed' }],
        [anaW, 1, 'test_sensitive', { 'talk.notes': 'Demo: talked it over' }],
        [anaW, 2, 'test_note', { 'care.plan': 'Demo: came back' }],
        [staff2, 6, 'test_note', { 'care.plan': 'Demo: other team' }],
      ] as const) {
        const c = await w.phone.change({
          entity: 'encounter_note',
          op: 'create',
          value: { encounterId: visits[v]!.id, noteTypeKey: key, noteTypeVersion: 1, data },
        });
        const r = await sendPush(w, [c]);
        expect((r.body.results as { status: string }[])[0]!.status).toBe('accepted');
        notes.push({ id: c.recordId, visit: visits[v]!.id, team: w.team });
      }

      const base = Date.now();
      const past = (min: number) => new Date(base - min * 60_000).toISOString();
      const countAt = async (team: string, by: string, bag: string, itemId: string, counted: number, at: string) => {
        const auditOf =
          (tx: Tx): AuditFn =>
          async (e) => {
            await tx`
              select sineobex.append_audit(${team}, ${by}, null, null, ${e.action}, ${e.entity ?? null},
                ${e.entityId ?? null}, ${e.patientId ?? null}, null, null, null, null, null,
                ${tx.json((e.details ?? {}) as never)})`;
          };
        // The row that makes the line's balance `counted`, as I2's count route will write it.
        const [line] = await h.scratch.owner<{ quantity: number }[]>`
          select quantity from sineobex.stock_balances where team_id = ${team} and location_id = ${bag} and item_id = ${itemId}`;
        await h.db.tx({ teamId: team, userId: by }, (tx) =>
          writeMovement(tx, auditOf(tx), {
            teamId: team,
            bagId: bag,
            itemId,
            quantity: counted - (line?.quantity ?? 0),
            reason: 'setup_count',
            counted,
            at: null,
            receivedAt: new Date(at),
            recordedBy: by,
            clockVerified: true,
            deviceId: null,
            changeId: null,
            namedOuting: null,
          }),
        );
        steps.push({ op: 'count', at: new Date().toISOString(), team, by, bag, item: itemId, counted, receivedAt: at });
      };
      await countAt(t.teamId, t.adminId, bagA, gauze, 4, past(300));
      await countAt(t.teamId, t.adminId, bagB, acet, 2, past(300));

      // Odd values the wire and the rules meet.
      const ODD = ['Demo: 𝒜 gave it twice', 'Demo:\u0085 next line', 'Demo: plain reason', '  Demo: padded  ', 'ab', '😀😀😀'];
      const upper = (s: string) => s.toUpperCase();
      const allergyIds = [...birch.allergyIds, ...twin.allergyIds, ...other.allergyIds];

      interface Made {
        id: string;
        author: string;
        team: string;
        kind: 'order' | 'alert';
      }
      const made: Made[] = [];
      const sent: { w: Who; c: Change }[] = [];

      const orderValue = (w: Who) => {
        const sameTeam = visits.filter((v) => v.team === w.team);
        const visit = chance(0.12) ? pick(visits) : pick(sameTeam.length ? sameTeam : visits);
        const items = [gauze, acet, glucose, doxy, naloxone, itemSens, itemTreat, itemTerms, itemRaised, itemArch];
        let itemId = chance(0.06) ? randomUUID() : chance(0.05) ? gauze2 : pick(items);
        if (chance(0.1)) itemId = upper(itemId);
        const itemVersion = itemId.toLowerCase() === itemRaised ? pick([1, 2, 2, 3]) : chance(0.06) ? 2 : 1;
        const locationId = pick([bagA, bagA, bagB, null, null, chance(0.3) ? randomUUID() : bag2, upper(bagA)]);
        const visitNotes = notes.filter((n) => n.visit === visit.id);
        let noteId: string | null = null;
        let mapId: string | null = null;
        let source = 'manual';
        if (chance(0.3)) {
          source = 'mapping';
          mapId = chance(0.8) ? mapPlat : randomUUID();
          noteId = visitNotes.length && chance(0.7) ? pick(visitNotes).id : chance(0.5) ? pick(notes).id : randomUUID();
          if (chance(0.15)) noteId = upper(noteId);
        }
        let bundleId: string | null = null;
        let bundleVersion: number | null = null;
        if (chance(0.3)) {
          source = 'bundle';
          bundleId = pick([bundleSens, bundleSens, bundlePlat, randomUUID(), upper(bundleSens)]);
          bundleVersion = pick([1, 2, 3]);
          if (chance(0.06)) bundleVersion = null;
        }
        const isGlucose = itemId.toLowerCase() === glucose;
        const labResult = isGlucose ? pick(['95.5', '', null, '   ', 'high', '1e3']) : pick([null, null, null, '', 'Demo: 5']);
        const overrideOn = chance(0.35);
        let override: { allergyIds: string[]; reason: string } | null = null;
        if (overrideOn) {
          const chosen = allergyIds.filter(() => chance(0.4));
          const list = chosen.length ? chosen : [pick(allergyIds)];
          const written = list.map((x) => (chance(0.4) ? upper(x) : x));
          if (chance(0.1)) written.push(upper(written[0]!));
          override = { allergyIds: written, reason: pick(ODD) };
        }
        return {
          encounterId: chance(0.08) ? upper(visit.id) : visit.id,
          itemId,
          itemVersion,
          quantity: chance(0.03) ? pick([0, 1000]) : pick([1, 1, 2, 3]),
          locationId,
          outingId: chance(0.05) ? randomUUID() : null,
          source,
          bundleId,
          bundleVersion,
          mapId,
          noteId,
          labResult,
          lot: chance(0.1) ? 'DEMO-LOT-1' : null,
          expiry: chance(0.1) ? pick(['2027-01-31', '2027-02-30']) : null,
          allergyOverride: override,
        };
      };

      const timeOf = () => {
        const k = R();
        if (k < 0.55) return { deviceTime: past(200 - Math.floor(R() * 150)) };
        if (k < 0.75) return { deviceTime: past(400), correctedTime: past(120 + Math.floor(R() * 60)) };
        if (k < 0.85) return { deviceTime: new Date(base + 3_600_000).toISOString() };
        return { deviceTime: past(500), clockVerified: false };
      };

      const genChange = async (w: Who): Promise<Change> => {
        const k = R();
        const mine = made.filter((m) => m.team === w.team);
        if (k < 0.42 || mine.length === 0) {
          const recordId = randomUUID();
          const c = await w.phone.change({
            entity: 'encounter_order',
            op: 'create',
            recordId: chance(0.1) ? upper(recordId) : recordId,
            value: orderValue(w),
            ...timeOf(),
          });
          made.push({ id: recordId, author: w.id, team: w.team, kind: 'order' });
          return c;
        }
        if (k < 0.6) {
          const orders = mine.filter((m) => m.kind === 'order');
          const target = orders.length && chance(0.9) ? pick(orders).id : randomUUID();
          return w.phone.change({
            entity: 'encounter_order',
            op: 'set',
            field: 'voided',
            recordId: chance(0.1) ? upper(target) : target,
            value: { reason: pick(ODD) },
            ...timeOf(),
          });
        }
        if (k < 0.8) {
          const recordId = randomUUID();
          const patients = [plain, birch.id, survivor, twin.id, other.id, randomUUID()];
          let patientId = pick(patients);
          if (chance(0.1)) patientId = upper(patientId);
          const value: Record<string, unknown> = {
            patientId,
            kind: pick(['safety', 'clinical', 'other', 'other']),
            text: pick([...ODD, 'Demo: '.padEnd(201, 'x'), '']),
            sensitive: chance(0.5),
          };
          if (chance(0.04)) delete value.sensitive;
          const c = await w.phone.change({
            entity: 'patient_alert',
            op: 'create',
            recordId: chance(0.1) ? upper(recordId) : recordId,
            value,
            ...timeOf(),
          });
          made.push({ id: recordId, author: w.id, team: w.team, kind: 'alert' });
          return c;
        }
        if (k < 0.92) {
          const alerts = mine.filter((m) => m.kind === 'alert');
          const target = alerts.length && chance(0.9) ? pick(alerts).id : randomUUID();
          return w.phone.change({
            entity: 'patient_alert',
            op: 'set',
            field: 'ended',
            recordId: chance(0.1) ? upper(target) : target,
            value: { reason: pick(ODD) },
            ...timeOf(),
          });
        }
        // A retry of an earlier change, as sent, or under its ID with another value.
        const before = pick(sent.filter((s) => s.w.id === w.id).map((s) => s.c));
        if (!before) return genChange(w);
        if (chance(0.7)) return before;
        return { ...before, value: before.op === 'set' ? { reason: 'Demo: another reason' } : before.value, valueHash: before.valueHash.replace(/^./, (c) => (c === 'a' ? 'b' : 'a')) };
      };

      const decideRound = async () => {
        const pending = await h.scratch.owner<{ id: string; changeId: string; teamId: string; userId: string }[]>`
          select id, change_id as "changeId", team_id as "teamId", user_id as "userId" from sineobex.quarantine_items
          where status = 'pending' and entity in ('encounter_order', 'patient_alert') order by received_at, id`;
        for (const q of pending) {
          if (chance(0.3)) continue;
          const decision = chance(0.55) ? 'accept' : 'reject';
          const [token, by] = q.teamId === t.teamId ? [t.adminToken, t.adminId] : [t2.adminToken, t2Admin];
          h.clock.set(new Date());
          const at = h.clock.now.toISOString();
          const r = await call(h, `/v1/team/quarantine/${q.id}/decision`, {
            method: 'POST',
            token,
            teamId: q.teamId,
            json: { decision, reason: 'Demo: checked with the team' },
          });
          steps.push({ op: 'decide', at, changeId: q.changeId, decision, by, team: q.teamId, response: r });
        }
      };

      const SCENARIO = process.env.DIFF_MODE === 'await' || process.env.DIFF_MODE === 'reject';
      const tracePatients = new Set<string>();
      const PUSHES = SCENARIO ? 0 : Number(process.env.DIFF_PUSHES ?? '160');
      let credentialChanged = false;
      let lowered = false;
      for (let i = 0; i < PUSHES; i++) {
        if (i === Math.floor(PUSHES / 3) && !credentialChanged) {
          // Stu becomes an attending; a later order dated before it was under the student credential.
          const before = new Date().toISOString();
          await setCredential(h, t, stu.membershipId, 'attending');
          const [chg] = await h.scratch.owner<{ changedAt: Date }[]>`
            select c.changed_at as "changedAt" from sineobex.membership_changes c
            where c.membership_id = ${stu.membershipId} and c.kind = 'credential' order by c.changed_at desc limit 1`;
          steps.push({ op: 'credential', at: before, user: stu.id, credential: 'attending', changedAt: chg!.changedAt });
          credentialChanged = true;
          const c = await stuW!.phone.change({
            entity: 'encounter_order',
            op: 'create',
            value: { ...orderValue(stuW!), itemId: acet, itemVersion: 1, encounterId: visits[0]!.id, bundleId: null, bundleVersion: null, mapId: null, noteId: null, quantity: 1, allergyOverride: null, labResult: null, expiry: null, outingId: null, locationId: bagB },
            deviceTime: new Date(Date.parse(before) - 50).toISOString(),
          });
          made.push({ id: c.recordId, author: stu.id, team: t.teamId, kind: 'order' });
          sent.push({ w: stuW!, c });
          await sendPush(stuW!, [c]);
        }
        if (i === Math.floor((2 * PUSHES) / 3) && !lowered) {
          await setRole(h, t, rae.membershipId, 'community_health_worker');
          const p = await permsOf(rae.id, t.teamId);
          steps.push({ op: 'perms', at: new Date().toISOString(), user: rae.id, perms: p.permissions });
          lowered = true;
        }
        if (i > 0 && i % 40 === 0) await decideRound();
        if (i === Math.floor(PUSHES / 2)) {
          await countAt(t.teamId, t.adminId, bagA, gauze, 7, past(130));
          await countAt(t.teamId, t.adminId, bagB, acet, 5, past(10));
        }
        const weights: [Who, number][] = [
          [anaW!, 5],
          [stuW!, 3],
          [kimW!, 2],
          [raeW!, 2],
          [chwW!, 1],
          [adminW!, 1],
          [sensW!, 1],
          [paW!, 1],
          [staff2, 1],
        ];
        const total = weights.reduce((s, [, n]) => s + n, 0);
        let roll = R() * total;
        let w = weights[0]![0];
        for (const [x, n] of weights) {
          if ((roll -= n) < 0) {
            w = x;
            break;
          }
        }
        const n = 1 + Math.floor(R() * 3);
        const changes: Change[] = [];
        for (let j = 0; j < n; j++) changes.push(await genChange(w));
        for (const c of changes) sent.push({ w, c });
        await sendPush(w, changes);
      }
      if (!SCENARIO) {
        await decideRound();
        await decideRound();
      } else if (process.env.DIFF_MODE === 'reject') {
        // Review B, second reviewer: changes naming their sender's own create that a reviewer has
        // already rejected. apply.ts heldCreate reads only a pending item, so each is refused, not held.
        const nellW: Who = { id: noView.id, token: noView.token, phone: noView.phone, team: t.teamId };
        const decideOne = async (changeId: string, decision: 'accept' | 'reject') => {
          const [q] = await h.scratch.owner<{ id: string }[]>`
            select id from sineobex.quarantine_items where change_id = ${changeId}`;
          h.clock.set(new Date());
          const at = h.clock.now.toISOString();
          const r = await call(h, `/v1/team/quarantine/${q!.id}/decision`, {
            method: 'POST',
            token: t.adminToken,
            teamId: t.teamId,
            json: { decision, reason: 'Demo: checked with the team' },
          });
          steps.push({ op: 'decide', at, changeId, decision, by: t.adminId, team: t.teamId, response: r });
          return r;
        };
        const now = () => new Date().toISOString();
        const orderOf = (encounterId: string, more: Record<string, unknown> = {}) => ({
          encounterId,
          itemId: gauze,
          itemVersion: 1,
          quantity: 1,
          locationId: bagA,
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
        // Kim's Medical note is held at the gate, then rejected; an order from it comes after.
        const n = await kimW!.phone.change({
          entity: 'encounter_note',
          op: 'create',
          value: { encounterId: visits[0]!.id, noteTypeKey: 'test_medical', noteTypeVersion: 1, data: { 'care.plan': 'Demo: plan' } },
          deviceTime: now(),
        });
        await sendPush(kimW!, [n]);
        // A second held note, an order held behind it, the order rejected, then its void sent.
        const n2 = await kimW!.phone.change({
          entity: 'encounter_note',
          op: 'create',
          value: { encounterId: visits[0]!.id, noteTypeKey: 'test_medical', noteTypeVersion: 1, data: { 'care.plan': 'Demo: second plan' } },
          deviceTime: now(),
        });
        const o2 = await kimW!.phone.change({
          entity: 'encounter_order',
          op: 'create',
          value: orderOf(visits[0]!.id, { source: 'mapping', mapId: mapPlat, noteId: n2.recordId }),
          deviceTime: now(),
        });
        made.push({ id: o2.recordId, author: kim.id, team: t.teamId, kind: 'order' });
        await sendPush(kimW!, [n2, o2]);
        await decideOne(n.changeId, 'reject');
        await decideOne(o2.changeId, 'reject');
        const o1 = await kimW!.phone.change({
          entity: 'encounter_order',
          op: 'create',
          value: orderOf(visits[0]!.id, { source: 'mapping', mapId: mapPlat, noteId: n.recordId }),
          deviceTime: now(),
        });
        made.push({ id: o1.recordId, author: kim.id, team: t.teamId, kind: 'order' });
        const v2 = await kimW!.phone.change({
          entity: 'encounter_order',
          op: 'set',
          field: 'voided',
          recordId: o2.recordId,
          value: { reason: 'Demo: wrong line' },
          deviceTime: now(),
        });
        await sendPush(kimW!, [o1, v2]);
        // Nell may not register: her patient is held, an alert held behind it; both rejected; then an
        // alert, the first alert's end and a visit naming the patient come after.
        const pt = await nellW.phone.change({
          entity: 'patient',
          op: 'create',
          value: {
            preferredName: 'Demo Fern',
            consent: { id: randomUUID(), decision: 'given', method: 'verbal', scriptVersion: '2026-10-1', language: 'en' },
            privacyNotice: { id: randomUUID(), decision: 'acknowledged' },
          },
          deviceTime: now(),
        });
        tracePatients.add(pt.recordId);
        const a1 = await nellW.phone.change({
          entity: 'patient_alert',
          op: 'create',
          value: { patientId: pt.recordId, kind: 'safety', text: 'Demo: watch the step', sensitive: false },
          deviceTime: now(),
        });
        made.push({ id: a1.recordId, author: noView.id, team: t.teamId, kind: 'alert' });
        await sendPush(nellW, [pt, a1]);
        await decideOne(pt.changeId, 'reject');
        await decideOne(a1.changeId, 'reject');
        const a2 = await nellW.phone.change({
          entity: 'patient_alert',
          op: 'create',
          value: { patientId: pt.recordId, kind: 'clinical', text: 'Demo: marked', sensitive: true },
          deviceTime: now(),
        });
        made.push({ id: a2.recordId, author: noView.id, team: t.teamId, kind: 'alert' });
        const e1 = await nellW.phone.change({
          entity: 'patient_alert',
          op: 'set',
          field: 'ended',
          recordId: a1.recordId,
          value: { reason: 'Demo: no longer a concern' },
          deviceTime: now(),
        });
        const vn = await nellW.phone.change({
          entity: 'encounter',
          op: 'create',
          value: { kind: 'medical', patientId: pt.recordId },
          deviceTime: now(),
        });
        await sendPush(nellW, [a2, e1, vn]);
        // Retries, as sent: answered from what each stored.
        await sendPush(kimW!, [o1, v2]);
        await sendPush(nellW, [a2, e1, vn]);
      } else {
        // Changes waiting on their sender's own held create (apply.ts heldCreate, 'awaiting_review'):
        // an order naming a held note, a held visit, a void of a held order, an alert and its end on a
        // held patient; decided in an order that meets each wait, then retried.
        const UP = process.env.DIFF_UPPER !== '0';
        const nellW: Who = { id: noView.id, token: noView.token, phone: noView.phone, team: t.teamId };
        const decideOne = async (changeId: string, decision: 'accept' | 'reject') => {
          const [q] = await h.scratch.owner<{ id: string }[]>`
            select id from sineobex.quarantine_items where change_id = ${changeId}`;
          h.clock.set(new Date());
          const at = h.clock.now.toISOString();
          const r = await call(h, `/v1/team/quarantine/${q!.id}/decision`, {
            method: 'POST',
            token: t.adminToken,
            teamId: t.teamId,
            json: { decision, reason: 'Demo: checked with the team' },
          });
          steps.push({ op: 'decide', at, changeId, decision, by: t.adminId, team: t.teamId, response: r });
          return r;
        };
        const now = () => new Date().toISOString();
        const orderOf = (encounterId: string, more: Record<string, unknown> = {}) => ({
          encounterId,
          itemId: gauze,
          itemVersion: 1,
          quantity: 1,
          locationId: bagA,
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
        // Kim charts under no credential: her Medical note is held at the gate (permission).
        const n = await kimW!.phone.change({
          entity: 'encounter_note',
          op: 'create',
          value: { encounterId: visits[0]!.id, noteTypeKey: 'test_medical', noteTypeVersion: 1, data: { 'care.plan': 'Demo: plan' } },
          deviceTime: now(),
        });
        await sendPush(kimW!, [n]);
        const o1 = await kimW!.phone.change({
          entity: 'encounter_order',
          op: 'create',
          value: orderOf(visits[0]!.id, { source: 'mapping', mapId: mapPlat, noteId: n.recordId }),
          deviceTime: now(),
        });
        made.push({ id: o1.recordId, author: kim.id, team: t.teamId, kind: 'order' });
        await sendPush(kimW!, [o1]);
        const v1 = await kimW!.phone.change({
          entity: 'encounter_order',
          op: 'set',
          field: 'voided',
          recordId: o1.recordId,
          value: { reason: 'Demo: wrong line' },
          deviceTime: now(),
        });
        await sendPush(kimW!, [v1]);
        const o2 = await kimW!.phone.change({
          entity: 'encounter_order',
          op: 'create',
          value: orderOf(visits[0]!.id, { itemId: acet, locationId: bagB, source: 'mapping', mapId: mapPlat, noteId: UP ? n.recordId.toUpperCase() : n.recordId }),
          deviceTime: now(),
        });
        made.push({ id: o2.recordId, author: kim.id, team: t.teamId, kind: 'order' });
        await sendPush(kimW!, [o2]);
        // Nell charts and may not register: her patient is held (permission), and what names it waits.
        const pt = await nellW.phone.change({
          entity: 'patient',
          op: 'create',
          value: {
            preferredName: 'Demo Fern',
            consent: { id: randomUUID(), decision: 'given', method: 'verbal', scriptVersion: '2026-10-1', language: 'en' },
            privacyNotice: { id: randomUUID(), decision: 'acknowledged' },
          },
          deviceTime: now(),
        });
        tracePatients.add(pt.recordId);
        const a1 = await nellW.phone.change({
          entity: 'patient_alert',
          op: 'create',
          value: { patientId: pt.recordId, kind: 'safety', text: 'Demo: watch the step', sensitive: false },
          deviceTime: now(),
        });
        const a2 = await nellW.phone.change({
          entity: 'patient_alert',
          op: 'create',
          value: { patientId: UP ? pt.recordId.toUpperCase() : pt.recordId, kind: 'clinical', text: 'Demo: 𝒜 marked', sensitive: true },
          deviceTime: now(),
        });
        made.push({ id: a1.recordId, author: noView.id, team: t.teamId, kind: 'alert' });
        made.push({ id: a2.recordId, author: noView.id, team: t.teamId, kind: 'alert' });
        // A visit on the held patient in capitals: an earlier entity, for comparison.
        const vu = await nellW.phone.change({
          entity: 'encounter',
          op: 'create',
          value: { kind: 'medical', patientId: UP ? pt.recordId.toUpperCase() : pt.recordId },
          deviceTime: now(),
        });
        await sendPush(nellW, [pt, a1, a2, vu]);
        const e1 = await nellW.phone.change({
          entity: 'patient_alert',
          op: 'set',
          field: 'ended',
          recordId: a1.recordId,
          value: { reason: 'Demo: no longer a concern' },
          deviceTime: now(),
        });
        const vn = await nellW.phone.change({
          entity: 'encounter',
          op: 'create',
          value: { kind: 'medical', patientId: pt.recordId },
          deviceTime: now(),
        });
        const on = await nellW.phone.change({
          entity: 'encounter_order',
          op: 'create',
          value: orderOf(vn.recordId),
          deviceTime: now(),
        });
        made.push({ id: on.recordId, author: noView.id, team: t.teamId, kind: 'order' });
        const von = await nellW.phone.change({
          entity: 'encounter_order',
          op: 'set',
          field: 'voided',
          recordId: on.recordId,
          value: { reason: 'Demo: not given' },
          deviceTime: now(),
        });
        await sendPush(nellW, [e1, vn, on, von]);
        // Decisions: the void before its order; an alert before its patient; then in order.
        await decideOne(v1.changeId, 'reject');
        await decideOne(a1.changeId, 'accept');
        await decideOne(a2.changeId, 'reject');
        await decideOne(o1.changeId, 'accept');
        await decideOne(n.changeId, 'accept');
        await decideOne(o1.changeId, 'accept');
        await decideOne(o2.changeId, 'accept');
        await decideOne(pt.changeId, 'accept');
        await decideOne(a1.changeId, 'accept');
        await decideOne(e1.changeId, 'accept');
        await decideOne(on.changeId, 'accept');
        await decideOne(vn.changeId, 'accept');
        await decideOne(on.changeId, 'accept');
        await decideOne(von.changeId, 'reject');
        // Retries, as sent: answered from what each stored.
        await sendPush(kimW!, [o1, v1, o2]);
        await sendPush(nellW, [pt, a1, a2, e1, vn, on, von]);
        // Kim voids her own order now on the chart; Nell ends the alert again.
        const v2 = await kimW!.phone.change({
          entity: 'encounter_order',
          op: 'set',
          field: 'voided',
          recordId: o2.recordId,
          value: { reason: 'Demo: given twice' },
          deviceTime: now(),
        });
        await sendPush(kimW!, [v2]);
      }

      // Every reader reads every order and alert, and their notices.
      const orderIds = [...new Set(made.filter((m) => m.kind === 'order').map((m) => m.id.toLowerCase()))];
      const alertIds = [...new Set(made.filter((m) => m.kind === 'alert').map((m) => m.id.toLowerCase()))];
      for (const w of [...everyone, { id: t2Admin, token: t2.adminToken, phone: t2.phone, team: t2.teamId }]) {
        for (const [entity, list] of [
          ['encounter_order', orderIds],
          ['patient_alert', alertIds],
        ] as const) {
          for (let i = 0; i < list.length; i += 50) {
            const body = { records: list.slice(i, i + 50).map((id) => ({ entity, id })) };
            h.clock.set(new Date());
            const at = h.clock.now.toISOString();
            const r = await call(h, '/v1/sync/records', { method: 'POST', token: w.token, teamId: w.team, json: body });
            steps.push({ op: 'http', at, user: w.id, team: w.team, method: 'POST', path: '/v1/sync/records', body, response: r });
          }
        }
        const at = new Date().toISOString();
        const r = await call(h, '/v1/team/notices', { token: w.token, teamId: w.team });
        steps.push({ op: 'http', at, user: w.id, team: w.team, method: 'GET', path: '/v1/team/notices', body: null, response: r });
      }

      // The world, for the replay.
      const users = [];
      for (const w of [...everyone]) {
        const p = await permsOf(w.id, w.team);
        users.push({ userId: w.id, team: w.team, permissions: p.permissions, credential: p.credential });
      }
      // Everyone as they started: Rae's role and Stu's credential change in the trace.
      users.find((u) => u.userId === rae.id)!.permissions = (await permsOf(ana.id, t.teamId)).permissions;
      users.find((u) => u.userId === stu.id)!.credential = 'student';
      users.push({ userId: t2Admin, team: t2.teamId, ...(await permsOf(t2Admin, t2.teamId)) });
      const names = await h.scratch.owner<{ id: string; displayName: string }[]>`
        select id, display_name as "displayName" from sineobex.users`;
      const presets = await h.scratch.owner<
        { teamId: string; id: string; kind: string; originKey: string | null; state: string; currentVersion: number; versions: Record<string, unknown> }[]
      >`
        select p.team_id as "teamId", p.id, p.kind, p.origin_key as "originKey", p.state, p.current_version as "currentVersion",
               (select jsonb_object_agg(v.version::text, v.body) from sineobex.team_preset_versions v
                where v.team_id = p.team_id and v.preset_id = p.id) as versions
        from sineobex.team_presets p where p.team_id in (${t.teamId}, ${t2.teamId}) order by p.team_id, p.id`;
      const patients = await h.scratch.owner<{ teamId: string; id: string; canonicalId: string }[]>`
        select team_id as "teamId", id, canonical_id as "canonicalId" from sineobex.patients where team_id in (${t.teamId}, ${t2.teamId})`;
      const allergies = await h.scratch.owner<{ teamId: string; id: string; patientId: string; substance: string }[]>`
        select team_id as "teamId", id, patient_id as "patientId", substance from sineobex.patient_allergies where team_id in (${t.teamId}, ${t2.teamId})`;
      const bags = new Set(presets.filter((p) => p.kind === 'bag').map((p) => p.id));
      const movements = await h.scratch.owner<Record<string, unknown>[]>`
        select m.team_id as "teamId", m.location_id as "locationId", m.item_id as "itemId", m.quantity, m.reason, m.order_id as "orderId", m.counted,
               to_char(m.effective_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as "effectiveAt",
               a.reason as "absorbsReason", a.order_id as "absorbsOrder"
        from sineobex.stock_movements m
        left join sineobex.stock_movements a on a.team_id = m.team_id and a.id = m.absorbs_movement_id
        where m.team_id in (${t.teamId}, ${t2.teamId})
        order by m.team_id, m.received_at, m.id`;
      const balances = await h.scratch.owner<Record<string, unknown>[]>`
        select team_id as "teamId", location_id as "locationId", item_id as "itemId", quantity, carried from sineobex.stock_balances
        where team_id in (${t.teamId}, ${t2.teamId})`;
      const alerts = await h.scratch.owner<Record<string, unknown>[]>`
        select team_id as "teamId", location_id as "locationId", item_id as "itemId", kind, closed_at is null as open from sineobex.stock_alerts
        where team_id in (${t.teamId}, ${t2.teamId})`;
      const bagOf = (l: unknown) => (bags.has(l as string) ? l : null);
      writeFileSync(
        process.env.DIFF_TRACE_OUT!,
        JSON.stringify(
          {
            world: {
              team: t.teamId,
              team2: t2.teamId,
              admin: t.adminId,
              users,
              names,
              presets,
              patients: patients.filter((p) => !tracePatients.has(p.id)).map((p) => ({ ...p, name: 'Demo person' })),
              merges: [{ team: t.teamId, merged: twin.id, into: survivor }],
              allergies,
              devices: [...everyone].map((w) => ({ user: w.id, team: w.team, deviceId: w.phone.deviceId })),
              extraNoteTypes: ['test_sensitive'],
            },
            steps,
            ledger: {
              movements: movements.map((m) => ({ ...m, locationId: bagOf(m.locationId) })),
              balances: balances.map((b) => ({ ...b, locationId: bagOf(b.locationId) })),
              alerts: alerts.map((a) => ({ ...a, locationId: bagOf(a.locationId) })),
            },
          },
          null,
          1,
        ),
      );
    } finally {
      await h.close();
    }
  });
});

import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AuditFn } from '../src/auth/context.ts';
import type { Tx } from '../src/db/database.ts';
import { writeMovement } from '../src/inventory/movements.ts';
import { lockTeamWrites } from '../src/sync/locks.ts';
import { createHarness, type Harness } from './harness.ts';
import { createPatient } from './patient-fixtures.ts';
import { editDirect, insertPreset, platformIds } from './presets-fixtures.ts';
import {
  call,
  clinician,
  FakePhone,
  push,
  register,
  results,
  setRole,
  setupTeam,
  visitOf,
  type Change,
  type Clinician,
  type Result,
  type Team,
  type Visit,
} from './sync-fixtures.ts';

// Review probe (I1b review A, item 2): a model of design 5.2's words, not of the code, driven by
// random sequences through the real sync route. Made-up people, bag and reasons only.

type Kind = 'negative' | 'below_minimum';
const TEAM = 'TEAM';
const MIN = 3;

interface Line {
  balance: number;
  carried: boolean | null;
  counts: number[];
  open: Set<Kind>;
  opened: number;
}
interface OrderM {
  id: string;
  author: string;
  authorPhone: Person;
  loc: string;
  qty: number;
  deviceTime: number;
  state: 'held' | 'applied' | 'rejected' | 'refused';
  create: Change;
  orderedAt?: number;
  voided?: boolean;
  voidKeys: Change[];
}
interface MoveM {
  orderId: string;
  reason: 'dispense' | 'void';
  qty: number;
  at: number;
  absorbed: boolean;
}
interface Person {
  name: string;
  id: string;
  membershipId: string;
  token: string;
  phone: FakePhone;
  canChart: boolean;
}
interface Pending {
  item: string;
  change: Change;
  kind: 'order' | 'void';
  order: OrderM;
  receivedAt: number;
  voidTime?: number;
}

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

describe('review probe: the ledger by a model of 5.2', () => {
  let h: Harness;
  let t: Team;
  let gauze: string;
  let settingsId: string;
  let visit: Visit;
  let ana: Clinician;
  let stu: Clinician;
  let rae: Clinician;
  let people: Person[];

  const auditOf =
    (tx: Tx, userId: string): AuditFn =>
    async (e) => {
      await tx`
        select sineobex.append_audit(${t.teamId}, ${userId}, null, null, ${e.action}, ${e.entity ?? null},
          ${e.entityId ?? null}, ${e.patientId ?? null}, null, null, null, null, null,
          ${tx.json((e.details ?? {}) as never)})`;
    };

  const dbNow = async () =>
    (await h.scratch.owner<{ at: Date }[]>`select clock_timestamp() as at`)[0]!.at.getTime();

  const send = async (p: Person, ...changes: Change[]): Promise<Result[]> =>
    results((await push(h, p.phone, p.token, t.teamId, changes)).body);

  const decide = (itemId: string, decision: 'accept' | 'reject') =>
    call(h, `/v1/team/quarantine/${itemId}/decision`, {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { decision, reason: 'Demo: checked with the team' },
    });

  beforeAll(async () => {
    h = await createHarness();
    t = await setupTeam(h);
    const ids = await platformIds(h, t.teamId);
    gauze = ids['item.gauze']!;
    settingsId = ids['settings.team']!;
    await editDirect(
      h,
      t.teamId,
      settingsId,
      { name: 'Team settings', bagMinimumsOn: true, newBagMinimums: [], problemCheckDays: 90 },
      t.adminId,
    );
    ana = await clinician(h, t, 'ana@example.com', 'Ana (demo)', 'attending');
    stu = await clinician(h, t, 'stu@example.com', 'Stu (demo)', 'student');
    rae = await clinician(h, t, 'rae@example.com', 'Rae (demo)', 'attending');
    const anaTwo = await FakePhone.create();
    await register(h, anaTwo, ana.token, t.teamId);
    const plain = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Ash' })).id;
    visit = await visitOf(ana, plain);
    people = [
      { name: 'ana1', id: ana.id, membershipId: ana.membershipId, token: ana.token, phone: ana.phone, canChart: true },
      { name: 'ana2', id: ana.id, membershipId: ana.membershipId, token: ana.token, phone: anaTwo, canChart: true },
      { name: 'stu', id: stu.id, membershipId: stu.membershipId, token: stu.token, phone: stu.phone, canChart: true },
      { name: 'rae', id: rae.id, membershipId: rae.membershipId, token: rae.token, phone: rae.phone, canChart: true },
    ];
  });
  afterAll(() => h.close());

  async function runOne(seed: number, steps: number) {
    const r = rng(seed);
    const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)]!;
    const bag = (
      await insertPreset(h, t.teamId, 'bag', { name: `Demo: bag ${seed}`, minimums: [{ itemId: gauze, min: MIN }] }, t.adminId)
    ).id;
    // Each run its own item line at team stock is shared across runs, so the model starts from the database.
    const teamLoc = (
      await h.scratch.owner<{ id: string }[]>`
        select id from sineobex.stock_locations where team_id = ${t.teamId} and kind = 'team_stock'`
    )[0]?.id;
    const lines = new Map<string, Line>();
    const lineOf = (loc: string) => {
      let l = lines.get(loc);
      if (!l) {
        l = { balance: 0, carried: null, counts: [], open: new Set(), opened: 0 };
        lines.set(loc, l);
      }
      return l;
    };
    // Team stock starts from what earlier runs left.
    if (teamLoc) {
      const [b] = await h.scratch.owner<{ quantity: number; carried: boolean }[]>`
        select quantity, carried from sineobex.stock_balances where team_id = ${t.teamId} and location_id = ${teamLoc} and item_id = ${gauze}`;
      const counts = await h.scratch.owner<{ at: Date }[]>`
        select effective_at as at from sineobex.stock_movements where team_id = ${t.teamId} and location_id = ${teamLoc}
          and item_id = ${gauze} and reason in ('setup_count', 'recount', 'not_carried')`;
      const open = await h.scratch.owner<{ kind: Kind }[]>`
        select kind from sineobex.stock_alerts where team_id = ${t.teamId} and location_id = ${teamLoc} and item_id = ${gauze} and closed_at is null`;
      const [n] = await h.scratch.owner<{ n: number }[]>`
        select count(*)::int as n from sineobex.stock_alerts where team_id = ${t.teamId} and location_id = ${teamLoc} and item_id = ${gauze}`;
      if (b) lines.set(TEAM, { balance: b.quantity, carried: b.carried, counts: counts.map((c) => c.at.getTime()), open: new Set(open.map((o) => o.kind)), opened: n!.n });
    }
    const orders: OrderM[] = [];
    const moves: MoveM[] = [];
    const pending: Pending[] = [];
    const log: string[] = [];
    const sentChanges: { p: Person; c: Change; answer: Result }[] = [];
    let raeLowered = !people.find((x) => x.name === 'rae')!.canChart;

    const alertsAfter = (loc: string, l: Line) => {
      const minimum = loc === TEAM || !l.carried ? null : MIN;
      const under = (k: Kind) => (k === 'negative' ? l.balance < 0 : minimum !== null && l.balance < minimum);
      for (const k of ['negative', 'below_minimum'] as Kind[]) {
        if (under(k)) {
          if (!l.open.has(k)) l.opened++;
          l.open.add(k);
        } else l.open.delete(k);
      }
    };
    const move = (o: OrderM, reason: 'dispense' | 'void', at: number) => {
      const l = lineOf(o.loc);
      const qty = reason === 'dispense' ? -o.qty : o.qty;
      const absorbed = l.counts.some((c) => c > at);
      if (l.carried === null) l.carried = false;
      if (!absorbed) l.balance += qty;
      moves.push({ orderId: o.id, reason, qty, at, absorbed });
      alertsAfter(o.loc, l);
    };

    const locId = async (loc: string) =>
      loc === TEAM
        ? (
            await h.scratch.owner<{ id: string }[]>`
              select id from sineobex.stock_locations where team_id = ${t.teamId} and kind = 'team_stock'`
          )[0]?.id
        : loc;

    async function check(step: string) {
      const problems: string[] = [];
      for (const [loc, l] of lines) {
        const id = await locId(loc);
        if (!id) {
          if (l.carried !== null) problems.push(`${loc}: no location row`);
          continue;
        }
        const [b] = await h.scratch.owner<{ quantity: number; carried: boolean }[]>`
          select quantity, carried from sineobex.stock_balances where team_id = ${t.teamId} and location_id = ${id} and item_id = ${gauze}`;
        if (l.carried === null) {
          if (b) problems.push(`${loc}: a balance row the model lacks`);
          continue;
        }
        if (!b) {
          problems.push(`${loc}: no balance row`);
          continue;
        }
        if (b.quantity !== l.balance) problems.push(`${loc}: balance ${b.quantity}, model ${l.balance}`);
        if (b.carried !== l.carried) problems.push(`${loc}: carried ${b.carried}, model ${l.carried}`);
        const open = (
          await h.scratch.owner<{ kind: Kind }[]>`
            select kind from sineobex.stock_alerts where team_id = ${t.teamId} and location_id = ${id} and item_id = ${gauze} and closed_at is null order by kind`
        ).map((a) => a.kind);
        const want = [...l.open].sort();
        if (JSON.stringify(open) !== JSON.stringify(want)) problems.push(`${loc}: open ${open}, model ${want}`);
        const [n] = await h.scratch.owner<{ n: number }[]>`
          select count(*)::int as n from sineobex.stock_alerts where team_id = ${t.teamId} and location_id = ${id} and item_id = ${gauze}`;
        if (n!.n !== l.opened) problems.push(`${loc}: ${n!.n} alerts ever opened, model ${l.opened}`);
      }
      for (const o of orders) {
        const got = await h.scratch.owner<{ reason: string; quantity: number; at: Date; id: string }[]>`
          select reason, quantity, effective_at as at, id from sineobex.stock_movements
          where team_id = ${t.teamId} and order_id = ${o.id} order by reason`;
        const want = moves.filter((m) => m.orderId === o.id).sort((a, b) => a.reason.localeCompare(b.reason));
        if (got.length !== want.length)
          problems.push(`order ${o.id.slice(0, 8)} (${o.state}): ${got.length} movements, model ${want.length}`);
        for (const w of want) {
          const g = got.find((x) => x.reason === w.reason);
          if (!g) continue;
          if (g.quantity !== w.qty) problems.push(`order ${o.id.slice(0, 8)} ${w.reason}: qty ${g.quantity}, model ${w.qty}`);
          if (g.at.getTime() !== w.at)
            problems.push(`order ${o.id.slice(0, 8)} ${w.reason}: at ${g.at.toISOString()}, model ${new Date(w.at).toISOString()}`);
          const absorbed = await h.scratch.owner<{ quantity: number }[]>`
            select quantity from sineobex.stock_movements where team_id = ${t.teamId} and absorbs_movement_id = ${g.id}`;
          if ((absorbed.length === 1) !== w.absorbed)
            problems.push(`order ${o.id.slice(0, 8)} ${w.reason}: absorbed ${absorbed.length}, model ${w.absorbed}`);
          if (absorbed.length === 1 && absorbed[0]!.quantity !== -w.qty) problems.push(`absorbed qty wrong`);
        }
        const [row] = await h.scratch.owner<{ voided: boolean }[]>`
          select voided_at is not null as voided from sineobex.encounter_orders where team_id = ${t.teamId} and id = ${o.id}`;
        const exists = o.state === 'applied';
        if (!!row !== exists) problems.push(`order ${o.id.slice(0, 8)} (${o.state}): row ${!!row}`);
        if (row && row.voided !== !!o.voided) problems.push(`order ${o.id.slice(0, 8)}: voided ${row.voided}, model ${!!o.voided}`);
      }
      for (const sc of sentChanges) {
        const [rc] = await h.scratch.owner<{ status: string }[]>`
          select status from sineobex.sync_changes where change_id = ${sc.c.changeId}`;
        const [qi] = await h.scratch.owner<{ status: string }[]>`
          select status from sineobex.quarantine_items where change_id = ${sc.c.changeId}`;
        const first = sc.answer;
        if (first.status === 'accepted' && rc?.status !== 'accepted') problems.push(`receipt of an accepted change: ${rc?.status}`);
        if (first.quarantined) {
          if (qi?.status === 'accepted' && rc?.status !== 'accepted') problems.push(`accepted item with receipt ${rc?.status}`);
          if (qi?.status !== 'accepted' && rc?.status === 'accepted') problems.push(`held item ${qi?.status} with an accepted receipt`);
        }
        if (first.status === 'rejected' && !first.quarantined && rc?.status !== 'rejected') problems.push(`receipt of a refused change: ${rc?.status}`);
      }
      const bad = sentChanges.filter((s) => s.answer.reason === 'server_constraint' || s.answer.reason === 'definition_error');
      if (bad.length) problems.push(`server_constraint/definition_error answers: ${JSON.stringify(bad.map((b) => b.answer))}`);
      if (problems.length) {
        throw new Error(`seed ${seed}, after ${step}:\n${problems.join('\n')}\n--- steps:\n${log.join('\n')}`);
      }
    }

    const timeChoice = async () => {
      const now = await dbNow();
      return pick([now - 90 * 60_000, now - 20 * 60_000, now - 5_000, now]);
    };

    async function placeOrder(p: Person, opts: { countBetween?: boolean; refuseFirst?: boolean } = {}) {
      const loc = pick([bag, bag, TEAM]);
      const qty = 1 + Math.floor(r() * 3);
      const deviceTime = await timeChoice();
      const value = (locationId: string | null) => ({
        encounterId: visit.encounterId,
        itemId: gauze,
        itemVersion: 1,
        quantity: qty,
        locationId,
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
      let create = await p.phone.change({
        entity: 'encounter_order',
        op: 'create',
        value: value(opts.refuseFirst ? randomUUID() : loc === TEAM ? null : loc),
        deviceTime: new Date(deviceTime).toISOString(),
      });
      const o: OrderM = { id: create.recordId, author: p.id, authorPhone: p, loc, qty, deviceTime, state: 'refused', create, voidKeys: [] };
      orders.push(o);
      if (opts.refuseFirst) {
        const [a] = await send(p, create);
        sentChanges.push({ p, c: create, answer: a! });
        log.push(`${p.name} order ${o.id.slice(0, 8)} refused: ${a!.status}/${(a!.details as { problem?: string })?.problem}`);
        expect(a, JSON.stringify(a)).toMatchObject({ status: 'rejected', reason: 'validation', details: { problem: 'unknown_bag' } });
        create = await p.phone.change({
          entity: 'encounter_order',
          op: 'create',
          recordId: o.id,
          supersedes: create.changeId,
          value: value(loc === TEAM ? null : loc),
          deviceTime: new Date(deviceTime).toISOString(),
        });
        o.create = create;
      }
      if (opts.countBetween) await countStep(o.loc);
      const before = await dbNow();
      const [a] = await send(p, create);
      const after = await dbNow();
      sentChanges.push({ p, c: create, answer: a! });
      log.push(`${p.name} order ${o.id.slice(0, 8)} at ${loc === TEAM ? 'team' : 'bag'} q${qty} t${new Date(deviceTime).toISOString()} -> ${a!.status}/${a!.reason ?? ''}`);
      if (!p.canChart) {
        expect(a).toMatchObject({ status: 'rejected', reason: 'permission', quarantined: true });
        const [q] = await h.scratch.owner<{ id: string; at: Date }[]>`
          select id, received_at as at from sineobex.quarantine_items where change_id = ${create.changeId}`;
        o.state = 'held';
        pending.push({ item: q!.id, change: create, kind: 'order', order: o, receivedAt: q!.at.getTime() });
        return;
      }
      expect(a).toMatchObject({ status: 'accepted', serverVersion: 1 });
      const [row] = await h.scratch.owner<{ receivedAt: Date; orderedAt: Date }[]>`
        select received_at as "receivedAt", ordered_at as "orderedAt" from sineobex.encounter_orders where id = ${o.id}`;
      const receipt = row!.receivedAt.getTime();
      if (receipt < before - 1 || receipt > after + 1) throw new Error(`receipt ${receipt} outside the push ${before}..${after}`);
      o.state = 'applied';
      o.orderedAt = Math.min(deviceTime, receipt);
      move(o, 'dispense', o.orderedAt);
    }

    async function voidStep(p: Person, o: OrderM) {
      const voidTime = pick([o.deviceTime - 60_000, await dbNow(), o.deviceTime + 1_000]);
      const c = await p.phone.change({
        entity: 'encounter_order',
        recordId: o.id,
        op: 'set',
        field: 'voided',
        value: { reason: 'Demo: given from the wrong bag' },
        deviceTime: new Date(voidTime).toISOString(),
      });
      const before = await dbNow();
      const [a] = await send(p, c);
      const after = await dbNow();
      sentChanges.push({ p, c, answer: a! });
      log.push(`${p.name} void ${o.id.slice(0, 8)} (${o.state}${o.voided ? ', voided' : ''}) t${new Date(voidTime).toISOString()} -> ${a!.status}/${a!.reason ?? ''}`);
      o.voidKeys.push(c);
      const held = !p.canChart || p.id !== o.author || o.state === 'held';
      if (held) {
        expect(a).toMatchObject({
          status: 'rejected',
          reason: o.state === 'held' && p.canChart && p.id === o.author ? 'awaiting_review' : 'permission',
          quarantined: true,
        });
        const [q] = await h.scratch.owner<{ id: string; at: Date }[]>`
          select id, received_at as at from sineobex.quarantine_items where change_id = ${c.changeId}`;
        pending.push({ item: q!.id, change: c, kind: 'void', order: o, receivedAt: q!.at.getTime(), voidTime });
        return;
      }
      expect(a).toMatchObject({ status: 'accepted' });
      if (o.voided) return; // kept in history
      const [m] = await h.scratch.owner<{ receivedAt: Date }[]>`
        select received_at as "receivedAt" from sineobex.stock_movements where order_id = ${o.id} and reason = 'void'`;
      const receipt = m!.receivedAt.getTime();
      if (receipt < before - 1 || receipt > after + 1) throw new Error(`void receipt outside the push`);
      o.voided = true;
      move(o, 'void', Math.max(o.orderedAt!, Math.min(voidTime, receipt)));
    }

    async function countStep(loc: string) {
      const counted = Math.floor(r() * 7);
      const at = await h.db.tx({ teamId: t.teamId, userId: t.adminId }, async (tx) => {
        await lockTeamWrites(tx, t.teamId);
        const id =
          loc === TEAM
            ? (await tx<{ id: string }[]>`select id from sineobex.stock_locations where team_id = ${t.teamId} and kind = 'team_stock'`)[0]?.id
            : loc;
        const [b] = id
          ? await tx<{ quantity: number }[]>`
              select quantity from sineobex.stock_balances where team_id = ${t.teamId} and location_id = ${id} and item_id = ${gauze}`
          : [];
        const current = b?.quantity ?? 0;
        const first = lineOf(loc).counts.length === 0;
        const w = await writeMovement(tx, auditOf(tx, t.adminId), {
          teamId: t.teamId,
          bagId: loc === TEAM ? null : loc,
          itemId: gauze,
          quantity: counted - current,
          reason: first ? 'setup_count' : 'recount',
          counted,
          note: first ? null : 'Demo: counted again',
          at: null,
          receivedAt: null,
          recordedBy: t.adminId,
          clockVerified: true,
          deviceId: null,
          changeId: null,
          namedOuting: null,
        });
        return w.effectiveAt.getTime();
      });
      const l = lineOf(loc);
      l.balance = counted;
      l.carried = true;
      l.counts.push(at);
      alertsAfter(loc, l);
      log.push(`count ${loc === TEAM ? 'team' : 'bag'} = ${counted} at ${new Date(at).toISOString()}`);
    }

    async function decideStep() {
      if (pending.length === 0) return;
      const p = pick(pending);
      const decision = pick(['accept', 'accept', 'reject'] as const);
      const res = await decide(p.item, decision);
      log.push(`admin ${decision} ${p.kind} of ${p.order.id.slice(0, 8)} (${p.order.state}) -> ${res.status} ${JSON.stringify(res.body).slice(0, 160)}`);
      if (decision === 'reject') {
        expect(res.status).toBe(200);
        pending.splice(pending.indexOf(p), 1);
        if (p.kind === 'order') p.order.state = 'rejected';
        return;
      }
      if (p.kind === 'void' && p.order.state !== 'applied') {
        expect(res.status).toBe(409);
        return;
      }
      expect(res.status).toBe(200);
      pending.splice(pending.indexOf(p), 1);
      if (p.kind === 'order') {
        p.order.state = 'applied';
        p.order.orderedAt = Math.min(p.order.deviceTime, p.receivedAt);
        move(p.order, 'dispense', p.order.orderedAt);
        return;
      }
      if (p.order.voided) return;
      p.order.voided = true;
      move(p.order, 'void', Math.max(p.order.orderedAt!, Math.min(p.voidTime!, p.receivedAt)));
    }

    async function replayStep() {
      if (sentChanges.length === 0) return;
      const s = pick(sentChanges);
      const [a] = await send(s.p, s.c);
      log.push(`${s.p.name} replay ${s.c.entity}/${s.c.op} -> ${a!.status}/${a!.reason ?? ''}`);
      if (a!.reason === 'server_constraint') sentChanges.push({ p: s.p, c: s.c, answer: a! });
    }

    for (let i = 0; i < steps; i++) {
      const roll = r();
      const p = pick(people);
      let step: string;
      if (roll < 0.25) {
        step = 'order';
        await placeOrder(p);
      } else if (roll < 0.31) {
        step = 'order with a count between';
        await placeOrder(p, { countBetween: true });
      } else if (roll < 0.35) {
        step = 'order refused then fixed';
        await placeOrder(p, { refuseFirst: p.canChart });
      } else if (roll < 0.55) {
        const voidable = orders.filter((o) => o.state === 'applied' || (o.state === 'held' && o.author === p.id));
        step = 'void';
        if (voidable.length) {
          const o = pick(voidable);
          // A non-author voids only what is on the server.
          if (o.state === 'held') await voidStep(people.find((x) => x.id === o.author && x.phone === o.authorPhone.phone)!, o);
          else await voidStep(p, o);
        }
      } else if (roll < 0.67) {
        step = 'count';
        await countStep(pick([bag, TEAM]));
      } else if (roll < 0.82) {
        step = 'decide';
        await decideStep();
      } else if (roll < 0.92) {
        step = 'replay';
        await replayStep();
      } else {
        step = 'role';
        raeLowered = !raeLowered;
        await setRole(h, t, rae.membershipId, raeLowered ? 'community_health_worker' : 'healthcare_staff');
        people.find((x) => x.name === 'rae')!.canChart = !raeLowered;
        log.push(`rae ${raeLowered ? 'lowered' : 'raised'}`);
      }
      await check(`${i}: ${step}`);
    }
    // Settle the queue: accept what can be accepted, in order.
    while (pending.length) {
      await decideStep();
      await check('settle');
      if (pending.every((x) => x.kind === 'void' && x.order.state !== 'applied')) {
        for (const x of [...pending]) {
          const res = await decide(x.item, 'reject');
          expect(res.status).toBe(200);
          pending.splice(pending.indexOf(x), 1);
        }
      }
    }
    if (raeLowered) {
      await setRole(h, t, rae.membershipId, 'healthcare_staff');
      people.find((x) => x.name === 'rae')!.canChart = true;
    }
    await check('end');
    if (process.env.REV_LOG) console.log(`seed ${seed}:\n${log.join('\n')}`);
    return log.length;
  }

  const seeds = (process.env.REV_SEEDS ?? '1,2,3,4,5,6').split(',').map(Number);
  for (const seed of seeds) {
    it(`seed ${seed}`, async () => {
      await runOne(seed, Number(process.env.REV_STEPS ?? 45));
    }, 300_000);
  }

  it('two pushes at once on two connections against one bag and item: nothing lost, one alert of a kind', async () => {
    for (let round = 0; round < 6; round++) {
      const bag = (
        await insertPreset(h, t.teamId, 'bag', { name: `Demo: busy bag ${round}`, minimums: [{ itemId: gauze, min: 4 }] }, t.adminId)
      ).id;
      const mk = (p: Person, q: number) =>
        p.phone.change({
          entity: 'encounter_order',
          op: 'create',
          value: {
            encounterId: visit.encounterId,
            itemId: gauze,
            itemVersion: 1,
            quantity: q,
            locationId: round % 2 ? bag : null,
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
          deviceTime: new Date(Date.now() - 1_000).toISOString(),
        });
      const a = people[0]!;
      const b = people[2]!;
      const aChanges = await Promise.all([1, 2, 1].map((q) => mk(a, q)));
      const bChanges = await Promise.all([2, 1, 1].map((q) => mk(b, q)));
      const counted = round >= 3;
      const [ra, rb] = await Promise.all([
        send(a, ...aChanges),
        send(b, ...bChanges),
        counted
          ? h.db.tx({ teamId: t.teamId, userId: t.adminId }, async (tx) => {
              await lockTeamWrites(tx, t.teamId);
              const where = round % 2 ? bag : null;
              const id =
                where ??
                (await tx<{ id: string }[]>`select id from sineobex.stock_locations where team_id = ${t.teamId} and kind = 'team_stock'`)[0]?.id;
              const [cur] = id
                ? await tx<{ quantity: number }[]>`
                    select quantity from sineobex.stock_balances where team_id = ${t.teamId} and location_id = ${id} and item_id = ${gauze}`
                : [];
              return writeMovement(tx, auditOf(tx, t.adminId), {
                teamId: t.teamId,
                bagId: where,
                itemId: gauze,
                quantity: 5 - (cur?.quantity ?? 0),
                reason: 'recount',
                counted: 5,
                note: 'Demo: counted during a busy run',
                at: null,
                receivedAt: null,
                recordedBy: t.adminId,
                clockVerified: true,
                deviceId: null,
                changeId: null,
                namedOuting: null,
              });
            })
          : null,
      ]);
      expect([...ra, ...rb].map((x) => x.status)).toEqual(Array(6).fill('accepted'));
      const loc =
        round % 2
          ? bag
          : (
              await h.scratch.owner<{ id: string }[]>`
                select id from sineobex.stock_locations where team_id = ${t.teamId} and kind = 'team_stock'`
            )[0]!.id;
      const ids = [...aChanges, ...bChanges].map((c) => c.recordId);
      const m = await h.scratch.owner<{ n: number }[]>`
        select count(*)::int as n from sineobex.stock_movements where team_id = ${t.teamId} and order_id = any(${ids}::uuid[])`;
      expect(m[0]!.n).toBe(6);
      const open = await h.scratch.owner<{ kind: string; n: number }[]>`
        select kind, count(*)::int as n from sineobex.stock_alerts where team_id = ${t.teamId} and location_id = ${loc}
          and item_id = ${gauze} and closed_at is null group by kind`;
      for (const o of open) expect(o.n).toBe(1);
      const [sum] = await h.scratch.owner<{ s: number; q: number }[]>`
        select (select coalesce(sum(quantity), 0)::int from sineobex.stock_movements where team_id = ${t.teamId} and location_id = ${loc} and item_id = ${gauze}) as s,
               (select quantity from sineobex.stock_balances where team_id = ${t.teamId} and location_id = ${loc} and item_id = ${gauze}) as q`;
      expect(sum!.q).toBe(sum!.s);
      if (open.length === 0) expect(sum!.q).toBeGreaterThanOrEqual(0);
      else expect(open.some((o) => o.kind === 'negative')).toBe(sum!.q < 0);
      if (counted) {
        // Every order is dated before the count was taken: whichever came first under the lock, the
        // count holds them all, so the line stands at what was counted, with no alert open.
        expect(sum!.q).toBe(5);
        expect(open).toEqual([]);
      }
    }
  }, 300_000);

  it('names no item, bag, location or reason in any event the sequences wrote', async () => {
    const bags = await h.scratch.owner<{ id: string; name: string }[]>`
      select id, name from sineobex.team_presets where team_id = ${t.teamId} and kind = 'bag'`;
    const locs = await h.scratch.owner<{ id: string }[]>`select id from sineobex.stock_locations where team_id = ${t.teamId}`;
    const events = await h.scratch.owner<{ action: string; details: unknown }[]>`
      select action, details from sineobex.audit_events where team_id = ${t.teamId}
        and (action like 'order.%' or action like 'inventory.%' or action like 'sync.%' or action like 'quarantine.%')`;
    expect(events.length).toBeGreaterThan(50);
    const byAction = new Map<string, number>();
    for (const e of events) byAction.set(e.action, (byAction.get(e.action) ?? 0) + 1);
    console.log(JSON.stringify(Object.fromEntries(byAction)));
    const needles = [gauze, ...bags.flatMap((b) => [b.id, b.name]), ...locs.map((l) => l.id), 'given from the wrong bag', 'counted again'];
    const hits = events.filter((e) => needles.some((n) => JSON.stringify(e.details).toLowerCase().includes(n.toLowerCase())));
    expect(hits.map((e) => e.action)).toEqual([]);
  });
});

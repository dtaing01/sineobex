import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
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

// Verification probe (I1b-fix, item 2): review A's ledger model of design 5.2 (probes-a/rev-i1b-ledger),
// extended with outings. Every movement's outing, every count_absorbed's, every alert's, and the order
// row's named outing are modelled from the design's words and the brief's F4 rule, never read from the
// code: a dispense on the outing outingOf finds at its time among its bag's outings (team stock: its
// author's), the order's named one choosing; a void on its dispense's outing, whoever voids it and
// whenever; a count_absorbed found at its receipt by the bag, or at team stock by whoever sent the
// movement it follows, the order's outing choosing; a count on the outing found at its time; an alert on
// the outing of the movement that opened it. Made-up people, bags and reasons only.

type Kind = 'negative' | 'below_minimum';
const TEAM = 'TEAM';
const MIN = 3;
const HOUR = 3_600_000;

interface AlertM {
  kind: Kind;
  outingId: string | null;
  by: string;
}
interface Line {
  balance: number;
  carried: boolean | null;
  counts: number[];
  open: Set<Kind>;
  opened: number;
  alerts: AlertM[];
}
interface OrderM {
  id: string;
  author: string;
  authorPhone: Person;
  loc: string;
  qty: number;
  deviceTime: number;
  named: string | null;
  storedOuting: string | null;
  state: 'held' | 'applied' | 'rejected' | 'refused';
  create: Change;
  orderedAt?: number;
  dispenseOuting?: string | null;
  voided?: boolean;
  voidKeys: Change[];
}
interface MoveM {
  orderId: string;
  reason: 'dispense' | 'void';
  qty: number;
  at: number;
  absorbed: boolean;
  outingId: string | null;
  by: string;
  absorbedAt: number | null;
  absorbedOuting: string | null;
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
  by: string;
}
interface OutingM {
  id: string;
  serviceDate: string;
  endedAt: number | null;
  bags: Set<string>;
  members: Set<string>;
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

const midnightOf = (serviceDate: string) => Date.parse(`${serviceDate}T00:00:00.000Z`);
const dayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** 5.2's window, from the design's words: from the service date's UTC midnight to 36 hours after, or to its end. */
const underway = (o: OutingM, at: number) =>
  at >= midnightOf(o.serviceDate) && at < midnightOf(o.serviceDate) + 36 * HOUR && (o.endedAt === null || o.endedAt > at);
/** Of the outings found, those under way: the one named when among them, else the earliest service date (lower ID on a tie). */
function pickOuting(found: OutingM[], at: number, named: string | null): string | null {
  const live = found.filter((o) => underway(o, at));
  if (named !== null && live.some((o) => o.id === named)) return named;
  let best: OutingM | null = null;
  for (const o of live)
    if (best === null || o.serviceDate < best.serviceDate || (o.serviceDate === best.serviceDate && o.id < best.id)) best = o;
  return best?.id ?? null;
}

describe('verification probe: the ledger and its outings by a model of 5.2 and F4', () => {
  let h: Harness;
  let t: Team;
  let gauze: string;
  let settingsId: string;
  let visit: Visit;
  let ana: Clinician;
  let stu: Clinician;
  let rae: Clinician;
  let people: Person[];
  const outings: OutingM[] = [];
  let teamOutings: Record<string, string> = {};
  const coverage = new Map<string, number>();
  const cover = (k: string) => coverage.set(k, (coverage.get(k) ?? 0) + 1);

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

  /** An outing of the team, written as 0027 holds it; `bags` must have their location already. */
  async function newOuting(serviceDate: string, members: string[], bags: string[], endedAt: number | null) {
    const id = randomUUID();
    const sql = h.scratch.owner;
    await sql`
      insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id, ended_at, ended_by)
      values (${id}, ${t.teamId}, ${serviceDate}, ${members[0] ?? t.adminId},
        ${endedAt === null ? null : new Date(endedAt)}, ${endedAt === null ? null : t.adminId})`;
    for (const userId of members)
      await sql`insert into sineobex.bag_outing_members (team_id, outing_id, user_id) values (${t.teamId}, ${id}, ${userId})`;
    for (const [position, bagId] of bags.entries())
      await sql`
        insert into sineobex.bag_outing_bags (team_id, outing_id, location_id, service_date, position)
        values (${t.teamId}, ${id}, ${bagId}, ${serviceDate}, ${position})`;
    outings.push({ id, serviceDate, endedAt, bags: new Set(bags), members: new Set(members) });
    return id;
  }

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
    // Team stock's outings, found by their members (5.2): Ana on yesterday's and today's (two windows
    // hold her morning), Stu on today's only, the admin (who counts) on today's, Rae on none; and an
    // outing of yesterday ended early, Stu's and Rae's.
    const now = await dbNow();
    const today = dayOf(now);
    const yesterday = dayOf(now - 24 * HOUR);
    teamOutings = {
      anaYesterday: await newOuting(yesterday, [ana.id], [], null),
      anaToday: await newOuting(today, [ana.id, t.adminId], [], null),
      stuToday: await newOuting(today, [stu.id], [], null),
      endedEarly: await newOuting(yesterday, [stu.id, rae.id], [], midnightOf(today) + 2 * HOUR),
    };
  });
  afterAll(() => h.close());

  type Api = Awaited<ReturnType<typeof setUp>>;

  async function setUp(seed: number) {
    const r = rng(seed);
    const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)]!;
    const now0 = await dbNow();
    const today = dayOf(now0);
    const M = midnightOf(today);
    const bag = (
      await insertPreset(h, t.teamId, 'bag', { name: `Demo: bag ${seed}`, minimums: [{ itemId: gauze, min: MIN }] }, t.adminId)
    ).id;
    // The bag's location, as ensureLocation makes it, so its outings can take it before any movement.
    await h.scratch.owner`
      insert into sineobex.stock_locations (id, team_id, kind, bag_id) values (${bag}, ${t.teamId}, 'bag', ${bag})`;
    // Three runs take the bag, on three days: two windows hold most of its times. Some seeds end
    // yesterday's run early.
    const bagOutings = {
      twoDaysAgo: await newOuting(dayOf(M - 48 * HOUR), [t.adminId], [bag], null),
      yesterday: await newOuting(dayOf(M - 24 * HOUR), [t.adminId], [bag], seed % 3 === 0 ? M + 3 * HOUR : null),
      today: await newOuting(today, [t.adminId], [bag], null),
    };
    const teamLoc = (
      await h.scratch.owner<{ id: string }[]>`
        select id from sineobex.stock_locations where team_id = ${t.teamId} and kind = 'team_stock'`
    )[0]?.id;
    const lines = new Map<string, Line>();
    const lineOf = (loc: string) => {
      let l = lines.get(loc);
      if (!l) {
        l = { balance: 0, carried: null, counts: [], open: new Set(), opened: 0, alerts: [] };
        lines.set(loc, l);
      }
      return l;
    };
    if (teamLoc) {
      const [b] = await h.scratch.owner<{ quantity: number; carried: boolean }[]>`
        select quantity, carried from sineobex.stock_balances where team_id = ${t.teamId} and location_id = ${teamLoc} and item_id = ${gauze}`;
      const counts = await h.scratch.owner<{ at: Date }[]>`
        select effective_at as at from sineobex.stock_movements where team_id = ${t.teamId} and location_id = ${teamLoc}
          and item_id = ${gauze} and reason in ('setup_count', 'recount', 'not_carried')`;
      const alerts = await h.scratch.owner<{ kind: Kind; outingId: string | null; by: string; open: boolean }[]>`
        select kind, outing_id as "outingId", opened_by_user_id as by, closed_at is null as open from sineobex.stock_alerts
        where team_id = ${t.teamId} and location_id = ${teamLoc} and item_id = ${gauze}`;
      if (b)
        lines.set(TEAM, {
          balance: b.quantity,
          carried: b.carried,
          counts: counts.map((c) => c.at.getTime()),
          open: new Set(alerts.filter((a) => a.open).map((a) => a.kind)),
          opened: alerts.length,
          alerts: alerts.map(({ kind, outingId, by }) => ({ kind, outingId, by })),
        });
    }
    const orders: OrderM[] = [];
    const moves: MoveM[] = [];
    const countMoves: { id: string; outingId: string | null }[] = [];
    const pending: Pending[] = [];
    const log: string[] = [];
    const sentChanges: { p: Person; c: Change; answer: Result }[] = [];
    let raeLowered = !people.find((x) => x.name === 'rae')!.canChart;

    /** The outings 5.2 finds for a movement: its bag's, or at team stock its sender's. */
    const found = (loc: string, by: string) =>
      outings.filter((o) => (loc === TEAM ? o.members.has(by) : o.bags.has(loc)));
    const outingAt = (loc: string, by: string, at: number, named: string | null) => pickOuting(found(loc, by), at, named);

    const alertsAfter = (loc: string, l: Line, opener: { outingId: string | null; by: string }) => {
      const minimum = loc === TEAM || !l.carried ? null : MIN;
      const under = (k: Kind) => (k === 'negative' ? l.balance < 0 : minimum !== null && l.balance < minimum);
      for (const k of ['negative', 'below_minimum'] as Kind[]) {
        if (under(k)) {
          if (!l.open.has(k)) {
            l.opened++;
            l.alerts.push({ kind: k, ...opener });
          }
          l.open.add(k);
        } else l.open.delete(k);
      }
    };
    /**
     * A dispense or void as 5.2 and F4 place it. `receipt` dates its count_absorbed, `by` sends it (the
     * void's voider, the dispense's author).
     */
    const move = (o: OrderM, reason: 'dispense' | 'void', at: number, receipt: number, by: string) => {
      const l = lineOf(o.loc);
      const qty = reason === 'dispense' ? -o.qty : o.qty;
      const absorbed = l.counts.some((c) => c > at);
      if (l.carried === null) l.carried = false;
      if (!absorbed) l.balance += qty;
      const outingId = reason === 'dispense' ? outingAt(o.loc, by, at, o.storedOuting) : o.dispenseOuting!;
      if (reason === 'dispense') o.dispenseOuting = outingId;
      const absorbedOuting = absorbed ? outingAt(o.loc, by, receipt, o.storedOuting) : null;
      moves.push({ orderId: o.id, reason, qty, at, absorbed, outingId, by, absorbedAt: absorbed ? receipt : null, absorbedOuting });
      alertsAfter(o.loc, l, { outingId: absorbed ? absorbedOuting : outingId, by });
      if (reason === 'void') {
        // What the old rule (the void found by its own time and sender) would have given, so the run
        // says how often F4's rule decided.
        const old = outingAt(o.loc, by, at, o.storedOuting);
        cover(`void at ${o.loc === TEAM ? 'team stock' : 'a bag'}${by === o.author ? '' : ' by another'}`);
        if (old !== outingId) cover(`void where the old rule gives another outing (${o.loc === TEAM ? 'team' : 'bag'})`);
        if (dayOf(at) !== dayOf(o.orderedAt!)) cover('void on a later day than its order');
        if (absorbed) cover('void absorbed');
      } else if (absorbed) cover('dispense absorbed');
      if (outingId !== null) cover(`${reason} on an outing`);
    };

    const locId = async (loc: string) =>
      loc === TEAM
        ? (
            await h.scratch.owner<{ id: string }[]>`
              select id from sineobex.stock_locations where team_id = ${t.teamId} and kind = 'team_stock'`
          )[0]?.id
        : loc;

    const key = (a: AlertM) => `${a.kind}/${a.outingId ?? 'none'}/${a.by}`;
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
        const alerts = await h.scratch.owner<{ kind: Kind; outingId: string | null; by: string; open: boolean }[]>`
          select kind, outing_id as "outingId", opened_by_user_id as by, closed_at is null as open from sineobex.stock_alerts
          where team_id = ${t.teamId} and location_id = ${id} and item_id = ${gauze}`;
        const open = alerts.filter((a) => a.open).map((a) => a.kind).sort();
        const want = [...l.open].sort();
        if (JSON.stringify(open) !== JSON.stringify(want)) problems.push(`${loc}: open ${open}, model ${want}`);
        if (alerts.length !== l.opened) problems.push(`${loc}: ${alerts.length} alerts ever opened, model ${l.opened}`);
        const got = alerts.map(key).sort();
        const wantAlerts = l.alerts.map(key).sort();
        if (JSON.stringify(got) !== JSON.stringify(wantAlerts))
          problems.push(`${loc}: alerts (kind/outing/opener) ${JSON.stringify(got)}, model ${JSON.stringify(wantAlerts)}`);
      }
      for (const c of countMoves) {
        const [row] = await h.scratch.owner<{ outingId: string | null }[]>`
          select outing_id as "outingId" from sineobex.stock_movements where team_id = ${t.teamId} and id = ${c.id}`;
        if (row?.outingId !== c.outingId) problems.push(`count ${c.id.slice(0, 8)}: outing ${row?.outingId}, model ${c.outingId}`);
      }
      for (const o of orders) {
        const got = await h.scratch.owner<
          { reason: string; quantity: number; at: Date; id: string; outingId: string | null; by: string }[]
        >`
          select reason, quantity, effective_at as at, id, outing_id as "outingId", recorded_by as by from sineobex.stock_movements
          where team_id = ${t.teamId} and order_id = ${o.id} order by reason`;
        const want = moves.filter((m) => m.orderId === o.id).sort((a, b) => a.reason.localeCompare(b.reason));
        if (got.length !== want.length)
          problems.push(`order ${o.id.slice(0, 8)} (${o.state}): ${got.length} movements, model ${want.length}`);
        for (const w of want) {
          const g = got.find((x) => x.reason === w.reason);
          if (!g) continue;
          const tag = `order ${o.id.slice(0, 8)} ${w.reason}`;
          if (g.quantity !== w.qty) problems.push(`${tag}: qty ${g.quantity}, model ${w.qty}`);
          if (g.at.getTime() !== w.at) problems.push(`${tag}: at ${g.at.toISOString()}, model ${new Date(w.at).toISOString()}`);
          if (g.outingId !== w.outingId) problems.push(`${tag}: outing ${g.outingId}, model ${w.outingId}`);
          if (g.by !== w.by) problems.push(`${tag}: recorded by ${g.by}, model ${w.by}`);
          const absorbed = await h.scratch.owner<{ quantity: number; at: Date; outingId: string | null; by: string }[]>`
            select quantity, effective_at as at, outing_id as "outingId", recorded_by as by from sineobex.stock_movements
            where team_id = ${t.teamId} and absorbs_movement_id = ${g.id}`;
          if ((absorbed.length === 1) !== w.absorbed) problems.push(`${tag}: absorbed ${absorbed.length}, model ${w.absorbed}`);
          if (absorbed.length === 1) {
            const a = absorbed[0]!;
            if (a.quantity !== -w.qty) problems.push(`${tag}: absorbed qty wrong`);
            if (a.at.getTime() !== w.absorbedAt)
              problems.push(`${tag}: absorbed at ${a.at.toISOString()}, model ${new Date(w.absorbedAt!).toISOString()}`);
            if (a.outingId !== w.absorbedOuting) problems.push(`${tag}: absorbed outing ${a.outingId}, model ${w.absorbedOuting}`);
          }
        }
        const [row] = await h.scratch.owner<{ voided: boolean; outingId: string | null }[]>`
          select voided_at is not null as voided, outing_id as "outingId" from sineobex.encounter_orders where team_id = ${t.teamId} and id = ${o.id}`;
        const exists = o.state === 'applied';
        if (!!row !== exists) problems.push(`order ${o.id.slice(0, 8)} (${o.state}): row ${!!row}`);
        if (row && row.voided !== !!o.voided) problems.push(`order ${o.id.slice(0, 8)}: voided ${row.voided}, model ${!!o.voided}`);
        if (row && row.outingId !== o.storedOuting) problems.push(`order ${o.id.slice(0, 8)}: named outing ${row.outingId}, model ${o.storedOuting}`);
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

    /** Times on three service dates, each at most now: windows overlap through each morning. */
    const timeChoice = async () => {
      const now = await dbNow();
      const ts = [M - 30 * HOUR, M - 14 * HOUR, M - 4 * HOUR, M + 1 * HOUR, M + 10 * HOUR, now - 20 * 60_000, now - 5_000, now];
      return Math.min(pick(ts), now);
    };
    const namedChoice = (loc: string, _author: string) =>
      pick<string | null>([
        null,
        null,
        ...(loc === TEAM
          ? [teamOutings.anaYesterday!, teamOutings.anaToday!, teamOutings.stuToday!]
          : [bagOutings.yesterday, bagOutings.today, bagOutings.twoDaysAgo]),
        teamOutings.endedEarly!,
        // An outing the team does not hold: stored as none.
        randomUUID(),
      ]);

    async function placeOrder(
      p: Person,
      opts: { countBetween?: boolean; refuseFirst?: boolean; loc?: string; deviceTime?: number; named?: string | null } = {},
    ) {
      const loc = opts.loc ?? pick([bag, bag, TEAM]);
      const qty = 1 + Math.floor(r() * 3);
      const deviceTime = opts.deviceTime ?? (await timeChoice());
      const named = opts.named !== undefined ? opts.named : namedChoice(loc, p.id);
      const storedOuting = named !== null && outings.some((o) => o.id === named) ? named : null;
      const value = (locationId: string | null) => ({
        encounterId: visit.encounterId,
        itemId: gauze,
        itemVersion: 1,
        quantity: qty,
        locationId,
        outingId: named,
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
      const o: OrderM = {
        id: create.recordId,
        author: p.id,
        authorPhone: p,
        loc,
        qty,
        deviceTime,
        named,
        storedOuting,
        state: 'refused',
        create,
        voidKeys: [],
      };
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
      log.push(
        `${p.name} order ${o.id.slice(0, 8)} at ${loc === TEAM ? 'team' : 'bag'} q${qty} t${new Date(deviceTime).toISOString()} named ${named?.slice(0, 8)} -> ${a!.status}/${a!.reason ?? ''}`,
      );
      if (!p.canChart) {
        expect(a).toMatchObject({ status: 'rejected', reason: 'permission', quarantined: true });
        const [q] = await h.scratch.owner<{ id: string; at: Date }[]>`
          select id, received_at as at from sineobex.quarantine_items where change_id = ${create.changeId}`;
        o.state = 'held';
        pending.push({ item: q!.id, change: create, kind: 'order', order: o, receivedAt: q!.at.getTime(), by: p.id });
        return o;
      }
      expect(a).toMatchObject({ status: 'accepted', serverVersion: 1 });
      const [row] = await h.scratch.owner<{ receivedAt: Date }[]>`
        select received_at as "receivedAt" from sineobex.encounter_orders where id = ${o.id}`;
      const receipt = row!.receivedAt.getTime();
      if (receipt < before - 1 || receipt > after + 1) throw new Error(`receipt ${receipt} outside the push ${before}..${after}`);
      o.state = 'applied';
      o.orderedAt = Math.min(deviceTime, receipt);
      move(o, 'dispense', o.orderedAt, receipt, o.author);
      return o;
    }

    async function voidStep(p: Person, o: OrderM, at?: number) {
      const now = await dbNow();
      const voidTime = at ?? pick([o.deviceTime - 60_000, now, o.deviceTime + 1_000, Math.min(M + 10 * HOUR, now)]);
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
        if (o.state === 'held') cover('void held behind its held create');
        const [q] = await h.scratch.owner<{ id: string; at: Date }[]>`
          select id, received_at as at from sineobex.quarantine_items where change_id = ${c.changeId}`;
        pending.push({ item: q!.id, change: c, kind: 'void', order: o, receivedAt: q!.at.getTime(), voidTime, by: p.id });
        return q!.id;
      }
      expect(a).toMatchObject({ status: 'accepted' });
      if (o.voided) return null; // kept in history
      const [m] = await h.scratch.owner<{ receivedAt: Date }[]>`
        select received_at as "receivedAt" from sineobex.stock_movements where order_id = ${o.id} and reason = 'void'`;
      const receipt = m!.receivedAt.getTime();
      if (receipt < before - 1 || receipt > after + 1) throw new Error(`void receipt outside the push`);
      o.voided = true;
      move(o, 'void', Math.max(o.orderedAt!, Math.min(voidTime, receipt)), receipt, p.id);
      return null;
    }

    async function countStep(loc: string) {
      const counted = Math.floor(r() * 7);
      const w = await h.db.tx({ teamId: t.teamId, userId: t.adminId }, async (tx) => {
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
        return writeMovement(tx, auditOf(tx, t.adminId), {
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
      });
      const at = w.effectiveAt.getTime();
      const outingId = outingAt(loc, t.adminId, at, null);
      countMoves.push({ id: w.id, outingId });
      const l = lineOf(loc);
      l.balance = counted;
      l.carried = true;
      l.counts.push(at);
      alertsAfter(loc, l, { outingId, by: t.adminId });
      log.push(`count ${loc === TEAM ? 'team' : 'bag'} = ${counted} at ${new Date(at).toISOString()}`);
    }

    async function decideItem(p: Pending, decision: 'accept' | 'reject') {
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
      expect(res.status, JSON.stringify(res.body)).toBe(200);
      pending.splice(pending.indexOf(p), 1);
      if (p.kind === 'order') {
        p.order.state = 'applied';
        p.order.orderedAt = Math.min(p.order.deviceTime, p.receivedAt);
        move(p.order, 'dispense', p.order.orderedAt, p.receivedAt, p.order.author);
        return;
      }
      if (p.order.voided) return;
      p.order.voided = true;
      cover('held void accepted');
      move(p.order, 'void', Math.max(p.order.orderedAt!, Math.min(p.voidTime!, p.receivedAt)), p.receivedAt, p.by);
    }

    async function decideStep() {
      if (pending.length === 0) return;
      await decideItem(pick(pending), pick(['accept', 'accept', 'reject'] as const));
    }

    async function replayStep() {
      if (sentChanges.length === 0) return;
      const s = pick(sentChanges);
      const [a] = await send(s.p, s.c);
      log.push(`${s.p.name} replay ${s.c.entity}/${s.c.op} -> ${a!.status}/${a!.reason ?? ''}`);
      if (a!.reason === 'server_constraint') sentChanges.push({ p: s.p, c: s.c, answer: a! });
    }

    async function setRae(lowered: boolean) {
      raeLowered = lowered;
      await setRole(h, t, rae.membershipId, raeLowered ? 'community_health_worker' : 'healthcare_staff');
      people.find((x) => x.name === 'rae')!.canChart = !raeLowered;
      log.push(`rae ${raeLowered ? 'lowered' : 'raised'}`);
    }

    async function randomSteps(steps: number) {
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
          await setRae(!raeLowered);
        }
        await check(`${i}: ${step}`);
      }
    }

    async function settle() {
      while (pending.length) {
        await decideStep();
        await check('settle');
        if (pending.every((x) => x.kind === 'void' && x.order.state !== 'applied')) {
          for (const x of [...pending]) await decideItem(x, 'reject');
        }
      }
      if (raeLowered) await setRae(false);
      await check('end');
      if (process.env.REV_LOG) console.log(`seed ${seed}:\n${log.join('\n')}`);
    }

    const person = (name: string) => people.find((x) => x.name === name)!;
    return { M, bag, bagOutings, orders, pending, moves, log, check, placeOrder, voidStep, countStep, decideItem, setRae, randomSteps, settle, person, dbNow };
  }

  const seeds = (process.env.REV_SEEDS ?? '1,2,3,4,5,6').split(',').map(Number);
  for (const seed of seeds) {
    it(`seed ${seed}`, async () => {
      const api = await setUp(seed);
      await api.randomSteps(Number(process.env.REV_STEPS ?? 45));
      await api.settle();
    }, 600_000);
  }

  it('coverage of the cases the brief names', () => {
    const c = Object.fromEntries(coverage);
    console.log(`coverage: ${JSON.stringify(c)}`);
    writeFileSync(process.env.REV_COVERAGE ?? '/dev/null', JSON.stringify(c, null, 1));
  });

  // The four the brief's F4 names, each written out, so a seed's luck is not what holds them.
  it('a void by another member at team stock: on the dispense’s outing, not the voider’s', async () => {
    const api: Api = await setUp(1001);
    const now = await api.dbNow();
    // Ana gives at team stock this morning (her two runs both hold it; she names today's); Stu, on
    // today's other run only, voids it: held, accepted.
    const o = await api.placeOrder(api.person('ana1'), { loc: TEAM, deviceTime: Math.min(api.M + 1 * HOUR, now), named: teamOutings.anaToday! });
    await api.check('order');
    const item = await api.voidStep(api.person('stu'), o, now);
    await api.check('void held');
    await api.decideItem(api.pending.find((p) => p.item === item)!, 'accept');
    await api.check('void accepted');
    const moves = api.moves.filter((m) => m.orderId === o.id);
    expect(moves.map((m) => [m.reason, m.outingId])).toEqual([
      ['dispense', teamOutings.anaToday],
      ['void', teamOutings.anaToday],
    ]);
    await api.settle();
  }, 600_000);

  it('a void sent on a later service date than its order, from a bag two outings take: on the dispense’s outing', async () => {
    const api: Api = await setUp(1002);
    const now = await api.dbNow();
    // Given yesterday evening (only yesterday's window holds it), removed now (only today's holds it,
    // unless it is still yesterday's window's morning).
    const o = await api.placeOrder(api.person('ana1'), { loc: api.bag, deviceTime: api.M - 4 * HOUR, named: null });
    await api.voidStep(api.person('ana1'), o, now);
    await api.check('void');
    const moves = api.moves.filter((m) => m.orderId === o.id);
    expect(moves.map((m) => [m.reason, m.outingId])).toEqual([
      ['dispense', api.bagOutings.yesterday],
      ['void', api.bagOutings.yesterday],
    ]);
    await api.settle();
  }, 600_000);

  it('a held void accepted later, absorbed by a count between: on the dispense’s outing, its count_absorbed found at its hold', async () => {
    const api: Api = await setUp(1003);
    const now = await api.dbNow();
    const o = await api.placeOrder(api.person('ana1'), { loc: api.bag, deviceTime: api.M - 14 * HOUR, named: api.bagOutings.yesterday });
    const item = await api.voidStep(api.person('rae'), o, Math.min(api.M + 1 * HOUR, now));
    await api.countStep(api.bag);
    await api.decideItem(api.pending.find((p) => p.item === item)!, 'accept');
    await api.check('void accepted');
    const moves = api.moves.filter((m) => m.orderId === o.id);
    expect(moves.map((m) => [m.reason, m.outingId, m.absorbed])).toEqual([
      ['dispense', api.bagOutings.yesterday, false],
      ['void', api.bagOutings.yesterday, true],
    ]);
    await api.settle();
  }, 600_000);

  it('a void held behind its order’s held create: on the dispense’s outing once both are accepted', async () => {
    const api: Api = await setUp(1004);
    const now = await api.dbNow();
    await api.setRae(true);
    const o = await api.placeOrder(api.person('rae'), { loc: api.bag, deviceTime: api.M - 4 * HOUR, named: null });
    await api.setRae(false);
    const voidItem = await api.voidStep(api.person('rae'), o, now);
    await api.check('both held');
    const create = api.pending.find((p) => p.kind === 'order' && p.order === o)!;
    await api.decideItem(create, 'accept');
    await api.decideItem(api.pending.find((p) => p.item === voidItem)!, 'accept');
    await api.check('both accepted');
    const moves = api.moves.filter((m) => m.orderId === o.id);
    expect(moves.map((m) => [m.reason, m.outingId])).toEqual([
      ['dispense', api.bagOutings.yesterday],
      ['void', api.bagOutings.yesterday],
    ]);
    await api.settle();
  }, 600_000);
});

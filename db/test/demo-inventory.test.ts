import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { installPresets, lockTeam, takeRevision } from '@sineobex/forms';
import { installTeamPresets } from '@sineobex/presets';
import type { Sql, TransactionSql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// The API's own rules and reads: the seed writes the demo team's stock as the inventory routes
// write it, and these tests hold every row to the rules those routes apply and to what their reads
// make of it, rather than to a second copy of them.
import { TeamScope } from '../../services/api/src/auth/context.ts';
import { CREDENTIALS, isPermission, type Credential } from '../../services/api/src/auth/permissions.ts';
import { createDatabase, createSql, type Database } from '../../services/api/src/db/database.ts';
import { listAlerts } from '../../services/api/src/inventory/alerts.ts';
import { recordCount } from '../../services/api/src/inventory/counts.ts';
import { fieldBundle } from '../../services/api/src/inventory/field-bundle.ts';
import {
  inventorySettings,
  listLocations,
  minimumOf,
  setBagOwner,
  teamBags,
  type TeamBag,
} from '../../services/api/src/inventory/locations.ts';
import {
  createOuting,
  endOuting,
  listOutings,
  OUTING_MEMBERS_MAX,
} from '../../services/api/src/inventory/outings.ts';
import { locationStock, supplyLog } from '../../services/api/src/inventory/reads.ts';
import { alertEffect, countDelta, outingOf, outingUnderway } from '../../services/api/src/inventory/rules.ts';
import { silentLogger } from '../../services/api/src/lib/log.ts';
import type { Deps } from '../../services/api/src/types.ts';
import { demoVisitId } from '../seed/demo-encounters.ts';
import {
  DEMO_BAG_ID,
  DEMO_BAG_OWNER,
  DEMO_OUTING,
  DEMO_SET_UP,
  DEMO_SET_UP_ACT_ID,
  demoMovementId,
  demoOutingId,
  seedDemoInventory,
} from '../seed/demo-inventory.ts';
import { NEIGHBOUR_TEAM_ID } from '../seed/demo-patients.ts';
import { demoPresetId, seedDemoPresets } from '../seed/demo-presets.ts';
import { DEMO_STAFF, DEMO_TEAM_ID, SEED_AUTHOR, seed } from '../seed/seed.ts';
import { migrate, setEnvironment } from '../src/migrate.ts';
import { createScratchDatabase, type ScratchDatabase } from '../src/testing.ts';
import { addMember, makeTeam, makeUser } from './helpers.ts';

// The demo team's stock in the seed (phase 6 design 4.1, 4.2, card I2-seed; 9, "demo additions
// start Demo:"): its bag set up, given an owner and taken out on a past outing. Made-up teams,
// people and stock only.

interface Movement {
  id: string;
  locationId: string;
  itemId: string;
  quantity: number;
  reason: string;
  orderId: string | null;
  absorbsMovementId: string | null;
  pairId: string | null;
  counted: number | null;
  note: string | null;
  actId: string | null;
  outingId: string | null;
  effectiveAt: Date;
  recordedBy: string;
  clockVerified: boolean;
  deviceId: string | null;
  changeId: string | null;
  receivedAt: Date;
  createdAt: Date;
}

const movementsOf = (sql: Sql, teamId: string) => sql<Movement[]>`
  select id, location_id as "locationId", item_id as "itemId", quantity, reason, order_id as "orderId",
         absorbs_movement_id as "absorbsMovementId", pair_id as "pairId", counted, note, act_id as "actId",
         outing_id as "outingId", effective_at as "effectiveAt", recorded_by as "recordedBy",
         clock_verified as "clockVerified", device_id as "deviceId", change_id as "changeId",
         received_at as "receivedAt", created_at as "createdAt"
  from sineobex.stock_movements where team_id = ${teamId} order by id`;

/** Every stock row of a team and every audit event of its chain, as JSON, so states compare whole. */
async function footprintOf(sql: Sql, teamId: string) {
  const rows = (table: string) =>
    sql<{ row: unknown }[]>`select to_jsonb(t) as row from ${sql(`sineobex.${table}`)} t
                            where team_id = ${teamId} order by to_jsonb(t)::text`;
  return {
    locations: await rows('stock_locations'),
    movements: await rows('stock_movements'),
    balances: await rows('stock_balances'),
    alerts: await rows('stock_alerts'),
    outings: await rows('bag_outings'),
    members: await rows('bag_outing_members'),
    bags: await rows('bag_outing_bags'),
    audit: await rows('audit_events'),
  };
}
const NOTHING = {
  locations: [],
  movements: [],
  balances: [],
  alerts: [],
  outings: [],
  members: [],
  bags: [],
  audit: [],
};

/** Each set-up line's item in [teamId]: the demo item by its ID, a platform item by its origin key. */
async function lineItems(sql: Sql, teamId: string): Promise<Map<number, string>> {
  const rows = await sql<{ id: string; originKey: string | null }[]>`
    select id, origin_key as "originKey" from sineobex.team_presets where team_id = ${teamId} and kind = 'item'`;
  return new Map(
    DEMO_SET_UP.lines.map((l) => [
      l.n,
      rows.find((r) =>
        'demo' in l.item ? r.id === demoPresetId(l.item.demo) : r.originKey === l.item.platform,
      )!.id,
    ]),
  );
}

const userIdOf = async (sql: Sql, email: string) =>
  (await sql<{ id: string }[]>`select id from sineobex.users where email = ${email}`)[0]!.id;
const nameOf = (email: string) => DEMO_STAFF.find((s) => s.email === email)!.name;

/** The API's dependencies its handlers read here: its database, and its clock, stopped at [now]. */
const depsOf = (api: Database, now: string): Deps => ({
  config: {} as Deps['config'],
  db: api,
  verifier: { verify: () => Promise.reject(new Error('no token is verified here')) },
  identityAdmin: {} as Deps['identityAdmin'],
  log: silentLogger,
  now: () => new Date(now),
});

interface Reader {
  userId: string;
  email: string;
  displayName: string;
  membershipId: string;
  credential: string;
  credentialFields: Record<string, string>;
  roleId: string;
  roleKey: string;
  roleName: string;
  permissions: string[];
  teamName: string;
  teamSettings: Record<string, unknown>;
}

/** A request's scope for [reader] in [teamId], built as teamScope builds one, signed in at [now]. */
function scopeOf(api: Database, teamId: string, reader: Reader, now: string): TeamScope {
  const at = new Date(now);
  return new TeamScope(
    depsOf(api, now),
    {
      userId: reader.userId,
      email: reader.email,
      displayName: reader.displayName,
      isOwner: false,
      token: {
        issuer: 'https://idp.test',
        subject: reader.email,
        email: reader.email,
        emailVerified: true,
        aal: 'aal2',
        sessionId: null,
        authTime: at,
        expiresAt: new Date(at.getTime() + 3_600_000),
      },
    },
    {
      teamId,
      teamName: reader.teamName,
      teamSettings: reader.teamSettings,
      membershipId: reader.membershipId,
      roleId: reader.roleId,
      roleKey: reader.roleKey,
      roleName: reader.roleName,
      permissions: new Set(reader.permissions.filter(isPermission)),
      credential: (CREDENTIALS as readonly string[]).includes(reader.credential)
        ? (reader.credential as Credential)
        : 'none',
      credentialFields: reader.credentialFields,
    },
    { requestId: 'demo-inventory-test', ip: null, deviceId: null },
  );
}

/** The active member [email] of [teamId] as a request reads them: their role's keys as they are now. */
async function memberOf(owner: Sql, teamId: string, email: string): Promise<Reader> {
  const [m] = await owner<Reader[]>`
    select u.id as "userId", u.email, u.display_name as "displayName", m.id as "membershipId",
           m.credential, m.credential_fields as "credentialFields", r.id as "roleId", r.key as "roleKey",
           r.name as "roleName", r.permissions, t.name as "teamName", t.settings as "teamSettings"
    from sineobex.team_memberships m
    join sineobex.users u on u.id = m.user_id
    join sineobex.roles r on r.id = m.role_id
    join sineobex.teams t on t.id = m.team_id
    where m.team_id = ${teamId} and u.email = ${email} and m.status = 'active'`;
  if (!m) throw new Error('no active member of the team by that email');
  return m;
}

/** A request's answer, or what it threw: compared as an answer, a throw fails as an assertion. */
const settled = (run: Promise<unknown>) => run.catch((e: unknown) => e);

/** A request's refusal, by its status and code (lib/errors.ts ApiError). */
const refusalOf = (run: Promise<unknown>) =>
  run.then(
    () => null,
    (e: unknown) => ({ status: (e as { status?: number }).status, code: (e as { code?: string }).code }),
  );

describe('the demo team’s stock in the seed', () => {
  let db: ScratchDatabase;
  let api: Database;
  let firstLog: string[];
  let secondLog: string[];
  let afterFirst: Awaited<ReturnType<typeof footprintOf>>;
  let afterSecond: Awaited<ReturnType<typeof footprintOf>>;
  let movements: Movement[];
  let items: Map<number, string>;
  let bag: TeamBag;
  const ids = new Map<string, string>();
  const scopeAs = async (email: string, now: string) =>
    scopeOf(api, DEMO_TEAM_ID, await memberOf(db.owner, DEMO_TEAM_ID, email), now);
  /** The set-up's count as its form sends it to the counts route. */
  const setUpForm = (id: string) => ({
    id,
    locationId: DEMO_BAG_ID,
    kind: 'setup' as const,
    lines: DEMO_SET_UP.lines.map((l) => ({ itemId: items.get(l.n)!, counted: l.counted })),
  });
  /** The outing as its form sends it to the outings route. */
  const outingForm = () => ({
    id: demoOutingId(DEMO_OUTING.n),
    serviceDate: DEMO_OUTING.serviceDate,
    leadUserId: ids.get(DEMO_OUTING.lead)!,
    memberIds: DEMO_OUTING.members.map((m) => ids.get(m)!),
    name: DEMO_OUTING.name,
    bagIds: [DEMO_BAG_ID],
  });
  const person = (email: string) => ({ userId: ids.get(email)!, displayName: nameOf(email) });
  // Weeks after the outing, when no outing of the team is near.
  const LATER = '2026-11-20T18:00:00Z';

  beforeAll(async () => {
    db = await createScratchDatabase();
    const sql = createSql(db.appUrl, { max: 2 });
    api = createDatabase(sql);
    firstLog = [];
    await seed(db.owner, { log: (line) => firstLog.push(line) });
    afterFirst = await footprintOf(db.owner, DEMO_TEAM_ID);
    secondLog = [];
    await seed(db.owner, { log: (line) => secondLog.push(line) });
    afterSecond = await footprintOf(db.owner, DEMO_TEAM_ID);
    movements = await movementsOf(db.owner, DEMO_TEAM_ID);
    items = await lineItems(db.owner, DEMO_TEAM_ID);
    for (const s of DEMO_STAFF) ids.set(s.email, await userIdOf(db.owner, s.email));
    const bags = await api.tx({ teamId: DEMO_TEAM_ID, userId: ids.get('admin@example.com')! }, (tx) =>
      teamBags(tx, DEMO_TEAM_ID),
    );
    bag = bags.get(DEMO_BAG_ID)!;
  });
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it('sets the demo bag up with each item it lists, one act of the counts route, as it writes one', () => {
    expect(bag.state).toBe('active');
    expect(movements.map((m) => m.id)).toEqual(DEMO_SET_UP.lines.map((l) => demoMovementId(l.n)).sort());
    expect(new Set(movements.map((m) => m.itemId))).toEqual(new Set(bag.minimums.map((m) => m.itemId)));
    for (const line of DEMO_SET_UP.lines) {
      const m = movements.find((r) => r.id === demoMovementId(line.n))!;
      expect(m, `line ${line.n}`).toMatchObject({
        locationId: DEMO_BAG_ID,
        itemId: items.get(line.n),
        reason: 'setup_count',
        counted: line.counted,
        // The bag never moved before its set-up, so each line's balance before was 0.
        quantity: countDelta({ counted: line.counted, current: 0 }),
        actId: DEMO_SET_UP_ACT_ID,
        orderId: null,
        absorbsMovementId: null,
        pairId: null,
        note: null,
        recordedBy: ids.get(DEMO_SET_UP.by),
        // An online act's: dated by its receipt, its clock the server's, no phone or change named.
        clockVerified: true,
        deviceId: null,
        changeId: null,
      });
      expect(m.effectiveAt).toEqual(new Date(DEMO_SET_UP.at));
      expect(m.receivedAt).toEqual(m.effectiveAt);
      expect(m.createdAt).toEqual(m.receivedAt);
    }
  });

  it('is the counts route’s own act: its counter’s form sent again is answered and writes nothing, anyone else’s is refused', async () => {
    const before = await footprintOf(db.owner, DEMO_TEAM_ID);
    const logistics = await scopeAs(DEMO_SET_UP.by, LATER);
    expect(await settled(recordCount(logistics, setUpForm(DEMO_SET_UP_ACT_ID)))).toEqual({
      balances: DEMO_SET_UP.lines.map((l) => ({
        locationId: DEMO_BAG_ID,
        itemId: items.get(l.n),
        quantity: l.counted,
      })),
    });
    // The same form from another person is not the counter's act; a new one finds the bag set up.
    const admin = await scopeAs('admin@example.com', LATER);
    expect(await refusalOf(recordCount(admin, setUpForm(DEMO_SET_UP_ACT_ID)))).toEqual({
      status: 409,
      code: 'id_taken',
    });
    expect(await refusalOf(recordCount(logistics, setUpForm(randomUUID())))).toEqual({
      status: 409,
      code: 'already_set_up',
    });
    expect(await footprintOf(db.owner, DEMO_TEAM_ID)).toEqual(before);
  });

  it('keeps each balance the sum of its movements, the item carried, and the stock the bag’s alone', async () => {
    const balances = await db.owner<
      { locationId: string; itemId: string; quantity: number; carried: boolean; sum: number }[]
    >`
      select b.location_id as "locationId", b.item_id as "itemId", b.quantity, b.carried,
             (select sum(m.quantity)::int from sineobex.stock_movements m
              where m.team_id = b.team_id and m.location_id = b.location_id and m.item_id = b.item_id) as sum
      from sineobex.stock_balances b where b.team_id = ${DEMO_TEAM_ID} order by b.item_id`;
    expect(balances).toHaveLength(DEMO_SET_UP.lines.length);
    for (const line of DEMO_SET_UP.lines) {
      const b = balances.find((r) => r.itemId === items.get(line.n))!;
      expect(b, `line ${line.n}`).toEqual({
        locationId: DEMO_BAG_ID,
        itemId: items.get(line.n),
        quantity: line.counted,
        carried: true,
        sum: line.counted,
      });
    }
    const stock = await locationStock(await scopeAs('admin@example.com', LATER), DEMO_BAG_ID);
    expect(stock.location).toEqual({
      id: DEMO_BAG_ID,
      kind: 'bag',
      bagId: DEMO_BAG_ID,
      name: bag.name,
      state: 'active',
      owner: person(DEMO_BAG_OWNER),
      setUp: true,
      recountDue: false,
      itemCount: DEMO_SET_UP.lines.length,
      openAlerts: 0,
    });
    expect(stock.items).toHaveLength(DEMO_SET_UP.lines.length);
    for (const line of DEMO_SET_UP.lines)
      expect(
        stock.items.find((i) => i.itemId === items.get(line.n)),
        `line ${line.n}`,
      ).toMatchObject({ balance: line.counted, carried: true, minimum: null, alerts: [] });
  });

  it('opens no stock alert, by alertEffect, whether the team’s minimums are off, as seeded, or turned on', async () => {
    expect(afterFirst.alerts).toEqual([]);
    const settings = await api.tx({ teamId: DEMO_TEAM_ID, userId: ids.get('admin@example.com')! }, (tx) =>
      inventorySettings(tx, DEMO_TEAM_ID),
    );
    expect(settings.bagMinimumsOn).toBe(false);
    for (const line of DEMO_SET_UP.lines) {
      const itemId = items.get(line.n)!;
      const off = minimumOf(settings, bag, itemId);
      const on = minimumOf({ ...settings, bagMinimumsOn: true }, bag, itemId);
      expect(off).toBeNull();
      // The bag lists a minimum for every line, and the count leaves the line above it.
      expect(on, `line ${line.n}`).not.toBeNull();
      for (const minimum of [off, on])
        expect(alertEffect({ openKinds: [], after: line.counted, minimum }), `line ${line.n}`).toEqual({
          open: [],
          close: [],
        });
    }
    expect(await listAlerts(await scopeAs('admin@example.com', LATER), 'portal')).toEqual({
      onRun: false,
      alerts: [],
    });
  });

  it('gives the bag its owner as the owner route leaves it: the same owner given again writes nothing', async () => {
    const [location] = await db.owner<
      { kind: string; bagId: string; ownerUserId: string | null; createdAt: Date }[]
    >`
      select kind, bag_id as "bagId", owner_user_id as "ownerUserId", created_at as "createdAt"
      from sineobex.stock_locations where team_id = ${DEMO_TEAM_ID} and id = ${DEMO_BAG_ID}`;
    // Made by its first movement, in its transaction (4.1).
    expect(location).toEqual({
      kind: 'bag',
      bagId: DEMO_BAG_ID,
      ownerUserId: ids.get(DEMO_BAG_OWNER),
      createdAt: new Date(DEMO_SET_UP.at),
    });
    const before = await footprintOf(db.owner, DEMO_TEAM_ID);
    const admin = await scopeAs('admin@example.com', LATER);
    const given = await setBagOwner(admin, DEMO_BAG_ID, {
      id: randomUUID(),
      ownerUserId: ids.get(DEMO_BAG_OWNER)!,
    });
    expect(given.owner).toEqual(person(DEMO_BAG_OWNER));
    expect(await footprintOf(db.owner, DEMO_TEAM_ID)).toEqual(before);
    const { locations } = await listLocations(admin);
    expect(locations).toEqual([
      {
        id: null,
        kind: 'team_stock',
        bagId: null,
        name: null,
        state: null,
        owner: null,
        setUp: false,
        recountDue: false,
        itemCount: 0,
        openAlerts: 0,
      },
      given,
    ]);
  });

  it('takes the bag out on a past evening’s outing of three, its lead among them, as the outings route makes one and its lead ends it', async () => {
    const admin = await scopeAs('admin@example.com', LATER);
    const { outings } = await listOutings(admin, DEMO_OUTING.serviceDate);
    const outing = {
      id: demoOutingId(DEMO_OUTING.n),
      serviceDate: DEMO_OUTING.serviceDate,
      name: DEMO_OUTING.name,
      lead: person(DEMO_OUTING.lead),
      // A–Z by name, as the route lists them.
      members: ['resident@example.com', 'clinician@example.com', 'logistics@example.com'].map(person),
      bags: [{ bagId: DEMO_BAG_ID, name: bag.name, state: 'active' }],
      endedAt: new Date(DEMO_OUTING.endedAt).toISOString(),
      endedBy: person(DEMO_OUTING.lead),
    };
    expect(outings).toEqual([outing]);
    expect(DEMO_OUTING.members.length).toBeLessThanOrEqual(OUTING_MEMBERS_MAX);
    // Each who goes out may go on runs (member_not_field).
    for (const email of DEMO_OUTING.members)
      expect((await memberOf(db.owner, DEMO_TEAM_ID, email)).permissions, email).toContain('routes.view');
    // Ended while under way: before its window closed, with its bags back.
    expect(
      outingUnderway({ serviceDate: DEMO_OUTING.serviceDate, endedAt: null, at: DEMO_OUTING.endedAt }),
    ).toBe(true);

    const before = await footprintOf(db.owner, DEMO_TEAM_ID);
    const logistics = await scopeAs('logistics@example.com', LATER);
    // Its form sent again is answered with it; another form under its ID is refused.
    expect(await settled(createOuting(logistics, outingForm()))).toEqual(outing);
    expect(await refusalOf(createOuting(logistics, { ...outingForm(), name: null }))).toEqual({
      status: 409,
      code: 'id_taken',
    });
    // Its lead ended it, so their end sent again is answered; anyone else's finds it ended.
    const lead = await scopeAs(DEMO_OUTING.lead, LATER);
    expect(await settled(endOuting(lead, outing.id, '/v1/inventory/outings/{id}/end'))).toEqual(outing);
    expect(await refusalOf(endOuting(logistics, outing.id, '/v1/inventory/outings/{id}/end'))).toEqual({
      status: 409,
      code: 'already_ended',
    });
    expect(await footprintOf(db.owner, DEMO_TEAM_ID)).toEqual(before);
  });

  it('puts the set-up on no outing and the demo wound visit on the outing, as outingOf reads their times', async () => {
    // The outing as its window reads it (outingUnderway): its day and its end.
    const outing = {
      id: demoOutingId(DEMO_OUTING.n),
      serviceDate: DEMO_OUTING.serviceDate,
      endedAt: DEMO_OUTING.endedAt,
    };
    for (const m of movements) {
      expect(outingOf({ at: m.effectiveAt, named: null, outings: [outing] }), m.id).toBeNull();
      expect(m.outingId, m.id).toBeNull();
    }
    const [visit] = await db.owner<{ startedAt: Date; authorUserId: string }[]>`
      select started_at as "startedAt", author_user_id as "authorUserId" from sineobex.encounters
      where team_id = ${DEMO_TEAM_ID} and id = ${demoVisitId(3)}`;
    expect(outingOf({ at: visit!.startedAt, named: null, outings: [outing] })).toBe(outing.id);
    expect(DEMO_OUTING.members.map((m) => ids.get(m))).toContain(visit!.authorUserId);
  });

  it('shows in the supply log as its counter’s set-up, on no visit, and the read logs nothing', async () => {
    const before = await footprintOf(db.owner, DEMO_TEAM_ID);
    const log = await supplyLog(await scopeAs('admin@example.com', LATER), { locationId: DEMO_BAG_ID });
    expect(log.nextTo).toBeNull();
    expect(log.lines.map((l) => l.id).sort()).toEqual(movements.map((m) => m.id));
    for (const line of DEMO_SET_UP.lines) {
      const shown = log.lines.find((l) => l.id === demoMovementId(line.n))!;
      expect(shown, `line ${line.n}`).toMatchObject({
        day: DEMO_SET_UP.at.slice(0, 10),
        at: new Date(DEMO_SET_UP.at).toISOString(),
        reason: 'setup_count',
        quantity: line.counted,
        counted: line.counted,
        note: null,
        location: { id: DEMO_BAG_ID, kind: 'bag', bagId: DEMO_BAG_ID, name: bag.name },
        user: person(DEMO_SET_UP.by),
        encounterId: null,
        orderId: null,
        hidden: false,
      });
      expect(shown.item.id).toBe(items.get(line.n));
    }
    expect(await footprintOf(db.owner, DEMO_TEAM_ID)).toEqual(before);
  });

  it('gives the bag to its owner’s phone on a day no outing takes it, and to its outing’s people on its day', async () => {
    const listed = DEMO_SET_UP.lines
      .map((l) => ({ itemId: items.get(l.n)!, inStock: true }))
      .sort((a, b) => (a.itemId < b.itemId ? -1 : 1));
    const inBundle = { bagId: DEMO_BAG_ID, name: bag.name, state: 'active', items: listed };
    expect(await fieldBundle(await scopeAs(DEMO_BAG_OWNER, LATER))).toEqual({
      serverDate: LATER.slice(0, 10),
      outings: [],
      ownBagIds: [DEMO_BAG_ID],
      bags: [inBundle],
    });
    expect(await fieldBundle(await scopeAs('clinician@example.com', LATER))).toEqual({
      serverDate: LATER.slice(0, 10),
      outings: [],
      ownBagIds: [],
      bags: [],
    });
    // On the evening of the outing, at the demo wound visit: on a run, with the bag, no alert waiting.
    const onRun = '2026-10-24T22:00:00Z';
    const there = await fieldBundle(await scopeAs('clinician@example.com', onRun));
    expect(there.outings.map((o) => o.id)).toEqual([demoOutingId(DEMO_OUTING.n)]);
    expect(there.ownBagIds).toEqual([]);
    expect(there.bags).toEqual([inBundle]);
    expect(await listAlerts(await scopeAs('clinician@example.com', onRun), 'phone')).toEqual({
      onRun: true,
      alerts: [],
    });
    // Once its lead ended it, no one is on it.
    expect(await listAlerts(await scopeAs('clinician@example.com', '2026-10-25T04:00:00Z'), 'phone')).toEqual(
      {
        onRun: false,
        alerts: [],
      },
    );
  });

  it('audits none of it: the seed is not anyone’s act', async () => {
    const audited = await db.owner<{ n: number }[]>`
      select count(*)::int as n from sineobex.audit_events
      where team_id = ${DEMO_TEAM_ID}
        and (action like 'inventory.%' or entity in ('stock_location', 'stock_movement', 'stock_alert', 'bag_outing')
             or entity_id in ${db.owner([DEMO_BAG_ID, demoOutingId(DEMO_OUTING.n), ...movements.map((m) => m.id)])})`;
    expect(audited).toEqual([{ n: 0 }]);
  });

  it('writes nothing on a second run, and says what each run wrote', () => {
    expect(movements).toHaveLength(DEMO_SET_UP.lines.length);
    expect(afterSecond).toEqual(afterFirst);
    expect(firstLog).toContain(`  ${DEMO_SET_UP.lines.length} made-up stock movement(s), 1 outing(s)`);
    expect(secondLog).toContain('  0 made-up stock movement(s), 0 outing(s)');
  });

  it('gives the neighbouring team none of it', async () => {
    // Its chain is its own seed's, which this card does not write.
    const neighbour = await footprintOf(db.owner, NEIGHBOUR_TEAM_ID);
    expect({ ...neighbour, audit: [] }).toEqual(NOTHING);
  });

  it('holds made-up text only, as the PHI guard reads a fixture', async () => {
    const guard = fileURLToPath(new URL('../../tools/phi-guard-rules.mjs', import.meta.url));
    const { scanFixture } = (await import(/* @vite-ignore */ guard)) as {
      scanFixture: (path: string, text: string) => string[];
    };
    const [stored] = await db.owner<{ name: string }[]>`
      select name from sineobex.bag_outings where team_id = ${DEMO_TEAM_ID} and id = ${demoOutingId(DEMO_OUTING.n)}`;
    expect(stored!.name).toBe(DEMO_OUTING.name);
    expect(stored!.name).toMatch(/^Demo: /);
    expect(scanFixture('db/seed/demo-inventory.ts', stored!.name)).toEqual([]);
    // The only other text a movement holds is a correction's reason, and a set-up has none.
    expect(movements.map((m) => m.note)).toEqual(movements.map(() => null));
  });
});

// The preview has no seeded staff (people are invited through the portal): the seed's own author,
// who made the demo bag, counts it there, and no one owns it or takes it out.
describe('the demo stock in the preview', () => {
  it('is set up there too, by the seed’s own author, who is no member, with no owner and no outing, and once', async () => {
    const preview = await createScratchDatabase({ migrate: false });
    try {
      await migrate(preview.owner);
      await setEnvironment(preview.owner, 'preview');
      const firstLog: string[] = [];
      await seed(preview.owner, { log: (line) => firstLog.push(line) });
      const first = await footprintOf(preview.owner, DEMO_TEAM_ID);
      const secondLog: string[] = [];
      await seed(preview.owner, { log: (line) => secondLog.push(line) });
      expect(await footprintOf(preview.owner, DEMO_TEAM_ID)).toEqual(first);
      expect(firstLog).toContain(`  ${DEMO_SET_UP.lines.length} made-up stock movement(s), 0 outing(s)`);
      expect(secondLog).toContain('  0 made-up stock movement(s), 0 outing(s)');

      const author = await userIdOf(preview.owner, SEED_AUTHOR.email);
      const memberships = await preview.owner<{ n: number }[]>`
        select count(*)::int as n from sineobex.team_memberships where user_id = ${author}`;
      expect(memberships).toEqual([{ n: 0 }]);
      const items = await lineItems(preview.owner, DEMO_TEAM_ID);
      const there = await movementsOf(preview.owner, DEMO_TEAM_ID);
      expect(
        there.map((m) => [m.id, m.itemId, m.reason, m.quantity, m.counted, m.actId, m.recordedBy]),
      ).toEqual(
        [...DEMO_SET_UP.lines]
          .sort((a, b) => (demoMovementId(a.n) < demoMovementId(b.n) ? -1 : 1))
          .map((l) => [
            demoMovementId(l.n),
            items.get(l.n),
            'setup_count',
            countDelta({ counted: l.counted, current: 0 }),
            l.counted,
            DEMO_SET_UP_ACT_ID,
            author,
          ]),
      );
      expect(first.outings).toEqual([]);
      expect(first.members).toEqual([]);
      expect(first.bags).toEqual([]);
      expect(first.alerts).toEqual([]);

      // As an invited member reads it, with the standard Healthcare Staff role.
      const [role] = await preview.owner<{ id: string; key: string; name: string; permissions: string[] }[]>`
        select id, key, name, permissions from sineobex.roles where team_id is null and key = 'healthcare_staff'`;
      const [team] = await preview.owner<{ name: string; settings: Record<string, unknown> }[]>`
        select name, settings from sineobex.teams where id = ${DEMO_TEAM_ID}`;
      const sql = createSql(preview.ownerUrl, { max: 1 });
      try {
        const reader = scopeOf(
          createDatabase(sql),
          DEMO_TEAM_ID,
          {
            userId: author,
            email: SEED_AUTHOR.email,
            displayName: SEED_AUTHOR.name,
            // No membership: the reads here name none.
            membershipId: randomUUID(),
            credential: 'none',
            credentialFields: {},
            roleId: role!.id,
            roleKey: role!.key,
            roleName: role!.name,
            permissions: role!.permissions,
            teamName: team!.name,
            teamSettings: team!.settings,
          },
          '2026-11-20T18:00:00Z',
        );
        const { locations } = await listLocations(reader);
        expect(locations.find((l) => l.id === DEMO_BAG_ID)).toMatchObject({
          owner: null,
          setUp: true,
          itemCount: DEMO_SET_UP.lines.length,
          openAlerts: 0,
        });
        const log = await supplyLog(reader, { locationId: DEMO_BAG_ID });
        expect(log.lines.map((l) => [l.id, l.user])).toEqual(
          expect.arrayContaining(
            DEMO_SET_UP.lines.map((l) => [
              demoMovementId(l.n),
              { userId: author, displayName: SEED_AUTHOR.name },
            ]),
          ),
        );
        expect(log.lines).toHaveLength(DEMO_SET_UP.lines.length);
      } finally {
        await sql.end();
      }
    } finally {
      await preview.drop();
    }
  });
});

// A team whose presets, people or settings would have a route refuse part of the stock, as people
// can leave a team after the seed's first run: the seed writes none of it and says why. The demo
// bag's ID is a preset's, its own across every team, so each database holds one team with it.

/** As the seed runs: one transaction at the platform's scope. */
const asPlatform = <T>(sql: Sql, run: (tx: TransactionSql) => Promise<T>) =>
  sql.begin(async (tx) => {
    await tx`select set_config('app.scope', 'platform', true)`;
    return run(tx);
  }) as Promise<T>;

/**
 * A team as the seed finds the demo team: the platform's note types and presets, the demo presets
 * by [author], and the three people the stock names, each in the standard role [roles] gives them.
 */
async function demoLikeTeam(
  sql: Sql,
  name: string,
  author: string,
  roles: { logistics: string; clinician: string; resident: string },
): Promise<{ team: string; people: Map<string, string> }> {
  const team = await makeTeam(sql, name);
  await asPlatform(sql, async (tx) => {
    await installPresets(tx, team);
    await installTeamPresets(tx, team);
    await seedDemoPresets(tx, team, author);
  });
  const people = new Map<string, string>();
  for (const [who, role] of Object.entries(roles)) {
    const email = `${who}@example.com`;
    const id = await makeUser(sql, email);
    await addMember(sql, team, id, role);
    people.set(email, id);
  }
  return { team, people };
}

/** The current body of [teamId]'s preset [id]. */
const bodyOf = async (sql: Sql, teamId: string, id: string) =>
  (
    await sql<{ body: Record<string, unknown> }[]>`
      select v.body from sineobex.team_presets p
      join sineobex.team_preset_versions v
        on v.team_id = p.team_id and v.preset_id = p.id and v.version = p.current_version
      where p.team_id = ${teamId} and p.id = ${id}`
  )[0]!.body;
const settingsIdOf = async (sql: Sql, teamId: string) =>
  (
    await sql<{ id: string }[]>`
      select id from sineobex.team_presets where team_id = ${teamId} and kind = 'settings'`
  )[0]!.id;

// An admin's acts on a preset, as the routes write them: one revision each, and the act's event.
/** An edit: a team version, the head customized, its event. */
async function editAsTeam(
  sql: Sql,
  author: string,
  teamId: string,
  id: string,
  body: Record<string, unknown>,
) {
  await asPlatform(sql, async (tx) => {
    const revision = await takeRevision(tx, teamId);
    const [head] = await tx<{ version: number; name: string }[]>`
      update sineobex.team_presets set current_version = current_version + 1, customized = true,
        revision = ${revision}, updated_by = ${author}
      where team_id = ${teamId} and id = ${id} returning current_version as version, name`;
    await tx`
      insert into sineobex.team_preset_versions (team_id, preset_id, version, body, source, created_by)
      values (${teamId}, ${id}, ${head!.version}, ${tx.json(body as never)}, 'team', ${author})`;
    await tx`
      insert into sineobex.team_preset_events (team_id, preset_id, act, version, reason, created_by)
      values (${teamId}, ${id}, 'updated', ${head!.version}, 'Demo: the team changed it', ${author})`;
  });
}
/** A Remove (archived) or a Restore (active): its state, customized, its event. */
async function setStateAsTeam(
  sql: Sql,
  author: string,
  teamId: string,
  id: string,
  state: 'archived' | 'active',
) {
  await asPlatform(sql, async (tx) => {
    const revision = await takeRevision(tx, teamId);
    const [head] = await tx<{ version: number }[]>`
      update sineobex.team_presets set state = ${state}, customized = true, revision = ${revision},
        updated_by = ${author}
      where team_id = ${teamId} and id = ${id} returning current_version as version`;
    await tx`
      insert into sineobex.team_preset_events (team_id, preset_id, act, version, reason, created_by)
      values (${teamId}, ${id}, ${state === 'archived' ? 'archived' : 'restored'}, ${head!.version},
        'Demo: the team changed it', ${author})`;
  });
}
const setRole = (sql: Sql, teamId: string, userId: string, role: string) => sql`
  update sineobex.team_memberships set role_id = (select id from sineobex.roles where key = ${role} and team_id is null)
  where team_id = ${teamId} and user_id = ${userId}`;

/**
 * Whether a session of the database comes to wait on an advisory lock, the team lock, within five
 * seconds: an assertion, so a seed that never waits fails its test on it. With [insertInto], whether
 * one comes to wait within twenty, at an insert into that table, on a row another transaction wrote
 * and has not committed: a whole seed runs before it gets there.
 */
async function waitedForTheLock(sql: Sql, insertInto?: string): Promise<boolean> {
  for (let i = 0; i < (insertInto ? 2000 : 500); i++) {
    const [row] = await sql<{ n: number }[]>`
      select count(*)::int as n from pg_stat_activity
      where datname = current_database() and wait_event_type = 'Lock'
        and ${
          insertInto
            ? sql`wait_event = 'transactionid' and query ilike ${`%insert into ${insertInto} %`}`
            : sql`wait_event = 'advisory'`
        }`;
    if (row!.n > 0) return true;
    await new Promise((r) => setTimeout(r, 10));
  }
  return false;
}

describe('where the seed writes none of the stock', () => {
  let db: ScratchDatabase;
  let author: string;
  let team: string;
  let people: Map<string, string>;
  let settingsId: string;
  let settingsBody: Record<string, unknown>;
  let bagBody: { name: string; minimums: { itemId: string; min: number }[] };
  const stock = (teamId: string) => asPlatform(db.owner, (tx) => seedDemoInventory(tx, teamId, author));

  /** [id]'s body made [body] by an edit, unless it holds that body already. */
  async function holds(id: string, body: Record<string, unknown>) {
    const [same] = await db.owner<{ same: boolean }[]>`
      select v.body = ${db.owner.json(body as never)}::jsonb as same from sineobex.team_presets p
      join sineobex.team_preset_versions v
        on v.team_id = p.team_id and v.preset_id = p.id and v.version = p.current_version
      where p.team_id = ${team} and p.id = ${id}`;
    if (!same!.same) await editAsTeam(db.owner, author, team, id, body);
  }
  /**
   * The team as the seed would write all of it for: each person in their demo role, the settings
   * and the bag as installed but for minimums [on] or off, the bag active. Each case starts here and
   * takes one thing away, so each runs alone too.
   */
  async function ready(on = false) {
    await setRole(db.owner, team, people.get('logistics@example.com')!, 'logistics');
    await setRole(db.owner, team, people.get('clinician@example.com')!, 'healthcare_staff');
    await setRole(db.owner, team, people.get('resident@example.com')!, 'healthcare_staff');
    await holds(settingsId, { ...settingsBody, bagMinimumsOn: on });
    await holds(DEMO_BAG_ID, bagBody);
    const [bag] = await db.owner<{ state: string }[]>`
      select state from sineobex.team_presets where team_id = ${team} and id = ${DEMO_BAG_ID}`;
    if (bag!.state !== 'active') await setStateAsTeam(db.owner, author, team, DEMO_BAG_ID, 'active');
  }

  beforeAll(async () => {
    db = await createScratchDatabase();
    author = await makeUser(db.owner, 'demo-inventory-author@example.com');
    ({ team, people } = await demoLikeTeam(db.owner, 'Demo Inventory Team', author, {
      logistics: 'logistics',
      clinician: 'healthcare_staff',
      resident: 'healthcare_staff',
    }));
    settingsId = await settingsIdOf(db.owner, team);
    settingsBody = await bodyOf(db.owner, team, settingsId);
    bagBody = (await bodyOf(db.owner, team, DEMO_BAG_ID)) as typeof bagBody;
  });
  afterAll(async () => {
    await db.drop();
  });

  it('writes none where the team does not hold the demo bag', async () => {
    const other = await makeTeam(db.owner, 'Demo Inventory No Bag Team');
    await asPlatform(db.owner, async (tx) => {
      await installPresets(tx, other);
      await installTeamPresets(tx, other);
    });
    expect(await stock(other)).toEqual({
      movements: 0,
      outings: 0,
      skipped: 'the team does not hold the demo bag',
    });
    expect(await footprintOf(db.owner, other)).toEqual(NOTHING);
  });

  it('writes none where its counter may not count (inventory.manage), or one who goes out may not go on runs (member_not_field)', async () => {
    await ready();
    await setRole(db.owner, team, people.get('logistics@example.com')!, 'healthcare_staff');
    expect(await stock(team)).toEqual({
      movements: 0,
      outings: 0,
      skipped: 'the set-up’s counter may not count (inventory.manage)',
    });
    await ready();
    await setRole(db.owner, team, people.get('clinician@example.com')!, 'billing_data');
    expect(await stock(team)).toEqual({
      movements: 0,
      outings: 0,
      skipped: 'the outing would be refused (member_not_field)',
    });
    expect(await footprintOf(db.owner, team)).toEqual(NOTHING);
  });

  it('writes none where the team’s settings do not read as their kind, as the counts route fails on them', async () => {
    await ready();
    await holds(settingsId, { ...settingsBody, bagMinimumsOn: 'on' });
    expect(await stock(team)).toEqual({
      movements: 0,
      outings: 0,
      skipped: 'the team’s settings or the demo bag do not read as their kinds',
    });
    expect(await footprintOf(db.owner, team)).toEqual(NOTHING);
  });

  it('writes none where a line would open a stock alert by alertEffect, or the bag does not read as its kind while minimums count', async () => {
    await ready(true);
    const socks = DEMO_SET_UP.lines.find((l) => 'platform' in l.item && l.item.platform === 'item.socks')!;
    const socksId = (await lineItems(db.owner, team)).get(socks.n)!;
    const above = socks.counted + 1;
    expect(alertEffect({ openKinds: [], after: socks.counted, minimum: above }).open).toEqual([
      'below_minimum',
    ]);
    await holds(DEMO_BAG_ID, {
      ...bagBody,
      minimums: bagBody.minimums.map((m) => (m.itemId === socksId ? { ...m, min: above } : m)),
    });
    expect(await stock(team)).toEqual({
      movements: 0,
      outings: 0,
      skipped: 'a line of the set-up would open a stock alert',
    });
    await ready(true);
    await holds(DEMO_BAG_ID, { ...bagBody, minimums: 'none' });
    expect(await stock(team)).toEqual({
      movements: 0,
      outings: 0,
      skipped: 'the team’s settings or the demo bag do not read as their kinds',
    });
    expect(await footprintOf(db.owner, team)).toEqual(NOTHING);
  });

  it('writes none where the demo bag is archived, as an outing refuses it (bag_archived)', async () => {
    await ready();
    await setStateAsTeam(db.owner, author, team, DEMO_BAG_ID, 'archived');
    expect(await stock(team)).toEqual({ movements: 0, outings: 0, skipped: 'the demo bag is archived' });
    expect(await footprintOf(db.owner, team)).toEqual(NOTHING);
  });

  // The location it waits on is never the seed's to write, so this case comes last.
  it('works only once it holds the team lock: it waits for a writer holding it, then leaves the bag that writer moved', async () => {
    await ready();
    const writer = await db.owner.reserve();
    let run: Promise<unknown> | undefined;
    try {
      await writer`begin`;
      await lockTeam(writer, team);
      // A bag's location as the routes make it on its first movement, owner or outing (4.1).
      await writer`
        insert into sineobex.stock_locations (id, team_id, kind, bag_id)
        values (${DEMO_BAG_ID}, ${team}, 'bag', ${DEMO_BAG_ID})`;
      // Its outcome is taken at once, so a failure while the writer holds the lock is heard.
      run = stock(team).then(
        (result) => result,
        (e: unknown) => e,
      );
      expect(await waitedForTheLock(db.owner)).toBe(true);
      await writer`commit`;
    } finally {
      await writer`rollback`.catch(() => null);
      writer.release();
    }
    // Had it read before the writer committed, it would have written the set-up, its owner and its
    // outing at a location that writer made.
    expect(await run).toEqual({
      movements: 0,
      outings: 0,
      skipped: 'the demo bag was moved, owned or taken out already',
    });
    const after = await footprintOf(db.owner, team);
    expect({ ...after, locations: [] }).toEqual(NOTHING);
    expect(after.locations).toHaveLength(1);
  });
});

// An outing's ID is its form's (POST /v1/inventory/outings takes it), so another team can hold the
// demo outing's, and the outings route would refuse it (id_taken). Review A's I2A-4: the seed's
// `on conflict (id) do nothing` dropped the outing without a word, and the run failed at its
// members' insert, on another table's key. Each case has a database of its own, since the demo
// outing's ID is one across every team.

/** What a run threw, by its code and the table and key it names; null where it ran through. */
const failureOf = (run: Promise<unknown>) =>
  run.then(
    () => null,
    (e: unknown) => {
      const err = e as { code?: string; table_name?: string; constraint_name?: string };
      return { code: err.code, table: err.table_name, constraint: err.constraint_name };
    },
  );

describe('where another team holds the demo outing’s ID', () => {
  /** The neighbouring team, there before the seed, with a lead of its own. */
  async function neighbourLead(db: ScratchDatabase): Promise<string> {
    const lead = await makeUser(db.owner, 'neighbour-lead@example.com');
    await db.owner`
      insert into sineobex.teams (id, name) values (${NEIGHBOUR_TEAM_ID}, 'Neighbouring Demo Team (made-up data)')`;
    return lead;
  }
  /** The neighbouring team's outing under the demo outing's ID, as its outings route would make it. */
  const theirOuting = (sql: Sql, lead: string) => sql`
    insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id, name)
    values (${demoOutingId(DEMO_OUTING.n)}, ${NEIGHBOUR_TEAM_ID}, '2026-10-01', ${lead}, 'Demo: their run')`;

  it('writes none of the stock where another team’s outing holds the ID, says why, and leaves that outing as it was', async () => {
    const db = await createScratchDatabase();
    try {
      await theirOuting(db.owner, await neighbourLead(db));
      const theirs = await footprintOf(db.owner, NEIGHBOUR_TEAM_ID);
      expect(theirs.outings).toHaveLength(1);
      const log: string[] = [];
      expect(await failureOf(seed(db.owner, { log: (line) => log.push(line) }))).toBeNull();
      expect(log).toContain('  no demo stock: the outing would be refused (id_taken)');
      // None of its stock, its outing or the outing's members and bag; nothing of it is audited.
      expect({ ...(await footprintOf(db.owner, DEMO_TEAM_ID)), audit: [] }).toEqual(NOTHING);
      expect({ ...(await footprintOf(db.owner, NEIGHBOUR_TEAM_ID)), audit: [] }).toEqual({
        ...theirs,
        audit: [],
      });
    } finally {
      await db.drop();
    }
  });

  it('fails at the outing’s own key where another team makes an outing with the ID while it runs', async () => {
    const db = await createScratchDatabase();
    const writer = await db.owner.reserve();
    try {
      const lead = await neighbourLead(db);
      // Their outing, written and not yet committed: the run's check finds the ID free, and its
      // insert of the outing waits on that row.
      await writer`begin`;
      await theirOuting(writer, lead);
      const run = failureOf(seed(db.owner, { log: () => {} }));
      expect(await waitedForTheLock(db.owner, 'sineobex.bag_outings')).toBe(true);
      await writer`commit`;
      // A plain insert's refusal at the outing's own key, which fails the run whole.
      expect(await run).toEqual({ code: '23505', table: 'bag_outings', constraint: 'bag_outings_pkey' });
      expect({ ...(await footprintOf(db.owner, DEMO_TEAM_ID)), audit: [] }).toEqual(NOTHING);
      const [held] = await db.owner<{ teamId: string }[]>`
        select team_id as "teamId" from sineobex.bag_outings where id = ${demoOutingId(DEMO_OUTING.n)}`;
      expect(held).toEqual({ teamId: NEIGHBOUR_TEAM_ID });
    } finally {
      await writer`rollback`.catch(() => null);
      writer.release();
      await db.drop();
    }
  });
});

describe('where the team counts bag minimums', () => {
  let db: ScratchDatabase;
  let api: Database;
  let author: string;
  let team: string;
  let people: Map<string, string>;
  let items: Map<number, string>;
  const stock = () => asPlatform(db.owner, (tx) => seedDemoInventory(tx, team, author));

  beforeAll(async () => {
    db = await createScratchDatabase();
    const sql = createSql(db.appUrl, { max: 2 });
    api = createDatabase(sql);
    author = await makeUser(db.owner, 'demo-inventory-author@example.com');
    ({ team, people } = await demoLikeTeam(db.owner, 'Demo Inventory Minimums Team', author, {
      logistics: 'logistics',
      clinician: 'healthcare_staff',
      resident: 'healthcare_staff',
    }));
    items = await lineItems(db.owner, team);
    // Minimums on, and every line's minimum the count itself: a line at its minimum is not under it.
    const settings = await settingsIdOf(db.owner, team);
    await editAsTeam(db.owner, author, team, settings, {
      ...(await bodyOf(db.owner, team, settings)),
      bagMinimumsOn: true,
    });
    await editAsTeam(db.owner, author, team, DEMO_BAG_ID, {
      ...(await bodyOf(db.owner, team, DEMO_BAG_ID)),
      minimums: DEMO_SET_UP.lines.map((l) => ({ itemId: items.get(l.n)!, min: l.counted })),
    });
  });
  afterAll(async () => {
    await api.close();
    await db.drop();
  });

  it('writes it once though two runs meet: the second waits for the first, then finds its count', async () => {
    const first = await db.owner.reserve();
    let second: Promise<unknown> | undefined;
    try {
      await first`begin`;
      await first`select set_config('app.scope', 'platform', true)`;
      expect(await seedDemoInventory(first as unknown as TransactionSql, team, author)).toEqual({
        movements: DEMO_SET_UP.lines.length,
        outings: 1,
      });
      second = stock().then(
        (result) => result,
        (e: unknown) => e,
      );
      expect(await waitedForTheLock(db.owner)).toBe(true);
      await first`commit`;
    } finally {
      await first`rollback`.catch(() => null);
      first.release();
    }
    expect(await second).toEqual({ movements: 0, outings: 0 });
    expect((await movementsOf(db.owner, team)).map((m) => m.id)).toEqual(
      DEMO_SET_UP.lines.map((l) => demoMovementId(l.n)).sort(),
    );
  });

  it('opens no alert at a line its count leaves at its minimum, as alertEffect and the API’s reads have it', async () => {
    // Written here when the case above did not run first; a second run writes nothing.
    expect((await stock()).skipped).toBeUndefined();
    expect((await movementsOf(db.owner, team)).map((m) => m.id)).toEqual(
      DEMO_SET_UP.lines.map((l) => demoMovementId(l.n)).sort(),
    );
    expect(await footprintOf(db.owner, team).then((f) => f.alerts)).toEqual([]);
    const logistics = scopeOf(
      api,
      team,
      await memberOf(db.owner, team, 'logistics@example.com'),
      '2026-11-20T18:00:00Z',
    );
    const held = await locationStock(logistics, DEMO_BAG_ID);
    for (const line of DEMO_SET_UP.lines) {
      const shown = held.items.find((i) => i.itemId === items.get(line.n))!;
      expect(shown, `line ${line.n}`).toMatchObject({
        balance: line.counted,
        minimum: line.counted,
        alerts: [],
      });
      expect(alertEffect({ openKinds: [], after: shown.balance, minimum: shown.minimum })).toEqual({
        open: [],
        close: [],
      });
    }
    expect(held.location).toMatchObject({ owner: { userId: people.get(DEMO_BAG_OWNER) }, openAlerts: 0 });
    expect(await listAlerts(logistics, 'portal')).toEqual({ onRun: false, alerts: [] });
  });
});

import { randomUUID } from 'node:crypto';
import { takeRevision } from '@sineobex/forms';
import type { Sql, TransactionSql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createScratchDatabase, type ScratchDatabase } from '../src/testing.ts';
import { asApp, makeTeam, makeUser, refusal } from './helpers.ts';

// 0029: an encounter's orders (phase 6 design 4.3, 6.1). An order is created once with its review
// flags and may be voided once, with a reason; nothing else about it ever changes, and nothing
// deletes it. A dispense or a void moves stock for an order of its own team. Made-up people, visits
// and items only.

/** A fixed morning, long before any receipt: no test reads the clock. */
const at = (minute: number) => new Date(Date.UTC(2025, 0, 6, 9, minute));

const CHECK = '23514';
const FOREIGN_KEY = '23503';
const NOT_NULL = '23502';
const DENIED = '42501';
type Row = Record<string, unknown>;

/** What the void writes: why, who and when, and its bookkeeping. */
const VOID_COLUMNS = ['void_reason', 'voided_by', 'voided_at', 'version', 'field_versions', 'field_meta'];
const JSON_COLUMNS = ['field_versions', 'field_meta'];

async function insertDevice(owner: Sql, team: string, user: string): Promise<string> {
  const id = randomUUID();
  await owner`insert into sineobex.devices (id, team_id, user_id, platform, app_version, public_key)
              values (${id}, ${team}, ${user}, 'other', 'test', ${'A'.repeat(43)})`;
  return id;
}

let presets = 0;
/** A preset head as the admin routes write one: under the revision its write takes. */
async function insertPreset(owner: Sql, team: string, kind: string): Promise<string> {
  const id = randomUUID();
  await owner.begin(async (tx) => {
    const revision = await takeRevision(tx, team);
    await tx`
      insert into sineobex.team_presets (id, team_id, kind, name, state, current_version, revision)
      values (${id}, ${team}, ${kind}, ${`Demo: ${kind} ${++presets}`}, 'active', 1, ${revision})`;
  });
  return id;
}

/** A visit with no patient: an order's patient is its visit's, and a visit may have none. */
async function insertVisit(owner: Sql, team: string, author: string): Promise<string> {
  const id = randomUUID();
  await owner`insert into sineobex.encounters (id, team_id, kind, author_user_id, started_at)
              values (${id}, ${team}, 'medical', ${author}, ${at(0)})`;
  return id;
}

async function insertNote(owner: Sql, team: string, visit: string, author: string): Promise<string> {
  const id = randomUUID();
  await owner`insert into sineobex.encounter_notes (id, team_id, encounter_id, note_type_key, author_user_id, data)
              values (${id}, ${team}, ${visit}, 'demo_note', ${author}, '{}')`;
  return id;
}

describe('0029 encounter orders', () => {
  let db: ScratchDatabase;
  let team: string;
  let otherTeam: string;
  let worker: string;
  let admin: string;
  let device: string;
  let otherDevice: string;
  let visit: string;
  let elsewhere: string;
  let item: string;
  let secondItem: string;
  let bag: string;
  let bundle: string;
  let map: string;
  let note: string;
  let noteElsewhere: string;
  let outing: string;
  const theirs: Record<string, string> = {};

  const as = <T>(teamId: string, run: (tx: TransactionSql) => Promise<T>) =>
    asApp(db.appUrl, { teamId, userId: worker }, run);
  const inTeam = <T>(run: (tx: TransactionSql) => Promise<T>) => as(team, run);

  // A whole order, as the sync rule writes one a phone made: one of an item.
  const order = (over: Row = {}): Row => ({
    id: randomUUID(),
    team_id: team,
    encounter_id: visit,
    item_id: item,
    item_version: 1,
    quantity: 1,
    location_id: null,
    outing_id: null,
    source: 'manual',
    ordered_at: at(0),
    author_user_id: worker,
    clock_verified: true,
    created_device_id: device,
    change_id: randomUUID(),
    ...over,
  });
  const values = (tx: Sql | TransactionSql, row: Row) => {
    const out: Row = { ...row };
    for (const c of JSON_COLUMNS) if (c in out && out[c] !== null) out[c] = tx.json(out[c] as never);
    return tx(out);
  };
  const insert = (over: Row = {}, teamId = team) => {
    const row = order(over);
    return {
      id: row.id as string,
      done: as(teamId, (tx) => tx`insert into sineobex.encounter_orders ${values(tx, row)}`),
    };
  };
  const omit = (row: Row, ...columns: string[]) =>
    Object.fromEntries(Object.entries(row).filter(([c]) => !columns.includes(c)));
  /** The refusal of one order that differs from a whole one by `over`. */
  const refused = (over: Row, teamId = team) => refusal(insert(over, teamId).done);
  const refusedAsOwner = (over: Row) =>
    refusal(db.owner`insert into sineobex.encounter_orders ${values(db.owner, order(over))}`);
  const made = async (over: Row = {}) => {
    const { id, done } = insert(over);
    expect(await refusal(done)).toBeNull();
    return id;
  };
  /** One update of one order, as the app role in the team or as the owner, whom no policy stops. */
  const update = (id: string, set: Row, { owner = false } = {}) =>
    refusal(
      owner
        ? db.owner`update sineobex.encounter_orders set ${values(db.owner, set)} where id = ${id}`
        : inTeam((tx) => tx`update sineobex.encounter_orders set ${values(tx, set)} where id = ${id}`),
    );
  const rowOf = async (id: string) =>
    (
      await db.owner<
        { row: Row }[]
      >`select to_jsonb(o) as row from sineobex.encounter_orders o where id = ${id}`
    )[0]!.row;
  /** The void as the sync write makes it (set_once, with bookkeeping), from the version it stands on. */
  const theVoid = (version: number, over: Row = {}): Row => ({
    void_reason: 'Demo: wrong bag',
    voided_by: worker,
    voided_at: at(30),
    field_versions: { voided: 1 },
    field_meta: { voided: { by: worker, at: at(30).toISOString(), changeId: randomUUID() } },
    version: version + 1,
    ...over,
  });

  beforeAll(async () => {
    db = await createScratchDatabase();
    team = await makeTeam(db.owner, 'Orders Team');
    otherTeam = await makeTeam(db.owner, 'Orders Other Team');
    worker = await makeUser(db.owner, 'orders-worker@example.com');
    admin = await makeUser(db.owner, 'orders-admin@example.com');
    device = await insertDevice(db.owner, team, worker);
    otherDevice = await insertDevice(db.owner, team, admin);
    visit = await insertVisit(db.owner, team, worker);
    elsewhere = await insertVisit(db.owner, team, worker);
    item = await insertPreset(db.owner, team, 'item');
    secondItem = await insertPreset(db.owner, team, 'item');
    bag = await insertPreset(db.owner, team, 'bag');
    bundle = await insertPreset(db.owner, team, 'bundle');
    map = await insertPreset(db.owner, team, 'field_supply_map');
    note = await insertNote(db.owner, team, visit, worker);
    noteElsewhere = await insertNote(db.owner, team, elsewhere, worker);
    outing = randomUUID();
    await db.owner`insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id)
                   values (${outing}, ${team}, '2031-05-14', ${worker})`;
    theirs.visit = await insertVisit(db.owner, otherTeam, worker);
    theirs.item = await insertPreset(db.owner, otherTeam, 'item');
    theirs.bag = await insertPreset(db.owner, otherTeam, 'bag');
    theirs.bundle = await insertPreset(db.owner, otherTeam, 'bundle');
    theirs.map = await insertPreset(db.owner, otherTeam, 'field_supply_map');
    theirs.note = await insertNote(db.owner, otherTeam, theirs.visit, worker);
    theirs.device = await insertDevice(db.owner, otherTeam, worker);
    theirs.outing = randomUUID();
    await db.owner`insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id)
                   values (${theirs.outing}, ${otherTeam}, '2031-05-14', ${worker})`;
  });
  afterAll(() => db.drop());

  it('takes an order from the app role and gives it back', async () => {
    const orderedAt = at(1);
    const id = await made({
      ordered_at: orderedAt,
      quantity: 2,
      location_id: bag,
      outing_id: outing,
      source: 'mapping',
      map_id: map,
      note_id: note,
      bundle_id: bundle,
      bundle_version: 3,
      lab_result: 'Negative',
      lot: 'Demo-L1',
      expiry: '2031-06-30',
      override_allergy_ids: [randomUUID()],
      override_reason: 'Demo: tolerated before',
      review_flags: ['allergy_unchecked'],
    });
    const [found] = await inTeam(
      (tx) => tx`
        select encounter_id, item_id, item_version, quantity, location_id, outing_id, source, bundle_id, bundle_version,
               map_id, note_id, lab_result, lot, expiry::text, cardinality(override_allergy_ids) as overrides,
               override_reason, review_flags, ordered_at, author_user_id, created_device_id
        from sineobex.encounter_orders where id = ${id}`,
    );
    expect(found).toEqual({
      encounter_id: visit,
      item_id: item,
      item_version: 1,
      quantity: 2,
      location_id: bag,
      outing_id: outing,
      source: 'mapping',
      bundle_id: bundle,
      bundle_version: 3,
      map_id: map,
      note_id: note,
      lab_result: 'Negative',
      lot: 'Demo-L1',
      expiry: '2031-06-30',
      overrides: 1,
      override_reason: 'Demo: tolerated before',
      review_flags: ['allergy_unchecked'],
      ordered_at: orderedAt,
      author_user_id: worker,
      created_device_id: device,
    });
  });

  it('holds its visit, item, quantity, bag and outing, where it came from, its result, lot and override, its flags, the void and the bookkeeping', async () => {
    const columns = await db.owner<{ name: string; type: string }[]>`
      select column_name as name, data_type as type from information_schema.columns
      where table_schema = 'sineobex' and table_name = 'encounter_orders' order by ordinal_position`;
    expect(columns.map((c) => `${c.name} ${c.type}`)).toEqual([
      'id uuid',
      'team_id uuid',
      'encounter_id uuid',
      'item_id uuid',
      'item_version integer',
      'quantity integer',
      'location_id uuid',
      'outing_id uuid',
      'source text',
      'bundle_id uuid',
      'bundle_version integer',
      'map_id uuid',
      'note_id uuid',
      'lab_result text',
      'lot text',
      'expiry date',
      'override_allergy_ids ARRAY',
      'override_reason text',
      'review_flags ARRAY',
      'void_reason text',
      'voided_by uuid',
      'voided_at timestamp with time zone',
      'ordered_at timestamp with time zone',
      'author_user_id uuid',
      'clock_verified boolean',
      'created_device_id uuid',
      'change_id uuid',
      'approved_by uuid',
      'version integer',
      'field_versions jsonb',
      'field_meta jsonb',
      'received_at timestamp with time zone',
      'updated_at timestamp with time zone',
      'created_at timestamp with time zone',
    ]);
  });

  it('fills in what a new order leaves out', async () => {
    const id = await made({ created_device_id: null, change_id: null });
    const [row] = await db.owner`
      select review_flags, void_reason, voided_by, voided_at, approved_by, field_versions, field_meta, version,
             extract(epoch from now() - received_at)::float8 as age, updated_at = received_at as untouched
      from sineobex.encounter_orders where id = ${id}`;
    const { age, ...rest } = row as { age: number };
    expect(rest).toEqual({
      review_flags: [],
      void_reason: null,
      voided_by: null,
      voided_at: null,
      approved_by: null,
      field_versions: {},
      field_meta: {},
      version: 1,
      untouched: true,
    });
    expect(age).toBeGreaterThanOrEqual(0);
    expect(age).toBeLessThan(60);
    const plain = omit(order(), 'clock_verified');
    await inTeam((tx) => tx`insert into sineobex.encounter_orders ${values(tx, plain)}`);
    expect((await rowOf(plain.id as string)).clock_verified).toBe(false);
  });

  it('refuses an order with a part missing', async () => {
    const required = [
      ...['id', 'team_id', 'encounter_id', 'item_id', 'item_version', 'quantity', 'source', 'review_flags'],
      ...['ordered_at', 'author_user_id', 'clock_verified', 'version', 'field_versions', 'field_meta'],
      ...['received_at', 'updated_at', 'created_at'],
    ];
    for (const column of required) {
      expect(await refusedAsOwner({ [column]: null }), column).toEqual({ code: NOT_NULL });
    }
    // The server says what, for whom and when: nothing is made up for a part left out.
    const optional = ['location_id', 'outing_id', 'created_device_id', 'change_id', 'clock_verified'];
    for (const column of Object.keys(order()).filter((c) => !optional.includes(c))) {
      const rest = omit(order(), column);
      expect(
        await refusal(db.owner`insert into sineobex.encounter_orders ${values(db.owner, rest)}`),
        `no ${column}`,
      ).toEqual({ code: NOT_NULL });
    }
  });

  it('gives 1 to 999 of an item, at a version from 1', async () => {
    for (const quantity of [0, -1, 1000]) {
      expect(await refused({ quantity }), `${quantity}`).toEqual({
        code: CHECK,
        constraint: 'encounter_orders_quantity_check',
      });
    }
    expect(await refused({ item_version: 0 })).toEqual({
      code: CHECK,
      constraint: 'encounter_orders_item_version_check',
    });
    expect(await refused({ bundle_id: bundle, bundle_version: 0 })).toEqual({
      code: CHECK,
      constraint: 'encounter_orders_bundle_version_check',
    });
    expect(await refused({ quantity: 999 })).toBeNull();
  });

  it('comes from a hand, a bundle or a mapping, and a mapped line names its note', async () => {
    for (const source of ['scan', 'Manual', '']) {
      expect(await refused({ source }), source).toEqual({
        code: CHECK,
        constraint: 'encounter_orders_source_check',
      });
    }
    // A map names the note it fired on. A note outlives a map the server doesn't know, which is stored
    // null with the line kept (6.1), so the line is still read as its note is (5.1).
    const NOTED = { code: CHECK, constraint: 'encounter_orders_note_with_map' };
    expect(await refused({ source: 'mapping', map_id: map })).toEqual(NOTED);
    expect(await refused({ source: 'mapping', note_id: note })).toBeNull();
    expect(await refused({ source: 'mapping', map_id: map, note_id: note })).toBeNull();
    // Where a line came from is kept when the server knows it, and stored null when it does not: an
    // unknown bundle with its version (6.1).
    const VERSIONED = { code: CHECK, constraint: 'encounter_orders_bundle_with_version' };
    expect(await refused({ source: 'bundle', bundle_id: null, bundle_version: 2 })).toEqual(VERSIONED);
    expect(await refused({ source: 'bundle', bundle_id: bundle, bundle_version: null })).toEqual(VERSIONED);
    expect(await refused({ source: 'bundle', bundle_id: null, bundle_version: null })).toBeNull();
    expect(await refused({ source: 'bundle', bundle_id: bundle, bundle_version: 2 })).toBeNull();
  });

  it('gives a result of 1 to 120 characters and a lot of 1 to 40', async () => {
    for (const [column, limit] of [
      ['lab_result', 120],
      ['lot', 40],
    ] as const) {
      const constraint = `encounter_orders_${column}_check`;
      for (const value of ['', '   ', 'é'.repeat(limit + 1)]) {
        expect(await refused({ [column]: value }), `${column}: ${value.length}`).toEqual({
          code: CHECK,
          constraint,
        });
      }
      expect(await refused({ [column]: 'é'.repeat(limit) })).toBeNull();
    }
  });

  it('overrides an allergy with 1 to 30 of them and a reason of 3 to 300 characters, both or neither', async () => {
    const TIED = { code: CHECK, constraint: 'encounter_orders_override_with_reason' };
    expect(await refused({ override_allergy_ids: [randomUUID()] })).toEqual(TIED);
    expect(await refused({ override_reason: 'Demo: tolerated before' })).toEqual(TIED);
    const reason = 'Demo: tolerated before';
    expect(await refused({ override_allergy_ids: [], override_reason: reason })).toEqual({
      code: CHECK,
      constraint: 'encounter_orders_override_allergy_ids_check',
    });
    const many = Array.from({ length: 31 }, () => randomUUID());
    expect(await refused({ override_allergy_ids: many, override_reason: reason })).toEqual({
      code: CHECK,
      constraint: 'encounter_orders_override_allergy_ids_check',
    });
    // A list: no hole, no allergy twice, and one dimension (review A's A6).
    const [one, two] = many;
    for (const ids of [
      [null],
      [one, one],
      [one, two, null],
      [
        [one, two],
        [two, one],
      ],
      [[one], [two]],
    ]) {
      expect(
        await refused({ override_allergy_ids: ids, override_reason: reason }),
        JSON.stringify(ids),
      ).toEqual({
        code: CHECK,
        constraint: 'encounter_orders_override_allergy_ids_check',
      });
    }
    for (const short of ['no', '  no  ', 'é'.repeat(301)]) {
      expect(await refused({ override_allergy_ids: [randomUUID()], override_reason: short })).toEqual({
        code: CHECK,
        constraint: 'encounter_orders_override_reason_check',
      });
    }
    expect(
      await refused({ override_allergy_ids: many.slice(1), override_reason: 'é'.repeat(300) }),
    ).toBeNull();
  });

  it('flags only what the server checks', async () => {
    const constraint = 'encounter_orders_review_flags_check';
    for (const flags of [
      ['allergy'],
      ['needs_medical_credential', 'other'],
      [null],
      // Each flag once, in one dimension (review A's A6).
      ['allergy_unchecked', 'allergy_unchecked'],
      [['allergy_unchecked'], ['needs_medical_credential']],
    ]) {
      expect(await refused({ review_flags: flags }), JSON.stringify(flags)).toEqual({
        code: CHECK,
        constraint,
      });
    }
    expect(
      await refused({
        review_flags: ['allergy_unchecked', 'needs_medical_credential', 'needs_ordering_credential'],
      }),
    ).toBeNull();
    expect(await refused({ review_flags: [] })).toBeNull();
  });

  it('is never dated after the server received it', async () => {
    const receivedAt = at(10);
    const tied = { code: CHECK, constraint: 'encounter_orders_not_after_receipt' };
    expect(
      await refused({ received_at: receivedAt, ordered_at: new Date(receivedAt.getTime() + 1) }),
    ).toEqual(tied);
    // A phone whose clock runs ahead is answered by the server's receipt, never by its own time.
    expect(await refused({ received_at: receivedAt, ordered_at: at(70) })).toEqual(tied);
    expect(await refused({ received_at: receivedAt, ordered_at: receivedAt })).toBeNull();
  });

  it('names a visit, an item, a bag, a bundle, a map, a note, an outing and a phone of its own team', async () => {
    const theNote = 'encounter_orders_team_id_encounter_id_note_id_fkey';
    const cases: [string, Row, string][] = [
      ['encounter', { encounter_id: theirs.visit }, 'encounter_orders_team_id_encounter_id_fkey'],
      ['item', { item_id: theirs.item }, 'encounter_orders_team_id_item_id_fkey'],
      ['location', { location_id: theirs.bag }, 'encounter_orders_team_id_location_id_fkey'],
      ['bundle', { bundle_id: theirs.bundle, bundle_version: 1 }, 'encounter_orders_team_id_bundle_id_fkey'],
      [
        'map',
        { map_id: theirs.map, note_id: note, source: 'mapping' },
        'encounter_orders_team_id_map_id_fkey',
      ],
      ['note', { map_id: map, note_id: theirs.note, source: 'mapping' }, theNote],
      // A mapped line's note is one of its own visit: the sync rule's note_other_visit, held here too.
      ['note of another visit', { map_id: map, note_id: noteElsewhere, source: 'mapping' }, theNote],
      ['outing', { outing_id: theirs.outing }, 'encounter_orders_team_id_outing_id_fkey'],
      [
        'created_device',
        { created_device_id: theirs.device },
        'encounter_orders_team_id_created_device_id_fkey',
      ],
    ];
    for (const [what, over, constraint] of cases) {
      expect(await refused(over), what).toEqual({ code: FOREIGN_KEY, constraint });
      // As the owner, which no policy stops: the key holds the team.
      expect(await refusedAsOwner(over), `${what} as the owner`).toEqual({ code: FOREIGN_KEY, constraint });
    }
    const nobody = randomUUID();
    for (const column of ['team_id', 'author_user_id', 'approved_by']) {
      expect(await refusedAsOwner({ [column]: nobody }), column).toEqual({
        code: FOREIGN_KEY,
        constraint: `encounter_orders_${column}_fkey`,
      });
    }
    expect(
      await refusedAsOwner({ void_reason: 'Demo: wrong bag', voided_by: nobody, voided_at: at(30) }),
    ).toEqual({
      code: FOREIGN_KEY,
      constraint: 'encounter_orders_voided_by_fkey',
    });
    // A preset of any kind is taken: what each is, is the sync rule's to check (design 6.1).
    expect(await refused({ item_id: bag, location_id: item })).toBeNull();
    expect(await refused({ created_device_id: otherDevice, approved_by: admin })).toBeNull();
  });

  describe('voided', () => {
    const TIED = { code: CHECK, constraint: 'encounter_orders_void_with_reason' };

    it('says why, who and when, all three, and an order not voided says none', async () => {
      const whole = { void_reason: 'Demo: wrong bag', voided_by: worker, voided_at: at(30) };
      for (const column of Object.keys(whole)) {
        expect(await refused({ ...whole, [column]: null }), `without ${column}`).toEqual(TIED);
        expect(await refused({ [column]: whole[column as keyof typeof whole] }), `only ${column}`).toEqual(
          TIED,
        );
      }
      expect(await refused(whole)).toBeNull();
      const id = await made();
      expect(await update(id, theVoid(1, { void_reason: null }))).toEqual(TIED);
      expect(await update(id, theVoid(1, { voided_by: null, field_meta: { voided: { by: null } } }))).toEqual(
        TIED,
      );
    });

    it('gives a reason of 3 to 300 characters', async () => {
      const constraint = 'encounter_orders_void_reason_check';
      for (const reason of ['', 'no', '  no  ', 'é'.repeat(301)]) {
        expect(
          await refused({ void_reason: reason, voided_by: worker, voided_at: at(30) }),
          `${reason.length} characters`,
        ).toEqual({ code: CHECK, constraint });
      }
      expect(
        await refused({ void_reason: 'é'.repeat(300), voided_by: worker, voided_at: at(30) }),
      ).toBeNull();
    });
  });

  describe('the one void (the guard)', () => {
    const VOIDED_ONCE = { code: CHECK, constraint: 'encounter_orders_voided_once' };
    const ONLY_THE_VOID = { code: CHECK, constraint: 'encounter_orders_only_the_void' };
    const VOID_VERSION = { code: CHECK, constraint: 'encounter_orders_void_version' };
    const VOID_BOOKKEEPING = { code: CHECK, constraint: 'encounter_orders_void_bookkeeping' };
    const keeps = (column: string) => ({ code: CHECK, constraint: `encounter_orders_keeps_${column}` });
    const kept = (row: Row) =>
      Object.fromEntries(
        Object.entries(row).filter(([c]) => !VOID_COLUMNS.includes(c) && c !== 'updated_at'),
      );

    it('voids an order once, with its bookkeeping, and keeps everything else, its flags among them', async () => {
      const id = await made({ review_flags: ['needs_ordering_credential'] });
      const before = await rowOf(id);
      const voidedAt = at(30);
      const meta = { voided: { by: worker, at: voidedAt.toISOString(), changeId: randomUUID() } };
      // As the sync write makes it: why, who and when, then its bookkeeping.
      const voided = await inTeam(
        (tx) => tx<{ version: number }[]>`
          update sineobex.encounter_orders
          set void_reason = 'Demo: wrong bag', voided_by = ${worker}, voided_at = ${voidedAt},
              field_versions = field_versions || jsonb_build_object('voided'::text, 1::int),
              field_meta = field_meta || ${tx.json(meta as never)},
              version = version + 1
          where id = ${id} returning version`,
      );
      expect(voided).toEqual([{ version: 2 }]);
      const after = await rowOf(id);
      expect(kept(after)).toEqual(kept(before));
      expect(after).toMatchObject({
        void_reason: 'Demo: wrong bag',
        voided_by: worker,
        version: 2,
        field_versions: { voided: 1 },
        field_meta: meta,
        review_flags: ['needs_ordering_credential'],
      });
      const [moved] = await db.owner<{ moved: boolean }[]>`
        select updated_at > received_at as moved from sineobex.encounter_orders where id = ${id}`;
      expect(moved).toEqual({ moved: true });
    });

    it('refuses a second void, whatever it says, and every update after the void', async () => {
      const id = await made();
      expect(await update(id, theVoid(1))).toBeNull();
      const voided = await rowOf(id);
      for (const owner of [false, true]) {
        const who = owner ? 'as the owner' : 'as the app role';
        expect(
          await update(id, theVoid(2, { void_reason: 'Demo: a second reason' }), { owner }),
          who,
        ).toEqual(VOIDED_ONCE);
        expect(
          await update(id, { void_reason: null, voided_by: null, voided_at: null, version: 3 }, { owner }),
          who,
        ).toEqual(VOIDED_ONCE);
        expect(await update(id, { version: 2 }, { owner }), who).toEqual(VOIDED_ONCE);
        expect(await update(id, { quantity: 3 }, { owner }), who).toEqual(VOIDED_ONCE);
      }
      expect(await rowOf(id)).toEqual(voided);
    });

    it('refuses an update that is not the void, one that changes nothing or only the bookkeeping too', async () => {
      const id = await made();
      const before = await rowOf(id);
      for (const owner of [false, true]) {
        const who = owner ? 'as the owner' : 'as the app role';
        expect(await update(id, { version: 1 }, { owner }), `${who}: nothing`).toEqual(ONLY_THE_VOID);
        expect(
          await update(id, { version: 2, field_versions: { voided: 1 }, field_meta: {} }, { owner }),
          `${who}: the bookkeeping`,
        ).toEqual(ONLY_THE_VOID);
        expect(await update(id, { updated_at: at(40) }, { owner }), `${who}: its time`).toEqual(
          ONLY_THE_VOID,
        );
      }
      expect(await rowOf(id)).toEqual(before);
    });

    it('keeps every column but the void’s, with the void or without it', async () => {
      const id = await made();
      const before = await rowOf(id);
      const later = at(50);
      // A value each column could hold, unlike the one it holds.
      const others: Row = {
        id: randomUUID(),
        team_id: otherTeam,
        encounter_id: elsewhere,
        item_id: secondItem,
        item_version: 2,
        quantity: 5,
        location_id: bag,
        outing_id: outing,
        source: 'bundle',
        bundle_id: bundle,
        bundle_version: 2,
        map_id: map,
        note_id: note,
        lab_result: 'Positive',
        lot: 'Demo-L2',
        expiry: '2031-07-31',
        override_allergy_ids: [randomUUID()],
        override_reason: 'Demo: rewritten later',
        review_flags: ['allergy_unchecked'],
        ordered_at: at(-60),
        author_user_id: admin,
        clock_verified: false,
        created_device_id: otherDevice,
        change_id: randomUUID(),
        approved_by: admin,
        received_at: later,
        created_at: later,
      };
      // Every column is the void's or kept: one a later migration adds must be named here too.
      expect(Object.keys(before).sort()).toEqual(
        [...VOID_COLUMNS, 'updated_at', ...Object.keys(others)].sort(),
      );
      for (const [column, value] of Object.entries(others)) {
        expect(await update(id, { [column]: value }, { owner: true }), `${column} alone`).toEqual(
          keeps(column),
        );
        expect(
          await update(id, { ...theVoid(1), [column]: value }, { owner: true }),
          `${column} with the void`,
        ).toEqual(keeps(column));
      }
      // A create sent again as an upsert rewrites nothing either: its update is an update.
      expect(
        await refusal(
          inTeam(
            (tx) => tx`
              insert into sineobex.encounter_orders ${values(tx, order({ id, quantity: 7 }))}
              on conflict (id) do update set quantity = excluded.quantity`,
          ),
        ),
      ).toEqual(keeps('quantity'));
      expect(await rowOf(id)).toEqual(before);
    });

    it('moves the version by one with the void', async () => {
      const id = await made();
      for (const version of [1, 3, 0]) {
        expect(await update(id, { ...theVoid(1), version }), `version ${version}`).toEqual(VOID_VERSION);
      }
      expect(await update(id, theVoid(1))).toBeNull();
    });

    it('refuses a void without its bookkeeping, or with bookkeeping that is not the void’s', async () => {
      const id = await made();
      const before = await rowOf(id);
      const voidedAt = at(30);
      const meta = (over: Row = {}) => ({
        by: worker,
        at: voidedAt.toISOString(),
        changeId: randomUUID(),
        ...over,
      });
      const { field_versions: _v, field_meta: _m, ...bare } = theVoid(1, { voided_at: voidedAt });
      const wrong: [string, Row][] = [
        ['no bookkeeping', bare],
        ['emptied', { field_versions: {}, field_meta: {} }],
        ['another field’s version', { field_versions: { somethingElse: 9 } }],
        ['the field’s version and another’s', { field_versions: { voided: 1, somethingElse: 9 } }],
        ['a later field version', { field_versions: { voided: 2 } }],
        ['no field meta', { field_meta: {} }],
        ['another field’s meta', { field_meta: { somethingElse: meta() } }],
        ['meta naming someone else', { field_meta: { voided: meta({ by: admin }) } }],
        ['meta naming nobody', { field_meta: { voided: meta({ by: null }) } }],
        ['meta that is no object', { field_meta: { voided: 'Demo: voided' } }],
        ['meta for another field too', { field_meta: { voided: meta(), somethingElse: meta() } }],
      ];
      for (const owner of [false, true]) {
        const who = owner ? 'as the owner' : 'as the app role';
        for (const [what, over] of wrong) {
          const set = what === 'no bookkeeping' ? over : theVoid(1, { voided_at: voidedAt, ...over });
          expect(await update(id, set, { owner }), `${who}: ${what}`).toEqual(VOID_BOOKKEEPING);
        }
      }
      expect(await rowOf(id)).toEqual(before);
      expect(
        await update(id, theVoid(1, { voided_at: voidedAt, field_meta: { voided: meta() } })),
      ).toBeNull();
    });

    it('keeps the field meta it had, beside the void’s', async () => {
      const earlier = { by: admin, at: at(0).toISOString(), changeId: null };
      const id = await made({ field_versions: { somethingElse: 3 }, field_meta: { somethingElse: earlier } });
      const mark = { by: worker, at: at(30).toISOString(), changeId: randomUUID() };
      expect(
        await update(id, theVoid(1, { field_versions: { voided: 1 }, field_meta: { voided: mark } })),
        'the others dropped',
      ).toEqual(VOID_BOOKKEEPING);
      expect(
        await update(
          id,
          theVoid(1, { field_versions: { voided: 1 }, field_meta: { somethingElse: earlier, voided: mark } }),
        ),
        'the other version dropped',
      ).toEqual(VOID_BOOKKEEPING);
      expect(
        await update(
          id,
          theVoid(1, { field_versions: { somethingElse: 3, voided: 1 }, field_meta: { voided: mark } }),
        ),
        'the other meta dropped',
      ).toEqual(VOID_BOOKKEEPING);
      expect(
        await update(
          id,
          theVoid(1, {
            field_versions: { somethingElse: 3, voided: 1 },
            field_meta: { somethingElse: earlier, voided: mark },
          }),
        ),
      ).toBeNull();
    });
  });

  it('is never deleted by the app role', async () => {
    const id = await made();
    expect(await refusal(inTeam((tx) => tx`delete from sineobex.encounter_orders where id = ${id}`))).toEqual(
      {
        code: DENIED,
      },
    );
    const [rights] = await db.owner<{ read: boolean; add: boolean; change: boolean; remove: boolean }[]>`
      select has_table_privilege('sineobex_app', 'sineobex.encounter_orders', 'select') as read,
             has_table_privilege('sineobex_app', 'sineobex.encounter_orders', 'insert') as add,
             has_table_privilege('sineobex_app', 'sineobex.encounter_orders', 'update') as change,
             has_table_privilege('sineobex_app', 'sineobex.encounter_orders', 'delete') as remove`;
    expect(rights).toEqual({ read: true, add: true, change: true, remove: false });
  });

  it('hides a team’s orders from another team, and takes none written or voided across teams', async () => {
    const id = await made();
    const seen = (teamId: string) =>
      as(
        teamId,
        (tx) => tx<{ teamId: string }[]>`select distinct team_id as "teamId" from sineobex.encounter_orders`,
      );
    expect(await seen(team)).toEqual([{ teamId: team }]);
    expect(await seen(otherTeam)).not.toContainEqual({ teamId: team });
    expect(await refused({}, otherTeam)).toEqual({ code: DENIED });
    const voidedThere = await as(
      otherTeam,
      (tx) => tx`
        update sineobex.encounter_orders
        set void_reason = 'Demo: not ours', voided_by = ${worker}, voided_at = ${at(30)}, version = version + 1
        where id = ${id} returning id`,
    );
    expect(voidedThere).toEqual([]);
    expect(await rowOf(id)).toMatchObject({ voided_at: null, version: 1 });
  });

  it('moves stock only for an order of its own team, and of its item', async () => {
    const location = await insertPreset(db.owner, team, 'bag');
    await db.owner`insert into sineobex.stock_locations (id, team_id, kind, bag_id) values (${location}, ${team}, 'bag', ${location})`;
    // From the bag the order names, by its quantity (0029's guard on the movement).
    const id = await made({ location_id: location });
    const theirOrder = randomUUID();
    await db.owner`insert into sineobex.encounter_orders ${values(
      db.owner,
      order({
        id: theirOrder,
        team_id: otherTeam,
        encounter_id: theirs.visit,
        item_id: theirs.item,
        created_device_id: null,
      }),
    )}`;
    const dispense = (orderId: string, itemId = item) =>
      refusal(
        inTeam(
          (tx) =>
            tx`insert into sineobex.stock_movements ${tx({
              team_id: team,
              location_id: location,
              item_id: itemId,
              quantity: -1,
              reason: 'dispense',
              order_id: orderId,
              effective_at: at(5),
              recorded_by: worker,
              clock_verified: true,
            })}`,
        ),
      );
    const constraint = 'stock_movements_team_id_order_id_item_id_fkey';
    expect(await dispense(randomUUID())).toEqual({ code: FOREIGN_KEY, constraint });
    expect(await dispense(theirOrder)).toEqual({ code: FOREIGN_KEY, constraint });
    // Review A's C4: the order's item is the one it moves.
    expect(await dispense(id, secondItem)).toEqual({ code: FOREIGN_KEY, constraint });
    expect(await dispense(id)).toBeNull();
  });

  it('has the key other tables point at, and the index a visit reads in order', async () => {
    const indexes = await db.owner<{ name: string; definition: string; unique: boolean }[]>`
      select c.relname as name, regexp_replace(pg_get_indexdef(i.indexrelid), '^.* USING ', '') as definition,
             i.indisunique as unique
      from pg_index i join pg_class c on c.oid = i.indexrelid
      where i.indrelid = 'sineobex.encounter_orders'::regclass and not i.indisprimary order by c.relname collate "C"`;
    expect(indexes).toEqual([
      {
        name: 'encounter_orders_encounter',
        definition: 'btree (team_id, encounter_id, ordered_at, id)',
        unique: false,
      },
      {
        name: 'encounter_orders_team_id_id_item_id_key',
        definition: 'btree (team_id, id, item_id)',
        unique: true,
      },
      { name: 'encounter_orders_team_id_key', definition: 'btree (team_id, id)', unique: true },
    ]);
  });

  it('has its triggers: the guard and the touch', async () => {
    const triggers = await db.owner<{ name: string; fn: string }[]>`
      select t.tgname as name, p.proname as fn from pg_trigger t join pg_proc p on p.oid = t.tgfoid
      where t.tgrelid = 'sineobex.encounter_orders'::regclass and not t.tgisinternal order by t.tgname collate "C"`;
    expect(triggers).toEqual([
      { name: 'encounter_orders_one_void', fn: 'guard_order_void' },
      { name: 'encounter_orders_touch', fn: 'touch_updated_at' },
    ]);
  });
});

import { randomUUID } from 'node:crypto';
import type { Sql, TransactionSql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createScratchDatabase, type ScratchDatabase } from '../src/testing.ts';
import { asApp, makeTeam, makeUser, refusal } from './helpers.ts';

// 0030: a patient's alerts (phase 6 design 4.4, 6.2). An alert is created once and may be ended once,
// with a reason; nothing else about it ever changes, and nothing deletes it. Made-up people only.

/** A fixed morning, long before any receipt: no test reads the clock. */
const at = (minute: number) => new Date(Date.UTC(2025, 0, 6, 9, minute));

const CHECK = '23514';
const FOREIGN_KEY = '23503';
const NOT_NULL = '23502';
const DENIED = '42501';
type Row = Record<string, unknown>;

/** What the end writes: the status, why, who and when, and its bookkeeping. */
const END_COLUMNS = [
  'status',
  'end_reason',
  'ended_by',
  'ended_at',
  'version',
  'field_versions',
  'field_meta',
];
const JSON_COLUMNS = ['field_versions', 'field_meta'];

async function insertDevice(owner: Sql, team: string, user: string): Promise<string> {
  const id = randomUUID();
  await owner`insert into sineobex.devices (id, team_id, user_id, platform, app_version, public_key)
              values (${id}, ${team}, ${user}, 'other', 'test', ${'A'.repeat(43)})`;
  return id;
}

async function insertPatient(owner: Sql, team: string, author: string): Promise<string> {
  const id = randomUUID();
  await owner`
    insert into sineobex.patients (id, team_id, canonical_id, preferred_name, registered_at, author_user_id)
    values (${id}, ${team}, ${id}, 'Demo person', ${at(0)}, ${author})`;
  return id;
}

describe('0030 patient alerts', () => {
  let db: ScratchDatabase;
  let team: string;
  let otherTeam: string;
  let worker: string;
  let admin: string;
  let device: string;
  let otherDevice: string;
  let patient: string;
  let otherPatient: string;
  const theirs: Record<string, string> = {};

  const as = <T>(teamId: string, run: (tx: TransactionSql) => Promise<T>) =>
    asApp(db.appUrl, { teamId, userId: worker }, run);
  const inTeam = <T>(run: (tx: TransactionSql) => Promise<T>) => as(team, run);

  // A whole alert, as the sync rule writes one a phone made.
  const alert = (over: Row = {}): Row => ({
    id: randomUUID(),
    team_id: team,
    patient_id: patient,
    kind: 'safety',
    text: 'Demo: dog at camp',
    sensitive: false,
    author_user_id: worker,
    recorded_at: at(0),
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
    const row = alert(over);
    return {
      id: row.id as string,
      done: as(teamId, (tx) => tx`insert into sineobex.patient_alerts ${values(tx, row)}`),
    };
  };
  const omit = (row: Row, ...columns: string[]) =>
    Object.fromEntries(Object.entries(row).filter(([c]) => !columns.includes(c)));
  /** The refusal of one alert that differs from a whole one by `over`. */
  const refused = (over: Row, teamId = team) => refusal(insert(over, teamId).done);
  const refusedAsOwner = (over: Row) =>
    refusal(db.owner`insert into sineobex.patient_alerts ${values(db.owner, alert(over))}`);
  const made = async (over: Row = {}) => {
    const { id, done } = insert(over);
    expect(await refusal(done)).toBeNull();
    return id;
  };
  /** One update of one alert, as the app role in the team or as the owner, whom no policy stops. */
  const update = (id: string, set: Row, { owner = false } = {}) =>
    refusal(
      owner
        ? db.owner`update sineobex.patient_alerts set ${values(db.owner, set)} where id = ${id}`
        : inTeam((tx) => tx`update sineobex.patient_alerts set ${values(tx, set)} where id = ${id}`),
    );
  const rowOf = async (id: string) =>
    (
      await db.owner<
        { row: Row }[]
      >`select to_jsonb(a) as row from sineobex.patient_alerts a where id = ${id}`
    )[0]!.row;
  /** The end as the sync write makes it (set_once, with bookkeeping), from the version it stands on. */
  const theEnd = (version: number, over: Row = {}): Row => ({
    status: 'ended',
    end_reason: 'Demo: moved indoors',
    ended_by: worker,
    ended_at: at(30),
    field_versions: { ended: 1 },
    field_meta: { ended: { by: worker, at: at(30).toISOString(), changeId: randomUUID() } },
    version: version + 1,
    ...over,
  });

  beforeAll(async () => {
    db = await createScratchDatabase();
    team = await makeTeam(db.owner, 'Alerts Team');
    otherTeam = await makeTeam(db.owner, 'Alerts Other Team');
    worker = await makeUser(db.owner, 'alerts-worker@example.com');
    admin = await makeUser(db.owner, 'alerts-admin@example.com');
    device = await insertDevice(db.owner, team, worker);
    otherDevice = await insertDevice(db.owner, team, admin);
    patient = await insertPatient(db.owner, team, worker);
    otherPatient = await insertPatient(db.owner, team, worker);
    theirs.patient = await insertPatient(db.owner, otherTeam, worker);
    theirs.device = await insertDevice(db.owner, otherTeam, worker);
  });
  afterAll(() => db.drop());

  it('takes an alert from the app role and gives it back', async () => {
    const id = await made({
      kind: 'clinical',
      text: 'Demo: check feet each visit',
      sensitive: true,
      recorded_at: at(1),
    });
    const [found] = await inTeam(
      (tx) => tx`
        select patient_id, kind, text, sensitive, status, recorded_at, author_user_id, created_device_id
        from sineobex.patient_alerts where id = ${id}`,
    );
    expect(found).toEqual({
      patient_id: patient,
      kind: 'clinical',
      text: 'Demo: check feet each visit',
      sensitive: true,
      status: 'active',
      recorded_at: at(1),
      author_user_id: worker,
      created_device_id: device,
    });
  });

  it('holds its patient, kind, text and sensitivity, its status and end, its time and who, and the bookkeeping', async () => {
    const columns = await db.owner<{ name: string; type: string }[]>`
      select column_name as name, data_type as type from information_schema.columns
      where table_schema = 'sineobex' and table_name = 'patient_alerts' order by ordinal_position`;
    expect(columns.map((c) => `${c.name} ${c.type}`)).toEqual([
      'id uuid',
      'team_id uuid',
      'patient_id uuid',
      'kind text',
      'text text',
      'sensitive boolean',
      'status text',
      'end_reason text',
      'ended_by uuid',
      'ended_at timestamp with time zone',
      'author_user_id uuid',
      'recorded_at timestamp with time zone',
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

  it('fills in what a new alert leaves out', async () => {
    const id = await made({ created_device_id: null, change_id: null });
    const [row] = await db.owner`
      select status, end_reason, ended_by, ended_at, approved_by, field_versions, field_meta, version,
             extract(epoch from now() - received_at)::float8 as age, updated_at = received_at as untouched
      from sineobex.patient_alerts where id = ${id}`;
    const { age, ...rest } = row as { age: number };
    expect(rest).toEqual({
      status: 'active',
      end_reason: null,
      ended_by: null,
      ended_at: null,
      approved_by: null,
      field_versions: {},
      field_meta: {},
      version: 1,
      untouched: true,
    });
    expect(age).toBeGreaterThanOrEqual(0);
    expect(age).toBeLessThan(60);
    const plain = omit(alert(), 'clock_verified');
    await inTeam((tx) => tx`insert into sineobex.patient_alerts ${values(tx, plain)}`);
    expect((await rowOf(plain.id as string)).clock_verified).toBe(false);
  });

  it('refuses an alert with a part missing, its sensitivity among them', async () => {
    const required = [
      ...[
        'id',
        'team_id',
        'patient_id',
        'kind',
        'text',
        'sensitive',
        'status',
        'author_user_id',
        'recorded_at',
      ],
      ...[
        'clock_verified',
        'version',
        'field_versions',
        'field_meta',
        'received_at',
        'updated_at',
        'created_at',
      ],
    ];
    for (const column of required) {
      expect(await refusedAsOwner({ [column]: null }), column).toEqual({ code: NOT_NULL });
    }
    // The server says what, about whom and when: nothing is made up for a part left out, and an
    // alert sent without its sensitivity is never taken as shown to everyone.
    const optional = ['created_device_id', 'change_id', 'clock_verified'];
    for (const column of Object.keys(alert()).filter((c) => !optional.includes(c))) {
      const rest = omit(alert(), column);
      expect(
        await refusal(db.owner`insert into sineobex.patient_alerts ${values(db.owner, rest)}`),
        `no ${column}`,
      ).toEqual({ code: NOT_NULL });
    }
  });

  it('is a safety, clinical or other alert', async () => {
    for (const kind of ['danger', 'Safety', '']) {
      expect(await refused({ kind }), kind).toEqual({ code: CHECK, constraint: 'patient_alerts_kind_check' });
    }
    for (const kind of ['safety', 'clinical', 'other']) expect(await refused({ kind }), kind).toBeNull();
  });

  it('says 1 to 200 characters', async () => {
    const constraint = 'patient_alerts_text_check';
    for (const text of ['', '   ', 'é'.repeat(201)]) {
      expect(await refused({ text }), `${text.length} characters`).toEqual({ code: CHECK, constraint });
    }
    expect(await refused({ text: 'é'.repeat(200) })).toBeNull();
    expect(await refused({ text: '!' })).toBeNull();
  });

  it('names a patient and a phone of its own team', async () => {
    const cases: [string, Row, string][] = [
      ['patient', { patient_id: theirs.patient }, 'patient_alerts_team_id_patient_id_fkey'],
      [
        'created_device',
        { created_device_id: theirs.device },
        'patient_alerts_team_id_created_device_id_fkey',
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
        constraint: `patient_alerts_${column}_fkey`,
      });
    }
    expect(
      await refusedAsOwner({
        status: 'ended',
        end_reason: 'Demo: moved',
        ended_by: nobody,
        ended_at: at(30),
      }),
    ).toEqual({ code: FOREIGN_KEY, constraint: 'patient_alerts_ended_by_fkey' });
    expect(
      await refused({ patient_id: otherPatient, created_device_id: otherDevice, approved_by: admin }),
    ).toBeNull();
  });

  describe('ended', () => {
    const TIED = { code: CHECK, constraint: 'patient_alerts_end_with_status' };

    it('is active or ended', async () => {
      for (const status of ['entered_in_error', 'Ended', '']) {
        expect(await refused({ status }), status).toEqual({
          code: CHECK,
          constraint: 'patient_alerts_status_check',
        });
      }
    });

    it('says why, who and when, all three, only when it is ended', async () => {
      const whole = { end_reason: 'Demo: moved indoors', ended_by: worker, ended_at: at(30) };
      for (const column of Object.keys(whole)) {
        expect(
          await refused({ status: 'ended', ...whole, [column]: null }),
          `ended without ${column}`,
        ).toEqual(TIED);
        expect(
          await refused({ [column]: whole[column as keyof typeof whole] }),
          `active with ${column}`,
        ).toEqual(TIED);
      }
      expect(await refused({ status: 'ended' })).toEqual(TIED);
      expect(await refused(whole)).toEqual(TIED);
      expect(await refused({ status: 'ended', ...whole })).toBeNull();
      const id = await made();
      expect(await update(id, theEnd(1, { end_reason: null }))).toEqual(TIED);
      expect(await update(id, theEnd(1, { ended_by: null, field_meta: { ended: { by: null } } }))).toEqual(
        TIED,
      );
    });

    it('gives a reason of 3 to 300 characters', async () => {
      const constraint = 'patient_alerts_end_reason_check';
      const end = { status: 'ended', ended_by: worker, ended_at: at(30) };
      for (const reason of ['', 'no', '  no  ', 'é'.repeat(301)]) {
        expect(await refused({ ...end, end_reason: reason }), `${reason.length} characters`).toEqual({
          code: CHECK,
          constraint,
        });
      }
      expect(await refused({ ...end, end_reason: 'é'.repeat(300) })).toBeNull();
    });
  });

  describe('the one end (the guard)', () => {
    const ENDED_ONCE = { code: CHECK, constraint: 'patient_alerts_ended_once' };
    const ONLY_THE_END = { code: CHECK, constraint: 'patient_alerts_only_the_end' };
    const END_VERSION = { code: CHECK, constraint: 'patient_alerts_end_version' };
    const END_BOOKKEEPING = { code: CHECK, constraint: 'patient_alerts_end_bookkeeping' };
    const keeps = (column: string) => ({ code: CHECK, constraint: `patient_alerts_keeps_${column}` });
    const kept = (row: Row) =>
      Object.fromEntries(Object.entries(row).filter(([c]) => !END_COLUMNS.includes(c) && c !== 'updated_at'));

    it('ends an alert once, with its bookkeeping, and keeps everything else', async () => {
      const id = await made({ sensitive: true });
      const before = await rowOf(id);
      const endedAt = at(30);
      const meta = { ended: { by: worker, at: endedAt.toISOString(), changeId: randomUUID() } };
      // As the sync write makes it: the status, why, who and when, then its bookkeeping.
      const ended = await inTeam(
        (tx) => tx<{ version: number }[]>`
          update sineobex.patient_alerts
          set status = 'ended', end_reason = 'Demo: moved indoors', ended_by = ${worker}, ended_at = ${endedAt},
              field_versions = field_versions || jsonb_build_object('ended'::text, 1::int),
              field_meta = field_meta || ${tx.json(meta as never)},
              version = version + 1
          where id = ${id} returning version`,
      );
      expect(ended).toEqual([{ version: 2 }]);
      const after = await rowOf(id);
      expect(kept(after)).toEqual(kept(before));
      expect(after).toMatchObject({
        status: 'ended',
        end_reason: 'Demo: moved indoors',
        ended_by: worker,
        version: 2,
        field_versions: { ended: 1 },
        field_meta: meta,
        sensitive: true,
      });
      const [moved] = await db.owner<{ moved: boolean }[]>`
        select updated_at > received_at as moved from sineobex.patient_alerts where id = ${id}`;
      expect(moved).toEqual({ moved: true });
    });

    it('refuses a second end, whatever it says, and every update after the end', async () => {
      const id = await made();
      expect(await update(id, theEnd(1))).toBeNull();
      const ended = await rowOf(id);
      for (const owner of [false, true]) {
        const who = owner ? 'as the owner' : 'as the app role';
        expect(await update(id, theEnd(2, { end_reason: 'Demo: a second reason' }), { owner }), who).toEqual(
          ENDED_ONCE,
        );
        expect(
          await update(
            id,
            { status: 'active', end_reason: null, ended_by: null, ended_at: null, version: 3 },
            { owner },
          ),
          who,
        ).toEqual(ENDED_ONCE);
        expect(await update(id, { version: 2 }, { owner }), who).toEqual(ENDED_ONCE);
        expect(await update(id, { text: 'Demo: rewritten' }, { owner }), who).toEqual(ENDED_ONCE);
      }
      expect(await rowOf(id)).toEqual(ended);
    });

    it('refuses an update that is not the end, one that changes nothing or only the bookkeeping too', async () => {
      const id = await made();
      const before = await rowOf(id);
      for (const owner of [false, true]) {
        const who = owner ? 'as the owner' : 'as the app role';
        expect(await update(id, { version: 1 }, { owner }), `${who}: nothing`).toEqual(ONLY_THE_END);
        expect(
          await update(id, { version: 2, field_versions: { ended: 1 }, field_meta: {} }, { owner }),
          `${who}: the bookkeeping`,
        ).toEqual(ONLY_THE_END);
        expect(await update(id, { updated_at: at(40) }, { owner }), `${who}: its time`).toEqual(ONLY_THE_END);
        // An end with no status is no end: the check would refuse it too, and the guard answers first.
        expect(
          await update(id, { ...theEnd(1), status: 'active' }, { owner }),
          `${who}: an end left active`,
        ).toEqual(ONLY_THE_END);
      }
      expect(await rowOf(id)).toEqual(before);
    });

    it('keeps every column but the end’s, with the end or without it', async () => {
      const id = await made();
      const before = await rowOf(id);
      const later = at(50);
      // A value each column could hold, unlike the one it holds.
      const others: Row = {
        id: randomUUID(),
        team_id: otherTeam,
        patient_id: otherPatient,
        kind: 'other',
        text: 'Demo: rewritten later',
        sensitive: true,
        author_user_id: admin,
        recorded_at: at(-60),
        clock_verified: false,
        created_device_id: otherDevice,
        change_id: randomUUID(),
        approved_by: admin,
        received_at: later,
        created_at: later,
      };
      // Every column is the end's or kept: one a later migration adds must be named here too.
      expect(Object.keys(before).sort()).toEqual(
        [...END_COLUMNS, 'updated_at', ...Object.keys(others)].sort(),
      );
      for (const [column, value] of Object.entries(others)) {
        expect(await update(id, { [column]: value }, { owner: true }), `${column} alone`).toEqual(
          keeps(column),
        );
        expect(
          await update(id, { ...theEnd(1), [column]: value }, { owner: true }),
          `${column} with the end`,
        ).toEqual(keeps(column));
      }
      // A create sent again as an upsert rewrites nothing either: its update is an update.
      expect(
        await refusal(
          inTeam(
            (tx) => tx`
              insert into sineobex.patient_alerts ${values(tx, alert({ id, text: 'Demo: sent again' }))}
              on conflict (id) do update set text = excluded.text`,
          ),
        ),
      ).toEqual(keeps('text'));
      expect(await rowOf(id)).toEqual(before);
    });

    it('moves the version by one with the end', async () => {
      const id = await made();
      for (const version of [1, 3, 0]) {
        expect(await update(id, { ...theEnd(1), version }), `version ${version}`).toEqual(END_VERSION);
      }
      expect(await update(id, theEnd(1))).toBeNull();
    });

    it('refuses an end without its bookkeeping, or with bookkeeping that is not the end’s', async () => {
      const id = await made();
      const before = await rowOf(id);
      const endedAt = at(30);
      const meta = (over: Row = {}) => ({
        by: worker,
        at: endedAt.toISOString(),
        changeId: randomUUID(),
        ...over,
      });
      const { field_versions: _v, field_meta: _m, ...bare } = theEnd(1, { ended_at: endedAt });
      const wrong: [string, Row][] = [
        ['no bookkeeping', bare],
        ['emptied', { field_versions: {}, field_meta: {} }],
        ['another field’s version', { field_versions: { somethingElse: 9 } }],
        ['the field’s version and another’s', { field_versions: { ended: 1, somethingElse: 9 } }],
        ['a later field version', { field_versions: { ended: 2 } }],
        ['no field meta', { field_meta: {} }],
        ['another field’s meta', { field_meta: { somethingElse: meta() } }],
        ['meta naming someone else', { field_meta: { ended: meta({ by: admin }) } }],
        ['meta naming nobody', { field_meta: { ended: meta({ by: null }) } }],
        ['meta that is no object', { field_meta: { ended: 'Demo: ended' } }],
        ['meta for another field too', { field_meta: { ended: meta(), somethingElse: meta() } }],
      ];
      for (const owner of [false, true]) {
        const who = owner ? 'as the owner' : 'as the app role';
        for (const [what, over] of wrong) {
          const set = what === 'no bookkeeping' ? over : theEnd(1, { ended_at: endedAt, ...over });
          expect(await update(id, set, { owner }), `${who}: ${what}`).toEqual(END_BOOKKEEPING);
        }
      }
      expect(await rowOf(id)).toEqual(before);
      expect(await update(id, theEnd(1, { ended_at: endedAt, field_meta: { ended: meta() } }))).toBeNull();
    });

    it('keeps the field meta it had, beside the end’s', async () => {
      const earlier = { by: admin, at: at(0).toISOString(), changeId: null };
      const id = await made({ field_versions: { somethingElse: 3 }, field_meta: { somethingElse: earlier } });
      const mark = { by: worker, at: at(30).toISOString(), changeId: randomUUID() };
      expect(
        await update(id, theEnd(1, { field_versions: { ended: 1 }, field_meta: { ended: mark } })),
        'the others dropped',
      ).toEqual(END_BOOKKEEPING);
      expect(
        await update(
          id,
          theEnd(1, { field_versions: { ended: 1 }, field_meta: { somethingElse: earlier, ended: mark } }),
        ),
        'the other version dropped',
      ).toEqual(END_BOOKKEEPING);
      expect(
        await update(
          id,
          theEnd(1, { field_versions: { somethingElse: 3, ended: 1 }, field_meta: { ended: mark } }),
        ),
        'the other meta dropped',
      ).toEqual(END_BOOKKEEPING);
      expect(
        await update(
          id,
          theEnd(1, {
            field_versions: { somethingElse: 3, ended: 1 },
            field_meta: { somethingElse: earlier, ended: mark },
          }),
        ),
      ).toBeNull();
    });
  });

  it('is never deleted by the app role', async () => {
    const id = await made();
    expect(await refusal(inTeam((tx) => tx`delete from sineobex.patient_alerts where id = ${id}`))).toEqual({
      code: DENIED,
    });
    const [rights] = await db.owner<{ read: boolean; add: boolean; change: boolean; remove: boolean }[]>`
      select has_table_privilege('sineobex_app', 'sineobex.patient_alerts', 'select') as read,
             has_table_privilege('sineobex_app', 'sineobex.patient_alerts', 'insert') as add,
             has_table_privilege('sineobex_app', 'sineobex.patient_alerts', 'update') as change,
             has_table_privilege('sineobex_app', 'sineobex.patient_alerts', 'delete') as remove`;
    expect(rights).toEqual({ read: true, add: true, change: true, remove: false });
  });

  it('hides a team’s alerts from another team, and takes none written or ended across teams', async () => {
    const id = await made();
    const seen = (teamId: string) =>
      as(
        teamId,
        (tx) => tx<{ teamId: string }[]>`select distinct team_id as "teamId" from sineobex.patient_alerts`,
      );
    expect(await seen(team)).toEqual([{ teamId: team }]);
    expect(await seen(otherTeam)).not.toContainEqual({ teamId: team });
    expect(await refused({}, otherTeam)).toEqual({ code: DENIED });
    const endedThere = await as(
      otherTeam,
      (tx) => tx`
        update sineobex.patient_alerts
        set status = 'ended', end_reason = 'Demo: not ours', ended_by = ${worker}, ended_at = ${at(30)},
            version = version + 1
        where id = ${id} returning id`,
    );
    expect(endedThere).toEqual([]);
    expect(await rowOf(id)).toMatchObject({ status: 'active', version: 1 });
  });

  it('has the key other tables point at, and the index a chart reads', async () => {
    const indexes = await db.owner<{ name: string; definition: string; unique: boolean }[]>`
      select c.relname as name, regexp_replace(pg_get_indexdef(i.indexrelid), '^.* USING ', '') as definition,
             i.indisunique as unique
      from pg_index i join pg_class c on c.oid = i.indexrelid
      where i.indrelid = 'sineobex.patient_alerts'::regclass and not i.indisprimary order by c.relname collate "C"`;
    expect(indexes).toEqual([
      { name: 'patient_alerts_patient', definition: 'btree (team_id, patient_id, status)', unique: false },
      { name: 'patient_alerts_team_id_key', definition: 'btree (team_id, id)', unique: true },
    ]);
  });

  it('has its triggers, the guard and the touch, and none that moves the team index', async () => {
    const triggers = await db.owner<{ name: string; fn: string }[]>`
      select t.tgname as name, p.proname as fn from pg_trigger t join pg_proc p on p.oid = t.tgfoid
      where t.tgrelid = 'sineobex.patient_alerts'::regclass and not t.tgisinternal order by t.tgname collate "C"`;
    // An alert is held only with a chart: the phone's offline index carries none (D40).
    expect(triggers).toEqual([
      { name: 'patient_alerts_one_end', fn: 'guard_patient_alert_end' },
      { name: 'patient_alerts_touch', fn: 'touch_updated_at' },
    ]);
  });
});

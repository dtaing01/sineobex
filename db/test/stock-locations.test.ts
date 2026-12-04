import { randomUUID } from 'node:crypto';
import { takeRevision } from '@sineobex/forms';
import type { Sql, TransactionSql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createScratchDatabase, type ScratchDatabase } from '../src/testing.ts';
import { asApp, makeTeam, makeUser, refusal } from './helpers.ts';

// 0027: where a team's stock is kept and who takes it out (phase 6 design 4.1). A team has one team
// stock; a bag's location is its preset; an outing takes a bag once a day, with its members, and
// ends once; and a device key of this phase holds the device's team. Made-up people and bags only.

const CHECK = '23514';
const FOREIGN_KEY = '23503';
const NOT_NULL = '23502';
const UNIQUE = '23505';
const DENIED = '42501';
type Row = Record<string, unknown>;
/** When an outing ends, the night after its day: a fixed time, so no test reads the clock. */
const ENDED = new Date(Date.UTC(2031, 4, 15, 1));

async function insertDevice(owner: Sql, team: string, user: string): Promise<string> {
  const id = randomUUID();
  await owner`insert into sineobex.devices (id, team_id, user_id, platform, app_version, public_key)
              values (${id}, ${team}, ${user}, 'other', 'test', ${'A'.repeat(43)})`;
  return id;
}

let presets = 0;
/** A preset head as the admin routes write one: under the revision its write takes. */
async function insertPreset(owner: Sql, team: string, kind = 'bag'): Promise<string> {
  const id = randomUUID();
  await owner.begin(async (tx) => {
    const revision = await takeRevision(tx, team);
    await tx`
      insert into sineobex.team_presets (id, team_id, kind, name, state, current_version, revision)
      values (${id}, ${team}, ${kind}, ${`Demo: ${kind} ${++presets}`}, 'active', 1, ${revision})`;
  });
  return id;
}

const columnsOf = async (owner: Sql, table: string) =>
  (
    await owner<{ name: string; type: string; nullable: string; fallback: string | null }[]>`
      select column_name as name, data_type as type, is_nullable as nullable, column_default as fallback
      from information_schema.columns
      where table_schema = 'sineobex' and table_name = ${table} order by ordinal_position`
  ).map(
    (c) =>
      `${c.name} ${c.type}${c.nullable === 'NO' ? ' not null' : ''}${c.fallback ? ` = ${c.fallback}` : ''}`,
  );

describe('0027 stock locations and outings', () => {
  let db: ScratchDatabase;
  let team: string;
  let otherTeam: string;
  let worker: string;
  let lead: string;
  let third: string;
  let fourth: string;

  const as = <T>(teamId: string, run: (tx: TransactionSql) => Promise<T>) =>
    asApp(db.appUrl, { teamId, userId: worker }, run);
  const inTeam = <T>(run: (tx: TransactionSql) => Promise<T>) => as(team, run);

  /** Inserts one row of `table` as the app role in `teamId`, or as the owner, whom no policy stops. */
  const put = (table: string, row: Row, { teamId = team, owner = false } = {}) =>
    refusal(
      owner
        ? db.owner`insert into ${db.owner(`sineobex.${table}`)} ${db.owner(row)}`
        : as(teamId, (tx) => tx`insert into ${tx(`sineobex.${table}`)} ${tx(row)}`),
    );
  /** A bag's location, made as the server makes it: its ID is its preset's. */
  const bag = async (teamId = team, over: Row = {}) => {
    const id = await insertPreset(db.owner, teamId);
    expect(
      await put('stock_locations', { id, team_id: teamId, kind: 'bag', bag_id: id, ...over }, { teamId }),
    ).toBeNull();
    return id;
  };
  /** The team's team stock, made as the server makes it the first time it is asked for. */
  const teamStockOf = async (teamId: string) => {
    const [found] = await db.owner<{ id: string }[]>`
      select id from sineobex.stock_locations where team_id = ${teamId} and kind = 'team_stock'`;
    if (found) return found.id;
    const id = randomUUID();
    expect(await put('stock_locations', { id, team_id: teamId, kind: 'team_stock' }, { teamId })).toBeNull();
    return id;
  };
  const outing = (over: Row = {}): Row => ({
    id: randomUUID(),
    team_id: team,
    service_date: '2031-05-14',
    lead_user_id: lead,
    name: 'Demo: North loop',
    route_id: null,
    ...over,
  });
  const madeOuting = async (over: Row = {}) => {
    const row = outing(over);
    expect(await put('bag_outings', row, { teamId: row.team_id as string })).toBeNull();
    return row.id as string;
  };
  /** One update of one outing, as the app role in the team or as the owner. */
  const updateOuting = (id: string, set: Row, { owner = false } = {}) =>
    refusal(
      owner
        ? db.owner`update sineobex.bag_outings set ${db.owner(set)} where id = ${id}`
        : inTeam((tx) => tx`update sineobex.bag_outings set ${tx(set)} where id = ${id}`),
    );
  const outingRow = async (id: string) =>
    (
      await db.owner<{ row: Row }[]>`select to_jsonb(o) as row from sineobex.bag_outings o where id = ${id}`
    )[0]!.row;

  beforeAll(async () => {
    db = await createScratchDatabase();
    team = await makeTeam(db.owner, 'Stock Team');
    otherTeam = await makeTeam(db.owner, 'Stock Other Team');
    worker = await makeUser(db.owner, 'stock-worker@example.com');
    lead = await makeUser(db.owner, 'stock-lead@example.com');
    third = await makeUser(db.owner, 'stock-third@example.com');
    fourth = await makeUser(db.owner, 'stock-fourth@example.com');
  });
  afterAll(() => db.drop());

  describe('a device key of this phase', () => {
    it('is unique on the team and the device, so a key can hold both', async () => {
      const [key] = await db.owner<{ definition: string }[]>`
        select pg_get_constraintdef(oid) as definition from pg_constraint
        where conrelid = 'sineobex.devices'::regclass and conname = 'devices_team_id_key'`;
      expect(key).toEqual({ definition: 'UNIQUE (team_id, id)' });
    });

    it('refuses another team’s device, as the owner too, where a one-column key would take it', async () => {
      const ours = await insertDevice(db.owner, team, worker);
      const theirs = await insertDevice(db.owner, otherTeam, worker);
      // A table as this phase's are made: its device key composite through devices_team_id_key.
      await db.owner`create table sineobex.test_device_rows (
        team_id uuid not null, device_id uuid,
        foreign key (team_id, device_id) references sineobex.devices (team_id, id))`;
      try {
        const row = (device: string) => ({ team_id: team, device_id: device });
        expect(await put('test_device_rows', row(theirs), { owner: true })).toEqual({
          code: FOREIGN_KEY,
          constraint: 'test_device_rows_team_id_device_id_fkey',
        });
        expect(await put('test_device_rows', row(ours), { owner: true })).toBeNull();
      } finally {
        await db.owner`drop table sineobex.test_device_rows`;
      }
    });
  });

  describe('stock_locations', () => {
    it('holds a kind, the bag preset, its owner and when it was made', async () => {
      expect(await columnsOf(db.owner, 'stock_locations')).toEqual([
        'id uuid not null',
        'team_id uuid not null',
        'kind text not null',
        'bag_id uuid',
        'owner_user_id uuid',
        'created_at timestamp with time zone not null = now()',
      ]);
    });

    it('is team stock or a bag, and nothing else', async () => {
      for (const kind of ['van', 'Bag', 'team stock', '']) {
        expect(await put('stock_locations', { id: randomUUID(), team_id: team, kind }), kind).toEqual({
          code: CHECK,
          constraint: 'stock_locations_kind_check',
        });
      }
      for (const column of ['id', 'team_id', 'kind']) {
        const row: Row = { id: randomUUID(), team_id: team, kind: 'team_stock', [column]: null };
        expect(await put('stock_locations', row, { owner: true }), column).toEqual({ code: NOT_NULL });
      }
    });

    it('keeps one team stock a team', async () => {
      await teamStockOf(team);
      const second = { id: randomUUID(), team_id: team, kind: 'team_stock' };
      for (const owner of [false, true]) {
        expect(
          await put('stock_locations', second, { owner }),
          owner ? 'as the owner' : 'as the app role',
        ).toEqual({
          code: UNIQUE,
          constraint: 'stock_locations_team_stock',
        });
      }
      // Another team has its own, and a team has any number of bags beside its team stock.
      expect(await teamStockOf(otherTeam)).not.toBe(await teamStockOf(team));
      await bag();
      await bag();
    });

    it('gives a bag its preset’s ID, so a bag’s location is its preset', async () => {
      const preset = await insertPreset(db.owner, team);
      const TIED = { code: CHECK, constraint: 'stock_locations_bag_is_its_preset' };
      // A bag naming its preset under another ID, or none.
      expect(
        await put('stock_locations', { id: randomUUID(), team_id: team, kind: 'bag', bag_id: preset }),
      ).toEqual(TIED);
      expect(await put('stock_locations', { id: preset, team_id: team, kind: 'bag', bag_id: null })).toEqual(
        TIED,
      );
      // Team stock is no bag.
      const elsewhere = await insertPreset(db.owner, team);
      expect(
        await put('stock_locations', { id: elsewhere, team_id: team, kind: 'team_stock', bag_id: elsewhere }),
      ).toEqual(TIED);
      expect(
        await put('stock_locations', { id: preset, team_id: team, kind: 'bag', bag_id: preset }),
      ).toBeNull();
      // One location a bag: its ID is taken.
      expect(
        await put('stock_locations', { id: preset, team_id: team, kind: 'bag', bag_id: preset }),
      ).toEqual({
        code: UNIQUE,
        constraint: 'stock_locations_pkey',
      });
    });

    it('names a preset of its own team: that it is a bag is the API’s to check', async () => {
      const constraint = 'stock_locations_team_id_bag_id_fkey';
      const missing = randomUUID();
      expect(
        await put('stock_locations', { id: missing, team_id: team, kind: 'bag', bag_id: missing }),
      ).toEqual({
        code: FOREIGN_KEY,
        constraint,
      });
      const theirs = await insertPreset(db.owner, otherTeam);
      const across = { id: theirs, team_id: team, kind: 'bag', bag_id: theirs };
      expect(await put('stock_locations', across)).toEqual({ code: FOREIGN_KEY, constraint });
      expect(await put('stock_locations', across, { owner: true })).toEqual({
        code: FOREIGN_KEY,
        constraint,
      });
      // The database takes a preset of any kind; the API reads its kind (design 4).
      const item = await insertPreset(db.owner, team, 'item');
      expect(await put('stock_locations', { id: item, team_id: team, kind: 'bag', bag_id: item })).toBeNull();
    });

    it('lets a bag, never team stock, have an owner, who is a person', async () => {
      expect(await bag(team, { owner_user_id: worker })).toBeTruthy();
      expect(
        await put(
          'stock_locations',
          { id: randomUUID(), team_id: otherTeam, kind: 'team_stock', owner_user_id: worker },
          { owner: true },
        ),
      ).toEqual({ code: CHECK, constraint: 'stock_locations_owner_of_a_bag' });
      const id = await insertPreset(db.owner, team);
      expect(
        await put('stock_locations', {
          id,
          team_id: team,
          kind: 'bag',
          bag_id: id,
          owner_user_id: randomUUID(),
        }),
      ).toEqual({ code: FOREIGN_KEY, constraint: 'stock_locations_owner_user_id_fkey' });
    });

    it('changes its owner, and is never deleted by the app role', async () => {
      const id = await bag();
      const changed = await inTeam(
        (tx) =>
          tx`update sineobex.stock_locations set owner_user_id = ${lead} where id = ${id} returning owner_user_id`,
      );
      expect(changed).toEqual([{ owner_user_id: lead }]);
      expect(
        await refusal(inTeam((tx) => tx`delete from sineobex.stock_locations where id = ${id}`)),
      ).toEqual({
        code: DENIED,
      });
      expect(await rights(db.owner, 'stock_locations')).toEqual({
        read: true,
        add: true,
        change: true,
        remove: false,
      });
    });
  });

  describe('bag_outings', () => {
    it('holds its day, its lead, a name, a route to come, its end and when it was made', async () => {
      expect(await columnsOf(db.owner, 'bag_outings')).toEqual([
        'id uuid not null',
        'team_id uuid not null',
        'service_date date not null',
        'lead_user_id uuid not null',
        'name text',
        'route_id uuid',
        'ended_at timestamp with time zone',
        'ended_by uuid',
        'created_at timestamp with time zone not null = now()',
      ]);
    });

    it('takes an outing with no name and no route, and refuses one with a part missing', async () => {
      expect(await put('bag_outings', outing({ name: null }))).toBeNull();
      for (const column of ['id', 'team_id', 'service_date', 'lead_user_id', 'created_at']) {
        expect(await put('bag_outings', outing({ [column]: null }), { owner: true }), column).toEqual({
          code: NOT_NULL,
        });
      }
    });

    it('gives a name of 1 to 80 characters', async () => {
      const refusedName = { code: CHECK, constraint: 'bag_outings_name_check' };
      for (const name of ['', '   ', 'é'.repeat(81)]) {
        expect(await put('bag_outings', outing({ name })), `${name.length} characters`).toEqual(refusedName);
      }
      for (const name of ['N', 'é'.repeat(80)]) {
        expect(await put('bag_outings', outing({ name })), `${name.length} characters`).toBeNull();
      }
    });

    it('names real people and a real team', async () => {
      const nobody = randomUUID();
      for (const column of ['team_id', 'lead_user_id']) {
        expect(await put('bag_outings', outing({ [column]: nobody }), { owner: true }), column).toEqual({
          code: FOREIGN_KEY,
          constraint: `bag_outings_${column}_fkey`,
        });
      }
      expect(
        await put('bag_outings', outing({ ended_at: ENDED, ended_by: nobody }), { owner: true }),
      ).toEqual({ code: FOREIGN_KEY, constraint: 'bag_outings_ended_by_fkey' });
      // The route is phase 7's, with its key: any ID is taken until then.
      expect(await put('bag_outings', outing({ route_id: nobody }))).toBeNull();
    });

    it('says when it ended and who ended it, both or neither', async () => {
      const TIED = { code: CHECK, constraint: 'bag_outings_ended_with_by' };
      expect(await put('bag_outings', outing({ ended_at: ENDED }))).toEqual(TIED);
      expect(await put('bag_outings', outing({ ended_by: lead }))).toEqual(TIED);
      expect(await put('bag_outings', outing({ ended_at: ENDED, ended_by: lead }))).toBeNull();
      const id = await madeOuting();
      expect(await updateOuting(id, { ended_at: ENDED })).toEqual(TIED);
      // Who without when is no end at all, so the guard answers it first.
      expect(await updateOuting(id, { ended_by: lead })).toEqual({
        code: CHECK,
        constraint: 'bag_outings_only_the_end',
      });
    });

    describe('the end (the guard)', () => {
      const ENDED_ONCE = { code: CHECK, constraint: 'bag_outings_ended_once' };
      const ONLY_THE_END = { code: CHECK, constraint: 'bag_outings_only_the_end' };
      const keeps = (column: string) => ({ code: CHECK, constraint: `bag_outings_keeps_${column}` });

      it('ends an outing once, and keeps everything else', async () => {
        const id = await madeOuting();
        const before = await outingRow(id);
        const endedAt = new Date(Date.UTC(2031, 4, 15, 2, 30));
        expect(await updateOuting(id, { ended_at: endedAt, ended_by: lead })).toBeNull();
        const after = await outingRow(id);
        expect({ ...after, ended_at: null, ended_by: null }).toEqual(before);
        expect(after.ended_by).toBe(lead);
        expect(new Date(after.ended_at as string)).toEqual(endedAt);
      });

      it('changes no more once ended: not ended again, not taken back, not renamed', async () => {
        const id = await madeOuting();
        expect(await updateOuting(id, { ended_at: ENDED, ended_by: lead })).toBeNull();
        const ended = await outingRow(id);
        for (const owner of [false, true]) {
          const who = owner ? 'as the owner' : 'as the app role';
          expect(await updateOuting(id, { ended_at: ENDED, ended_by: worker }, { owner }), who).toEqual(
            ENDED_ONCE,
          );
          expect(await updateOuting(id, { ended_at: null, ended_by: null }, { owner }), who).toEqual(
            ENDED_ONCE,
          );
          expect(await updateOuting(id, { name: 'Demo: renamed' }, { owner }), who).toEqual(ENDED_ONCE);
          expect(await updateOuting(id, { ended_by: ended.ended_by }, { owner }), `${who}: nothing`).toEqual(
            ENDED_ONCE,
          );
        }
        expect(await outingRow(id)).toEqual(ended);
      });

      it('refuses an update that is not the end, one that changes nothing included', async () => {
        const id = await madeOuting();
        const before = await outingRow(id);
        for (const owner of [false, true]) {
          const who = owner ? 'as the owner' : 'as the app role';
          expect(await updateOuting(id, { ended_at: null }, { owner }), `${who}: nothing`).toEqual(
            ONLY_THE_END,
          );
          expect(await updateOuting(id, { name: before.name }, { owner }), `${who}: the same name`).toEqual(
            ONLY_THE_END,
          );
        }
        expect(await outingRow(id)).toEqual(before);
      });

      it('keeps every column but the end’s, with the end or without it', async () => {
        const id = await madeOuting();
        const before = await outingRow(id);
        const others: Row = {
          id: randomUUID(),
          team_id: otherTeam,
          service_date: '2031-05-15',
          lead_user_id: worker,
          name: 'Demo: South loop',
          route_id: randomUUID(),
          created_at: new Date(Date.UTC(2031, 4, 13)),
        };
        // Every column is the end's or kept: one a later migration adds must be named here too.
        expect(Object.keys(before).sort()).toEqual(['ended_at', 'ended_by', ...Object.keys(others)].sort());
        const end = { ended_at: ENDED, ended_by: lead };
        for (const [column, value] of Object.entries(others)) {
          expect(await updateOuting(id, { [column]: value }, { owner: true }), `${column} alone`).toEqual(
            keeps(column),
          );
          expect(
            await updateOuting(id, { ...end, [column]: value }, { owner: true }),
            `${column} with the end`,
          ).toEqual(keeps(column));
        }
        // The same outing sent again as an upsert rewrites nothing either.
        expect(
          await refusal(
            inTeam(
              (tx) => tx`
                insert into sineobex.bag_outings ${tx(outing({ id, name: 'Demo: sent again' }))}
                on conflict (id) do update set name = excluded.name`,
            ),
          ),
        ).toEqual(keeps('name'));
        expect(await outingRow(id)).toEqual(before);
      });
    });

    it('is never deleted by the app role', async () => {
      const id = await madeOuting();
      expect(await refusal(inTeam((tx) => tx`delete from sineobex.bag_outings where id = ${id}`))).toEqual({
        code: DENIED,
      });
      expect(await rights(db.owner, 'bag_outings')).toEqual({
        read: true,
        add: true,
        change: true,
        remove: false,
      });
    });
  });

  describe('bag_outing_members', () => {
    it('holds the outing and the person', async () => {
      expect(await columnsOf(db.owner, 'bag_outing_members')).toEqual([
        'team_id uuid not null',
        'outing_id uuid not null',
        'user_id uuid not null',
        'created_at timestamp with time zone not null = now()',
      ]);
    });

    it('takes a person once an outing, on an outing of its own team', async () => {
      const id = await madeOuting();
      const member = (user: string, over: Row = {}) => ({
        team_id: team,
        outing_id: id,
        user_id: user,
        ...over,
      });
      expect(await put('bag_outing_members', member(lead))).toBeNull();
      expect(await put('bag_outing_members', member(lead))).toEqual({
        code: UNIQUE,
        constraint: 'bag_outing_members_pkey',
      });
      const theirs = await madeOuting({ team_id: otherTeam });
      const constraint = 'bag_outing_members_team_id_outing_id_fkey';
      expect(await put('bag_outing_members', member(worker, { outing_id: theirs }))).toEqual({
        code: FOREIGN_KEY,
        constraint,
      });
      expect(await put('bag_outing_members', member(worker, { outing_id: theirs }), { owner: true })).toEqual(
        {
          code: FOREIGN_KEY,
          constraint,
        },
      );
      expect(await put('bag_outing_members', member(randomUUID()), { owner: true })).toEqual({
        code: FOREIGN_KEY,
        constraint: 'bag_outing_members_user_id_fkey',
      });
    });

    it('leaves one to three, the lead among them, to the API: the database takes any number', async () => {
      // The API checks the members when it makes the outing (team_size, lead_not_member), its only
      // write of them; inventory-outings.test.ts holds that, and no constraint here doubles it.
      const id = await madeOuting();
      for (const user of [worker, third, fourth]) {
        expect(await put('bag_outing_members', { team_id: team, outing_id: id, user_id: user })).toBeNull();
      }
      const [count] = await db.owner<{ n: number }[]>`
        select count(*)::int as n from sineobex.bag_outing_members where outing_id = ${id}`;
      expect(count).toEqual({ n: 3 });
    });

    it('is written once: never changed or deleted', async () => {
      const id = await madeOuting();
      expect(await put('bag_outing_members', { team_id: team, outing_id: id, user_id: lead })).toBeNull();
      expect(
        await refusal(
          inTeam(
            (tx) => tx`update sineobex.bag_outing_members set user_id = ${worker} where outing_id = ${id}`,
          ),
        ),
      ).toEqual({ code: DENIED });
      expect(
        await refusal(inTeam((tx) => tx`delete from sineobex.bag_outing_members where outing_id = ${id}`)),
      ).toEqual({ code: DENIED });
      // The owner too: the trigger holds it for every writer.
      expect(
        await refusal(
          db.owner`update sineobex.bag_outing_members set user_id = ${worker} where outing_id = ${id}`,
        ),
      ).toEqual({ code: DENIED });
      expect(
        await refusal(db.owner`delete from sineobex.bag_outing_members where outing_id = ${id}`),
      ).toEqual({
        code: DENIED,
      });
      expect(await rights(db.owner, 'bag_outing_members')).toEqual({
        read: true,
        add: true,
        change: false,
        remove: false,
      });
    });
  });

  describe('bag_outing_bags', () => {
    const onOuting = (outingId: string, location: string, over: Row = {}): Row => ({
      team_id: team,
      outing_id: outingId,
      location_id: location,
      service_date: '2031-05-14',
      position: 0,
      ...over,
    });

    it('holds the outing, the bag, its day and its place in the outing’s order', async () => {
      expect(await columnsOf(db.owner, 'bag_outing_bags')).toEqual([
        'team_id uuid not null',
        'outing_id uuid not null',
        'location_id uuid not null',
        'service_date date not null',
        'position integer not null',
        'created_at timestamp with time zone not null = now()',
      ]);
    });

    it('takes a bag on one outing a day', async () => {
      const morning = await madeOuting();
      const evening = await madeOuting();
      const tomorrow = await madeOuting({ service_date: '2031-05-15' });
      const id = await bag();
      expect(await put('bag_outing_bags', onOuting(morning, id))).toBeNull();
      for (const owner of [false, true]) {
        expect(
          await put('bag_outing_bags', onOuting(evening, id), { owner }),
          owner ? 'as the owner' : 'as the app role',
        ).toEqual({
          code: UNIQUE,
          constraint: 'bag_outing_bags_one_route_a_day',
        });
      }
      // The next day it goes out again, and another bag goes on the evening run.
      expect(await put('bag_outing_bags', onOuting(tomorrow, id, { service_date: '2031-05-15' }))).toBeNull();
      expect(await put('bag_outing_bags', onOuting(evening, await bag()))).toBeNull();
    });

    it('keeps its outing’s day, so the one-a-day key reads the day the bag goes out', async () => {
      const id = await madeOuting();
      expect(await put('bag_outing_bags', onOuting(id, await bag(), { service_date: '2031-05-15' }))).toEqual(
        {
          code: FOREIGN_KEY,
          constraint: 'bag_outing_bags_team_id_outing_id_service_date_fkey',
        },
      );
    });

    it('takes a bag of its own team, never team stock, on an outing of its own team', async () => {
      const id = await madeOuting();
      const constraint = 'bag_outing_bags_team_id_location_id_fkey';
      expect(await put('bag_outing_bags', onOuting(id, await teamStockOf(team)))).toEqual({
        code: FOREIGN_KEY,
        constraint,
      });
      const theirs = await bag(otherTeam);
      expect(await put('bag_outing_bags', onOuting(id, theirs))).toEqual({ code: FOREIGN_KEY, constraint });
      expect(await put('bag_outing_bags', onOuting(id, theirs), { owner: true })).toEqual({
        code: FOREIGN_KEY,
        constraint,
      });
      const theirOuting = await madeOuting({ team_id: otherTeam });
      expect(await put('bag_outing_bags', onOuting(theirOuting, await bag()), { owner: true })).toEqual({
        code: FOREIGN_KEY,
        constraint: 'bag_outing_bags_team_id_outing_id_service_date_fkey',
      });
    });

    it('orders an outing’s bags, one at each place from 0', async () => {
      const id = await madeOuting();
      expect(await put('bag_outing_bags', onOuting(id, await bag(), { position: -1 }))).toEqual({
        code: CHECK,
        constraint: 'bag_outing_bags_position_check',
      });
      expect(await put('bag_outing_bags', onOuting(id, await bag(), { position: 0 }))).toBeNull();
      expect(await put('bag_outing_bags', onOuting(id, await bag(), { position: 0 }))).toEqual({
        code: UNIQUE,
        constraint: 'bag_outing_bags_position',
      });
      expect(await put('bag_outing_bags', onOuting(id, await bag(), { position: 1 }))).toBeNull();
    });

    it('is written once: never changed or deleted', async () => {
      const id = await madeOuting();
      expect(await put('bag_outing_bags', onOuting(id, await bag()))).toBeNull();
      for (const statement of [
        (tx: Sql | TransactionSql) =>
          tx`update sineobex.bag_outing_bags set position = 5 where outing_id = ${id}`,
        (tx: Sql | TransactionSql) => tx`delete from sineobex.bag_outing_bags where outing_id = ${id}`,
      ]) {
        expect(await refusal(inTeam(statement))).toEqual({ code: DENIED });
        expect(await refusal(statement(db.owner))).toEqual({ code: DENIED });
      }
      expect(await rights(db.owner, 'bag_outing_bags')).toEqual({
        read: true,
        add: true,
        change: false,
        remove: false,
      });
    });
  });

  it('hides each team’s rows from another team, and takes none written across teams', async () => {
    const location = await bag();
    const id = await madeOuting();
    expect(await put('bag_outing_members', { team_id: team, outing_id: id, user_id: lead })).toBeNull();
    expect(
      await put('bag_outing_bags', {
        team_id: team,
        outing_id: id,
        location_id: location,
        service_date: '2031-05-14',
        position: 0,
      }),
    ).toBeNull();
    const seen = (teamId: string) =>
      as(teamId, async (tx) =>
        Object.fromEntries(
          await Promise.all(
            ['stock_locations', 'bag_outings', 'bag_outing_members', 'bag_outing_bags'].map(async (table) => {
              const rows = await tx<{ teamId: string }[]>`
                select distinct team_id as "teamId" from ${tx(`sineobex.${table}`)}`;
              return [table, rows.map((r) => r.teamId)];
            }),
          ),
        ),
      );
    expect(await seen(team)).toEqual({
      stock_locations: [team],
      bag_outings: [team],
      bag_outing_members: [team],
      bag_outing_bags: [team],
    });
    const there = await seen(otherTeam);
    for (const [table, teams] of Object.entries(there)) expect(teams, table).not.toContain(team);
    // Acting in the other team, nobody writes into this one, and nobody changes what is here.
    const preset = await insertPreset(db.owner, team);
    expect(
      await put(
        'stock_locations',
        { id: preset, team_id: team, kind: 'bag', bag_id: preset },
        { teamId: otherTeam },
      ),
    ).toEqual({ code: DENIED });
    expect(await put('bag_outings', outing(), { teamId: otherTeam })).toEqual({ code: DENIED });
    expect(
      await put(
        'bag_outing_members',
        { team_id: team, outing_id: id, user_id: worker },
        { teamId: otherTeam },
      ),
    ).toEqual({ code: DENIED });
    expect(
      await put(
        'bag_outing_bags',
        { team_id: team, outing_id: id, location_id: await bag(), service_date: '2031-05-14', position: 1 },
        { teamId: otherTeam },
      ),
    ).toEqual({ code: DENIED });
    const changedThere = await as(otherTeam, async (tx) => [
      ...(await tx`update sineobex.stock_locations set owner_user_id = ${worker} where id = ${location} returning id`),
      ...(await tx`update sineobex.bag_outings set ended_at = now(), ended_by = ${worker} where id = ${id} returning id`),
    ]);
    expect(changedThere).toEqual([]);
    expect(await outingRow(id)).toMatchObject({ ended_at: null, ended_by: null });
  });

  it('takes and gives back a row of any team to a platform-scope request', async () => {
    const preset = await insertPreset(db.owner, team);
    const seen = await asApp(db.appUrl, { userId: worker, platform: true }, async (tx) => {
      await tx`insert into sineobex.stock_locations ${tx({ id: preset, team_id: team, kind: 'bag', bag_id: preset })}`;
      return tx<
        { teamId: string }[]
      >`select team_id as "teamId" from sineobex.stock_locations where id = ${preset}`;
    });
    expect(seen).toEqual([{ teamId: team }]);
  });

  it('has the keys other tables point at and the indexes the reads use', async () => {
    const indexes = await db.owner<{ table: string; name: string; definition: string }[]>`
      select t.relname as table, c.relname as name,
             regexp_replace(pg_get_indexdef(i.indexrelid), '^.* USING ', '') as definition
      from pg_index i join pg_class c on c.oid = i.indexrelid join pg_class t on t.oid = i.indrelid
      join pg_namespace n on n.oid = t.relnamespace
      where n.nspname = 'sineobex'
        and t.relname in ('stock_locations', 'bag_outings', 'bag_outing_members', 'bag_outing_bags')
      order by t.relname collate "C", c.relname collate "C"`;
    expect(indexes).toEqual([
      {
        table: 'bag_outing_bags',
        name: 'bag_outing_bags_one_route_a_day',
        definition: 'btree (team_id, location_id, service_date)',
      },
      {
        table: 'bag_outing_bags',
        name: 'bag_outing_bags_pkey',
        definition: 'btree (team_id, outing_id, location_id)',
      },
      {
        table: 'bag_outing_bags',
        name: 'bag_outing_bags_position',
        definition: 'btree (team_id, outing_id, "position")',
      },
      {
        table: 'bag_outing_members',
        name: 'bag_outing_members_pkey',
        definition: 'btree (team_id, outing_id, user_id)',
      },
      {
        table: 'bag_outing_members',
        name: 'bag_outing_members_user',
        definition: 'btree (team_id, user_id)',
      },
      { table: 'bag_outings', name: 'bag_outings_day', definition: 'btree (team_id, service_date)' },
      { table: 'bag_outings', name: 'bag_outings_pkey', definition: 'btree (id)' },
      {
        table: 'bag_outings',
        name: 'bag_outings_team_id_id_service_date_key',
        definition: 'btree (team_id, id, service_date)',
      },
      { table: 'bag_outings', name: 'bag_outings_team_id_key', definition: 'btree (team_id, id)' },
      { table: 'stock_locations', name: 'stock_locations_pkey', definition: 'btree (id)' },
      {
        table: 'stock_locations',
        name: 'stock_locations_team_id_bag_id_key',
        definition: 'btree (team_id, bag_id)',
      },
      { table: 'stock_locations', name: 'stock_locations_team_id_key', definition: 'btree (team_id, id)' },
      {
        table: 'stock_locations',
        name: 'stock_locations_team_stock',
        definition: "btree (team_id) WHERE (kind = 'team_stock'::text)",
      },
    ]);
  });

  it('has its triggers: the end’s guard, and written-once members and bags', async () => {
    const triggers = await db.owner<{ table: string; name: string; fn: string }[]>`
      select c.relname as table, t.tgname as name, p.proname as fn
      from pg_trigger t join pg_proc p on p.oid = t.tgfoid join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'sineobex' and not t.tgisinternal
        and c.relname in ('stock_locations', 'bag_outings', 'bag_outing_members', 'bag_outing_bags')
      order by c.relname collate "C", t.tgname collate "C"`;
    expect(triggers).toEqual([
      { table: 'bag_outing_bags', name: 'bag_outing_bags_append_only', fn: 'forbid_mutation' },
      { table: 'bag_outing_members', name: 'bag_outing_members_append_only', fn: 'forbid_mutation' },
      { table: 'bag_outings', name: 'bag_outings_one_end', fn: 'guard_outing_end' },
    ]);
  });
});

async function rights(owner: Sql, table: string) {
  const name = `sineobex.${table}`;
  const [row] = await owner<{ read: boolean; add: boolean; change: boolean; remove: boolean }[]>`
    select has_table_privilege('sineobex_app', ${name}, 'select') as read,
           has_table_privilege('sineobex_app', ${name}, 'insert') as add,
           has_table_privilege('sineobex_app', ${name}, 'update') as change,
           has_table_privilege('sineobex_app', ${name}, 'delete') as remove`;
  return row;
}

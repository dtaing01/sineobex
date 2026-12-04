import { randomUUID } from 'node:crypto';
import type { Sql, TransactionSql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createScratchDatabase, type ScratchDatabase } from '../src/testing.ts';
import { asApp, makeTeam, makeUser, refusal } from './helpers.ts';

// 0031: push tokens and the push outbox (phase 6 design 4.5, 7). A token belongs to a phone of its
// own team, one phone a token within a team; the outbox holds one row a team, person, sentence and
// hour, and nothing in it can hold a patient, an item or free text. Made-up people and phones only.

/** A fixed morning: no test reads the clock. */
const at = (minute: number) => new Date(Date.UTC(2025, 0, 6, 9, minute));

const CHECK = '23514';
const FOREIGN_KEY = '23503';
const NOT_NULL = '23502';
const UNIQUE = '23505';
const DENIED = '42501';
type Row = Record<string, unknown>;

async function insertDevice(owner: Sql, team: string, user: string): Promise<string> {
  const id = randomUUID();
  await owner`insert into sineobex.devices (id, team_id, user_id, platform, app_version, public_key)
              values (${id}, ${team}, ${user}, 'android', 'test', ${'A'.repeat(43)})`;
  return id;
}

/** Each column as `name type[ not null][ = default]`, in order. */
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

async function rights(owner: Sql, table: string) {
  const name = `sineobex.${table}`;
  const [row] = await owner<{ read: boolean; add: boolean; change: boolean; remove: boolean }[]>`
    select has_table_privilege('sineobex_app', ${name}, 'select') as read,
           has_table_privilege('sineobex_app', ${name}, 'insert') as add,
           has_table_privilege('sineobex_app', ${name}, 'update') as change,
           has_table_privilege('sineobex_app', ${name}, 'delete') as remove`;
  return row;
}

describe('0031 push tokens and the outbox', () => {
  let db: ScratchDatabase;
  let team: string;
  let otherTeam: string;
  let worker: string;
  let lead: string;
  let device: string;
  let secondDevice: string;
  let theirDevice: string;

  const as = <T>(teamId: string, run: (tx: TransactionSql) => Promise<T>) =>
    asApp(db.appUrl, { teamId, userId: worker }, run);
  const inTeam = <T>(run: (tx: TransactionSql) => Promise<T>) => as(team, run);
  /** One insert into `table`, as the app role in a team or as the owner, whom no policy stops. */
  const put = (table: string, row: Row, { teamId = team, owner = false } = {}) =>
    refusal(
      owner
        ? db.owner`insert into ${db.owner(`sineobex.${table}`)} ${db.owner(row)}`
        : as(teamId, (tx) => tx`insert into ${tx(`sineobex.${table}`)} ${tx(row)}`),
    );

  let tokens = 0;
  // A token as a provider gives one: long, opaque, no spaces.
  const token = (over: Row = {}): Row => ({
    team_id: team,
    device_id: device,
    user_id: worker,
    platform: 'android',
    token: `demo-token-${++tokens}:${'x'.repeat(140)}`,
    ...over,
  });
  let hours = 0;
  // A row queuePush writes: a person, a sentence and the UTC hour it fell in, which make its dedupe
  // key. Each row falls in the next hour of March, so no two meet on the key unless a case says so.
  const queued = (over: Row = {}): Row => {
    const row: Row = {
      team_id: team,
      user_id: worker,
      message_key: 'stock_alert',
      not_before: at(0),
      ...over,
    };
    const hour = new Date(Date.UTC(2025, 2, 1, hours++)).toISOString().slice(0, 13);
    return { dedupe_key: `${row.user_id as string}:${row.message_key as string}:${hour}`, ...row };
  };

  beforeAll(async () => {
    db = await createScratchDatabase();
    team = await makeTeam(db.owner, 'Push Team');
    otherTeam = await makeTeam(db.owner, 'Push Other Team');
    worker = await makeUser(db.owner, 'push-worker@example.com');
    lead = await makeUser(db.owner, 'push-lead@example.com');
    device = await insertDevice(db.owner, team, worker);
    secondDevice = await insertDevice(db.owner, team, lead);
    theirDevice = await insertDevice(db.owner, otherTeam, worker);
  });
  afterAll(() => db.drop());

  describe('device_push_tokens', () => {
    it('holds a phone’s token, its platform and who registered it', async () => {
      expect(await columnsOf(db.owner, 'device_push_tokens')).toEqual([
        'team_id uuid not null',
        'device_id uuid not null',
        'user_id uuid not null',
        'platform text not null',
        'token text not null',
        'updated_at timestamp with time zone not null = now()',
        'created_at timestamp with time zone not null = now()',
      ]);
    });

    it('takes a token from the app role and gives it back', async () => {
      const row = token({ device_id: secondDevice, user_id: lead, platform: 'ios' });
      expect(await put('device_push_tokens', row)).toBeNull();
      const found = await inTeam(
        (tx) => tx`select device_id, user_id, platform, token from sineobex.device_push_tokens
                   where team_id = ${team} and device_id = ${secondDevice}`,
      );
      expect(found).toEqual([{ device_id: secondDevice, user_id: lead, platform: 'ios', token: row.token }]);
    });

    it('is a token of 1 to 4096 characters with no space, for Android or iOS', async () => {
      const fresh = async () => {
        const id = await insertDevice(db.owner, team, worker);
        return (over: Row) => token({ device_id: id, ...over });
      };
      const long = await fresh();
      for (const value of ['', 'demo token', 'demo\ttoken', ' demo', 'x'.repeat(4097)]) {
        expect(await put('device_push_tokens', long({ token: value })), `${value.length}`).toEqual({
          code: CHECK,
          constraint: 'device_push_tokens_token_check',
        });
      }
      expect(await put('device_push_tokens', long({ token: 'x'.repeat(4096) }))).toBeNull();
      const other = await fresh();
      for (const platform of ['other', 'web', 'Android']) {
        expect(await put('device_push_tokens', other({ platform })), platform).toEqual({
          code: CHECK,
          constraint: 'device_push_tokens_platform_check',
        });
      }
      for (const column of [
        'team_id',
        'device_id',
        'user_id',
        'platform',
        'token',
        'updated_at',
        'created_at',
      ]) {
        expect(await put('device_push_tokens', other({ [column]: null }), { owner: true }), column).toEqual({
          code: NOT_NULL,
        });
      }
    });

    it('is one token a phone, and a token is one phone’s within its team', async () => {
      const phone = await insertDevice(db.owner, team, worker);
      const first = token({ device_id: phone });
      expect(await put('device_push_tokens', first)).toBeNull();
      expect(await put('device_push_tokens', token({ device_id: phone }))).toEqual({
        code: UNIQUE,
        constraint: 'device_push_tokens_pkey',
      });
      const another = await insertDevice(db.owner, team, lead);
      expect(await put('device_push_tokens', token({ device_id: another, token: first.token }))).toEqual({
        code: UNIQUE,
        constraint: 'device_push_tokens_team_id_token_key',
      });
      // A phone the person signs in to on another team holds the same token there.
      const elsewhere = await insertDevice(db.owner, otherTeam, worker);
      expect(
        await put(
          'device_push_tokens',
          token({ team_id: otherTeam, device_id: elsewhere, token: first.token }),
          {
            teamId: otherTeam,
          },
        ),
      ).toBeNull();
    });

    it('takes the token over: the next person registered on the phone replaces the row', async () => {
      const phone = await insertDevice(db.owner, team, worker);
      const first = token({ device_id: phone });
      expect(await put('device_push_tokens', first)).toBeNull();
      // As the token route registers one: the team's other rows holding it go, then this phone's row
      // is written or replaced.
      await inTeam(async (tx) => {
        await tx`delete from sineobex.device_push_tokens where team_id = ${team} and token = ${first.token as string}
                 and device_id <> ${phone}`;
        await tx`insert into sineobex.device_push_tokens ${tx(token({ device_id: phone, user_id: lead }))}
                 on conflict (team_id, device_id)
                 do update set user_id = excluded.user_id, token = excluded.token, platform = excluded.platform`;
      });
      const [row] = await db.owner<{ userId: string; moved: boolean }[]>`
        select user_id as "userId", updated_at > created_at as moved from sineobex.device_push_tokens
        where team_id = ${team} and device_id = ${phone}`;
      expect(row).toEqual({ userId: lead, moved: true });
    });

    it('names a phone of its own team, and a person', async () => {
      const constraint = 'device_push_tokens_team_id_device_id_fkey';
      expect(await put('device_push_tokens', token({ device_id: theirDevice }))).toEqual({
        code: FOREIGN_KEY,
        constraint,
      });
      // As the owner, which no policy stops: the key holds the team.
      expect(await put('device_push_tokens', token({ device_id: theirDevice }), { owner: true })).toEqual({
        code: FOREIGN_KEY,
        constraint,
      });
      const phone = await insertDevice(db.owner, team, worker);
      expect(
        await put('device_push_tokens', token({ device_id: phone, user_id: randomUUID() }), { owner: true }),
      ).toEqual({
        code: FOREIGN_KEY,
        constraint: 'device_push_tokens_user_id_fkey',
      });
    });

    it('may be written, changed and deleted by the app role: a sign-out or a wipe drops it', async () => {
      expect(await rights(db.owner, 'device_push_tokens')).toEqual({
        read: true,
        add: true,
        change: true,
        remove: true,
      });
    });
  });

  describe('push_outbox', () => {
    it('holds IDs, a listed sentence, numbers, times and codes, and nothing that could name a patient', async () => {
      expect(await columnsOf(db.owner, 'push_outbox')).toEqual([
        'id uuid not null = gen_random_uuid()',
        'team_id uuid not null',
        'user_id uuid not null',
        'message_key text not null',
        'count integer not null = 1',
        'not_before timestamp with time zone not null = now()',
        'dedupe_key text not null',
        'sent_at timestamp with time zone',
        'dropped_at timestamp with time zone',
        'attempts integer not null = 0',
        'last_error text',
        'created_at timestamp with time zone not null = now()',
      ]);
    });

    it('says one of the listed sentences', async () => {
      // A key holding a pattern's bracket too, though the dedupe key's check reads the key as one.
      for (const message_key of ['order_flagged', 'Stock_alert', '', 'stock(']) {
        expect(await put('push_outbox', queued({ message_key })), message_key).toEqual({
          code: CHECK,
          constraint: 'push_outbox_message_key_check',
        });
      }
      for (const message_key of ['stock_alert', 'note_incomplete', 'tasks_due']) {
        expect(await put('push_outbox', queued({ message_key })), message_key).toBeNull();
      }
    });

    it('is one row a team, person, sentence and hour: one person on two teams in one hour is two', async () => {
      const key = `${lead}:stock_alert:2025-01-06T10`;
      expect(await put('push_outbox', queued({ user_id: lead, dedupe_key: key }))).toBeNull();
      expect(await put('push_outbox', queued({ user_id: lead, dedupe_key: key }))).toEqual({
        code: UNIQUE,
        constraint: 'push_outbox_team_id_dedupe_key_key',
      });
      // A burst in the hour is the row already there, as queuePush writes it.
      const bumped = await inTeam(
        (tx) => tx<{ count: number }[]>`
          insert into sineobex.push_outbox ${tx(queued({ user_id: lead, dedupe_key: key }))}
          on conflict (team_id, dedupe_key) do update set count = sineobex.push_outbox.count + 1
          returning count`,
      );
      expect(bumped).toEqual([{ count: 2 }]);
      expect(
        await put('push_outbox', queued({ team_id: otherTeam, user_id: lead, dedupe_key: key }), {
          teamId: otherTeam,
        }),
      ).toBeNull();
      const rows = await db.owner<{ teamId: string; count: number }[]>`
        select team_id as "teamId", count from sineobex.push_outbox where dedupe_key = ${key}
        order by (team_id = ${team}) desc`;
      expect(rows).toEqual([
        { teamId: team, count: 2 },
        { teamId: otherTeam, count: 1 },
      ]);
    });

    it('keeps its dedupe key and its error to codes, never words', async () => {
      // The key is the row's own person, sentence and UTC hour, and nothing else.
      const hour = '2025-01-07T15';
      for (const dedupe_key of [
        'Demo.Person:Naloxone-kit:Pregnancy-test',
        'Demo_Person_has_hep_C.bag-North-loop',
        `${lead}:stock_alert:${hour}`, // another person's ID
        `${worker}:tasks_due:${hour}`, // another sentence's key
        `${worker}:stock_alert:2025-01-07`,
        `${worker}:stock_alert:${hour}:Demo-bag`,
        `Demo:${worker}:stock_alert:${hour}`,
        `${worker}:stock_alert:${hour}\n`,
        '',
      ]) {
        expect(await put('push_outbox', queued({ dedupe_key })), JSON.stringify(dedupe_key)).toEqual({
          code: CHECK,
          constraint: 'push_outbox_dedupe_key_check',
        });
      }
      expect(await put('push_outbox', queued({ dedupe_key: `${worker}:stock_alert:${hour}` }))).toBeNull();
      // An error is one of the drain's listed codes, never the provider's words or a name.
      for (const last_error of [
        'demo_person_naloxone_kit',
        '',
        'Unregistered',
        'UNREGISTERED',
        'invalid token',
        'not-registered',
      ]) {
        expect(
          await put('push_outbox', queued({ attempts: 1, last_error })),
          JSON.stringify(last_error),
        ).toEqual({ code: CHECK, constraint: 'push_outbox_last_error_check' });
      }
      for (const last_error of [
        'unregistered',
        'invalid_token',
        'sender_mismatch',
        'rate_limited',
        'provider_unavailable',
        'auth_failed',
        'provider_error',
      ]) {
        expect(await put('push_outbox', queued({ attempts: 1, last_error })), last_error).toBeNull();
      }
    });

    it('counts from 1, tries from 0, and is sent or dropped, not both', async () => {
      const row = (over: Row) => queued(over);
      expect(await put('push_outbox', row({ count: 0 }))).toEqual({
        code: CHECK,
        constraint: 'push_outbox_count_check',
      });
      expect(await put('push_outbox', row({ attempts: -1 }))).toEqual({
        code: CHECK,
        constraint: 'push_outbox_attempts_check',
      });
      expect(await put('push_outbox', row({ sent_at: at(5), dropped_at: at(5) }))).toEqual({
        code: CHECK,
        constraint: 'push_outbox_sent_or_dropped',
      });
      expect(await put('push_outbox', row({ sent_at: at(5) }))).toBeNull();
      expect(await put('push_outbox', row({ dropped_at: at(5) }))).toBeNull();
      for (const column of [
        'team_id',
        'user_id',
        'message_key',
        'count',
        'not_before',
        'dedupe_key',
        'attempts',
      ]) {
        expect(await put('push_outbox', row({ [column]: null }), { owner: true }), column).toEqual({
          code: NOT_NULL,
        });
      }
    });

    it('names a person, and the team it was queued in', async () => {
      expect(
        await put('push_outbox', queued({ user_id: randomUUID() }), {
          owner: true,
        }),
      ).toEqual({
        code: FOREIGN_KEY,
        constraint: 'push_outbox_user_id_fkey',
      });
      expect(
        await put('push_outbox', queued({ team_id: randomUUID() }), {
          owner: true,
        }),
      ).toEqual({
        code: FOREIGN_KEY,
        constraint: 'push_outbox_team_id_fkey',
      });
    });

    it('may be written and changed by the app role, as the drain marks what it sent', async () => {
      expect(await rights(db.owner, 'push_outbox')).toEqual({
        read: true,
        add: true,
        change: true,
        remove: true,
      });
    });
  });

  it('hides each team’s tokens and messages, and takes none written across teams', async () => {
    const seen = (teamId: string) =>
      as(teamId, async (tx) => ({
        tokens: (
          await tx<{ t: string }[]>`select distinct team_id as t from sineobex.device_push_tokens`
        ).map((r) => r.t),
        outbox: (await tx<{ t: string }[]>`select distinct team_id as t from sineobex.push_outbox`).map(
          (r) => r.t,
        ),
      }));
    const phone = await insertDevice(db.owner, team, worker);
    expect(await put('device_push_tokens', token({ device_id: phone }))).toBeNull();
    expect(await put('push_outbox', queued())).toBeNull();
    expect(await seen(team)).toEqual({ tokens: [team], outbox: [team] });
    const theirs = await seen(otherTeam);
    expect(theirs.tokens).not.toContain(team);
    expect(theirs.outbox).not.toContain(team);
    expect(await put('device_push_tokens', token({ device_id: phone }), { teamId: otherTeam })).toEqual({
      code: DENIED,
    });
    expect(await put('push_outbox', queued(), { teamId: otherTeam })).toEqual({
      code: DENIED,
    });
    const dropped = await as(
      otherTeam,
      (tx) => tx`delete from sineobex.device_push_tokens where team_id = ${team} returning device_id`,
    );
    expect(dropped).toEqual([]);
  });

  it('has the keys and indexes the routes and the drain read', async () => {
    const indexes = await db.owner<{ name: string; definition: string }[]>`
      select c.relname as name, regexp_replace(pg_get_indexdef(i.indexrelid), '^.* USING ', '') as definition
      from pg_index i join pg_class c on c.oid = i.indexrelid
      where i.indrelid in ('sineobex.device_push_tokens'::regclass, 'sineobex.push_outbox'::regclass)
      order by c.relname collate "C"`;
    expect(indexes).toEqual([
      { name: 'device_push_tokens_pkey', definition: 'btree (team_id, device_id)' },
      { name: 'device_push_tokens_team_id_token_key', definition: 'btree (team_id, token)' },
      { name: 'device_push_tokens_user', definition: 'btree (team_id, user_id)' },
      {
        name: 'push_outbox_due',
        definition: 'btree (team_id, not_before) WHERE ((sent_at IS NULL) AND (dropped_at IS NULL))',
      },
      { name: 'push_outbox_pkey', definition: 'btree (id)' },
      { name: 'push_outbox_team_id_dedupe_key_key', definition: 'btree (team_id, dedupe_key)' },
      { name: 'push_outbox_team_id_key', definition: 'btree (team_id, id)' },
    ]);
  });
});

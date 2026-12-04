import { randomUUID } from 'node:crypto';
import { takeRevision } from '@sineobex/forms';
import type { Sql, TransactionSql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createScratchDatabase, type ScratchDatabase } from '../src/testing.ts';
import { asApp, makeTeam, makeUser, refusal } from './helpers.ts';

// 0028: the stock ledger (phase 6 design 4.2). A movement is written once and never changed; a
// balance is the sum of its movements, kept by the movements' trigger and by nothing else, with
// whether the bag lists the item; and a stock alert is opened once of a kind and closed once.
// Made-up people, bags and items only.

const CHECK = '23514';
const FOREIGN_KEY = '23503';
const NOT_NULL = '23502';
const UNIQUE = '23505';
const DENIED = '42501';
type Row = Record<string, unknown>;

/** The reasons, and what a count is (design 4.2). */
const COUNTS = ['setup_count', 'recount', 'not_carried'];
const FROM_ORDERS = ['dispense', 'void'];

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

/** A bag's location, as the server makes it: its ID is its preset's. */
async function insertBag(owner: Sql, team: string): Promise<string> {
  const id = await insertPreset(owner, team, 'bag');
  await owner`insert into sineobex.stock_locations (id, team_id, kind, bag_id) values (${id}, ${team}, 'bag', ${id})`;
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

async function rights(owner: Sql, table: string) {
  const name = `sineobex.${table}`;
  const [row] = await owner<{ read: boolean; add: boolean; change: boolean; remove: boolean }[]>`
    select has_table_privilege('sineobex_app', ${name}, 'select') as read,
           has_table_privilege('sineobex_app', ${name}, 'insert') as add,
           has_table_privilege('sineobex_app', ${name}, 'update') as change,
           has_table_privilege('sineobex_app', ${name}, 'delete') as remove`;
  return row;
}

/** A small seeded generator, so a failing walk is the same walk every run. */
function generator(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

/** Fixed instants long past, so every movement is dated before the server receives it. */
const at = (minute: number) => new Date(Date.UTC(2025, 0, 6, 9, minute));

describe('0028 stock movements, balances and alerts', () => {
  let db: ScratchDatabase;
  let team: string;
  let otherTeam: string;
  let worker: string;
  let device: string;
  let otherDevice: string;
  let bag: string;
  let teamStock: string;
  let item: string;
  let otherBag: string;
  let otherItem: string;
  let otherTeamStock: string;
  const visits: Record<string, string> = {};

  const as = <T>(teamId: string, run: (tx: TransactionSql) => Promise<T>) =>
    asApp(db.appUrl, { teamId, userId: worker }, run);
  const inTeam = <T>(run: (tx: TransactionSql) => Promise<T>) => as(team, run);

  /**
   * The order a dispense or a void names: one of the team's own, given on a visit of the team (0029),
   * of the item, bag and quantity its movement moves (a bag of null is team stock). A void's order is
   * voided already, as the sync write voids it before it moves stock.
   */
  const orderFor = async ({
    teamId = team,
    itemId,
    location = null,
    quantity = 1,
    voided = false,
  }: {
    teamId?: string;
    itemId?: string;
    location?: string | null;
    quantity?: number;
    voided?: boolean;
  } = {}) => {
    const id = randomUUID();
    await db.owner`
      insert into sineobex.encounter_orders
        (id, team_id, encounter_id, item_id, item_version, quantity, location_id, source, ordered_at, author_user_id,
         clock_verified, void_reason, voided_by, voided_at)
      values (${id}, ${teamId}, ${visits[teamId]!}, ${itemId ?? (teamId === team ? item : otherItem)}, 1, ${quantity},
              ${location}, 'manual', ${at(0)}, ${worker}, true, ${voided ? 'Demo: wrong bag' : null},
              ${voided ? worker : null}, ${voided ? at(30) : null})`;
    return id;
  };
  /** An order's void as the sync write makes it, with its bookkeeping, before the void's movement. */
  const voidOrder = (orderId: string, voidedAt: Date) =>
    inTeam(
      (tx) => tx`
        update sineobex.encounter_orders
        set void_reason = 'Demo: wrong bag', voided_by = ${worker}, voided_at = ${voidedAt}, version = version + 1,
            field_versions = field_versions || ${tx.json({ voided: 1 })},
            field_meta = field_meta || ${tx.json({ voided: { by: worker, at: voidedAt.toISOString(), changeId: null } })}
        where id = ${orderId}`,
    );

  /** A whole movement, as the server writes a restock's: received at team stock... at the bag. */
  const movement = (over: Row = {}): Row => ({
    id: randomUUID(),
    team_id: team,
    location_id: bag,
    item_id: item,
    quantity: 4,
    reason: 'received',
    effective_at: at(0),
    recorded_by: worker,
    clock_verified: true,
    ...over,
  });
  const put = (table: string, row: Row, { teamId = team, owner = false } = {}) =>
    refusal(
      owner
        ? db.owner`insert into ${db.owner(`sineobex.${table}`)} ${db.owner(row)}`
        : as(teamId, (tx) => tx`insert into ${tx(`sineobex.${table}`)} ${tx(row)}`),
    );
  const refused = (over: Row, options: { teamId?: string; owner?: boolean } = {}) =>
    put('stock_movements', movement(over), options);
  const made = async (over: Row = {}) => {
    const row = movement(over);
    expect(await put('stock_movements', row)).toBeNull();
    return row.id as string;
  };
  /**
   * A dispense as the writer makes one: its order's quantity taken away at its order's bag, for an
   * order of its own made to match; at team stock unless a location is given.
   */
  const dispense = async (over: Row = {}) => {
    const line = { location_id: teamStock, item_id: item, quantity: -1, ...over };
    return made({
      ...line,
      reason: 'dispense',
      order_id: await orderFor({
        itemId: line.item_id as string,
        location: line.location_id === teamStock ? null : (line.location_id as string),
        quantity: -(line.quantity as number),
      }),
    });
  };
  const balanceOf = async (location: string, itemId = item) =>
    (
      await db.owner<{ quantity: number; carried: boolean }[]>`
        select quantity, carried from sineobex.stock_balances
        where team_id = ${team} and location_id = ${location} and item_id = ${itemId}`
    )[0] ?? null;
  /** Every balance that is not the sum of its movements, and every sum with no balance. */
  const drift = async () =>
    db.owner<{ locationId: string; itemId: string; quantity: number | null; total: number | null }[]>`
      select location_id as "locationId", item_id as "itemId", b.quantity, m.total
      from sineobex.stock_balances b
      full join (select team_id, location_id, item_id, sum(quantity)::int as total
                 from sineobex.stock_movements group by team_id, location_id, item_id) m
        using (team_id, location_id, item_id)
      where b.quantity is distinct from m.total`;

  beforeAll(async () => {
    db = await createScratchDatabase();
    team = await makeTeam(db.owner, 'Ledger Team');
    otherTeam = await makeTeam(db.owner, 'Ledger Other Team');
    worker = await makeUser(db.owner, 'ledger-worker@example.com');
    device = await insertDevice(db.owner, team, worker);
    otherDevice = await insertDevice(db.owner, otherTeam, worker);
    bag = await insertBag(db.owner, team);
    teamStock = randomUUID();
    await db.owner`insert into sineobex.stock_locations (id, team_id, kind) values (${teamStock}, ${team}, 'team_stock')`;
    item = await insertPreset(db.owner, team, 'item');
    otherBag = await insertBag(db.owner, otherTeam);
    otherItem = await insertPreset(db.owner, otherTeam, 'item');
    otherTeamStock = randomUUID();
    await db.owner`insert into sineobex.stock_locations (id, team_id, kind) values (${otherTeamStock}, ${otherTeam}, 'team_stock')`;
    for (const teamId of [team, otherTeam]) {
      visits[teamId] = randomUUID();
      await db.owner`insert into sineobex.encounters (id, team_id, kind, author_user_id, started_at)
                     values (${visits[teamId]}, ${teamId}, 'medical', ${worker}, ${at(0)})`;
    }
  });
  afterAll(() => db.drop());

  describe('stock_movements', () => {
    it('holds where, what, how many and why, its act, its outing, its times and who', async () => {
      expect(await columnsOf(db.owner, 'stock_movements')).toEqual([
        'id uuid not null = gen_random_uuid()',
        'team_id uuid not null',
        'location_id uuid not null',
        'item_id uuid not null',
        'quantity integer not null',
        'reason text not null',
        'order_id uuid',
        'absorbs_movement_id uuid',
        'pair_id uuid',
        'counted integer',
        'note text',
        'act_id uuid',
        'outing_id uuid',
        'effective_at timestamp with time zone not null',
        'recorded_by uuid not null',
        'clock_verified boolean not null',
        'device_id uuid',
        'change_id uuid',
        'received_at timestamp with time zone not null = now()',
        'created_at timestamp with time zone not null = now()',
      ]);
    });

    it('refuses a movement with a part missing', async () => {
      const required = ['id', 'team_id', 'location_id', 'item_id', 'quantity', 'reason', 'effective_at'];
      for (const column of [...required, 'recorded_by', 'clock_verified', 'received_at', 'created_at']) {
        expect(await refused({ [column]: null }, { owner: true }), column).toEqual({ code: NOT_NULL });
      }
      const { clock_verified: _c, ...unsaid } = movement();
      expect(await put('stock_movements', unsaid), 'no clock_verified').toEqual({ code: NOT_NULL });
    });

    it('moves for one of nine reasons', async () => {
      for (const reason of ['restock', 'Dispense', 'count', 'adjustment', '']) {
        expect(await refused({ reason }), reason).toEqual({
          code: CHECK,
          constraint: 'stock_movements_reason_check',
        });
      }
    });

    it('moves between −9999 and 9999, and 0 only for a count or an item no longer carried', async () => {
      const range = { code: CHECK, constraint: 'stock_movements_quantity_check' };
      expect(await refused({ quantity: 10_000 })).toEqual(range);
      // An order's quantity is 1 to 999 (0029), so the far end of the range is a restock's.
      const out = { reason: 'restock_out', location_id: teamStock };
      expect(await refused({ ...out, quantity: -10_000 })).toEqual(range);
      expect(await refused({ quantity: 9999 })).toBeNull();
      expect(await refused({ ...out, quantity: -9999 })).toBeNull();
      const zero = { code: CHECK, constraint: 'stock_movements_zero_only_counted' };
      for (const reason of ['received', 'restock_in', 'restock_out']) {
        expect(await refused({ reason, quantity: 0 }), reason).toEqual(zero);
      }
      // A dispense or a void moves its order's quantity, never 0, and an absorbing row the opposite of
      // the one it absorbs: 0029's guard refuses each before any check runs.
      const ordered = { code: CHECK, constraint: 'stock_movements_order_quantity' };
      const fromStock = { location_id: teamStock, quantity: 0 };
      expect(await refused({ ...fromStock, reason: 'dispense', order_id: await orderFor() })).toEqual(
        ordered,
      );
      expect(
        await refused({ ...fromStock, reason: 'void', order_id: await orderFor({ voided: true }) }),
      ).toEqual(ordered);
      const dispensed = await dispense();
      expect(
        await refused({ ...fromStock, reason: 'count_absorbed', absorbs_movement_id: dispensed }),
      ).toEqual({ code: CHECK, constraint: 'stock_movements_absorbs_opposite' });
      // A count's line that matches the balance is a row of 0, and so is an item no longer carried
      // that the bag held none of (design 4.2; review finding DP5).
      expect(await refused({ reason: 'setup_count', quantity: 0, counted: 4 })).toBeNull();
      expect(
        await refused({ reason: 'recount', quantity: 0, counted: 4, note: 'Demo: counted again' }),
      ).toBeNull();
      expect(
        await refused({ reason: 'not_carried', quantity: 0, counted: 0, note: 'Demo: not kept' }),
      ).toBeNull();
    });

    it('names its order exactly for a dispense or a void, and moves once a reason an order', async () => {
      const TIED = { code: CHECK, constraint: 'stock_movements_order_with_reason' };
      expect(await refused({ reason: 'dispense', quantity: -1 })).toEqual(TIED);
      expect(await refused({ reason: 'void', quantity: 1 })).toEqual(TIED);
      expect(await refused({ reason: 'received', order_id: await orderFor() })).toEqual(TIED);
      const order = await orderFor({ location: bag, quantity: 2 });
      expect(await refused({ reason: 'dispense', quantity: -2, order_id: order })).toBeNull();
      // A replay writes nothing twice; the order's void is a reason of its own.
      for (const owner of [false, true]) {
        expect(await refused({ reason: 'dispense', quantity: -2, order_id: order }, { owner })).toEqual({
          code: UNIQUE,
          constraint: 'stock_movements_one_per_order',
        });
      }
      await voidOrder(order, at(30));
      expect(await refused({ reason: 'void', quantity: 2, order_id: order })).toBeNull();
      expect(await refused({ reason: 'void', quantity: 2, order_id: order })).toEqual({
        code: UNIQUE,
        constraint: 'stock_movements_one_per_order',
      });
    });

    it('names the movement it absorbs exactly when it is absorbed, and absorbs a movement once', async () => {
      const TIED = { code: CHECK, constraint: 'stock_movements_absorbs_with_reason' };
      const dispensed = await dispense({ location_id: bag, quantity: -3 });
      expect(await refused({ reason: 'count_absorbed', quantity: 3 })).toEqual(TIED);
      expect(await refused({ reason: 'received', quantity: 3, absorbs_movement_id: dispensed })).toEqual(
        TIED,
      );
      expect(
        await refused({ reason: 'count_absorbed', quantity: 3, absorbs_movement_id: randomUUID() }),
      ).toEqual({
        code: FOREIGN_KEY,
        constraint: 'stock_movements_absorbs_its_line',
      });
      expect(
        await refused({ reason: 'count_absorbed', quantity: 3, absorbs_movement_id: dispensed }),
      ).toBeNull();
      expect(
        await refused({ reason: 'count_absorbed', quantity: 3, absorbs_movement_id: dispensed }),
      ).toEqual({
        code: UNIQUE,
        constraint: 'stock_movements_absorbed_once',
      });
    });

    it('says what was counted exactly for a count, none for an item no longer carried', async () => {
      const TIED = { code: CHECK, constraint: 'stock_movements_counted_with_reason' };
      expect(await refused({ reason: 'setup_count', quantity: 2 })).toEqual(TIED);
      expect(await refused({ reason: 'recount', quantity: 2, note: 'Demo: counted again' })).toEqual(TIED);
      expect(await refused({ reason: 'not_carried', quantity: -2, note: 'Demo: not kept' })).toEqual(TIED);
      expect(await refused({ reason: 'received', quantity: 2, counted: 2 })).toEqual(TIED);
      expect(await refused({ reason: 'setup_count', quantity: 2, counted: -1 })).toEqual({
        code: CHECK,
        constraint: 'stock_movements_counted_check',
      });
      expect(
        await refused({ reason: 'not_carried', quantity: -2, counted: 1, note: 'Demo: not kept' }),
      ).toEqual({
        code: CHECK,
        constraint: 'stock_movements_not_carried_counts_none',
      });
      expect(await refused({ reason: 'setup_count', quantity: 2, counted: 6 })).toBeNull();
    });

    it('says why a count was corrected and why an item is no longer carried, in 3 to 300 characters', async () => {
      const TIED = { code: CHECK, constraint: 'stock_movements_note_with_reason' };
      expect(await refused({ reason: 'recount', quantity: 1, counted: 5 })).toEqual(TIED);
      expect(await refused({ reason: 'not_carried', quantity: -1, counted: 0 })).toEqual(TIED);
      // And nothing else says why: a note beside a dispense would sit by a patient's order in a
      // supply log read by people who may not read that order (design 7, 9).
      const given = { reason: 'dispense', quantity: -1, location_id: teamStock, order_id: await orderFor() };
      expect(await refused({ ...given, note: 'Demo: given at the camp' })).toEqual(TIED);
      expect(
        await refused({ reason: 'setup_count', quantity: 1, counted: 5, note: 'Demo: first count' }),
      ).toEqual(TIED);
      expect(
        await refused({
          reason: 'restock_out',
          quantity: -4,
          location_id: teamStock,
          note: 'Demo: to the bag',
        }),
      ).toEqual(TIED);
      expect(await refused({ reason: 'restock_in', quantity: 4, note: 'Demo: from team stock' })).toEqual(
        TIED,
      );
      expect(await refused(given)).toBeNull();
      const length = { code: CHECK, constraint: 'stock_movements_note_check' };
      for (const note of ['', 'no', '  no  ', 'é'.repeat(301)]) {
        expect(await refused({ reason: 'recount', quantity: 1, counted: 5, note }), `${note.length}`).toEqual(
          length,
        );
      }
      expect(await refused({ reason: 'recount', quantity: 1, counted: 5, note: 'é'.repeat(300) })).toBeNull();
      expect(await refused({ reason: 'setup_count', quantity: 1, counted: 5 })).toBeNull();
    });

    it('writes a line of an act once', async () => {
      const act = randomUUID();
      expect(await refused({ act_id: act })).toBeNull();
      expect(await refused({ act_id: act })).toEqual({
        code: UNIQUE,
        constraint: 'stock_movements_one_per_act',
      });
      // A restock's two rows share the act, at their own locations and reasons.
      expect(
        await refused({ act_id: act, reason: 'restock_out', quantity: -4, location_id: teamStock }),
      ).toBeNull();
      expect(await refused({ act_id: act, reason: 'restock_in', quantity: 4 })).toBeNull();
    });

    it('pairs the two rows of a restock, and nothing else', async () => {
      const TIED = { code: CHECK, constraint: 'stock_movements_pair_with_reason' };
      const pair = randomUUID();
      expect(await refused({ reason: 'received', pair_id: pair })).toEqual(TIED);
      expect(
        await refused({
          reason: 'dispense',
          quantity: -1,
          location_id: teamStock,
          order_id: await orderFor(),
          pair_id: pair,
        }),
      ).toEqual(TIED);
      expect(await refused({ reason: 'setup_count', quantity: 1, counted: 5, pair_id: pair })).toEqual(TIED);
      expect(
        await refused({ reason: 'restock_out', quantity: -4, location_id: teamStock, pair_id: pair }),
      ).toBeNull();
      expect(await refused({ reason: 'restock_in', quantity: 4, pair_id: pair })).toBeNull();
      // A restock from outside the team is a restock_in alone (design 5.2, TM-38).
      expect(await refused({ reason: 'restock_in', quantity: 4 })).toBeNull();
    });

    it('moves each reason its own way: a dispense and a restock out take away, a void, a restock in and a receipt add', async () => {
      const WAY = { code: CHECK, constraint: 'stock_movements_sign_by_reason' };
      expect(await refused({ reason: 'restock_out', quantity: 4, location_id: teamStock })).toEqual(WAY);
      expect(await refused({ reason: 'restock_in', quantity: -4 })).toEqual(WAY);
      expect(await refused({ reason: 'received', quantity: -4, location_id: teamStock })).toEqual(WAY);
      // An order the guard finds is held to its own quantity first; the check holds the way alone.
      expect(await refused({ reason: 'dispense', quantity: 1, order_id: randomUUID() })).toEqual(WAY);
      expect(await refused({ reason: 'void', quantity: -1, order_id: randomUUID() })).toEqual(WAY);
    });

    it('absorbs only a dispense or a void of its own line, by its opposite', async () => {
      // Review A's C2 and C3: a count's absorbing row named a receipt at another bag and item, with any
      // quantity, and another absorbing row.
      const dispensed = await dispense({ location_id: bag, quantity: -3 });
      const absorbing = { reason: 'count_absorbed' };
      const ORDERED = { code: CHECK, constraint: 'stock_movements_absorbs_order_movement' };
      const received = await made({ quantity: 5 });
      expect(await refused({ ...absorbing, quantity: -5, absorbs_movement_id: received })).toEqual(ORDERED);
      const voided = await orderFor({ location: bag, quantity: 2, voided: true });
      const gaveBack = await made({ reason: 'void', quantity: 2, order_id: voided });
      const absorbed = await made({ ...absorbing, quantity: -2, absorbs_movement_id: gaveBack });
      expect(await refused({ ...absorbing, quantity: 2, absorbs_movement_id: absorbed })).toEqual(ORDERED);
      const OPPOSITE = { code: CHECK, constraint: 'stock_movements_absorbs_opposite' };
      for (const quantity of [37, -3, 2]) {
        expect(
          await refused({ ...absorbing, quantity, absorbs_movement_id: dispensed }),
          `${quantity}`,
        ).toEqual(OPPOSITE);
      }
      const LINE = { code: FOREIGN_KEY, constraint: 'stock_movements_absorbs_its_line' };
      const absorbs = { ...absorbing, quantity: 3, absorbs_movement_id: dispensed };
      expect(await refused({ ...absorbs, location_id: await insertBag(db.owner, team) })).toEqual(LINE);
      expect(await refused({ ...absorbs, item_id: await insertPreset(db.owner, team, 'item') })).toEqual(
        LINE,
      );
      expect(await refused(absorbs)).toBeNull();
    });

    it('moves a dispense or a void of its order’s item, at its order’s bag, by its order’s quantity', async () => {
      // Review A's C4: a dispense of −7 at a second bag and item, for an order of one of the first.
      const order = await orderFor({ location: bag, quantity: 3 });
      const given = { reason: 'dispense', order_id: order };
      expect(
        await refused({ ...given, quantity: -3, item_id: await insertPreset(db.owner, team, 'item') }),
      ).toEqual({ code: FOREIGN_KEY, constraint: 'stock_movements_team_id_order_id_item_id_fkey' });
      const AT = { code: CHECK, constraint: 'stock_movements_order_location' };
      const elsewhere = await insertBag(db.owner, team);
      expect(await refused({ ...given, quantity: -3, location_id: elsewhere })).toEqual(AT);
      expect(await refused({ ...given, quantity: -3, location_id: teamStock })).toEqual(AT);
      const OF = { code: CHECK, constraint: 'stock_movements_order_quantity' };
      for (const quantity of [-7, -1, -4]) {
        expect(await refused({ ...given, quantity }), `${quantity}`).toEqual(OF);
      }
      expect(await refused({ ...given, quantity: -3 })).toBeNull();
      // An order with no bag is given from team stock, and from nowhere else (design 5.2).
      const fromStock = await orderFor({ quantity: 2 });
      expect(await refused({ reason: 'dispense', order_id: fromStock, quantity: -2 })).toEqual(AT);
      expect(
        await refused({ reason: 'dispense', order_id: fromStock, quantity: -2, location_id: teamStock }),
      ).toBeNull();
      // Its void gives the same back at the same bag.
      await voidOrder(order, at(30));
      const back = { reason: 'void', order_id: order, effective_at: at(30) };
      expect(await refused({ ...back, quantity: 3, location_id: elsewhere })).toEqual(AT);
      for (const quantity of [1, 4]) expect(await refused({ ...back, quantity }), `${quantity}`).toEqual(OF);
      expect(await refused({ ...back, quantity: 3 })).toBeNull();
    });

    it('gives stock back only for an order that is voided', async () => {
      // Review A's C4: a void for an order nobody voided.
      const order = await orderFor({ location: bag, quantity: 3 });
      expect(await refused({ reason: 'dispense', order_id: order, quantity: -3 })).toBeNull();
      const VOIDED = { code: CHECK, constraint: 'stock_movements_void_of_voided_order' };
      expect(await refused({ reason: 'void', order_id: order, quantity: 3 })).toEqual(VOIDED);
      await voidOrder(order, at(30));
      expect(
        await refused({ reason: 'void', order_id: order, quantity: 3, effective_at: at(30) }),
      ).toBeNull();
    });

    it('reads its order, its team stock and what it absorbs in its own team, as the owner too', async () => {
      // Every read the guard makes names the movement's team (D146): as the owner, whom no policy
      // stops, another team's order is not read, and its key refuses it.
      const theirOrder = await orderFor({ teamId: otherTeam, location: otherBag });
      for (const owner of [false, true]) {
        const who = owner ? 'as the owner' : 'as the app role';
        expect(
          await refused({ reason: 'dispense', quantity: -1, order_id: theirOrder }, { owner }),
          who,
        ).toEqual({
          code: FOREIGN_KEY,
          constraint: 'stock_movements_team_id_order_id_item_id_fkey',
        });
        // Another team's stock is no place to give a team-stock order from.
        expect(
          await refused(
            { reason: 'dispense', quantity: -1, order_id: await orderFor(), location_id: otherTeamStock },
            { owner },
          ),
          who,
        ).toEqual({ code: CHECK, constraint: 'stock_movements_order_location' });
      }
    });

    it('takes the writer’s own sequences', async () => {
      const line = async () => ({
        location_id: await insertBag(db.owner, team),
        item_id: await insertPreset(db.owner, team, 'item'),
      });
      const balanceAt = (l: { location_id: string; item_id: string }) => balanceOf(l.location_id, l.item_id);
      {
        // A late order absorbed after a count: the count at 09:10 already held what the dispense of
        // 09:05 took, so the dispense is stored as sent and followed by its opposite (design 5.2).
        const counted = await line();
        await made({ ...counted, reason: 'setup_count', quantity: 6, counted: 6, effective_at: at(10) });
        const late = await dispense({ ...counted, quantity: -2, effective_at: at(5) });
        expect(
          await refused({ ...counted, reason: 'count_absorbed', quantity: 2, absorbs_movement_id: late }),
        ).toBeNull();
        expect(await balanceAt(counted), 'a late order').toEqual({ quantity: 6, carried: true });
      }
      {
        // A void after a recount: the order is voided first, then its movement is written, dated by
        // the void, and absorbed, since the recount already held it.
        const recounted = await line();
        const order = await orderFor({
          itemId: recounted.item_id,
          location: recounted.location_id,
          quantity: 2,
        });
        await made({ ...recounted, reason: 'restock_in', quantity: 5 });
        await made({ ...recounted, reason: 'dispense', quantity: -2, order_id: order, effective_at: at(5) });
        await made({
          ...recounted,
          reason: 'recount',
          quantity: 1,
          counted: 4,
          note: 'Demo: counted again',
          effective_at: at(10),
        });
        await voidOrder(order, at(8));
        const back = await made({
          ...recounted,
          reason: 'void',
          quantity: 2,
          order_id: order,
          effective_at: at(8),
        });
        expect(
          await refused({ ...recounted, reason: 'count_absorbed', quantity: -2, absorbs_movement_id: back }),
        ).toBeNull();
        expect(await balanceAt(recounted), 'a void after a recount').toEqual({ quantity: 4, carried: true });
      }
      {
        // An order from team stock, given and voided there.
        const order = await orderFor({ quantity: 3 });
        const fromStock = { order_id: order, location_id: teamStock };
        expect(await refused({ ...fromStock, reason: 'dispense', quantity: -3 })).toBeNull();
        await voidOrder(order, at(30));
        expect(await refused({ ...fromStock, reason: 'void', quantity: 3, effective_at: at(30) })).toBeNull();
      }
      {
        // A held order accepted later: its movement is written at the acceptance and dated by the
        // order's own time, well before its receipt.
        const order = await orderFor({ location: bag, quantity: 1 });
        expect(
          await refused({
            reason: 'dispense',
            quantity: -1,
            order_id: order,
            effective_at: at(0),
            received_at: at(55),
          }),
        ).toBeNull();
      }
    });

    it('is never dated after the server received it', async () => {
      const receivedAt = at(30);
      const tied = { code: CHECK, constraint: 'stock_movements_not_after_receipt' };
      expect(
        await refused({ received_at: receivedAt, effective_at: new Date(receivedAt.getTime() + 1) }),
      ).toEqual(tied);
      // A phone whose clock runs ahead is answered by the server's receipt, never by its own time.
      expect(await refused({ received_at: receivedAt, effective_at: at(90) })).toEqual(tied);
      expect(await refused({ received_at: receivedAt, effective_at: receivedAt })).toBeNull();
    });

    it('names a location, an item, an outing, a device and an absorbed movement of its own team', async () => {
      const cases: [string, Row, string][] = [
        ['location', { location_id: otherBag }, 'stock_movements_team_id_location_id_fkey'],
        ['item', { item_id: otherItem }, 'stock_movements_team_id_item_id_fkey'],
        ['device', { device_id: otherDevice }, 'stock_movements_team_id_device_id_fkey'],
      ];
      const otherOuting = randomUUID();
      await db.owner`insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id)
                     values (${otherOuting}, ${otherTeam}, '2025-01-06', ${worker})`;
      cases.push(['outing', { outing_id: otherOuting }, 'stock_movements_team_id_outing_id_fkey']);
      const theirs = randomUUID();
      await db.owner`insert into sineobex.stock_movements ${db.owner({
        ...movement({ id: theirs, team_id: otherTeam, location_id: otherBag, item_id: otherItem }),
        reason: 'dispense',
        quantity: -1,
        order_id: await orderFor({ teamId: otherTeam, location: otherBag }),
      })}`;
      // Not its opposite either: the guard that reads it names the team in its own SQL, so as the
      // owner too it finds nothing of another team and leaves the refusal to the key.
      cases.push([
        'absorbed movement',
        { reason: 'count_absorbed', quantity: 2, absorbs_movement_id: theirs },
        'stock_movements_absorbs_its_line',
      ]);
      for (const [what, over, constraint] of cases) {
        expect(await refused(over), what).toEqual({ code: FOREIGN_KEY, constraint });
        // As the owner, which no policy stops: the key holds the team.
        expect(await refused(over, { owner: true }), `${what} as the owner`).toEqual({
          code: FOREIGN_KEY,
          constraint,
        });
      }
      expect(await refused({ recorded_by: randomUUID() }, { owner: true })).toEqual({
        code: FOREIGN_KEY,
        constraint: 'stock_movements_recorded_by_fkey',
      });
      expect(await refused({ device_id: device, change_id: randomUUID() })).toBeNull();
    });

    it('is written once: never changed or deleted', async () => {
      const id = await made();
      for (const statement of [
        (tx: Sql | TransactionSql) => tx`update sineobex.stock_movements set quantity = 40 where id = ${id}`,
        (tx: Sql | TransactionSql) => tx`delete from sineobex.stock_movements where id = ${id}`,
      ]) {
        expect(await refusal(inTeam(statement)), 'as the app role').toEqual({ code: DENIED });
        expect(await refusal(statement(db.owner)), 'as the owner').toEqual({ code: DENIED });
      }
      expect(await rights(db.owner, 'stock_movements')).toEqual({
        read: true,
        add: true,
        change: false,
        remove: false,
      });
    });
  });

  describe('stock_balances', () => {
    it('holds a quantity and whether the bag lists the item, a row per item and location', async () => {
      expect(await columnsOf(db.owner, 'stock_balances')).toEqual([
        'team_id uuid not null',
        'location_id uuid not null',
        'item_id uuid not null',
        'quantity integer not null',
        'carried boolean not null',
        'created_at timestamp with time zone not null = now()',
      ]);
    });

    it('starts a row a dispense, a void or an absorbed movement makes not carried, and any other carried', async () => {
      // An item a bag holds only because it was given from it is "an item that isn't recorded in the
      // bag" (PRD main 126), on every phone.
      const fresh = async () =>
        [await insertBag(db.owner, team), await insertPreset(db.owner, team, 'item')] as const;
      for (const reason of FROM_ORDERS) {
        const [location, itemId] = await fresh();
        await made({
          location_id: location,
          item_id: itemId,
          reason,
          quantity: reason === 'void' ? 2 : -2,
          order_id: await orderFor({ itemId, location, quantity: 2, voided: reason === 'void' }),
        });
        expect(await balanceOf(location, itemId), reason).toEqual({
          quantity: reason === 'void' ? 2 : -2,
          carried: false,
        });
      }
      {
        // An absorbed movement is of its own line (its key), whose row its dispense or void made
        // already, and it lists nothing.
        const [location, itemId] = await fresh();
        const dispensed = await dispense({ location_id: location, item_id: itemId, quantity: -2 });
        await made({
          location_id: location,
          item_id: itemId,
          reason: 'count_absorbed',
          quantity: 2,
          absorbs_movement_id: dispensed,
        });
        expect(await balanceOf(location, itemId), 'count_absorbed').toEqual({ quantity: 0, carried: false });
      }
      const others: Row[] = [
        { reason: 'received', quantity: 3 },
        { reason: 'restock_in', quantity: 3 },
        { reason: 'restock_out', quantity: -3 },
        { reason: 'setup_count', quantity: 3, counted: 3 },
        { reason: 'recount', quantity: 3, counted: 3, note: 'Demo: counted again' },
      ];
      for (const over of others) {
        const [location, itemId] = await fresh();
        await made({ location_id: location, item_id: itemId, ...over });
        expect(await balanceOf(location, itemId), over.reason as string).toEqual({
          quantity: over.quantity,
          carried: true,
        });
      }
      // An item no longer carried is not listed, whatever made its row.
      const [location, itemId] = await fresh();
      await made({
        location_id: location,
        item_id: itemId,
        reason: 'not_carried',
        quantity: 0,
        counted: 0,
        note: 'Demo: not kept',
      });
      expect(await balanceOf(location, itemId)).toEqual({ quantity: 0, carried: false });
    });

    it('lists an item again at a restock, a receipt or a count, and stops at an item no longer carried', async () => {
      const location = await insertBag(db.owner, team);
      const itemId = await insertPreset(db.owner, team, 'item');
      const line = { location_id: location, item_id: itemId };
      await dispense({ ...line, quantity: -1 });
      expect(await balanceOf(location, itemId)).toEqual({ quantity: -1, carried: false });
      const steps: [Row, { quantity: number; carried: boolean }][] = [
        [
          { reason: 'restock_in', quantity: 5 },
          { quantity: 4, carried: true },
        ],
        [
          { reason: 'dispense', quantity: -1, order_id: await orderFor({ itemId, location }) },
          { quantity: 3, carried: true },
        ],
        [
          { reason: 'not_carried', quantity: -3, counted: 0, note: 'Demo: not kept' },
          { quantity: 0, carried: false },
        ],
        [
          { reason: 'void', quantity: 1, order_id: await orderFor({ itemId, location, voided: true }) },
          { quantity: 1, carried: false },
        ],
        [
          { reason: 'received', quantity: 2 },
          { quantity: 3, carried: true },
        ],
        [
          { reason: 'not_carried', quantity: -3, counted: 0, note: 'Demo: not kept' },
          { quantity: 0, carried: false },
        ],
        [
          { reason: 'setup_count', quantity: 2, counted: 2 },
          { quantity: 2, carried: true },
        ],
        [
          { reason: 'not_carried', quantity: -2, counted: 0, note: 'Demo: not kept' },
          { quantity: 0, carried: false },
        ],
        [
          { reason: 'recount', quantity: 0, counted: 0, note: 'Demo: counted again' },
          { quantity: 0, carried: true },
        ],
        [
          { reason: 'restock_out', quantity: -1 },
          { quantity: -1, carried: true },
        ],
      ];
      for (const [over, expected] of steps) {
        await made({ ...line, ...over });
        expect(await balanceOf(location, itemId), over.reason as string).toEqual(expected);
      }
    });

    it('is the sum of its movements after a random walk of every reason, and lists the item as the rule says', async () => {
      const random = generator(20250106);
      const locations = [await insertBag(db.owner, team), await insertBag(db.owner, team)];
      const items = [await insertPreset(db.owner, team, 'item'), await insertPreset(db.owner, team, 'item')];
      const key = (l: string, i: string) => `${l} ${i}`;
      const model = new Map<string, { quantity: number; carried: boolean }>();
      const absorbable = new Map<string, { id: string; quantity: number }[]>();
      const reasons = [
        'dispense',
        'void',
        'count_absorbed',
        'restock_out',
        'restock_in',
        'received',
        ...COUNTS,
      ];
      const rows: Row[] = [];
      for (let step = 0; step < 240; step++) {
        const location = locations[Math.floor(random() * locations.length)]!;
        const itemId = items[Math.floor(random() * items.length)]!;
        const reason = reasons[Math.floor(random() * reasons.length)]!;
        const k = key(location, itemId);
        const current = model.get(k)?.quantity ?? 0;
        const some = 1 + Math.floor(random() * 6);
        const row: Row = movement({
          location_id: location,
          item_id: itemId,
          reason,
          effective_at: at(step % 60),
        });
        const ordered = { itemId, location, quantity: some, voided: reason === 'void' };
        if (reason === 'dispense') Object.assign(row, { quantity: -some, order_id: await orderFor(ordered) });
        else if (reason === 'void') Object.assign(row, { quantity: some, order_id: await orderFor(ordered) });
        else if (reason === 'count_absorbed') {
          const open = absorbable.get(k) ?? [];
          const absorbed = open.shift();
          if (!absorbed) continue;
          Object.assign(row, { quantity: -absorbed.quantity, absorbs_movement_id: absorbed.id });
        } else if (reason === 'restock_out') Object.assign(row, { quantity: -some });
        else if (reason === 'restock_in' || reason === 'received') Object.assign(row, { quantity: some });
        else if (reason === 'not_carried')
          Object.assign(row, { quantity: -current, counted: 0, note: 'Demo: not kept' });
        else {
          const counted = Math.floor(random() * 8);
          Object.assign(row, { quantity: counted - current, counted });
          if (reason === 'recount') row.note = 'Demo: counted again';
        }
        rows.push(row);
        if (FROM_ORDERS.includes(reason))
          absorbable.set(k, [
            ...(absorbable.get(k) ?? []),
            { id: row.id as string, quantity: row.quantity as number },
          ]);
        const before = model.get(k);
        const quantity = current + (row.quantity as number);
        const carried = before
          ? reason === 'not_carried'
            ? false
            : ['restock_in', 'received', 'setup_count', 'recount'].includes(reason) || before.carried
          : !['dispense', 'void', 'count_absorbed', 'not_carried'].includes(reason);
        model.set(k, { quantity, carried });
      }
      expect(new Set(rows.map((r) => r.reason))).toEqual(new Set(reasons));
      // As the API writes them: the app role, in one transaction, so the trigger runs as it does.
      await inTeam(async (tx) => {
        for (const row of rows) await tx`insert into sineobex.stock_movements ${tx(row)}`;
      });
      for (const location of locations) {
        for (const itemId of items) {
          expect(await balanceOf(location, itemId), key(location, itemId)).toEqual(
            model.get(key(location, itemId)) ?? null,
          );
        }
      }
      expect(await drift()).toEqual([]);
    });

    it('is written only by a movement: a direct write is refused, from anyone', async () => {
      const location = await insertBag(db.owner, team);
      await made({ location_id: location, quantity: 5 });
      const writes = [
        (tx: Sql | TransactionSql) =>
          tx`update sineobex.stock_balances set quantity = quantity + 1 where location_id = ${location}`,
        (tx: Sql | TransactionSql) =>
          tx`update sineobex.stock_balances set carried = false where location_id = ${location}`,
        (tx: Sql | TransactionSql) => tx`delete from sineobex.stock_balances where location_id = ${location}`,
        (tx: Sql | TransactionSql) =>
          tx`insert into sineobex.stock_balances (team_id, location_id, item_id, quantity, carried)
             values (${team}, ${teamStock}, ${item}, 7, true)`,
      ];
      for (const [n, write] of writes.entries()) {
        expect(await refusal(inTeam(write)), `write ${n} as the app role`).toEqual({ code: DENIED });
        expect(await refusal(write(db.owner)), `write ${n} as the owner`).toEqual({ code: DENIED });
      }
      expect(await balanceOf(location)).toEqual({ quantity: 5, carried: true });
      expect(await drift()).toEqual([]);
      // The trigger runs as the app role, which keeps insert and update for it, as on
      // team_index_versions (0009); nobody deletes a balance.
      expect(await rights(db.owner, 'stock_balances')).toEqual({
        read: true,
        add: true,
        change: true,
        remove: false,
      });
    });
  });

  describe('stock_alerts', () => {
    let opener: string;
    let closer: string;
    /** An alert as the movement writer opens one: its kind, the movement that opened it, by whom. */
    const opened = (over: Row = {}): Row => ({
      id: randomUUID(),
      team_id: team,
      location_id: bag,
      item_id: item,
      kind: 'negative',
      opened_at: at(10),
      opened_by_movement_id: opener,
      opened_by_user_id: worker,
      ...over,
    });
    const updateAlert = (id: string, set: Row, { owner = false } = {}) =>
      refusal(
        owner
          ? db.owner`update sineobex.stock_alerts set ${db.owner(set)} where id = ${id}`
          : inTeam((tx) => tx`update sineobex.stock_alerts set ${tx(set)} where id = ${id}`),
      );
    const alertRow = async (id: string) =>
      (
        await db.owner<
          { row: Row }[]
        >`select to_jsonb(a) as row from sineobex.stock_alerts a where id = ${id}`
      )[0]!.row;
    /** A location and item of their own, so each case starts with no alert open. */
    const fresh = async () => {
      const location = await insertBag(db.owner, team);
      opener = await dispense({ location_id: location, quantity: -2 });
      closer = await made({ location_id: location, quantity: 2, reason: 'restock_in' });
      return location;
    };

    it('holds its location, item and kind, what opened it, its outing, and what closed it', async () => {
      expect(await columnsOf(db.owner, 'stock_alerts')).toEqual([
        'id uuid not null = gen_random_uuid()',
        'team_id uuid not null',
        'location_id uuid not null',
        'item_id uuid not null',
        'kind text not null',
        'opened_at timestamp with time zone not null',
        'opened_by_movement_id uuid not null',
        'opened_by_user_id uuid not null',
        'outing_id uuid',
        'closed_at timestamp with time zone',
        'closed_by_movement_id uuid',
        'created_at timestamp with time zone not null = now()',
      ]);
    });

    it('is negative or below the minimum, and names a movement and a person', async () => {
      const location = await fresh();
      for (const kind of ['low', 'Negative', '']) {
        expect(await put('stock_alerts', opened({ location_id: location, kind })), kind).toEqual({
          code: CHECK,
          constraint: 'stock_alerts_kind_check',
        });
      }
      for (const column of [
        'location_id',
        'item_id',
        'kind',
        'opened_at',
        'opened_by_movement_id',
        'opened_by_user_id',
      ]) {
        expect(
          await put('stock_alerts', opened({ location_id: location, [column]: null }), { owner: true }),
          column,
        ).toEqual({
          code: NOT_NULL,
        });
      }
    });

    it('keeps one open alert of a kind for an item at a location', async () => {
      const location = await fresh();
      const first = opened({ location_id: location });
      expect(await put('stock_alerts', first)).toBeNull();
      for (const owner of [false, true]) {
        expect(
          await put('stock_alerts', opened({ location_id: location }), { owner }),
          owner ? 'as the owner' : 'as the app role',
        ).toEqual({
          code: UNIQUE,
          constraint: 'stock_alerts_one_open',
        });
      }
      // The other kind opens beside it, and once closed the kind opens again.
      expect(await put('stock_alerts', opened({ location_id: location, kind: 'below_minimum' }))).toBeNull();
      expect(
        await updateAlert(first.id as string, { closed_at: at(20), closed_by_movement_id: closer }),
      ).toBeNull();
      expect(await put('stock_alerts', opened({ location_id: location }))).toBeNull();
    });

    it('says when it closed and by which movement, both or neither', async () => {
      const location = await fresh();
      const TIED = { code: CHECK, constraint: 'stock_alerts_closed_with_movement' };
      expect(await put('stock_alerts', opened({ location_id: location, closed_at: at(20) }))).toEqual(TIED);
      expect(
        await put('stock_alerts', opened({ location_id: location, closed_by_movement_id: closer })),
      ).toEqual(TIED);
      const row = opened({ location_id: location });
      expect(await put('stock_alerts', row)).toBeNull();
      expect(await updateAlert(row.id as string, { closed_at: at(20) })).toEqual(TIED);
    });

    it('is opened and closed by movements of its own line, on its opener’s outing', async () => {
      // Review A's C5: an alert at one bag and item named a movement of another as its opener, on an
      // outing that was not the opener's (design 5.2: an alert's outing is its opener's).
      const location = await fresh();
      const outing = randomUUID();
      await db.owner`insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id)
                     values (${outing}, ${team}, '2025-01-06', ${worker})`;
      const onOuting = await dispense({ location_id: location, quantity: -1, outing_id: outing });
      const OUTING = { code: CHECK, constraint: 'stock_alerts_outing_of_opener' };
      expect(await put('stock_alerts', opened({ location_id: location, outing_id: outing }))).toEqual(OUTING);
      expect(
        await put('stock_alerts', opened({ location_id: location, opened_by_movement_id: onOuting })),
      ).toEqual(OUTING);
      const LINE = { code: FOREIGN_KEY, constraint: 'stock_alerts_opener_of_its_line' };
      const elsewhere = await insertBag(db.owner, team);
      expect(await put('stock_alerts', opened({ location_id: elsewhere }))).toEqual(LINE);
      expect(
        await put(
          'stock_alerts',
          opened({ location_id: location, item_id: await insertPreset(db.owner, team, 'item') }),
        ),
      ).toEqual(LINE);
      const row = opened({ location_id: location, opened_by_movement_id: onOuting, outing_id: outing });
      expect(await put('stock_alerts', row)).toBeNull();
      expect(await put('stock_alerts', opened({ location_id: location, kind: 'below_minimum' }))).toBeNull();
      const restocked = await made({ location_id: elsewhere, quantity: 2, reason: 'restock_in' });
      expect(
        await updateAlert(row.id as string, { closed_at: at(20), closed_by_movement_id: restocked }),
      ).toEqual({ code: FOREIGN_KEY, constraint: 'stock_alerts_closer_of_its_line' });
      expect(
        await updateAlert(row.id as string, { closed_at: at(20), closed_by_movement_id: closer }),
      ).toBeNull();
    });

    it('names a location, an item, movements and an outing of its own team', async () => {
      const location = await fresh();
      const otherOuting = randomUUID();
      await db.owner`insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id)
                     values (${otherOuting}, ${otherTeam}, '2025-01-06', ${worker})`;
      // On an outing of its own team: the guard that reads an opener's outing names the team in its
      // own SQL, so as the owner too it finds nothing of another team and leaves the refusal to the key.
      const theirs = await as(otherTeam, async (tx) => {
        const id = randomUUID();
        await tx`insert into sineobex.stock_movements ${tx({
          id,
          team_id: otherTeam,
          location_id: otherBag,
          item_id: otherItem,
          quantity: 2,
          reason: 'received',
          outing_id: otherOuting,
          effective_at: at(0),
          recorded_by: worker,
          clock_verified: true,
        })}`;
        return id;
      });
      const cases: [string, Row, string][] = [
        ['location', { location_id: otherBag }, 'stock_alerts_team_id_location_id_fkey'],
        ['item', { item_id: otherItem }, 'stock_alerts_team_id_item_id_fkey'],
        ['opener', { opened_by_movement_id: theirs }, 'stock_alerts_opener_of_its_line'],
        ['closer', { closed_at: at(20), closed_by_movement_id: theirs }, 'stock_alerts_closer_of_its_line'],
      ];
      for (const [what, over, constraint] of cases) {
        expect(
          await put('stock_alerts', opened({ location_id: location, ...over }), { owner: true }),
          what,
        ).toEqual({
          code: FOREIGN_KEY,
          constraint,
        });
      }
      // An outing of another team is never its opener's, whose outing is of its own team: the guard
      // refuses it before the key would.
      expect(
        await put('stock_alerts', opened({ location_id: location, outing_id: otherOuting }), { owner: true }),
      ).toEqual({ code: CHECK, constraint: 'stock_alerts_outing_of_opener' });
    });

    describe('the close (the guard)', () => {
      const CLOSED_ONCE = { code: CHECK, constraint: 'stock_alerts_closed_once' };
      const ONLY_THE_CLOSE = { code: CHECK, constraint: 'stock_alerts_only_the_close' };
      const keeps = (column: string) => ({ code: CHECK, constraint: `stock_alerts_keeps_${column}` });

      it('closes an alert once, and keeps everything else', async () => {
        const location = await fresh();
        const row = opened({ location_id: location });
        expect(await put('stock_alerts', row)).toBeNull();
        const before = await alertRow(row.id as string);
        expect(
          await updateAlert(row.id as string, { closed_at: at(20), closed_by_movement_id: closer }),
        ).toBeNull();
        const after = await alertRow(row.id as string);
        expect({ ...after, closed_at: null, closed_by_movement_id: null }).toEqual(before);
        for (const owner of [false, true]) {
          const who = owner ? 'as the owner' : 'as the app role';
          expect(
            await updateAlert(
              row.id as string,
              { closed_at: at(25), closed_by_movement_id: opener },
              { owner },
            ),
            who,
          ).toEqual(CLOSED_ONCE);
          expect(
            await updateAlert(row.id as string, { closed_at: null, closed_by_movement_id: null }, { owner }),
            who,
          ).toEqual(CLOSED_ONCE);
        }
        expect(await alertRow(row.id as string)).toEqual(after);
      });

      it('refuses an update that is not the close, one that changes nothing included', async () => {
        const location = await fresh();
        const row = opened({ location_id: location });
        expect(await put('stock_alerts', row)).toBeNull();
        for (const owner of [false, true]) {
          expect(await updateAlert(row.id as string, { closed_at: null }, { owner })).toEqual(ONLY_THE_CLOSE);
          expect(await updateAlert(row.id as string, { kind: 'negative' }, { owner })).toEqual(
            ONLY_THE_CLOSE,
          );
        }
      });

      it('keeps every column but the close’s, with the close or without it', async () => {
        const location = await fresh();
        const row = opened({ location_id: location });
        expect(await put('stock_alerts', row)).toBeNull();
        const before = await alertRow(row.id as string);
        const outing = randomUUID();
        await db.owner`insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id)
                       values (${outing}, ${team}, '2025-01-06', ${worker})`;
        const others: Row = {
          id: randomUUID(),
          team_id: otherTeam,
          location_id: teamStock,
          item_id: await insertPreset(db.owner, team, 'item'),
          kind: 'below_minimum',
          opened_at: at(5),
          opened_by_movement_id: closer,
          opened_by_user_id: await makeUser(db.owner, `ledger-${randomUUID()}@example.com`),
          outing_id: outing,
          created_at: at(1),
        };
        expect(Object.keys(before).sort()).toEqual(
          ['closed_at', 'closed_by_movement_id', ...Object.keys(others)].sort(),
        );
        const close = { closed_at: at(20), closed_by_movement_id: closer };
        for (const [column, value] of Object.entries(others)) {
          expect(
            await updateAlert(row.id as string, { [column]: value }, { owner: true }),
            `${column} alone`,
          ).toEqual(keeps(column));
          expect(
            await updateAlert(row.id as string, { ...close, [column]: value }, { owner: true }),
            `${column} with the close`,
          ).toEqual(keeps(column));
        }
        expect(await alertRow(row.id as string)).toEqual(before);
      });
    });

    it('is never deleted by the app role', async () => {
      const location = await fresh();
      const row = opened({ location_id: location });
      expect(await put('stock_alerts', row)).toBeNull();
      expect(
        await refusal(inTeam((tx) => tx`delete from sineobex.stock_alerts where id = ${row.id as string}`)),
      ).toEqual({
        code: DENIED,
      });
      expect(await rights(db.owner, 'stock_alerts')).toEqual({
        read: true,
        add: true,
        change: true,
        remove: false,
      });
    });
  });

  it('hides each team’s rows from another team, and takes none written across teams', async () => {
    const location = await insertBag(db.owner, team);
    const opener = await dispense({ location_id: location, quantity: -1 });
    expect(
      await put('stock_alerts', {
        team_id: team,
        location_id: location,
        item_id: item,
        kind: 'negative',
        opened_at: at(10),
        opened_by_movement_id: opener,
        opened_by_user_id: worker,
      }),
    ).toBeNull();
    const seen = (teamId: string) =>
      as(teamId, async (tx) =>
        Object.fromEntries(
          await Promise.all(
            ['stock_movements', 'stock_balances', 'stock_alerts'].map(async (table) => {
              const rows = await tx<{ teamId: string }[]>`
                select distinct team_id as "teamId" from ${tx(`sineobex.${table}`)}`;
              return [table, rows.map((r) => r.teamId)];
            }),
          ),
        ),
      );
    expect(await seen(team)).toEqual({
      stock_movements: [team],
      stock_balances: [team],
      stock_alerts: [team],
    });
    for (const [table, teams] of Object.entries(await seen(otherTeam)))
      expect(teams, table).not.toContain(team);
    // Acting in the other team, nobody writes into this one, and nobody closes what is here.
    expect(await refused({}, { teamId: otherTeam })).toEqual({ code: DENIED });
    const closedThere = await as(
      otherTeam,
      (tx) => tx`update sineobex.stock_alerts set closed_at = ${at(20)}, closed_by_movement_id = ${opener}
                 where team_id = ${team} returning id`,
    );
    expect(closedThere).toEqual([]);
  });

  it('has the keys other tables point at and the indexes the reads use', async () => {
    const indexes = await db.owner<{ table: string; name: string; definition: string }[]>`
      select t.relname as table, c.relname as name,
             regexp_replace(pg_get_indexdef(i.indexrelid), '^.* USING ', '') as definition
      from pg_index i join pg_class c on c.oid = i.indexrelid join pg_class t on t.oid = i.indrelid
      join pg_namespace n on n.oid = t.relnamespace
      where n.nspname = 'sineobex' and t.relname in ('stock_movements', 'stock_balances', 'stock_alerts')
      order by t.relname collate "C", c.relname collate "C"`;
    expect(indexes).toEqual([
      {
        table: 'stock_alerts',
        name: 'stock_alerts_one_open',
        definition: 'btree (team_id, location_id, item_id, kind) WHERE (closed_at IS NULL)',
      },
      { table: 'stock_alerts', name: 'stock_alerts_pkey', definition: 'btree (id)' },
      { table: 'stock_alerts', name: 'stock_alerts_team_id_key', definition: 'btree (team_id, id)' },
      {
        table: 'stock_balances',
        name: 'stock_balances_pkey',
        definition: 'btree (team_id, location_id, item_id)',
      },
      {
        table: 'stock_movements',
        name: 'stock_movements_absorbed_once',
        definition: 'btree (team_id, absorbs_movement_id)',
      },
      {
        table: 'stock_movements',
        name: 'stock_movements_line',
        definition: 'btree (team_id, location_id, item_id, effective_at)',
      },
      {
        table: 'stock_movements',
        name: 'stock_movements_log',
        definition: 'btree (team_id, effective_at, id)',
      },
      {
        table: 'stock_movements',
        name: 'stock_movements_one_per_act',
        definition: 'btree (team_id, act_id, location_id, item_id, reason)',
      },
      {
        table: 'stock_movements',
        name: 'stock_movements_one_per_order',
        definition: 'btree (team_id, order_id, reason)',
      },
      { table: 'stock_movements', name: 'stock_movements_pkey', definition: 'btree (id)' },
      {
        table: 'stock_movements',
        name: 'stock_movements_team_id_id_location_id_item_id_key',
        definition: 'btree (team_id, id, location_id, item_id)',
      },
      { table: 'stock_movements', name: 'stock_movements_team_id_key', definition: 'btree (team_id, id)' },
    ]);
  });

  it('has its triggers: the ledger written once and tied to its orders, its balances, and the alerts’ guards', async () => {
    const triggers = await db.owner<{ table: string; name: string; fn: string }[]>`
      select c.relname as table, t.tgname as name, p.proname as fn
      from pg_trigger t join pg_proc p on p.oid = t.tgfoid join pg_class c on c.oid = t.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'sineobex' and not t.tgisinternal
        and c.relname in ('stock_movements', 'stock_balances', 'stock_alerts')
      order by c.relname collate "C", t.tgname collate "C"`;
    expect(triggers).toEqual([
      { table: 'stock_alerts', name: 'stock_alerts_one_close', fn: 'guard_alert_close' },
      { table: 'stock_alerts', name: 'stock_alerts_opener_outing', fn: 'guard_alert_open' },
      { table: 'stock_balances', name: 'stock_balances_by_movements', fn: 'guard_stock_balance' },
      { table: 'stock_movements', name: 'stock_movements_append_only', fn: 'forbid_mutation' },
      { table: 'stock_movements', name: 'stock_movements_balance', fn: 'apply_stock_movement' },
      { table: 'stock_movements', name: 'stock_movements_tied', fn: 'guard_stock_movement' },
    ]);
  });
});

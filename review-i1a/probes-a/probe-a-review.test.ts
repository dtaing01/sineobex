import { randomUUID } from 'node:crypto';
import { takeRevision } from '@sineobex/forms';
import type { Sql, TransactionSql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createScratchDatabase, type ScratchDatabase } from '../src/testing.ts';
import { asApp, makeTeam, makeUser, refusal } from './helpers.ts';

// Review A of I1a: each case asks for a refusal the design's words call for and the schema does
// not give. Every case fails at the reviewed head. Made-up people, bags and items only.

const CHECK = '23514';
const DENIED = '42501';
type Row = Record<string, unknown>;
const at = (minute: number) => new Date(Date.UTC(2025, 0, 6, 9, minute));

let presets = 0;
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
async function insertBag(owner: Sql, team: string): Promise<string> {
  const id = await insertPreset(owner, team, 'bag');
  await owner`insert into sineobex.stock_locations (id, team_id, kind, bag_id) values (${id}, ${team}, 'bag', ${id})`;
  return id;
}

describe('review A probes (each fails at head)', () => {
  let db: ScratchDatabase;
  let team: string;
  let worker: string;
  let bagA: string;
  let bagB: string;
  let itemA: string;
  let itemB: string;
  let visit: string;

  const inTeam = <T>(run: (tx: TransactionSql) => Promise<T>) =>
    asApp(db.appUrl, { teamId: team, userId: worker }, run);
  const put = (table: string, row: Row) =>
    refusal(inTeam((tx) => tx`insert into ${tx(`sineobex.${table}`)} ${tx(row)}`));
  const movement = (over: Row = {}): Row => ({
    id: randomUUID(),
    team_id: team,
    location_id: bagA,
    item_id: itemA,
    quantity: 4,
    reason: 'received',
    effective_at: at(0),
    recorded_by: worker,
    clock_verified: true,
    ...over,
  });
  const order = (over: Row = {}): Row => ({
    id: randomUUID(),
    team_id: team,
    encounter_id: visit,
    item_id: itemA,
    item_version: 1,
    quantity: 1,
    location_id: bagA,
    source: 'manual',
    ordered_at: at(0),
    author_user_id: worker,
    clock_verified: true,
    ...over,
  });
  const made = async (table: string, row: Row) => {
    expect(await put(table, row)).toBeNull();
    return row.id as string;
  };

  beforeAll(async () => {
    db = await createScratchDatabase();
    team = await makeTeam(db.owner, 'Probe Team');
    worker = await makeUser(db.owner, 'probe-worker@example.com');
    bagA = await insertBag(db.owner, team);
    bagB = await insertBag(db.owner, team);
    itemA = await insertPreset(db.owner, team, 'item');
    itemB = await insertPreset(db.owner, team, 'item');
    visit = randomUUID();
    await db.owner`insert into sineobex.encounters (id, team_id, kind, author_user_id, started_at)
                   values (${visit}, ${team}, 'medical', ${worker}, ${at(0)})`;
  });
  afterAll(() => db.drop());

  it('F1: push_outbox holds no name or item in its dedupe key or its error (design 4.5)', async () => {
    const queued = (over: Row): Row => ({
      team_id: team,
      user_id: worker,
      message_key: 'stock_alert',
      not_before: at(0),
      ...over,
    });
    expect.soft(await put('push_outbox', queued({ dedupe_key: 'Demo.Person:Naloxone-kit:Pregnancy-test' }))).toEqual({
      code: CHECK,
      constraint: 'push_outbox_dedupe_key_check',
    });
    expect.soft(
      await put('push_outbox', queued({ dedupe_key: `${worker}:stock_alert:2025-01-06T10`, attempts: 1, last_error: 'demo_person_naloxone_kit' })),
    ).toEqual({ code: CHECK, constraint: 'push_outbox_last_error_check' });
  });

  it('F2a: a count_absorbed cancels a dispense or void of its own line, by its opposite (design 4.2, 5.2)', async () => {
    const received = await made('stock_movements', movement({ reason: 'received', quantity: 5 }));
    const absorbed = await put(
      'stock_movements',
      movement({ location_id: bagB, item_id: itemB, reason: 'count_absorbed', quantity: 37, absorbs_movement_id: received }),
    );
    expect(absorbed).not.toBeNull();
  });

  it('F2b: a dispense moves its order’s item, down; a void moves it back up (design 5.2)', async () => {
    const given = await made('encounter_orders', order());
    const elsewhere = await put(
      'stock_movements',
      movement({ location_id: bagB, item_id: itemB, reason: 'dispense', quantity: -7, order_id: given }),
    );
    expect.soft(elsewhere, 'a dispense of another item at another bag').not.toBeNull();
    const kept = await made('encounter_orders', order());
    const down = await put('stock_movements', movement({ reason: 'void', quantity: -3, order_id: kept }));
    expect.soft(down, 'a void that takes stock away, for an order never voided').not.toBeNull();
  });

  it('F2c: an alert is opened by a movement of its own line (design 4.2, 5.2)', async () => {
    const other = await made('stock_movements', movement({ location_id: bagB, item_id: itemB, reason: 'restock_in', quantity: 2 }));
    const alert = await put('stock_alerts', {
      team_id: team,
      location_id: bagA,
      item_id: itemA,
      kind: 'negative',
      opened_at: at(1),
      opened_by_movement_id: other,
      opened_by_user_id: worker,
    });
    expect(alert).not.toBeNull();
  });

  it('F3: only a recount or an item no longer carried holds a note (design 4.2, 9)', async () => {
    const given = await made('encounter_orders', order());
    const noted = await put(
      'stock_movements',
      movement({ reason: 'dispense', quantity: -1, order_id: given, note: 'Demo: given to Demo person A' }),
    );
    expect(noted).toEqual({ code: CHECK, constraint: 'stock_movements_note_with_reason' });
  });

  it('F4: a balance is written by its movements and by nothing else (0028 107-109)', async () => {
    await made('stock_movements', movement({ reason: 'restock_in', quantity: 2 }));
    const own = await refusal(
      inTeam(async (tx) => {
        await tx`create temp table probe_t (x int) on commit drop`;
        await tx.unsafe(`create function pg_temp.probe_f() returns trigger language plpgsql as $f$
          begin
            update sineobex.stock_balances set quantity = 999
            where team_id = '${team}' and location_id = '${bagA}' and item_id = '${itemA}';
            return null;
          end $f$`);
        await tx`create trigger probe_tt after insert on probe_t for each row execute function pg_temp.probe_f()`;
        await tx`insert into probe_t values (1)`;
      }),
    );
    const [balance] = await db.owner<{ quantity: number }[]>`
      select quantity from sineobex.stock_balances where team_id = ${team} and location_id = ${bagA} and item_id = ${itemA}`;
    const [sum] = await db.owner<{ total: number }[]>`
      select sum(quantity)::int as total from sineobex.stock_movements
      where team_id = ${team} and location_id = ${bagA} and item_id = ${itemA}`;
    expect({ own, balance: balance!.quantity }).toEqual({ own: { code: DENIED, constraint: undefined }, balance: sum!.total });
  });

  it('F5: override IDs are 1 to 30 distinct IDs; review flags a set (design 4.3, 6.1)', async () => {
    for (const ids of ['{NULL}', `{${itemA},${itemA}}`, `{{${itemA},${itemB}},{${itemB},${itemA}}}`]) {
      const odd = await refusal(
        inTeam(
          (tx) => tx`
            insert into sineobex.encounter_orders
              (id, team_id, encounter_id, item_id, item_version, quantity, source, ordered_at, author_user_id,
               clock_verified, override_allergy_ids, override_reason)
            values (${randomUUID()}, ${team}, ${visit}, ${itemA}, 1, 1, 'manual', ${at(0)}, ${worker}, true,
                    ${ids}::uuid[], 'Demo: asked')`,
        ),
      );
      expect.soft(odd, ids).not.toBeNull();
    }
    const twice = await refusal(
      inTeam(
        (tx) => tx`
          insert into sineobex.encounter_orders
            (id, team_id, encounter_id, item_id, item_version, quantity, source, ordered_at, author_user_id,
             clock_verified, review_flags)
          values (${randomUUID()}, ${team}, ${visit}, ${itemA}, 1, 1, 'manual', ${at(0)}, ${worker}, true,
                  array['allergy_unchecked', 'allergy_unchecked'])`,
      ),
    );
    expect.soft(twice, 'review flags with one flag twice').not.toBeNull();
  });
});

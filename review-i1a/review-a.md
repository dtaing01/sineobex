# Review A of I1a (the schema): 0027 to 0031 and their database tests

Head reviewed: `0b6023563aa1224b7974f8c2d8fde3c85798eaf3` (base `58147c908094e45977db54db600cef5640d8173e`).
Lens: the schema (points 1 to 7 of the brief). Local Postgres 16; everything below ran as the app login
(`sineobex_api_test`, role `sineobex_app`) with a team set, and again as the owner (no policy binds).
Probes and their outputs: `<scratch>/p6/review-i1a/probes-a/`
(called `probes-a/` below). The probe test `probes-a/probe-a-review.test.ts` holds one case per finding;
at head all seven fail on an assertion (`probes-a/probe-a-review.out`: 7 failed of 7, every forbidden
write accepted).

Status: done. Six findings (one major, five minor), eight questions, nothing blocking.

Cleanup: both review worktrees removed; scratch databases `rev_i1a_a_head` and `rev_i1a_a_seeded`
dropped. Four older `sineobex_test_*` databases on the machine (made Nov 26 to Dec 3 08:26, before
this review, no connections) are not mine and were left alone.

## Findings

### A1 (major): the push outbox can hold a name and an item, though the design, the migration and its test say it can't

- **Where.** `db/migrations/0031_push.sql:40` (`dedupe_key ... check (dedupe_key ~ '^[A-Za-z0-9_:.+-]{1,200}$')`),
  `:45` (`last_error ... ~ '^[a-z][a-z0-9_]{0,59}$'`), and the header `:30-31` ("Nothing here can hold a
  name, an item or free text: ... the dedupe key and an error are codes"). The test
  `db/test/push.test.ts:301` "keeps its dedupe key and its error to codes, never words" refuses only
  a space, a newline, a non-ASCII letter and length; its bites (`0031-dedupe-code`, `0031-error-code`)
  bite on the space, not on words.
- **What the design says.** 4.5: "`push_outbox` has no column that could hold a name, an item or free
  text." 5.6 and 7 give the key's only shape: recipient + sentence + hour.
- **Failure.** As the app with team A set, `insert into push_outbox (... dedupe_key, last_error)` with
  `dedupe_key = 'Demo.Person:Naloxone-kit:Pregnancy-test'`, `last_error = 'demo_person_naloxone_kit'`,
  and another row with `'Demo_Person_has_hep_C.bag-North-loop'`: all accepted
  (`probes-a/candidates.sql` C1, `probes-a/candidates.app.out`; `probe-a-review.test.ts` F1: "expected
  null to deeply equal { code: '23514', ... }" twice). The rule "no patient detail where a push or a
  log could reach it" is held today by nothing: `queuePush` and the drain are I3's, not yet written,
  and the comment tells them the schema already holds it.
- **Fix (migration now; free before merge, a new migration after).** Tie the key to its row and leave it
  only an hour, and close the error to a list:
  ```sql
  dedupe_key text not null,
  last_error text check (last_error in ('unregistered', 'invalid_token', 'rate_limited',
                                        'provider_unavailable', 'provider_error')),
  constraint push_outbox_dedupe_key_check check (
    dedupe_key ~ ('^' || user_id::text || ':' || message_key || ':[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}$'))
  ```
  (`user_id` and `message_key` are not null and regex-safe, so the pattern is never null.) Tried in my
  worktree (`probes-a/fix-f1-0031.diff`): F1 then passes (`probes-a/fix-f1-trial-probe.out`). The
  unit's push tests write `randomUUID()` as a dedupe key in nine places; under the fix each must use
  its `queued()` shape (`<user>:<key>:<hour>`): of the outbox cases I ran, 4 fail, each only because a
  row's key is a random UUID or another person's (`probes-a/fix-f1-trial.out`). If
  the error codes can't be listed before the real sender exists (BF-11), say in the header and in 4.5
  that the drain holds `last_error` to its list, and keep the dedupe check.

### A2 (minor): a count's absorbed movement and an alert's opener are not tied to their line

- **Where.** `db/migrations/0028_stock_movements.sql:38` (`foreign key (team_id, absorbs_movement_id)`),
  `:53` (set exactly for `count_absorbed`), `:142` (`foreign key (team_id, opened_by_movement_id)`),
  `:143` (closer). Tests: `stock-movements.test.ts:273` and `:753` check the reason and the team only.
- **What the design says.** 4.2: `absorbs_movement_id` is "the `dispense` or `void` it cancels"; 5.2's
  table: `count_absorbed` is "the opposite of the movement it names" at the same line; 5.2: "An alert's
  outing is the outing of the movement that opened it."
- **Failure.** A `count_absorbed` of +37 at bag 2, item 2, naming a `received` +5 at bag 1, item 1, is
  accepted; so is a `count_absorbed` naming another `count_absorbed` (C2, C3); an alert at bag A, item A
  naming as its opener a restock of bag B, item B is accepted (C5). `probe-a-review.test.ts` F2a, F2c:
  "expected null not to be null". The balance-equals-sum walk cannot see any of these: a wrong row still
  sums, so the ledger agrees with itself and is wrong about the bag.
- **Fix (can wait: the writer is I2's; cheap now).** One additive unique key and three composite keys:
  `unique (team_id, id, location_id, item_id)` on `stock_movements`; `foreign key (team_id,
  absorbs_movement_id, location_id, item_id)`, `foreign key (team_id, opened_by_movement_id,
  location_id, item_id)` and the same for `closed_by_movement_id`, each to it; and a before-insert check
  (or a trigger) that the absorbed one is a `dispense` or `void` and the quantity its opposite. The
  unit's walk already writes conforming rows (`stock-movements.test.ts:578-582`).

### A3 (minor): a dispense or void is not tied to its order's item or direction

- **Where.** `0028_stock_movements.sql:52` (an order exactly for `dispense`/`void`), `0029:135-136`
  (`foreign key (team_id, order_id)`), no sign check per reason.
- **What the design says.** 5.2: `dispense` is "−quantity at the order's location", `void` "+quantity at
  the same location".
- **Failure.** A `dispense` of −7 at bag 2, item 2 for an order of item 1 from bag 1 is accepted, and a
  `void` of −3 for an order never voided (C4; `probe-a-review.test.ts` F2b, both parts).
- **Fix (can wait; I2's writer holds it, a test there must).** Sign by reason as a check
  (`dispense`, `restock_out` < 0; `void`, `restock_in`, `received` > 0); the item by a composite key
  `(team_id, order_id, item_id)` to a new `unique (team_id, id, item_id)` on `encounter_orders`. The
  location (null order location means team stock) and "a void only of a voided order" stay the writer's.

### A4 (minor): any movement may carry a note, a dispense's included

- **Where.** `0028_stock_movements.sql:57`: `check (note is not null or reason not in ('recount',
  'not_carried'))` requires the note for those two and allows it on all nine.
- **What the design says.** 4.2: a note is "why" a count was corrected or an item is no longer carried;
  7: only the count and not-carried routes take a reason; 9: "A count's reason is not patient data but
  free text", shown in the supply log to `inventory.view` with the movement, and a hidden order's row is
  shown "with its bag, item, quantity, reason and day only".
- **Failure.** A `dispense` with `note = 'Demo: given to Demo person A'` is accepted (C6;
  `probe-a-review.test.ts` F3). A note on an order's movement would sit beside a patient's order in a
  log read by people who may not read that order.
- **Fix (migration now: one word; a new migration after merge).**
  `check ((note is not null) = (reason in ('recount', 'not_carried')))`, and a case in
  `stock-movements.test.ts:316`.

### A5 (minor): the balance guard is said to refuse every direct write, and lets through any trigger's

- **Where.** `0028_stock_movements.sql:107-118`: "A balance is written by its movements' trigger and by
  nothing else ... a write straight to a balance, from the API or the owner, is refused when it is
  made"; the guard is `pg_trigger_depth() < 2`. The unit's report proposes the design's 4.2 line 361,
  12's line 677 and card line 889 become "refused".
- **Failure.** As the app role (which may create temporary objects): a temp table with an after-insert
  trigger that updates `stock_balances` sets a balance to 999 with no movement, at depth 2, and nothing
  refuses it (C8; `probe-a-review.test.ts` F4: "expected { own: null, balance: 999 } to deeply equal {
  own: { code: '42501' }, balance: <the sum> }"). `drift()` would find it, so the design's net holds;
  the comment's and the proposed design line's "refused" do not.
- **Fix (migration now if the words change: comment only).** Say the guard refuses a write not made
  by a trigger, and keep the design's "caught by the sum check" lines as they are. Holding it outright
  would take `apply_stock_movement` as `security definer` and `revoke insert, update` on balances from
  the app, a departure from 4.2's "the trigger runs as the app role".

### A6 (minor): override IDs and review flags take NULL elements, repeats and two dimensions

- **Where.** `0029_encounter_orders.sql:31` (`cardinality(override_allergy_ids) between 1 and 30`),
  `:35-37` (`review_flags <@ array[...]`).
- **What the design says.** 4.3, 6.1: "`allergyIds`: 1 to 30 IDs"; `review_flags` a "subset" of three
  flags.
- **Failure.** `'{NULL}'`, one ID twice, and a 2 by 2 array are accepted as override IDs; review flags
  `{allergy_unchecked,allergy_unchecked}` are accepted (C7; `probe-a-review.test.ts` F5, four parts).
  `order.allergy_override` details carry `allergyIds`, and `allergyOutcome` reads them.
- **Fix (can wait: the wire schema refuses these first).** A check can't hold a subquery, so an
  immutable function (one dimension, no null, no repeat: `array_ndims`, `array_position(x, null)`, a
  distinct count over `unnest`) used by the override check and the flags check; or leave it to the wire
  schema and say so in the column's comment.

## Questions

1. **A mapped line whose map is unknown.** 4.3's `encounter_orders_note_with_map` (`0029:68`,
   `(note_id is null) = (map_id is null)`) meets 6.1's "a `mapId` that is no field supply map of the
   team [is] stored as null and the line kept". The unit tells I1-order-entity to null the note with it
   (report, "Needs another unit"). That drops the line's `fromNote` read rule (5.1): it is then read by
   its item's marks only. Tried: C9 (a mapping line with a note and no map) is refused by the check.
   Would `check (map_id is null or note_id is not null)` (a map needs its note; a note may outlive an
   unknown map) be the better shape? It keeps the stricter read and 6.1's "the line kept".
2. **A void's time and its movement.** `voided_at` has no check against the receipt (as 0024's
   `error_at`), but the void's movement has one (`0028:59`). A void dated ahead by a phone's clock is
   refused class 23 at its movement unless I2 clamps the time as
   `services/api/src/sync/entities/patient-flag-change.ts:110` does (`least(coalesce(at, r.at), r.at)`).
   Worth a line in I2's brief?
3. **A restock's pair.** Nothing ties a restock's two rows: a `restock_in` or `restock_out` with no
   `pair_id`, and a `pair_id` on a dispense, are accepted (C6). 5.2 allows a `restock_in` alone (from
   outside). Leave it to the writer, or `check (pair_id is null or reason in ('restock_out', 'restock_in'))`?
4. **Source and provenance.** A `manual` line may carry a map and a note, and a `bundle_version` with no
   bundle is taken (C10). The read rule reads `note_id`/`bundle_id` whatever the source, so this only
   reads stricter. Should an unknown bundle's version be nulled with it (6.1)?
5. **Locations have no guard.** The app may update a location's kind, bag or id (my change of a bag to
   team stock was refused only by the one-team-stock index, C11). 4.1 names only the owner's change.
   Fine while the API's only update is the owner?
6. **A design sentence.** 4.2: "one any other movement makes with it true" includes `not_carried`; the
   code (`0028:93`) and the test (`stock-movements.test.ts:470-480`) start a `not_carried` row
   uncarried, which is the sensible reading. 4.2's sentence and the comment at `0028:84-86` should name
   `not_carried` among the uncarried.
7. **The unit's open question 1** (`patient_alerts.recorded_at` unchecked against the receipt): 0030
   follows allergies (D35), which have no such check; 0024, 0028 and 0029 have one. A design call; no
   finding.
8. **Primary keys on `id` alone.** Seven tables keep a `uuid` primary key on `id` (as 0024's do), so
   an order's, a patient alert's or an outing's id that another team already holds meets that key, not a
   team key. Tried as the app in team A with team B's order id (`probes-a/pk-cross-team.sql`, `.out`):
   a plain insert answers 23505 `encounter_orders_pkey` (for a push, class 23: a rejection, the queue
   goes on); `on conflict (id) do nothing` inserts nothing and says nothing; `on conflict (id) do update`
   answers 42501, DR13's queue stop. Phase 5's writer inserts plainly, so nothing is wrong today. Worth
   a line in I2's and I3's briefs (no `on conflict (id)`; a form's id another team holds answers 409
   `id_taken`)? 4's "every unique index starts with `team_id`" reads as all but these keys.

## Checked and sound

- Cross-team, both connections: every table's composite keys refuse another team's location, item,
  bag, outing, device, visit, note, patient, absorbed movement, opener and closer (23503); reads of team
  B from team A are empty; writes into team B are refused (42501) under the policy, and on the owner's
  connection the composite keys alone refuse every cross-team link (`probes-a/cross-team.sql`,
  `cross-team.app.out`, `cross-team.owner.out`).
- Point 2's writes: direct balance insert/update/delete 42501 (app and owner); movement update/delete
  42501; a second open alert 23505 `stock_alerts_one_open`; `count_absorbed` without its movement,
  dispense without its order, one of three void columns, `ordered_at`/`effective_at` after receipt
  23514 naming their constraints; a second void/end/close and a changed `review_flags` class 23 naming
  `*_voided_once`/`*_keeps_review_flags`; a token twice in a team 23505; an unknown push key 23514
  (`probes-a/rules.sql`, `rules.app.out`, `rules.owner.out`).
- Random walk from 4.2's words (my model, not the unit's): 3 seeds, 1658 movements of all nine reasons
  in multi-row statements; every balance equals its sum and `carried` is as 4.2 says at every 50th step
  and at the end (`probes-a/walk.mjs`, `walk.out`).
- Two connections at once: 120 commits under read committed, no lost update; the first-movement upsert
  race leaves one right row; under repeatable read 37 serialization failures (40001) and no drift. The
  API's team lock (D32) serializes these anyway (`walk.out`).
- `patient_of_change` (0029): 0026's body plus the two branches; all 18 lookups name the team. Taking
  the team out of any one of them fails the last case of `db/test/patient-of-change-team.test.ts` on an
  assertion (18 of 18), and so do 0024's body, 0026's body and 0024's body with the new branches
  (`probes-a/poc-team-bites.sh`, `.out`; `poc-old-bodies.sh`, `.out`).
- An order's patient is its visit's, an alert's its `patient_id`; an order on a visit with no patient
  gives null, as does team B's order, alert or visit, on both connections (`probes-a/poc-no-patient.sql`,
  `.out`). The unit's test has no no-patient case; a gap, not a defect.
- Migrations on data: base 58147c9 migrated (26) and seeded (two teams, made-up patients, devices,
  presets, visits, flag changes), then head applied 0027 to 0031 in one run
  (`probes-a/seeded-base-migrate.out`, `seeded-base-seed.out`, `seeded-head-migrate.out`). Each file runs
  in the runner's one transaction; additive (the only change to an earlier table is
  `devices_team_id_key`, which existing rows satisfy since `id` is already unique; 0029's foreign key on
  0028's `stock_movements` is to a table made in the same run); no `concurrently`; nothing needs an
  existing row.
- Postgres 17: nothing version-specific (`num_nulls`, `cardinality`, `jsonb_each`, `pg_trigger_depth`,
  `gen_random_uuid`, partial unique indexes, `<@` on text arrays); no text sort a collation changes in
  the migrations; every text `order by` in the five test files is `collate "C"`.
- Every unique index of the eleven tables starts with `team_id`, but the `uuid` primary keys of seven,
  each with `unique (team_id, id)` beside it, as 0024's tables have (`probes-a/unique-keys.sql`, `.out`;
  see question 8).
- The device key: 0027:11 adds `devices_team_id_key`; movements, orders, patient alerts and tokens key
  their device through it (`stock-locations.test.ts:127`, `:134`).
- The four guards (outing end, alert close, order void, alert end) follow 0024: the kept-column check
  over `jsonb_each`, class 23 with a constraint per refusal, version one step on, bookkeeping as
  0024's `m-1`; they hold for the owner too.
- The revokes are as 4 says, pinned by `rights()` in the tests: delete on locations, outings, balances,
  alerts, orders and patient alerts; update and delete on movements, members and bags; the app keeps
  insert and update on balances for the trigger.
- My 13 per-table bites (each of the nine policies beyond 0029/0030's, which the unit bit, the three
  revokes and the location kind) each fail their test on an assertion (`probes-a/bites-a.json`,
  `bite.py`, `bites-a.out`). The unit's 42501-only assertions on balances
  (`stock-movements.test.ts:613`) are backed by `rights()` and `drift()`, so they don't pass for the
  wrong reason.
- PHI and audit: no migration writes the audit log; text columns that hold patient detail
  (`lab_result`, `override_reason`, `void_reason`, alert `text`, `end_reason`) carry the design's
  comment; the outbox's column list is pinned (`push.test.ts:237`); apart from A1 and A4, no column
  outside a patient row can hold free text.

## Where each rule of section 4 is held

| Rule (design 4) | Migration | Test |
|---|---|---|
| `team_id` to `teams`, `created_at`, `uuid` ids | every table | each file's column pin (`columnsOf`) |
| Policy, `using` and `with check` | 0027:127-137, 0028:182-192, 0029:125-128, 0030:98-101, 0031:56-66 | "hides each team’s rows..." in each file; bites `*-team-polic*`, mine per table |
| Every key to a team table composite; device via `devices_team_id_key` | 0027:11, 27, 101, 115, 117; 0028:36-40, 140-144; 0029:57-67, 135; 0030:40-41; 0031:20 | `stock-locations:127, 134, 224, 590`; `stock-movements:355, 753`; `encounter-orders:420, 752`; `patient-alerts:273`; `push:206` |
| Unique indexes start with `team_id` | all | `*:720/939/790/597/419` index pins |
| Shape of 0024 for one-mark records | 0029:9-122, 131; 0030:11-104 | `encounter-orders:465-716`; `patient-alerts:307-562` |
| Append-only: `forbid_mutation` + revoke | 0027:121-124, 140; 0028:65-66, 194 | `stock-locations:506, 624`; `stock-movements:392` |
| 4.1 one team stock; a bag's id is its preset's; owner only on a bag | 0027:17, 30-32, 35 | `stock-locations:166, 179, 197, 245` |
| 4.1 outing end once, both or neither; guard | 0027:53, 63-87 | `stock-locations:336-439` |
| 4.1 members' 1 to 3 and lead: the API's | none (by design) | `stock-locations:494` pins that the DB takes any number |
| 4.1 a bag on one route a day; the outing's day | 0027:113, 115 | `stock-locations:560, 580` |
| 4.2 quantity, reasons, 0 only for counts | 0028:15-17, 50-51 | `stock-movements:214, 223` |
| 4.2 order exactly for dispense/void, once a reason | 0028:42, 52 | `stock-movements:252` |
| 4.2 absorbed movement exactly for `count_absorbed`, once | 0028:46, 53 | `stock-movements:273` |
| 4.2 absorbed one is a dispense or void of the line, opposite | **not held** (A2) | none |
| 4.2 `pair_id` the restock's two rows | not held (Q3) | none |
| 4.2 counted for counts, 0 for not carried | 0028:21, 54-56 | `stock-movements:297` |
| 4.2 note 3 to 300, required for recount/not carried | 0028:24, 57 | `stock-movements:316` |
| 4.2 note only for those (7, 9) | **not held** (A4) | none |
| 4.2 act line once | 0028:44 | `stock-movements:330` |
| 4.2 effective_at not after receipt | 0028:59 | `stock-movements:344` |
| 4.2 balance is its sum; `carried` rules | 0028:70-105 | `stock-movements:411-537` (walk, `drift`) |
| 4.2 a direct write caught | 0028:107-121 (refused unless in a trigger: A5) | `stock-movements:613` |
| 4.2 alerts: kinds, one open, close once, no delete | 0028:126-179, 195 | `stock-movements:678-878` |
| 4.3 columns and ranges | 0029:9-73 | `encounter-orders:233-409` |
| 4.3 note exactly with map | 0029:68 | `encounter-orders:338` (Q1) |
| 4.3 override both or neither, 1 to 30 IDs | 0029:31-32, 69 (IDs as a set: A6) | `encounter-orders:369` |
| 4.3 review flags a subset, set before insert, never changed | 0029:35-37, guard | `encounter-orders:394, 509` |
| 4.3 the void three or none, once; nothing else changes | 0029:71, 84-122 | `encounter-orders:468-682` |
| 4.3 `patient_of_change` from 0026, every lookup in the team | 0029:143-230 | `patient-of-change-team:345-367`; my 18 bites |
| 4.3 no migration touches a preset table | none touch one | grep |
| 4.4 patient alerts: kinds, text, sensitive, end three or none, guard, no delete | 0030:11-104 | `patient-alerts:164-562` |
| 4.4 `CHART_TABLES` group | API (I1-alert-entity) | not this unit |
| 4.5 tokens: platform, length, one a phone, unique in the team | 0031:9-26 | `push:104-226` |
| 4.5 outbox: listed key, one a team-dedupe, counts, sent or dropped | 0031:32-53 | `push:254-379` |
| 4.5 no column could hold a name, an item or free text | **not held** (A1) | `push:301` passes without it |

## Probe files

All in `<scratch>/p6/review-i1a/probes-a/`:
`probe-a-review.test.ts` + `probe-a-review.out` (the findings, failing at head);
`candidates.sql` + `candidates.app.out` (C1 to C11); `fix-f1-0031.diff`, `fix-f1-trial.out`,
`fix-f1-trial-probe.out`, `0031_push.head.sql` (A1's fix tried); `pk-cross-team.sql` + `.out` (Q8);
`unique-keys.sql` + `.out`; `fixture.sql` + `.out`;
`cross-team.sql` + `.app.out`, `.owner.out`; `rules.sql` + `.app.out`, `.owner.out`; `walk.mjs` +
`walk.out`; `poc-team-bites.sh` + `.out`; `poc-old-bodies.sh` + `.out`; `poc-0026.sql`, `poc-0029.sql`;
`poc-no-patient.sql` + `.out`; `bite.py`, `bites-a.json` + `.out`; `seeded-base-migrate.out`,
`seeded-base-seed.out`, `seeded-head-migrate.out`.

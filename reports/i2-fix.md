# I2-fix report: the fix round of I2's two reviews

Unit I2-fix of phase 6, built in the worktree `.claude/worktrees/p6-i2` on branch `p6/i2`, on top of
`aae74c8c8599b5fb53e4c950f18344d4b7511d50` (I2's head as its two reviews read it), backed up to
`claude/p6-wip-i2-fix`. Work folder `<work>/i2-fix`, lock `<lock>`. The reviews are
`<work>/review-i2/review-a.md` (A, with `probes-a/`) and `<work>/review-i2/review-b.md` (B, with
`probes-b/`).

## Commits

Every commit past `aae74c8`, oldest first (the structured answer gives each SHA in full). Each
carries the copies of this report and the bites file as they stood.

| SHA | Subject | Card |
|---|---|---|
| `87e1ff4` | Hold the settings read to its team with a case that fails without it | F1 |
| `c540903` | Keep the orders to review whole when another team's order is among a page's rows | F2 |
| `7f69ed9` | Type the settings case's two teams, which the typecheck refused | F1 (its case's types) |
| `31ac129` | Make a bag's location only when its owner changes | F3 |
| `a38c3cf` | Write the demo stock with plain inserts and say why when its outing's ID is held | F4 |
| `4009487` | Hold the supply log's first day and a line's alert order with cases | F5 |
| `a27c39d` | List the story's outing members as the API answers them | F6 |
| `5980d9c` | Say the Done when story is walked on one clock | F7 |
| `92d108b` | Show a stock alert opened by an order line the reader may not read by its day only (F8) | F8 |
| `03e0639` | Hold outingFor's bag filter with a case, list the test server in answeredBy, fix a stale sentence (F9) | F9 |

Then one commit that carries this report's last copy, with no code (its SHA is in the structured
answer's `head`).

## Cards

Each card: what changed, its tests, its bites, any departure.

### F1. The settings read keeps its team, and a case fails without it (A: I2A-1): done

No code change. `inventorySettings` (`services/api/src/inventory/locations.ts`) already names its
team; nothing held it.

- Test: `services/api/test/inventory-locations.test.ts`, "reads only its own team’s settings: its
  minimums, Recount due and alerts, with row-level security out of the way (D146)". On
  `bypassRowSecurity(h)`, two teams with a bag whose line was set up 8 days ago at 2 under a minimum
  of 5 (a reminder opens in each): one team with minimums on and `recountDays` 7, the other with no
  recount and minimums turned off after its reminder opened. Each reads, on its own bypass scope, the
  locations list (`recountDue`, `openAlerts`), the bag's stock page (the line's `minimum` and its
  alerts' kinds) and the portal's alerts list: the first `{true, 1}`, `{5, ['below_minimum']}` and its
  reminder; the second `{false, 0}`, `{null, []}` and none.
- Bite `settings-team`: review A's mutation as it applied it (`where p.kind = 'settings' order by
  (p.team_id = ${teamId}) limit 1`, another team's settings read first). Whichever other team's
  settings come first, the case fails on an assertion: the first team loses its Recount due (no other
  team in the file keeps a recount period), and the second is shown a minimum and a reminder (every
  other team's minimums are on).
- Departure: none.

### F2. The orders to review keep a page whole whatever another team holds (A: I2A-2): done

No code change. `ordersToReview` (`services/api/src/orders/reads.ts`) already names its team in the
batch query; nothing held it.

- Test: `services/api/test/orders-review.test.ts`, "keeps a page whole when another team’s flagged
  order falls among its rows, on the bypass scope", review A's probe case
  (`probes-a/rev-i2-a-review.test.ts`), after the paging case: a third team's flagged order at
  13:39:47, between h1 and h2, and Doc's first page read on the bypass scope equals the route's, its
  cursor h2. It reads on from the cases before it (the bypass case's other team's order, newer than
  every order of the team, and the paging case's h1 and h2), as its comment says, so the third team's
  order is the fifty-first row of Doc's first batch only were the team taken out.
- Bite `review-page-team`: review A's `mutations-review-team.json` (`where o.team_id = ${teamId}` made
  `where true`). It runs the whole file, since the case needs the cases before it: the case fails on
  an assertion (49 orders, not 50) and the other eight pass, as `probes-a/rev-i2-a-review.mutated.out.txt`
  shows.
- Departure: none. The case's name and comment are the repository's, not the probe's.

### F3. An owner of none on a bag with no location writes nothing (A: I2A-3): done

`setBagOwner` (`services/api/src/inventory/locations.ts`) read the bag's owner only after
`ensureLocation` had made its location, so none sent for a bag that never moved found the owner it
had (none), logged nothing, and kept the row it had just made: a write without its event. Now a bag
with no location has no owner: the owner is read only when the location exists, none for such a bag
answers the listing and writes nothing, and `ensureLocation` runs only when the owner changes, so
the location is made with the event that logs it. The answer is read by the bag, as before (the
listing finds a bag's row by its bag). The doc comment says the same in place of "A bag that never
moved has its location made here".

- Test: `services/api/test/inventory-locations.test.ts`, "an owner set to none on a bag with no
  location writes no row without its event" (review A's probe, in the PATCH cases): none for a new bag
  answers 200 with `owner: null`, leaves no row (`ownerRow` null), the team's inventory footprint as it
  was and no `inventory.bag_owner_set`; then a real owner makes the location with one event whose
  details are `{locationId, ownerUserId, previousOwnerUserId: null}`. Before the fix it failed for the
  right reason: `expected { ownerUserId: null } to be null`.
- Bite `owner-none-no-location`: `ensureLocation` moved back before the owners are compared, as at
  `aae74c8`; the case fails on the same assertion.
- Departure: none. The existing case "writes and logs nothing for the owner a bag already has" ends
  with "A bag with no owner given none makes no location either", which is now what the code does.
- The test server: no change. Its `setBagOwner` is a test hook keyed by team and bag, with no
  location rows and no events, and none for a bag with no owner already leaves it as it was. No
  phone sees whether a location row exists, only a bag's owner (the field bundle).

### F4. The demo seed writes plain inserts, and says why when another team holds its outing's ID (A: I2A-4): done

`db/seed/demo-inventory.ts`: the location, each movement and the outing are plain inserts now (the
three `on conflict (id) do nothing` are gone, and the counts the run reports are the rows it wrote:
every line of the set-up, and one outing). Before anything is written, where the demo staff are
members (the outing is written only there), the run reads `bag_outings` for the demo outing's ID by
the ID alone, whoever's row it is, and where one holds it writes none of the stock and says why:
`the outing would be refused (id_taken)`, the outings route's own refusal, naming no one and no team.
The comment says the read takes another team's row by its ID on purpose: the seed works as the
schema's owner at the platform's scope (`db/src/cli.ts`, `seed.ts`), which sees every team's rows.
The function's doc comment adds that each row is a plain insert, and that an outing another team
makes under the ID while a run works fails that run at the outing's own key.

Whether another team can hold the other two IDs: it cannot, so no check is added for them, and a
plain insert's 23505 would be honest. A bag's location ID is its bag preset's
(`stock_locations_bag_is_its_preset`, 0027), and `team_presets.id` is a primary key across every
team (0023), held here by the demo team's own bag, which the run found in the team before it got
this far; team stock's ID is the server's (`gen_random_uuid()`, `movements.ts`). A movement's ID is
the server's everywhere but here (`movements.ts` inserts none, the column's default), and the seed
runs for the demo team alone. The team's own rows are what the run's first two checks find (its
set-up act; the bag's location). The members' and bag's inserts keep `on conflict do nothing`: their
tables key on the team and outing, not `id` alone, and they follow an outing the run has just made.

- Tests: `db/test/demo-inventory.test.ts`, a new describe "where another team holds the demo
  outing’s ID", each case with a database of its own (the demo outing's ID is one across every team).
  Review A's probe (`probes-a/rev-i2-a-seed.test.ts`), turned round to what the fix answers:
  - "writes none of the stock where another team’s outing holds the ID, says why, and leaves that
    outing as it was": the neighbouring team's outing under the ID, committed before the seed; the
    whole seed runs through, logs `  no demo stock: the outing would be refused (id_taken)`, writes
    none of the demo team's locations, movements, balances, alerts, outings, members or bags, and
    leaves the neighbour's rows as they were (audit left out on both sides, as the file's neighbour
    case does). Before the fix: `expected { code: '23503', … } to be null`.
  - "fails at the outing’s own key where another team makes an outing with the ID while it runs":
    the neighbour's outing written and not yet committed, so the run's check finds the ID free; the
    test waits until the run's insert of the outing waits on that row (`waitedForTheLock` takes an
    optional table now: a `transactionid` wait at an insert into it, within twenty seconds), commits
    it, and the run fails with `{23505, bag_outings, bag_outings_pkey}`, a plain insert's refusal at
    the outing's own key; the demo team holds none of the stock and the outing is the neighbour's.
    Before the fix: `{23503, bag_outing_members, …}`, the failure review A found.
- Bites: `seed-outing-id-free` (the check taken out: the committed case fails, since the plain insert
  refuses the run with 23505 where the seed should say why) and `seed-outing-plain-insert`
  (`on conflict (id) do nothing` put back on the outing's insert, the check kept: the race case fails
  on 23503). The location's and movements' plain inserts have no bite: no case can reach a conflict
  there, for the reasons above.
- Departure: none from the card. The second case is how the plain insert at the outing is held once
  the check stands in front of it; the card's bite list asks that putting the `on conflict` back fail.

### F5. Two read rules of `reads.ts` held by cases (A: I2A-5): done

No code change: both rules were right and nothing held them.

- Tests, `services/api/test/inventory-stock.test.ts`:
  - "lists the from day from its first instant and the to day to its last, and nothing past either"
    (the supply log's cases): four receipts at team stock, at 23:59:59.999Z the day before `from`,
    00:00:00.000Z on `from`, 23:59:59.999Z on `to` and 00:00:00.000Z the day after; the log from
    `from` to `to` lists the second and third alone, newest first, each `at` to the millisecond. The
    card names three lines; the fourth, the day before, holds the `from` bound from its other side as
    the next day holds `to`'s.
  - "lists a line’s two alerts oldest first, each with its minute: below its minimum, then below 0"
    (the stock page's cases): a bag line set up at 2 under a minimum of 5 three hours back (its
    reminder opens), then a dispense of 3 an hour back takes it to -1 (`negative` opens, the reminder
    stays open); the line lists both alerts, `[id, kind, since]` each, in the order they opened, each
    `since` its own minute. The reader holds `patients.view`, so the dispense's order is one they may
    read and its alert keeps its minute after F8 too.
- Bites: review A's `log-from-inclusive` and `stock-alerts-oldest-first` from
  `probes-a/mutations-rules.json`, each named to its case.
- Departure: none.

### F6. The story lists an outing's members as the API answers them (B: B-1): done

`packages/contract/test-vectors/inventory-done-when.json`: step 2's field bundle answer lists the
outing's members `["lead", "fieldUser", "logistics"]`, A–Z by display name, as every outing read
answers them (`outings.ts`, the test server's `_outingView`); it is the one answer in the story that
lists them. The story's outing (`outing.members`) and step 2's create request (`memberIds`) keep the
order they are sent in. The note says so: a request lists an outing's members in the order it sends
them, an answer A–Z by display name, so this outing answers Casey Nguyen (the lead), Jordan Lee (the
field user) and Sam Okafor (Logistics), in that order.

- Check: review B's walk (`probes-b/rev-b-story.probe.test.ts`, copied into `services/api/test/` for
  the run and removed after, never committed) with `ALIGN=1`: 44 `ok`, `BAD 0`; step 2's field bundle
  line now reads `ok`. Output `<work>/i2-fix/story-walk.aligned.out`.
- Tests and bites: none, as the card says; no test reads the story yet (I7 walks it).
- Departure: none.

### F7. The story says every place walks it on one clock (B: B-2): done

No code change. The story's note adds, after "until step 8 ends it": every place walks the story on
one clock; an online act (step 1's count and receipt, step 9's restock) is dated by the database's
time (`writeMovement` with `at` and `receivedAt` null, `counts.ts`, `restock.ts` `deskMove`,
`movements.ts` `coalesce(…, now())`), so the API test sets its harness clock to the database's
(`select now()`) before step 1 and dates the phone's change by it, and step 1's count is dated before
step 4's order, as it is in the field; in production the API's and the database's clocks agree.

- Check: the same walk with `ALIGN=1` (the probe sets the harness clock to the real time before step
  1 and before the dispense, as the note now asks): every expectation holds, `BAD 0`, with F6 in.
- Tests and bites: none, as the card says.
- Departure: none. For I7-server's brief: walk the story with the harness clock set from `select now()`
  before step 1 (the probe's `h.clock.set(new Date())` stands in for it on one machine).

### F8. A stock alert opened by an order line the reader may not read is shown by its day only (B: L-1, CO-19): done

The rule, as the card gives it. An alert whose opening movement (`stock_alerts.opened_by_movement_id`)
is a dispense, a void, or the `count_absorbed` that gives one back, whose order the reader may not
read, is shown with `since` null, `day` its UTC date and `hidden` true; every other alert keeps its
minute and gains `day`, with `hidden` false. Home's number is unchanged (it counts rows).

- One predicate (D99). `orderLinesRead` (`services/api/src/inventory/alerts.ts`) is the supply log's
  `orderOf`, the `orderShown` loop and `hiddenRow`, moved out of `reads.ts` unchanged: the absorbed
  movements' orders read by the team, each order loaded in the team and read once by `orderShown`, an
  order line hidden when its order is none, or one the read did not find or may not show. The supply
  log now calls it (`const { orderOf, orders, hidden: hiddenRow } = await orderLinesRead(...)`), and
  `alertsByDay` asks it of each shown alert's opener, which `openAlertsShown` now reads with the
  alert (`m.reason`, `m.order_id`, `m.absorbs_movement_id`, joined by the team). The `PLAN-OPEN
  (CO-19):` marker is on `alertsByDay`, in the card's words.
- Placement. `listAlerts` sorts by UTC day, newest first; in a day the alerts with a minute newest
  first, then by ID, then those shown by their day only, by location (team stock first, then bags
  A–Z by `byName`), the location's ID, item (A–Z, then ID), kind and ID. `stockAt` sorts a line's
  alerts by day, oldest first; in a day those with a minute oldest first, then by ID, then those
  shown by their day only, by kind and ID. `alertsListed` (Home's count) returns the shown rows
  unsorted now, since `listAlerts` places them; nothing else read its order.
- Contract. `StockAlert` and `AlertRef`: `since` nullable (date-time, "null on an alert shown by its
  day only"), `day` ("The UTC date it opened") and `hidden` added, described as the supply log's line
  is. `pnpm contract:generate` wrote `packages/contract/openapi.json`,
  `packages/contract/src/generated/api.ts` and `apps/mobile/lib/api/generated/api.dart` (the Dart
  `StockAlert` and `StockLineAlertsItem` gain `String day`, `bool hidden`, `DateTime? since`). No app
  code reads either yet.
- The test server (D52). `_stockAlerts` asks `_orderLineHidden` (its own reading of the rule: the
  movement's order, or the order of the movement it gives back; hidden when the team holds no such
  order or `_orderShown` hides it; an alert a test made by hand, naming no movement, opened on no
  order line), and places and sends the alerts as `listAlerts` does.
- `docs/decisions-for-review.md`: CO-19's Where cell gains `services/api/src/inventory/alerts.ts`
  after `reads.ts`, the round's one edit there. `node tools/decisions-check.mjs` passes.

Tests, one name on each side, "an alert opened by a dispense the reader may not read is shown by its
day only". Each API case sets the harness clock to the database's (`select now()`) and back after,
so an order's day and its alert's are one day, as in production.

- `services/api/test/inventory-alerts.test.ts`, describe "an alert opened by an order line its reader
  may not read (CO-19)": review B's reader (Logistics with `patients.view`, `inventory.view` and
  `inventory.manage`, not `patients.view_sensitive`). Bag A's water counted below its minimum and
  team stock's water taken below 0 by a restock, each with its minute; then a member of today's run
  gives 2 of a sensitive kit from team stock and from bags A and B (1 each), in that order. Logistics'
  portal list: the restock's, then the count's, each with its minute, then the kit's three by their
  day (`since` null, `day` the order's UTC date, `hidden` true), team stock's, A's, B's; the rest of a
  hidden alert as any other (balance -1, the outing). A Program Admin with
  `patients.view_sensitive` reads all five minutes, newest first. A second team, the kit given in the
  other order (B, A, team stock), lists the same places. The phone's surface: Logistics as the
  portal, with the phone's seven keys only; an `inventory.manage` holder who may read the orders,
  every minute; the run's lead without `patients.view_sensitive`, nothing while the run is under way
  (`onRun` true), then the count's alert with its minute and the kit's three by their day (team
  stock's water fell on no run).
- `services/api/test/inventory-stock.test.ts`: a bag whose kit line a sensitive kit's order takes
  below 0 (minimums off), then a restock from team stock, minimums on, opens its reminder with its
  minute: Logistics reads `[reminder with its minute, negative by its day]`, a Program Admin both
  minutes oldest first, team stock's restock alert its minute. Two more bags whose kit line the kit's
  orders take below the minimum and below 0, one in each order: each reads both by their day,
  `below_minimum` then `negative`, whichever opened first.
- `apps/mobile/test/sync/fake_reads_test.dart`, the stock alerts group: a sensitive kit given from team
  stock by someone on no run, then from the run's bag. Logistics (no `patients.view_sensitive`) reads
  the two alerts with a minute, then the kit's two by their day, team stock's first though it opened
  first (`since` null in the raw answer); the lead, nothing while the run is under way, then the
  socks' alert with its minute and the bag's kit by its day; a keeper with `inventory.manage` who may
  read the orders, every minute, newest first.
- Existing cases: each reader that reads an alert opened by an order now holds `patients.view` (said
  in a comment), so its alerts keep their minute; every expected alert gains `day` and `hidden: false`;
  the phone's raw keys are `day, hidden, id, item, kind, location, since`. The test server's
  "lists only the team’s own alerts…" twin's reader gains `patients.view` for the same reason.
- Before the change both API files failed for the right reason (`since` given, no `day` or `hidden`,
  the alerts placed by their minute); the test server's group failed on the regenerated client (`day`
  missing).

Bites (`bites.json`), each run after the commit:

- `order-line-hidden`: `orderLinesRead`'s predicate never true. The alerts case, the stock case and
  the supply log's "shows a dispense’s visit only to a reader of its order…" each fail: one predicate.
- `order-line-hidden-test-server`: `_orderLineHidden` never true; the test server's twin fails.
- `alerts-day-only-placement` and `alerts-day-only-placement-test-server`: the list placed by the
  minute, newest first, as before. `alerts-day-only-by-place` and
  `alerts-day-only-by-place-test-server`: the alerts shown by their day only placed among themselves
  by their minute.
- `stock-alerts-day-only-placement`: a line's alerts by the minute, oldest first, as before;
  `stock-alerts-day-only-by-kind`: those shown by their day only placed by their minute.
- F5's `stock-alerts-oldest-first` re-pointed: its line sort is now the minute branch of `stockAt`'s
  placement (`was` in the entry).

Review B's differential, again (`probes-b/rev-b-diff.probe.test.ts` and `rev_b_diff_probe_test.dart`
copied into the worktree for the run and removed after, never committed; `diff_compare.py`). The
probes map `since` to `SINCE`; the copies map `day` to `DAY` too, since the API's alert opens by the
database's clock and the test server's by its own, as `since` does. Result
(`<work>/i2-fix/diff/diff-compare.out`): the same 20 differences as review B's run, line for line, all
the bag names' order (L-2), and nothing else. Both sides give the probe's `manageOnly` reader (no
`patients.view`) its two order-opened alerts with `hidden` true, team stock's before bag alpha's, in
both of the probe's reads.

Departures, and what the card leaves open:

- None from the rule. Beyond the card's list: the stock case's two bags (two alerts by their day on
  one line, in either order) and the test server's Logistics (two by their day across locations),
  each with a bite, since a place rule with one hidden alert in its case is not held.
- `day` is the alert's own UTC date, its `opened_at`: an online order's is its transaction's, a
  phone's the day the server received the push. The supply log's line has its movement's day, the
  order's own time held to its receipt, so the two can differ by a day for an order given before
  midnight and synced after it. Neither tells the minute.
- The portal keeps a hidden alert's `balance` and `outing` (its name, date, lead and members), as the
  card's rule names only `since`. The supply log's hidden line keeps its bag and day, from which that
  day's outing follows, so nothing new is told; an open question all the same (below).

Words for the coordinator, as the card gives them:

- CO-19's Choice gains: "An alert opened by an order line the reader may not read is shown by its day
  only, as its supply log line is."
- The design's 5.6 and section 7's alerts row (`GET /v1/inventory/alerts?surface=`, "bag, item, kind,
  since when, …") gain "by its day only, when its opener is an order line the reader may not read."
  Section 8's "Restock alerts, and a count on Home" row ("bag, item, balance, since when, who was out
  with it") says "since when" too, and is stale the same way.

### F9. Three small things from I2's report: done

- `apps/mobile/test/sync/fake_parity_test.dart` (the sentence was at line 8801): "The test server
  holds no outings: theirs is one the team does not hold" now says what the case does: its twin's
  outing is another team's; here it is an ID no team holds, which the order stores as none all the
  same, since the test server finds an order's outing in its own team alone (`_outing`). The case is
  as it was.
- `outingFor`'s bag filter. With `and b.location_id = ${on.locationId}` taken out of
  `services/api/src/inventory/movements.ts` by hand (the file copied aside, put back, `git diff
  --quiet` after; never committed), all 17 cases of `services/api/test/inventory-movements.test.ts`
  passed: every outing of the case's describe takes the one bag. So "finds a bag’s outing by the bag"
  gains the test server's twin's run: yesterday's, which takes another bag and holds 06:00 today too,
  would come first by its date; an order at 06:00 from the bag is on today's. The API's run takes
  another bag rather than none, as the twin's does, since `outingFor` joins an outing's bags, so a run
  with none is never read whatever the filter. Bite `outing-for-bag-filter`. `movements.ts` is as it
  was. The twin's comment (`fake_reads_test.dart`), which said the API's runs all take the bag, says
  the twin now has the same run.
- `packages/contract/test-vectors/stock-rules.json`: `answeredBy` lists
  `apps/mobile/test/sync/fake_server.dart` under `outingOf`, and under `alertEffect` and `absorbs`
  too, and the note's sentence on `answeredBy` names it and its two readers. A new test-server case,
  "answers exactly the functions stock-rules.json gives the test server" (`fake_reads_test.dart`,
  before its `outingOf` reader), checks that `answeredBy` gives that file exactly those three. With
  the file taken out of `outingOf`'s list it fails (`Actual: ['alertEffect', 'absorbs']`); bite
  `answered-by-test-server`. The TypeScript and Dart readers are unchanged and pass.
- Departure, with its evidence: the card lists the test server under `outingOf` alone, but
  `fake_parity_test.dart` ("opens and closes a line’s alerts, and takes a count to hold a movement, as
  stock-rules.json holds") reads every `alertEffect` and `absorbs` case with the test server's own
  `FakeSyncServer.alertEffect` and `FakeSyncServer.absorbs`. Listed under `outingOf` alone, the check
  "as the other two do" (exactly the functions `answeredBy` gives the file) would hold a list that
  leaves out two functions the file answers. The one check sits in the `outingOf` reader's file,
  naming the other reader; `fake_parity_test.dart`'s reader is as it was.

## Signatures and shared files another unit could meet

- `services/api/src/inventory/alerts.ts` (I2's file; I3, I5 and I6 read what it answers):
  - `OpenAlert` gains `openerReason: MovementReason`, `openerOrderId: string | null` and
    `openerAbsorbsMovementId: string | null`, which `openAlertsShown` reads with each alert (its
    opening movement, joined by the team).
  - `interface OrderLine { reason: MovementReason; orderId: string | null; absorbsMovementId: string | null }`.
  - `interface OrderLinesRead { orderOf(line): string | null; orders: ReadonlyMap<string, { encounterId: string; patientId: string | null } | null>; hidden(line): boolean }`.
  - `orderLinesRead(tx: Tx, scope: TeamScope, lines: readonly OrderLine[]): Promise<OrderLinesRead>`:
    CO-19's one predicate (D99), asked by the supply log and by the alerts. A later read that shows
    an order line, or anything an order line opened, asks it rather than a copy.
  - `alertsByDay(tx: Tx, scope: TeamScope, rows: readonly OpenAlert[]): Promise<Set<string>>`: the IDs
    of the alerts shown by their day only. It carries the `PLAN-OPEN (CO-19):` marker.
  - `dayOpened(a: { openedAt: Date }): string`: an alert's UTC date.
  - `StockAlert` (each item of `GET /v1/inventory/alerts?surface=`): `since` is `string | null` now,
    with `day: string` and `hidden: boolean` added. `StockAlerts.alerts` is described as by UTC day,
    newest first; in a day, the alerts with a minute newest first, then by ID, then those shown by
    their day only.
  - `alertsListed(tx, scope, surface)` returns its shown rows unsorted now. Home's count
    (`services/api/src/encounters/counts.ts`) counts them, and `listAlerts` places them. I3's drain,
    which sends a person's count of shown alerts, calls `alertsListed` (D99) and needs no order.
- `services/api/src/inventory/reads.ts`: `AlertRef` (a stock line's `alerts[]` on
  `GET /v1/inventory/locations/{id}/stock`) has the same three fields, placed by day, oldest first.
  The supply log's own answer is unchanged.
- The contract, written by `pnpm contract:generate` in F8's commit: `packages/contract/openapi.json`,
  `packages/contract/src/generated/api.ts`, `apps/mobile/lib/api/generated/api.dart` (`StockAlert` and
  `StockLineAlertsItem` gain `String day`, `bool hidden`, `DateTime? since`). No app code reads
  either shape yet: the portal has no inventory page (I6), and the phone's alerts list is I5's.
- The test server, `apps/mobile/test/sync/fake_server.dart`: `_stockAlerts` answers the same three
  fields and places the alerts as `listAlerts` does; `_orderLineHidden(userId, perms, teamId,
  movementId)` is its reading of the predicate. I5's tests read alerts from it.
- `packages/contract/test-vectors/inventory-done-when.json` (I7 walks it): step 2's field bundle
  lists the outing's members A–Z by display name, and the note says the story is walked on one clock.
- `packages/contract/test-vectors/stock-rules.json`: `answeredBy` gives
  `apps/mobile/test/sync/fake_server.dart` under `outingOf`, `alertEffect` and `absorbs`, and a
  test-server case holds exactly that list. A function the test server comes to answer goes in both.
- `db/seed/demo-inventory.ts` (I6 and I7 read the seeded stock): what it writes for the demo team is
  unchanged; where another team holds the demo outing's ID it writes none of the stock and says why.
- `services/api/src/inventory/locations.ts`, `setBagOwner`: none for a bag with no location answers
  the listing and writes nothing.
- `db/test/demo-inventory.test.ts`'s own `waitedForTheLock(sql, insertInto?)` takes an optional
  table to wait at. It is local to that file.

## The reviews' findings and questions, and what closed each

| Raised | What it was | Closed by, or why it stays |
|---|---|---|
| A: I2A-1 | The settings read's team taken out with no case failing | F1, `87e1ff4` (with `7f69ed9`): `inventory-locations.test.ts` "reads only its own team’s settings: its minimums, Recount due and alerts, with row-level security out of the way (D146)"; bite `settings-team` |
| A: I2A-2 | The review list's team taken out with no case failing, and a page then comes back short | F2, `c540903`: `orders-review.test.ts` "keeps a page whole when another team’s flagged order falls among its rows, on the bypass scope"; bite `review-page-team` |
| A: I2A-3 | An owner of none on a bag that never moved writes a location row and no event | F3, `31ac129`: `setBagOwner` makes the location only when the owner changes; `inventory-locations.test.ts` "an owner set to none on a bag with no location writes no row without its event"; bite `owner-none-no-location` |
| A: I2A-4 | The seed drops the demo outing without a word when another team holds its ID | F4, `a38c3cf`: plain inserts and a check that says why; `db/test/demo-inventory.test.ts`, describe "where another team holds the demo outing’s ID", two cases; bites `seed-outing-id-free`, `seed-outing-plain-insert` |
| A: I2A-5 | Two read rules of `reads.ts` pass without them | F5, `4009487`: `inventory-stock.test.ts` "lists the from day from its first instant and the to day to its last, and nothing past either" and "lists a line’s two alerts oldest first, each with its minute: below its minimum, then below 0"; bites `log-from-inclusive`, `stock-alerts-oldest-first` (re-pointed in F8) |
| A: limit | An outing sent again with the same body by someone else answers 201 | Stays: a limit the coordinator lists in the As built. Nothing built |
| A: limit | An end's body `{id}` is stored nowhere | Stays: a limit in the As built |
| A: limit | An outing's end is stamped by the API's clock, movements by the database's | Stays: a limit in the As built (I2's documented departure) |
| A: limit | The locations list's statistics query's team (`locations.ts:233` at `aae74c8`) can be taken out with no answer changing | Stays: a limit in the As built, with the next row. The query is unchanged at the head |
| A: limit | Most other team filters read by IDs the team's own rows gave, so no case can fail on them | Stays: a limit in the As built |
| A: question 1 | The same act ID in another team: restocks, receipts, counts and Not carried accept it, outings refuse it | Stays: the coordinator records the rule in section 7 (a restock's, receipt's, count's and Not carried's IDs are the team's own, 0028's key; an outing's is global, 409 `id_taken`). Nothing built |
| A: question 2 | An online act is dated by its transaction's start, not by when it took the team lock | Stays: a limit in the As built. I1b's `movements.ts` is as it was |
| B: B-1 | The story's step 2 lists the outing's members in the order they were sent | F6, `a27c39d`: the field bundle's members A–Z by display name, and the note says so. Review B's walk, `ALIGN=1`: 44 `ok`, `BAD 0` after F6 and again at `03e0639`. No test reads the story yet (I7 walks it) |
| B: B-2 | The story's "today" is the harness clock's, but the routes date rows by the database's | F7, `5980d9c`: the note says the story is walked on one clock, set from `select now()`. The same walk: `BAD 0`. The line for I7-server's brief is below |
| B: L-1 | A stock alert tells the minute of a dispense the supply log hides by its day (CO-19) | F8, `92d108b`: such an alert is shown by its day only, on the portal, the phone and a stock line, by the supply log's one predicate (`orderLinesRead`), and the test server alike. Cases "an alert opened by a dispense the reader may not read is shown by its day only" in `inventory-alerts.test.ts`, `inventory-stock.test.ts` and `fake_reads_test.dart`; eight bites, with F5's re-pointed (F8's section); CO-19's Where cell. CO-19's Choice words are the coordinator's (below) |
| B: L-2 | The test server orders names by code unit, the API by English rules | Stays: a limit, which the test server's header states (its `_byName` paragraph). F8's differential shows the same 20 differences, all this one |
| B: L-3 | The reads' Not carried check on a below-minimum alert is a second line no write reaches | Stays: a limit. Neither side's check changed |
| B: questions | "None open beyond L-1" | L-1 is closed by F8 |
| Brief: F8's push | A push to `inventory.manage` and the lead is queued when the alert opens, so its arrival tells when the dispense reached the server | Stays: it goes in CO-19's row (the coordinator's), with the choice to hold such a push to the outing's end. No push is built yet (I3) |
| I2's report | The stale sentence in `fake_parity_test.dart`; `outingFor`'s bag filter held by no case; `answeredBy` without the test server | F9, `03e0639`: the sentence says what the case does; `inventory-movements.test.ts` "finds a bag’s outing by the bag" gains another bag's run, bite `outing-for-bag-filter`; `answeredBy` names the test server under three functions, `fake_reads_test.dart` "answers exactly the functions stock-rules.json gives the test server", bite `answered-by-test-server` |
| I2's report | I2's departures and the design's stale lines | Stay: the coordinator's, at the landing. This round's are listed below |

## Stale design lines

In `docs/design/phase-6-orders-inventory-alerts.md`, by section and the design's words (line numbers
at the head), for the coordinator to update when the unit lands. I2's own (its report's "Stale design
lines") still stand beside these.

1. 5.6, "Who is shown a stock alert, and when" (lines 519 to 528): no sentence gives an alert's time.
   The card's words: it gains "by its day only, when its opener is an order line the reader may not
   read." (F8). It fits after the portal's and the phone's bullets: an alert whose opening movement is
   a dispense, a void or the `count_absorbed` that gives one back, whose order the reader may not
   read, is shown with its day and no minute, after that day's alerts with a minute.
2. Section 7, the `GET /v1/inventory/alerts?surface=` row (line 619): "bag, item, kind, since when,
   and on the portal balance and who was out with it". The card's words: "since when" gains "by its
   day only, when its opener is an order line the reader may not read." (F8). The row names no order;
   the answer is by UTC day, newest first, the alerts with a minute first in a day.
3. Section 8, the "Restock alerts, and a count on Home" row (line 652): "Open alerts as 5.6 shows
   them: bag, item, balance, since when, who was out with it." Its "since when" is stale the same
   way (F8).
4. Section 11, row 13 (CO-19, line 753), the default: "The supply log shows a reader a dispense of an
   order they may not read by its day only, with no user, time or visit, since those are its visit's
   author and minute (4.3, 5.1, 6.1, 7)". It gains CO-19's new sentence: "An alert opened by an order
   line the reader may not read is shown by its day only, as its supply log line is." (F8).
5. "Decisions to copy into the plan's D-table", D156 (line 50): "The supply log shows a movement of
   an order it hides by its day only, with no user, time or visit (5.1, 6.1, 7)". It covers the stock
   alert that such a movement opened too, by the same function (`orderLinesRead`, D99) (F8).
6. 13.4, the I2-alerts row (line 963): its markers are "`PLAN-OPEN (PL-27)`, `(BM-86)`, `(BM-87)`";
   `api/inventory/alerts.ts` carries `(CO-19)` too, on `alertsByDay` (F8).
7. 13.4, the I2-fake-reads row (line 968): "`GET /v1/inventory/alerts?surface=phone` by
   `alertVisibleTo`". The test server's answer also shows an alert by its day only when its opener is
   an order line the reader may not read (`_orderLineHidden`) (F8).
8. "As built (I1b, Dec 9)" (line 597): "The test server keeps no outings (an order's `outingId` is
   stored as none)". It keeps outings since I2, and stores an order's outing when the order's team
   holds it (`_outing`); F9's sentence in `fake_parity_test.dart` now says so of its case.

Not stale, checked: 4.1's "`ensureLocation` inserts it in the transaction of the bag's first
movement, owner change or outing" (line 358) is what F3 makes true; section 7's stock row (line 610)
names no alert time; 10.1 names neither the members' order nor a clock (the story's note does, F6
and F7).

## Lines for later units' briefs

Taken already from I2's report, and still true after this round: `count_out_of_range`'s words (I6);
the seeded stock (I6, I7: F4 changes nothing the demo team holds); the readers of I2's shared names
(I3, I5, I6). This round adds:

- I3 (push): the drain's count of a person's shown alerts is `alertsListed`'s (D99), which now
  returns its rows unsorted; a count does not mind. A push queued when an alert opens tells, by
  arriving, about when its opener reached the server; whether to hold such a push to the outing's
  end, when its opener is an order line the person may not read, is CO-19's row (the coordinator's
  choice). Until it is chosen, 5.6's push is built as written.
- I5 (the phone's stock alerts): `GET /v1/inventory/alerts?surface=phone` answers `since` as
  `DateTime?`, with `day` (a UTC date) and `hidden`. An alert with `hidden` true has no `since`: show
  its day alone, with no time and nothing relative ("2 hours ago"), and keep the API's order (by day,
  newest first; in a day, the alerts with a minute, then those by their day only), never sorted
  again by `since`. The test server answers the same. In a test, a reader without
  `patients.view_sensitive` reads a sensitive item's alert by its day only, and a reader without
  `patients.view` every alert an order opened; a reader who must see the minute holds both.
- I6 (the portal): Restock alerts, the Inventory page's and a location page's alerts, and a stock
  line's `alerts[]` (`GET /v1/inventory/locations/{id}/stock`, by day, oldest first) show an alert
  with `since` null by its day alone, in the API's order. A hidden alert keeps its balance and its
  outing (open question 1). Its day can be one later than its supply log line's (open question 2).
- I7 (the Done when, the PHI pins and the whole-phase review): walk the story with the harness
  clock set from `select now()` before step 1 and the phone's change dated by it (F7); compare step
  2's members in order, A–Z by display name (F6). Review B's walk (`probes-b/rev-b-story.probe.test.ts`
  with `ALIGN=1`) passes at this round's head, 44 `ok`, `BAD 0`. The whole-phase review checks that
  no other surface tells an order line's minute to a reader who may not read the order: the supply
  log and the alerts are held (F8's bites); Home's count and the locations list give numbers only;
  the push is CO-19's row.
- Any unit that shows an order line, or something an order line opened: ask `orderLinesRead`
  (`services/api/src/inventory/alerts.ts`), and in the test server `_orderLineHidden`, rather than a
  copy (D99, D52).

## What I could not do

Nothing of F1 to F9 is left. Nothing renders the new fields yet (the portal's pages are I6's, the
phone's list I5's), so no screen pins an alert shown by its day only; the API, the stock line and the
test server do.

## Open questions

1. The portal keeps a hidden alert's `balance` and `outing` (its name, service date, lead and
   members), since the card's rule names only `since`. The supply log's hidden line keeps its bag and
   day, from which that day's outing follows, so neither tells more than the log; should a hidden
   alert drop its outing all the same, as its log line names no user? For CO-19's row.
2. A hidden alert's `day` is its `opened_at`'s UTC date: for an online order its transaction's, for a
   phone's push the day the server received it. Its supply log line's day is the movement's own
   (the order's time, held to its receipt). For an order given before midnight UTC and synced after,
   the two differ by one, which tells that the order reached the server on a later day than it was
   given, and nothing of its minute. Should the alert take its opener's day instead? It would need
   the opener's `effective_at` in the read; nothing else changes.
3. F8's push (from the brief): CO-19's row gains the choice to hold a push to `inventory.manage` and
   the lead until the outing's end when its opener is an order line they may not read. The
   coordinator's.

## Found outside the cards

No defect in the code. Two things for the landing, each with its probe:

1. Eleven of I2's bites (`docs/plan/phase-6-orders-inventory-alerts/bites/i2.json`, not this unit's
   file) no longer find their text, because F3 and F8 moved it: `loc-owner-audit-details` and
   `loc-owner-same-writes-nothing` (F3's `previous`); `log-hidden-order-unread`,
   `log-hidden-count-absorbed` and `log-absorbed-follows-order` (the supply log's predicate, now
   `orderLinesRead` in `services/api/src/inventory/alerts.ts`, whose line is `l`); `alerts-tie-by-id`
   (the alerts with a minute, now tied by `cmp`); and `fake-alerts-team`, `-open`, `-rule`,
   `-newest-first` and `-then-id` (the test server's `_stockAlerts`, re-indented). Each is re-pointed,
   with the same tests and the rule taken out the same way, in `<work>/i2-fix/i2-repointed.json`
   (a `note` on each says what moved), and run by script at this round's head (Checks, below). The
   coordinator re-points them in `i2.json` at the landing. Probe: a script that counts each bite's
   `old` in its file at the head, over every bites file of the phase.
2. The same count finds two older bites that did not apply at `aae74c8` either, so not moved by this
   round: `g4-fake-absorbed-date` (`i1b-fix.json`; the test server's line is now
   `last = write(-quantity, 'count_absorbed', receivedAt, absorbedOuting, absorbs: made.id);`) and
   `ph-alert-permission` (`i1b.json`; `apps/mobile/lib/sync/entities.dart`, whose comment above
   `permission: (_, _) => _chart,` has changed). For the coordinator; not re-pointed here.

## Needs another unit, or the coordinator

- The coordinator, at the landing: CO-19's Choice gains F8's sentence, and its row the push choice
  (open question 3); section 7 records the act-ID rule (A's question 1); the As built lists A's limits,
  A's question 2 and B's L-2 and L-3; the stale lines above; I2's eleven moved bites re-pointed
  (`<work>/i2-fix/i2-repointed.json`).
- I5: the phone's alerts list shows an alert with `since` null by its day, in the API's order.
- I6: the portal's alert lists and a stock line's alerts the same; the open questions on a hidden
  alert's outing and its day (1, 2).
- I3: nothing to build from this round until CO-19's push choice is made; the drain counts with
  `alertsListed`.
- I7: the story walked on one clock, its members compared in order.

## Checks

At the round's head, `03e0639`. The whole suites ran there on Dec 10 from 15:13 UTC
(`<work>/i2-fix/suites/`); a usage limit stopped the phone's test run before it ended. On Dec 11
the coordinator ran the phone's tests and the brief's other checks again at the same head
(`<work>/i2-fix/end/`), and every bite by script, one run at a time, in a clean checkout of the
head (`<work>/i2-fix/head-bites/`, which came back with no file changed).

| Check | Exit | What it printed |
|---|---|---|
| `pnpm -s lint`, `pnpm -s format:check`, `pnpm -s typecheck` | 0, 0, 0 | Nothing (Dec 10 and Dec 11) |
| `node tools/phi-guard.mjs`, `node tools/card-check.mjs`, `node tools/decisions-check.mjs` | 0, 0, 0 | Dec 11 |
| `git diff --check aae74c8..HEAD` | 0 | Nothing (Dec 11) |
| DB tests | 0 | 29 files, 521 tests passed (Dec 10) |
| API tests | 0 | 81 files, 2,305 tests passed (Dec 10) |
| Contract tests | 0 | 3 files, 26 tests passed (Dec 10) |
| Phone: `tool/format_check.sh`, `flutter analyze --fatal-infos` | 0, 0 | 340 files, 0 changed; no issues found (Dec 10) |
| Phone: `flutter test` | 0 | 4,819 passed, 29 skipped: "All tests passed!" (Dec 11) |
| Bites: this round's 17 (`bites/i2-fix.json`) | 0 | 17 run, 17 bite, each on an assertion (Dec 11) |
| Bites: I2's 11 that F3 and F8 moved, re-pointed (`<work>/i2-fix/i2-repointed.json`) | 0 | 11 run, 11 bite (Dec 11) |

Each card's bites ran after its card too (`<work>/i2-fix/bite-f1.log` to `bite-f9.log`; F6 and F7
have none, as their cards say), and each bit. The verification runs the round's bites again at the
head, and the landing runs every bites file of the phase with `--changed-since` the PR head it
lands on.

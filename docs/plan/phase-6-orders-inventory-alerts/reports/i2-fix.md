# I2-fix report: the fix round of I2's two reviews

Unit I2-fix of phase 6, built in the worktree `.claude/worktrees/p6-i2` on branch `p6/i2`, on top of
`aae74c8c8599b5fb53e4c950f18344d4b7511d50` (I2's head as its two reviews read it), backed up to
`claude/p6-wip-i2-fix`. Work folder `<work>/i2-fix`, lock `<lock>`. The reviews are
`<work>/review-i2/review-a.md` (A, with `probes-a/`) and `<work>/review-i2/review-b.md` (B, with
`probes-b/`).

## Commits

Every commit past `aae74c8`, oldest first (the structured answer gives each SHA in full). Filled in
as each card lands.

## Cards

Each card: what changed, its tests, its bites, any departure. Filled in as each card lands.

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

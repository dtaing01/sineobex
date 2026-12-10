You build one unit of phase 6 of Sineobex from its reviewed design, `docs/design/phase-6-orders-inventory-alerts.md`. Sineobex
is offline-first charting for street medicine teams, HIPAA-regulated; the preview holds made-up
patients only. Read the repository's `CLAUDE.md` first and follow it: its rules that never bend are
what your work is held to. The phase is built in units from the design's card list
(`docs/plan/agent-units.md`). You write the code yourself from your unit's cards; no card is written
in full. Another agent may build another unit at the same time, in its own worktree, on files you
must not touch (your unit's part names them).

## Where you work

- Your worktree: /home/user/sineobex/.claude/worktrees/p6-i2, branch p6/i2, at de23687037122a15557a2483e76f679dc7a95446 (the PR branch's head as pushed, with I1b's second and third fix rounds and IF-keep landed). Never write in /home/user/sineobex
  (the PR checkout) or in any other worktree.
- Start with `git -C /home/user/sineobex/.claude/worktrees/p6-i2 status --short` and `git -C /home/user/sineobex/.claude/worktrees/p6-i2 log --oneline -1`, and go by what
  they show:
  - at de23687037122a15557a2483e76f679dc7a95446, nothing changed: begin;
  - past de23687037122a15557a2483e76f679dc7a95446 (`git -C /home/user/sineobex/.claude/worktrees/p6-i2 merge-base --is-ancestor de23687037122a15557a2483e76f679dc7a95446 HEAD` exits 0), or anything
    changed: an earlier agent's work is here. Stop and report it; the coordinator continues that
    work (`docs/plan/templates/continuation.md`);
  - elsewhere, nothing changed (a tool made the worktree from `main`):
    `git -C /home/user/sineobex/.claude/worktrees/p6-i2 reset --hard de23687037122a15557a2483e76f679dc7a95446`, then begin.

  Never reset, stash or clean a worktree that holds work. Never `cd` outside a subshell: use
  `git -C`, `(cd /home/user/sineobex/.claude/worktrees/p6-i2/… && …)` or absolute paths.
- Every shell sets the environment `CLAUDE.md` gives (`PATH`, `TEST_ADMIN_DATABASE_URL`).
- If `node_modules` is missing in the worktree, run `pnpm install --frozen-lockfile` there. If
  `.dart_tool` is missing in `apps/mobile`, run `(cd apps/mobile && flutter pub get --enforce-lockfile)`.
- Check every exit code explicitly (append `; echo exit $?`): `pnpm -s` and pipes hide failures.
- The shared lock is `<scratch>/ci.lock`. Run the portal's end-to-end tests, `tools/live-sync.sh` and
  `tools/ci-local.sh` only as `flock <scratch>/ci.lock <command>`: they use fixed ports and databases.
- Another agent may share the machine. Run targeted tests while you work, under `nice -n 10`. Run
  each whole suite (the API's, the phone's) once, at the end, under the lock too
  (`flock <scratch>/ci.lock …`), so two whole runs never share the processors.
- Probes, logs and the working copy of your bites file go in <scratch>/p6/i2/, and your report's
  in <scratch>/p6/reports/. None of them goes in the repository, except the copies of the report and
  bites file you commit (below) and the probes that become tests. Make both folders first:
  `mkdir -p <scratch>/p6/i2 <scratch>/p6/reports`.

## What to read

- The design, `docs/design/phase-6-orders-inventory-alerts.md`: its top matter and Status; its section on units (the order, the files
  more than one unit edits, who owns each rule); your unit's rows in its card list; and every
  section your cards cite. It is long: read the ranges you need.
- `docs/plan/standing-rules.md`, whole, before your first card. Every rule there holds for you.
- `IMPLEMENTATION_PLAN.md` section 8, the risks your unit settles, and the decisions they cite (grep
  the D-table; a phase not yet closed keeps its own decisions in its design).
- What your unit's part names. A report or a probe it names outside the repository is in <scratch>/p6;
  the design's Status and As built paragraphs hold what each says that later work needs.

## How

- Write each rule's test first, see it fail for the right reason, then build the rule. Every rule
  gets a regression test. For sync, audit and permission rules, check that the test bites: take the
  rule out, see the test fail on an assertion (not a load error), put it back, and check the file
  matches your commit (`git diff --quiet`). Record each bite in your bites file (below).
- Departing from the design needs evidence. If the code shows the design is wrong or can't be built
  as written, build the nearest thing that keeps its intent, say why in your report and in the
  commit, and name the design line it makes stale. Change nothing else.
- A question for a person becomes a default with a `PLAN-OPEN (<row>):` marker naming its row in
  `docs/decisions-for-review.md`. Name the row exactly; `node tools/decisions-check.mjs` must pass.
  Change a row's Where only to name the file that now holds its marker. A question the design did
  not list: build the nearest default that keeps the design's intent, say so in a plain comment, and
  put it in your report; the coordinator adds its row and its marker.
- Match the code around you: its comment density, naming and idiom. Comments say why. User-facing
  copy uses plain language and curly apostrophes and quotes, as the existing copy does. No model
  names anywhere. Demo data only: invented names; descriptors and reasons start "Demo:".
- Generated files only through their generators:
  - after a route or schema change, `pnpm contract:generate`, then commit
    `packages/contract/openapi.json`, `packages/contract/src/generated/**` and
    `apps/mobile/lib/api/generated/**` with the change;
  - never `dart format` `apps/mobile/lib/api/generated`;
  - phone formatting is `(cd apps/mobile && tool/format_check.sh)`.
- Any change under `services/api/src/sync/**` that a phone can see comes with the same change to
  `apps/mobile/test/sync/fake_server.dart`, in the same commit (plan risk 7). A change no phone can
  see (a second line of defence) needs none: say so in the report.
- A file your unit needs changed but does not own (a shared test helper such as
  `services/api/test/harness.ts`, or another unit's file): nobody answers a question mid-build, so
  don't stop to ask. Make the smallest change your cards need, in your worktree, in a commit of its
  own whose message names the file's owner and why; list it in your report. Its owner (the
  coordinator, for a shared helper) reviews it when the unit lands.
- Code on the level X paths (`docs/plan/README.md`, "Card levels") is yours to write only when
  your unit's part names its card on its line "Level X cards that are yours"; it always gets a
  second review by an agent that did not write it, after the unit's own reviews.

## Commits and backups

- Commit each card as soon as its own tests pass (the cases it adds and the test files it
  changes), with its test, in a focused commit. The bites, the whole suites and the other long
  checks come after it; what they find gets a commit of its own on top. A card kept back until
  everything has run is lost whole when a usage limit stops you: two of phase 6's builders were
  stopped after 152 and 233 steps with nothing committed. Use a plain message saying what changed
  and why, ending after a blank line with:

  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01JRsGT4Ga9ERtW7nXZy8rUC

- Usage limits stop agents mid-task, and a machine can be lost with them: what is committed and
  pushed survives, and nothing else does. So each commit carries copies of your report and your
  bites file, made just before it (your folders in <scratch>/p6 need not survive):

  ```sh
  mkdir -p /home/user/sineobex/.claude/worktrees/p6-i2/docs/plan/phase-6-orders-inventory-alerts/reports /home/user/sineobex/.claude/worktrees/p6-i2/docs/plan/phase-6-orders-inventory-alerts/bites
  sed -e 's#<scratch>/p6#<work>#g' -e 's#<scratch>/ci.lock#<lock>#g' <scratch>/p6/reports/i2.md > /home/user/sineobex/.claude/worktrees/p6-i2/docs/plan/phase-6-orders-inventory-alerts/reports/i2.md
  git -C /home/user/sineobex/.claude/worktrees/p6-i2 add docs/plan/phase-6-orders-inventory-alerts/reports/i2.md
  if [ -f <scratch>/p6/i2/bites.json ]; then
    cp <scratch>/p6/i2/bites.json /home/user/sineobex/.claude/worktrees/p6-i2/docs/plan/phase-6-orders-inventory-alerts/bites/i2.json
    (cd /home/user/sineobex/.claude/worktrees/p6-i2 && pnpm -s exec prettier --write docs/plan/phase-6-orders-inventory-alerts/bites/i2.json) && git -C /home/user/sineobex/.claude/worktrees/p6-i2 add docs/plan/phase-6-orders-inventory-alerts/bites/i2.json
  fi
  ```

  After each commit:
  1. Run the secret scan, from /home/user/sineobex/.claude/worktrees/p6-i2:
     `gitleaks git --redact --exit-code 1 --log-opts="de23687037122a15557a2483e76f679dc7a95446..HEAD" .` It must exit 0. Reword a
     made-up value it flags (a low-entropy one, such as `t_000000000001`).
  2. Push a backup: `git -C /home/user/sineobex/.claude/worktrees/p6-i2 push -q origin HEAD:refs/heads/claude/p6-wip-i2`, retrying a network
     error up to 4 times with backoff. Never push anywhere else. Never force-push.

## Checks before your final report, each with its exit code

- `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck`
- `node tools/phi-guard.mjs`
- `node tools/card-check.mjs`
- `node tools/decisions-check.mjs`
- `git diff --check de23687037122a15557a2483e76f679dc7a95446..HEAD`
- The suites your unit's part names, whole, under the lock.

## Bites file

The coordinator re-runs every bite by script on the merged head
(`node tools/bites.mjs <bites.json> <worktree> [id...]`). Keep <scratch>/p6/i2/bites.json current
as you go: a JSON list, one item per bite:

```json
{
  "id": "s1-receipt-record",
  "file": "<path from the repository root>",
  "old": "<exact text, found once in the file at your last commit>",
  "new": "<what replaces it: the rule taken out>",
  "tests": [
    { "runner": "flutter", "file": "<path from apps/mobile>", "name": "<--plain-name, optional>" },
    {
      "runner": "vitest",
      "file": "<path from its package>",
      "name": "<-t pattern, optional>",
      "cwd": "<its package from the repository root, only when it isn't services/api>"
    }
  ]
}
```

A vitest test runs in `services/api` unless its `cwd` names another package (`db`,
`packages/presets`, `packages/contract`); a flutter test runs in `apps/mobile`. A bite that no
longer applies keeps its entry with a `retired` field saying why, and is listed, not run. Each bite
must fail its tests on an assertion, never a compile or load error: take a rule out by changing a
condition or a value, not by deleting a name something else uses. Run your own after the card's
commit, since the script runs only on a clean worktree, and from the working copy, outside it:
`node tools/bites.mjs <scratch>/p6/i2/bites.json /home/user/sineobex/.claude/worktrees/p6-i2 <id>`. Its copy on your branch,
`docs/plan/phase-6-orders-inventory-alerts/bites/i2.json`, lands with the unit (the coordinator re-points a rule's text
that the landing moved), and later units' landings run it again.

## Report

Write <scratch>/p6/reports/i2.md as you go, and let each commit carry its copy (above), so a stop
leaves it wherever it happens. Write it a section at a time: a tool rule can refuse a helper
agent's write of a whole report file. If a write of it is refused, carry on, and put each section
you couldn't write in your structured answer; the coordinator copies them into the report when the
unit lands, as it did for phase 6's IF-keep. Name a file in the repository by its path from the
repository's root. It holds:

- the commits (SHA, subject);
- for each card: what changed (files, functions), its tests (file and case name), its bites (what
  was taken out, the failure), and any departure from the design, with why;
- every signature or shared file another unit could meet;
- the checks with their exit codes, and the suites' counts (passed, skipped, failed);
- each design line your work makes stale, by section and the words (the coordinator updates the
  design's Status and those lines when the unit lands);
- what you could not do, and why;
- open questions for the coordinator.

If whoever started you asks for a structured answer, give: the report's path; `head`, the full SHA
of your last commit; `commits` (SHA and subject, every commit past de23687037122a15557a2483e76f679dc7a95446); `cards`, each with its
ID, its status (`done`, `partial` or `not_done`), a summary, its tests, its bite and any departure;
`checks`; `staleDesignLines`; `needsOtherUnit`; and `openQuestions`.

## Your unit: I2, the inventory routes and reads (section 13.4, "I2 The inventory routes and reads"; design sections 4, 5.2, 5.3, 5.6, 6.3, 6.4, 7, 9 and 10.1)

You build the server's online inventory: the locations and their stock, restocks, receipts and counts, the outings, the field bundle the phone pulls, the stock alerts and Home's count of them, the supply log, the orders a visit read and a chart carry, and the orders to review. You also build the test server's mirror of the reads the phone takes, the Done when's story as vectors, and the demo team's stock. Your base is on the PR with CI green: I1a (migrations 0027 to 0031, every table this phase writes, the vectors, the three preset fields and the pure functions) and I1b (the two synced entities, `encounter_order` and `patient_alert`, their read rule, the one writer of stock movements, the phone's side and the test server's mirror of the sync rules, the contract, and the fixes of its two reviews). You call what they built and change none of it.

Beside you runs I0-words, on the portal's tables (`apps/portal/**` only). You touch no file of the portal, and it touches none of yours (13.1, wave 5: disjoint).

**Level X cards that are yours:** I2-done-when, I2-tests and I2-fake-reads (cards 1, 2 and 14). The coordinator's second review of their code follows the unit's two reviews.

Read, in this order:
- The design: its top matter and Status; 4 (the tables you write and read, with what each guard refuses); 5.2 whole (stock); 5.3's table (which pure function lives where); 5.5 (the banners: which orders and alerts a chart carries); 5.6 whole (who is shown a stock alert); 6.1's and 6.2's read rules; 6.3 and 6.4 whole; 7 whole (every route, its key, its answer, its refusals and its audit event); 9 (the audit events and what each may name); 10.1 (the Done when's story); 10.2's rows for your cards; 11's rows your markers name (PL-27, PL-28, PL-29, PL-31, TM-37, TM-38, BM-86, BM-87, BM-97, BM-101, CO-19); 12; 13.1 to 13.3; and 13.4's I2 table.
- The recipes in `docs/plan/patterns/`: `api-route.md`, `permission-check.md`, `audit-event.md`, `fake-mirror.md`, `shared-vectors.md`, `contract.md`, `seed-data.md`.
- Models already on the branch:
  - an online write with an act's id made once per form, `id_taken` for an id another act holds, the team lock first: `POST /v1/patients/{patientId}/flags` (phase 5);
  - a read that logs `patient.viewed` in its transaction and is refused when it can't: the visit read, `services/api/src/encounters/read.ts`;
  - a count a list's own function gives, absent only for a list the caller may not open: `services/api/src/encounters/counts.ts` (D99);
  - the test server's reads and their pins: `apps/mobile/test/sync/fake_server.dart` and `fake_reads_test.dart` (phase 5's reads);
  - the API's own team filter on a connection that bypasses row-level security: `services/api/test/bypass-scope.ts`, and `sync.test.ts`'s bypass describe.
- I1a's reports: `<scratch>/p6/reports/i1a.md` and `<scratch>/p6/reports/i1a-fix.md` ("Signatures others call", "Lines for later units' cards"), and I1b's: `<scratch>/p6/reports/i1b.md` ("Signatures", what `movements.ts` takes of a count and a restock, and what it leaves to your routes) and its two reviews, `<scratch>/p6/review-i1b/review-a.md` and `review-b.md`; then its fix round's, `<scratch>/p6/reports/i1b-fix.md` ("Signatures and shared files the other unit could meet", "Lines for later units' cards"), which changed some of what the reviews read, and its verification, `<scratch>/p6/verify-i1b-fix/verify.md`; then the second and third rounds' reports, `<scratch>/p6/reports/i1b-fix2.md` and `i1b-fix3.md`: the second holds an end of a hidden alert for review and makes the test server's `acceptHeld` refuse a change the chart already holds; the third answers a hand-over of a change the chart holds as sent `recorded`. Where your base's design and those reports differ on what was built, the code at your base holds, then the latest report.

### The cards, in the order of their Needs

1. **I2-done-when** (X): `packages/contract/test-vectors/inventory-done-when.json` (new), 10.1's story, written before any test that walks it:
   - the Done when in Build plan 98's words (the design's top matter quotes them);
   - its people, the seed's: a Program Admin; Logistics, who builds the outing and goes on it; a Healthcare Staff field user, who dispenses; a second Healthcare Staff member, the outing's lead. Each has signed in on a device of their own and registered a push token on it;
   - the bag, the item (Non-Medical), team stock's receipt, the outing;
   - each of the nine steps, with its expected answer in each place that walks it (the API, the phone on its test server, the phone against the real API, the screens, the portal).
   Nothing of yours walks it whole: the API's walk is I7-server's, after I3 builds the push routes and the drain; the phone's and the screens' are I7's and I4's; the portal's is I6's. Your route tests may read its people and numbers, and no test of yours asserts a push.
2. **I2-tests** (X): the test files 13.4 names, written before the routes they hold: `services/api/test/inventory-{locations,stock,restock,counts,outings,field-bundle,alerts}.test.ts`, `orders-{visit-read,review}.test.ts`, `chart-alerts.test.ts`, `me-counts-stock.test.ts`. Each, for its routes:
   - another team on the bypass scope (`bypassRowSecurity`): its bag, outing, movement, alert, order, patient alert and location are absent, refused or untouched, and the case fails with the team taken out of your SQL;
   - each logged read refused when its audit event can't be written;
   - each write whose audit insert is forced to fail writes nothing;
   - each writer seen to take the team lock first (as phase 5's flag route's test shows it);
   - each act's id made once per form: the same act sent again answers what its rows hold and writes nothing more; an id another act holds is 409 `id_taken`;
   - in `inventory-counts`: a count written once, its kind from the body, `already_set_up` and `not_set_up`;
   - in `inventory-outings`: an outing's members (one to three, the lead among them) and each refusal of 7.
   Write each case before its rule, see it fail for the right reason, then build the rule.
3. **I2-locations** (T): `services/api/src/routes/inventory.ts` (new), `services/api/src/inventory/locations.ts` (new), `services/api/src/app.ts`. `GET /v1/inventory/locations` and `PATCH /v1/inventory/locations/{id}` (the owner; `PLAN-OPEN (PL-29)`).
4. **I2-stock-log** (T): `services/api/src/inventory/reads.ts` (new). A location's stock (an item it no longer carries, with a balance other than 0, listed as not carried: 4.2) and the supply log, `GET /v1/inventory/movements`:
   - each movement's visit and order only where `orderShown` gives the reader that order;
   - a movement whose order is hidden from the reader shows its bag, item, quantity, reason and day only, and is listed after that day's other lines, by item, so neither its place in the list nor a page's cursor tells its time (`PLAN-OPEN (CO-19)`);
   - `inventory.log_viewed {patientIds, count}` when any visit was shown, naming every patient whose visit it showed (D33's shape).
5. **I2-restock** (T): `services/api/src/inventory/restock.ts` (new). `POST /v1/inventory/restocks` (from team stock or from outside: `PLAN-OPEN (TM-38)`) and `POST /v1/inventory/receipts`. A restock from team stock is two movements, `restock_out` and `restock_in`, one item and one quantity, sharing a `pair_id`, written in one transaction through `writeMovement`. The database does not hold the two rows to each other (I1a's verification's limits), so your test does: each line's out and in, of the same item and quantity, or nothing.
6. **I2-counts** (T): `services/api/src/inventory/counts.ts` (new). `POST /v1/inventory/counts`:
   - a set-up or a correction, by the body's `kind`: 409 `already_set_up` (a set-up of a location set up since the form opened) and `not_set_up` (a correction of a location never set up);
   - one row per line, under the team lock: the server reads the balance and writes `countDelta`'s quantity, a line that matches written as 0 (4.2). The database does not hold a count's quantity to the count less the balance before (I1a's verification's limits), so your test does, with a movement written between the form's read and its post;
   - each line's balance read after `lockTeamWrites`, in the count's own transaction, never before it: `writeMovement` takes a count's quantity from its caller, so a count worked out before the lock loses a dispense pushed while it waited (I1b's review A, question 5). Your test commits a dispense of the line while the count waits for the lock and expects the line to end at the count; review A's concurrency case (`<scratch>/p6/review-i1b/probes-a/rev-i1b-ledger.test.ts`) shows how to hold the lock from a second connection;
   - the correction's key: `inventory.manage` and `team.manage_users` (`PLAN-OPEN (PL-31)`); Recount due (`PLAN-OPEN (BM-97)`);
   - `POST /v1/inventory/locations/{id}/items/{itemId}/not-carried`, as a correction: one `not_carried` movement.
7. **I2-outings** (T): `services/api/src/inventory/outings.ts` (new). `GET` and `POST /v1/inventory/outings` and `POST /v1/inventory/outings/{id}/end`, with every refusal of 7 (`PLAN-OPEN (PL-28)`, `(TM-37)`). Ending an outing makes its members' held pushes due: that part is I3's (I3-outbox edits this file after you); leave a comment where it goes and build nothing of the push.
8. **I2-field-bundle** (T): `services/api/src/inventory/field-bundle.ts` (new). `GET /v1/inventory/field-bundle`, 6.4's bundle: the team's outings whose service date is the server's UTC date or a day either side, each with its lead, members and bags; the bags the person owns; per bag the items it lists, each with `inStock`, no number (`PLAN-OPEN (BM-101)`).
9. **I2-alerts** (T): `services/api/src/inventory/alerts.ts` (new). `GET /v1/inventory/alerts?surface=portal|phone`, by `alertVisibleTo` (5.6; `PLAN-OPEN (PL-27)`, `(BM-86)`, `(BM-87)`), with `onRun`, the same whether or not anything is held.
10. **I2-home-count** (T): `services/api/src/encounters/counts.ts` and `services/api/src/routes/encounters.ts` (its summary): `HomeCounts.stockAlerts`, the length of the phone surface's own rows by the alerts list's own function, sent to every member.
11. **I2-visit-orders** (T): `services/api/src/encounters/read.ts` (`recordsMadeAt` gains orders by `orderShown`, each logged `patient.viewed` on its entity and id) and `services/api/src/patients/schemas.ts` (the visit read's `records` description names orders).
12. **I2-chart-alerts** (T): `services/api/src/patients/charts.ts` and `services/api/src/patients/schemas.ts`: the chart answer's `alerts` (record snapshots by `patientAlertShown`, active and ended) and `labOrders` (the group's lab orders of the last 7 days that `orderShown` gives the reader), each carried lab order logged `patient.viewed`.
13. **I2-review** (T): `services/api/src/routes/orders.ts` (new), `services/api/src/orders/reads.ts` (new), `services/api/src/app.ts`. `GET /v1/team/orders-to-review` by `orderShown`: IDs, flags, author, time, never a reason; `order.review_viewed (patientIds)`. An order a reader may not read is left out of their list, so a treatment item's flagged order in a team with no reviewer whose credential charts Medical is never reviewed, as a held one is never decided (`PLAN-OPEN (BM-108)`, I1b's sync review queue). Mark your list's filter `PLAN-OPEN (BM-108)`, name your file in BM-108's Where cell, and say in your report that the row now covers the orders to review, so the coordinator widens its question when your unit lands.
14. **I2-fake-reads** (X): `apps/mobile/test/sync/fake_server.dart` and `apps/mobile/test/sync/fake_reads_test.dart`. `GET /v1/inventory/field-bundle`; the chart's `alerts` by 6.2's read rule and its `labOrders` by `orderVisibleTo`; `GET /v1/inventory/alerts?surface=phone` by `alertVisibleTo`; each read the team's rows alone. With outings in the test server, its movements go on them as the API's do, each with a parity case named as its API twin: a dispense on the outing `outingOf` picks (the order's `outingId` choosing when two hold its time), its void on its dispense's outing, a `count_absorbed` found at its receipt, a stock alert on its opener's outing (I1b's fix round, F4: the test server's header says what it mirrors when outings come). The four API cases to twin are in `sync-orders.test.ts`'s "the outing an order’s movements are on": "puts a dispense on the outing its order names when two take its bag at its time, and its void with it", "puts a void sent when another outing’s window holds its time on its dispense’s outing", "puts a void by another member, held and accepted, on its dispense’s outing at team stock, recorded by the voider" and "finds a late void’s count_absorbed at its receipt, on the outing its order names when two hold that time". Every read the test server gains sends what the API sends, the row's version and times as `_rowSnapshot` sends an order's and an alert's (review B's B-2), or its header says what it leaves out; another team's rows are missing from it, visits and notes included (B-1). Add the parity twin of `sync-orders-read.test.ts`'s "sends a CHW credential nothing of a treatment item’s voided order when its held void is taken into history": the test server's `_orderRead` reads the sender's own credential (`capabilities[credentialOf(userId)]`), and no parity case holds it yet (review A's A-7). The visit read, `recentVisits` and `/v1/me/counts` stay scripted (`scripted_api.dart`): say so in the fake's header, as 6.3 does.
15. **I2-permissions** (R): `services/api/test/permissions.test.ts`: a `ROUTES` row for each route of this unit; the count correction and Not carried refused for Logistics.
16. **I2-contract** (R): `pnpm contract:generate`, committed with the change that needs it, and the last commit regenerating on top of all the others; `packages/contract/test/spec.test.ts` (`QUERY_PATTERNS`: the outings' `date` and the supply log's `from` and `to`, on exactly those paths).
17. **I2-seed** (R): `db/seed/demo-inventory.ts` (new), `db/seed/seed.ts`, `db/test/demo-inventory.test.ts` (new): stock, an owner and an outing with its members for the demo team's bag, by the recipe `seed-data.md`. Each row as the API writes it: a movement per change with its audit event, balances the sum, alerts by `alertEffect`; a second run writes nothing; the PHI guard passes.

**Land together** (13.1, "Sync rules land with their mirror"): I2-field-bundle, I2-alerts, I2-chart-alerts and I2-fake-reads land in one push. The coordinator lands your unit whole, so commit them as you go and keep the fake's commit beside the reads it mirrors.

### What I1a and I1b left for your cards

Re-read I1b's report and its fix round's for each signature before you call it: the names below are as I1b's fix round left them on Dec 9.

**Writing movements (I1b's `services/api/src/inventory/movements.ts`):**
- `writeMovement(tx, audit, input: MovementInput): Promise<MovementWritten>` is the one writer. It takes the team lock itself (re-entrant in your transaction), makes the location on its first movement (`ensureLocation(tx, teamId, bagId | null)`), finds the outing the movement is on, follows a late movement with the count that already held it, and opens and closes the line's alerts with their audit events. Your routes call it for every movement and write none themselves.
- `MovementInput` takes the signed `quantity`, the `reason` (`MOVEMENT_REASONS`, but `count_absorbed`, which the writer writes), `counted` for a count line, `note`, `actId` and `pairId`, `at` (null for an online act: the server's receipt), `recordedBy`, `clockVerified`, `deviceId` and `changeId` (null for an online act), and `namedOuting`.
- One row a statement, and a row before any row that names it: the writer keeps that, so call it once per movement, in order.
- A void's movement goes on the outing its dispense is on, whoever voids it and whenever (`dispenseOuting`, I1b's fix round, F4); every other movement finds its outing by `outingFor`. A count between an order and its void does not absorb the void, so a count of the bag before a void gives the item back (`PLAN-OPEN (BM-106)`).
- A write to `stock_balances` outside the movement trigger is refused (42501). Read balances; never write them.
- A wrong write is refused as class 23 naming its constraint (I1a's report lists them). A valid route that meets one is a bug.

**Reading orders and alerts (I1b's `services/api/src/sync/read-rules.ts`, I1a's `orders/` and `alerts/`):**
- Who reads an order: `orderShown(tx, reader, order)` with `Reader` (`{userId, permissions, credential}`) from `scopeReader(scope)`. It reads the item's marks at the order's version and as the team holds them now, and the stricter counts (CO-19). Every read of yours that carries an order or names one asks it: the supply log, a visit read, a chart's lab orders, the orders to review.
- Who reads a patient alert: `patientAlertShown` (I1a's `services/api/src/alerts/banners.ts`).
- Who is shown a stock alert: `alertVisibleTo` and `outingUnderway` (I1a's `services/api/src/inventory/rules.ts`), with `OUTING_WINDOW_HOURS`. `countDelta`, `alertEffect`, `outingOf` and `absorbs` are there too.
- A stored preset body may lack this phase's fields: a missing `allergenTerms` is none, `sensitivity` is `none`, `recountDays` is no recount.

### Rules for this unit

- **Every route that writes calls `lockTeamWrites` as its first statement**, then writes and audits in one transaction (7; lifecycle 5; D32).
- **An act's id is made once per form** (D115): stored on the rows it makes (`stock_movements.act_id`, `bag_outings.id`); the same act sent again answers what those rows hold and writes nothing more; an id another act holds is 409 `id_taken`.
- **Every key is known before the route reads anything**, so each is checked by `require`, which logs a refusal in a transaction of its own (D98). Existing permission keys only (the PRD allows no new ones). Row-level security is the second line.
- **Every read that shows a patient's visit or chart writes its event in its transaction**, and one whose event can't be written is refused.
- **No patient ID or item name in a path, query or log line.** A query carries an ID, a listed value, a numeric cursor or, on exactly the paths 7 names, a date (`^\d{4}-\d{2}-\d{2}$`, in `QUERY_PATTERNS`). Each audit event names what 9 says it names and nothing more: a count's correction never its reason, the orders to review never a reason, a stock alert's event never its item or bag by name.
- **Every refusal is the standard 403 with the key it lacked, logged, or a code shown to a person at a desk who can fix it.** None reaches a phone's queue.
- **The team in your own SQL**, with its bypass case, for every read and write by id (the first wave's rule).
- **Reads the phone takes land with their mirror** in the test server, pinned to the API's answer (D52), and answer only the team's rows (phase 5's S3).
- **You should need no migration.** I1a's tables hold everything. If the code shows one is needed, write it as a new file with the next number, never an edit of a merged one, and say why in your report.
- **Every route rule bites**: its key, its refusal, its team filter, its audit event, its lock, its act id. Take it out, see its test fail on an assertion, put it back. Record each bite in your bites file.

### Files

**Yours:**
- On the API:
  - `services/api/src/routes/inventory.ts` (new) and `routes/orders.ts` (new);
  - `services/api/src/inventory/{locations,reads,restock,counts,outings,field-bundle,alerts}.ts` (new);
  - `services/api/src/orders/reads.ts` (new);
  - `services/api/src/app.ts` (the two routers);
  - `services/api/src/encounters/{read,counts}.ts` and `services/api/src/routes/encounters.ts` (its summary only);
  - `services/api/src/patients/{charts,schemas}.ts`;
  - the test files of I2-tests, and `services/api/test/permissions.test.ts`.
- `packages/contract/test-vectors/inventory-done-when.json` (new), `packages/contract/test/spec.test.ts`, and the generated contract.
- `apps/mobile/test/sync/fake_server.dart` and `apps/mobile/test/sync/fake_reads_test.dart`.
- `db/seed/demo-inventory.ts` (new), `db/seed/seed.ts`, `db/test/demo-inventory.test.ts` (new).
- `docs/decisions-for-review.md`: Where cells only, naming the file that now holds a row's marker.

**Not yours:**
- I1a's and I1b's files: read them and call them. `services/api/src/inventory/{rules,movements}.ts`, `services/api/src/{orders/rules.ts,alerts/**,push/**}`, `services/api/src/sync/**`, `apps/mobile/lib/**`, `packages/presets/**`, `db/migrations/**`, the other vector files. A fault you find in one goes in your report, with a probe, for the coordinator.
- `apps/portal/**` (I0-words, beside you), `.github/**`, `tools/**`.
- The shared test helpers, which the coordinator owns: `services/api/test/harness.ts`, `services/api/test/bypass-scope.ts`, `apps/mobile/test/helpers/app_harness.dart`, `apps/mobile/test/encounters/scripted_api.dart`. A change your cards need in one follows the standing part ("How": the smallest change, in a commit of its own that names the owner), and goes in your report.
- Every other document.

### Whole suites at the end, under the lock

- `pnpm -s --filter @sineobex/db test`, `pnpm -s --filter @sineobex/api test`, `pnpm -s --filter @sineobex/contract test`
- `(cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test)`: your fake's change runs under every phone test
- `flock <scratch>/ci.lock env ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres tools/live-sync.sh`
- `pnpm -s typecheck` covers the portal, which reads the generated contract: a change of a schema it uses shows there. Report it; don't fix the portal.

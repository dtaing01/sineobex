You verify a fix round of Sineobex's phase 6 before it lands: **I2-fix**.
Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview
holds made-up patients only. Read the repository's `CLAUDE.md` first: its rules that never bend are
what you hold the code to.

## What you verify

I2 built:

- the inventory routes: the locations list and a bag's owner, a location's stock and the supply log, restock and receipt, counts and Not carried, the outings with their end (`services/api/src/inventory/`, `services/api/src/routes/inventory.ts`);
- the field bundle, the stock alerts on the portal and a phone, and Home's count of them;
- the orders at a visit, a chart's alerts and lab orders, and the orders to review (`services/api/src/orders/reads.ts`, `services/api/src/patients/charts.ts`);
- the test server's mirror of those reads (`apps/mobile/test/sync/fake_server.dart`), the permission rows and the contract;
- the Done when's story (`packages/contract/test-vectors/inventory-done-when.json`) and the demo team's stock (`db/seed/demo-inventory.ts`).

Two reviews read it: review A, `<scratch>/p6/review-i2/review-a.md`, with its probes and mutation runner in `probes-a/` beside it; and review B, `<scratch>/p6/review-i2/review-b.md`, with its probes, its differential's files and its story walk in `probes-b/`. Both read I2 at `aae74c8`, against its base `de23687`. Nothing changed on the branch between the reviews and the round. The coordinator took the five findings of review A and the two of review B as cards F1 to F7, made review B's limit L-1 (an alert's minute telling a sensitive dispense's) card F8, and added F9, three small things from I2's report. Then one fix round ran, from aae74c8c8599b5fb53e4c950f18344d4b7511d50. Its brief,
`<scratch>/p6/i2-fix/brief.md`, is what you hold the code to. Its report is `<scratch>/p6/reports/i2-fix.md`. Its commits are
`aae74c8c8599b5fb53e4c950f18344d4b7511d50..c957e90050d82233a753b88be34db0ac0d9ce34a`, now at `c957e90050d82233a753b88be34db0ac0d9ce34a`.

Treat the report's claims as claims to check, not facts. The coordinator re-runs every bite the
round lists, by script, separately. Spend your time where a bite can't look:

- a finding the fix doesn't close;
- a new defect the new parts bring;
- a case that passes for a reason other than its rule;
- a departure from the brief that loses its intent.

## What to check

**Each finding closes.** At `c957e90050d82233a753b88be34db0ac0d9ce34a`, in your worktree, every probe the reviews cite for a finding
the round took now passes, and every mutation a review ran now fails a test on an assertion. Then
put the base's files under the head's new tests (your second worktree at `aae74c8c8599b5fb53e4c950f18344d4b7511d50`, or
`git checkout aae74c8c8599b5fb53e4c950f18344d4b7511d50 -- <file>` in a scratch copy) and show that each new test fails without its
rule.

**The round's own checks.**

1. **F8, an alert shown by its day only, on every surface and to every reader.** Build a matrix,
   as review B's `probes-b/rev-b-alerts-matrix.probe.test.ts` does, with the rule of F8 written into
   your expectations. Read each alert on the portal's list, on its location's stock page, and on a
   phone's list from the API and from the test server.
   - Readers:
     - Logistics with and without `patients.view_sensitive`;
     - a member with `inventory.view` alone;
     - the outing's lead with and without `patients.view_sensitive`, during the outing and after
       it ends;
     - a Program Admin;
     - a member with a credential that charts Medical, for a treatment item.
   - Openers:
     - a dispense of a sensitive item, of a treatment item and of an item marked neither;
     - a void that leaves a line under its minimum;
     - a count, a restock and a Not carried;
     - a `count_absorbed` row, if any write lets one open an alert (say whether one can).
   - Places: several such alerts opened in either order on one day and on two days; an alert with
     a minute on the same day, before and after them; a line holding both kinds at once.
   For each reading, record `since`, `day`, `hidden` and its place in the list. Check three things:
   - no reading tells the minute of an opener its reader may not read, by its `since` or by its
     place;
   - a reader who may read the order is shown the minute;
   - Home's count and the push's words are as they were at `aae74c8`.
   Then show that the supply log answers every case as it did at `aae74c8`, since its predicate
   moved into the shared helper: run review B's matrix and review A's log probe
   (`probes-a/rev-i2-a-log.test.ts`) at the base and at the head.
2. **F8 on the test server.** Run review B's differential again. Use its seeds
   (`probes-b/rev-b-diff.probe.test.ts` and `rev_b_diff_probe_test.dart`, compared by
   `diff_compare.py`, with `diff-api.json` and `diff-fake.json` as its last run left them), then one
   seed of your own that holds alerts opened by hidden orders for the phone's readers. The only
   difference allowed is the name order review B already explains (L-2).
3. **F3, a bag's owner.** On a bag that never moved, send each change, then each again:
   - none to none;
   - none to a member;
   - a member to none;
   - a member to the same member;
   - a member to another.
   After each, record the bag's `stock_locations` row, the events written and the listing. Only a
   change writes a row, and every row a change writes has its event in its transaction. Then run
   `seedDemoInventory` on a team whose demo bag was only ever set to none: the seed still seeds it.
4. **F4, the demo seed.** In `db/seed/`, look for `on conflict` on every table added since phase 6
   (`git grep -n "on conflict" -- db/seed`); none may remain on an id. Then make each id the seed
   writes taken by another team where any route lets one be:
   - the outing's;
   - the bag preset's, and so its location's;
   - a movement's.
   Record what the seed answers and writes for each. Then run the seed twice, and run it after a
   person has moved, owned or taken out the demo bag.
5. **F1, F2 and F5, the mutations.** Run review A's runner (`probes-a/run-mutations.mjs`) with
   `mutations-team.json` (`settings-team`), `mutations-review-team.json` and `mutations-rules.json`
   (`log-from-inclusive`, `stock-alerts-oldest-first`) at the head. Each must now fail a test on an
   assertion. Name the test.
6. **F6 and F7, the story.** Walk the story with review B's probe (`probes-b/rev-b-story.probe.test.ts`)
   at the head, on one clock as the note now says, and on the harness clock left behind. Every
   expectation holds on one clock; on the clock left behind, the failures are the ones review B
   recorded, B-1's line gone. Then read the note and step 2 as a cold reader who must write
   I7-server's walk: is anything you needed left unsaid?
7. **F9.** At the head, take `outingFor`'s bag filter out of `services/api/src/inventory/movements.ts`
   in your worktree only: a case must fail on an assertion. Then check the readers of
   `stock-rules.json`'s `answeredBy`: each still checks exactly its own file's functions, and the
   test server's reader, if the round gave it one, fails when its file is taken off `outingOf`.

**Tests changed outside the round's files.** Run `git diff aae74c8c8599b5fb53e4c950f18344d4b7511d50..c957e90050d82233a753b88be34db0ac0d9ce34a --stat` and read every
changed test the brief's file list does not name. A change that hides another change of behaviour is
a finding.

**Everything else holds.** Run each of these, one file at a time: the API's `inventory-locations`, `inventory-stock`, `inventory-alerts`, `inventory-counts`, `inventory-restock`, `inventory-outings`, `inventory-field-bundle`, `inventory-movements`, `inventory-rules`, `orders-review`, `orders-visit-read`, `chart-alerts`, `me-counts-stock`, `encounters-counts` and `permissions` (`cd services/api && pnpm -s vitest run test/<file>.test.ts`); the database's `demo-inventory` and `demo-flags` (`cd db && pnpm -s vitest run test/<file>.test.ts`); the contract package's tests (`pnpm -s --filter @sineobex/contract test`); the phone's `test/sync/fake_reads_test.dart`, `test/sync/fake_parity_test.dart` and `test/inventory/rules_test.dart`, then `flutter analyze --fatal-infos`; and `node tools/decisions-check.mjs` and `node tools/phi-guard.mjs`.

## Where you work

- Make two worktrees of your own:
  - `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/p6-i2-fix-ver c957e90050d82233a753b88be34db0ac0d9ce34a`;
  - the same at `aae74c8c8599b5fb53e4c950f18344d4b7511d50` as `p6-i2-fix-ver-base`.

  Check each with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`.
  Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell sets the environment `CLAUDE.md` gives. In each worktree run
  `pnpm install --frozen-lockfile` first, and
  `(cd apps/mobile && flutter pub get --enforce-lockfile)` before any phone test.
- Database and API test files make their own scratch databases. A scratch database of your own for a
  probe: create it from `$TEST_ADMIN_DATABASE_URL` with a name starting `ver_i2fix_`, and drop it
  when you are done.
- Run single files or single cases, one at a time, under `nice -n 10`: another agent may share the
  machine. Never run a whole suite, `tools/live-sync.sh` or `tools/ci-local.sh`. An end-to-end spec
  runs only under the lock: `flock <scratch>/ci.lock …`.
- You may write probe tests and scripts in your worktrees to show a finding. Never commit, never
  push. Copy each probe that shows a finding to `<scratch>/p6/verify-i2-fix/probes/` as you go, with its output.
- Remove both worktrees when you are done (`git -C /home/user/sineobex worktree remove --force <path>`),
  after copying what you need, and drop every scratch database you made.

## What a finding is

A finding is a defect you can show:

- a review finding not closed;
- a rule of the design or the brief not held, in a case the round's tests leave out;
- the server and the test server answering one input differently;
- a test that passes without its rule;
- patient details where the rules forbid them;
- words that mislead.

For each, give:

- its path and line;
- the failure, as concrete inputs and the wrong outcome;
- a probe that fails on `c957e90050d82233a753b88be34db0ac0d9ce34a`, its file and its output;
- a severity: blocker (a rule that never bends, or a wrong answer a later unit would build on),
  major or minor;
- the fix you propose, and whether it changes a migration.

An edge no writer of the design will reach, and that breaks no rule, is a **limit**, not a finding.
List limits apart, each with its probe. Something you suspect but could not show is a question, with
what you tried.

## Report

Write your report to `<scratch>/p6/verify-i2-fix/verify.md` as you go, so a stop leaves it. It holds:

- your findings;
- your limits;
- your questions;
- what you checked and found sound, one line each;
- the probes' paths.

If whoever started you asks for a structured answer, give: the report's path; `findings`, each with
an ID, a title, its severity, its path, the failure, its probe, the fix and whether it changes a
migration; `questions`, the limits among them, each starting "Limit:"; and `sound`. A tool rule
can refuse a helper agent's write of a whole report file: if a write of yours is refused, carry
on, and let the structured answer hold all the report would.

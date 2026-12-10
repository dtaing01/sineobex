You build one unit of phase 6 of Sineobex from its reviewed design, `docs/design/phase-6-orders-inventory-alerts.md`. Sineobex
is offline-first charting for street medicine teams, HIPAA-regulated; the preview holds made-up
patients only. Read the repository's `CLAUDE.md` first and follow it: its rules that never bend are
what your work is held to. The phase is built in units from the design's card list
(`docs/plan/agent-units.md`). You write the code yourself from your unit's cards; no card is written
in full. Another agent may build another unit at the same time, in its own worktree, on files you
must not touch (your unit's part names them).

## Where you work

- Your worktree: /home/user/sineobex/.claude/worktrees/p6-i2, branch p6/i2, at aae74c8c8599b5fb53e4c950f18344d4b7511d50 (I2's head as its two reviews read it: its 36 commits on the PR head as pushed (`de23687`)). Never write in /home/user/sineobex
  (the PR checkout) or in any other worktree.
- Start with `git -C /home/user/sineobex/.claude/worktrees/p6-i2 status --short` and `git -C /home/user/sineobex/.claude/worktrees/p6-i2 log --oneline -1`, and go by what
  they show:
  - at aae74c8c8599b5fb53e4c950f18344d4b7511d50, nothing changed: begin;
  - past aae74c8c8599b5fb53e4c950f18344d4b7511d50 (`git -C /home/user/sineobex/.claude/worktrees/p6-i2 merge-base --is-ancestor aae74c8c8599b5fb53e4c950f18344d4b7511d50 HEAD` exits 0), or anything
    changed: an earlier agent's work is here. Stop and report it; the coordinator continues that
    work (`docs/plan/templates/continuation.md`);
  - elsewhere, nothing changed (a tool made the worktree from `main`):
    `git -C /home/user/sineobex/.claude/worktrees/p6-i2 reset --hard aae74c8c8599b5fb53e4c950f18344d4b7511d50`, then begin.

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
- Probes, logs and the working copy of your bites file go in <scratch>/p6/i2-fix/, and your report's
  in <scratch>/p6/reports/. None of them goes in the repository, except the copies of the report and
  bites file you commit (below) and the probes that become tests. Make both folders first:
  `mkdir -p <scratch>/p6/i2-fix <scratch>/p6/reports`.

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
  sed -e 's#<scratch>/p6#<work>#g' -e 's#<scratch>/ci.lock#<lock>#g' <scratch>/p6/reports/i2-fix.md > /home/user/sineobex/.claude/worktrees/p6-i2/docs/plan/phase-6-orders-inventory-alerts/reports/i2-fix.md
  git -C /home/user/sineobex/.claude/worktrees/p6-i2 add docs/plan/phase-6-orders-inventory-alerts/reports/i2-fix.md
  if [ -f <scratch>/p6/i2-fix/bites.json ]; then
    cp <scratch>/p6/i2-fix/bites.json /home/user/sineobex/.claude/worktrees/p6-i2/docs/plan/phase-6-orders-inventory-alerts/bites/i2-fix.json
    (cd /home/user/sineobex/.claude/worktrees/p6-i2 && pnpm -s exec prettier --write docs/plan/phase-6-orders-inventory-alerts/bites/i2-fix.json) && git -C /home/user/sineobex/.claude/worktrees/p6-i2 add docs/plan/phase-6-orders-inventory-alerts/bites/i2-fix.json
  fi
  ```

  After each commit:
  1. Run the secret scan, from /home/user/sineobex/.claude/worktrees/p6-i2:
     `gitleaks git --redact --exit-code 1 --log-opts="aae74c8c8599b5fb53e4c950f18344d4b7511d50..HEAD" .` It must exit 0. Reword a
     made-up value it flags (a low-entropy one, such as `t_000000000001`).
  2. Push a backup: `git -C /home/user/sineobex/.claude/worktrees/p6-i2 push -q origin HEAD:refs/heads/claude/p6-wip-i2-fix`, retrying a network
     error up to 4 times with backoff. Never push anywhere else. Never force-push.

## Checks before your final report, each with its exit code

- `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck`
- `node tools/phi-guard.mjs`
- `node tools/card-check.mjs`
- `node tools/decisions-check.mjs`
- `git diff --check aae74c8c8599b5fb53e4c950f18344d4b7511d50..HEAD`
- The suites your unit's part names, whole, under the lock.

## Bites file

The coordinator re-runs every bite by script on the merged head
(`node tools/bites.mjs <bites.json> <worktree> [id...]`). Keep <scratch>/p6/i2-fix/bites.json current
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
`node tools/bites.mjs <scratch>/p6/i2-fix/bites.json /home/user/sineobex/.claude/worktrees/p6-i2 <id>`. Its copy on your branch,
`docs/plan/phase-6-orders-inventory-alerts/bites/i2-fix.json`, lands with the unit (the coordinator re-points a rule's text
that the landing moved), and later units' landings run it again.

## Report

Write <scratch>/p6/reports/i2-fix.md as you go, and let each commit carry its copy (above), so a stop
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
of your last commit; `commits` (SHA and subject, every commit past aae74c8c8599b5fb53e4c950f18344d4b7511d50); `cards`, each with its
ID, its status (`done`, `partial` or `not_done`), a summary, its tests, its bite and any departure;
`checks`; `staleDesignLines`; `needsOtherUnit`; and `openQuestions`.

## Your unit: I2-fix, the fix round of I2's two reviews

I2 built phase 6's inventory routes and reads (the design's 13.4, the I2 rows):

- the locations list and a bag's owner;
- a location's stock and the supply log;
- restock, receipt, counts and Not carried;
- the outings, with their end;
- the field bundle;
- the stock alerts on the portal and a phone, with Home's count;
- the orders at a visit, a chart's alerts and lab orders, and the orders to review;
- the test server's mirror of those reads, the permission rows and the contract;
- the Done when's story (`packages/contract/test-vectors/inventory-done-when.json`) and the demo
  team's stock.

It was built in this worktree from `de23687` (the PR head as pushed) to aae74c8c8599b5fb53e4c950f18344d4b7511d50, 36 commits, and two
reviews read it there. You are a new agent: I2's builder is gone. Its report is
<scratch>/p6/reports/i2.md and its brief <scratch>/p6/i2/brief.md. You build the coordinator's cards below
as new commits on top of aae74c8c8599b5fb53e4c950f18344d4b7511d50, on p6/i2. The reviews' line numbers hold at aae74c8c8599b5fb53e4c950f18344d4b7511d50.

Read first:

- review A, <scratch>/p6/review-i2/review-a.md, with its probes in `probes-a/` beside it (the routes,
  the ledger under them, the team in each read, the seed). Its mutation runner is
  `probes-a/run-mutations.mjs`, with the mutation files it names;
- review B, <scratch>/p6/review-i2/review-b.md, with its probes in `probes-b/` (the reads against the
  test server, the story walked, the alerts by reader). A finding's probe is your first failing
  test, but yours go in the repository's test files. A probe runs from a copy in the worktree's own
  test folder, which you take out after: never commit one;
- I2's report, its departures and open questions;
- the design: 4.1 and 4.2 (locations, movements and alerts), 5.2 and 5.6 (stock, who is shown an
  alert), 6.3 and 6.4 (the test server's mirror, the field bundle), 7 (the routes), 9 (audit and
  PHI), 10.1 (the story) and 11 #13 (CO-19). Read the ranges, not the whole file.

Each card says what to change and what holds it. Every rule you add or change gets a test that fails
without it, on an assertion, and a bite in your bites file. A rule on the server that the test
server mirrors changes in both, in the same commit, with the same case on each side, named alike
(D52; `CLAUDE.md`: the test server mirrors the server's rules by hand).

### The cards

**F1. The settings read keeps its team, and a case fails without it (A: I2A-1, minor).**

What is wrong: `inventorySettings` (`services/api/src/inventory/locations.ts:94`) names its team.
But review A's mutation `settings-team` (`probes-a/mutations-team.json`) reads another team's
settings first, and every suite that reads them still passes. With that change a team is shown
another team's minimums, restock reminders and Recount due. The standing rule "The team in your own
SQL" (`docs/plan/standing-rules.md`) asks for a case on the bypass connection that fails with the
team taken out. The items read has one; the settings read has none.

- No code changes.
- Add the case to `services/api/test/inventory-locations.test.ts`, on `bypassRowSecurity(h)`:
  - two teams whose settings differ: minimums on in one and off in the other, a recount period in
    one only;
  - each team sees its own minimums, Recount due and alerts on the locations list, a location's
    stock and the portal's alerts list.
- Bite: `settings-team`, applied as review A applied it, fails the case on an assertion.

**F2. The orders to review keep a page whole whatever another team holds (A: I2A-2, minor).**

What is wrong: in `ordersToReview` (`services/api/src/orders/reads.ts:81`), the batch query's
`o.team_id = ${teamId}` can be taken out (`probes-a/mutations-review-team.json`) and
`orders-review.test.ts` still passes 8/8. Without row-level security another team's flagged order
can be a batch's last row. The loop then reads on from it, the team-scoped subquery finds nothing,
and the loop ends early: a reader of every order gets 49 orders on the first page, not 50.

- No code changes.
- The probe's added case (`probes-a/rev-i2-a-review.test.ts`, after the paging case: a third
  team's flagged order at 13:39:47, between h1 and h2, read on the bypass scope) goes into
  `services/api/test/orders-review.test.ts`.
- Bite: `mutations-review-team.json` fails it on an assertion
  (`probes-a/rev-i2-a-review.mutated.out.txt` shows the failure).

**F3. An owner change that changes nothing writes nothing (A: I2A-3, minor).**

What is wrong: `setBagOwner` (`services/api/src/inventory/locations.ts:331`) calls `ensureLocation`
before it compares the owners. So `PATCH /v1/inventory/locations/{bag}` with
`{id, ownerUserId: null}`, on a bag that has no location, answers 200, makes a `stock_locations`
row and logs nothing. This breaks three things:

- design 4.1 makes a location only at a bag's first movement, owner change or outing, and none to
  none is not an owner change;
- every action writes its event in its transaction;
- the demo seed reads a bag's location as a person's doing and leaves its stock out
  (`db/seed/demo-inventory.ts:121`).

The rule from now on:

- a bag with no location has no owner;
- an owner of none sent for such a bag answers the bag's listing and writes nothing (the listing
  already gives a bag with no row);
- `ensureLocation` runs only when the owner changes.

What holds it:

- The probe's case (`probes-a/rev-i2-a-log.test.ts`, "an owner set to none on a bag with no
  location writes no row without its event") goes into
  `services/api/test/inventory-locations.test.ts`. It checks no row and no event after the PATCH,
  and then that a real owner change makes the location with its event.
- Bite: `ensureLocation` called before the comparison again fails it on an assertion.
- Fix the doc comment above `setBagOwner` to say it.

**F4. The demo seed writes plain inserts, and says why when another team holds its outing's id (A:
I2A-4, minor).**

What is wrong: `db/seed/demo-inventory.ts` writes `on conflict (id) do nothing` at :166
(`stock_locations`), :180 (`stock_movements`) and :195 (`bag_outings`). The standing rule "No
`on conflict (id)` on a table added since phase 6" forbids that. An outing's id comes from its form
(`POST /v1/inventory/outings` takes it), so another team can hold `demoOutingId(1)`. When one does:

- the seed's outing insert is dropped without a word;
- the seed then fails at the members insert, with 23503 on
  `bag_outing_members_team_id_outing_id_fkey`, a key of another table (`probes-a/rev-i2-a-seed.test.ts`).

The seed's doc says that a run a route would refuse writes none of it and says why, and the outings
route refuses an id another team holds (409 `id_taken`, since `bag_outings.id` is global).

The rule from now on:

- Plain inserts at all three. The early returns at :118 and :123 already make a second run write
  nothing.
- Before it writes anything, the seed checks that the outing's id is free. If it is not, it returns
  `none(...)`, with words that name no one and no team, as its other refusals do, and writes nothing.
  This check reads another team's row by id, on purpose: say so in a comment. The seed runs as the
  database's owner, not as a route.
- A stock location's and a movement's ids are the server's (a location's is its bag's preset ID, a
  movement's the seed's own). Read whether another team can hold either:
  - if it can, check it as the outing's is checked;
  - if it can't, a plain insert's 23505 is the honest failure, so leave it.
  Say which in the report.

What holds it:

- The probe's case goes into `db/test/demo-inventory.test.ts`, changed to expect what the rule now
  says: the seed writes none of its stock, its outing or its members, says why, and leaves the other
  team's outing as it was.
- Bites:
  - the check taken out fails the case on an assertion (with plain inserts, the seed then throws
    23505);
  - `on conflict (id) do nothing` put back at :195 also fails it.

**F5. Two read rules get their tests: the supply log's first day, and a line's alerts oldest first
(A: I2A-5, minor).**

What is wrong:

- The supply log's `m.effective_at >= from` (`services/api/src/inventory/reads.ts:257`) can become
  `>`, and `inventory-stock` still passes. So a movement at exactly 00:00:00.000Z on the from day
  could drop out of a log filtered from that day, with no test failing.
- Reversing the sort of a stock line's alerts (`reads.ts:102`; the contract says oldest first)
  also passes. A line can hold one open alert of each kind at once (0028's `stock_alerts_one_open`),
  but no case has one.

What holds it, in `services/api/test/inventory-stock.test.ts`:

- A log case with lines at:
  - 00:00:00.000Z on the from day, which is listed;
  - 23:59:59.999Z on the to day, which is listed;
  - 00:00:00.000Z on the day after, which is not.
- A stock case whose line goes below its minimum and then negative: both alerts are listed, oldest
  first. F8 changes how an alert shown by its day only is placed; this case's alerts both keep their
  minute.
- Bites: review A's `log-from-inclusive` and `stock-alerts-oldest-first`
  (`probes-a/mutations-rules.json`), each failing its case on an assertion.

**F6. The story lists an outing's members in the order the API answers them (B: B-1, minor).**

What is wrong: every outing read, the field bundle included, answers an outing's members A–Z by
display name (`services/api/src/inventory/outings.ts:97` and `:163`; the test server's
`_outingView` alike). With the story's people (Casey Nguyen the lead, Jordan Lee the field user,
Sam Okafor Logistics) that is `["lead", "fieldUser", "logistics"]`. Step 2's `fieldBundle` answer
(`packages/contract/test-vectors/inventory-done-when.json:169`) expects
`["fieldUser", "lead", "logistics"]`, the create request's order (line 58). A walk that compares in
order (I7-server's) fails at step 2.

- Every answer of the story that lists an outing's members lists them `["lead", "fieldUser",
  "logistics"]`.
- The create request (line 58) keeps its order.
- Add to the note that an outing's members are answered A–Z by display name, with the people's
  names, so a test that makes its own team keeps them.
- Check: review B's walk (`probes-b/rev-b-story.probe.test.ts`) with `ALIGN=1` shows no failure
  from it. The probe is not committed; there is no bite, since the file is data.

**F7. The story is walked on one clock (B: B-2, minor).**

What is wrong: the note says "today" is the server's UTC date when step 2 runs, the harness clock
in the API test. But the clocks differ:

- step 1's count and receipt are dated by the database's `now()` (`services/api/src/inventory/counts.ts`
  and `restock.ts` pass `at: null` and `receivedAt: null` to I1b's `writeMovement`);
- step 4's dispense is dated by the order's own time: the phone's clock, the harness clock in the
  API test.

The harness clock starts at 2026-10-20T15:00Z while the database runs on the real date. So the
dispense is dated before the set-up count and absorbed (a `count_absorbed` of +3 follows it), and
steps 5, 6, 8 and 9 fail on 12 expectations (`probes-b/story-walk.harness-clock.out`).

- Add to the note that every place walks the story on one clock: the API test sets its harness
  clock to the database's time (`select now()`) before step 1, and dates the phone's change by it,
  so step 1's count is dated before step 4's order, as in the field. In production the API's and
  the database's clocks agree.
- Change no code: I1b's `movements.ts` dates an online act by the database, and that stays.
- Check: the walk with `ALIGN=1` passes every expectation once F6 is in
  (`probes-b/story-walk.aligned.out` shows B-1's line as the only failure).

**F8. A stock alert opened by an order line the reader may not read is shown by its day only (B:
limit L-1, CO-19).**

What is wrong: an alert's `since` is the minute its opening movement moved. The supply log shows a
dispense, a void or the `count_absorbed` that gives one back by its day only to a reader who may
not read its order (CO-19: the minute and the user are its visit's author and time). But the alert
that dispense opens tells the minute:

- on the portal's alerts list (`listAlerts`, `services/api/src/inventory/alerts.ts:222`), with the
  outing and its members;
- on a location's stock page (`AlertRef`, `reads.ts:115`);
- on a phone's list, which goes to `inventory.manage` and the outing's lead.

Review B's probe shows it (`probes-b/rev-b-co19-alert.probe.test.ts`, `co19-alert.out`):

- the reader is Logistics, with `patients.view`, `inventory.view` and `inventory.manage` but
  without `patients.view_sensitive`;
- a sensitive kit is given from a bag that holds 1;
- the supply log line is `{hidden: true, at: null, user: null}`;
- the portal's and the phone's alerts both give `since` 4 ms after the order's own time.

The minute and the outing, beside the visits a reader with `patients.view` can list, point to one
patient's visit. The lead without `patients.view_sensitive` reads the minute once the outing ends.

The rule from now on:

- Shown by its day only: an alert whose opening movement (`stock_alerts.opened_by_movement_id`,
  0028) is an order line whose order the reader may not read. That is the supply log's own
  predicate: a dispense, a void, or a `count_absorbed`, by the order of the movement it gives back.
- Such an alert is shown with `since` null, `day` its UTC date and `hidden` true, as the supply
  log's line is. Every other alert keeps its minute and gains `day`, with `hidden` false.
- One predicate serves both reads: move the supply log's (`orderOf`, `hiddenRow` and the
  `orderShown` loop in `reads.ts`) into one helper that both call. It is the same rule, so it is
  one copy (D99).
- A list places such an alert so that neither its place nor a page tells its time:
  - on the alerts list (newest first), after its day's alerts with a minute, then by location
    (team stock first, then bags A–Z), item, kind and ID;
  - on a stock line (oldest first), in its day after the alerts with a minute, by kind and ID.
- Home's count is a number and stays as it is. The push is the next section's.
- The test server's `_stockAlerts` (the phone's surface) gives the same answer by its own order
  read rule.
- The contract: on both `StockAlert` and `AlertRef`, `since` nullable and `day` and `hidden` added,
  described as the supply log's line describes its own. Run `pnpm contract:generate` and commit what
  it writes.
- Add a `PLAN-OPEN (CO-19):` marker in `alerts.ts`, where the rule is applied: "An alert opened by
  an order line the reader may not read is shown by its day only, as its supply log line is." Add
  `services/api/src/inventory/alerts.ts` to CO-19's Where cell in `docs/decisions-for-review.md`.
  That cell is the round's one edit to that document; it lets `node tools/decisions-check.mjs` pass.

What holds it, one name on each side (D52), "an alert opened by a dispense the reader may not read
is shown by its day only":

- The API, in `services/api/test/inventory-alerts.test.ts` and `inventory-stock.test.ts`, with the
  probe's reader:
  - the portal's list and the stock page give `since` null, `day` the order's UTC date and
    `hidden` true;
  - a Program Admin with `patients.view_sensitive` reads the minute;
  - two such alerts opened in either order list in the same order;
  - an alert with a minute on the same day lists before them;
  - an alert opened by a count or a restock keeps its minute.
- The phone's surface, on the API and on the test server (`apps/mobile/test/sync/fake_reads_test.dart`):
  - the outing's lead without `patients.view_sensitive`, once the outing ends, reads it by its day;
  - an `inventory.manage` holder who may read the order reads the minute.
- Bites, each failing on an assertion:
  - the predicate made never true fails the API case and the test server's;
  - the placement taken out fails the order case.
- Run review B's differential again (`probes-b/rev-b-diff.probe.test.ts` and
  `rev_b_diff_probe_test.dart`, compared by `diff_compare.py`). It must show no new difference
  beyond the name order it already explains.

Words for the coordinator, in your report:

- CO-19's Choice gains: "An alert opened by an order line the reader may not read is shown by its
  day only, as its supply log line is."
- The design's 5.6 and section 7's alerts row gain "by its day only, when its opener is an order
  line the reader may not read."

**F9. Three small things from I2's report.**

- `apps/mobile/test/sync/fake_parity_test.dart:8801`: "The test server holds no outings: theirs is
  one the team does not hold." The test server holds outings now. Say what the case does instead;
  the case itself stays as it is.
- `services/api/test/inventory-movements.test.ts:707`, "finds a bag’s outing by the bag", is I1b's
  case. Check whether it bites `outingFor`'s bag filter: take the filter out of
  `services/api/src/inventory/movements.ts` in a scratch copy, never in a commit.
  - If no case fails on an assertion, add an outing under way that does not take the bag, as the
    test server's twin does, so that one fails. Add the bite to your bites file.
  - `movements.ts` itself stays as it is.
- `packages/contract/test-vectors/stock-rules.json`'s `answeredBy` lists the server's and the
  phone's rules files. The test server's `outingOf` answers the same cases (its test reads them),
  but it is not listed.
  - List `apps/mobile/test/sync/fake_server.dart` under `outingOf`. Each reader checks only its own
    file's functions, so the TypeScript and Dart readers are unchanged.
  - Have the test server's reader check `answeredBy` for its own file, as the other two do.
  - If that does not fit, leave the file and say why.

### What the reviews raised that stays

- A's question 1: the same act id in another team. The coordinator records the rule in section 7:
  - a restock's, a receipt's, a count's and Not carried's ids are the team's own (0028's key), so
    another team's act id is a new act;
  - an outing's id is global (`bag_outings.id`), so another team's is refused 409 `id_taken`, as a
    flag's is.
  Nothing to build.
- A's question 2: an online act dated when its transaction began, not when it took the lock. A
  limit in the As built: two online acts at one line within the API's checks can be dated in the
  other order from the one they were applied in. The ledger takes movements in any order, as it does
  a phone's late push. I1b's `movements.ts` stays as it is.
- A's limits are listed in the As built:
  - an outing sent again by someone else answers 201;
  - an end's `{id}` is stored nowhere;
  - an end is stamped by the API's clock;
  - some team filters read only ids the team's own rows gave, so no case can fail on them.
- B's L-2: the test server orders names by code unit and the API by English rules. A limit, which
  the test server's header states.
- B's L-3: the alerts' Not carried check is a second line no write reaches. A limit.
- F8's push: a push to `inventory.manage` and the lead is queued when the alert opens. To a person
  not on the outing, its arrival tells about when the dispense reached the server. This goes in
  CO-19's row (the coordinator's), with the choice to hold such a push to the outing's end. Nothing
  to build in this round.
- I2's departures and the design's stale lines: the coordinator's, at the landing.
- Lines for later units' briefs, already taken from I2's report:
  - `count_out_of_range`'s words (I6);
  - the seeded stock (I6, I7);
  - the readers of I2's shared names (I3, I5, I6).

### Rules for this round

- Each card's commit says which finding it closes. A card you find wrong, or one that can't be built
  as written, gets the nearest thing that keeps its intent, with your evidence in the report.
- Don't widen a card. A defect you find outside the cards goes in the report as a finding, with a
  probe.
- `pnpm contract:generate` after F8's change to the contract: commit what it writes, in F8's commit.
  Any other card leaves the contract as it is.
- No migration changes.

### Files

Yours:

- `services/api/src/inventory/locations.ts` (F3), `alerts.ts` and `reads.ts` (F8);
- `db/seed/demo-inventory.ts` and `db/test/demo-inventory.test.ts` (F4);
- `services/api/test/inventory-locations.test.ts` (F1, F3), `inventory-stock.test.ts` (F5, F8),
  `inventory-alerts.test.ts` (F8), `orders-review.test.ts` (F2), and
  `services/api/test/inventory-fixtures.ts`, I2's shared fixtures, which you may extend;
- `services/api/test/inventory-movements.test.ts`: F9's case only. It is I1b's file, landed; its
  other cases stay as they are;
- `packages/contract/test-vectors/inventory-done-when.json` (F6, F7) and
  `packages/contract/test-vectors/stock-rules.json` (F9's `answeredBy` only);
- what `pnpm contract:generate` writes (`packages/contract/openapi.json`,
  `packages/contract/src/generated/`, `apps/mobile/lib/api/generated/`), and
  `packages/contract/test/spec.test.ts` if one of its cases names the shapes F8 changes;
- `apps/mobile/test/sync/fake_server.dart` (F8's `_stockAlerts`, F9's reader if it lives there),
  `fake_reads_test.dart` (F8's twin case, F9's reader) and `fake_parity_test.dart` (F9's sentence);
- `docs/decisions-for-review.md`: CO-19's Where cell only (F8);
- the copies of your report and bites file under `docs/plan/phase-6-orders-inventory-alerts/`.

Not yours:

- every other file under `services/api/src/`. I1b's `movements.ts` and `read-rules.ts` hold rules
  this round reads: read them, change neither;
- `apps/portal/**`: I0-words' fix round is working there in another worktree;
- every file under `apps/mobile/lib/` but the generated client;
- the shared test helpers (`services/api/test/harness.ts`, `bypass-scope.ts`, and the phone's test
  helpers other than the files above);
- every migration;
- every other document, and every other row of `docs/decisions-for-review.md`. The design's stale
  lines and the words the cards give go in your report, for the coordinator.

### Report

Follow the standing report's shape. Add a table, one row per review finding and question, saying
what closed it (commit, test, bite) or why it stays. Add the lines the coordinator must put in later
units' briefs. If asked for a structured answer, add `findingsTable` (that table, one line per
finding and question) to the standing fields.

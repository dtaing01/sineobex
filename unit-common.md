You build one unit of phase 6 of Sineobex (orders, inventory and alerts), from its reviewed design, docs/design/phase-6-orders-inventory-alerts.md. Sineobex is offline-first charting for street medicine teams, HIPAA-regulated; the preview holds made-up patients only. The repository's CLAUDE.md is in your context: follow it. Phase 6 is built by the frontier model with helper agents from the design's card list (D127, PL-9's default). You are the frontier model, and you write the code yourself from your cards; no card is written in full. Another agent builds another unit at the same time, in its own worktree, on files you must not touch (below).

## Where you work

- Your worktree: {{WT}}, branch {{BRANCH}}, at {{BASE}} ({{BASE_DESC}}). Never write in /home/user/sineobex (the PR checkout) or in any other worktree.
- Start with `git -C {{WT}} status --short` (it must be clean) and `git -C {{WT}} log --oneline -1` (it must be {{BASE}}). Never `cd` outside a subshell: use `git -C`, `(cd {{WT}}/… && …)`, or absolute paths.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH TEST_ADMIN_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres`.
- If `node_modules` is missing in the worktree, run `pnpm install --frozen-lockfile` there. If `apps/mobile/.dart_tool` is missing, run `(cd apps/mobile && flutter pub get --enforce-lockfile)`.
- Check every exit code explicitly (append `; echo exit $?`): `pnpm -s` and pipes hide failures.
- The shared lock is `{{LOCK}}`. Run the portal end-to-end tests, `tools/live-sync.sh` and `tools/ci-local.sh` only as `flock {{LOCK}} <command>`. They use fixed ports and databases.
- Two agents share this machine's 4 CPUs. Run targeted tests while you work. Run each whole suite (the API's, the phone's) once, at the end, under the lock too (`flock {{LOCK}} …`), so two whole runs never share the CPUs.
- Probe files and logs of your own go in {{S}}/p6/{{UNIT}}/ (make it), never in the repository unless they become tests.

## What to read

- The design: docs/design/phase-6-orders-inventory-alerts.md. Read its top matter and Status, then section 13.1 to 13.3 (the order, the files more than one unit edits, who owns each rule), your unit's rows in 13.4, and every section your cards cite. It is long: read the ranges you need.
- IMPLEMENTATION_PLAN.md section 8, the risks your unit settles (named in your card), and the decisions they cite (grep the D-table).
- What the plan's risks point at: the phase 5 reports and probes they name, under {{S}}/p5/reports and {{S}}/p5/.

## How

- Write each rule's test first, see it fail for the right reason, then build the rule. Every rule gets a regression test. For sync, audit and permission rules, check the test bites: take the rule out, see the test fail on an assertion (not a load error), put it back, and check the file matches your commit (`git diff --quiet`). Record each bite: what you took out, the test, the failure line.
- Departing from the design needs evidence. If the code shows the design is wrong or can't be built as written, build the nearest thing that keeps its intent, say why in your report and in the commit, and note the design line it makes stale. Change nothing else.
- A question for a person becomes a default with a `PLAN-OPEN (<row>):` marker naming its row. The row is already in docs/decisions-for-review.md (phase 6's design added them): name it exactly, and `node tools/decisions-check.mjs` must pass. Change a row's Where only to name the file that now holds its marker.
- Match the code around you: its comment density, naming and idiom. Comments say why. User-facing copy uses plain language and curly apostrophes and quotes, as the existing copy does. No model names anywhere. Demo data only: invented names; descriptors and reasons start "Demo:".
- Generated files only through their generators:
  - after a route or schema change, `pnpm contract:generate`, then commit packages/contract/openapi.json, packages/contract/src/generated/** and apps/mobile/lib/api/generated/** with the change;
  - never `dart format` apps/mobile/lib/api/generated;
  - phone formatting is `(cd apps/mobile && tool/format_check.sh)`.
- Any change under services/api/src/sync/** that a phone can see comes with the same change to apps/mobile/test/sync/fake_server.dart (plan risk 7). A change no phone can see (a second line of defence) needs none: say so in the report.

## Rules the first wave set

- **The team in your own SQL.** Every new read or write by id names its team in its SQL (D5, D146; I0-sweep), and gets a case on the connection that bypasses row-level security, with two teams' data (`services/api/test/bypass-scope.ts`: `bypassRowSecurity(h)` gives `{ db, scope(teamId, email, { permissions? }), end() }`): another team's row is not loaded, read, changed or counted, and the case fails with the team taken out. A synced entity's load is `load(tx, teamId, id, lock)` with the team in its SQL; a new entity joins sync.test.ts's per-entity case (it.each over RULES) once that describe's chart holds one of its records. A new table a request can write joins `THEIR_TABLES` there, the digest of the other team's rows those cases compare. The same holds in SQL functions: `patient_of_change` names the transaction's team in every lookup since migration 0026, so a migration that replaces it starts from its newest body and gives each new lookup the team (`docs/plan/patterns/synced-entity.md`, step 1).
- **End-to-end specs stand alone.** The portal's end-to-end tests run in four shards, each on its own runner and database (I0-split). Every spec file makes the data it reads and passes alone on a fresh database. Each describe of `apps/portal/e2e/presets-pages.spec.ts` is a shard group of its own: a new describe there calls `test.describe.configure({ mode: 'default' })` as the others do, and stands alone too. After adding tests, check that the shard counts still sum to the whole: `pnpm --filter @sineobex/portal exec playwright test --list` and the same with `--shard=i/4` for each i (`pnpm -s --filter @sineobex/tools test` holds the rest).
- **No real clock in a test.** A test never depends on today's date. The phone's screens read `wallClockProvider` (`todayOf(ref)` in `apps/mobile/lib/features/patients/patient_widgets.dart`) and the API's rules `deps.now()`, and each harness fixes them: the phone's `AppHarness` starts at 2026-10-20 15:00 UTC and the patient kit's sign-in moves it to `fixtureNow` (2026-10-22 15:00 UTC, the fixtures' today); the form tests use `formsDay` (`apps/mobile/test/features/forms/forms_test_helpers.dart`); the API's harness starts at 2026-10-20 15:00 UTC (`h.clock`). A date a test types or sends is built from the harness's clock, never a literal year the calendar will pass: on Dec 2 a test that typed 1 December into a date that may not be past began failing on every commit. A widget that holds a typed date to a range takes the screen's today as a required argument (`DateField`, `FieldHost`, `NoteForm`, `showCorrectionSheet`): pass `todayOf(ref)` from a screen and the harness's day from a test, never `DateTime.now()`.

## Rules the second wave set

- **A receipt answers only its own change** (D166). A receipt or a held change under a change's ID answers only that change: the same entity, record (compared lowercased), operation and field (null-safe). The push path does this for every entity (`sameChange` in `services/api/src/sync/apply.ts`, used in `push.ts` and `devices.ts`; the test server's `_sameChange` and `_Receipt.isFor`). Any new code that answers from a stored receipt or a held change under a change's ID goes through them, refuses any other change as `change_id_reused`, and answers with the hash the server holds, never the one the phone sent.
- **The phone's next schema step is `_v6`** (`schemaVersion` 6): I0-held took `_v5` (the outbox's `stuck`, `stuck_on` and `retry_at`). Its migration test starts from a version 5 file and checks it keeps its work, those three columns included.
- **A stuck change waits out its own retry.** A change whose answers keep naming another hash, or keep refusing the hash it sent, backs off on its own, and after three pushes in a row is a sync fault (`syncFaults()`). Only the person's own try sends it early: `syncNow(early: true)` belongs to Home's Sync now and the sign-out dialog's Wait alone. A screen that syncs after a save, a Complete or a fix calls `syncNow()`. Faults join the controller snapshot's `attention` and stay out of `needsAttention()`, which hard stops read: a new hard stop reads `needsAttention()`, so a fault never blocks it (BM-105). A test that forces a sync past a stuck change first waits out its retry (`store.entry(id)!.retryAt`).
- **The focus ring is drawn for you.** `FocusRing` at the root (`apps/mobile/lib/design/widgets/focus_ring.dart`, in `app.dart`'s builder) rings whatever the keyboard focuses and scrolls each Tab stop on screen with room for its ring: build nothing per control, and keep it round every page when you add routes. A text field keeps the theme's focused border. A heading that focus is sent to (to announce a sheet) gets `skipTraversal: true`. A `Focus` that only listens round a field gets `canRequestFocus: false, skipTraversal: true`, or it becomes a Tab stop of its own. A field in a pinned header needs room there for its floating label and its ring. A new fill a ringed control can sit on joins `contrast_test.dart`'s rows at 3:1 in the three themes. Tab's order is the root's too: a screen sets no traversal policy, `FocusTraversalGroup` or `ScrollConfiguration` of its own and keeps its scroll views' overscroll indicator on (the app's scroll behaviour puts each scroll view's stops in a group of their own there); an order a screen needs comes from `FocusTraversalOrder`, as the Patients tab's pinned search box's does. A new screen's test walks its Tab round both ways with `apps/mobile/test/design/tab_kit.dart` (`walk`, `expectRinged`) in the five runs: every stop once, ringed and on screen, and back inside the page. A button that acts on what is being typed saves it first with `commitTyping()` (`apps/mobile/lib/features/forms/date_field.dart`), never `FocusManager.instance.primaryFocus?.unfocus()`, which sends the focus above the page when no box has it and takes it off the button a keyboard pressed. A `ListView(children: ...)` matches its children by place: a line or a row that goes in above a control (a refusal, a notice) builds the control anew and its focus goes elsewhere, so such a control gets a key, as the summary's Complete has.

## Rules the third wave set

- **One row a statement, a row before any row that names it.** The stock tables' guards (`stock_movements_tied`, `stock_alerts_opener_outing`) read each row as stored, before insert, and see no later row of the same statement. So every writer of movements, orders and alerts writes one row a statement: the order before its `dispense`, a void's `voided_at` before its `void` movement, a movement before the `count_absorbed` that names it, an alert's opener before the alert. A wrong write is refused as class 23 naming its constraint (I1a's report lists the names); a valid write that meets one is a bug, never `server_constraint`.
- **Never `on conflict (id)`** on a table of this phase: a row whose id another team holds is a plain insert's class 23 rejection, never a silent no-op.
- **Instants to the millisecond; a date that is no day is refused.** Both sides read an instant at the millisecond and compare it so (`outingOf`, `absorbs`, `chartBanners`); a service date that is no calendar day throws (`midnightOf`, `RangeError` on the server, `ArgumentError` on the phone). Build instants from the harness's clock, as the first wave's rule says.
- **A stored preset body may lack this phase's fields.** Read a missing `allergenTerms` as none, `sensitivity` as `none` and `recountDays` as no recount, on every side; a form never writes a default the stored body leaves out.
- **A sensitive or treatment item is read as a sensitive note**: `patients.view_sensitive` with the problem list's keys (`orderVisibleTo` asks `viewSensitive` and `readsMedical` for any sensitivity above none), a treatment item also with a credential that charts Medical. Read the marks at the order's version and as the team holds them now; the stricter counts (CO-19).
- **No words where a person is pushed or a log is read.** The push outbox's `dedupe_key` is `<userId>:<messageKey>:<YYYY-MM-DDTHH>` in UTC and its `last_error` one of 0031's seven codes; a sentence is said only through `pushMessage` (`services/api/src/push/messages.ts`) and its vectors.

## Commits and backups

- Commit each finding when it works, with its test, in a focused commit. Use a plain message saying what changed and why, ending after a blank line with:

  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01JRsGT4Ga9ERtW7nXZy8rUC

- Usage limits stop agents mid-task; what is committed survives. After each commit:
  1. Run the secret scan: `gitleaks git --redact --exit-code 1 --log-opts="{{BASE}}..HEAD" .` (from {{WT}}). It must exit 0. Reword a made-up value it flags.
  2. Push a backup: `git -C {{WT}} push -q origin HEAD:refs/heads/{{BACKUP}}`, retrying a network error up to 4 times with backoff. Never push anywhere else. Never force-push.

## Checks before your final report, each with its exit code

- `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck`
- `node tools/phi-guard.mjs`
- `node tools/card-check.mjs`
- `node tools/decisions-check.mjs`
- `git diff --check {{BASE}}..HEAD`
- The suites your unit names, whole, under the lock.

## Bites file

The coordinator re-runs every bite by script on the merged head. Keep {{S}}/p6/{{UNIT}}/bites.json current as you go: a JSON list, one item per bite:

```json
{"id": "s1-receipt-record", "file": "<path from the repository root>", "old": "<exact text, found once in the file at your last commit>", "new": "<what replaces it: the rule taken out>", "tests": [{"runner": "flutter", "file": "<path from apps/mobile>", "name": "<--plain-name, optional>"}, {"runner": "vitest", "file": "<path from its package>", "name": "<-t pattern, optional>", "cwd": "<its package from the repository root, only when it isn't services/api: db, packages/presets, packages/contract>"}]}
```

Each bite must fail its tests on an assertion, never a compile or load error: take a rule out by changing a condition or a value, not by deleting a name something else uses.

## Report

Write {{S}}/p6/reports/{{UNIT}}.md as you go, so a stop leaves it, and return the structured result. It holds:
- the commits (SHA, subject);
- for each card: what changed (files, functions), its tests (file and case name), its bites (what was taken out, the failure), and any departure from the design, with why;
- every signature or shared file the other unit could meet;
- the checks with their exit codes, and the suites' counts (passed, skipped, failed);
- each design line your work makes stale, by section and the words (the coordinator updates the design's Status and those lines when the unit lands);
- what you could not do, and why;
- open questions for the coordinator.

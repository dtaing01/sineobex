You review phase 6's second wave of Sineobex before it lands. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview holds made-up patients only. The repository's CLAUDE.md is in your context; its rules that never bend are what you hold the code to.

## What landed on the landing branch, and what you review

The landing branch `p6/land` is at `477e289`, on top of the PR head `a32fb61` (phase 6's first wave). The phase 6 design is `docs/design/phase-6-orders-inventory-alerts.md`. Read its 2.3 rows for plan risks 15 and 16 (search `| 15 |` and `| 16 |` near line 292), 11's row 35 (TM-39, line 749), and 13.4's rows `| I0-held |` and `| IF-ring |` (lines 875 and 881). The plan's risks 15 and 16 are `IMPLEMENTATION_PLAN.md` lines 506 and 507, and D147 is in its D-table (line 225). Both units are on the phone only (`apps/mobile`).

- **I0-held**, four commits, `a32fb61..329506e` (level X: the phone's `lib/sync/` decides whether clinical records are lost). A change whose accepted or held answer names a hash the phone never sent is never confirmed (D147). Before, it raised the engine's one backoff for every change, for good. Now:
  - it backs off on its own, on the same schedule, counted in its outbox row (local schema `_v5`: `outbox.other_hash`, `outbox.retry_at`), and the other changes go at the next tick;
  - from three pushes in a row (`LocalStore.syncFaultAfter`, `PLAN-OPEN (TM-39)`) it shows in Needs attention as a sync fault, with no button, while it stays unconfirmed and keeps trying;
  - faults are joined into the controller's snapshot (Home's tile, the sign-out dialog, Needs attention), and kept out of `LocalStore.needsAttention()`, which Complete's hard stop reads.
  - Files: `apps/mobile/lib/sync/{sync_engine,local_store,local_db,sync_controller}.dart`, `apps/mobile/lib/features/sync/{sync_labels,needs_attention_screen}.dart`, tests in `apps/mobile/test/sync/` (`sync_scenarios_test.dart`'s group "a change whose answers keep naming another hash", `sync_controller_test.dart`, `local_db_test.dart`), `apps/mobile/test/features/sync_labels_test.dart` and `apps/mobile/test/features/encounters/needs_attention_fault_test.dart`.
  - Its report: `<scratch>/p6/reports/i0-held.md`, with its decisions, its departures and five open questions.
- **IF-ring**, five commits, `011a2f5..477e289` (cherry-picked; level R). The phone's focus look was a see-through fill at 1.16:1 to 1.63:1. Now one widget at the app's root (`apps/mobile/lib/design/widgets/focus_ring.dart`, placed in `lib/app.dart`'s builder) draws the design system's ring (2 px, 2 px out, in `focusRing`) round whatever holds the keyboard's focus, above every page, dialog and sheet, inside the control's edge where the outside ring would be cut off; a text field draws its own through its focused border (`FieldFocusedBorder` in `lib/design/theme.dart`), leaving its label's gap; the Patients tab's pinned search header got room for its ring (`lib/features/patients/patients_screen.dart`). Tests: `apps/mobile/test/design/focus_ring_test.dart` (new) and `contrast_test.dart`.
  - Its report: `<scratch>/p6/reports/if-ring.md`, with its departures, known limits and four items for other owners.

Treat both reports' claims as claims to check, not facts. The coordinator re-runs every bite the reports list, by script, separately: spend your time where bites can't look, on a case that passes for a reason other than its rule, and on behaviour no test reaches.

## Where you work

- Your worktree is given below, detached at `477e289`. Check first with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`. Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH`. For the phone, run `(cd <worktree>/apps/mobile && flutter pub get --enforce-lockfile)` first. If you need the API, run `pnpm install --frozen-lockfile` in your worktree, `export TEST_ADMIN_DATABASE_URL=postgres://postgres:postgres@localhost:5432/postgres`, then `(cd services/api && npx vitest run test/<file>.test.ts -t '<name>')`: each API test file makes its own scratch database.
- Run single test files, or single cases (`flutter test test/<file>.dart --plain-name '<name>'`), one at a time: the machine's 4 cores are shared with another reviewer and the coordinator's bite runs. Never run a whole suite, the portal's end-to-end tests, `tools/live-sync.sh` or `tools/ci-local.sh` (they use fixed ports another run may hold).
- You may write probe tests in your worktree to show a finding. Never commit, never push. Copy each probe that shows a finding to `<scratch>/p6/review-w2/probes-<your letter>/` as you go.

## What a finding is

A finding is a defect you can show:
- a change lost, confirmed without its hash, sent out of an order the server needs, or stuck where the design says it goes;
- a rule that never bends broken (CLAUDE.md);
- a screen that fails its accessibility checks in Day, Night run or High contrast, at 200% text or at 320 px, or offline; a focus ring that is wrong, missing, cut off, misplaced or costs frames it shouldn't;
- a test that passes without the rule it claims to hold;
- words that mislead the person.

For each one, give:
- its path and line;
- the failure, as concrete inputs and the wrong outcome;
- a probe test that fails on `477e289` where you can write one: its file, and its output;
- a severity: blocker (a rule that never bends, or a wrong outcome a person would meet), major, or minor;
- the fix you propose.

Something you suspect but could not show is a question, not a finding. List those apart. For each of the units' open questions your lens names, say whether it is a defect now, how serious, and what you'd do.

## Report

Write your report to the path given below as you go, so a stop leaves it. It holds your findings, your questions, what you checked and found sound (one line each), and the probes' paths. Return the same as structured output.

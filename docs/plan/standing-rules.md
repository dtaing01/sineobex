# Standing rules

Rules every unit follows, beside the rules that never bend in `CLAUDE.md`. Each was learned from a
defect or a decision in phases 5 and 6, and each says where it came from (a D-number of
`IMPLEMENTATION_PLAN.md` or of the current design's decision table, a row of
`docs/decisions-for-review.md`, a review's finding) and which file holds it, so it can be checked
against the code. Every unit's brief sends its agent here (`templates/unit-brief.md`).

The coordinator adds to this file at each landing: the rules the unit's build, reviews and fix round
taught, and a correction to any rule the unit changed (`templates/landing.md`). A rule the code no
longer holds is a finding, never a line to drop quietly.

## Data on the server

- **The team in your own SQL.** Every read or write by id names its team in its own SQL, so
  row-level security stays the second line and never the only one. Each gets a case on the
  connection that bypasses row-level security, with two teams' data: another team's row is not
  loaded, read, changed or counted, and the case fails with the team taken out. A synced entity's
  load is `load(tx, teamId, id, lock)`; a new entity joins `sync.test.ts`'s per-entity case once
  that describe's chart holds one of its records, and a new table a request can write joins its
  `THEIR_TABLES`. SQL functions too: a migration that replaces `patient_of_change` starts from its
  newest body and gives each new lookup the team. From D5, D146 and D151 (phase 6's I0-sweep, and
  RA-1 of its review). Held by `services/api/test/bypass-scope.ts` (`bypassRowSecurity(h)` gives
  `{ db, scope(teamId, email, { permissions? }), end() }`), `EntityRules.load` in
  `services/api/src/sync/records.ts`, `services/api/test/sync.test.ts`, migration 0026 and
  `docs/plan/patterns/synced-entity.md`, step 1.
- **A receipt answers only its own change.** A stored receipt or held change found under a change's
  ID answers only that change: the same entity, record (compared lowercased), operation and field
  (null-safe). Any other change under that ID is refused `change_id_reused`, and every answer names
  the hash the server holds, never the one the phone sent, so a reused ID can't confirm another
  change. From D166 (phase 6's wave 2 review, SA-3). Held by `sameChange` in
  `services/api/src/sync/apply.ts` (used by `push.ts` and `devices.ts`), and the test server's
  `_sameChange` and `_Receipt.isFor` in `apps/mobile/test/sync/fake_server.dart`.
- **A change waits only behind a create that still waits, in its sender's team.** A change naming
  a record whose create its own sender sent is held behind that create only while the create is
  held for review in the sender's team. A create a reviewer rejected, or one held in another team,
  is a record the team does not hold: the change is refused as a stale reference naming what it
  lacks (`patient_missing`, `encounter_note_missing`, `record_missing`), and the phone keeps it
  for a fix. The test server reads as the API does: pending items of the sender's team, IDs
  compared lowercased. From I1b's review B, B-3 (G1 of its fix round). Held by `heldCreate` in
  `services/api/src/sync/apply.ts` and `_heldCreate` in `apps/mobile/test/sync/fake_server.dart`,
  with a case for each entity on both sides.
- **One row a statement, and a row before any row that names it.** A guard that reads other rows
  (phase 6's `stock_movements_tied`, `stock_alerts_opener_outing`) sees each row as stored before
  its insert and no later row of the same statement. So a writer writes one row a statement, in
  order: an order before its `dispense`, a void's `voided_at` before its `void` movement, a movement
  before the `count_absorbed` that names it, an alert's opener before the alert. A wrong write is
  refused as class 23 naming its constraint; a valid write that meets one is a bug, never
  `server_constraint`. From D152 and D153 (I1a's fix round, closing its review's A2 and A3). Held by
  migration 0028, and by `services/api/src/inventory/movements.ts`, the one writer of movements,
  once I1b lands it.
- **No `on conflict (id)` on a table added since phase 6.** Those tables key on `id` alone, so a row
  whose id another team holds must be a plain insert's class 23 rejection, which the queue gets
  past: `on conflict (id) do nothing` drops it without a word, and `do update` answers 42501, which
  stops the queue. From I1a's review A, question 8 (its probe tried team B's order id as team A).
  Held by migrations 0027 to 0031 (their primary keys) and each writer's plain `insert`.
- **A stored preset body may lack a field added since it was stored.** Read a missing field as its
  default on every side (phase 6: `allergenTerms` as none, `sensitivity` as `none`, `recountDays` as
  no recount), and never have a form write a default the stored body leaves out, so a review shows
  no change between a field left out and the same value said. From I1-preset-fields and I1a's fix
  round (F11). Held by `packages/presets/src/schemas.ts` (the fields optional) and `LEFT_OUT` in
  `apps/portal/src/components/presets/review.ts`.
- **A sensitive or treatment item is read as a sensitive note.** An order of an item marked above
  none needs `patients.view_sensitive` with the problem list's keys (`orderVisibleTo` asks
  `viewSensitive` and `readsMedical`), and a treatment item also a credential that charts Medical.
  Read the marks at the order's version and as the team holds them now; the stricter counts. From
  D155, D156 and CO-19 (I1a's fix round F1, closing RB-1). Held by `orderVisibleTo` in
  `services/api/src/orders/rules.ts` and `apps/mobile/lib/orders/rules.dart`, and the shared vectors
  `packages/contract/test-vectors/order-rules.json`.
- **No words where a person is pushed or a log is read.** A push says only a sentence from its fixed
  list, through `pushMessage` and its vectors; the push outbox's `dedupe_key` is
  `<userId>:<messageKey>:<YYYY-MM-DDTHH>` in UTC and its `last_error` one of a fixed list of codes,
  so no row or log holds free text. From D163 (I1a's fix round F5, closing A1). Held by migration
  0031 (`push_outbox_dedupe_key_check`, the `last_error` list), `services/api/src/push/messages.ts`
  and `packages/contract/test-vectors/push-messages.json`.
- **A value added to a contract's list reaches every app that lists them all.** A sync entity,
  an audit action or a notice kind added to the contract breaks every map that must name each
  one, in another app as well (the portal's `SYNC_ENTITY` in `apps/portal/src/lib/labels.ts`, the
  phone's labels). The unit that adds the value changes those maps in the same commit, or its
  brief names the unit that does, and the landing waits on it. From I1b's review A, A-3, a
  blocker: the portal no longer typechecked. Held by `pnpm -s typecheck` across the workspace.

## Time

- **No real clock in a test.** A test never depends on today's date: a date it types or sends is
  built from its harness's clock, never a literal year the calendar will pass (on Dec 2 a test that
  typed 1 December into a date that may not be past began failing on every commit). The phone's
  screens read `wallClockProvider` (`todayOf(ref)`) and the API's rules `deps.now()`. The harnesses
  fix them: the phone's `AppHarness` starts at 2026-10-20 15:00 UTC and the patient kit's sign-in
  moves it to `fixtureNow` (2026-10-22 15:00 UTC); the form tests use `formsDay`; the API's harness
  starts at 2026-10-20 15:00 UTC (`h.clock`). A widget that holds a typed date to a range takes the
  screen's today as a required argument (`DateField`, `FieldHost`, `NoteForm`,
  `showCorrectionSheet`): pass `todayOf(ref)` from a screen and the harness's day from a test, never
  `DateTime.now()`. From phase 6's wave 1 landing (design 2.3; its review B, question 1). Held by
  `apps/mobile/lib/features/patients/patient_widgets.dart` (`todayOf`),
  `apps/mobile/test/helpers/app_harness.dart`,
  `apps/mobile/test/features/patients/patient_kit.dart`,
  `apps/mobile/test/features/forms/forms_test_helpers.dart` and `services/api/test/harness.ts`.
- **Instants to the millisecond; a date that is no day is refused.** Both sides read an instant at
  the millisecond and compare it so, since the phone's times carry microseconds and the server's
  don't; a service date that is no calendar day throws (a `RangeError` on the server, an
  `ArgumentError` on the phone) rather than roll over into another day. From I1a's fix round F3
  (closing RB-2 and RB-3). Held by `midnightOf`, `outingOf` and `absorbs` in
  `services/api/src/inventory/rules.ts`, `_midnightOf` and `_toMillisecond` in
  `apps/mobile/lib/inventory/rules.dart`, and `chartBanners` on both sides (`alerts/banners.ts`,
  `alerts/banners.dart`).

## The phone

- **The next schema step is the one after the highest `_vN`.** The phone's database changes only by
  a new additive step in `apps/mobile/lib/sync/local_db.dart`: the step after the highest `_vN`
  there, with `schemaVersion` moved to it. Its migration test opens a file at the previous version
  with work in it and checks the step keeps all of it, the last step's columns included. The design
  names the unit that takes each step, so two units never take the same one (phase 6: I0-held took
  `_v5`, I1b takes `_v6`, D164). Held by `migrate` in `local_db.dart` and its groups in
  `apps/mobile/test/sync/local_db_test.dart`.
- **A stuck change waits out its own retry.** A change whose answers keep naming another hash, or
  keep refusing the hash it sent, backs off on its own while the others go, and after three pushes
  in a row is a sync fault (`syncFaults()`). Only the person's own try sends it early:
  `syncNow(early: true)` belongs to Home's Sync now and the sign-out dialog's Wait alone; a screen
  that syncs after a save, a Complete or a fix calls `syncNow()`. Faults join the controller
  snapshot's `attention` and stay out of `needsAttention()`, which hard stops read, so a fault never
  blocks one. A test that forces a sync past a stuck change first waits out its retry
  (`store.entry(id)!.retryAt`). From D151 (I0-held), TM-39, BM-105 and the wave 2 review (review A,
  question 1). Held by `apps/mobile/lib/sync/sync_engine.dart` and the outbox's `stuck`, `stuck_on`
  and `retry_at` (`_v5`).
- **The focus ring is drawn for you; build none per control.** `FocusRing` at the root rings
  whatever the keyboard focuses and scrolls each Tab stop on screen with room for its ring; keep it
  round every page when you add routes. A text field keeps the theme's focused border. A heading
  that focus is sent to (to announce a sheet) gets `skipTraversal: true`; a `Focus` that only
  listens round a field gets `canRequestFocus: false, skipTraversal: true`, or it becomes a Tab stop
  of its own. A field in a pinned header needs room there for its floating label and its ring. A new
  fill a ringed control can sit on joins `contrast_test.dart`'s rows at 3:1 in the three themes.
  From D151 (the ring is unit IF), plan risk 15, PL-37, and the wave 2 review (SB-2) and its fix
  round (design 2.3, "As built (IF-ring)"). Held by `apps/mobile/lib/design/widgets/focus_ring.dart`
  (in `app.dart`'s builder), `apps/mobile/test/design/focus_ring_test.dart` and
  `contrast_test.dart`.
- **Tab's order is the root's.** A screen sets no traversal policy, `FocusTraversalGroup` or
  `ScrollConfiguration` of its own, and keeps its scroll views' overscroll indicator on, since the
  app's scroll behaviour puts each scroll view's stops in a group of their own there. An order a
  screen needs comes from `FocusTraversalOrder`, as the Patients tab's pinned search box's does. A
  new screen's test walks its Tab round both ways with `apps/mobile/test/design/tab_kit.dart`
  (`walk`, `expectRinged`) in the five runs: every stop once, ringed and on screen, and back inside
  the page. From the ring rounds (V-R2; design 2.3, "As built (Tab's round)"). Held by
  `focus_ring.dart`, `tab_kit.dart`, `apps/mobile/test/design/tab_round_test.dart` and
  `tab_order_test.dart`.
- **Keep the focus on the control a person pressed.** A button that acts on what is being typed
  saves it first with `commitTyping()`, never `FocusManager.instance.primaryFocus?.unfocus()`, which
  sends the focus above the page when no box has it and takes it off the button a keyboard pressed.
  A `ListView(children: ...)` matches its children by place, so a control a line or a row can go in
  above (a refusal, a notice) gets a key on the list's own child, as the summary's Complete has
  (`ValueKey('summary.complete')`). From the third ring round's card T6 (design 2.3). Held by
  `apps/mobile/lib/features/forms/date_field.dart` (`commitTyping`) and the keyed controls' tests;
  since phase 6's IF-keep, `expectGuidelines` checks them (`expectRowsKeyed` in
  `apps/mobile/test/helpers/app_harness.dart`), failing a Tab stop in an unkeyed list row and a
  builder list with no index callback (`findItemIndexCallback`, as Needs attention's has).

## The portal's tests

- **Each end-to-end spec stands alone.** The portal's end-to-end tests run in four shards, each on
  its own runner and database, so a spec file makes the data it reads and passes alone on a fresh
  database. A new describe in a file that runs its describes as shard groups (phase 6:
  `apps/portal/e2e/presets-pages.spec.ts`) calls `test.describe.configure({ mode: 'default' })` as
  the others do, and stands alone too. After adding tests, check that the shards' counts still sum
  to the whole: `pnpm --filter @sineobex/portal exec playwright test --list` and the same with
  `--shard=i/4` for each i. From D151 (phase 6's I0-split; plan risks 11 and 12). Held by
  `.github/workflows/ci.yml`, `tools/ci-local.sh` and `tools/test/e2e-shards.test.mjs` (run by
  `pnpm -s --filter @sineobex/tools test`).

# I1b-fix3 verification, at a71af6b (base f8acd69)

Status: done (Dec 10). One minor finding (V3-1, phone words outside the round's files), three
limits, no question; R1 holds on both sides. Worktrees (removed at the end) `.claude/worktrees/p6-i1b-fix3-ver` (a71af6b) and
`.claude/worktrees/p6-i1b-fix3-ver-base` (f8acd69). Probes and their outputs are in
`verify-i1b-fix3/probes/` (P below), the base-under-head runs in `verify-i1b-fix3/base-under-head/`,
the regression runs in `verify-i1b-fix3/logs/`.

## Findings

### V3-1 (minor): after a hand-over answered all `recorded`, the phone says the records went to review

- Where: `apps/mobile/lib/sync/sync_controller.dart:701-704` (the `_wipeTeam` call once `_covers`
  holds), with the stale comment at `apps/mobile/lib/sync/sync_engine.dart:713` ("Held for a Program
  Admin, or (an activity log entry) recorded in the audit chain").
- Failure: a phone holds a visit and an order the server took as sent, their push answer lost; its
  person is removed. At head the hand-over answers both `recorded` (R1), nothing is held, the queue has
  nothing of theirs, and the controller wipes and signs out with "Your access to this team ended.
  Records that hadn’t synced were sent to a Program Admin to review." No review will come; both
  records are already on the chart. In a mix (two taken as sent, three held) the sentence is untrue of
  the two. Before R1 only an activity-log-only hand-over met this; R1 makes it every change taken with
  its answer lost.
- Probe: P/zz_ver3_controller_test.dart (a copy of `sync_controller_test.dart` with two cases, built by
  P/make-controller-probe.py from P/zz_ver3_controller_case.dart.part), case "ZZ-VER3 all of it on the
  chart already", run through the controller's own path (sync, SyncAccessLost, `_askAccess`). Output
  at head (P/controller-head-assert.log), exit 1:
  `ZZ2 {"unsyncedBeforeRemoval":2,"handOverAnswers":["recorded","recorded"],"heldForReview":0,"deviceStatus":"wiped","session":["SignedOut","Your access to this team ended. Records that hadn’t synced were sent to a Program Admin to review."]}`
  then `Expected: not contains 'sent to a Program Admin to review'` / `Actual: 'Your access to this
  team ended. Records that hadn’t synced were sent to a Program Admin to review.'`. At base the same
  case holds both (F1), so the words were true of them (P/controller-base.log).
- Fix: let the engine say which changes were answered `quarantined` (e.g. `uploadToQuarantine` keeps
  the held ones apart from the recorded ones) and choose the words: some held, today's sentence; none
  held, words that say the work had already reached the team’s records (e.g. "Your access to this team
  ended. Everything on this phone had already synced."). Correct the comment at `sync_engine.dart:713`
  (recorded is also a change the chart holds as sent; the round's report already flags this comment
  for the coordinator). One controller test for each. Phone code only; the brief kept the phone's
  code as it was, so it is outside this round. No migration.

## Limits

- L1, the same change ID in two phones' outboxes (check 3's "second phone of the same person"). The
  matrix's `*/otherPhone/accepted/same` cells (P/matrix-api-head.json, order, void, alert, end, flag,
  Complete, correction, visit field) reach a pending item whose change the chart holds as sent, by the
  person's other phone: held under P as `access_removed`, queued, the accept 409 `change_id_taken`
  (writes nothing), the reject 200 and a not-applied notice to its sender (`order_not_applied`,
  `patient_alert_not_applied`, `flag_change_not_applied`, `signoff_not_applied`,
  `correction_not_applied`; none for a visit field) while the chart holds it. The same at base. A phone
  makes its change IDs at random and no app flow moves an outbox to another phone or another device ID
  (a team's device ID is forgotten only after the server says `wiped`, which only the phone's own
  confirmation after deleting the file sets: `sync_controller.dart` 278, 310, 336, 368, 639, 668;
  `_wipe` writes the wipe down, forgets, deletes, then confirms).
- L2, the test server's decisions on synthetic cells. Where another phone, person or team holds a
  receipt under the change ID (98 cells) and for `this/accepted/otherRecord` of a void and an alert's
  end, the API answers `change_id_taken` or `change_hidden` and the test server `already_applied`,
  `cannot_apply` or applies (its `acceptHeld` doesn't model `changeOwners` or `change_hidden`). The
  same at base and head (P/compare-api-fake-head.out, P/compare-api-fake-base.out); unreachable by a
  phone, as L1.
- L3, what this verification couldn't run: `apps/mobile/test/sync/live_api_test.dart` needs
  `tools/live-sync.sh`; its one quarantine use is a permission hold at push, not a hand-over. The
  test server answers one request at a time, so check 3's race is the API's alone.

## Questions

(none)

## Sound

- F1 closes. Head's new tests fail at base on their assertions: API R1 case on the cap (409 for 200)
  and, with the cap filler at 0, on `status` (`quarantined` for `recorded`); test server's R1 parity
  case on `[0]['status']`; phone case on `server.quarantine.keys` (base-under-head/*.log). F1's own
  probes at head find no held item to decide (P/f1-orig-api-head.log: `item!.id` undefined;
  P/f1-orig-fake-head.log: `acceptHeld ... already reached the chart`). The N-1 cases pass at both, as
  they should (base behaviour).
- Check 1, R1 by a matrix (P/zz-ver3-matrix.test.ts, P/zz_ver3_matrix_test.dart): 217 cells, 9 kinds
  x {same value, another value; this phone's own also another record} x {accepted, refused for
  validation, held for permission} x {this phone, the person's other phone, another person, another
  team}, audit not held. API head vs base differ in exactly 8 cells, the non-audit
  this/accepted/same ones: `recorded` naming the stored hash (= the handed one), no item, no event,
  no pending item, no receipt, not in the queue (P/compare-api.out). Every other cell (holds,
  refusals, hashes named, events, queue, decisions, notices) is the base's. The test server's head vs
  base differ in the same 8 cells (P/compare-fake-head-base.out), and the API and the test server
  agree on every hand-over cell at head and at base: push answer, receipt, hand-over answer and
  hash, item, pending, receipts, queue (P/compare-api-fake-head.out, -base.out; their differences
  are all in decisions, see Limits).
- Check 2, the phone through the controller (P/zz_ver3_controller_test.dart, case "ZZ-VER3 a mix
  handed over through the controller"; P/controller-head.json, P/controller-base.json): a visit and
  an order taken as sent, an order taken under another value (the push rewritten by a wrapper, a
  stand-in for a server fault), two orders never sent; answers lost; person removed. All five count
  as handed over (visit and order `recorded` with their own hash, the other three `quarantined` with
  their own hash); the phone wipes and confirms it (file gone, device `wiped`, SignedOut with the
  wipe notice); the queue holds the other-value order and the two never sent. Decisions: nothing to
  decide for the taken ones; the other-value order's accept 409 `already_applied` twice with no
  notice, its reject `order_not_applied` (the chart keeps the server's value); a never-sent order's
  accept applies it, the other's reject `order_not_applied`. At base all five were held and the
  taken order's reject told its sender it wasn't applied (F1). Phone tests that hold it: taken as
  sent is counted and the queue holds only the rest, `sync_scenarios_test.dart` (the round's case,
  through the engine, its wipe confirmed by the test, and the earlier fault case at 1528); never sent
  held, 704; another value under an accepted receipt counted and held, and the controller's wipe after
  `recorded` answers, no phone test (the probe shows both work); the decisions, the parity and API
  tests. The round's phone case confirms the wipe by calling `confirmWiped` itself, not through the
  controller (the report lists no departure); that loses nothing, since the controller does wipe and
  confirm once every change is counted, which the case asserts.
- Check 3, F1's routes after R1. (a) A push racing the hand-over on two connections, both orders: the
  round's P/zz-f1-stays.test.ts re-run at head (P/f1-stays-api-head.log, .json): push first, the
  hand-over waits on the change's lock and is answered `recorded` naming the stored hash, no item, no
  event; hand-over first, the push waits and is answered `held_for_review` pending, not applied. Both
  take the change ID's lock before reading (transactions are read committed). (b) Answer lost, then
  re-invite and push: same probe's try 2, and its test server twin (P/f1-stays-fake-head.log, .json):
  the taken change `recorded` at once and at the second removal, the held ones held until decided,
  nothing pending for a change on the chart. (c) The same change handed over twice, in a row, twice at
  once and after an accept (P/zz-ver3-twice.test.ts, P/twice-api-head.json; twin
  P/zz_ver3_twice_test.dart, P/twice-fake-head.json): the taken one `recorded` every time, the never
  sent one held once (one item, one event), then `recorded` after its accept. (d) A second phone: L1.
  None reaches a pending item whose change the chart holds as the phone sent it.
- Check 4, N-1 and PL-36 (matrix cells `order|alertEnd|flag/this/accepted/other`, both sides, head
  and base alike): held as `access_removed` under the handed hash; accept 409 `already_applied` twice,
  no event, no notice, the item still pending; reject 200, one event, the item rejected, and
  `order_not_applied` (encounter_order), `patient_alert_not_applied` (patient_alert),
  `flag_change_not_applied` (patient_flag_change). The same for void, alert, Complete and correction;
  a visit field's reject tells no one, on both sides and at base.
- Check 5, the contract: the regenerated files (`packages/contract/openapi.json`,
  `packages/contract/src/generated/api.ts`, `apps/mobile/lib/api/generated/api.dart`) differ from base
  only in the hand-over answer's status description, from `services/api/src/sync/schemas.ts`; and
  `pnpm contract:generate` at head leaves the tree clean (logs/contract-generate-head.log).
- Tests changed outside the round's files: none. The diff's tests are `services/api/test/sync.test.ts`,
  `apps/mobile/test/sync/fake_parity_test.dart`, `sync_scenarios_test.dart` and `fake_server.dart`, all
  in the brief; `bites/i1b-fix2.json`'s two N-1 entries are re-pointed to the renamed cases, as the
  brief says.
- Bites at head by `node tools/bites.mjs` on the clean head worktree: all 10 of
  `bites/i1b-fix3.json` (5 API conjuncts, 5 test server ones; `r1-fake-recorded` also fails the phone
  case) and I1b-fix2's 2 re-pointed N-1 entries bite, each on an assertion (logs/bites-i1b-fix3.log,
  logs/bites-i1b-fix2-n1.log, logs/bites-runs/); the tree was clean after.
- Regressions at head, one file at a time: API `sync` 103, `sync-signoffs` 29, `sync-patients` 34,
  `sync-patient-alerts` 14, `sync-orders-read` 30, `sync-flag-change` 29, all passed
  (logs/reg-api-*.log). Phone (`flutter test <file>`, logs/reg-phone-*.log): `fake_parity_test` 260,
  `sync_scenarios_test` 70, `sync_controller_test` 36, `needs_attention_patients_test` 28,
  `flags_test` 71, `patient_scenarios_test` 28, `fake_reads_test` 55, `store_encounters_test` 84,
  `features/sync_flow_test` 23 (it matches `/quarantine` at head), all passed; `live_api_test` 12
  skipped (needs the live API, L3). Re-grepped at head for `acceptHeld|rejectHeld|uploadToQuarantine|
  /quarantine'|handOver(`: the I1b-fix2 list plus `sync_flow_test` and `live_api_test`.

## Probes

All in `verify-i1b-fix3/probes/`:

- zz-ver3-matrix.test.ts, zz_ver3_matrix_test.dart; matrix-{api,fake}-{head,base}.json/.log;
  compare-api.py, compare-api-fake.py; compare-api.out, compare-api-fake-{head,base}.out,
  compare-fake-head-base.out.
- zz_ver3_controller_case.dart.part, make-controller-probe.py, zz_ver3_controller_test.dart;
  controller-{head,base}.json/.log; controller-head-assert.log.
- zz-ver3-twice.test.ts, zz_ver3_twice_test.dart; twice-{api,fake}-head.json/.log.
- f1-stays-{api,fake}-head.json/.log (the round's probes re-run at head); f1-orig-{api,fake}-head.log.

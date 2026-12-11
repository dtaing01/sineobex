# plan-p6b progress (I4, I5, I7 briefs)

Worktree: /home/user/sineobex/.claude/worktrees/plan-p6b, branch p6/plan-p6b, base 0d8f4e5.
Backup: claude/p6-wip-plan-p6b.

## Done
- (started Dec 11) nothing committed yet.

## Next
- Read kit, design, reports; write i4.md, i5.md, i7.md.

## Read so far (Dec 11)
- Kit: agent-units, unit-brief template, standing-rules, README card levels, the three own parts, handoff.
- Design: top, Status, 1-13 (5, 6, 8, 9, 10, 11, 12, 13 whole).
- verify-i1b-fix2 Q1 (H1 on phone: own end of hidden alert shows ended; catch-all words), i1b-fix2 OQ3
  (phone's End asks only encounters.chart), verify-ifkeep Q1 (Needs attention card actions Wrap unkeyed).
- if-keep-fix/fix-part.md: files C1 referrals_sheet, C2 problem_screen, C3/C4 focus_ring, C5 sync_engine +
  sync_controller, app_harness exemption; tests summary_screen_test, visit_screen_test, problem_screen_test,
  encounter_screen_test, needs_attention_test, id_card_screen_test, intake_screen_edit_test, app_flow_test,
  focus_ring_test, row_keys_test, sync_controller_test.
- i1b.md phone cards; i1b-fix.md signatures/lines (I4: words with no patient; Got it only); i1b-fix3.
- i2.md field bundle (serverDate, outings, ownBagIds, bags), alerts, home count, visit orders, chart alerts,
  fake reads.

## After the context summary (Dec 11)
- Read i2-fix.md whole (lines for I5: since null/day/hidden, API order; I7: one clock from select now(),
  members A-Z by display name; probe probes-b/rev-b-story.probe.test.ts ALIGN=1).
- Code checked at base: appRefreshers (app_providers.dart 151), presetRefreshers/PresetsRefresher (model
  for inventory_refresher), app_harness.dart refreshers lines 64-81 (coordinator's), PresetStore uses
  store.database, inventory_bundle _v6 (id=1, body_json, downloaded_at ms), clearServerData deletes it;
  PatientServices (patient_providers.dart) members; needs_attention_screen: _opener (patient ->
  /patients/$id whatever phone holds), _NoticeCard (Open the chart / Got it), patient-side Wrap with
  Choose a visit (hasVisitsToChoose) above Send without the visit; refusal_fixes.dart settledByVisit
  (_madeAtVisit = referral, problem, allergy, problem_note), _patientOfRefusal (value patientId or e.patientId);
  sync_labels.dart noticeLabel catch-all 'Something changed after it synced.'; entities.dart entityOrder
  permission _chart, patientVia encounter; local_store notice consts noticeOrderFlagged,
  noticeOrderNotApplied, noticePatientAlertNotApplied, keptOrderFlags, orderFlags(orderId).
- Generated: FieldBundle {bags, outings (List<Outing>), ownBagIds, serverDate}; FieldBundleBag {bagId,
  items, name, state}; FieldBundleItem {inStock, itemId}; getFieldBundle(); listStockAlerts(surface:).

## Second context (Dec 11)
- Re-read 13.1-13.4, 5.1, 5.4-5.6, 6.1-6.4, 8, 9, 10; template; i2.md, if-keep.md; fill-brief path rule
  (backticked path from a root entry must exist at base unless "(new)" follows it).
- Code checked: DialogGate<T>(services, cancel, child) pops with cancel on freeze; confirm/askReason
  take gate:; TestPhone.restart; PresetsRefresher clears only on 403 not_a_member; field-bundle route
  requireAny(encounters.chart, inventory.view) -> 403 'forbidden' + access.denied; NoteTypeList is on
  encounter_screen (no notes yet) and NoteTypesScreen; summary _complete sets _busy first;
  needs_attention: patientSide for orders, second Wrap; _NoticeCard Open/Got it; _patientOf files a
  notice under the phone's record's patient; fake hooks addPreset/addOuting/endOuting/setBagOwner/
  countLine/notCarried; suggestSupplies/bundleLines in lib/presets/supplies.dart; pickLocation's
  teamStockId sentinel needed (bundle has no team stock id).
- Decisions added: change of bag only on own orders (a held void beside an accepted order would take
  the item twice); Orders row in NoteTypeList (both screens); supply screen opened before _busy;
  bundle 403 forbidden/not_a_member clears, other 403 keeps; chosen outing in PatientServices.inventory
  memory; Bags today opens before the day's first order when on none or several outings.
- Next: write i4.md.

## Third context (Dec 11)
- Decisions settled for i4.md: OrderMemory in a Riverpod provider (lock closes the store; memory per
  app run, keyed by person and team); notice words (order_not_applied, patient_alert_not_applied,
  order_flagged by kept flags) and problem sentences as BM-93 defaults; Needs attention actions keyed
  by action + change ID (IF-keep Q1); hidden alert absent like flagHidden (I1b-fix2 Q1, OQ3: CO-18,
  BM-96; no new row); voidOrder imports a visit read's snapshot in one transaction (Referrals.enterInError
  model); fixes modelled on PatientFlags.chooseFlag (flags.dart).
- Examples checked: summary_screen_test, done_when_screens_test (offline), presets_refresher_test,
  refusal_fixes_test, TestPhone.restart (test/sync/phone_harness.dart:109), live_presets_test,
  tab_order_test F4 map (runs.first, runs[3], runs[4]).
- Writing i4.md now.

## Fourth context (Dec 11)
- i4.md committed dd55c4a, gitleaks clean, pushed to claude/p6-wip-plan-p6b. fill-brief lists only
  apps/mobile/lib/push/push_tokens.dart (named "(I3 makes it)"). phi-guard, card-check exit 0.
- Next: i5.md (cards I5-tests X, I5-chart-cache T, I5-alert-store T, I5-banner-strip R,
  I5-alert-sheets R, I5-home R), then i7.md.

## Fifth context (Dec 11)
- Facts for i5.md all checked at base (see the summary's sections 3 and 5): chart cache meta ids,
  importChart, LocalStore hooks/kept, entityPatientAlert, flags.dart reader model, HomeTiles +
  _changed() copy, stock alerts route and generated types, isoDay trap, StatusBanner, patient_screen
  order (badge, flags row, banners).
- Writing i5.md now.
- i5.md committed 3f8fbce and pushed (gitleaks clean). fill-brief missing: given_list.dart and
  features/orders/ (both "(I4 makes it)"). Decisions in it: markers BM-93 (alert_labels.dart), BM-95
  (banner_strip.dart), BM-96 + CO-18 (alert_repository.dart); stock screen in EncountersGate, reader
  on no service; sheets before strip; contrast fills already in ringSurfaces.
- Next: i4.md line 69-70 fix ("reads the lab orders your orders become"), then i7.md.
- Dec 11: i4.md correction committed 5e3aae3 and pushed. i7.md: facts gathered (story steps' testServer/live/screens expects; live-sync.sh chain; phase 5 models done_when_presets_test/done_when_screens_test/live_presets_test; patient-fixtures auditMark/expectAuditClean/logSpy; xmin pattern encounters-done-when.test.ts 456-460; me-counts-stock.test.ts "names no patient, and logs nothing"; healthcare_staff holds inventory.view; demo seed bag owned by resident). Decisions planned: helper apps/mobile/test/orders/done_when_story.dart (new); outbox:1 = the order's change; 'sensitive' pin minus patients.view_sensitive; live registers phones' push tokens only; review/close above the unit line for the coordinator. Writing i7.md next.

## Sixth context (Dec 11, a new run of the job)
- Read the notes, i4.md and i5.md as committed (5e3aae3 head), the kit (agent-units, unit-brief,
  standing-rules, i2.md, handoff). Re-gathering i7.md's facts: design top/Status/10/13, the story
  vectors, phase 5's close, review.md and landing.md, the example tests.

## Seventh context (Dec 11, after a summary)
- Facts for i7.md re-gathered in the sixth context (summary sections 2, 3, 5). Writing i7.md now:
  re-reading i5.md's shape and 13.4's I7 rows for exact words first.

## Eighth context (Dec 11)
- i7.md written to disk (not yet committed). Verified against base: _Network keeps receipts; FakeSyncServer(now:),
  receipts, offline, notCarried; fixtureNow 2026-10-22T15:00Z; me = demoUser().userId (Jordan Lee, attending);
  EncounterRoutes falls through to test server; /v1/me/counts stockAlerts = phone list length (counts.ts:53);
  test server doesn't answer /v1/me/counts; chart.banners is I5's key; tile shown for inventory.manage or count>0.
- Changed: all four register tokens live (story note says each of four before step 1); desk people via
  registerDevice + registerPushToken. Field bundle checked on the recorded answer of GET /v1/inventory/field-bundle.
- Next: fill-brief --paths-at, width check, phi-guard, card-check, commit, gitleaks, push, StructuredOutput.
- Committed i7.md as 95e491a ("Draft I7's brief: the Done when on the phone, the screens and live, and the PHI
  pins"); gitleaks clean (4 commits); pushed to claude/p6-wip-plan-p6b (remote at 95e491a).
- Checks before commit: fill-brief --paths-at lists 10 paths, each named "(I3/I4/I5/I6a/I7-server makes it)";
  width/apostrophe/code-span check clean; phi-guard 0; card-check 0.
- Done: all three briefs (i4 dd55c4a+5e3aae3, i5 3f8fbce, i7 95e491a). Next: StructuredOutput.

# Cold read of I4, I5 and I7's briefs (plan-p6b)

Worktree /home/user/sineobex/.claude/worktrees/plan-p6b, branch p6/plan-p6b, base 0d8f4e5.
Briefs as drafted: i4.md (dd55c4a, 5e3aae3), i5.md (3f8fbce), i7.md (95e491a).

## Progress
- (Dec 11) started the cold read.
- i4.md fixed and committed: 9f505c0 (pushed to claude/p6-wip-plan-p6b). fill-brief lists only
  apps/mobile/lib/push/push_tokens.dart (i4.md:537), named "(I3 makes it)".
- i5.md fixed and committed: eae3b7f (pushed). fill-brief lists only
  apps/mobile/lib/features/orders/given_list.dart (i5.md:417) and apps/mobile/lib/features/orders
  (i5.md:487), both named "(I4 makes it)".
- i4.md follow-up (finding 21, the same rule as finding 9 for a held removal): 327e171 (pushed).
  fill-brief still lists only push_tokens.dart (now i4.md:553, I3).
- i7.md fixed and committed: f240f0e (pushed). fill-brief lists only the ten earlier-unit paths,
  each named with its maker: inventory-done-when.test.ts (i7.md:127, 423, 503, I7-server),
  apps/portal/e2e/inventory.spec.ts (128, 504, I6a), push_tokens.dart (269, I3),
  order_flow.dart (289, I4), push-fixtures.ts (446, 509, I3), alert_labels.dart (463, I5).
- phi-guard (1343 files clean) and card-check (3 cards clean) exit 0 before f240f0e; gitleaks over
  0d8f4e5..HEAD finds no leaks.
- i7.md follow-up (finding 29): 7270365 (pushed). fill-brief on all three briefs lists only the
  earlier units' paths named above (i7's lines now 127, 128, 271, 291, 425, 448, 465, 505, 506,
  511); phi-guard and card-check exit 0 before it; gitleaks over 0d8f4e5..HEAD finds no leaks.
- Done. Number 8 was given to the drafter's open question 3 in an early draft of these notes and
  now sits under "The drafter's open questions", so the findings are 1-7 and 9-29: 28, all fixed.

## Findings

Each: brief; what was wrong; what a builder would have done; the fix (commit).

### i4.md (fixed in 9f505c0)

1. Cards 9 and 10 open each other. Wrong: the Orders screen's bundle tap opens the supply screen,
   which card 10 makes after card 9, and the supply screen's Quick encounter line opens the Orders
   screen. Builder: on card 9, either builds the supply screen early inside card 9's commit or
   leaves a dead tap. Fix: card 9 comes first and its bundle tap pushes
   `/encounters/<id>/supplies` by address; card 10 adds the route and the tap's case to
   orders_screen_test.dart.
2. The flow had no screenless calls. Wrong: I7-phone and I7-live run on a TestPhone (no widget
   tree) and must make Bags today's one-outing choice and place an order as the flow does; the
   brief kept OrderMemory in a provider and dated by todayOf (a WidgetRef), and nothing promised a
   call with plain arguments or named it in the report. Builder: writes the choices inside the
   widgets; I7 then copies the rule into its tests, which no longer test the flow. Fix: card 4's
   "Callable without a screen" (plain arguments: services, OrderMemory, bundle, person, local
   date; OrderMemory a plain class the provider holds), and a report line naming both calls.
   Answers the drafter's open question 5.
3. Given in this visit showed an order twice. Wrong: the list was "the phone's own orders
   (ordersAt) and the visit read's", but the visit read lists an order this phone placed once it
   has synced (read.ts:615), and voidOrder imports the read's order onto the phone. Builder:
   concatenates the two lists; every synced order shows twice on the visit screen. Fix: one row
   per order; the read's row with the phone's waiting or held void drawn on it (as _overServer and
   withWaiting do for phase 4's records), else the phone's; flags from the read, else orderFlags;
   one merge in given_list.dart that both screens call; the Orders screen reads the phone's copy
   (VisitReading.readOnce -> openVisit; VisitView.records defaults to const []), so it lists
   ordersAt alone. Card 11 gains the case.
4. encounter_services.dart under Yours but in no card. Builder: does not know which card's commit
   it goes in, or that OrderRepository is made there. Fix: card 3's files name it ("13.4's row
   leaves it out"), and OrderRepository is made as `orders`, beside `referrals`, with
   `..onChanged = notifyListeners` so a screen reading the visit reads again after an order.
5. A third route in app.dart. Wrong: 13.2 lists I4-bags-screen's and I4-orders-screen's routes
   only; card 10 also adds `/encounters/:id/supplies`. Builder: either skips the route (Complete
   and the Supplies row push it by address and wait for its answer) or adds it unannounced, in the
   shared file I5-home edits next. Fix: card 10 says the route is its own, after the Orders
   screen's and before I5-home's, and the report names it as a departure.
10. PatientServices.inventory's onChanged. Wrong: "made beside the other services with
    `..onChanged = notifyListeners` where it changes"; the refresher writes through a repository
    of its own (as presetRefreshers makes its PresetStore), so an onChanged on the services' copy
    never fires. Builder: wires onChanged and tests a screen that never updates after a pull.
    Fix: no onChanged; screens read the bundle under a ListenableBuilder on the sync controller,
    which notifies after each run of the refreshers (SyncController.refreshNow; syncNow after
    engine.syncAll), as Team setup reads PresetStore.
11. The 403 narrowing had no reason. Wrong: 6.4 says the copy goes "on a 403 from the route"; the
    brief narrowed it to `forbidden` and `not_a_member` without saying why. Builder: clears on any
    403, so a renewed sign-in (reauth_required, mfa_required) or a suspended team drops the copy a
    person needs offline. Fix: the two are the route's own refusals (requireAny's forbidden,
    teamScope's not_a_member); reauth_required, mfa_required, team_suspended and account_disabled
    (services/api/src/auth/context.ts:129-353) keep the copy, as PresetsRefresher keeps its own.
12. plural() and "each". Wrong: the stepper's words were "plural(n, unit), with 'each' left as it
    is"; plural adds an s, so plural(3, 'each') says "eachs". Builder: ships "− 3 eachs +". Fix:
    "each" goes in as its own plural.
13. The existing Needs attention key. Wrong: the new key scheme (attention.<action>.<id>) said
    nothing of the one key the screen has now, `remove.<changeId>`
    (needs_attention_screen.dart:712). Builder: renames it and breaks the existing tests that find
    it, or leaves two schemes without knowing which is meant. Fix: it keeps its name.

### i5.md (fixed in eae3b7f)

9. A held end could stay "End sent for review" for good. Wrong: End alert came back when a notice
   of the alert beyond the count kept at the hold arrived, but notApplied
   (services/api/src/sync/review.ts:686-712; the test server's _notApplied mirrors it) writes no
   second notice of a record while one is unread. A person who ends again before reading the
   first notice (likely, as the phone's permissions are stale until the session refreshes, the
   cause of the hold) gets no notice for the second refusal. Builder: follows the count rule; the
   second end shows "End sent for review" forever. Fix: End alert withheld while the phone holds
   an unread patient_alert_not_applied of the alert (notices(unreadOnly: true)); Got it gives it
   back, and the server tells of an end held after that read ("A change held after they read the
   last one is told of again"). The one window left (the read reaches the server at the notices'
   next refresh, at most two minutes after a sync) goes in the report as a limit. Card 1 gains
   the case.
14. A notice read on another phone never reached this one. Wrong: ServerNotices.sync
   (patient_providers.dart:325) skips a server notice already read elsewhere, but this notice is
   the one thing that settles a held add ("Sent for review") or a held end. Builder: nothing in
   the brief pointed at it; both states stick once the person reads the notice on another phone
   first. Fix: keep patient_alert_not_applied when read elsewhere, stored read, on the line that
   keeps noticeSignoffNotApplied (D104, the same reason), with a case modelled on
   store_encounters_test.dart's "a held sign-off's notice read already ... still settles it here".
   patient_providers.dart (I5's already) now names the change under Yours.
15. end's StateError escaped the profile's _run. Wrong: "end throws StateError for an alert read
   doesn't show active", while the strip runs end through _run (patient_screen.dart:115), which
   catches only LocalValidationError and ChartingPaused; a sync during the reason dialog (another
   person ended it, it went hidden) makes that throw. Builder: an unhandled exception on End
   alert. Fix: end throws LocalValidationError (problem not_active, a BM-93 sentence) for an alert
   read doesn't show with mayEnd; StateError only for an ID the phone holds no alert under.
   flag_sheet.dart is why PatientFlags can throw StateError: its dialog catches it.
16. The stock alerts reader said nothing of a refusal. Wrong: read() "gives null without signal",
   and the screen "says a refusal as the queue says one", but the queue's refusals come as
   EncounterRequestFailed from EncounterApi._ask, which is private; homeTiles (the model named)
   turns every failure into null. Builder: copies homeTiles, so a 403 (not_a_member,
   team_suspended) says "Connect to see these." to a connected person, or lets ApiException
   escape. Fix: other failures throw EncounterRequestFailed in _ask's words (refusals naming
   not_a_member as the co-sign queue's do), through a public static beside _ask in
   encounter_api.dart (a file I5 owns; card 3 now names it), so _ask's callers stay as they are.
17. A false date claim. Wrong: "DateTime.parse(day).toLocal() would show the day before west of
   UTC". DateTime.parse of a date alone gives local midnight (checked with dart under
   TZ=America/Los_Angeles: toLocal() leaves 2026-03-04 on its day); a parse with Z or
   DateTime.utc gives the day before. Builder: avoids a harmless call and is not warned of the
   real pitfall. Fix: the sentence names the real one.
18. The test server's doc comment was quoted with a curly apostrophe (fake_server.dart:190 has
   a straight one), so a builder searching for it finds nothing. Fix: quoted as code, with the
   fold among the rules it lists.
19. NewAlert had no owner or shape. Fix: I5's, in alert_repository.dart: the kind, the text and
   whether it is marked.
20. Given in this visit: the paragraph assumed a double row I4 might leave and named no test
   file; I4's brief (9f505c0) now draws one row per order. Fix: the case goes in
   visit_screen_test.dart (added under Yours); the fallback edit of given_list.dart stays, in a
   commit naming I4.

### i4.md follow-up (fixed in 327e171)

21. A held removal's "Sent for review" had no end. Wrong: "the row says "Sent for review" until
   it is decided", with nothing on how the phone learns the decision. The flags' pattern (held
   while no notice of the record exists) would leave a taken removal "Sent for review" on the
   visit screen (the read's row drew the phone's held void on it), show a second removal as
   refused at once, and, with the fold of finding 9, never tell of a second removal refused
   before the first notice was read. Fix: taken once a visit read lists the order voided; not
   applied once a notice comes beyond the count kept at the hold (an OrderRepository receipt
   hook); Remove withheld while a notice of the order is unread; the notice kept when read
   elsewhere (D104). Limits for the report: a taken removal on the Orders screen, which reads
   no visit; and the read not yet on the server.

### i7.md (fixed in f240f0e)

6. Card 1 asserted steps[5].expect.api (the dispense movement of -3 on the outing) in the
   test-server place, against the brief's own rule that a place asserts only its own expects; the
   story's step 5 testServer expects only the receipt and the ledger. Builder: asserts the movement
   twice, or reads `movements` for a rule I7-server owns. Fix: step 5 on the test server is the
   receipt `accepted` and the bag at -2 (`balanceOf`); the movement, the alert and its event are
   api's, left with a comment.
7. The recording sender's file: 13.4's I3-sender row puts it in api/push/sender.ts and 7's "Push:
   built now" in harness.ts; I3's drafted brief keeps it in services/api/test/push-fixtures.ts,
   wired into harness.ts as h.push. I7 followed I3 without saying so. Builder: looks for it in
   sender.ts, finds nothing, and writes one. Fix: the I3 bullet names all three, says the brief
   follows I3's and why (the shared file changes only to wire it in), and that I3's report holds.
22. Cards 1 and 3 placed the order "as the flow places it" and chose the outing "by the name I4
   gave it", but named no call; a TestPhone has no widget tree. I4's card 4 (finding 2) now
   promises two screenless calls. Builder: copies the one-outing rule and pickLocation's choice
   into the test, which then tests itself. Fix: cards 1 and 3 and the I4 bullet name the two calls
   (Bags today's choice, an item's order) with their arguments (services, an OrderMemory the test
   makes, the bundle, the person, the date), by the names I4's report gives.
23. Card 3 sent "each request as the story writes it", but every act route requires an id (ActId,
   D115: counts.ts, restock.ts receipt and restock, outings.ts create and end) and no story body
   carries one; step 1's bag request has no body at all. Builder: every desk call answers 422 and
   step 1 never runs, or a fixed id makes a second run write nothing. Fix: a new UUID per act per
   run (const Uuid().v4(), as platform_presets.dart makes its IDs), as the story's note asks; the
   bag as {body, reason} from the story's bag, as live_presets_test.dart adds a preset, its
   answer's id the bag.
24. The lead's platform: every TestPhone's engine registers as android (phone_harness.dart), the
   story has the lead on ios, and I3's call sends the phone's own platform. The brief also said
   nothing of how the desk people register a device (RegisterDevice needs a 32-byte publicKey).
   Builder: forces ios through a second registration, or stalls on the key. Fix: each phone's
   token goes with phone.engine.api, phone.device.deviceId(team) and phone.engine.platform; the
   difference goes in the report (nothing asserted turns on a platform: empty sender, no expect
   names one); the desk people register a device of the story's platform with a new device ID and
   32 made-up bytes, unpadded base64url. Answers the drafter's open question 4.
25. The clock: the story's note says step 1's count is dated before the order, and the brief did
   not say why or how. A count dated after a dispense absorbs it (absorbs, rules.ts:76, fake
   4672): a count_absorbed row, the bag left at 1, no alert. countLine's at defaults to the
   server's now, which one fixed clock makes equal to the order's time, so the walk would pass
   only by the comparison's strictness. Builder: leaves the default, or moves the clock the wrong
   way and sees no alert. Fix: "The clock" gives the reason and dates countLine an hour before the
   fixed time; live, the order follows the count on the real clock. It also passes the flow the
   date step 2 named, so a run across UTC midnight still finds the outing (the field bundle lists
   the day either side, field-bundle.ts:67).
26. The log check's message: a builder's natural grep prints the matching line, which holds the
   leaked word, against the brief's rule that a failure names a step and a key, never a name; and
   a failed chain then runs `tail -n 200` of the same log. Fix: the check names a word by its
   place in neverLogged and a line by its number, runs whatever the chain's status, and on a hit
   skips the tail. The brief now says why a hit is a leak: the logger writes only allowlisted
   fields and route patterns (log.ts ALLOWED_KEYS; app.ts c.req.routePath), and no earlier live
   test or its story (done-when, encounters-done-when, presets-done-when) uses the four words.
   Answers the drafter's open question 1: keep the check.
27. The read list put register, push, visitOf, itemBody and numbersIn in the group "phase 6: a
   phone's stock alerts"; they are declared in main() above the first phase 6 group
   (fake_reads_test.dart 1932-2026) and shared by all of them, with change and orderOf beside
   them. Builder: searches the group and finds none. Fix: the line says where they are.
28. The whole-suites list ran the tools' tests "since tools/live-sync.sh changed", but no tools
   test reads live-sync.sh; the check that does is shellcheck, which CI (ci.yml 413) and
   ci-local.sh run over every script. Builder: passes every listed check and turns CI red. Fix:
   `git ls-files '*.sh' | xargs shellcheck` added, and the tools' tests kept on CLAUDE.md's rule
   (a change under tools/).

### i7.md follow-up (fixed in 7270365)

29. Card 2's step 8 case scripts GET /v1/me/counts through EncounterRoutes.on, its count "the
   number of alerts the test server's phone surface lists", but the answer's type is
   `Object? Function(Object? body)` and FakeSyncServer.handle is async (fake_server.dart:873).
   Builder: takes the answer to be synchronous and writes the count as a number, the thing the
   sentence forbids. A probe (scratchpad/plan/dartprobe/probe.dart) shows an async answer is
   awaited by EncounterRoutes.send's `return answer(body)`. Fix: the brief says the answer may be
   async and ask h.server.handle with the query {'surface': 'phone'} at each read.

## The drafter's open questions

1. The API-log check in tools/live-sync.sh: keep it (finding 26). The logger writes only its
   allowlisted fields and route patterns, and no earlier live test uses the story's neverLogged
   words, so a hit is a leak, never a legitimate line. Its message now names no word.
2. I7-server's brief is not written, so how it reads the story and sets its clock is not known.
   I7's brief already asks the builder to read I7-server's walk and to say in its report where it
   reads a step otherwise; the coordinator re-reads I7's brief against I7-server's once both exist.
   Open.
3. recipientCount: I3's drafted brief (plan-p6a, 3757c4a) adds recipientCount on
   inventory.alert_opened only; alert_closed is unchanged, where design 9 lists it on both. I7's
   scan does not depend on it. Open for I3's brief (outside p6b): it already reports 9's line on
   the close as stale.
4. Do the desk people register devices and push tokens live: yes, as the story's note has all four
   registered before step 1 (finding 24 says how, with a made-up 32-byte key).
5. Answered by finding 2: I4's report now names Bags today's choice and the order call.

# Verification of IF-keep (phase 6, wave 3)

Head `035df99f694b26b4906b3da4252a97a60f9cf0c0`, base `e4b9c56c6d7cf6c3027dcad124001d6f0446a370` (28 commits).
Worktrees (removed at the end): `/home/user/sineobex/.claude/worktrees/p6-ifkeep-ver` (head),
`/home/user/sineobex/.claude/worktrees/p6-ifkeep-ver-base` (base).

Everything below is under `<scratch>/p6/verify-ifkeep/`:

- `probes/zz_verify_step1_test.dart`: step 1 (Save PIN, sign-in Continue, Unlock, Add problem, summary Save & Close
  and Add referral with a sync), Day / 200% text / 320 px, plus the person's own status move. Output:
  `probes/step1-head.log`, `probes/step1-base.log`.
- `probes/zz_verify_more_test.dart`: Referrals sheet adds (REF), typed Details and a sync (REF2), Unlock with a
  wrong PIN (BUSY), Still has this? refused (ROUTE, Day and 200%), a real modal bottom sheet with a line in above
  and below the focused button (COLUMN). Output: `probes/more-head.log`, `probes/more-head-ref2.log`,
  `probes/more-base.log`.
- `walks/`: step 3 runs (`run5.sh`, logs, `walkdiff-run1..5.txt`).
- `bites/`: step 4 mutations (`run.sh`, `results.txt`, `M1..M7*.log`).
- `audit/`: step 2 scans (`lists2.py` and `lists2-head.txt` for lists, `columns2.py` and `columns2-head.txt`
  for Columns, Wraps and Rows, `fors.py`/`fors-head.txt`, `testdiff.txt`).
- `step7/`: the ring, round, order and row-key suites at head (`results.txt`, logs).

## Findings

### F1 (major): the unit's report stops at 56ade3f and misstates the addendum row

`<scratch>/p6/reports/if-keep.md`
ends with its "Continued (Dec 9)" section at 56ade3f. It has no step-2 audit table of the lists, no busy-audit
table of the `_busy ? null` sites, no bites table, no step statuses, and nothing on the 22 later commits
(2ceb6f8 .. 035df99, the check itself among them: 37cda52, 642e8d2). The drafts exist
(`scratchpad/p6/if-keep/audit/*-final.txt`, `bites-table-final.md`, `co/walks-final.out`, `final-runs.out`)
but never reached the report. Seven test comments and one commit send the reader to the report for what is not
in it: "The unit's report has the probe" at `apps/mobile/test/features/encounters/encounter_screen_test.dart:235`,
`visit_screen_test.dart:328`, `needs_attention_test.dart:523`, `patients/problem_screen_test.dart:176`,
`patients/id_card_screen_test.dart:112`, `patients/intake_screen_edit_test.dart:92`; "the unit's report has where
it goes" at `patients/problem_screen_test.dart:106` and in commit 61f931f. The step-1 table's addendum row
(report line 43) says the base lost the focus because "the button turned busy and gave up the focus before the
refusal came back" in "a frame drawn between press and refusal"; commit 7037c79 says the opposite, and the code
agrees with the commit: the empty check refuses before its first wait, so no frame draws the button busy, and
the focus was lost to the line's place.

Fix: write the missing sections from the drafts (lists audit, busy audit, bites table, step statuses, the 200%
probes the tests cite, where the focus goes after the person's own status move), and correct the addendum row.

### F2 (major): at 200% text a kept control pushed past what the list lays out keeps the focus unseen, with no TalkBack node

When the line that goes in above is tall (200% text), the keyed row moves past the list's laid-out range;
`SliverMultiBoxAdaptorElement.performRebuild` clears a moved row's layout offset, and the ring brings back only
a control with a place. The focus stays on the right control, but it is drawn nowhere (Rect NaN), no ring
shows, and its TalkBack node is gone until the person scrolls to it.

- Sign-in, Continue with nothing typed, from the keyboard (`apps/mobile/lib/features/sign_in/sign_in_screens.dart:93`
  in `AuthScaffold`'s list, `apps/mobile/lib/design/widgets/form_bits.dart:24`): `probes/step1-head.log`,
  "SIGNIN Continue (day, 200% text): ... same node: true; on the control: true; NOT ringed (... InkWell
  "Continue" at Rect.fromLTRB(NaN, NaN, NaN, NaN) ...); ... node 20 now: (gone)". The unit's own case leaves
  200% out (`apps/mobile/test/features/app_flow_test.dart:169`).
- Problem screen, Still has this? refused with the clock found wrong (`apps/mobile/lib/features/patients/problem_screen.dart:274`):
  `probes/more-head.log`, "ROUTE Still has this? (day, 200% text): same node: true; on it: false; NOT ringed
  (... Rect.fromLTRB(NaN, NaN, NaN, NaN) ...); TalkBack before 142 after (none)". In Day the same case is sound
  (158 -> 158, ringed).
- The unit's tests skip the ring check at 200% for the same reason on Entered in error
  (`problem_screen_test.dart:219`, `placed: false`), Still has this? (`:208`), Add another note type
  (`encounter_screen_test.dart:235`), Open the note (`needs_attention_test.dart:523`), Add or remove notes
  (`visit_screen_test.dart:328`), Make the new card (`id_card_screen_test.dart:112`) and Keep street name
  (`intake_screen_edit_test.dart:92`, the row growing round its button).

Base lost the focus to another control on these paths; head keeps it on the right one but unseen, which fails
step 1 at 200% and the fifth ring round's route list ("ringed whole, Day and 200%").

Fix: when the focused control's row has no layout offset after a rebuild (moved by its key past the laid-out
range), have the ring scroll the list toward it (for example `ensureVisible` on the nearest laid-out row above
it, again on the next frame within the ring's existing bound) until the row has a place, then ring it; or put
each come-and-go line in the same list row as the control under it, so that row never moves and R1's "what lies
above it changes" keeps it in sight. Then drop the 200% skips (`placed: false`, `run.scale > 1` returns, the
app_flow exclusion).

### F3 (major): the Referrals sheet's Add referral form is left unkeyed after come-and-go lines: a second add loses the focus, a sync erases typed Details

`apps/mobile/lib/features/encounters/referrals_sheet.dart:222` (`_AddReferral`, in the list at `:200`) sits below
the said line and the referral lines, unkeyed on purpose (the comment at the row, and the check's `_leftUnkeyed`
exemption). Each line that goes in above builds the form anew, with its own Details controller.

- From the keyboard, Add referral with one or more referrals listed: the new line goes in above, the form is
  rebuilt, the focus falls to the sheet's scope, not ringed. `probes/more-head.log`: "REF add 1: ... same focus
  node: true; ... ringed", "REF add 2: referrals 2; same focus node: false; on Add referral: false; focus:
  _FocusScopeWithExternalFocusNode ...; NOT ringed", the same for add 3. The unit's VX-1 case passes only from
  zero referrals, where "No referrals" is swapped for the first line and nothing moves.
- Details typed, then a sync brings another phone's referral in above: `probes/more-head-ref2.log`, "before:
  focus Focus [field: Details] ""; details hold: "Demo: typed before the sync"", "after: lines 2; same focus
  node: false; ...; details hold: """. What was typed is gone, and the focus with it.
- By the code, the same happens when a said line goes in at the top (Entered in error on another line) while
  Details hold text.

Same at base (`probes/more-base.log`). Fix: keep the form's index fixed: put the said line and the referral lines
(or "No referrals") in one keyed list row (a Column), so `_AddReferral` never moves; then key it and drop the
`_leftUnkeyed` exemption. Add cases: a keyboard add with one referral listed, and a sync bringing a referral while
Details hold text.

### F4 (minor): the check's exemption also covers the Add referral sheet, where its reason doesn't hold

`_leftUnkeyed` in `apps/mobile/test/helpers/app_harness.dart:228` matches `_AddReferral in
lib/features/encounters/referrals_sheet.dart`, which is every list made in that file, including `showAddReferral`'s
(`referrals_sheet.dart:58`), whose form is the list's only row. Its stated reason (lines added or marked above the
form) is the Referrals sheet's alone. Bite M6, `addReferral.form` removed: note_screen_actions_test "Add referral
from a note: a date, today by default, and the details (day)" still passes with the sheet open under
`expectScreenOk` (`bites/M6-addreferral-form-key.log`), so a line later added above that form would go unseen by
the check. Fix: narrow the exemption to the Referrals sheet's list (its owner's State type or creation line), or
fix F3 and delete it.

### F5 (minor, also at base): after the person's own status move from the keyboard the focus goes to Back, and a second Enter leaves the screen

Problem screen, Move to Ongoing from the keyboard: the row becomes the current status (no Tab stop) and the
focus goes to the app bar's Back, ringed; a second Enter leaves the problem screen. `probes/step1-head.log`:
"OWNMOVE before: InkWell " / Move to Ongoing"; after: InkWell ""; in the app bar: true; ...", "OWNMOVE second
Enter: ... problem screen still shown: 0". Base does the same (`probes/step1-base.log`); head keeps TalkBack's
node on the row (148, "Ongoing, current status"). Commit 61f931f and `problem_screen_test.dart:106` leave where it
should go to the report, which doesn't say (F1). Fix: after an own move, send the focus to the next move's button
for the new status (or a non-Tab focus target at the status), with a keyboard case; record the choice.

## Questions

- Needs attention card actions (`apps/mobile/lib/features/sync/needs_attention_screen.dart:686-768`): unkeyed
  FilledButtons in a Wrap, where one coming in above another (for example Make a new card, `card && s.mayEdit`,
  above Attach to another patient) would hand the focused button's element to it, so Enter would do the other
  action. Tried: read every condition; they follow the rejection's kind, and the ones a sync can flip
  (`hasVisitsToChoose`, `flagChoices`) put a FilledButton above OutlinedButtons, which bottom matching keeps. Not
  shown reachable. Key them by action anyway?
- Busy frames: no check was moved before a busy flag (the diff has none). The refusals only the write can give
  (field review Save choice after `decideFieldReview`, New patient's `_saveError` after `_check`, summary Complete
  after `openComplete`, Unlock's wrong PIN after `unlockWithPin`) draw a busy frame on a phone, which takes the
  focus off the disabled button before the refusal. In tests the fakes answer without such a frame: Unlock with a
  wrong PIN keeps the focus on Unlock at head (`probes/more-head.log`, BUSY). Where the focus lands on a phone was
  not probed (it needs a delayed fake); the report has no busy table to say.
- The check covers built rows of sliver lists only, at the moments a test calls `expectGuidelines`. Columns, Wraps
  and Rows (top and bottom matching, then keys) aren't checked; my Column scan (`audit/columns2-head.txt`) found
  status chips (no stops), fixed sets (risk level dialog, timeline filter chips), bottom-matched buttons (field
  review's Save choice) and the F2/Q1 cases, nothing else. Should a same-type unkeyed sibling above a control in a
  Column get a check?

## Sound

- Step 3, walks: w2fix-r2's Tab-order walk (`verify_r_order_test.dart`) five times at base and head; keys stripped
  from the lines, `walkdiff.py` gives 90 of 90 walks SAME base vs head in every run, head's ORDER lines identical
  across runs (`walks/walkdiff-run1.txt` .. `walkdiff-run5.txt`).
- Step 3, semantics: `verify_r_semantics_test.dart` (164 lines) and `verify_r3_semantics_test.dart` (291 lines)
  identical base vs head in all five runs and across runs; r3's two 200% cases fail at base and head alike on its
  own `ensureVisible` (`Bad state: No element`, line 89), not the unit's doing.
- Step 3, keys: on the list's own child (the check's messages name the row widget at the list level), unique, no
  GlobalKey added (diff), record rows keyed by record ID (visit notes, timeline visits and referrals, referral lines,
  queue rows, street names by view id, patient picker and duplicate candidates).
- Step 1 at head: Save PIN, Unlock, Add problem, summary Save & Close (a sync's notice) and summary Add referral (a
  sync) keep the same focus node, ringed, the same TalkBack node and label in Day, 200% text and 320 px; sign-in
  Continue in Day and 320 px. Base loses the focus on every one (`probes/step1-base.log`).
- Unlock with a wrong PIN from the keyboard keeps the focus on Unlock at head (base: the PIN field).
- Still has this? refused, Day: same node, ringed, TalkBack 158 -> 158 (base: another node, 159 -> 190).
- Step 5: a real modal bottom sheet with a line going in above and another below the focused middle button at once:
  unkeyed loses the focus, keyed keeps it, at base and head (`probes/more-*.log`, COLUMN); the both-ends mechanism
  the unit's test claims holds. No app sheet or dialog was found with a control between two changes.
- Step 4, the check: M1 (its call out of `expectGuidelines`) and M2 (made a no-op) fail `row_keys_test.dart`
  (1 and 6 cases); M3 Unlock, M4 Add problem, M5 Save & Close keys removed each fail their screen's test naming the
  stop, its row widget with file and line, and the list; M7 (Needs attention's `findItemIndexCallback` removed)
  fails with "the list has no index callback to find a row by its key" (`bites/results.txt`).
- Step 4, the Flutter-lists rule (a list counts only when an app-made widget lies between it and the stop) leaves
  out the date picker's grids, dropdown menus and Autocomplete's options and can't leave out an app list, whose
  rows are app-made.
- Step 2, lists: every `ListView(children:)`, `SliverList.list`, `AuthScaffold` children and section-method spread in
  `apps/mobile/lib` (`audit/lists2-head.txt` and the AuthScaffold and intake section listings): no control after
  come-and-go content is left unkeyed except the Referrals sheet's form (F3); the one builder list (Needs attention's
  `ListView.separated`) has its index callback, returning the item index as `separated` expects.
- Step 6 on keyed rows holds by construction (state rides with the key; COLUMN keyed case); the one real failure is
  the unkeyed form (F3).
- Step 7: `focus_ring_test.dart` (130), `tab_round_test.dart` (16), `tab_order_test.dart` (173, Home now included at
  200%) and `row_keys_test.dart` (14) pass at head (`step7/results.txt`).
- Step 9: outside the unit's new cases the test diff only removes tab_order_test's Home-at-200% skip, wraps
  `pumpField`'s synthetic page child in a `KeyedSubtree`, and edits the check's doc comment; no existing assertion
  changed (`audit/testdiff.txt`).
- Step 9', Home tiles: `_TilesState` keeps alive with `super.build`; tiles keyed by what they open; the server is
  asked at start, after a sync ends and when Home is current again; `ObjectKey(services)` (from before) restarts the
  state on new services; a frozen store or paused charting shows none. The unit's 200% scroll-away-and-back case
  (asks unchanged) and the Notes-to-finish-above case pass at head.
- No behaviour change beyond keys: the lib diff is keys, `super.key` parameters, one index callback, the tiles'
  keep-alive and comments; no check moved before a busy flag.

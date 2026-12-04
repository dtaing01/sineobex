# Verify R5: w2fix-r5 (V4-1 to V4-4, Q1) at c509508

Worktrees (mine, detached; both removed when done):
- head: /home/user/sineobex/.claude/worktrees/p6-w2-ver-r5 at c5095089b0e98b757041951a53f286b8a06fea53
- base: /home/user/sineobex/.claude/worktrees/p6-w2-ver-r5-base at 37b24655a90eac083c896b92b395ec79357d925a

Probes: <scratch>/p6/verify-r5/probes/
Work logs: <scratch>/p6/verify-r5/work/

Status: done. Findings F1 to F5 (F4 a blocker, pre-existing; the rest minor), limits L1 to L3, questions Q1 to Q3; all eight checks run.

## Findings

### F1 (minor). The ring's look throws for a focused control its list keeps but no longer lays out

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:655-665` (`_placeOf` hands any attached, sized
  box to `_roomOf`) and `:595` (`_roomOf` calls `list.getOffsetToReveal`), reached from the post-frame
  look (`_watch` 840-846 -> `_keep` 892). Flutter's `RenderViewportBase.getOffsetToReveal` reads
  `parent.childScrollOffset(child)!` (`viewport.dart:1098`), which is null for a row the lazy list keeps
  alive (the focus keeps its element) but has not laid out since its index moved.
- Failure: the summary screen (Day, 100% text, a visit whose needs changed so Complete is refused): Tab
  to Complete (724..772 on the 844 px screen), turn the phone to landscape (Complete now lies past what
  the 390 px tall list lays out), press Enter. The line saying why goes in above Complete and the next
  look throws `_TypeError: Null check operator used on a null value (during a scheduler callback)`. The
  same on the correction sheet with Record that it was declined. Flutter's scheduler catches it and the
  app's `FlutterError.onError` (`lib/security/error_redaction.dart:10`) sends a crash report (the type
  only, no patient detail); the look's remaining steps don't run, so the ring stops looking until
  something repaints it (the next focus move). Nothing is brought back either way (the turned place is
  the report's own turning limit), so what a person sees is unchanged; the defect is the throw, once per
  line said while the condition holds. With rows keyed, as the focus-keeping sweep (IF-keep) will key
  them, any list does it: a keyed row past the turned list's foot and two lines above it, or Enter on it
  saying why above it, or (no turn) 700 px going in above it and then two lines. Lines below the row:
  no throw. Same at the base 37b2465 (it came with R1 in w2fix-r4; this round didn't touch `_placeOf`'s
  start); the report's limits saw the stale offset and the NaN rect but not the throw.
- Probes: `probes/verify_r5_turnscreens_test.dart` (the summary and the correction sheet; output
  `probes/verify_r5_turnscreens-head.log`: "TURNED summary Complete: 724.0..772.0 -> not laid out;
  errors 1 [_TypeError: Null check operator used on a null value (during a scheduler callback)]", and
  "TURNED sheet Record that it was declined: ... errors 1 [...]"; `-base.log` the same) and
  `probes/verify_r5_turnthrow_test.dart` (keyed rows: fails 3 of 4 at head and base, "Expected: empty
  Actual: [_TypeError: Null check operator used on a null value ...]",
  `probes/verify_r5_turnthrow-head.log`, `-base.log`).
- Fix: in `_placeOf`, after `_listAround`, give no place to a control its list does not paint now (walk
  from the box to the list and return null when a parent's `paintsChild(child)` is false: the walk
  `_ring` already does). Tried (`probes/turnthrow-fix-try.diff`, 4 lines): both probes pass with no
  error (`probes/verify_r5_turnthrow-fixtry.log` 4 of 4, `probes/verify_r5_turnscreens-fixtry.log` no
  error); `focus_ring_test.dart` 113 of 113, `correction_sheet_test.dart` 57 of 57 and
  `summary_screen_test.dart` 28 of 28 pass with it (`probes/fixtry-*.log`). It also takes out the
  report's useless 56 px scroll for a row pushed past the cache room (its limit 1: the unit's
  `w2fix-r5/probes/r5_limits_test.dart` prints "cache 600: offset 64.0 -> 64.0" with it, "64.0 -> 120.0"
  without; `probes/r5_limits-fixtry.log`, `-head.log`; the other six lines the same). A regression test:
  the turnthrow probe's first case in `focus_ring_test.dart`'s R1 group, failing on the exception.

### F2 (minor). "Nothing above it pushes" a control a pinned header holds: false, and such a control is no longer brought back

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:680-686` (`_placeOf`'s `lead`, with the comment
  "Infinite for a control a pinned header holds, which nothing above it pushes") and `:902` (`_keep`
  returns on a lead that isn't finite).
- Failure: a pinned header with content above it in the same scroll view (the Patients tab's shape:
  `_IndexStatus` above the `PinnedHeaderSliver` that holds the search box, `patients_screen.dart:560-600`),
  the list at its top so the header is not yet pinned, the keyboard on a button in the header (76..124).
  Thirty lines go in above the header: the button is pushed to 1396..1444, off the 844 px screen, and
  nothing brings it back (offset stays 0). The base 37b2465 brought it back (0 -> 604, 792..840, ringed
  whole). Content above an unpinned header does push it, so the comment is wrong, and the departure is
  this round's (V4-1's leading offset). No screen reaches it today: the Patients tab's only controls in
  its header are the search box and its Clear button, and the status above them would have to grow by
  some 700 px. Limit L3 is the same rule's other side (a pinned header growing over a list).
- Probe: `probes/verify_r5_lead_test.dart` L5c, output `probes/verify_r5_lead5-head.log` ("thirty lines
  above the header: offset 0.0 ... NOT RINGED WHOLE (... at Rect.fromLTRB(12.1, 1396.0, 377.9, 1444.0)")
  and `-base.log` ("offset 604.0, header button 792.0..840.0; RINGED WHOLE").
- Fix: say what is true in the comment (Flutter gives a control in a pinned sliver no leading offset, so
  the rule leaves it alone, though content above the header pushes it while the header isn't pinned),
  and add L3 and this case to the unit's limits. Keeping the base's behaviour would need a lead of the
  ring's own for such a control (where its header starts in the content, the sliver's
  `constraints.precedingScrollExtent`, plus its place in the header): not tried.

### F3 (minor). A control pushed the same way after every bring-back is chased every frame, forever

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:897-906` (`_keep`: a run goes on while each
  push is the run's way; nothing bounds it) and `:935-950` (`_bringBack` asks the next frame itself, so
  `_watch`'s `_misses` count, which only runs when no frame is asked, never stops a run). The comments at
  `:939-940` ("a control that never settles still stops the ring asking for frames") and `:882` (a
  place that never settles "is chased one way at most") and the R1 test name at
  `focus_ring_test.dart:2253` ("a control in a scroll view whose place never settles does not keep the
  app drawing frames") hold only for a place that flips between two ways (`_Jumpy`).
- Failure: a box above the focused row that grows as the list scrolls on, by as much (what lies above
  the control answering the list's own offset). One line goes in above row 15: the bring-back scrolls
  44 px, the box grows 44 px, the row is pushed 44 px the same way, and so on: 180 frames asked of 180
  over three seconds, the list at 7940 and still going (64 -> 108 -> 152 -> ...), the box 7876 px. No
  ring: 2 frames, nothing scrolls. The base 37b2465 stopped after one bring-back (3 frames asked, 108),
  because it kept the cut place; V4-4's run is what follows it. This is check 5's "one of your own" for a
  control that never settles, and R1's "never draw a frame of its own when nothing moves" (here only the
  ring moves it). No screen has content above a control that grows with the list's offset today, so no
  person meets it yet.
- Probe: `probes/verify_r5_run_test.dart` R3, output `probes/verify_r5_run-head.log` ("over three
  seconds 180 frames asked of 180; offsets [64, 108, 152, 196, 240, 284, 328, 372] ... 7940; the box
  7876 px") and `-base.log` ("3 frames asked of 180 ... 108; the box 44 px").
- Fix: bound a run: count the bring-backs of a run and end it after a second's worth (60), which no
  section growing in needs (the 300 ms growth takes about 19). Tried (`probes/run-cap-try.diff`, 8
  lines: `_run` counted in `_keep`, reset when a look is not part of a run): R3 stops after 62 frames
  (`probes/verify_r5_run-captry.log`), `focus_ring_test.dart` 113 of 113
  (`probes/captry-focus_ring_test.log`), verify-r4's follow 3 of 3 and two-frames 2 of 2
  (`probes/verify_r4_follow-captry.log`, `-twoframes-captry.log`). Or reword the three claims to say a
  run in one way is not bounded. A regression test: R3 in the R1 group, asking that frames stop.

### F4 (blocker; pre-existing, the same at the base). On the patient chart at 320 px or at 200% text, Tab and Shift+Tab stop at the first stops: every press throws

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:160-176` (`_Traversal`, the policy of the ring's
  root group, `:115`, and of every scroll view's group, `_ScrollStops` `:497-505`: it sorts every control
  of its group in reading order, which reads each one's rect) and `:451-466` (`_peek`), reached from Tab
  and Shift+Tab (`_Next.invoke` `:139` -> `next` `:172` -> `_move` `:185` -> `_buildLists` `:371` ->
  `_peek` `:461`, then `_step`'s own sort). With `lib/features/encounters/timeline_section.dart:60,93`
  (`TimelineSection` keeps itself alive, `wantKeepAlive => true`; its filter chips `:208-223` come with
  its read), row 17 of the chart's list (`lib/features/patients/patient_screen.dart:659`).
- Failure: at 320 px wide (100%, 150% and 200% text tried) or at 200% text on the 390 px phone, open the
  demo patient's chart and Tab: the first stop, Change flags, then nothing more. Every further Tab and
  Shift+Tab raises `'hasSize': RenderBox was not laid out: RenderSemanticsAnnotations ... NEEDS-LAYOUT`
  from `_ReadingOrderSortData` under `_Traversal._peek` and the focus stays on Change flags (38 of 40
  presses at 320 px and 100%, and at 390 px and 200%); at 320 px and 200% it stays on the first stop (39
  of 40). In a release build `RenderBox.size` throws a `StateError` there instead (flutter's
  `box.dart:2303`): the key does nothing, and Flutter reports the error through the app's handler, as
  F1's. The boxes are the timeline's seven filter chips (Clinical to Wound): row 17 is kept alive, not
  painted, and outside the rows the list lays out (0..14 at 320 px, 0..7 at 390 px and 200%); the chips
  in it have never been laid out (their row was laid out before they came). Reading order has no place
  for a box never laid out. At 390 px and 100% the row lies within what the list lays out and the round
  is whole: 19 stops, then round to the first. So a keyboard user can't reach Encounter, Referral, the
  problems, the timeline, the allergies, the street names or the ID card on the app's main screen, nor
  go back: a keyboard trap. The same at the base 37b2465 (not this round's change). Neither w2fix-r2's
  Tab-order walk nor `tab_order_test.dart` opens the chart, so no walk met it; the Change flags probe of
  check 6 did (its 320 px case can't Tab to Change flags).
- Probes: `probes/verify_r5_charttab_test.dart`, output `probes/charttab-head.log` and `-base.log`
  ("never laid out: FocusNode InkWell "Clinical" ... | ... "Wound""; "Tab: ... Failed assertion: line
  2251 pos 12: 'hasSize': RenderBox was not laid out ... ring frames: ... _Traversal._peek
  (focus_ring.dart:461:22) ; _Traversal._buildLists (:371:18) ; _Traversal._move (:185:9) ;
  _Traversal.next (:172:39) ; _Next.invoke (:139:49); focus after InkWell "Change flags""; the same for
  Shift+Tab) and `probes/charttab-head2.log` ("[row 17 of the list: keptAlive true, painted false, laid
  out true; the list lays out rows 0..14]"); `probes/verify_r5_chartwalk_test.dart`, output
  `probes/chartwalk-head.log`, `-base.log` (40 presses at four sizes: "38 of 40 raised an error; stops
  InkWell "" | InkWell "Change flags" | InkWell "Change flags" ..."; 390 px and 100%: "0 of 40");
  `probes/verify_r5_chart320_test.dart` (`probes/chart320-head.log`, `-base.log`).
- Fix: `_Traversal.sortDescendants` passes on only the controls with a place on the page: a box laid out,
  that every list above it paints now (`RenderSliverMultiBoxAdaptor.paintsChild`, false for a row kept
  alive outside what the list lays out). A control left out is built and laid out by `_buildLists`'s
  widening when Tab comes to its list's end, as unbuilt rows are. Tried (`probes/chart-tab-fix-try.diff`,
  18 lines): the chart's 40 presses raise no error at any size and are the same at every size, as it
  opens and after a scroll through, as the head's at 390 px and 100% (`probes/chartwalk-fixtry.log`); Tab
  from Change flags goes to Encounter and Shift+Tab back (`probes/charttab-fixtry.log`);
  `focus_ring_test.dart` 113 of 113, `tab_order_test.dart` 69 of 69, `tab_round_test.dart` 16 of 16, and
  w2fix-r2's Tab-order walk 90 of 90 the same as the head's (`probes/charttry-*.log`,
  `probes/charttry-order-diff.txt`). Leaving out only the boxes never laid out is not enough: the throw
  goes, but the kept row's controls sort at the place where it last lay and the round goes wrong (at 320
  px and 200% Clinical comes straight after Change flags, Encounter to Add problem skipped; at 320 px and
  100% the round comes back to Clinical, not the first stop; at 390 px and 200% Open ID card and Show what
  changed are skipped: `probes/chartwalk-fixtry-laidout-only.log`). F1's `_placeOf` needs the same walk;
  one helper serves both. Regression tests: the chart in `tab_order_test.dart` and in the Tab-order walk,
  at 320 px and at 200% text (Tab from Change flags reaches Encounter with no error; the round comes back
  to its first stop).

### F5 (minor). A control parked for a route that is then replaced is brought back while the route above is still open

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:917-931` (`_lastLook`: a parked place is used once
  `away`, the route the focus first left the control for, is no longer active; `away` never follows the
  focus on), against its doc (`:908-916`: "The focus put back on the control by code while that route is
  still open is no return from it: the last look stands") and R1's never "focus moved by code ... never
  scroll".
- Failure: the keyboard on row 15 of a list (offset 64), Enter opens a dialog; its button replaces it with
  a second dialog (`Navigator.pushReplacement`: the first route is no longer active); with the second
  open, code puts the focus back on row 15 and three lines go in above it: the list jumps under the open
  dialog, 64 -> 196 (row 15 at 792..840). The base left it at 64. The parked entry still names the
  replaced route, so the focus put back by code is taken for the return. The app replaces pages
  (`new_encounter_screen.dart:124`, `intake_screen.dart:505`, `problem_screen.dart:157` and others), but I
  found no screen that puts the focus by code on a control under the replacing route while it is open.
- Probe: `probes/verify_r5_q1_test.dart` Q1J, output `probes/verify_r5_q1-head.log` ("Q1J: tabbed 64.0;
  the second dialog open: true, still: true; offset 196.0, row 15 at 792.0..840.0", "Expected: <64.0>")
  and `-base.log` (64.0).
- Fix: let a parked place's `away` follow the route the focus is in while it is out of the control's own
  (in `_lastLook`, after the `removeWhere`: `if (here != null && here != p.own && here != p.away) away =
  here`). Tried (`probes/q1j-fix-try.diff`, 6 lines): the question 1 probe 21 of 21 (Q1J 64.0; every
  other case prints what it printed at the head: `probes/verify_r5_q1-fixtry.log`),
  `focus_ring_test.dart` 113 of 113 (`probes/q1jtry-focus_ring_test.log`). Not tried: the second dialog
  then closing (with the fix its `away` is the second route, so its closing is the return). A regression
  test: Q1J in the question 1 group.

## Limits

- **L1. A removal set in motion between the look and the next frame doesn't drop the bring-back.**
  `focus_ring.dart:935-950` (`_bringBack`'s `!attached` and `!place.focused.mounted`). Between the look
  (post-frame) and the next frame's start no build runs, so a row taken out, a list or page replaced, or
  the app's root rebuilt is only marked for the next build when the bring-back runs: it scrolls the list
  (64 -> 196) at the start of the frame that then removes it. No throw. It shows only where something
  still paints the list: the row taken out (the list stays, at 196, without the row; the focus goes to
  row 14) and a page replaced (`pushReplacement`: the old page jumps 132 px as it slides out). The root
  rebuilt and the list taken off the page never paint the scrolled list. The base made the same scroll a
  frame earlier, in the look. It takes a second event inside the ~16 ms between the look and the next
  frame (a person's key press handled there pushes a route, whose focus moves only in that frame's
  build); no screen arranges it, and no "never" is broken. The report says these two drops are guards
  with no case (`reports/w2fix-r5.md:161-164`), which is right; the brief's "no scroll" for these holds
  only for a removal done before the look. Probe: `probes/verify_r5_defer_test.dart` D2 ("row 15 taken
  out of the list", "the list taken off the page", "the page replaced", "the app's root rebuilt"), output
  `probes/verify_r5_defer-head.log` ("the list set to [196.0]; exception: null") and `-base.log` (the
  same).

- **L2. The phone turning is not undone** (the report's own limit, seen again): `probes/verify_r5_lead_test.dart`
  L3, the keyboard on row 12 at 688..736, turned to 844x390: the offset kept (0), the row past what the
  turned list lays out, not ringed; the same without the ring and at the base. With a line then said
  above it, F1's throw.
- **L3. A pinned header that grows pushes the rows under it out of sight unseen.** The leading offset
  is Flutter's offset to reveal at alignment 0, which takes the pinned headers above a row off
  (`viewport.dart:1182-1200`), so a header that grows by 80 px while pinned moves the rows under it 80
  px down the screen and leaves their lead as it was. `probes/verify_r5_lead_test.dart` L5b: the keyboard
  on row 15 at 740..788, the header 120 -> 200 px: row 15 at 820..868, cut at the 844 foot, not brought
  back; the base brought it back (276 -> 304, 792..840, ringed whole). No screen has a pinned header that
  changes height while a row under it has the focus (the Patients tab's holds only the search box).
  Lines going in above the row under the header are brought back as at the base (L5a: 276 -> 356,
  792..840, ringed whole).

## Questions

- **Q1. A row kept alive with its controls laid out, sorted where it last lay.** With F4's first try
  (leaving out only boxes never laid out), the timeline's chips sorted at the place their row last lay
  and the round went wrong (`probes/chartwalk-fixtry-laidout-only.log`). At the head the same could
  happen with nothing to throw: a chart long enough that the timeline, once laid out (Tab or a scroll
  went past it), then leaves what the list lays out, and Tab's round from the chart's end comes back to
  Clinical, not the first stop. Not shown: the chart's walk at 390 px and 100% is whole as it opens and
  after a scroll to the end and back (`probes/chartwalk-head.log`); a longer chart was not tried. F4's
  fix (laid out and painted) covers both.
- **Q2. Arrow keys on the chart in F4's state.** Flutter's directional focus reads the rect of every
  control of the scope (`inDirection`, over `traversalDescendants`, not through `sortDescendants`), and
  the app keeps the arrow keys' focus shortcuts outside text fields, so an arrow on the chart at 320 px
  may throw as Tab does, and F4's fix (a sort filter) would not cover it. Not tried.
- **Q3. F4 at 390 px and 100% text.** With the demo patient the timeline's row lies within what the
  list lays out there; a chart with more above the timeline (more flags, problems or allergies) may put
  it past, at the phone's default size. Not tried.

## Checked and sound

Logs are in `work/` unless named in `probes/`.

- Check 1, verify-r4's nine probes at the head (`work/r4-*-head.log`; the base's are verify-r4's own `*-head.log`, made at 37b2465): all pass (fights 3, follow 3, nevers 14, fields 4, note_reveal 3, sheet_grows 4, sheet_scales 21, summary_scales 48, twoframes 2).
- Check 1, every case that showed a finding passes: V4-2a (thumb 64 -> 25.3), V4-2b (pan 94 -> 154), V4-3 (a glide 1311.5 -> 705.0, largest step 109.0, never back), V4-4's three (152, 328, 304 with the row at 792), the four sheet_grows sizes, twoframes (152 and 328, ringed whole).
- Check 1, the scale probes print no NOT RINGED WHOLE line at any size (sheet_scales 0 of 21, base 2; summary_scales 0 of 48, base 3): Save at 115% now 792..840 (pixels 0 -> 23.5), at 120% 792..840 (0 -> 72.5).
- Check 1, nevers H is brought back (64 -> 196, ringed whole). Every other never prints what it printed at the base (A, A2, B, E, G, I, J both, L "0 before, 0 after", M), except the cards' own changes: B2 and B3 (the person's thumb and pan carry on), K (followed frame by frame to 304, ringed whole), N (moves as the page does without the ring: 172 -> 164.9 -> ... -> 64). fields: every line the same. note_reveal: only 200% differs (the app's glide now, 1311.5 -> 1271.8 -> ... -> 705.0).
- Check 1, the new tests fail without their rule: the base's ring file under the head's tests (`work/baseRing-*.log`) fails 14 cases of `focus_ring_test.dart` (the two follow cases, the 300 ms growth, the run-ends case, the sheet just short of full, the thumb, the pan, the section glide, Shift+Tab just after, the finger just after, the dialog, the page, the two dialogs, the restless case), 7 of `correction_sheet_test.dart` (the five sizes and the sweep's 115% and 120%) and the note screen's 200% glide. The rest of the new cases pass over the base's ring, as the report says (they guard conditions the base already had, or say nothing is scrolled).
- Check 2, frames (`work/defer-head.log`, `work/defer-base.log`, probe `src/verify_r5_defer_test.dart` D1): a quiet second with the keyboard on row 15 asks for no frame, before and after a bring-back (0 of 60 at both). Three lines above it: one jump (64 -> 196), not in the frame that pushed it (offsets [64, 196, 196]); three frames until quiet, as at the base ([196, 196, 196]). The third is Flutter's, not the ring's: `ScrollableState._handleScrollMetricsNotification` marks semantics after any scroll (`work/thirdframe-head.log`, `debugPrintScheduleFrameStacks`); the ring asks only for the bring-back's frame (`scheduleFrameCallback` from `_keep`).
- Check 2, looks before the next frame (D1b): lines set twice before one frame give one jump (196); lines in three frames running give one jump each, following (240, 284, 328), ringed whole. A look runs once per frame drawn (`_watching`), and its bring-back runs at the start of the very next frame, so two looks can't share one pending bring-back.
- Check 2, between the look and the next frame (D2): the focus taken off by code, or put on row 14 by code: nothing scrolls, no throw. The finger down and up in that window (D2g): nothing scrolls (the departure); the base scrolled (196).
- Check 2, the app's own instant reveal in the frame the lines go in (`src/verify_r5_reveal_test.dart`,
  `work/reveal-head.log`, `-base.log`; the reveal set in a post-frame callback from the handler that adds
  the lines, as `_showErrors` and `focusInView`'s callers do): the app revealing another row out of sight
  (row 17) or another row to the top (row 5, alignment 0): one jump, the app's (970, 296); the base
  jumped twice in that frame (196 then the app's). The app revealing a row that already shows, kept in
  view: it moves nothing and the bring-back follows a frame later (64 -> 196, row 5 still at 100-148); the
  base 196 at once. `focusInView` on the focused row itself, pushed out of sight: the app's place (192, the
  button's tap target flush with the foot, its ring within it: ringed whole); the base 196. Still showing:
  104 (base 108). The app's place stands in every case; the focus stays on row 15, ringed whole.
- Check 2, on the screens: `_showErrors` (`intake_screen.dart:566-576`) moves the focus to the first
  error's field, or, for the consent error, leaves it on Create patient, which sits below the list (no
  scroll view round it: `_placeOf` is null); `focusInView`'s callers (`patient_widgets.dart:252-264`) move
  the focus to another control (a new focus: nothing kept) except Change flags, whose post-frame
  `focusInView` scrolls after the look, so the bring-back is dropped and the screen's place stands (the
  report's own note, `reports/w2fix-r5.md:298-302`; checked on the screen under check 6).
- Check 2, the note form's glide (verify-r4's `verify_r4_note_reveal_test.dart` at the head,
  `work/r4-note_reveal-head.log`): every frame's offset is the same as at verify-r4's base 58147c9, which
  had no bring-back at all (`verify-r4/probes/verify_r4_note_reveal-base.log`): 100% text 204.5 throughout
  (Flutter's correction, no glide); 200% 1311.5 -> 1271.8 -> 1185.5 -> ... -> 705.0, largest step 109.0,
  never back; 320 px 638.5 -> 506.5 (the correction) then 495.2 -> ... -> 333.0, never back. The motion is
  the glide's own, step for step.
- Check 3, a person's scroll (`src/verify_r5_scroll_test.dart`, `work/scroll-head.log`; each: the scroll,
  three lines above the focused row 15, the next move, let go):
  - a trackpad held without moving (S1): Flutter takes it as a drag at once (DragScrollActivity, scrolling),
    so nothing is brought back; the pan then moves the list 64 -> 124 -> 164; let go: 164;
  - a scroll bar's thumb pressed without moving (S2): also a drag at once; the thumb moves the list 64 ->
    94.6 -> 122.5; let go: 122.5. The head's own thumb and pan cases (moved a pixel and back) pass in
    check 7;
  - a finger held (S3): a HoldScrollActivity, but the keyboard is put down (touch): nothing kept, nothing
    brought back; the drag moves the list 64 -> 104;
  - a trackpad fling (S4): lines go in while it runs; 66 frames, one way, never back, 244 -> 1552 (the
    list's end); nothing brought back after;
  - a wheel that leaves the row whole (S5), then lines in the next frame: brought back (164 -> 196, R1's
    rule: the row was whole at the look after the wheel); the wheel again moves it from there (146). A
    wheel that takes the row out of sight (S6): lines scroll nothing (4.0).
  - A hold with the keyboard in use takes a pointer that drags lists and leaves the keyboard up: on a
    phone none does (the app keeps Material's `dragDevices`; a mouse is not one, and a finger or stylus
    puts the keyboard down). S7 makes one (a page whose `ScrollConfiguration` lets a mouse drag): the
    hold is not a scroll, so the bring-back jumps (64 -> 196, the hold ended, Idle), and the drag that
    follows still moves the list from there (196 -> 236; the first 40 px go into the drag's start, as
    they do with no ring: S3's 64 -> 104). No throw. That is what `_still`'s comment says.
- Check 4, the leading offset (`probes/verify_r5_lead_test.dart`, `probes/verify_r5_lead-head.log`,
  `-base.log`, `verify_r5_lead5-*.log`; each with the ring and without):
  - three lines above row 8 in the frame the keyboard's inset grows 300 px (L1c): brought back into the
    shorter list (0 -> 104, row 8 at 492..540 in the 544 px list), ringed whole; the base left it cut at
    596..644, as no ring does. The inset alone (L1): nothing of the ring's (row 10 under the keyboard at
    576..624, as without the ring and at the base);
  - a sheet growing because of lines below the focused button (L2: 4 lines, then 40 to full height):
    the button rides up with the sheet (780 -> 604 -> 304), the list is never set, ringed whole; the
    same without the ring;
  - a stop taller than its view (L4, a 1200 px button): Tab shows its top (4..1204, the ring's top edge
    at 0); three lines above it: 852 -> 984, its top back where Tab showed it; the same at the base;
  - lines above a row under a pinned header (L5a): brought back below the header (276 -> 356, 792..840,
    ringed whole), as at the base; the header growing (L5b) and a control in the header (L5c): L3, F2;
  - a list inside another scroll view (L6): not brought back (108, the row at 924..972), the same at the
    base and without the ring: the report's own limit;
  - the phone turning (L3): L2 and F1;
  - the correction sheet's three buttons pressed from the keyboard and refused at every size the scale
    probes cover, in 5% steps (Day 100% to 200% text, 320 px 85% to 130%): Make the change and Record
    that it was declined, 62 of 62 ringed whole with the line saying why whole
    (`src/verify_r5_sheet3_test.dart`, `work/sheet3-head.log`); Save the correction at the same 31 sizes
    is the head's own sweep in `correction_sheet_test.dart` (check 7), and verify-r4's two scale probes
    (check 1) print no NOT RINGED WHOLE line.
- Check 5, a line in, then out in the next frame (`probes/verify_r5_run_test.dart` R1, R2,
  `probes/verify_r5_run-head.log`, `-base.log`): three lines in, then out: one bring-back (64 -> 196) in
  the frame after the lines, then the row moves up 132 px with the lines gone and shows whole (660..708):
  nothing more, 2 frames asked; the base the same (196). Without the ring the row is back at 796..844 at
  60: the ring leaves the list 132 px further on, the row whole either way. Pushed one way, then out of
  the top the other way in the next frame (R2: 20 lines above, 3 more in, then all 23 out): brought back
  once (944 -> 1076), then not chased (the run's one-way stop); row 15 at -220..-172, off the top, the
  same at the base. A person would need a line shown for one frame (harmless: the row ends whole), or
  more than the list shows taken out above the focused control in the frame after a line goes in, which
  no screen does (the note form's section closing is one change; a sync's notices come and go seconds
  apart).
- Check 5, the restless case: the head's `_Jumpy` case passes (check 7); one of my own that is pushed the
  same way every time does not stop: F3.
- Check 6, question 1 (`probes/verify_r5_q1_test.dart`, output `probes/verify_r5_q1-head.log`,
  `-base.log`: thirty rows, the keyboard on row 15 at 64, the route's answer three lines above row 15):
  - a sheet, a dialog and a page, each closed by its own button saying the answer (Q1A), the opener
    awaiting the answer and saying it (Q1C), the answer said 300 ms after the route closed (Q1D): brought
    back, 64 -> 196, row 15 at 792..840, ringed whole. The base left row 15 off the screen at 924..972,
    but for Q1D's dialog (R1 brought it back);
  - closed with nothing said (Q1B): nothing scrolls, row 15 where it was;
  - the person's wheel before the route opened (Q1E): to the top, row 15 cut at the foot: nothing brought
    back (0); past row 15, above the top: nothing (856.57; the lines bring row 15 into view by
    themselves); 40 px on, row 15 still whole: brought back (104 -> 196), as R1 would;
  - a dialog pushed by code over row 15 with no key pressed, closed by Escape or by code, the opener
    saying an answer (Q1F): brought back (196): the keyboard stayed in use and the focus came back as the
    route closed, by Flutter's restore, not by the app's code;
  - opened by a finger (Q1G): the keyboard put down, nothing kept (64);
  - a page, then a dialog over it whose button closes both (Q1H): brought back (196);
  - the app's tabs: the list on a shell route's own navigator, a dialog on the root navigator and a sheet
    on the shell's (Q1I): brought back (120 -> 252, ringed whole);
  - the person moving on to row 14 after the route closes, then lines; a dialog closing with its focus
    put on another row; two dialogs closed one by one; a dialog closed by a touch: the head's own cases
    (`focus_ring_test.dart:2008-2160`), read: each asks the outcome the brief names (nothing scrolls,
    or brought back once the last route closes), passes at the head (check 7), and the ones that need the
    rule fail over the base's ring (check 1);
  - a route replaced while open, then the focus put back by code under the second (Q1J): F5.
- Check 6, a screen whose route says its answer above the control that opened it, where the focus
  survives: the patient chart's Change flags (`probes/verify_r5_flags_test.dart`, output
  `probes/flags-head.log`, `-base.log`; from the keyboard: Change flags, Choose a risk level, an arrow to
  a level, the reason typed into its field, Save). The focus comes back to Change flags with "Flags
  saved." above it, and the screen's own `focusInView` (post-frame) scrolls after the ring's look, so the
  ring's bring-back is dropped and the screen's place stands: Day 100% nothing scrolls (Change flags at
  391.5..439.5); 200% one jump, the screen's (24.5 -> 231.5, the button 764..844, flush at the foot);
  landscape 100% nothing (259..307); landscape 200% one jump (78.5 -> 193.5, 342..390); ringed whole and
  "Flags saved." whole in each; the same at the base. At 320 px and 200% text the probe can't Tab to
  Change flags: F4.
- Check 7, the walk: w2fix-r2's order probe at the base and the head, 90 walks (five runs, both ways), all
  the same (`work/c7-order-diff.txt`: 90 SAME; logs `work/c7-verify_r_order_test-*.log`).
- Check 7, TalkBack's order: w2fix-r2's semantics probe (164 lines) and verify-r3's (291 lines) the same at
  the base and the head (`work/c7-verify_r_semantics_test-*.txt`, `work/c7-verify_r3_semantics_test-*.txt`);
  verify-r3's two 200% cases stop with the probe's own "Bad state: No element" at both commits, as in the
  earlier verifications.
- Check 7, where stops show: `verify_r_onscreen_test` (12 lines) and `verify_r_onscreen_big_test` (64
  lines) the same at the base and the head (`work/c7-verify_r_onscreen*-*.txt`); the Patients rows at 200%
  text show 46% (their top part) at both.
- Check 7, every test file that calls `expectRinged`, `expectTopRinged` or `expectWhole`, at the head,
  one at a time (`work/c7files-*.log`): `tab_order_test.dart` 69 of 69, `tab_round_test.dart` 16 of 16,
  `correction_sheet_test.dart` 57 of 57, `note_screen_test.dart` 29 of 29, `summary_screen_test.dart` 28
  of 28, `patients_screen_test.dart` 64 of 64, `focus_ring_test.dart` 113 of 113. The three encounters
  files pass whole, their `expectScreenOk` cases run in all five runs (day, night, contrast, day at 200%
  text, day at 320 px), e.g. the summary's "the recaps, a teammate's draft, the assessment, what stops
  Complete" in each.
- Check 8, tests outside the unit's files: the round changes four test files
  (`git diff 37b2465..c509508 --stat -- apps/mobile/test`): `test/design/focus_ring_test.dart` (its own),
  new cases only in `correction_sheet_test.dart` (the five V4-1 sizes and the 31-size sweep) and
  `note_screen_test.dart` (the 200% glide), and in `summary_screen_test.dart` one comment, line 556 (4f6b355:
  "Ringed: the line said above it moves it down the list, which is scrolled on to show it whole again"),
  no assertion. The comment is true at the head: Complete refused from the keyboard at Day 100% is
  brought back whole (check 1's summary_scales probe: 0 of 48 sizes not ringed whole). No other test
  file changed, so no change hides another behaviour. In `focus_ring_test.dart` the lines taken out are
  the shared `linesAbove` (moved below `demoRows`, with a `rows` count added), and the restless case's
  first check and its fixture's comment (the brief's allowed rewording).

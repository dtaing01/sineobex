## Your unit: w2fix-r6 (level R): a control the keyboard can reach has a place on the page before anything reads where it is

This is a fix round, not a design unit. It is the only ring unit. I1b builds beside you on files you never touch (the API, the phone's sync files, the test server). Wave 2 (I0-held and IF-ring) and five ring rounds are at {{BASE}}, the head of the fifth (w2fix-r5: V4-1 to V4-4, Q1). They have not reached the PR yet.

The fifth round's independent verification found five defects. One is a blocker that was there before the fifth round:
- **F4 (blocker, the same at the round's base):** on the patient chart, at 320 px or at 200% text, every Tab and Shift+Tab after the first stop throws, and the focus stays on Change flags. A keyboard user can't reach anything else on the app's main screen, nor go back: a keyboard trap.
- **F1 (minor):** R1's look throws for a focused control its list keeps alive but no longer lays out, and the app sends a crash report.
- **F2 (minor):** a comment claims a control a pinned header holds is never pushed by what lies above it. That is false, and since the fifth round such a control is no longer brought back.
- **F3 (minor):** a run of bring-backs has no end: a control pushed the same way after every bring-back is chased every frame, forever.
- **F5 (minor):** a parked place's route doesn't follow a route that replaces it, so the list jumps under an open dialog.

F4 and F1 have one cause. F4 also slipped through five rounds because no Tab test opened the chart. You fix all five, settle two of the verification's questions, and close that gap. Nothing else changes: V4-1 to V4-4 and Q1 are verified and closed.

### Read first

- The verification, in full: {{S}}/p6/verify-r5/verify.md. Its findings F1 to F5 and its questions 1 to 3 are your cards. Its "Checked and sound" list says what must keep working; its limits L1 to L3 stay limits.
- Its probes and their outputs at w2fix-r5's head (`*-head.log`) and base (`*-base.log`), in {{S}}/p6/verify-r5/probes/ and {{S}}/p6/verify-r5/src/. Each `.dart` goes in `apps/mobile/test/design/` and imports `tab_kit.dart`:
  - F4: `verify_r5_charttab_test.dart`, `verify_r5_chartwalk_test.dart`, `verify_r5_chart320_test.dart`;
  - F1: `verify_r5_turnthrow_test.dart` (keyed rows), `verify_r5_turnscreens_test.dart` (the summary and the correction sheet, turned);
  - F2 and L3: `verify_r5_lead_test.dart` (L5b, L5c);
  - F3: `verify_r5_run_test.dart` (R3);
  - F5: `verify_r5_q1_test.dart` (Q1J);
  - `verify_r5_defer_test.dart`, `verify_r5_flags_test.dart`: checks 2 and 6, which must still hold.

  Turn the cases that show a defect into regression tests in the project's own test files. Don't commit the probe files as they are.
- The verifier's four tried fixes, each tried alone on w2fix-r5's head: `chart-tab-fix-try.diff` (F4, 18 lines), `turnthrow-fix-try.diff` (F1, 4 lines), `run-cap-try.diff` (F3, 8 lines) and `q1j-fix-try.diff` (F5, 6 lines), with their logs (`*-fixtry.log`, `charttry-*`, `captry-*`, `q1jtry-*`). Also `chartwalk-fixtry-laidout-only.log`: it shows why leaving out only boxes never laid out is not enough. They are starting points, not answers.
- w2fix-r5's report, {{S}}/p6/reports/w2fix-r5.md: the rule as built, condition by condition, its limits, and its open questions 1 to 3, which this round settles or keeps.
- In `focus_ring.dart`: `_Traversal` (`next`, `previous`, `_move`, `_step`, `_buildLists`, `_peek`, and what sorts), `_ScrollStops`, `_ring` (its `paintsChild` walk), and from `_placeOf` to `_bringBack` (`_listAround`, `_roomOf`, `_Place`, `_keep`, `_lastLook`, `_parked`).
- Flutter's own code in this SDK (`/opt/flutter/packages/flutter/lib/src/`):
  - `RenderSliverMultiBoxAdaptor`: `paintsChild`, the keep-alive bucket, `childScrollOffset`; `RenderObject.paintsChild` and who overrides it (an `IndexedStack`, among others);
  - `RenderViewportBase.getOffsetToReveal`: where it reads `childScrollOffset(child)!`;
  - `FocusTraversalPolicy.sortDescendants` and every caller of it, and `ReadingOrderTraversalPolicy`'s `_ReadingOrderSortData` (what it reads of each node);
  - `DirectionalFocusTraversalPolicyMixin.inDirection` and what it reads of each node of the scope: question 2;
  - `FocusNode.rect`.
- The app's `lib/features/encounters/timeline_section.dart` (`wantKeepAlive`) and `lib/features/patients/patient_screen.dart` (the chart's list), read only: why row 17's filter chips were never laid out.

Treat the verification's claims as claims to check. Reproduce each defect with its probe at {{BASE}} before you fix it.

### Your files

- You own `apps/mobile/lib/design/widgets/focus_ring.dart` and `apps/mobile/test/design/**`.
- For tests only, you may add new cases in:
  - `apps/mobile/test/features/encounters/summary_screen_test.dart` and `correction_sheet_test.dart` (F1, the screens turned);
  - `apps/mobile/test/features/patients/patient_screen_test.dart` (F4, the chart).

  Change no line of an existing case there.
- Never touch:
  - `apps/mobile/lib/features/**`: no screen file. If a card can't be settled at the root, stop that card and say so.
  - `apps/mobile/lib/sync/**`, `apps/mobile/test/sync/**`, `services/**`, `docs/**`.
  - I1b's files: `apps/mobile/lib/features/sync/sync_labels.dart`, `apps/mobile/test/features/sync_labels_test.dart`, `apps/mobile/test/patients/entities_test.dart`.
  - I1a's files: `apps/mobile/lib/{presets,orders,inventory,alerts}/**` and their tests, `db/**`, `packages/**`.

### The rule this round leaves

A control has a place on the page when its box is laid out and every render object above it paints it now (`paintsChild`). A row a lazy list keeps alive outside what it lays out has none: its rect is where it last lay, or, built while kept, nowhere. One helper says so, and every reader of a control's place asks it first:
- **Tab and Shift+Tab** (`_Traversal`: the sort, `_peek`, `_step`). A control with no place is left out, as an unbuilt row is. It comes in when `_buildLists` widens its list to it.
- **The arrow keys**, if they read places the same way (question 2).
- **R1's look** (`_placeOf`). A control with no place is given none: nothing is kept and nothing is brought back.
- **The ring** (`_ring`), as now.

No key press, look or bring-back throws. None leaves the focus where it is while a stop with a place lies ahead: no trap.

R1's rule (`_keep`'s doc) stands as the fifth round left it, with two changes:
- a run of bring-backs ends after a bound;
- a parked place's away route follows the route the focus is in.

When you are done, `_Traversal`'s and `_keep`'s doc comments say the rule as built, and each condition has a case and a bite.

### The cards, in this order

**F4 (blocker) with F1 and question 1: one helper for a control's place.**
- The fault, F4 (verify.md):
  - The chart's list keeps row 17, the timeline, alive (`TimelineSection.wantKeepAlive`). At 320 px (100%, 150% and 200% text) and at 200% text on the 390 px phone, that row lies outside what the list lays out. Its seven filter chips came with the timeline's read, after the row was last laid out, so they have never been laid out.
  - Tab's sort reads every control's rect in reading order, and reading a box never laid out throws `'hasSize'` (in a release build `RenderBox.size` throws a `StateError`).
  - Every press after Change flags throws, and the focus stays there.
- The fault, F1: `_placeOf` hands a kept, unlaid box to `_roomOf`. `getOffsetToReveal` then reads `childScrollOffset(child)!`, which is null. The look throws in a scheduler callback, and the app's error handler sends a crash report (the type only). Seen on:
  - the summary screen, turned to landscape with the keyboard on Complete, Enter pressed;
  - the correction sheet's Record that it was declined, the same way;
  - with keyed rows, in any list (IF-keep will key them).
- Question 1: a kept row laid out once sorts where it last lay. With "laid out" alone as the test, the chart's round goes wrong (`chartwalk-fixtry-laidout-only.log`):
  - at 320 px and 200%, Clinical comes straight after Change flags;
  - at 320 px and 100%, the round comes back to Clinical, not to the first stop;
  - at 390 px and 200%, stops are skipped.

  "Painted by every render object above it" covers both.
- The fix: one helper, a box's place on the page, laid out and painted by every render object above it. The sort, `_peek` and `_step` pass on only controls with a place; `_placeOf` gives no place to a control without one. Start from the two tried diffs. Make them one walk, and say how far up it goes and why: the list, the ring, or the root. An `IndexedStack`'s hidden child, `Offstage`, and a route below the top one are among what it meets.
- Settle, with a case: the focus on a control that loses its place while it has the focus. For example, the person scrolls the chart to its end with the keyboard on a timeline chip, and the timeline keeps itself alive. Tab and Shift+Tab then move on with no throw and no trap. Say where they go, and why that is the right stop.
- Tests:
  - `tab_order_test.dart`'s round group ("every stop once a round, both ways, at every run"):
    - the patient chart at every run, from its first stop;
    - a chart long enough that its timeline lies outside what the list lays out at Day 100% on the 390 px phone (more problems, flags and allergies seeded; question 3).
  - The chart at 320 px and at 200% text:
    - Tab from Change flags reaches Encounter with no error, and Shift+Tab comes back;
    - after a scroll to the chart's end and back, the same round.
  - `focus_ring_test.dart`'s R1 group: the turnthrow probe's cases (keyed rows; a turned list; 700 px going in above, then two lines). Each with no exception, nothing scrolled.
  - Optional, in the encounters tests: the summary and the sheet turned, as the turnscreens probe does them, with no exception.
- Bites:
  - the sort's place check taken out: the chart's round fails;
  - `_placeOf`'s place check taken out: a turnthrow case fails on its exception check;
  - "painted" taken out of the helper (laid out alone): the chart's round fails on its order.

  Each fails on an assertion. A thrown `'hasSize'` caught by the test's own `takeException` check counts; a time-out does not.

**Question 2: the arrow keys.**
- Outside text fields the app keeps the arrow keys' focus shortcuts. Flutter's directional move (`inDirection`) reads the rect of every control of the scope, through the scope's `traversalDescendants`, not through the sort. So an arrow on the chart in F4's state may throw as Tab does, and a sort filter won't cover it.
- Find out with a probe: the chart at 320 px and at 200% text, Change flags focused, each arrow key.
  - If an arrow throws, give the arrows the same helper and say how: which method you override, and what it leaves to Flutter.
  - If none throws, say why from Flutter's code.

  Either way, a case holds it: each arrow on the chart in that state, no error, the focus on a control with a place.
- Bite: if you changed the arrows, the change taken out fails that case.

**Every screen's round: the gap that let F4 through.**
- Neither w2fix-r2's Tab-order walk ({{S}}/p6/w2fix-r2/probes/verify_r_order_test.dart) nor `tab_order_test.dart`'s round group opens the chart, the app's main screen. Five rounds and their verifications never met the trap.
- List every screen a person reaches by keyboard: the router's routes, and each sheet or dialog whose own scroll view holds Tab stops. Say which of the round group and the walk cover each one.
- Add to the round group each screen neither covers:
  - the chart, at every run (F4's card);
  - each other screen at Day 100%, at 200% text and at 320 px, the runs where its lists lay out fewest rows.

  A screen the kit can't open: say what it would need. Put the list in your report.
- Time the new round cases on their own, file by file, and give the whole suite's time from your one run at the end, so the coordinator can weigh what CI pays for them. Don't run the whole suite a second time for this.

**F3 (minor): a run of bring-backs ends.**
- The fault (verify.md, F3): a box above the focused row grows by as much as the list scrolls on. Every bring-back pushes the row the same way again: 180 frames asked of 180 over three seconds, still going. `_watch`'s `_misses` never stops it, because `_bringBack` asks the next frame itself.
- These claims hold only for a place that flips between two ways (`_Jumpy`):
  - the comments at `focus_ring.dart:939-940` and `:882`;
  - the R1 test name at `focus_ring_test.dart:2253`.
- The fix: bound a run. The tried diff counts 60 bring-backs. A count is 1 s at 60 Hz but only 0.5 s at 120 Hz, so choose between a count and the frames' time stamps (`SchedulerBinding.currentFrameTimeStamp`), and say why. The run must still follow the 300 ms section growing in to its end (about 19 frames at 60 Hz) and verify-r4's follow cases. Make the three claims true.
- Tests: R3 in the R1 group, asking that the frames stop and the ring stops asking; the 300 ms growth still followed to the end, ringed whole.
- Bite: the bound taken out fails R3.

**F5 (minor): a parked place's away route follows the route the focus is in.**
- The fault (verify.md, F5):
  - The keyboard is on row 15. Enter opens a dialog, and its button replaces that dialog with a second (`Navigator.pushReplacement`).
  - With the second dialog open, code puts the focus back on row 15, and lines go in above it.
  - The list jumps under the open dialog (64 to 196). The parked place still names the replaced route, which is no longer active, so the code's focus is taken for the return.
- The fix: the tried diff updates `away` to the route the focus is in while that is neither the control's own route nor `away`.
- Tests, in the question 1 group:
  - Q1J: nothing scrolls;
  - the second dialog then closing onto row 15 with lines added: brought back, ringed whole. The verifier did not try this;
  - a page replaced by a page, then popped onto the control.
- Bite: the follow taken out fails Q1J.

**F2 (minor): say what is true of a control a pinned header holds.**
- The fault (verify.md, F2): the comment at `focus_ring.dart:680-686` says nothing above a pinned header pushes a control the header holds.
  - Content above a header not yet pinned does push it.
  - Since V4-1's leading offset, such a control has an infinite lead and is never brought back. The base brought it back (`verify_r5_lead5-*.log`).
  - No screen reaches it: the Patients tab's header holds only the search box and its Clear button, and the status above them would have to grow by some 700 px.
- The fix: words, not behaviour. The comment says that Flutter gives a control in a pinned sliver no leading offset, so the rule leaves it alone, though content above the header pushes it while the header isn't pinned. Add a case that holds what the code does, named as a limit, with L3 (a pinned header that grows) beside it.
- Bring back the base's behaviour only if a lead of the ring's own for such a control is small and you can show it right (`constraints.precedingScrollExtent` plus its place in the header). Otherwise say what it would take.

**r-guard bites on an assertion.**
- With the frame guard out (`_misses++ < 2`), r-guard's case fails by a `pumpAndSettle` time-out in `tabTo`, never reaching its own frame check. The coordinator's bite runner counts only assertion failures.
- Make the case reach its check with the guard out: pump a bounded number of frames where it now settles. Then the guard taken out fails the case's own "no frame scheduled" check.
- r1-guard keeps its own case.

### What must keep working

- Everything the verification's "Checked and sound" list names:
  - each card of the fifth round;
  - no frame of the ring's own when nothing moves;
  - a person's scroll, drag, fling, thumb, pan and wheel;
  - the leading offset's cases;
  - question 1's cases;
  - the note form's glide, step for step;
  - every walk, TalkBack's order, and where stops show.
- Run the Tab-order walk (`{{S}}/p6/w2fix-r2/probes/verify_r_order_test.dart`, with `{{S}}/p6/w2fix-r2/tools/walkdiff.py`) at {{BASE}} and at your head, in the five runs. Do the same for:
  - the two semantics probes (`{{S}}/p6/w2fix-r2/probes/verify_r_semantics_test.dart`, `{{S}}/p6/verify-r3/work/verify_r3_semantics_test.dart`);
  - `{{S}}/p6/w2fix-r2/probes/verify_r_onscreen_test.dart` and `verify_r_onscreen_big_test.dart`.

  Every walk and every line must be the same. Report the diff, and explain any line that changed.
- Run every verify-r5 probe listed under "Read first" at your head, and say for each case what it gave at {{BASE}} and what it gives now. Every case that showed a finding must now pass, or say why not.
- Run every verify-r4 probe that verify-r5's check 1 ran ({{S}}/p6/verify-r4/probes/ and work/): the same results as at {{BASE}}.
- `focus_ring_test.dart`, `contrast_test.dart`, `tab_round_test.dart`, `tab_order_test.dart`, and every screen's accessibility checks in Day, Night run and High contrast, at 200% text and 320 px.
- Every earlier ring bite must still bite:
  - w2fix-r5's own 19 ({{S}}/p6/w2fix-r5/bites.json);
  - its 93 earlier ones ({{S}}/p6/w2fix-r5/bites-earlier.json).

  Write {{S}}/p6/{{UNIT}}/bites-earlier.json: all 112 as one list, each `old` found exactly once at your head. Re-point any whose anchor you changed, and say in your report which and why each still takes out the same rule.

  Run them, and your own bites file, with the coordinator's runner: `node {{S}}/p6/run-bites2.mjs <bites.json> {{WT}} [id...]`. It counts a bite only when every failing test failed on an assertion. A compile error, a time-out or a throw outside the test's checks is a FAIL.

  Leave out the six that change files under `lib/sync` and `lib/features/sync` (x-count-stays, x-backoff-never-grows, x-end-keeps-retry, x-no-wait, x-no-v5-step, x-card-heading-not-header): the coordinator runs those.

### Checks and suites

- All the common checks.
- The phone's whole suite, once, at the end: `flock {{LOCK}} sh -c 'cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test'`.
- This round changes which controls Tab and R1's look see. Read every failure it causes in tests outside your files, and report each with its cause. A failure that shows a change of behaviour is reported, not hidden: you change no existing case outside `test/design/`.
- In your report:
  - give the rule as built, and each condition with its case and bite;
  - list the limits you know of, each with a probe or the reason no case can show it. Keep the verification's L1 to L3 and the fifth round's three (a line taller than the cache room, now with no useless scroll; a nested scroll view; the phone turning).

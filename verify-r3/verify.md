# Verify R3: w2fix-r3 (T1 to T6) at 58147c9

Worktrees (mine, detached; both removed when done):
- head: /home/user/sineobex/.claude/worktrees/p6-w2-ver-r3 at 58147c908094e45977db54db600cef5640d8173e
- base: /home/user/sineobex/.claude/worktrees/p6-w2-ver-r3-base at 2fb0fd053e26619f06463895d44371ab953d9af5

Probes: <scratch>/p6/verify-r3/probes/
Work logs: <scratch>/p6/verify-r3/work/

Status: done. Two findings (K1, R1), five questions.

## Findings

### K1 (major). `expectRinged` no longer counts a SingleChildScrollView: a stop a dialog's own scroll view cuts off passes as shown

- Where: `apps/mobile/test/design/tab_kit.dart:106-126` (`_visibleAround`, T4's kit change, 930c2d8).
  The old loop intersected every `RenderAbstractViewport` round the stop
  (`RenderAbstractViewport.maybeOf`); the new one skips any ancestor that is not a
  `RenderViewportBase` (`if (at is! RenderViewportBase) continue;`). A `SingleChildScrollView`'s
  render object (`_RenderSingleChildViewport`) is a `RenderAbstractViewport` but not a
  `RenderViewportBase`, so what it scrolls out of view now counts as shown, wherever the screen
  shows it. `AlertDialog(scrollable: true)` scrolls its content in one. In `apps/mobile/lib/features/`: encounters/start_sheet.dart:35, encounters/note_screen.dart:374 and :445, patients/patients_screen.dart:899, patients/patient_screen.dart:1043 and :1117, patients/same_person_sheet.dart:54, patients/problem_screen.dart:129, patients/field_review_sheet.dart:102, patients/patient_widgets.dart:288, patients/flag_sheet.dart:770 (the conditions chooser), patients/id_card_screen.dart:304, sync/sign_out_dialog.dart:101, sync/needs_attention_screen.dart:1092, forms/problem_field.dart:284 and :307. The ring itself still treats one as a scroll view
  (`focus_ring.dart:765`, `p is RenderAbstractViewport`).
- Failure: the conditions chooser (the Change flags sheet's "Choose conditions", an
  `AlertDialog(scrollable: true)`), at 200% text and at 320 px. Scroll its list by hand so
  Condition 3's top lies 20 px above what the chooser's scroll view shows (cut off by the dialog,
  still on the screen), focus it by code (which scrolls nothing), call `expectRinged`.
  - Base (2fb0fd0, its own kit): `expectRinged` fails, as it should.
  - Head: `expectRinged` passes ("returned <null>").
  So T5's new rounds (`tab_order_test.dart:228`, `expectRinged(tester, '$key $i')` at every stop of
  the chooser, at 200% text and 320 px) can no longer see a condition left under the chooser's title
  or below its last line, only one off the screen. The report's "Every existing caller passes" is
  true because the check got weaker, not because nothing changed.
- Probe: `probes/verify_r3_kit_test.dart`. Head: `probes/verify_r3_kit-head.log`, both cases fail
  (`Expected: throws <Instance of 'TestFailure'>`, `Actual: <Closure: () => void>`, `returned
  <null>`). Base: `probes/verify_r3_kit-base.log`, both pass.
- Fix: keep the old intersection and add the header cut beside it:
  `if (at is! RenderAbstractViewport) continue; visible = visible.intersect(_global(at as RenderBox));
  if (at is! RenderViewportBase || at.axis != Axis.vertical) continue;` then the pinned-header
  loop (`probes/k1-fix.diff`). Tried in my worktree, not committed: the kit probe then passes
  (`expectRinged` throws for the cut condition, `probes/k1-fix-kitprobe.log`), T5's three chooser
  rounds still pass (`probes/k1-fix-chooser.log`, so they hide no defect today) and T4's group,
  the pinned-header kit case with it, still passes (`probes/k1-fix-t4.log`). With it, every file that uses the check passes whole:
  `tab_order_test.dart` 64, `tab_round_test.dart` 16, `summary_screen_test.dart` 25,
  `correction_sheet_test.dart` 16, `note_screen_test.dart` 28 (`probes/k1-fix-<file>.log`), so the
  fix costs no test and K1 hides no failure today. Add the probe's case to
  `tab_order_test.dart` next to the pinned-header kit case, so the next change to the kit can't
  loosen it unseen.

### R1 (major). A refused keyboard press keeps the focus on Complete or Save the correction, but the refusal line pushes the button off the screen

- Where: `apps/mobile/lib/features/encounters/summary_screen.dart` `_body` (the refusal lines
  `for (final message in _refused) ...` above `WideButton(key: ValueKey('summary.complete'))`,
  lines 394-413) and `apps/mobile/lib/features/encounters/correction_sheet.dart` `build`
  (`_problem`'s `ErrorMessage` at line 277 above `correction.save` at 283, and the two buttons
  after it, to 301); T6 (9bbd75b, 58147c9).
  Tests that miss it: `summary_screen_test.dart:555-558` ("Complete pressed from the keyboard ...
  the focus stays on it, ringed") checks only that `drawnRing`'s rect holds Complete's centre, which
  is at 856 on an 844 px screen (a ring drawn off the screen passes); the three keyboard cases at
  `correction_sheet_test.dart:292` open the sheet through the group's `openSheet`
  (`signInToChart(tester)`, line 249), Day only, where the sheet's Save does not move.
- Failure: Tab onto the button, press Enter; the press is refused (summary: a note changed under it;
  sheet: nothing changed) and the line saying why goes in above the button. The focus stays on the
  button (T6's fix holds), but nothing brings the button back into view:

  | Screen, run | Button before | Button after | Screen | What shows |
  |---|---|---|---|---|
  | Summary, Day | 724-772 | 832-880 | 0-844 | 12 px of 48 |
  | Summary, 200% text | 792-840 | 1068-1116 | 0-844 | none |
  | Summary, 320 px | 552.5-600.5 | 660.5-708.5 | 0-640 | none |
  | Sheet, Day | 780-828 | 780-828 | 0-844 | whole (passes) |
  | Sheet, 200% text | 720-840 | 948-1068 | 0-844 | none |
  | Sheet, 320 px | 588-636 | 672-720 | 0-640 | none |

  In four of six the focused button and its ring are wholly off the screen, so no one can see where
  the focus is (WCAG 2.4.7 and 2.4.11 ask that they can; the ring's own rule is "on screen with the
  ring's room"), until the person scrolls or presses another key. The sheet's other two buttons
  (Make the change, Record that it was declined) sit the same way below the line; not probed.
  The unit's open question 2 calls it "partly off screen" on the summary in
  Day and says the sheet's buttons stay whole; at 200% text and 320 px both screens lose the
  button entirely. At the base (2fb0fd0) the same presses send the focus to the route's scope (the
  defect T6 fixed), so this is what T6's fix leaves, not a regression of the focus's place.
- Probe: `probes/verify_r3_refusal_test.dart` (head), `probes/verify_r3_refusal_base_test.dart`
  (the same with the head's `tabInto` copied in; the base's kit has none). Head:
  `probes/verify_r3_refusal-head.log`, 1 pass (sheet, Day), 5 fail `expectRinged` with the focus on
  the button (`focus on InkWell " / Complete"`, `only Rect.fromLTRB(0.0, 337.5, 390.0, 844.0) of it
  can show`). Base: `probes/verify_r3_refusal-base.log`, 6 fail `focusWithin` (`focus on
  _FocusScopeWithExternalFocusNode ...`).
- Fix: when a refusal is said and the focus is inside the screen's list, reveal the focused stop
  with the ring's room once the line is laid out (a post-frame callback after the `setState` that
  sets `_refused` / `_problem`, calling the ring's reveal on `FocusManager.instance.primaryFocus`'s
  context; export `_reveal` for it, or `Scrollable.ensureVisible` with the ring's inflation).
  Better still, reveal the line and the button together, so the reason is seen with the focus.
  Run the keyboard cases at Day, 200% text and 320 px and end each with `expectRinged`.

## Questions

1. **Save & Close, and the other unkeyed controls in the summary's list, may lose a keyboard's focus
   when a line goes in above them.** T6 keyed only the buttons a refusal moves; the report says Save
   & Close "is not moved by a refusal (only Complete sets one)". But `_refused` is also set by `_plan`
   (`summary_screen.dart:136`, after a sync, wherever the focus is), and a sync that marks a note
   changed elsewhere puts "This note changed. Read it again." over its recap, and new stops add rows,
   all above Save & Close, Add referral, the suggestions and the assessment box. A list child matched
   by place is rebuilt when its place holds another widget, and its focus node goes with it (the
   unit's own account of the fault). Tried: `probes/q1_verify_r3_shift_test.dart` (logs `q1_verify_r3_shift-head.log`, `-base.log`) changes the note with
   `store.setField` under the open summary; that is the person's own pending change, so
   `_noteChangesElsewhere` marks nothing and no line went in ("notices shown 0"; the focus stayed, at
   both commits). Not shown: it needs a change brought in by a sync from the test server.
2. **T4's cut does not reach a `SingleChildScrollView`.** `_listAround` takes only a
   `RenderViewportBase`, so in `AlertDialog(scrollable: true)` and the screens and sheets that
   scroll in a `SingleChildScrollView` (the sixteen places K1 lists) a stop taller than the view still lines up by its bottom on
   Shift+Tab. Tried: reading; at 200% text the chooser's conditions are 115 px in a 388 px view, so
   not there. No tall stop found in the others by reading; not probed.
3. **An arrow key, or any focus move, in the frame a Tab waits drops that Tab.** The waiting move's
   callback steps only if the focus is still where it was (`primaryFocus == from`); arrows go
   through `inDirection`, which neither waits nor queues; Tabs kept after it are taken from the
   arrow's stop. Intended by the comment ("unless something else moved the focus meanwhile"); the
   card's "keep each press" names Tab and Shift+Tab only. Tried: reading `_move`, `_buildLists`,
   `_takeWaiting`; not probed.
4. **T2's departure costs a whole-list build per bar Tab wherever a list has no stop built.** Shown
   needed only on New patient at 200% text. On the shell's pages the lists' built parts hold a stop
   (Home's tiles and buttons near its top; Patients rows), so the bar's Tabs build nothing there
   (cost probe). Tried: reading Home's list; not probed at 200% text with a long Home.
5. **The year grid lands on the first year it shows** (the unit's question 1). Agreed it is a
   question. Seen with it, at both commits alike (`work/years-head.txt`, `work/years-base.txt`): at
   200% text, Right from the grid's first year (1978) leaves the grid for the month and year button
   ("October 2026"); Flutter's own directional step, not this unit's.

## Checked and sound

Logs are in `work/` unless named in `probes/`.

- T1, the trap closed: `verify_r2_empty` passes at the head (Tab and Shift+Tab go round Home, Patients and Start from the notice page, opened by touch and by Tab), fails at the base (`empty-head.log`, `empty-base.log`).
- T1, nothing moved is not handled: `_wrap` returns false with nothing in the scope and `!had` when the only stop already has the focus; `_atEnd`'s `stop` and `leaveFlutterView` return false; the unit's top-level, empty-page and dialog cases cover them. The other no-stop pages the unit lists match the routes in `app.dart` (only `/` and `/patients` are on the shell; the pushed notice pages have a back button).
- T2, a bar move builds nothing and moves in its key's own event: `verify_r2_cost` at the head, "rows built before 4, in the move's frame 4, after 4", the focus on Patients right after the key; two Tabs in one frame end on Start (`cost-head.log`); at the base both fail.
- T2, every press kept, in order, both ways and mixed: the unit's ten cases in "a Tab between two stops in no list goes at once; every press is taken, in turn (F2)" (Tab and Shift+Tab, two of each in one frame, Tab then Shift+Tab, two into the page, into and out of the results' list), read, and run at the head, 10 passed (`t2-group-head.log`); T1's group, 8 passed (`t1-group-head.log`).
- T2, the walks unchanged: the Tab-order walk (`verify_r_order_test.dart`, five runs) gives 1355 ORDER lines at each commit, identical; `walkdiff.py`: 90 walks SAME, none changed (`order-head.log`, `order-base.log`, `order-diff.txt`), New patient's and edit patient's with them, so Create patient and Update and save stay last, once a round. So T1, T3 and T4 change no walk either.
- T3, Tab into the years: `verify_r2_date` passes at the head (Day: opened at 1434 px showing 2007 to 2026, Tab lands on 2007, the grid moves to 1400; 320 px: 2010), fails at the base (1926); the unit's T3 group runs Day, 200% text and 320 px.
- T3, the year grid's arrows and Enter unchanged: from the first year shown, focused by code, Right, Down, Down, Left, Up, Up, Up and Enter give the same lines at both commits in all three runs (`years-head.txt`, `years-base.txt`; probe `verify_r3_years_test.dart`).
- T4, Patients at 200% text: `verify_r2_patients`' only change is the 11 Shift+Tab lines at 200% text, the ring's top from 110 (under the pinned search box) to 425.5; Day and 320 px the same (`patients-head.log`, `patients-base.log`). The unit's T4 group, its pinned-header kit case with it, passes (`probes/k1-fix-t4.log`, with K1's fix in the kit).
- T5: the chooser test runs at Day, 200% text and 320 px, with an exact list of the ten stops each way, so a missed condition or button fails it; with K1's fix applied it still passes (`probes/k1-fix-chooser.log`).
- T6, touch: the summary's and the sheet's touch cases pass at the head (the route's scope keeps the focus, Tab then goes in, ringed); the unit's `t6-tests-before.log` has the View's scope at the base.
- T6, keyboard: the focus stays on the button at the head in all six probe cases (`probes/verify_r3_refusal-head.log`), on the route's scope at the base; but see R1 for where the button is.
- T6, typing saved: `commitTyping` unfocuses only a node under an `EditableText` (a DateField's boxes are such boxes), so typing still saves; the unit's typing cases and the existing ones it names pass in the three files.
- T6, every other `unfocus()` in `apps/mobile/lib`: four left, `focus_ring.dart:254` and `:264` (`_atEnd`, from a child only) and `date_field.dart:28` and `:40` (a box being typed in only); none sends the focus above the route.
- The Next key: `verify_r2_next` lines identical at both commits (`next-head.log`, `next-base.log`).
- TalkBack's order: the semantics traversal is the same, line for line, at both commits: 291 SEM lines (Patients and New patient, top and scrolled, at Day, 200% text and 320 px; the summary and the correction sheet at Day and 320 px before and after a refusal, at 200% text before it) (`sem2-head.txt`, `sem2-base.txt`; probe `verify_r3_semantics_test.dart`).
- Accessibility of the touched screens: `summary_screen_test.dart` (25), `note_screen_test.dart` (28) and `correction_sheet_test.dart` (16) pass at the head; their `expectScreenOk` cases loop over every run (Day, Night run, High contrast, 200% text, 320 px) (`a11y-*.log`).
- Tests outside the unit's files: only the three encounters test files changed outside `test/design`, each by imports and one new group; no existing case was edited or removed.
- No new work every frame: the diff touches only `_Traversal` (per key press: one more peek, `_intoGrid`) and `_reveal` (per Tab reveal: two `getOffsetToReveal` calls); the ring's painter and its build are unchanged.
- V-R1 a to d, V-R2 a to c, the groups and the rest: w2fix-r2's verification probes run at both commits, all passing at both (findings 7, groups 4, risk 117, wrap 5, W1B 2, focus by code 1, scopes 1, room 1, on screen 6 and 12, R2 7, View scope 2), and their lines the same but for two things: W1B's focus node ids (`#...`), and on screen's 20 Shift+Tab lines on the Patients results at 200% text, where each row now shows from its top below the search box (429.5 to 1011.5, 46% shown) instead of its bottom (114 to 696, its top under the box): T4's change (`r-*-head.txt`, `r-*-base.txt`). That covers radio groups, the risk level dialog, the dropdown, a text field's arrows, pointer focus, autofocus and focus by code never scrolling or wrapping, and the routes keeping the focus (W3's Born sheet).

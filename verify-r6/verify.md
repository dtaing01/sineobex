# Verify R6: w2fix-r6 (F1 to F5, Q2, every screen's round) at 5aa6263

Worktrees (mine, detached; both removed at the end, clean, after copying the probes and their logs):
- head: /home/user/sineobex/.claude/worktrees/p6-w2-ver-r6 at 5aa6263577c958830df0edad3087daa08d5687ee
- base: /home/user/sineobex/.claude/worktrees/p6-w2-ver-r6-base at c5095089b0e98b757041951a53f286b8a06fea53

Probes: <scratch>/p6/verify-r6/probes/
(each probe's output beside it, `<name>-head.log` / `<name>-base.log`).
Work logs: <scratch>/p6/verify-r6/work/
"Base ring" below: c509508's focus_ring.dart put under the head's tests in the head worktree, restored after
(`run-basering.sh`). Each probe goes into `apps/mobile/test/design/` and imports `tab_kit.dart`. Every run was
one file at a time, under `nice -n 10` and a lock of my own (`run.lock`).

Status: done. Three findings, all minor; four limits; two questions.

## Findings

### V6-1 (minor). The round group's chart case at 100% text passes without the rule; question 3 has no test that holds it

- Where: `apps/mobile/test/design/tab_order_test.dart:209-213` ("the patient chart, its timeline past what
  its list lays out (<run>)") with `roundOnTallScreen` (`:37-55`) and `openChart`'s doc (`:133-135`); the
  report's "Tests (all fail at base on an assertion, pass at head)" (reports/w2fix-r6.md, card 1).
- Failure: the case presses Tab once, then takes the round on a 30000 px screen first. That screen lays
  the whole chart out, the timeline's chips with it, so the round at the phone's size meets a timeline
  laid out once (question 1's state), never F4's (chips never laid out). At 100% text (day, night,
  contrast) the base ring passes it (`work/baseRing-tab_order_test.log`: only "(day, 200% text)" and
  "(day, 320 wide)" fail). Yet a person meets F4 there: at c509508 the chart with 12 problems on the
  390 px phone at 100% text, as it opens, throws on 119 of 119 presses and the focus stays on Change
  flags (`probes/walk-base.log`, "WALK 12 problems ... 390 px, 100% text, as it opens: 119 errors, 119
  stuck"; the same with 20 problems and 6 allergies). So question 3 is "yes, at the base", fixed at the
  head (`probes/walk-head.log`: 0 errors, every round as the tall screen's, both ways), but no committed
  case at 100% text fails without the rule, and the report's "all fail at base" is false for three of
  the five runs. The doc's "as the fixture's own chart lies at 320 px or 200% text" holds for the open
  chart (the timeline unbuilt at both: `probes/q3-head.log`), not for what the case then measures.
- Probe: `probes/verify_r6_q3round_test.dart` (the same case, the phone's own round taken first, as the
  chart opens, then the tall round): head 5 of 5 pass (`probes/q3round-head.log`); base ring 0 of 5,
  each "Tab to InkWell "Change flags" threw" on press's exception check (`probes/q3round-basering.log`).
- New in this round (the case is this round's).
- Fix: take the phone's round first in the chart case (as the probe does), or add the probe's case at
  Day 100%. Tried: the probe passes at the head in all five runs and fails at the base ring in all five.
  The new group (`:410-417`) takes its rounds the same way (tall screen first); no screen in it keeps a
  row alive, so nothing there is hidden by it today.

### V6-2 (minor). Card 3's reason for the sheets it leaves out is false for three it names, and three popups are not listed at all

- Where: reports/w2fix-r6.md:209-217 ("Not added ... Each is a dialog or sheet of a few stops with no list
  Flutter lays out lazily, which is where every fault of these rounds has been").
- Failure:
  - Three it names are lists Flutter lays out lazily: the patient picker (`patient_picker.dart:82`, a
    `ListView(shrinkWrap: true)` holding the search field, Search and one `PatientRow` per hit, up to 20: 22
    stops), the Referrals sheet (`showReferrals`, `referrals_sheet.dart:95`; `ListView` at `:199`, one
    `_ReferralLine` per referral at `:211`) and Needs attention's visit chooser (`needs_attention_screen.dart:1140`;
    `ListView` at `:1147`, one `ChoiceTile` per visit at `:1156`). In the picker the rows past the list's cache
    are let go and built again with new focus nodes: a walk compared by node never comes back to the node it
    began on (`probes/screens-head.log`, "PICKER ... 250 stops (250 distinct ...)", the same at base).
  - Not in the table or the list at all: New patient's Preferred language menu (`intake_screen.dart:1450`,
    `DropdownButtonFormField`; Flutter's menu is a `ListView` of its 16 items, let go and built again the same
    way at 200% text and 320 px: 42 and 20 distinct nodes in 60 stops, `probes/dropdown-head.log`), the time
    picker (`features/forms/time_field.dart:48`) and a note's action menu (`encounter_screen.dart:263`).
  - Nothing breaks today: compared by the words each stop says, the picker (20 found) and the language menu
    go round both ways at Day, 200% text and 320 px, the same as on a tall screen, with no error and each stop
    ringed whole (the picker's rows at 200% are taller than what shows: each of the 40 has its top ringed), at
    head and at base (`probes/lazy-head.log`, `probes/lazy-base.log`). The fault is the reason, which left
    them unheld; and the group's helpers (`roundOnTallScreen`, `expectRounds`) compare focus nodes, so they
    could not hold these screens as written.
- Probe: `probes/verify_r6_lazy_test.dart` (DROP2, PICKER2; passes at head and base, every line the same);
  `probes/verify_r6_screens_test.dart` and `probes/verify_r6_dropdown_test.dart` (the node-compared walks,
  showing the nodes built anew).
- New (this round's report); the screens behave the same at base.
- Fix: correct the sentence and name the three popups; hold the picker and the language menu in the round
  group with a round compared by words (the probe's `walkByNames`), at Day, 200% text and 320 px. Tried: the
  probe's walk passes at the head in all six runs. Not tried: the Referrals sheet and the visit chooser (they
  need a seeded referral and several visits).

### V6-3 (minor). Card 3's reason for reaching the sign-in steps at the default size is inexact at 320 px

- Where: reports/w2fix-r6.md:200-201 ("the harness's sign-in screens can't be filled in at 320 px or 200% text
  by `enter` (their fields are laid out below the fold there; `Bad state: No element`)").
- Failure: at 200% text the kit's first `enter` ("Email", laid out at 944.5 on the 844 px screen) fails with
  `Bad state: No element`, as said. At 320 px every `enter` goes through (Email, Password, the code, New PIN,
  Type it again); the step that fails is the kit's `tapText('Save PIN')`: the PIN screen's Save PIN lies at
  721.5..777.5 on the 640 px screen, and the kit's scroll to it finds no element. The conclusion holds (the
  kit can't take the sign-in steps at those sizes, so the group signs in at the default size and then puts
  each screen at the run's size); the reason as written does not, at 320 px.
- Probe: `probes/verify_r6_signin_test.dart` (signs in the kit's way with the size or text set first):
  `probes/signin-head.log`.
- New (this round's report). Fix: reword ("at 200% text the Email field, and at 320 px the PIN screen's Save
  PIN, lie below the fold, where the kit's `enter` and `tapText` find no element"). Not tried (wording only).

## Limits

- L1, growth over a second is cut short. A section growing in above the focused button is followed
  whole for 300, 600 and 900 ms at 60 and 120 Hz; over 1200 ms the run ends at the second and row 15 is
  left at 836.5..884.5 (offset 419.5), over 2000 ms at 968.7..1016.7, NOT RINGED WHOLE at 60 and 120 Hz;
  at base every growth up to 2000 ms is followed to 464, ringed whole. No frames asked after at either.
  A person can't meet it in the app today: its only growth is the `ExpansionTile` at
  `patient_screen.dart:644` (Flutter's 200 ms); nothing else in lib/ grows (no AnimatedSize, SizeTransition,
  AnimatedCrossFade, AnimatedSwitcher), and Flutter does not lengthen its animations from the phone's
  animation-scale setting. The trade is the one F3 chose. Probe: `probes/verify_r6_grow_test.dart`
  (`grow-head.log`, `grow-base.log`).
- L2, the arrows fall back to Tab's order where a control has no place even after the lists are built
  whole (a grid's cell kept past what it lays out, a control Offstage or faded to nothing): from the last
  stop below such a grid, Down and Right wrap to the page's first stop ("above the grid"), as Tab does,
  where Flutter's own move would stay. As documented on `inDirection` (`focus_ring.dart:227-235`). The app
  has no grid, horizontal list, Offstage, Opacity or IndexedStack of its own (grep of lib/), so only
  Flutter's own (a route fading in, a hero flight) could meet it, for a frame or two. Probe: `probes/verify_r6_place_test.dart` (P5, P6, P9;
  `place-head.txt`, `place-base.txt`).
- L3, Right and Left from a focused control its list keeps alive past what it lays out (scrolled away by a
  wheel, the keyboard still up): nothing lies that way, the focus stays, and the control stays out of
  sight, NOT RINGED WHOLE, at head and at base. Tab, Shift+Tab, Down and Up from it go to the next control
  and ring it whole at the head. Probe: `probes/verify_r6_place2_test.dart` (`place2-head.log`,
  `place2-base.log`).
- L4, the focus put by code on a button under an open dialog, as lines go in above it in the same frame,
  leaves it out of sight, and the dialog's closing brings nothing back: row 15 at 904..952 on the 844 px
  screen, focused, NOT RINGED WHOLE, at the head with the dialog opened (0 replacements) or replaced once;
  at base the same for 0 replacements, while replaced once it jumped under the dialog (Q1J) and so showed
  after. A page instead of a dialog is brought back when it closes, at the head (row 15 has no place under
  an opaque page, and finding one is the return). By `_keep`'s rule a focus the app moves scrolls to
  nothing; in the app, code that moves the focus brings it on screen itself (`focusInView`,
  `patient_widgets.dart:250-262`) or moves it to a text field, which keeps its caret in sight (every other
  `requestFocus` in lib/), so I found no screen and action that reach it. Probe:
  `probes/verify_r6_away3_test.dart` (`away3-head.log`, `away3-base.log`).

## Questions

- Q1. R1 scrolls the list under an open dialog once a frame has passed after code put the focus back on
  the row: a dialog, opened or replaced once or twice, the focus put back on row 15 by code, three lines
  in above it a frame later: offset 84 -> 196 at the head and at base. Q1J holds only when the lines go in
  in the same frame as the focus. Under a page the head no longer scrolls (base did). By `_keep`'s rules
  this is R1 keeping a focused control in sight, which may be what is wanted; I found no app path that
  puts the focus under an open dialog. Probe: `probes/verify_r6_away2_test.dart` (`away2-head.log`,
  `away2-base.log`).
- Q2. "A focused chip losing its place" was probed with a row a list keeps alive (PLACE2), as the chart's
  `TimelineSection` is the app's only one, and on the chart through my walk after a scroll to the end and
  back and the F4 group's chip cases; I did not take a focused chip itself out of sight on the chart with
  a wheel and press each key there.

## Checked and sound

- Check 8: outside `test/design/`, only `summary_screen_test.dart` (+27) and `correction_sheet_test.dart`
  (+22) changed, each a new case appended at the file's end; no line of an existing case changed or
  removed; `patient_screen_test.dart` untouched.
- Check 1, the unit's new tests at the base ring: focus_ring_test 10 fail, each on its own check (three
  F1 cases and the two turned screens on `takeException` "Null check operator"; Q1J on its no-scroll
  check; R3 and the fill-in group and the page built under another on `takeException` `'hasSize'`; the
  pinned header "not pinned yet" on `expectRinged`). tab_order_test 8 fail (chart round at 200% and 320;
  F4 group: Tab and arrows at 200% and 320 on press's `'hasSize'` check, chip cases on order).
- Check 1, F4: own chart walk (`probes/verify_r6_walk_test.dart`): at the head 0 errors and 0 stuck
  presses, Tab's and Shift+Tab's rounds the same as the whole-page round, at 390 px 100% with 12 and
  with 20 problems + 6 allergies, 320 px 100% and 200%, 390 px 200%, as it opens and after a scroll to
  the end and back. verify-r5's charttab, chartwalk and chart320 at the head: no throw, the stops go on
  through the chart (`work/charttab-head.log`, `chartwalk-head.log`, `chart320-head.log`).
- Check 1, F1: verify-r5's turnthrow passes and turnscreens has 0 errors at the head
  (`work/turnthrow-head.log`, `turnscreens-head.log`).
- Check 1, F3: verify-r5's run probe, R3 with the ring asks 65 frames of 180 at the head (`work/run-head.log`);
  with the bound alone taken out (the `else if` at `focus_ring.dart:1121-1123`), R3's case fails on its own
  "frames asked for" check (`probes/bite-bound.sh`, `probes/bite-bound.log`); restored, the worktree clean.
- Check 1, F5: verify-r5's q1 probe 21 of 21 at the head, every line as at base but Q1J (offset 64 stays,
  row 15 out of sight under the open dialog, as intended).
- Check 1, F2: verify-r5's lead probe 18 of 18 at the head; L5c is brought back to 792..840, ringed whole
  (`work/lead-head.log`).
- Check 2, Offstage (P5): at the head Tab A to B, Shift+Tab A to C, each arrow to B or C, ringed whole; at
  base Tab went to the hidden control, unringed, and Up and Left stayed.
- Check 2, faded to nothing (P6): at the head every key goes to B, ringed whole; at base Tab and Down went
  to the faded control, unringed.
- Check 2, a grid with a cell kept past (P9): at the head Tab from below the grid passes over the kept cell
  (base: Tab to it, unringed); Shift+Tab, Up and Left go to cell 89, ringed whole; Down and Right as Tab
  (L2). The RenderFlex overflow lines are the probe's own row at the test font.
- Check 2, a focused control kept past its list (PLACE2): at the head Tab to "k two" (offset 960), Shift+Tab
  to row 29 (848), Down to "k two", Up to row 29, each ringed whole; lines said above it or at the list's
  top: no error, no scroll, the focus kept. At base Shift+Tab went to row 19 (over rows 20 to 29), Down and
  Up stayed, and both looks threw "Null check operator used on a null value". `_buildLists`' widening is
  what Down and Up go through there.
- Check 3, the router: the report's route table names every route in `app.dart` (`/starting` has nothing to
  focus; `/sign-in` and `/unlock` are held by the walk; the wound care note is walked forward only).
- Check 3, one added screen by hand (the Harm reduction note, `probes/verify_r6_screens_test.dart` HAND and
  `probes/verify_r6_hand2_test.dart`): at 200% text and at 320 px, 28 stops, back at the start, Shift+Tab
  the exact reverse, the tall screen's round the same by words (by node too at 320 px; at 200% its Continue
  is built anew between the two), 0 errors, every stop ringed whole; the same at base.
- Check 3, a kit reason: Home at 200% text (`probes/verify_r6_screens_test.dart` HOME200): Tab down from the
  bar meets both visit tiles; Shift+Tab back from Team setup passes over them to the bar's Start, at head
  and at base, as the test's comment (`tab_order_test.dart:308-311`) and the report say.
- Check 4: R3's run ends and its frames stop (above); the 300 ms growth is followed to 464 and ringed whole
  at 60 and 120 Hz, and focus_ring_test's 300 ms case passes; verify-r4's follow 3 of 3 at head and base,
  the same lines; 600 and 900 ms followed whole; over a second, L1.
- Check 5: AWAY2 (`probes/verify_r6_away2_test.dart`, by keys alone): a dialog or a page, opened, replaced
  once or twice, closed saying three lines above row 15: row 15 brought back (84 -> 196), ringed whole, at
  head and base; closed saying nothing: nothing scrolls, ringed whole; the focus put back by code with the
  lines in the same frame: nothing scrolls at the head for 0, 1 and 2 replacements (base jumped for 1 and
  2: Q1J's state). verify_r5_q1 matches base except Q1J.
- Check 6: `_leadOf`'s comment matches its code (Flutter's offset when finite; else, down the screen and
  growing forward, `precedingScrollExtent` + the sliver parents' offsets + the box's top in the pivot).
  PIN (`probes/verify_r6_grow_test.dart`): the header not pinned (status lines 0 -> 10, 0 -> 40, 20 -> 0)
  and pinned (0 -> 3, 0 -> 60, 20 -> 0, 20 -> 10), content above growing and shrinking: the button in the
  header ringed whole after each, at the head; at base 0 -> 10, 0 -> 40 and pinned 0 -> 60 lose it (not
  followed; the header not found).
- Check 7: the order walk 90 of 90 the same at base and head (`work/c7-order-diff.txt`); verify_r_semantics
  (164 lines) and verify_r3_semantics (291) identical at both (two r3 cases fail at both in the probe itself,
  "No element"); the on-screen probes 6 of 6 and 12 of 12 at both, lines identical; verify-r5's defer (D1
  fails identically at both, the probe's own count), scroll, reveal and sheet3 the same at both; flags
  passes at the head where base threw at 320 px 200% (F4); lead L3 fails at base, L5c brought back at the
  head (F2); q1 the same but Q1J.
- Check 7, every file that calls `expectRinged`, `expectTopRinged` or `expectWhole`, at the head, whole:
  focus_ring_test 130, tab_order_test 172, tab_round_test 16, correction_sheet_test 58, note_screen_test 29,
  summary_screen_test 29, patients_screen_test 64; and patient_screen_test 44. All pass
  (`work/h7-*.log`).

# w2fix-r3: Tab never stuck, never slow, never lost

Branch `p6/w2fix-r3` (worktree `.claude/worktrees/p6-w2fix-r3`), base 2fb0fd0. Backup pushes to
`claude/p6-wip-w2fix-r3` after each commit, each after a clean secret scan of base..HEAD. Scratch:
`<scratch>/p6/w2fix-r3/`
(logs, `bites.json`, `tools/bite.py`, probes under `probes/`).

Status: done. T1 to T6 done (T2, T3 and T6 each with a departure, with its evidence); every check
exits 0; the phone's whole suite passes (4285, 29 skipped); every bite of this round and every
earlier ring bite run here bites; the walks, TalkBack's order and the verification's probes match
the base but where a card meant them to change. Head 58147c908094e45977db54db600cef5640d8173e.

## Commits

| SHA | Subject |
|---|---|
| 892ed45 | Never leave Tab resting on a page with nothing to focus (F3) |
| 520e802 | Build a page's lists only for a Tab into or out of one, and keep every press (F2) |
| 6d50e40 | Test that a press taken after a wait starts where that move left the focus (F2) |
| 239e1e2 | Leave grids as they stand and enter one at the first stop it shows (F1) |
| 930c2d8 | Show a stop taller than its list's room by its top, both ways (question 1) |
| 72be1cc | Run the conditions chooser's Tab rounds at 200% text and 320 px too |
| 9bbd75b | Save what is typed without taking the focus from a button or a page |
| 58147c9 | Keep the summary's and the correction sheet's buttons when a refusal is said |

## T1 (F3, major): a page with nothing to focus never holds Tab. Done

**Change** (`apps/mobile/lib/design/widgets/focus_ring.dart`):
- `_step`: a focused scope with nothing in it to focus is at its end, so its edge applies
  (`_atEnd`): a page on the shell's navigator goes on to the bar, both ways. A scope that holds
  stops but has had none focused takes Flutter's own first (last) step, then `_passOver`.
- `_atEnd` (new, split out of `_step`): the edge's three ways from a child or from the scope itself.
  From the scope itself with `parentScope` it asks the scope round it for its next (previous) stop.
- `_passOver` (new): after a step or a wrap lands on a scope with nothing to focus, it steps on from
  that scope in the scope round it, as if it weren't there.
- `_wrap`: passes over a nested scope with no stop (`_passOver`); with nothing in the scope at all
  it leaves the focus where it is and does not take the key (the guard also stops the recursion
  `_wrap -> _passOver -> _step -> _atEnd -> _wrap`).
- `_holdsStop` (new): whether a scope holds a stop that is not itself a scope.

**Tests** (`apps/mobile/test/design/tab_round_test.dart`, group "a page with nothing to focus never
holds Tab (F3)"): the Patients tab as a notice (role without `patients.view`), opened by touch, Tab
and Shift+Tab go round Home, Patients and Start at every press, ringed, never resting on the page;
from Home (Tab) and from Start (Shift+Tab) the same; a top-level page with nothing to focus, a
top-level page holding only an empty page, and a dialog with nothing to focus: the key is not taken
and the focus stays where it is (no exception). The verification's four probe cases are the first
four. All four failed at the base for the right reason (focus resting on the page's scope).

**Bites** (`bites.json`, log `bites-t1.log`, all bite): `t1-scope-at-end` and `t1-on-to-bar` ("press
1 left the focus where it was"), `t1-pass-over` ("press 3 rests on" the page's scope),
`t1-wrap-nowhere` (`Expected: null`, `Actual: StackOverflowError` through `takeException`).

**Other pages that can show no stop** (checked by reading the code; the first by test):
- The Patients tab's notice (`PatientsGate`), tested.
- The Patients tab frozen or closed (`unreadable()`: `FrozenNotice` or nothing): the same shell
  page, the same path as the tested notice.
- Home while not unlocked (`SizedBox.shrink`): transient, the same shell path.
- `/starting` (top-level, a spinner only): a top-level page with nothing to focus, the tested case
  (key not taken, focus kept).
- Pushed pages that show a notice instead of their content (patient screen "This patient isn't on
  this phone…", problem screen, ID card "Open the chart first.", note screen, visit not on phone):
  each has an app bar with a back button, so each holds a stop.

## T2 (F2): build lists only for a move into or out of one; keep every press. Done

**Change** (`focus_ring.dart`):
- `_buildLists` peeks first. It builds (and the move waits a frame) only when the stop the move
  leaves or the one Flutter's step goes to, as the lists stand, is in a list the other is not in;
  or when that step finds no stop (the wrap) or a page with nothing to focus (which T1's pass-over
  goes on past, to a stop the peek can't see). A move within one list, or between two stops in no
  list, goes at once in the key's own event.
- **Departure from the card, with evidence:** between two stops in no list it still builds when a
  list in the scope has children unbuilt and none of its stops built. Such a list is invisible to
  the peek, which would step straight over it. New patient at 200% text, scrolled to its top, is
  one: the consent script fills everything the list builds, the route's only stops are the back
  button and Create patient (probe `probes/probe_t2_test.dart`: "BUILT STOPS 2: Create patient |
  back"), and with the card's rule alone Tab from the back button goes to Create patient, skipping
  the whole form (bite `t2-unbuilt-stops`: `Actual: 'InkWell "Create patient"'`). A list with any
  stop built is one unit in the order (its scroll view's group), so the peek would have met it.
- `_move`: a press that comes while a move waits is kept (`_Moves.pressed`), not dropped.
- `_takeWaiting` (new): after the waiting move's frame, the kept presses are taken one at a time,
  in the order they came, each in a microtask of its own so the focus has reached where the last
  one sent it (focus changes are applied in a microtask). One that needs a build of its own waits
  for it and holds the rest.
- Doc comments of `_buildLists`, `_peek`, `_moves` and `_move` say what the code does.

**Tests** (`apps/mobile/test/design/tab_order_test.dart`, group "a Tab between two stops in no list
goes at once; every press is taken, in turn (F2)"; helpers `sendTab`, `inOneFrame` and `builtRows`
in the same file):
- Tab from Home to Patients, and Shift+Tab from Start to Patients, with 20 results and only some
  built: the focus moves in the key's own event (before any frame) and no row is built.
- Two Tabs in one frame from Home end on Start (Patients, then Start); two Shift+Tabs from Start end
  on Home; a Tab then a Shift+Tab from Home end back on Home.
- From Clear search (the pinned header's last stop; Born is the first child of the results' list,
  so the first press enters the list and waits): two Tabs give Born, then the first row; a Tab, a
  Tab and a Shift+Tab give Born, the first row, Born (in the order sent); a Tab then a Shift+Tab
  give Born, then Clear search.
- Two Tabs in one frame from Start, the first coming round into the page and waiting: the search
  box, then Clear search (the second goes on from where the first left the focus).
- New patient at 200% text, its list at its top with none of its stops built: Tab from the back
  button comes to the consent radios, not Create patient.
- `tab_round_test.dart`: a page with nothing to focus between a button and a long list scrolled
  down: Tab past it, and Tab on from it, come to the list's first row, built and on screen.

At 892ed45 (T1 only) the eight card cases failed for the right reason (focus still on Home or
Start after the key; the second press missing); the New patient and pass-over cases passed (they
guard the narrower build). The Start case failed there too (`Actual: [search box]` only).

**Bites** (`bites-t2.log`, all bite, each on an assertion):
- `t2-no-list-at-once` (always build between two stops in no list): `Actual: 'NavigationDestination
  " / Home"'`.
- `t2-unbuilt-stops` (never build between two stops in no list): `Actual: 'InkWell "Create
  patient"'`.
- `t2-unseen-past-scope` (a page with nothing to focus counted as a seen stop): `Actual: 'InkWell
  "Demo: row 5"'`.
- `t2-keep-press` (drop a press that comes while a move waits) and `t2-take-after-wait` (never take
  them): the four one-frame cases that wait, each with only its first stop.
- `t2-in-order` (take the last kept press first): `Actual: [Born, Clear search, Born]`.
- `t2-after-focus-moved` (take kept presses at once, not after the focus has moved): `Actual:
  ['NavigationDestination " / Home"']`.

**Earlier bites this touches**: `w2-build-lists`' `old` line changed (re-pointed in
`bites-earlier.json`, same rule: no list is built whole); `w2-step-after-build` is unchanged.

## T3 (F1): Tab into the date picker's year grid enters it where it stands. Done, with one addition

**Change** (`focus_ring.dart`):
- `_unbuilt`: a grid (`RenderSliverGrid`) is never built whole. A move into the year grid goes at
  once, in the key's own event, and builds none of its years.
- `_intoGrid` (new), asked in `_step` before Flutter's own step: a step into a grid from outside it
  goes to the first stop the grid shows (the last, back), in the grid's own order (its children's
  order, which is its reading order whichever way its rows run). A step inside a grid, or to no
  grid, is Flutter's own.
- **Departure from the card, with evidence:** the card asked for the build to leave grids alone, or
  a route-based rule. Either alone fails the card's own test. With the build leaving the grid
  alone, Tab from the month and year button lands on 1992 in Day, four rows above the first year
  the grid shows (bite `t3-into-grid`: `Expected: contains <1992>`, the grid opened on 2007 to
  2026). Each scroll view's stops are one unit in the order (W2's `_ScrollStops`), so Flutter's step
  goes to the first year *built*, and a grid builds rows past what it shows: the dialog's scope
  held 35 years, 1992 to 2026, when the grid opened (probe `probes/probe_t3_test.dart`). A rule by
  route leaves that order as it is. So the step into a grid is the ring's: the first stop it shows.

Where Tab lands now, from the month and year button: Day 2007 (opened on 2007 to 2026; the grid moves
34 px, 1434 to 1400, to give the ring its room), 200% text 1978 (opened on 1978 to 1987), 320 px 2010
(opened on 2010 to 2026; 1485.5 to 1452 px). At 2fb0fd0: 1926 in all three, the grid scrolled to its
top. Before W2 (0386cf7, the verifier's base): 2005, the grid moved 86 px.

**Tests** (`tab_order_test.dart`, group "Tab into a grid enters it where it stands (F1)"):
- Add problem's calendar at Day, 200% text and 320 px: Tab from the month and year button lands on
  the first year the grid opened on (those it shows, wholly or in part, taken from where each
  year's own node is), ringed; Shift+Tab from there goes on up the grid to the year before it,
  built but not shown, ringed on screen.
- Tab into the years goes in the key's own event (no frame drawn), and the grid's first year, 1926,
  is never built.
- A plain grid of 90 cells scrolled to its middle: Tab from the button above and Shift+Tab from the
  button below come in at the first and last cells it shows; a step on from each, the way it came,
  goes to the next cell in the grid's order, built past what shows. (The app's date fields never
  have years built below those shown, so this is the only case of Shift+Tab into a grid.)
- All five fail at 6d50e40 for the right reason (`t3-before.log`): Tab lands on 1926 in all three
  runs; the move waits for its frame (`Expected: not null`, the focus still on "October 2026");
  the plain grid's Tab lands on cell 0.
- `routerPage` moved from `tab_round_test.dart` into `tab_kit.dart`, shared by both files.

**Bites** (`bites-t3.log`, all bite, each on an assertion):
- `t3-grid-left-alone` (build grids whole again): `Expected: not null`, `Actual: <null>`, the focus
  still on "October 2026" with no frame drawn.
- `t3-into-grid` (no step into a grid of the ring's own): Day `Expected: contains <1992>`; plain
  grid `Expected: <36>`, `Actual: <30>`.
- `t3-inside-grid` (the ring's step also inside a grid): Shift+Tab from 2007 `Expected: <2006>`,
  `Actual: <2026>`; plain grid `Expected: <35>`, `Actual: <53>`.
- `t3-grid-shown` (any built stop, not only those shown): `Expected: contains <1992>`; `Expected:
  <36>`, `Actual: <30>`.
- `t3-grid-order` (last for first): `Expected: <2007>`, `Actual: <2026>`; `Expected: <36>`, `Actual:
  <53>`.

**The date picker otherwise unchanged:**
- The verifier's `verify_r2_date_test.dart` passes at the head (Day 2007, 320 px 2010;
  `t3-date-probes.log`).
- w2fix-r2's `verify_r_date_test.dart` at 2fb0fd0 and at the head (`t3-date-probe-r-base-full.log`,
  `t3-date-probe-r-full.log`, lines diffed in `date-base.txt` and `date-head.txt`): every line is the
  same but the year grid's (Tab round of the day view both ways, the day grid's arrows, Enter on a
  day, Tab out of the grid). The probe's own `_TypeError` (it casts the field's `EditableText` to
  `Text` after the dialog closes) happens at both.

**Earlier bites this touches**: `w1-wrap-reveal`'s `old`, `requestFocusCallback(stop);`, is now
found twice (the step into a grid focuses through the same callback); re-pointed in
`bites-earlier.json` to the same line of `_wrap` (same rule: the wrap reveals the stop it comes
round to).

**Cost:** the step peeks once more per press, to see whether it goes into a grid. A Tab's own event,
40 presses, two runs each (`t3-cost.log`): Patients results median 2.9 and 3.5 ms with it, 3.1 and
2.0 ms without; New patient at 200% text 1.8 and 3.0 ms with, 2.9 and 1.7 ms without. No change past
the noise.

## T4 (question 1): a stop taller than what its list shows shows its top, both ways. Done

**Change** (`focus_ring.dart`, `_reveal`): before the scroll, it asks the nearest list down the screen
(`_listAround`, a vertical `RenderViewportBase`) for Flutter's two places for the stop with its
ring's room, by its top and by its bottom (`getOffsetToReveal` at 0 and 1). Their difference is what
the list shows, less a pinned header (Flutter's own `maxScrollObstructionExtentBefore`, which is
protected), less the stop's height. Below zero, the stop is taller than that, and only its top part,
as tall as what shows, is revealed, so it lines up by its top whichever way the key went. A stop that
fits, or one in a pinned header (Flutter gives an endless place for it), is revealed as before.

**Kit** (`tab_kit.dart`): `_visibleAround` now takes off what a list holds under a header pinned at
its top (a sliver before the stop's own with a scroll obstruction), so `expectRinged` fails a stop
the search box covers; a stop in the header itself is not cut. `expectTopRinged` (new) checks a stop
taller than what shows: its ring's top edge at the top of what shows, its top shown, and its first
line within what shows.

At 200% text the Patients rows are 582 px tall and 274.5 px shows below the search box. Tab down put
each row's ring top at 425.5, the box's bottom; Shift+Tab now does the same (it put it at 110, under
the box, with the name hidden).

**Tests** (`tab_order_test.dart`, group "a row taller than what its list shows below the pinned search
box shows its top, both ways (question 1)"):
- The Patients results, Tab from Born down to Demo Person 21 and Shift+Tab back up to Demo Person 10:
  at 200% text each row's top, its name and its ring's top edge show just below the search box, both
  ways; in Day and at 320 px every row shows whole and ringed, both ways (with the kit's new cut).
- A row scrolled by hand 20 px under the pinned search box and focused by code (which scrolls
  nothing) fails `expectRinged`.
- At 239e1e2 the 200% case failed on its first Shift+Tab (`Expected: a numeric value within <0.5> of
  <425.5>`, `Actual: <110.0>`, Demo Person 20); its Tab-down half passed there, so Tab down is
  unchanged. Day and 320 px passed there too.

**Bites** (`bites-t4.log`, both bite):
- `t4-top-part` (never cut the room): `Expected: a numeric value within <0.5> of <425.5>`, `Actual:
  <110.0>`.
- `t4-kit-pinned` (the kit counts no pinned header): `Expected: throws <Instance of 'TestFailure'>`,
  `Actual: <Closure: () => void>`, `returned <null>`.

The axis check in `_listAround` (a list down the screen, not one across it) has no bite: no list in
the app scrolls sideways with a stop in it taller than the list down the screen round it, so no case
can tell the two apart.

**Earlier bites this touches**: `r1-reveal-room`'s `old` (the room's `inflate`) moved into the new
`room` line; re-pointed in `bites-earlier.json` (same rule: the reveal makes room for the ring).

## T5 (question 2): the conditions chooser's rounds at every size. Done

**Change** (test only, `tab_order_test.dart`): the V-R2 c case runs in Day, at 200% text and at
320 px (one `testWidgets` per run; the name keeps "the conditions chooser: Shift+Tab from the first
condition comes round to Done and Cancel (V-R2 c)" at its start, so the earlier ring bites that name
it still find all three). From Condition 0 it goes ten presses each way:
- Shift+Tab: Done, Cancel, Conditions 7 down to 0;
- Tab: Conditions 1 to 7, Cancel, Done, Condition 0.

Every stop stays in the dialog (`focusWithin`) and shows whole, ringed (`expectRinged`, named
"Shift+Tab n" / "Tab n"). The rounds match `verify-r2/work/sheet-head.log` (Day): Conditions 0 to 7,
Cancel, Done, Condition 0 again; Done, Cancel, Conditions 7 to 0. All three runs pass at 72be1cc.

The chooser is an `AlertDialog(scrollable: true)` over a `Column`: every condition is built, at every
size, so the list's building (W2's `_buildLists`) plays no part here (a probe bite that builds no list
fails none of the three). What differs is how far it scrolls: Condition 7 starts at 960.5 in Day,
1870.5 at 200% text and 1012.5 at 320 px, off screen in all three.

**Bites** (`bites-t5.log`, both bite in all three runs):
- `t5-rounds-ringed` (the policy reveals nothing: no `requestFocusCallback: _reveal`): `Expected:
  true`, `Actual: <false>`, "Shift+Tab 3: InkWell " / Blue · Demo: Condition 7" at
  Rect.fromLTRB(64.0, 960.5, 326.0, 1075.5)". The Day-only case as it was at 2fb0fd0 passes with the
  same bite (`t5-probe-bites3.log`): its order check alone did not see a stop left off screen.
- `t5-wrap-ringed` (the wrap focuses without revealing): `Expected: true`, `Actual: <false>`, "Tab 10:
  InkWell " / Blue · Demo: Condition 0" at Rect.fromLTRB(64.0, -176.0, 326.0, -61.0)" (the Tab round
  only).

## T6 (w2fix-r2's question 3): saving what is typed never moves the focus off the page. Done, with one addition

**The fault, reproduced** (`t6-before.log`, `t6-before2.log`, probe `probes/probe_t6_test.dart`):
- On the summary and the correction sheet, a touch on Complete (refused: a note changed under it) or
  on Save the correction (nothing changed) with nothing focused sent the focus from the route's scope
  to the View's scope; two Tabs after it left it there, and a tap on the sheet's heading did not
  bring it back.
- From the keyboard, the press moved the focus from the button to the route's scope: on the note,
  back from the summary that Continue opened, the focus was on the note's scope, not Continue.
- On the note screen, a touch on Continue or Save & Close was not stuck: each opens another route,
  which takes the focus, and Tab went into it at the base too.

**Change** (9bbd75b):
- `commitTyping` (new, `lib/features/forms/date_field.dart`, beside `commitTypedDate` and in its
  idiom): unfocuses the primary focus only when it is inside an `EditableText`, then waits a turn as
  before; any other focus is left where it is.
- The three lines call it: `note_screen.dart` `_flushTyping` (now `=> commitTyping()`),
  `summary_screen.dart` `_flushTyping` (the same), `correction_sheet.dart` `_save`'s first lines
  (`await commitTyping();`). Each file gains the one import.
- The `isoDate` doc line, which sat above `commitTypedDate`'s doc, moved back to `isoDate`.
- Kit: `tabInto(tester, finder)` (Tab until the focus is inside what a finder finds).

**Addition, outside the owned lines** (58147c9; `summary_screen.dart` `_body`, `correction_sheet.dart`
`build`): with the helper alone, a keyboard press of Complete left the focus on Add referral, and of
Save the correction on the patient's request switch (`Actual: <false>`, `InkWell " / Add referral"`,
`InkWell "The patient asked for this change"`). Each screen is one `ListView(children: ...)`, whose
children are matched by place; the line saying why goes in above the buttons, so the button's place
holds an `ErrorMessage`, the button is built anew, its focus node (which had the focus) is disposed
with the old element, and Flutter gives the focus to the control focused before it. It can't be
settled at the root: the helper leaves the focus alone, and the button that held it is gone. The
fix keys the buttons a refusal moves: Complete (`summary.complete`), Save the correction
(`correction.save`), Make the change (`correction.change`), Record that it was declined
(`correction.declined`); the list then moves each element with its key. Save & Close on the summary
is not moved by a refusal (only Complete sets one) and is not keyed.

**Tests** (new, in each screen's own test file):
- `note_screen_test.dart`, group "saving what is typed takes the focus only from a box":
  - "Continue pressed with nothing on the note focused, by touch: the summary opens, and Tab goes into
    it": the note's scope has the focus first; passes at the base too (the push gives the summary the
    focus), kept as the touch case.
  - "Continue pressed from the keyboard keeps the focus: back from the summary, it is on Continue,
    ringed" (back by the summary's back button, from the keyboard).
- `summary_screen_test.dart`, the same group:
  - "Complete pressed with nothing on the summary focused, by touch: it says why, and Tab goes into the
    summary": the scope keeps the focus, then Tab goes onto the page, ringed.
  - "Complete pressed from the keyboard: it says why, and the focus stays on it, ringed": the ring is
    checked drawn round Complete, not whole on screen, because the refusal line moves the button down
    (here 832 to 880 against a bottom of 844). See open questions.
  - "Save & Close pressed from the keyboard, its question cancelled: the focus is back on it, ringed"
    (a locked assessment with an addition; Leave what you added?, Cancel from the keyboard).
- `correction_sheet_test.dart`, group "saving takes the focus only from a box being typed in":
  - "Save pressed while the answer’s box is still being typed in: what it holds is the change".
  - "Save pressed with nothing in the sheet focused, by touch: it says why, and Tab goes into the
    sheet".
  - "Save the correction / Make the change / Record that it was declined pressed from the keyboard: it
    says why, and the focus stays on it, ringed" (three cases).
- Before the fix (`t6-tests-before.log`): every keyboard case failed with the focus on the route's
  scope; both touch cases failed with `Actual: FocusScopeNode ... (View Scope [PRIMARY FOCUS])`; the
  note's touch case and the sheet's typing case passed.
- What a box being typed in holds is still saved; the existing tests that hold it: `note_screen_test`
  "Save & Close while typing keeps what was typed, opens the chart and syncs"; `summary_screen_test`
  "Complete and sign: the assessment typed, every note signed, the chart opens", "once a note is
  finished the assessment is locked; what is added goes with Complete" and "a Complete pressed while
  typing, when a note also changed: says so and finishes nothing". None did for the sheet, so the
  typing case above is new.
- The whole encounters folder passes with both commits (373 tests, `t6-encounters.log`).

**Bites** (`bites-t6.log`):
- `t6-only-typing` (the helper unfocuses whatever has the focus): bites each of the eight cases that
  failed before the fix, e.g. `Expected: FocusScopeNode ... (_ModalScopeState<dynamic> Focus
  Scope)`, `Actual: ... (View Scope [PRIMARY FOCUS])`.
- `t6-typing-saved` (the helper unfocuses nothing): bites the sheet's typing case (`Found 0 widgets
  with text "Correction saved"`) and "Complete and sign: the assessment typed" (`Expected: 'Demo:
  viral, rest and fluids'`, `Actual: <null>`). It does not bite "Save & Close while typing" on the
  note: both of the note's actions leave the screen, and a box saves on its own as its screen goes
  or the next route takes the focus, so no case there can tell. Nor "a Complete pressed while typing,
  when a note also changed", which is refused either way.
- `t6-summary-key`, `t6-correction-save-key`, `t6-correction-change-key`, `t6-correction-declined-key`
  (each key taken off): each bites its keyboard case, the focus on the control before it
  (`InkWell " / Add referral"`, `InkWell "The patient asked for this change"`, `InkWell "Make the
  change"`).

## Earlier ring bites (`bites-earlier.json`)

`<scratch>/p6/w2fix-r3/bites-earlier.json`:
all 54 as one list (w2fix-r2's 7, w2fix-r's 17 as re-anchored, the wave's 30 ring bites), each
with a `from` naming its file. Every `old` is found exactly once at 58147c9. Three are re-pointed;
each keeps the old pair under `was` and says why under `repointed`:
- **`w1-wrap-reveal`** (T3 moved it): T3's step into a grid added a second
  `requestFocusCallback(stop);` (in `_step`), so the old line is found twice. The anchor now takes in
  the line above it, `final had = stop.hasPrimaryFocus;`, which only `_wrap` has. Same line, same
  mutation: the wrap focuses its stop without the reveal, so the stop it comes round to is not
  scrolled on screen. Bites all three tests ("only ... shown", the row at `Rect.fromLTRB(NaN, ...)`).
- **`w2-build-lists`** (T2 moved it): `_buildLists` now gathers the unbuilt lists, then widens their
  viewports, so the `if` that opened a block is one line that adds to `unbuilt`. The same condition
  is made false the same way (`&& child.attached == false`): no list is counted unbuilt, nothing is
  widened, and no move waits for a list to build. Bites all four tests (New patient's wrap misses
  its consent radios; the Patients results, edit patient and New patient at 200% walk in the wrong
  order).
- **`r1-reveal-room`** (T4 moved it): the reveal's room is now a variable, cut to the top part of a
  stop taller than its list shows, so the `rect:` argument is gone. The same inflation is taken out
  (`var room = Offset.zero & box.size;`): the reveal shows the stop's box but not its ring (for a
  stop that fits, the cut changes nothing). Bites all four tests, each 4 px short (the ring's
  offset and width).

`w2-step-after-build`, whose `old` sits in the waiting move's callback that T2 extended, is
unchanged and still the same rule (the move that waited is taken after the build; T2's kept presses
come after it).

**Run at the head** (`bites-earlier.log`, by `tools/bite.py`): the 48 that change ring files, 65
tests, all bite. 64 fail on an assertion; `r-guard` ("a control whose place never settles") fails
with "pumpAndSettle timed out", its rule's own failure (the ring repainting every frame), which the
script counts as an error because it looks only for assertions; run again by hand on a clean tree
(`bite-r-guard-head.log`), the same. The six that change sync files are listed under "What couldn't
be done".

**This round's own bites at the head:** T1 to T4's 18 (32 tests) ran again at 58147c9, as T2 to T4
changed `focus_ring.dart` after the first ran (`bites-head-t1-t4.log`, `bites-head-t1-pass-over.log`):
all bite. (One test of `t1-pass-over` first came out NO-BITE because I restored the file by hand
while that bite was running; run again alone, both its tests bite.) T5's and T6's ran at commits
whose files are the head's.

## Signatures and shared files

- `Future<void> commitTyping()` (new, `apps/mobile/lib/features/forms/date_field.dart`, beside
  `commitTypedDate`): saves what a box being typed in holds by taking the focus from it, only when
  the primary focus is inside an `EditableText`, then waits a turn. Callers: `note_screen.dart`
  `_flushTyping`, `summary_screen.dart` `_flushTyping`, `correction_sheet.dart` `_save`. A later
  screen whose button acts on what is typed calls it rather than `primaryFocus?.unfocus()`, which
  sends the focus above the route when nothing in a box has it.
- Keys in two screen files, outside the owned lines (T6's addition): `ValueKey('summary.complete')`
  on the summary's Complete (`_body`), and `ValueKey('correction.save')`,
  `ValueKey('correction.change')`, `ValueKey('correction.declined')` on the correction sheet's three
  buttons. I4-hook puts a Supplies row above Complete in `summary_screen.dart` (design 13.4): the key
  keeps Complete, and the focus on it, as rows come and go above it.
- Kit (`apps/mobile/test/design/tab_kit.dart`):
  - `Future<void> tabInto(WidgetTester tester, Finder target, {int max = 150})` (new, T6).
  - `void expectTopRinged(WidgetTester tester, String what, Finder words)` (new, T4).
  - `Future<void> routerPage(WidgetTester tester, Widget page)` (moved from `tab_round_test.dart`,
    T3; unchanged).
  - `_visibleAround` takes off what a list holds under a header pinned at its top, so
    `expectRinged` fails a stop the header covers, in every test that calls it (T4). Every existing
    caller passes.
- `focus_ring.dart`, all private: `_atEnd`, `_passOver`, `_holdsStop` (T1); `_buildLists` peeking
  first, `_Moves.pressed`, `_takeWaiting` (T2); `_intoGrid`, `_unbuilt` leaving grids alone (T3);
  `_reveal`'s room cut for a tall stop, `_listAround` (T4). No public signature changed.

## The walks, TalkBack's order and the date picker, base against head

Each probe ran in my worktree at the head and with `apps/mobile/lib` checked out at 2fb0fd0 (then
restored; `git status` clean after), its copy in `test/design/` deleted after.
- **Tab order:** w2fix-r2's `verify_r_order_test.dart` (the verification's 45 walks, each both
  ways). All 90 the same stop for stop, each coming back to its first (`order-base.log`,
  `order-head.log`; `order-diff.txt`: 90 SAME). As expected: no walk passes a year grid or a page
  with nothing to focus, and a walk records the order, not where each stop shows.
- **TalkBack:** w2fix-r2's `verify_r_semantics_test.dart`: 164 SEM lines at each, identical
  (`sem-base.txt`, `sem-head.txt`). No semantics node, label, flag or order changed: the keys and
  `commitTyping` add no node, and the ring's rules are traversal only.
- **The date picker:** see T3 (every line of w2fix-r2's date probe the same but the year grid's).
- **The verification's probes for what must keep working** (`must-keep/`, run by
  `run-must-keep.sh`: `verify-r2/probes/verify_r2_{cost,empty,next,patients}` and w2fix-r2's
  `verify_r_{onscreen,onscreen_big,findings,groups,sheet,risk}`, the kit the head's in both runs).
  All ten pass at the head; at the base `cost` and `empty` fail (F2, F3) and the rest pass. Their
  printed lines, base against head:
  - The same, line for line: `next` (the Next key from New patient's fields, in Day, at 200% text
    and at 320 px, never wrapping), `findings` (V-R1 a to d, each stop on screen), `groups` (the
    risk level dialog, the language dropdown, a text field's arrows, the Born sheet), `risk` (the
    risk level choices by keyboard, 450 lines), `sheet` (the Change flags sheet's and its conditions
    chooser's rounds both ways, in Day, at 200% text and at 320 px), `onscreen` (every stop of six
    screens on screen with its ring's room, in Day); and `onscreen_big` (the same six at 200% text
    and 320 px) but for the lines below.
  - Changed as the cards meant, and only so: `cost` (F2: a move between two of the bar's stops
    builds no rows, 4 before and in the move's frame where the base built 20, and focuses in the
    key's own event; two Tabs from Home end on Start, not Patients); `empty` (F3: from the bar and
    from the notice, every press moves round Home, Patients and Start, where at the base the focus
    came to rest on the page's scope and stayed there); `patients`' 11 "200% text Shift+Tab" lines and
    `onscreen_big`'s 20 "patients, 200% text, back" lines (T4: each row now lines up by its top just
    below the search box, ring 425.5 down, where the base put its top under the box, ring at 110).

## Stale design lines

The design (`docs/design/phase-6-orders-inventory-alerts.md`) has no As built text for wave 2 yet,
so no line of it describes the rules T1 to T4 changed (how lists are built, the wrap, grids, the
reveal's room). What this round makes stale or leaves out:
- **13.4, IF-ring's row, Files:** "`phone/design/tokens.dart` (`focusRing`), `phone/design/theme.dart`
  (...), `phone-test/design/contrast_test.dart` (...), `phone-test/design/focus_ring_test.dart` (...)".
  The unit as built also holds `phone/design/widgets/focus_ring.dart` (wave 2 on), the kit and the
  round and order tests, and now `commitTyping` in `phone/features/forms/date_field.dart`, the lines
  of `note_screen.dart`, `summary_screen.dart` and `correction_sheet.dart` that call it, the four
  button keys, and cases in those screens' tests.
- **13.2, the files more than one unit edits:** no line names
  `apps/mobile/lib/features/encounters/summary_screen.dart`. This round changes it (`_flushTyping`,
  Complete's key) before I4-hook does (the Supplies row above Complete, 13.4): "IF, then I4-hook".
- **Status, IF's row:** "Not started | Nothing (wave 2)" (the coordinator's, at landing).

## Checks, at 58147c9

| Check | Exit | Result |
|---|---|---|
| `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck` | 0, 0, 0 | no lint output; "All matched files use Prettier code style!"; no type errors (`final-lint.log`, `final-format.log`, `final-typecheck.log`) |
| `node tools/phi-guard.mjs` | 0 | "PHI guard: 1231 files clean" |
| `node tools/card-check.mjs` | 0 | "Task card check: 3 cards clean" |
| `node tools/decisions-check.mjs` | 0 | "355 markers clean, 95 naming their row and 260 by rule" (this round adds no marker) |
| `git diff --check 2fb0fd0..HEAD` | 0 | nothing |
| Phone, whole suite, once, under the lock: `tool/format_check.sh && flutter analyze --fatal-infos && flutter test` | 0 | 331 files formatted, 0 changed; "No issues found!"; 4285 passed, 29 skipped, none failed (`final-phone.log`) |
| `gitleaks git --redact --exit-code 1 --log-opts="2fb0fd0..HEAD" .` after each commit | 0 | no leaks; `claude/p6-wip-w2fix-r3` is at 58147c9 on origin |

No test outside my files failed, so none was changed for a failure. The tests I changed outside
`apps/mobile/test/design/` are T6's new cases in `note_screen_test.dart`, `summary_screen_test.dart`
and `correction_sheet_test.dart` (owned for T6); no existing case in them changed.

The suite passes the tests that hold what must keep working: V-R1 (`tab_round_test.dart`, "the
wrap at a page’s ends (V-R1)"), V-R2 a to c and the walks at every run (`tab_order_test.dart`,
Create patient and Update and save among them), `focus_ring_test.dart` (the ring's room at each
stop, touch draws no ring, no frames drawn for a control that never settles), `contrast_test.dart`,
and every screen's accessibility checks. The rest (groups, the Next key, the date picker, routes
keeping the focus) the suite holds only in part, so the verification's probes ran again at both
commits (the section on the walks, above).

## What couldn't be done

- The six earlier bites that change files under `apps/mobile/lib/sync/` or
  `apps/mobile/lib/features/sync/` (`x-count-stays`, `x-backoff-never-grows`, `x-end-keeps-retry`,
  `x-no-wait`, `x-no-v5-step`, `x-card-heading-not-header`) were not run: running one writes the
  file this unit may not touch. Their anchors are each found once at the head (this round changes
  none of those files), and they are in `bites-earlier.json` for the coordinator to run.
- No test settles the summary's Complete being pushed partly below the screen by a refusal (open
  question 2): the fix is the screen's or a new ring rule, and the ring can't do it without work
  each frame.

## Open questions

1. **The year grid lands on the first year it shows, not the chosen one** (T3). Tab into the grid
   goes where the grid stands, as the card asked. For Add problem's date, with nothing chosen, the
   calendar's year is 2026: in Day the grid opens on 2007 to 2026 and Tab lands on 2007, so a
   keyboard user goes through 19 years to reach 2026; at 200% text Flutter's own grid opens on 1978
   to 1987, 2026 not among them, and Tab lands on 1978. Should the step into a grid go to its
   selected cell (and the grid open on it), rather than the first it shows?
2. **A refusal can push the summary's Complete partly off screen** (T6). The line saying why goes in
   above it, so the button (here 832 to 880 against a bottom of 844) and its ring are cut until the
   person scrolls or presses a key; the focus stays on it and the ring is drawn round it. The
   correction sheet's buttons stay whole on screen in its tests (Day). Should the summary (and any
   screen that says a refusal above its button) scroll the focused button back into view once the
   line is drawn?
3. **The note's half of `commitTyping` has no biting test** (T6, `t6-typing-saved`). Both of the
   note's actions leave the screen, and a box saves on its own as the next route takes the focus or
   the screen goes, so no case can tell whether the note's call saves anything. It is kept, as the
   code before it did, so the summary reads what was typed in the same turn. Keep or drop it there?
4. **`_listAround`'s axis check has no bite** (T4): no list in the app scrolls sideways around a stop
   taller than what the list down the screen shows, so no case tells the two apart.

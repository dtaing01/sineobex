# w2fix-r6: the sixth ring fix round

Worktree `/home/user/sineobex/.claude/worktrees/p6-w2fix-r6`, branch `p6/w2fix-r6`, base `c5095089b0e98b757041951a53f286b8a06fea53`
(w2fix-r5's head). Backup branch `claude/p6-wip-w2fix-r6`. Written as the work goes.

**Status: done at `5aa6263577c958830df0edad3087daa08d5687ee`** (8 commits, pushed to the backup branch, secret scan
clean). Every finding of verify-r5 is fixed, each with a test that fails on an assertion without its fix: F1 to F5,
and question 2 (the arrow keys). Every screen's Tab round is held (card 3). The earlier bites that had stopped failing fail again
(card 8). The phone's whole suite passes under the lock (4495 passed, 29 skipped, 630 s), and every check exits 0.
Bites at the head: this round's 12 of 12 and the earlier 106 of 106 (the brief's six left out), every test run failing on an assertion. What must keep working does: the walks, semantics and on-screen probes, verify-r4's
nine and verify-r5's per case. The cases that change say what the fixes changed. Found outside my files: Home at 200%
text (card 3). Open questions are at the end.

## Reproduced at base (c509508)

Logs in `<scratch>/p6/w2fix-r6/logs/base-*.log`.

- F4 (chart Tab): `verify_r5_chart320`: 9 of 10 Tabs after the first throw 'hasSize' at 320 px 100% and 150%, 10 of 10 at
  320 px 200%, 9 of 10 at 390 px 200% (`_ReadingOrderSortData` from `OrderedTraversalPolicy.sortDescendants`); the focus
  never leaves Change flags (InkWell "" at 320/200%). `verify_r5_charttab`: Tab and Shift+Tab from Change flags throw at
  320/100% and 390/200%, through `_peek` in `_buildLists`. The box: a timeline filter chip ("Clinical"), never laid out, in
  the timeline row the list keeps alive past what it lays out.
- F1 (turn throw): `verify_r5_turnthrow`: 3 of 4 cases raise `Null check operator used on a null value (during a scheduler
  callback)`: turned + two lines above, turned + Enter saying why, 700 px above + two lines; turned + lines below: none.
- F3 (run never ends): `verify_r5_run` R3 (ring): 180 frames asked of 180 over three seconds; without the ring 2.
- F5 (Q1J): `verify_r5_q1` Q1J fails: offset 196 (brought back) where the dialog replaced by another has not closed.
- F2 (pinned header): `verify_r5_lead` L5b/L5c not ringed whole (the header pushes the control past the foot), L3 fails
  (the turn: limit L3).
- Q2 (arrows), probe `w2r6_arrows_test.dart` (mine): at 320 px 200% text, F4's state (one Tab, then Change flags focused by
  code), every arrow key throws 'hasSize' in `DirectionalFocusTraversalPolicyMixin._sortAndFilterVertically` /
  `_sortAndFilterHorizontally` (from `_findNextFocusInDirection`, from `inDirection`): Flutter's arrow move reads the
  rect of every node `nearestScope.traversalDescendants` gives, not through `sortDescendants`. At 320/100% and 390/200%
  the same steps did not reach F4's state (no unplaced node), and no arrow threw.

## The bite runner reads no widget test failure as an assertion (open question)

`run-bites2.mjs` counts a flutter failure as an assertion only when its JSON `error` event has `isFailure: true`. flutter_test
never gives that for a failure inside `testWidgets`: its zone catches the `TestFailure`, prints it ("The following TestFailure
was thrown running a test"), and registers the String 'Test failed. See exception logs above.'
(`flutter_test/lib/src/test_exception_reporter.dart:39`), which the JSON reporter marks `isFailure: error is TestFailure`, so
false. Probe: a `testWidgets` holding only `expect(1, 2)` gives `{"error":"Test failed. See exception logs
above...","isFailure":false}` (log `logs/jsonfail.log`). The runner's smoke bite used a plain `test()`, where the
`TestFailure` reaches the reporter itself. So every flutter widget-test bite is "not an assertion" under run-bites2:
`r6-place-laidout` at 62822c2, its test failing on `Expected: null / Actual: _AssertionError (hasSize)`, is reported
"FAIL (not an assertion: Test failed. See exception logs above...)" (`logs/bites1-r2.log`).

I ran every bite with a copy, `<scratch>/p6/w2fix-r6/tools/run-bites3.mjs`,
whose one change is in `flutter()`: such an error counts as an assertion when every exception flutter_test printed for that
test is a `TestFailure` (at least one), and anything else it printed (an assertion error, a type error, "Multiple
exceptions", "Another exception was thrown", a pumpAndSettle time-out) is still a FAIL. Smoke (`logs/smoke3.log`): a test
made to throw a `StateError` is "FAIL (not an assertion: StateError)"; an unchanged test "FAIL (nothing failed)".
The coordinator may want run-bites2.mjs changed the same way; I did not touch it. (Since then, by 19:48, its owner
has given run-bites2.mjs the same rule, and it also reads a thrown number as no assertion: open question 1.)

## Commits

- `62822c2` Ring: only a control with a place on the page is a Tab stop or kept in sight (card 1: F4, F1, Q1)
- `efbc3f5` Ring: arrow keys wait for a control with no place to be laid out (card 2: Q2)
- `39a1535` Test Tab's round on every screen a person reaches by keyboard (card 3)
- `b98877d` Ring: a run of bring-backs ends after a second (card 4: F3)
- `04688e0` Ring: a parked place's route follows the route the focus is in (card 5: F5)
- `0f32aa2` Ring: a control a pinned header holds is kept in sight by its header's place (card 6: F2)
- `651eefb` Test the frame guard by its own check, not by a settle that never ends (card 7: the r-guard bite)
- `5aa6263` Hold the bring-back's drops with a header the list still lays out (card 8: four earlier bites held again
  by a shorter section; the overlay case checks its own faults)

Head `5aa6263577c958830df0edad3087daa08d5687ee`, pushed to `claude/p6-wip-w2fix-r6` after the secret scan ("8 commits
scanned ... no leaks found", exit 0). Every commit's scan exited 0 before its push.

## Card 1: F4 + F1 + Q1, one helper for a control's place

Changes (`apps/mobile/lib/design/widgets/focus_ring.dart`):

- `_hasPlace(FocusNode)` over `_placed(RenderObject?)`: a control has a place when its box is laid out (`_laidOut`: a box has
  a size, a sliver a geometry) and every render object above it, as far as the screen's own, is laid out and paints it now
  (`paintsChild`). Why to the root, not to the list or the ring: an Offstage, a fade or a FittedBox round a whole page counts
  as much as a list's; the walk is short (median 47, at most 60 render objects above a stop on the patient chart; probe
  `w2r6_depth_test.dart`, 19 stops). What it does not see (an IndexedStack's hidden child; a route below the top) is out
  of Tab's way by other means (ExcludeFocus; the route's scope skips traversal), as its doc says.
- `_Traversal.sortDescendants`: reading order sorts only the controls with a place; the control a step starts from (and any
  group round it) stays in, first in its group, because Flutter's `_moveFocus` asserts the current node is in the sorted
  list and finds the next stop from there. `_peek` and `_step` sort through it.
- `_buildLists`: from a control with no place, the step always waits where there is a list to build (`_widen`, split out of
  `_buildLists` with `_unbuiltIn`); built whole, the list lays that control's row out and gives it its place again, and the
  step goes on from it in the page's order.
- `_placeOf`: a control with no place gives no place (nothing kept, nothing brought back); `_show` scrolls nothing for one.
- `_intoGrid` unchanged: a cell a grid keeps past what it lays out measures at no number and overlaps nothing shown, and a
  grid lays each cell out at a fixed size by itself, so its controls are laid out even there (I tried a case for a check
  there and could not make a cell's box go unlaid out; no check, no bite).

Settle case (a control losing its place while focused): the focus stays on it (nothing moves it); Tab and Shift+Tab from it
build its list whole and go on to the rows round it, ringed (focus_ring_test "Tab and Shift+Tab from it, the focus put on it
by code, go on to the rows round it, ringed"; tab_order_test "... from a timeline chip the wheel has scrolled past what the
list lays out go on from it in the page’s order"). From one that still has no place once its lists are built (Offstage, a
fade, a grid's cell or a list across the screen), Tab goes to its group's first stop and Shift+Tab back past its group:
Flutter's step from the first in the sort. The ring itself is not drawn round a control with no place (`_RenderRing._ring`,
as before).

Tests (all fail at base on an assertion, pass at head):

- focus_ring_test, group "a button filled in where its list keeps a row past what it lays out" (`_FillsIn`, `_KeptAlive`:
  a row kept alive and filled in while the list lays it out no more, its box never laid out): "Tab goes on in reading order,
  passing it over" (A to B, ringed); "Tab and Shift+Tab from it, the focus put on it by code, go on to the rows round it,
  ringed" (row 31, row 29).
- focus_ring_test "Tab and Shift+Tab from a button on a page built under another and never shown, given the focus by code,
  throw nothing" (MaterialApp `initialRoute: '/top'`: the page '/' is built and never laid out; the theater does not
  override `paintsChild`, so only the laid-out condition sees it).
- focus_ring_test, R1 group, F1: "lines going in above a row kept alive while the phone turns / Enter saying why / 700 px
  above ... throws nothing and scrolls nothing" (three cases, `_Refuses`).
- tab_order_test round group: "the patient chart, its timeline past what its list lays out (<run>)" in five runs (12
  problems so the timeline sits below the first screen); F4 group: Tab from Change flags to Encounter and Shift+Tab back,
  and again after the wheel scrolls the chart to its end and back (320 px, 200%); Tab and Shift+Tab from a timeline chip
  the wheel has scrolled past (Day and 320 px).
- summary_screen_test "Complete pressed from the keyboard and refused once the phone has turned: nothing fails";
  correction_sheet_test "Record that it was declined pressed from the keyboard and refused once the phone has turned:
  nothing fails" (both F1 on the screens, new cases only).

Bites (`<scratch>/p6/w2fix-r6/bites.json`, run with
run-bites3.mjs, `logs/bites1-r3.log`: 6 of 6 bite on an assertion):

| id | rule taken out | fails |
|---|---|---|
| r6-sort-place | the sort's place check (every mounted node sorted) | "Tab goes on in reading order, passing it over"; chart round (Day, 320 wide) |
| r6-start-kept | the start node kept in the sort | "Tab and Shift+Tab from it ... ringed" |
| r6-buildlists-placeless | the wait from a placeless control | the same; chart chip case (Day, 320 wide) |
| r6-place-laidout | the laid-out condition | "... page built under another and never shown ..." |
| r6-place-painted | the painted condition | chart round (Day, 320 wide) |
| r6-placeof-place | `_placeOf`'s place check | the three F1 cases; both turned screen cases |

Timings: focus_ring_test + tab_round_test + tab_order_test, 213 tests, 97 s on the shared machine (`logs/designA.log`).

## Card 2: Q2, the arrow keys

Which method: `_Traversal.inDirection` (the `DirectionalFocusTraversalPolicyMixin` entry the app's `_InDirection` action
calls). Flutter's `inDirection` measures `nearestScope.focusedChild.rect` and the rect of every node in
`nearestScope.traversalDescendants` (`_findNextFocusInDirection`, `_sortAndFilterVertically/Horizontally`,
`findFirstFocusInDirection`), not through `sortDescendants`, and those are private, so filtering is not open to an
override. The override, ahead of Flutter's: where `_measurable` says the scope holds a control with no place (those its
scope holds, and its focused child), the move waits for the scope's lists to be built whole for one frame (`_widen`, the
same as a Tab into a list) and is made after it through `inDirection` again; where a control still has no place then, the
move goes as Tab's order (down and right as Tab, up and left as Shift+Tab), which passes over it. A key pressed while a
move waits is queued (`_Moves.pressed` now holds Tab, Shift+Tab or a direction) and taken in turn.

Left to Flutter: which control is nearest the key's way, where a scope's edge sends the key
(`_onEdgeForDirection`), the way back along the keys pressed (`_popPolicyDataIfNeeded`: Up after Down returns to where
Down started), and the scroll that follows (`requestFocusCallback`, the ring's `_reveal`). In the common case (every
control placed) the override goes straight to Flutter's move, unchanged.

Tests (fail at base and at card 1 on `Expected: null / Actual: _AssertionError (hasSize)`, pass at head; logs
`logs/arrows-at-base.log`, `logs/arrows-at-card1.log`):

- tab_order_test F4 group: "the patient chart: each arrow key from Change flags moves the focus to a control on the
  page, ringed" (Day 320 wide, Day 200% text): each of Down, Up, Left, Right from Change flags, no error, ringed.
- focus_ring_test fill-in group: "each arrow key goes to the nearest button its way: Down to C below A, not on to B as
  Tab goes" (Down from A to C, Right from A to B, the kept row filled in unlaid out).

Bites (run-bites3.mjs, `logs/bites2-r3.log`, 2 of 2):

| id | rule taken out | fails |
|---|---|---|
| r6-arrows-place | `_measurable` (Flutter's move made with unplaced controls) | chart arrows (Day, 320 wide); fill-in arrows |
| r6-arrows-widen | the wait for the lists (straight to Tab's order) | fill-in arrows (Down goes to B) |

Timings: the three design files, 216 tests, 96 s (`logs/designB.log`). `action_field_test` (the other file pressing an
arrow key) passes.

## Card 3: every screen's round

Every route in `apps/mobile/lib/app.dart` and the sheets with their own scroll view of stops, against what meets Tab's
round both ways. Before this round the round group (tab_order_test, V-R2) and w2fix-r2's walk
(`verify_r_order_test.dart`) were all there was, and neither opened the chart.

| Screen (route) | Round both ways, five runs or three | Walk |
|---|---|---|
| `/starting` | nothing to focus (a spinner) | |
| `/sign-in` | | order sign-in |
| `/sign-in/code`, `/sign-in/authenticator`, `/pin`, `/team` | new group | |
| `/unlock` | | order unlock |
| `/` Home | new group, Day and 320 px (not 200%: see below) | |
| `/patients` | round group | order patients results |
| `/attention`, `/team-setup` | new group | |
| `/patients/new`, `/patients/:id/edit` | round group | order new / edit patient |
| `/patients/:id` the chart | round group (card 1), F4 group | |
| `/patients/:id/card`, `.../problems/new`, `.../problems/:id`, `.../encounters/new`, `/encounters/new` | new group | |
| `/encounters/:id` | round group | order encounter and notes |
| `/encounters/:id/note-types`, `/summary`, `/visit`, `/handoff` | new group | |
| `/notes/:id`, a note being written: general / primary care, harm reduction, outreach, behavioral health, quick encounter, social needs | new group | |
| the same, sexual and reproductive health, red flags | round group | order SRH, red flags |
| the same, wound care | | order wound care note |
| `/notes/:id` a finished note as read | new group | |
| Notes to finish, the co-sign and attest queues | new group | |
| Change flags, allergy, referrals, correction, addendum sheets | new group | |
| Born sheet; conditions chooser; date picker years; start sheet | tab_round_test (question 2); tab_order_test V-R2 c and K1; F1 group; walk (order start sheet) | |

The new group, tab_order_test "every stop once a round, both ways, on every other screen (F4)": 31 screens at Day, 200%
text and 320 px (the runs where their lists lay out fewest rows), Home left out at 200%: 92 cases. Each finds the
screen's round on a tall screen, then Tabs round it and Shift+Tabs back on the phone's own screen, meeting each stop
once, in order, and back where it began (the round group's own `roundOnTallScreen` and `expectRounds`). The sign-in
steps are reached as `signIn` goes through them, at the default size, then put at the run's size and text (`atRun`), since
the harness's sign-in screens can't be filled in at 320 px or 200% text by `enter` (their fields are laid out below the
fold there; `Bad state: No element`). I checked each case opens the screen it names by printing its round once (the
code step: Sign in, Use a different account, 6-digit code; the authenticator: Start setup; the PIN: Save PIN, New PIN, Type
it again; the team picker: both teams).

All 92 pass at head (`logs/screensC7.log`, 61 s) and at base (`logs/card3-base.log`, 58 s): no screen outside the chart
fails at base, so the group is cover, not a fix. Some screens' rounds are only the back button and the bar in the test's
state (Needs attention, Team setup, the ID card, a problem, a finished note as read): they hold what is there.

Not added, each with what it would need (their pages' rounds are held by the screens above; these are what opens over
them): the referral's details and its status sheet (referrals 95/170/456: a seeded referral), the found-patient sheet
(encounter_widgets 430: a search match), the note's discard and sign dialogs (note_screen 368), the patient picker
(patient_picker 21), the chart's sheets at patient_screen 164/243/293/325, the same-person sheet (a pair), the problem's
status sheet (problem_screen 122), intake's sheet at 808, the field review sheet, patient_widgets 318/344, the flag sheet's
risk level and mark dialogs (flag_sheet 136/288), the ID card's dialog (id_card_screen 75), the lock screen's dialog
(lock_screens 149), the sign-out dialog, Needs attention's sheets (916/1038/1140: held changes), problem_field 279/303
and the note form's dialog at 205. Each is a dialog or sheet of a few stops with no list Flutter lays out lazily, which is
where every fault of these rounds has been; w2fix-r3's T1 cases hold a dialog's round in general.

### Found, outside my files: Home at 200% text loses its visit tiles to Shift+Tab

Home is a `ListView(children:)`. At 200% text, Tab from the tiles on down scrolls them past what the list keeps; the list
lets `EncounterTiles` go, and `_Tiles` (`apps/mobile/lib/features/home/home_tiles.dart`) starts again with `_tiles` null,
drawing `SizedBox.shrink()` until `homeTiles` answers anew. Shift+Tab from Team setup, back up the page, finds no tile
and goes on to the bar's Start: the round meets the tiles going down and not coming back (`logs/homeback-dbg.log`). The
same at base (`logs/home-base.log`), so not the ring's: the fix is in the tiles (keep their last answer, as
`AutomaticKeepAliveClientMixin` or a provider would), a feature file this round may not touch. The case is left out at
200% with a comment saying why.

Timings (shared machine, two agents on four CPUs): the new group 92 cases in 61 s; the chart's round and F4 cases 11 in
15 s; the fill-in group 3 in 1 s.

## Card 4: F3, a run of bring-backs ends

(This and the cards after it were built by a second agent, continuing from 39a1535 after the first stopped at a
usage limit.)

Changes (`apps/mobile/lib/design/widgets/focus_ring.dart`, `_RenderRing`):

- `_runFrom` (the time stamp of the frame whose look asked for the run's first bring-back) and `_runFor` (one
  second). `_watch` passes its post-frame callback's time stamp to `_keep(Duration frame)`; after the one-way
  check, `_keep` starts a run (`way == 0`: `_runFrom = frame`) or ends one that has gone on a second or more
  (`frame - _runFrom >= _runFor`: no bring-back). Nothing else changes: a run still goes on only through a look
  that brings the control back, and the other way, a whole look or a new focus still end it.
- Why time stamps, not a count: a run follows something that moves over time (a section growing in over its
  animation), so its bound is a time. A second is the same at 60 Hz and 120 Hz; the app's longest growth (300
  ms; `ExpansionTile`'s 200 ms) is 19 frames at 60 Hz and 36 at 120 Hz, so a count of 60 would leave a 120 Hz
  phone half the margin of a 60 Hz one. The frame time stamps are the scheduler's own, dilated with
  `timeDilation` as animations are, so a slowed animation (debug) is still followed to its end, where a count
  would end it early. The cost of a run that never settles is a second of frames at whatever rate the phone
  draws (60 or 120).
- The three claims, now true: `_keep`'s doc ("a place that never settles is chased one way, for a second at
  most", with why a second and not a count), `_bringBack`'s comment (a control that never settles stops the ring
  asking for frames once its run has ended: the other way, or a second gone), and the R1 case on `_Jumpy`
  (unchanged; R3 is its one-way twin).

Tests:

- focus_ring_test, R1 group: "a control in a scroll view pushed the same way after every bring-back is chased for
  a second at most, and then the app stops drawing frames" (R3 as a test: a box above row 15 that grows by as much
  as the list is scrolled on from where Tab left it; one line in; 180 frames 16 ms apart): more than 19 frames
  move the list, every one the same way; the last second (frames 120 to 179) asks for no frame and moves nothing;
  no frame scheduled at the end; the focus on row 15. Fails at 39a1535 on "frames asked for" (every element
  true; `logs/f3-test-before.log`).
- The 300 ms growth ("a section growing in above the focused button over 300 ms is followed frame by frame")
  passes unchanged: followed one way to `tabbed + 240`, ringed whole.
- R1 group 42 of 42 (`logs/f3-r1group.log`); focus_ring_test 121 of 121 in 32 s (`logs/f3-focus_ring.log`).
- verify-r5's run probe with the bound (`logs/f3-run-probe.log`): R3 (ring) 65 frames asked of 180, the list
  stopping at 2836 (at c509508: 180 of 180, still going at 7940); R1, R2 and the no-ring cases print what they
  printed at c509508 (R2 without the ring fails in the probe itself at both commits).
- verify-r4's follow (3 of 3) and twoframes (2 of 2) probes print the same lines as at c509508
  (`logs/f3-r4-follow.log`, `logs/f3-r4-twoframes.log`): 152, 328, and the growth 64 -> 304.

Bite (run-bites3.mjs, `logs/bites-f3.log`):

| id | rule taken out | fails |
|---|---|---|
| r6-run-bound | the `else if` that ends a run after `_runFor` | R3's "frames asked for" (1/1 on an assertion) |

## Card 5: F5, a parked place's away route follows

Changes (`apps/mobile/lib/design/widgets/focus_ring.dart`, `_RenderRing._lastLook`): after forgetting the parked
places the look forgets, each parked place whose `away` is not the route the focus is in now (`here`), where that
is not the control's own route either, takes `here` as its `away`: the route whose closing is the return is the
one the focus is in, out of the control's own. The tried diff, as a plain loop; `_lastLook`'s doc says it. Why
it is right beyond the replaced dialog: a dialog opened from another and closed onto it, the focus back in the
first, makes the first `away` again (the "two dialogs, closed one by one" case still passes); the focus put by
code on a route below the control's own (the bottom bar's) makes that route `away`, which stays open, so a later
return to the control from there is no return from a route above, as it should not be.

Tests (focus_ring_test, R1 group, beside question 1's cases):

- "the focus put back on the button by code while a dialog that replaced the one it opened is open, as lines go in
  above it, scrolls nothing" (Q1J): fails at b98877d on `Expected: <64.0> Actual: <196.0>` (the focus came back by
  code, under the second dialog; `logs/f5-before.log`), passes with the follow.
- "a dialog that replaced the one the focused button opened, closed saying its answer above the button, brings
  the button back, ringed" and the same for "a page that replaced the one ..." (`_replaceWith`, a helper beside
  `dialogWith` and `pageWith`): the second route closing is the return: scrolled on by the three lines, ringed
  whole. Both pass with and without the follow: they hold that the follow keeps the return (with it, `away` is
  the second route, and its closing is the return).
- The R1 group 45 of 45 (`logs/f5-r1group.log`); focus_ring_test 124 of 124 (`logs/f5-focus_ring.log`).
- verify-r5's question 1 probe at 04688e0's tree (`logs/f5-q1-probe.log`), 21 of 21: every line as at c509508 but
  Q1J, now "offset 64.0, row 15 at 924.0..972.0" (was 196.0, the jump): nothing scrolls under the open dialog.

Bite (run-bites3.mjs, `logs/bites-f5.log`):

| id | rule taken out | fails |
|---|---|---|
| r6-away-follows | the follow (`here != p.away` made `here == p.away`, so `away` never changes) | Q1J (1/1 on an assertion) |

## Card 6: F2, a control a pinned header holds

The brief asked for words first, and the base's behaviour back only if a lead of the ring's own for such a control
is small and can be shown right. It is 25 lines and every check below holds, so the behaviour is back.

What is true (Flutter 3.x `RenderViewportBase.getOffsetToReveal`, `viewport.dart:1057-1240`): for a target whose
place in its sliver is not negative, in a sliver with `maxScrollObstructionExtent > 0` (a pinned header), growing
forward, the offset at alignment 0 is `double.infinity`: the header shows it at the list's top wherever the list is
scrolled. But content above the header pushes it down while the list is scrolled less than the header's place (not
pinned). The old comment ("which nothing above it pushes") was false, and `_keep`'s `!now.lead.isFinite` return
left such a control out (the fifth round's departure: its base, 37b2465, brought it back).

Changes (`apps/mobile/lib/design/widgets/focus_ring.dart`):

- `_leadOf(RenderBox box, RenderAbstractViewport list)`: Flutter's offset at alignment 0, as before, when it is
  finite. When it is infinite, in a `RenderViewportBase` running down the screen: Flutter's own walk from the box up
  to the sliver the list holds (the outermost box on the way, the "pivot", and the sum of `childScrollOffset` of
  the sliver parents above it, reset at a box parent), and the lead is that sliver's
  `constraints.precedingScrollExtent` + that sum + the box's top in the pivot. That is Flutter's own
  `scrollOffsetOf(sliver, ...)` for a forward sliver (the sum of the scroll extents before it), without taking the
  pinned headers above off as Flutter's alignment-0 offset does; `_keep` compares a control's lead only with its own
  (same node, same list), so the two measures never meet. A list that runs up the screen, a reverse-growing sliver,
  a null `childScrollOffset` or a walk that never reaches the list keep Flutter's infinity, and the control is left
  alone, as before.
- `_placeOf`'s `lead:` is `_leadOf(box, list)`; its comment moved into `_leadOf`'s doc, which says what is true.
  `_keep`'s doc points at `_leadOf`. `_keep`'s `!now.lead.isFinite` return stays for the cases above.

Tests (focus_ring_test, R1 group, after "lines taken away above a button bring it back from under a pinned header";
the fixture `statusOverHeader` is the Patients tab's shape: a 40 px status that says [said] lines more, a
`PinnedHeaderSliver` 120 px tall (+[grown]) holding a button or words, 30 keyed rows):

- "lines said above a pinned header not pinned yet bring the button it holds back in sight, ringed" (F2's case):
  Tab to the header's button (76..124, offset 0), thirty lines said above the header; the button is ringed whole,
  the ring's foot at the list's foot, the header not pinned. Fails at 04688e0 on expectRinged ("InkWell \"Demo: in the
  header\" at Rect.fromLTRB(12.1, 1396.0, 377.9, 1444.0), only Rect.fromLTRB(0.0, 0.0, 390.0, 844.0) of it can
  show", `logs/f2-before.log`); passes with `_leadOf`.
- "lines said above a pinned header, pinned, leave the button it holds where it is": the list scrolled 400, the
  button focused by code with the keyboard in use, three lines above the header (less than 400 - 40): the offset
  stays 400, the button's rect the same, ringed. Passes before and after: the lead moves, but the button is whole.
- "the keyboard opening over a pinned header not pinned yet scrolls nothing of the ring's": the status 15 lines long,
  the button near the foot, a keyboard a third of the screen: the offset stays 0, the button below what the list
  shows (as without the ring). Passes before and after: shows the own lead does not move with the list's height.
- "limit: a pinned header that grows pushes the row the keyboard is on past the foot, unseen" (L3, beside F2's
  case): row 15 56 px above the foot, the header pinned; the header 80 px taller: the offset stays, the row moves 80
  px down and past the foot. Holds what the code does (unchanged by this card).
- The four and the old pinned header case 5 of 5 (`logs/f2-after.log`); focus_ring_test with tab_round_test,
  tab_order_test and contrast_test 457 of 457 in 127 s (`logs/f2-design.log`).
- verify-r5's lead probe at 0f32aa2's tree (`logs/f2-lead-probe.log`, 18 of 18): L5c (ring) now "offset 0.0, header
  button 76.0..124.0; thirty lines above the header: offset 604.0, header button 792.0..840.0; RINGED WHOLE", the
  base's line; L5a and L5b (L3) the same as at c509508 (`verify_r5_lead5-head.log`); every other line the same.

Bites (run-bites3.mjs, `logs/bites-f2.log`):

| id | rule taken out | fails |
|---|---|---|
| r6-pinned-lead | the own lead (`_leadOf` returns Flutter's infinity) | F2's case (1/1 on an assertion) |
| r6-pinned-where | the header's place (`precedingScrollExtent` left out of the lead) | F2's case (1/1 on an assertion) |

Departure: none from the brief's allowed path. Not done: a list that runs up the screen with a pinned header (no
screen has one) keeps the old behaviour; to bring it back, the walk's last step would take Flutter's `AxisDirection.up`
case (`pivotExtent - rect.bottom`) and a reversed fixture.

## Card 7: the r-guard bite fails on an assertion

With the frame guard taken out (`_misses++ < 2` made always true), the case "a control whose place never settles
does not keep the app drawing frames" (`_Restless`, whose paint transform moves the button a pixel each time it is
asked) failed on a `pumpAndSettle` time-out inside `tabTo`, never reaching its own check.

Change (`apps/mobile/test/design/focus_ring_test.dart`, that case only): one Tab, one pump, then 16 ms frames for as
long as one is asked for, 60 at most (a second), then the focus on the button and `hasScheduledFrame` false, the
reason naming how many frames were pumped. With the guard: 6 frames, then none asked for (4 without the ring; probe
`probes/w2r6_guard_count_test.dart`, `logs/rguard-count.log`). r1-guard keeps its own case (the scroll view one),
unchanged.

Bites (run-bites3.mjs on `bites-earlier.json`, `logs/bites-rguard.log`):

| id | rule taken out | fails |
|---|---|---|
| r-guard | the guard (`else if (_misses++ < 2)` made `else`) | the case (1/1 on an assertion; was a pumpAndSettle time-out) |
| r1-guard | the bring-back's own scroll not counted (`_misses = misses;` removed) | its own case (1/1 on an assertion) |

## Card 8: four earlier bites held again, and the overlay case's own fault check

At 651eefb, 106 of `bites-earlier.json`'s 112 (the brief's six left out) ran with run-bites3.mjs: 101 bite on an
assertion, 5 did not (`logs/bites-earlier-run.log`, 1203 s). Each of the five, why, and what holds it now:

- **r5-scrolling, r5-deferred, r5-same-offset, r5-bring-offset**: "nothing failed" through the section cases ("a
  section opened from the keyboard, the one above it closing, glides its header in as the app glides it" and "...
  whose header the app brings in at once ends where the app put it"); their other cases still failed. Bisected
  (`tools/bisect-bite.sh`: the head's tests, the ring at each commit): with r5-scrolling out the glide case fails on
  c509508's ring (`Actual: <728.0>`, more than the glide's 130.7; `logs/bisect/scroll-base`) and passes on 62822c2's
  (`logs/bisect/scroll-card1`). Why: Enter on section 1's header opens it and closes section 0, 1500 px tall, above
  it; in that frame the header goes 676 px above the list, past the 250 px the list lays out beyond its edge, and the
  list keeps it alive without laying it out. Card 1 gives such a control no place (`_placeOf`), so the look asks
  nothing, the app's own scroll brings the header in alone, and the rules these four take out (the bring-back at the
  next frame's start; its drop when the view scrolled or began to scroll) are never reached. Those cases still pass
  and still hold something true: a header past what the list lays out is left to the app.
- What holds the four now (focus_ring_test, beside the long cases): "a section opened from the keyboard, a shorter
  one above it closing, glides its header in as the app glides it, never back" and "... whose header the app brings
  in at once ends where the app put it", with section 0 900 px open (`_Sections(above:)`). The header goes 124 px above
  the list, within the room it lays out: the look finds it pushed out of sight and asks to bring it back at the next
  frame's start, and the app's scroll, started after the look in that frame's callbacks, drops it (V4-3). Each case
  checks its premise: `openSection`'s `laidOut` is told, in the frame Enter opens the section, whether the list laid
  the header out (`keptPast`), and both expect it did. With each rule out (`logs/bisect/new-*`): r5-scrolling and
  r5-deferred fail the glide (`Actual: <128.0>`, more than the glide's 22.8: the bring-back's jump), r5-same-offset
  and r5-bring-offset fail at once ("at location [2] is <68.0> instead of <72.0>"). Both cases pass on c509508's ring
  and at the head (`logs/bisect/new-at-base`, `new-none`), so they hold the fifth round's behaviour, not a new one.
- `openSection` placed the header with `jumpTo(1000 + ...)`, taking the list to be at 1000 after `jumpTo(1000)`;
  with the 900 px section the list's end clamps that jump (to 416), so it now places from `scroll.offset`. With the
  1500 px section the list is at 1000 there, so the long cases do what they did.
- **r1-overlay**: failed the same at base and head. With `_drawnIn` out the ring throws twice (`_TypeError`) as Tab
  goes onto the button an overlay draws over the list; the test binding reports two throws or more itself, and the
  case's `takeException` got "Multiple exceptions (2)" (`logs/bisect/overlay-base`, `overlay-head`): flutter_test
  printed the `_TypeError`s, so run-bites3 rightly read no assertion. The case now keeps what `FlutterError.onError`
  is given while Tab goes onto the button and while the lines go in, checks each time that it is empty, and puts the
  handler back in a `finally`. With `_drawnIn` out it fails on `Expected: empty` alone (`logs/bisect/ov-head-bite`);
  it passes on c509508's ring and at the head (`ov-base`, `ov-head`).
- The four bites' section tests re-pointed to the shorter cases in `bites-earlier.json`, each with a `retested` note
  saying why, and r1-overlay a note: 5 of 5 bite on an assertion at 5aa6263 (`logs/bites-retest.log`, 65 s).
- focus_ring_test 130 of 130 in 28 s (`logs/c8-focus_ring.log`), `flutter analyze` clean, `tool/format_check.sh`
  clean.

## What must keep working: walks, semantics and on-screen probes, base and head

Every probe ran in a scratch copy of the head's `apps/mobile` (`w2fix-r6/copy/`, the test kit and screens the
head's), once with the ring file at c509508 and once with the head's (`w2fix-r6/tools/verify-all.sh`,
`w2fix-r6/tools/cprobe.sh`; logs `w2fix-r6/logs/v/<probe>-base.log`, `-head.log`; per case
`w2fix-r6/tools/vcmp.py`, `w2fix-r6/logs/vcmp-r5.txt`, `vcmp-r4.txt`, `vcmp-r4-ref.txt`). These ran at 651eefb's
ring; card 8 (above) changes tests only.

- Tab-order walk (`w2fix-r2/probes/verify_r_order_test.dart`, `w2fix-r2/tools/walkdiff.py`), five runs: 90 walks,
  90 SAME; 1355 ORDER lines at each, none different; 50 of 50 pass at both. The whole logs differ only in timings
  and the base run's "Waiting for another flutter command to release the startup lock".
- `w2fix-r2/probes/verify_r_semantics_test.dart`: 164 SEM lines at each, none different; 6 of 6 pass at both.
- `verify-r3/work/verify_r3_semantics_test.dart`: 291 SEM lines at each, none different; 10 pass and 2 fail at
  both ("semantics summary (day, 200% text)" and "semantics correction sheet (day, 200% text)": the probe's own
  `Bad state: No element`, as in w2fix-r5's report).
- `verify_r_onscreen_test.dart`: 12 ONSCREEN lines at each, none different; 6 of 6 at both.
  `verify_r_onscreen_big_test.dart`: 64 lines at each, none different; 12 of 12 at both.
- No line of these five changed, so there is none to explain.

## What must keep working: verify-r5's probes, per case

Each case at c509508 and at the head (the same copy; the head's lines are at 651eefb):

| Probe | Case | At c509508 | Now |
|---|---|---|---|
| chart320 (F4) | 320 px 100%, 150%, 200%; 390 px 200% | the first Tab throws `'hasSize'`; ten more Tabs: 9, 9, 10, 9 throw; stops stuck on Change flags (InkWell "" at 320/200%) | no throw; ten more Tabs: 0 throw; Change flags, Encounter, Referral, ... |
| charttab (F4) | 320 px 100%; 390 px 200% | Tab and Shift+Tab from Change flags throw `'hasSize'` (`_ReadingOrderSortData` under `_peek`) | no error; Tab to Encounter, Shift+Tab back to Change flags |
| charttab | 390 px 100% | no error (the row lies within what the list lays out) | the same line |
| chartwalk (F4) | 320/200%, 320/100% both, 390/200% both, as it opens or scrolled through | 39, 38, 38, 38, 38 of 40 presses raise an error | 0 of 40 at each, the stops on through the chart (Change flags, Encounter, Referral, Edit, Add problem, Clinical, Psych, ...) |
| chartwalk | 390/100% both | 0 of 40 | the same lines |
| chartwalk | 320/200% scrolled through | fails in the probe itself (`No element` finding Change flags as an `OutlinedButton` before scrolling; the same in verify-r5's own logs) | the same; the chart's walk at 320/200% after a scroll to the end and back is held by tab_order_test's F4 group instead |
| turnthrow (F1) | turned + two lines above; turned + Enter saying why; 700 px above + two lines | `_TypeError: Null check operator ...` (fails 3 of 4) | errors 0, focus on row 12 (4 of 4) |
| turnthrow | turned + lines below | errors 0 | the same |
| turnscreens (F1) | the summary's Complete; the sheet's Record that it was declined | errors 1 [`_TypeError` ...] | errors 0; still NOT RINGED WHOLE at NaN (the turn: L2) |
| turnscreens | the sheet's Save the correction, Make the change | errors 0, not ringed whole (598..646 past the turned sheet's foot) | the same lines (L2) |
| run (F3) | R3 (ring) | 180 frames asked of 180; the list at 7940, the box 7876 px | 65 frames asked of 180; the list stops at 2836, the box 2772 px |
| run | R1 both, R2 (ring), R3 (no ring) | as printed | the same lines |
| run | R2 (no ring) | fails in the probe itself | the same (as in w2fix-r5's report) |
| q1 (F5) | Q1J | offset 196.0, row 15 at 792..840 (the jump under the open dialog); fails | offset 64.0, row 15 at 924..972: nothing scrolls under the dialog; passes (21 of 21) |
| q1 | the other 20 | pass | the same lines |
| lead (F2) | L5c (ring) | thirty lines above the header: offset 0.0, the header's button not built; NOT RINGED WHOLE (1396..1444) | offset 604.0, the button 792..840, RINGED WHOLE (the base 37b2465's line) |
| lead (F1, L2) | L3 (ring): the turn, then two lines | `Null check operator used on a null value`; fails | no throw; passes; the same LEAD line (not ringed whole at NaN: L2 stands) |
| lead (L3) | L5b (ring): the pinned header 80 px taller | row 15 820..868, NOT RINGED WHOLE | the same line (a limit, below) |
| lead | L1, L1c, L2, L4, L5a, L6 (ring); every no-ring case | as printed | the same lines |
| defer (L1) | D2 (six), D2g, D1b | as printed | the same lines (D2: "the list set to [196.0]" where a removal set in motion after the look still scrolls: L1 stands) |
| defer | D1 | fails in the probe itself: "Expected: <2> Actual: <3>" frames (the third is Flutter's semantics frame after a scroll, as verify-r5 said) | the same |
| flags (check 6) | Day 100%, 200%, landscape 100%, 200% | ringed whole, "Flags saved." whole | the same lines |
| flags (F4) | 320 wide 200% | can't Tab to Change flags: `'hasSize'` throws; fails | reaches Change flags (556..636, ringed whole), Save: one set, 368.5 -> 619.5 (the screen's `focusInView`), Change flags 560..640, ringed whole; passes. "Flags saved." NOT WHOLE: see below |

Every case that showed a finding now passes: F1 (turnthrow's three, turnscreens' two, lead L3's throw), F2 (L5c),
F3 (R3), F4 (chart320, charttab, chartwalk, flags at 320/200%), F5 (Q1J). Those still failing fail in the probe
itself, the same at both and in verify-r5's own logs (chartwalk 320/200% scrolled through, defer D1, run R2 without
the ring).

"Flags saved." at 320 px and 200% text, reached for the first time: after Save the screen's own `focusInView` puts
Change flags flush at the list's foot (560..640 on the 320 x 640 screen); the list shows only 381.5..640 there (the
chart's header above it takes the rest), and "Flags saved." lies at 305..401, above the list's top: 20 px of it
cut (probe `w2fix-r6/probes/w2r6_flags_where_test.dart`, `w2fix-r6/logs/flags-where.log`; at 390 px and 200% the
list shows 337.5..844 and the line, 553..649, is whole). The line and the button are 335 px apart, more than the
258.5 px the list shows, so no scroll shows both. One set of the list, the screen's: the ring's bring-back is
dropped there as at every size. Not the ring's to fix; a question for the patient chart's owner (below).

## What must keep working: verify-r4's nine probes, per case

fights 3, follow 3, nevers 14, fields 4, note_reveal 3, sheet_grows 4, sheet_scales 21, summary_scales 48,
twoframes 2: 102 cases, every one passing at both with its printed lines the same (`w2fix-r6/logs/vcmp-r4.txt`),
and the same as verify-r5's own logs from c509508 (`verify-r5/work/r4-*-head.log`; 102 of 102 the same,
`w2fix-r6/logs/vcmp-r4-ref.txt`).

## Earlier bites (`bites-earlier.json`)

112 bites in the file. The brief's six are left out (x-count-stays, x-backoff-never-grows, x-end-keeps-retry,
x-no-wait, x-no-v5-step, x-card-heading-not-header), so 106 run, all with run-bites3.mjs.

Each `old` is found once at the head. Four are re-pointed because this round moved their line. Each still takes out
the same rule, and its `repointed` note in the file says why:

| id | moved by | the anchor now | the rule it still takes out |
|---|---|---|---|
| r1-keep | card 4 (b98877d): `_keep` takes the frame's time stamp | `_keep(frame);` in `_watch` | the look after each frame |
| t2-in-order | card 2 (efbc3f5): a waiting press can also be an arrow key | `final press = _moves.pressed.removeAt(0)` | presses are taken in the order sent (the bite takes the last first) |
| t2-after-focus-moved | card 2: the block's body now handles a Tab or an arrow key | the same block | the press waits for a microtask after the focus moved (the bite runs it at once) |
| w2-step-after-build | card 2: the step after a list's build moved into `_widen`, which Tab and the arrow keys share | `then()` in `_widen` | the step is taken after the build, not before |

Five more changed in card 8 (above): four were re-tested on the shorter section's cases, and r1-overlay's case now
checks its own faults. Each has a `retested` note.

- At 651eefb: 101 of the 106 bite on an assertion; card 8's five do not (`logs/bites-earlier-run.log`, 1203 s).
- At 5aa6263, the five alone: 5 of 5 bite (`logs/bites-retest.log`, 65 s).
- At 5aa6263, all 106 again: 106 of 106 bite on an assertion, 165 of 165 test runs (`logs/bites-earlier-final.log`, 1141 s; the worktree clean and at 5aa6263 after, `logs/bites-final-head.txt`).

## This round's bites (`bites.json`)

The 12 bites are in the card tables above: r6-sort-place, r6-start-kept, r6-buildlists-placeless,
r6-place-laidout, r6-place-painted, r6-placeof-place, r6-arrows-place, r6-arrows-widen, r6-run-bound,
r6-away-follows, r6-pinned-lead and r6-pinned-where.

- At 651eefb: 12 of 12 bite on an assertion (`logs/bites-own-run.log`, 105 s).
- At 5aa6263: 12 of 12 bite on an assertion, 17 of 17 test runs (`logs/bites-own-final.log`, 109 s).

## The rule as built, condition by condition

Two rules, as the head's code and its doc comments state them. Every bite named runs with run-bites3.mjs and fails
on an assertion at the head (own bites `w2fix-r6/logs/bites-own-final.log`, earlier bites
`w2fix-r6/logs/bites-earlier-final.log`, both at 5aa6263; the values in brackets are each case's failure, from the
bite or probe logs named in the cards).

**A control's place** (`_hasPlace`, `_placed`, `_laidOut`; cards 1 and 2). A control has a place on the page when
its box is laid out and every render object above it, as far as the screen's own, is laid out and paints it now.

| Condition | Code | Case | Bite |
|---|---|---|---|
| Tab's reading order sorts only controls with a place | `_Traversal.sortDescendants` | fill-in group "Tab goes on in reading order, passing it over"; the chart's round (Day, 320 wide) | r6-sort-place |
| The control a step starts from stays in the sort, first in its group | same | "Tab and Shift+Tab from it, the focus put on it by code, go on to the rows round it, ringed" | r6-start-kept |
| From a control with no place the step waits for its lists to be built whole | `_buildLists`, `_widen` | the same; the chart's chip case (Day, 320 wide) | r6-buildlists-placeless |
| Laid out | `_laidOut` | "Tab and Shift+Tab from a button on a page built under another and never shown, given the focus by code, throw nothing" | r6-place-laidout (`Expected: null / Actual: _AssertionError (hasSize)`) |
| Painted now by every parent | `paintsChild` in `_placed` | the chart's round (Day, 320 wide) | r6-place-painted |
| The look gives no place to a control with none (F1) | `_placeOf` | the three "throws nothing and scrolls nothing" cases; the summary's and the correction sheet's turned cases | r6-placeof-place |
| An arrow key waits for the scope's lists where a control has no place (Q2) | `_measurable` in `inDirection` | the chart's arrows (Day, 320 wide); the fill-in arrows | r6-arrows-place |
| ... and is made after they are built | `_widen` in `inDirection` | the fill-in arrows (Down goes to B without it) | r6-arrows-widen |

**The control the keyboard is on stays in sight** (`_keep`, `_lastLook`, `_bringBack`, `_leadOf`; R1 of w2fix-r4,
V4-1 to V4-4 and question 1 of w2fix-r5, F2, F3 and F5 of this round). As `_keep`'s doc says: a control the keyboard
is on is brought back in sight, as Tab shows one, when all of these hold between the last look that found it whole
and this one:

| Condition | Code | Case | Bite |
|---|---|---|---|
| It has a place on the page (F1) | `_placeOf` | the three "throws nothing and scrolls nothing" cases | r6-placeof-place |
| The last look found it whole | `!before.whole` | a drag takes the button out of sight, then lines above it | r1-was-shown |
| It kept the focus | `now.node != before.node` | the focus moved by code onto a button below the foot | r1-same-node |
| Or got it back when a route above closed (Q1) | `_lastLook` | the dialog, the page, two dialogs closed one by one | r5-parked |
| (the route must have closed) | `parked.away.isActive` | the focus put back by code while the dialog is open | r5-came-back |
| (the route is the one the focus is in, as it moves on: F5) | the follow in `_lastLook` | Q1J, a dialog that replaced the one the button opened | r6-away-follows (`<64.0> / <196.0>`) |
| (forgotten when another control of its route takes the focus) | `_parked.removeWhere` | a dialog closing onto another row by code | r5-forget-other |
| (forgotten when it leaves the tree) | same | the button leaves the list while the dialog is open | r5-forget-gone |
| (forgotten when the keyboard is put down) | `_parked.clear()` | a dialog closed by a touch | r5-parked-touch |
| Same scroll view | `now.list != before.list` | a button the app moves into another list | r5-same-list |
| The view has not scrolled, at the look | `_still`, pixels | a wheel turned as lines go in | r5-look-offset, r1-same-offset, r5-same-offset |
| Is not scrolling (V4-2) | `_still`, `isScrolling` | a scroll bar's thumb held; a trackpad pan held | r5-scrolling |
| Same width | `now.width` | the screen getting narrower | r5-width |
| Same size | `now.size` | a button whose words grow as it is pressed | r5-same-size, r1-same-size |
| Its place in the content moved (V4-1) | `now.lead` | the keyboard opening under a list that starts at its foot | r5-lead, r1-same-place |
| ... for a control a pinned header holds, by its header's place (F2) | `_leadOf` | "lines said above a pinned header not pinned yet bring the button it holds back in sight, ringed" | r6-pinned-lead, r6-pinned-where (expectRinged: the button at 1396..1444) |
| At the next frame's start | `scheduleFrameCallback` | the shorter section's glide (card 8); the note screen at 200%; Shift+Tab just after; the restless control | r5-deferred (128.0 > 22.8; ...) |
| Dropped: the keyboard put down | `_bringBack`, the mode | a finger put on the list just after the lines | r5-keyboard-down |
| Dropped: the control lost the focus | `primaryFocus != place.node` | Shift+Tab just after the lines | r5-lost-focus |
| Dropped: the control left the tree; the ring left the tree | `!place.focused.mounted`; `!attached` | none: guards (limits, L1) | none |
| Dropped: the view scrolled | `_still`, pixels, at the bring-back | the shorter section the app brings in at once (card 8) | r5-bring-offset, r5-same-offset (`[2]` 68.0 instead of 72.0) |
| Dropped: the view began to scroll (V4-3) | `_still`, `isScrolling`, at the bring-back | the shorter section's glide (card 8); the note screen at 200% | r5-scrolling (128.0 > 22.8; -610.5) |
| After a bring-back, the place kept is where it left the control; pushed the same way again, brought back again | `_place = kept; _way = place.way;` | 1 then 2 lines; 3 then 6; a section growing in over 300 ms | r5-kept |
| Pushed back the other way: not chased | `way != 0 && now.way != way` | the restless control | r5-one-way |
| Nor the same way for a second or more (F3) | `frame - _runFrom >= _runFor` | "a control in a scroll view pushed the same way after every bring-back is chased for a second at most, and then the app stops drawing frames" | r6-run-bound |
| A look that finds it whole, or a new focus, ends the run | `_way = 0` | lines in, then taken away once the row is at the top | r5-run-ends |
| The keyboard put down forgets the place | `_place = null` in `_watch` | lines going in while the keyboard is put down | r1-touch-forgets |
| The bring-back's own scroll does not reset the frame guard | `_misses = misses` | the restless control | r1-guard |
| The frame guard: twice moving with nothing in between, stop | `_misses++ < 2` in `_watch` | "a control whose place never settles does not keep the app drawing frames" (card 7) | r-guard |
| A control an overlay draws is never scrolled for | `_drawnIn` | the overlay case (card 8: its own fault check) | r1-overlay |
| The bring-back itself | `_keep(frame);` | lines above a button in a list, in a dialog, above a tall stop, under a pinned header; Complete and Save refused | r1-keep |

`now.whole` (nothing to bring back) and `!now.lead.isFinite` have no bite of their own. The first returns where
`_show` would scroll nothing. The second keeps Flutter's infinity where `_leadOf` can't find a pinned header's place
for the control it holds: a list running up the screen, a sliver growing backwards, a null `childScrollOffset`, or a
walk that never reaches the list; the control is then left alone, as at base. No case reaches it, since no screen
has such a list (an open question below).

## Limits

Each limit was checked at the head and at c509508, with the same probe in the same copy: verify-r5's probes for L1
to L3 (the per-case table above), and w2fix-r5's `probes/r5_limits_test.dart` for the fifth round's three
(`w2fix-r6/logs/v/limits-base.log`, `limits-head.log`; 7 of 7 pass at both). None is fixed: none is in a card, and
each is the same at base or without the ring.

- **L1. A removal set in motion between the look and the next frame doesn't drop the bring-back** (verify-r5).
  Unchanged: defer D2 prints "the list set to [196.0]" at both, for a row taken out, the list taken off the page,
  the page replaced and the app's root rebuilt. In Flutter's frame order no build runs between the look and the next
  frame's start, so `_bringBack`'s two guards (`!place.focused.mounted`, `!attached`) see nothing yet, and have no
  case.
- **L2. The phone turning is not undone** (verify-r5; the fifth round's third). Unchanged but for F1: lead L3
  turns the phone with the keyboard on row 12. The offset is kept, the row lies past what the turned list lays out
  (rect NaN), and it is not ringed, as without the ring. A line said above it now throws nothing and scrolls nothing
  (card 1; the three "throws nothing and scrolls nothing" cases and the two screens' turned cases). The limits
  probe's turn: the offset is 64 in portrait, in landscape and back again; the row is NaN in landscape and at
  792..840 back in portrait. The same at both. The width check refuses on purpose: content laid out afresh at a new
  width is no line said above.
- **L3. A pinned header that grows pushes the rows under it out of sight unseen** (verify-r5). Unchanged: lead L5b
  prints the same line at both (row 15 at 820..868, not ringed whole), and focus_ring_test's "limit: a pinned header
  that grows pushes the row the keyboard is on past the foot, unseen" holds it. Card 6's own lead is only for a
  control the header itself holds, where Flutter's is infinite; a row under the header keeps Flutter's finite lead,
  which takes the pinned headers off.
- **A line taller than the room the list lays out beyond its edge** (the fifth round's first): changed for the
  better, with no useless scroll now. A 200 or 300 px line above row 15 at the foot brings it back, as before (64
  -> 264, 64 -> 364; the row at 792..840, ringed). A 600 px line pushes the row past what the lazy list lays out,
  and the list keeps it alive because the focus is in it. At c509508 the ring read that row's stale offset and
  scrolled 56 px for nothing (64 -> 120, the row still unlaid out). Now the row has no place (card 1), so the ring
  scrolls nothing (64 -> 64), as without the ring (60 -> 60). The row stays focused, unlaid out and unringed until
  the next Tab, which builds its list and goes on from it (card 1's wait). Bringing the row back would need its real
  offset, which the list doesn't know until it lays the row out (Flutter's `showOnScreen` has the same limit).
  Card 8's long section is the same case: the header's place is lost, the look asks nothing, and the app's own
  scroll is what brings it in (open question 5).
- **A scroll view nested in another** (the fifth round's second). Unchanged: three lines going in above the inner
  list, or inside it above row 15, leave the outer list at 108 and the row at 924..972, below the 844 px foot,
  focused and not brought back, the same at both. The rule looks only at the nearest scroll view (`_listAround`):
  the inner one shows everything it holds, so the row is whole in it before and after.
- **A pinned header in a list that runs up the screen, or a sliver growing backwards** (new this round, card 6):
  `_leadOf` keeps Flutter's infinite lead there, and a control the header holds is left alone, as at c509508. No
  screen has such a list.

## Signatures and shared files

- `apps/mobile/lib/design/widgets/focus_ring.dart`: no public name or signature changed (`FocusRing`, `FieldRing` and
  the rest as at base). Private only: top-level `_hasPlace(FocusNode)`, `_placed(RenderObject?)`,
  `_laidOut(RenderObject)` and `_leadOf(RenderBox, RenderAbstractViewport)`; `_Traversal.inDirection` (Flutter's
  override point, now overridden) with `_measurable(FocusNode)`; `_unbuiltIn(FocusScopeNode)` and
  `_widen(unbuilt, then)`, split out of `_buildLists`; `_Moves.pressed` is a `List<Object>` (a Tab's way or an arrow
  key's direction); `_RenderRing._keep(Duration frame)`, `_runFrom` and `_runFor`.
- Shared test helpers: none changed (`tab_kit.dart` and `encounter_kit.dart` are untouched). File-local in
  `focus_ring_test.dart`: `statusOverHeader({scroll, said, grown, button})`, `keptPast(tester, finder)`,
  `_replaceWith(route, buttons, {dialog})`, the fixtures `_Refuses`, `_FillsIn` and `_KeptAlive`,
  `openSection(..., above, laidOut)` and `_Sections(above:)`. In `tab_order_test.dart`: `press(tester, {back})` (a
  Tab that also checks nothing was thrown, now used by the round group's `roundOnTallScreen` and `expectRounds`),
  `openChart(tester, run, {problems})`, `keptPast(FocusNode)` and `wheel(tester, by)`.

## Tests outside `test/design` changed (all allowed by the brief)

- `test/features/encounters/summary_screen_test.dart`: one case added in 62822c2 ("Complete pressed from the
  keyboard and refused once the phone has turned: nothing fails"); no existing case changed.
- `test/features/encounters/correction_sheet_test.dart`: one case added in 62822c2 ("Record that it was declined
  pressed from the keyboard and refused once the phone has turned: nothing fails"); no existing case changed.
- `test/features/patients/patient_screen_test.dart`: untouched. The chart's cases went into `tab_order_test.dart`.

## Stale design lines (docs/** not touched)

`docs/design/phase-6-orders-inventory-alerts.md`:
- Line 13 (Status): "IF The focus ring | Not started | Nothing (wave 2)". The ring has been built through six
  rounds on the wave 2 branches and is not yet on the PR.
- Lines 294 (2.3, risk 15) and 841 (13.3): they name the ring's colour only. Nothing in the design names what
  IF-ring now also owns: Tab's reading order over the controls with a place on the page, Tab building a lazy
  list before it steps, the arrow keys, Tab's wrap within a route, and keeping the control the keyboard is on in
  sight. There is no "As built (IF)" paragraph in 2.3.
- Line 881 (the IF-ring card): its files leave out `phone/design/widgets/focus_ring.dart`,
  `phone-test/design/tab_kit.dart`, `tab_order_test.dart` and `tab_round_test.dart`, and its words cover only
  the drawing.
- Line 605 ("The focus ring is IF's (plan risk 15), landed before these screens") is true only once wave 2 lands.
  Every new screen of this phase would also want its Tab round in `tab_order_test.dart`'s "every stop once a round,
  both ways, on every other screen" group, which line 605's "(labels, focus order)" does not ask for.

`IMPLEMENTATION_PLAN.md` line 506 (risk 15) frames the unit as the ring's contrast alone, the same as line 294.

## What could not be done

- Home at 200% text (card 3): Shift+Tab loses the visit tiles. The cause is in `home_tiles.dart`, a feature file
  outside this round, and it is the same at base. That case is left out of the round group, with a comment saying
  why.
- No case for two of `_bringBack`'s drops (the control left the tree; the ring left the tree). In Flutter's frame
  order no build runs between the look and the next frame's start, so neither can happen (L1). They stay as guards.
- No case for `!now.lead.isFinite`, which still holds for a list running up the screen or a sliver growing
  backwards with a pinned header (card 6). No screen has such a list.
- No check in `_intoGrid` for a grid cell kept past what the grid lays out. I could not make a cell's box go unlaid
  out: a grid lays out each cell at a fixed size by itself.
- "Flags saved." at 320 px and 200% text is cut by 20 px after Save. The cause is the screen's own `focusInView`, not
  the ring.
- Three verify-r5 probe cases fail in the probe itself, the same at base and in verify-r5's own logs (chartwalk at
  320/200% scrolled through; defer D1; run R2 without the ring). They are not mine to change, and say nothing of
  the ring either way.
- The limits above are not fixed: none is in a card, and each is the same at base or without the ring.

## Open questions

1. The bite runner: `run-bites2.mjs` (19:48, changed by its owner; I did not touch it) now has run-bites3's rule
   for widget-test failures, and also counts a thrown number as no assertion. Every bite here was run with
   run-bites3.mjs, as the brief says. They should read the same under run-bites2.mjs.
2. Home at 200% text (card 3): should `_Tiles` keep its last answer across a rebuild
   (`AutomaticKeepAliveClientMixin` or a provider), so Shift+Tab finds the visit tiles again? That is a feature-file
   change for Home's owner. The round's case would then take 200% back in.
3. "Flags saved." at 320 px and 200% text: the line and Change flags are 335 px apart, and the list shows 258.5 px
   there, so no scroll shows both. Should the screen's `focusInView` show the line rather than the button, or the
   sheet say it some other way? A question for the patient chart's owner.
4. A pinned header in a list running up the screen, or in a sliver growing backwards: the ring leaves a control
   that header holds alone, as at base. Take Flutter's `AxisDirection.up` case into `_leadOf` (with a reversed
   fixture) when a screen needs one?
5. A header pushed past the room the list lays out beyond its edge (card 8's long section) has no place, so the
   ring asks nothing and relies on the app's own scroll (`ensureVisible`). The note form scrolls an opened
   section's header in itself (`note_form.dart`'s `_reveal`, which `_Sections` copies). Should the ring bring such a
   control back once its list lays it out again, or is the app's scroll the rule?

## Checks (at the head 5aa6263; logs in `w2fix-r6/logs/`)

| Check | Exit | Result |
|---|---|---|
| `pnpm -s lint` | 0 | clean (`final-lint.log`) |
| `pnpm -s format:check` | 0 | "All matched files use Prettier code style!" (`final-format.log`) |
| `pnpm -s typecheck` | 0 | clean (`final-typecheck.log`) |
| `node tools/phi-guard.mjs` | 0 | "PHI guard: 1231 files clean" (`final-phi.log`) |
| `node tools/card-check.mjs` | 0 | "Task card check: 3 cards clean" (`final-card.log`) |
| `node tools/decisions-check.mjs` | 0 | "355 markers clean, 95 naming their row and 260 by rule" (`final-decisions.log`) |
| `git diff --check c509508..HEAD` | 0 | nothing |
| `gitleaks git --redact --exit-code 1 --log-opts="c509508..HEAD" .` | 0 | after every commit; at 5aa6263 "8 commits scanned ... no leaks found" |
| The phone, whole, once, under the lock: `flock <lock> sh -c 'cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test'` | 0 | 331 files formatted, 0 changed; "No issues found!"; 4495 passed, 29 skipped, none failed (`suite.log`; 20:47:55 to 20:58:25 UTC, 630 s with the lock's wait, of which `flutter test` 10:18) |
| This round's bites (`bites.json`, 12) | 0 | 12 of 12 bite, 17 test runs all on an assertion (`bites-own-final.log`, 109 s) |
| Earlier bites (`bites-earlier.json`, 106 of 112 run) | 0 | 106 of 106 bite, 165 test runs all on an assertion (`bites-earlier-final.log`, 1141 s); four re-pointed, five re-tested (above) |

The suite's 4495 are w2fix-r5's 4373 plus this round's 122 new cases: `focus_ring_test.dart` 113 -> 130,
`tab_order_test.dart` 69 -> 172 (the new group's 92, the chart's round in five runs, the F4 group's 6),
`summary_screen_test.dart` and `correction_sheet_test.dart` one each. No test outside my files failed, so none was
changed for a failure.

## Timings of the round's new cases

Each case was timed alone (`flutter test --concurrency=1 --reporter json` over the four files that have new cases,
with nothing else running; `logs/newcase-times.json`). `tools/new-case-times.py` finds each case whose
`testWidgets(` line this round added and sums them (`logs/newcase-times.txt`):

| File | New cases | Their time | All cases | All time |
|---|---|---|---|---|
| `test/design/focus_ring_test.dart` | 17 | 2.6 s | 130 | 21.9 s |
| `test/design/tab_order_test.dart` | 103 | 49.3 s | 172 | 108.4 s |
| `test/features/encounters/summary_screen_test.dart` | 1 | 0.6 s | 29 | 21.3 s |
| `test/features/encounters/correction_sheet_test.dart` | 1 | 0.5 s | 58 | 39.3 s |

That is 122 new cases in 52.9 s, all passing. By group:
- every other screen's round (card 3): 92 cases in 40.7 s, the longest 1.2 s (the Outreach note at 320 px);
- the chart's round: 5 runs in 6.0 s, the longest of all at 1.4 s (Night run);
- the chart's F4 group: 6 cases in 2.6 s;
- the fill-in group: 3 cases in 0.4 s;
- R3: 0.5 s;
- F2's four cases with the old pinned header case: 0.6 s;
- card 8's two section cases: 0.3 s.

The card tables give each card's own runs on the shared machine (for instance, the new group's 92 in 61 s at card 3,
with two agents on four CPUs).

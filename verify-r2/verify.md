# Verify R2: w2fix-r2 (Tab's wrap and order) at 6697e78

Worktrees (mine, detached; both removed after the probes were copied):
- head: /home/user/sineobex/.claude/worktrees/p6-w2-ver-r2 at 6697e78457fce9781b16a7240bd1295ea59d2221
- base: /home/user/sineobex/.claude/worktrees/p6-w2-ver-r2-base at 0386cf7cab3b0795d8f7d9cea2641bdf24de8444

Probes (each `.dart` goes in `apps/mobile/test/design/`; they import `tab_kit.dart`, so at the base
copy the head's kit in too):
<scratch>/p6/verify-r2/probes/
Work logs (the order walks at both commits, the onscreen, sheet, findings, semantics, date and
pinned runs): <scratch>/p6/verify-r2/work/
Walk tools: <scratch>/p6/verify-r2/tools/

Status: done. V-R1 and V-R2 are closed on every screen the walks cover. Three findings: two
minor ones the unit brings in (F1, F2) and one major one the base had too, on the paths this unit
rewrote (F3).

The mechanism (item 1). The ring's own policy, `_Traversal`, is an `OrderedTraversalPolicy` with
reading order second and `_reveal` as its focus callback. Its `_step` runs Flutter's own step with
the scope's edge set to stop. At the scope's end, `_keepsFocus` gives a closed loop for a route of
the root navigator (the scope round it is above the ring) and for any route that is not a page (a
sheet, a dialog, a popup); `_wrap` then goes to the scope's first (last) stop, into a page the scope
holds, through `_reveal`. A page on the shell's navigator keeps its own edge and goes on to the bar.
`routeTraversalEdgeBehavior` was not usable because go_router builds the root navigator. The order
comes from `_ScrollStops`, a scroll behaviour that puts a traversal group with the ring's policy
round every scroll view, and from `_buildLists`, which builds every unbuilt vertical list of known
length in the scope for one frame before a move and takes the move after it. The code does what
the report says, but for the sentence on when the build runs (F2).

## Findings

### F1 (minor). Tab into the date picker's year grid now jumps a century from the chosen year

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:269` (`_buildLists`) and `:315`
  (`_unbuilt`), reached through `_ScrollStops` (`:379`). That behaviour puts every scroll view of
  every route, Flutter's own included, under the ring's policy.
- Failure: the date picker is on every date field (Add problem's "Date it started", a note's date
  fields, referrals).
  1. Open the calendar and Tab to the month and year button.
  2. Press Enter for the year grid. It opens scrolled to the chosen year, 2026.
  3. Press Tab.
  - Head: the focus lands on 1926 and the grid scrolls 1434 px to its top (Day; 1486 px at 320 px).
  - Base: it landed on 2005 and the grid moved 86 px.

  The whole-list build takes Flutter's year grid (a lazy, vertical grid of known length) for one
  of the page's lists and builds it whole, so Tab's first stop is the grid's first year. The brief
  says Flutter's routes are unchanged (item 8); this changes one, and scrolls where the person did
  not ask (item 6). Nothing is lost: the arrows still move and Enter still chooses. But a person
  after a recent year now starts a hundred years away. The unit raised this as its open question 2
  and left it open.
- Probe: `probes/verify_r2_date_test.dart`.
  - Head: `probes/verify_r2_date-head.log` fails with "Tab into the year grid, opened at 2026, lands
    on 1926, 1434 px of years away from where it opened".
  - Base: `probes/verify_r2_date-base.log` passes (2005 in Day, 2008 at 320 px).
  - The unit's own `verify_r_date_test.dart` shows the same at all three runs (`work/date-head.log`,
    `work/date-base.log`).
- Fix: build whole only the page's own lists. Skip a list whose route is not a `PageRoute` (the
  date picker's dialog, a dropdown's popup), or at least skip a `RenderSliverGrid`. Hold it with a
  test that Tab into the year grid lands within the rows it opened on. None of the unit's bites
  needs the build inside a dialog; if one of the app's own dialogs does, name those dialogs instead.

### F2 (minor). A Tab between two stops in no list still builds every list and waits a frame, and a second Tab in that frame is lost

- Where:
  - `apps/mobile/lib/design/widgets/focus_ring.dart:174` (`_move`: `if (_moves.waiting ||
    _buildLists(...)) return true;`).
  - `:269` (`_buildLists` skips the build only when the stop and the next one are in the same list).
  - `:261-268`, the doc comment, says the build runs "before a move that goes into or out of a list".
- Failure, in two parts:
  - **Cost.** The Patients tab with "Demo Person" searched (20 rows, 4 built), focus on the bottom
    bar's Home. Press Tab to Patients: two stops, neither in a list.
    - Head: the move waits a frame and builds all 20 rows in it (4 before, 20 in the move's frame,
      4 after).
    - Base: builds none and moves the focus at once.

    Every such Tab repeats the build, since the lists drop the rows again afterwards. The unit
    report says "the whole-list build runs only for a Tab move that enters or leaves a list"; the
    code does not do that, and its comment says the same wrong thing. A note's form at 200% text,
    or a result list after several Show more, is built whole on each of those Tabs.
  - **Lost key.** From Home, send two Tab key events before the next frame. The head moves once
    (Patients); the base moves twice (Start). The second press is reported handled and does
    nothing.
- Probe: `probes/verify_r2_cost_test.dart`. Head output `probes/verify_r2_cost-head.log`: both
  cases fail. Base output `probes/verify_r2_cost-base.log`: both pass.
- Fix:
  - Build only when the move enters or leaves a list, or wraps: the current stop or the peeked next
    one is in a list, or the peek finds no next stop.
  - Count the presses that arrive while a move waits and take them in the post-frame callback,
    rather than dropping them.
  - Correct the comment and the report's sentence.
  - Hold both with the probe's two cases.

### F3 (major; the base does the same). On a tab page with no stop of its own, the wrap leaves the focus on the page's scope and Tab never moves again

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:246` (`_wrap`) and `:186-190` (`_step`,
  "Nothing in the scope has had the focus yet: its first (last) stop, Flutter's own way").
- Failure:
  - **Setup.** Sign in as a role without patient records (`permissions: ['encounters.chart']`) and
    open the Patients tab. The page shows only the notice "Your role in this team doesn't include
    patient records." and has no control, so its only stops are the bar's.
  - **From the bar.** Focus Home and press Tab: Patients, then Start, then the Patients page's own
    scope. Nothing is shown focused and there is no ring, and every later Tab leaves the focus
    there. Shift+Tab from Start does the same.
  - **From a touch.** Opened by touch, the tab leaves the focus on a scope, and from there Tab and
    Shift+Tab never move at all.
  - **Why.** `_wrap` takes the shell's first member, which is the page's scope. On a scope with no
    stop, `findFirstFocus` gives back the scope itself, so the loop stops on it. `_step` then sees
    a scope with no focused child and hands Flutter's own step a node whose only first stop is
    itself.

  A keyboard user is trapped until they touch the screen. The base does the same: Flutter's own
  step to the scope above lands there too. So this is not a regression, but it is V-R1's failure:
  the wrap ends with no ring and nothing shown, on a screen the walks do not cover, on the paths
  this unit rewrote.
- Probe: `probes/verify_r2_empty_test.dart`. Head output `probes/verify_r2_empty-head.log`, base
  output `probes/verify_r2_empty-base.log`. All four cases fail at both commits: the two that start
  on the tab at press 2, the two that start on the bar at press 4 ("press N left the focus where
  it was").
- Fix:
  - In `_wrap`, pass over a nested scope with no traversable stop and take the next member in order.
  - In `_step`, treat a focused scope with no stop as at its end, so its edge applies (on to the
    bar).
  - Test: the role above on the Patients tab. Tab and Shift+Tab come round Home, Patients and Start,
    each ringed, never resting on the page.

## Questions

1. **At 200% text, Shift+Tab hides each Patients row's name under the pinned search box.**
   - What happens: going up the results, each row is aligned by its bottom. A row is 582 px tall,
     and only 274.5 px shows below the pinned search box. So the row's top, with the person's name,
     sits under the box, and the ring's top is cut off there (rows 20 to 10,
     `probes/verify_r2_patients-head.log`). Tab aligns each row by its top instead.
   - Why it is not shown as a regression: the reveal (`showOnScreen` in `_reveal`) is w2fix-r's and
     unchanged here, and the base never reached these rows by Shift+Tab, so there is nothing to
     compare (`probes/verify_r2_patients-base.log`).
   - The question: should a stop taller than the space be revealed from its top both ways? In Day
     and at 320 px every row shows whole below the pinned box, with its ring, both ways.
   - A related gap: `tab_kit.dart`'s `expectRinged` and `_visibleAround` take no account of the
     pinned box, so a row hidden under it would pass them.
2. **The V-R2 c test runs only in Day.** `tab_order_test.dart`'s conditions chooser test runs in
   Day only, though item 5 names Day, 200% text and 320 px. My sheet probe shows the rounds right
   at the head in all three runs (`work/sheet-head.log`: all eight conditions and both buttons, both
   ways, 100% shown). Should the test run at all three, where the list is least built?

## Checked and sound

- **V-R1 a to d are closed.** At the head:
  - a: Tab from Start lands on the Patients search box.
  - b: New patient's Tab from Create patient lands on its first stop, the back button.
  - c: a note's Shift+Tab from its first stop lands on Continue.
  - d: on the Change flags sheet at 200%, Tab from Reason lands on Choose a risk level.

  Each is 100% on screen and ringed (`work/findings-head.log`, the earlier verification's probes,
  all 7 passing).
- **V-R2 a to c are closed.**
  - a: New patient comes back to its first stop after the wrap.
  - b: Tab from Start reaches the search box, then the 20 rows in order.
  - c: Shift+Tab in the conditions chooser reaches Done and Cancel and stays in the dialog. Its
    rounds visit all eight conditions and both buttons both ways, in Day, at 200% and at 320 px
    (`work/sheet-head.log`).
- **Order walks.** I walked the five runs, both ways, at both commits (`work/order-*.log`, with
  `tools/walks.py` and `tools/sets.py`).
  - The head visits every stop the base does.
  - Every head walk comes back to its first stop. The one that seems not to, Red flags at 200%
    back, is the probe's doing: Save & Close is rebuilt each lap, and the same 9 stops repeat.
  - Every difference comes from W2's groups, the pinned search's order, the whole-list build, or
    W1's wrap.
- **Last buttons.** Create patient and Update and save are met once a round, last, in every run
  (the unit's tests pass at the head, and the walks agree).
- **Every stop on screen with its ring's room.** That holds both ways in Day, at 200% and at
  320 px on every walked screen, but for the Patients rows at 200% (taller than the space, the
  earlier verification's question 4) (`work/onscreen*-head.log`).
- **Patients tab, scrolled.** Every row shows 100% below the pinned search with its ring in Day and
  at 320 px, both ways, and none is skipped. After a touch scroll to the middle, Tab from the search
  box goes to Clear search, Born, then the rows in order, scrolling the list back to them as the
  order says (`probes/verify_r2_patients-head.log`).
- **TalkBack's order is unchanged.** I re-ran the unit's semantics probe at both commits: 164
  semantics lines, the same at both. The unit's `sem.diff` is stale; it is older than its logs.
- **Groups are unchanged.**
  - The risk level dialog's logs are the same at both commits (182, 162 and 150 lines, 0
    different).
  - The dropdown menu and a text field's arrows are unchanged.
  - The containment probe differs only at the Born sheet (W3), which now keeps the focus both ways.
- **No group where none belongs.** Text fields, dropdown menus and menus turn their overscroll
  indicator off, so they get no group (Flutter's `copyWith(overscroll: false)`).
- **The Next key.** From New patient's first field, Next goes to Street name, then Add, each with
  16 px room, in Day, at 200% and at 320 px, and never wraps (`probes/verify_r2_next-head.log`). At
  the base it jumped to Create patient.
- **Pointer focus, autofocus and focus moved by code never scroll or wrap.** `_reveal`,
  `_buildLists` and `_wrap` run only from the policy's next and previous.
- **The date picker.** Its Tab round and the day grid's arrows are unchanged. The year grid's
  arrows are unchanged too; Right staying on 1934 is because 1934 is in the grid's last column.
- **Routes.** The date picker and the risk dialog keep the focus. A page on the shell's navigator
  goes on to the bar (Tab from New patient reaches Home).
- **Tests outside the unit's files.** None changed (`git diff --stat`). `focus_ring_test.dart`'s
  renamed case is caused by the card, and it still bites `r1-reveal-room` and `r1-reveal-policy`.
- **Bites.** The unit's bites, 7 of its own and 17 of w2fix-r's, all bite, per the unit's logs
  `bites-final.log` and `bites-w2fix-r-head.log` in
  `<scratch>/p6/w2fix-r2/`.
- **Tests and accessibility at the head.**
  - `tab_round_test.dart` (8) and `tab_order_test.dart` (43) pass.
  - `patients_screen_test.dart` passes (64 tests, `expectScreenOk` in every run).
- **No audit side effect.** The whole-list build logs nothing: reads are logged by the screens'
  own reads (search runs, chart reads), not by building rows.
- **Cost per frame.** There is no new work every frame, and the ring settles after a wrap
  (`pumpAndSettle` ends in every probe). The cost of each Tab is F2.

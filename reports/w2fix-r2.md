# w2fix-r2: Tab's round of a page, its wrap and its order

Branch `p6/w2fix-r2` (worktree `.claude/worktrees/p6-w2fix-r2`), base 0386cf7. Backup pushes to
`claude/p6-wip-w2fix-r2` after each commit, each after a clean secret scan of base..HEAD. Scratch
logs and the probes (not committed) are in
`<scratch>/p6/w2fix-r2/`
(`probes/` holds the probe test files; the `*-base.log` and `*-head.log` files are their output at
the base and at the head).

## Commits

| SHA | Subject |
|---|---|
| 02b73dd8b1f6213bf2b94595f8d2fe0c1ec53ce2 | Keep Tab's wrap at a top-level page's end inside the page, on screen (V-R1) |
| da3c2449ec31a8327e4a267d63e9e65c1553264c | Keep the focus in a sheet or dialog wherever its navigator is (question 2) |
| 0b446d835fa4823c66cbca2bfab75dc69e6de02f | Sort each scroll view's stops as one unit in Tab's order; build a list whole before Tab enters or leaves it (V-R2, question 5) |
| ddec0b894d8b93190269d520a84d436c183e957f | Test Tab's wrap on a page whose first and last stops are its list's ends (V-R1) |
| 6697e78457fce9781b16a7240bd1295ea59d2221 | Check Shift+Tab from the bars below the Patients results lands on the list's last stop |

Head: 6697e78457fce9781b16a7240bd1295ea59d2221, pushed to `claude/p6-wip-w2fix-r2`.

Files changed (base..HEAD): `apps/mobile/lib/design/widgets/focus_ring.dart`,
`apps/mobile/lib/features/patients/patients_screen.dart`, new tests
`apps/mobile/test/design/tab_round_test.dart`, `tab_order_test.dart` and their kit `tab_kit.dart`,
and one test of w2fix-r's in `apps/mobile/test/design/focus_ring_test.dart` (see "w2fix-r's
bites"). No other file; no screen file outside the ones the brief gave. `flag_sheet.dart` needed
nothing (W2's general fix settles the conditions chooser; W4 found no defect).

## W1 (V-R1): the wrap stays inside the page, on screen, ringed. Done

Reproduced first, with the regression tests at the base (`w1-base2.log`): Tab from Start on the
Patients tab focused "Demo Person 26" at y -192..10 (the list shows 117.5..700); New patient's wrap
focused "Unsheltered (street or outdoors)" at y -459..-412; the SRH note's Shift+Tab from its first
stop focused "Follow-up" at y 1150.5..1206.5; the Change flags sheet at 200% text focused "Choose a
risk level" at y 136..256 with only 329.5..772 of the sheet's list showing. The verification's
numbers.

**Mechanism, and why.** `Navigator.routeTraversalEdgeBehavior` could make the root navigator's
routes closed loops, but go_router 18.1.0 builds that navigator itself and offers no way to set it.
So the edge is handled in the ring's own policy, `_Traversal` in `focus_ring.dart`, which the root's
Next and Previous actions, a field's Next key and Flutter's own parentScope carry-on all run:

- `_step` takes Flutter's own step with the nearest scope's edge set to `stop` for that call, so a
  move inside a scope is exactly Flutter's; only at the scope's end does the app decide.
- `_keepsFocus` says which scopes come round inside themselves: a scope whose enclosing scope is
  above the ring (a route of the router's root navigator: its enclosing scope is the View's own,
  above the ring, where Flutter's policy and its scroll would pick the stop), and (W3) any route
  that is not a page. Any other scope keeps its own edge: a page on the tab shell's navigator
  carries on through the shell's scope, inside the ring, to the bottom bar, as Flutter does.
- `_wrap` goes to the scope's own first (last) stop, into a scope it holds (the tab shell's page)
  by that scope's first (last) stop, through `requestFocusCallback`, which is `_reveal`: on screen
  with the ring's 4 px of room, both ways.
- Only Tab and Shift+Tab (and a field's Next key, which Flutter sends through the same policy) at a
  scope's end do this. The arrow keys keep Flutter's directional moves (`inDirection` is not
  overridden); a move that is not at an end is Flutter's own step.

**Lazy lists.** The wrap reaches a page's true first and last stop because of W2's `_buildLists`:
before a move that enters or leaves a list (the wrap included), every list in the scope Tab goes
round that has children it has not built is given room to build them all for one frame, and the
move is taken after that frame. Screens that need it, from the order walks: the Patients tab's
results at every run (Shift+Tab into the results from below meets Show more and the last rows,
unbuilt while the list stands at its top), edit patient at every run, New patient in Day after the
wrap (V-R2 a) and at 200% text, and the Red flags note at 200% text and 320 px. Without it those
rounds closed early or met a stop twice (`order-test-nolazy.log`).

**Tests** (`tab_round_test.dart`, group "the wrap at a page’s ends (V-R1)"; `expectRinged` checks
the stop is wholly inside the screen and every list round it, and that its ring is drawn and whole,
which is the ring's room, or that a text field shows its own border):

- the Patients tab: Tab from Start, the bar’s last stop, comes round to the page’s first, on screen
  (V-R1 a)
- New patient: Tab from Create patient comes round to its first stop, on screen (V-R1 b)
- a note: Shift+Tab from its first stop comes round to its last, on screen (V-R1 c)
- the Change flags sheet at 200% text: Tab from Reason comes round to its first stop, on screen
  (V-R1 d)
- a page with no app bar: Tab from its last row comes round to its first, scrolled on screen
- a page with no app bar: Shift+Tab from its first row comes round to its last, built and on screen
- the Patients tab: Tab from New patient, the page’s last control, goes on to the bottom bar

**Bites** (`bites.json`): `w1-keeps-focus` (the root-route rule in `_keepsFocus` taken out) fails
both "page with no app bar" tests; `w1-wrap-reveal` (`_wrap` focusing without `_reveal`) fails
V-R1 d and both "page with no app bar" tests.

**Departure, with evidence.** Since W2, V-R1 a, b and c no longer fail when the root-route rule is
taken out (`bite.py` at 0b446d8): with each list sorted as one unit, Flutter's own wrap from the
View's scope lands on the same stops, and on the app's pages those are always on screen (an app
bar's first stop, a button below a list). They still hold the outcome. The rule is held by a page
built for it: a router's root page, as the app's top-level screens are, with no app bar, so its
first and last stops are its list's ends (`listPage` in `tab_round_test.dart`). A plain
`MaterialApp` would not do: its own "Navigator Scope" sits inside the ring.

## W3 (question 2): a sheet or a dialog keeps the focus wherever its navigator is. Done

`_keepsFocus`'s last line: a route that is not a page (a sheet, a dialog, a popup) comes round
inside its own scope at its end, whatever navigator it is on (the scope's parent is the route's
navigator's node). The Born sheet, on the tab shell's navigator, went on to the bottom bar.

- Test: "the Born sheet on the shell’s navigator: Tab and Shift+Tab come round inside it, never to
  the bar" (`tab_round_test.dart`).
- Bite: `w3-popup-keeps-focus` (that line returns false) fails it.
- The containment probe over the app's sheets and dialogs (`groups-base.log`, `groups-head2.log`)
  differs between the base and the head only at the Born sheet.

## W2 (V-R2, question 5): every stop once a round, in an order that holds still. Done

**A group per scroll view.** `_ScrollStops`, the app's scroll behaviour as the ring hands it to
every route, wraps each scroll view (round its overscroll indicator, inside its scrollbar) in a
`FocusTraversalGroup` with the ring's policy. The group is placed by the scroll view's own box and
sorts its controls among themselves, so where a list stands no longer decides the order: reading
order had sorted controls laid out past a list's visible edge among the controls outside it (above
the app bar, level with the button below the list), which closed a round early or met a stop twice.

- Why a scroll behaviour: it reaches every scroll view the app builds, Flutter's own included (a
  dialog's scrolling content, the date picker's grids), with no edit to any screen, and the group
  sits exactly round the scroll view.
- The group's policy is the root's, so a field's Next key inside a list moves and reveals as Tab
  does, not through Flutter's own scroll.
- A text field's own scroll view, a dropdown's menu, a menu and a tab bar turn their overscroll
  indicator off (Flutter's `copyWith(overscroll: false)` skips it), so they get no group: a field
  stays one stop, and a menu's items keep their own order and keys.
- `_Traversal` is now an `OrderedTraversalPolicy` with reading order as its second policy: with no
  order given it is reading order, as before; a page may give one with `FocusTraversalOrder`.

**The Patients tab's pinned search** gets an order of its own: `FocusTraversalOrder(order:
NumericFocusOrder(0))` round the pinned header's box (`patients_screen.dart`). The rows it pins
over are laid out above it, where reading order alone would put them first.

**Lists built whole for a move** (`_buildLists`, `_unbuilt`, `_listOf`, `_peek`, `_reach`): only a
vertical list of known length; a horizontal one (the date picker's months) or one that never ends
is left alone. A move from one stop of a list to the next of the same list does not wait. The wider
cache lasts one frame and is put back after the step; nothing runs per frame otherwise.

**Checked** (probes at the base and the head):

- Text fields: no group; their arrow keys keep their own bindings (unchanged).
- The dropdown menu: no group; its items keep their own order (`groups-*.log`).
- The date picker (`date-base.log`, `date-head.log`): its Tab round and the day grid's arrows are
  unchanged. Two changes, both from W2: at 200% text the base never reached its calendar button on
  Add problem by Tab, the head does; and the year grid, a lazy grid, is built whole when Tab enters
  it, so Tab now meets every year from the earliest (1926) where the base began at the first year it
  had built (2005). See open question 2.
- Nested scroll views: a scroll view inside another is a group inside its group, sorted by its own
  box (the conditions chooser inside its dialog, V-R2 c). Horizontal ones get a group too, and are
  not built whole.
- TalkBack's order: the semantics tree's traversal is identical at the base and the head on the
  Patients tab and New patient, at the top and scrolled, in Day, at 200% text and at 320 px
  (`sem-base.log`, `sem-head.log`, `sem.diff` empty). A traversal group's own focus node takes no
  part in semantics and `FocusTraversalOrder` is an inherited widget.

**Tests** (`tab_order_test.dart`):

- "every stop once a round, both ways, at every run (V-R2)", at each of the five runs: the Patients
  tab's results, New patient, edit patient, the encounter screen, the sexual and reproductive health
  note and the Red flags note. Each takes Tab's round on a screen tall enough for the whole page
  (every stop once, back to the start), then checks at the phone's own size that Tab meets exactly
  those stops in that order and comes back, and Shift+Tab the same in reverse.
- V-R2 a: New patient, after the wrap Tab comes back to the consent radios, the names and Date of
  birth, each once.
- V-R2 b: the Patients tab, Tab from Start comes round to the search box, then the results in order.
- V-R2 c: the conditions chooser, Shift+Tab from the first condition comes round to Done and Cancel
  and stays in the dialog.
- "a page’s last button, once a round, after every control above it (question 5)": Create patient
  and Update and save, at each run, once a round and last before it comes back.

**Bites**: `w2-scroll-groups` (no group round a scroll view) fails V-R2 c, Create patient and Update
and save (Day) and New patient's round (Day); `w2-patients-order` (no order on the pinned search)
fails V-R2 b and the Patients round (Day); `w2-build-lists` (no list built whole) fails V-R2 a and
the Patients, edit patient and New patient (200% text) rounds; `w2-step-after-build` (the waiting
move never taken) fails V-R2 a and the Patients round.

## W4 (question 6): every risk level is reached and chosen by keyboard. No change

Probed in all three places the dialog opens from, from each chosen value and with none: the Change
flags sheet and New patient (None, Demo: High, Demo: Medium) and the Patients tab's filter (no None;
Demo: High, Demo: Medium). Logs: the sheet and the filter in `risk-head.log` and
`risk-first-head.log`, the same lines at the base in `risk-base.log` and `risk-first-base.log`;
New patient in `risk-np2-head.log` and `risk-np2-base.log` (39 cases each, all three starts, the
150 lines the same at the base and the head). The earlier runs each lost some of New patient's
cases to the probe's own setup (first a finder for the chosen starts, then, for none chosen, an
unfocus that parked the focus above the routes, open question 3's case); `risk-np2-*` has them all.

- Tab and Shift+Tab meet the group's one stop, the chosen level's radio (with none chosen in the
  filter, the first radio), then Cancel, round and round inside the dialog: the radio group's idiom.
- From that radio, Down or Right chooses the next level and Up or Left the one before, wrapping at
  the ends (None, High, Medium, None in the sheet and New patient; High and Medium in the filter).
  A choice closes the dialog, so each level is one key away: from None, Down for High and Up for
  Medium; from High, Down for Medium and Up for None; from Medium, Down for None and Up for High.
- Space or Enter on a radio not chosen chooses it (the filter's first stop with none chosen); on
  the chosen one they do nothing and the dialog stays open, for Cancel or Escape.

So no level is out of reach and nothing changed. What the verification saw ("arrow down from the
chosen one changes nothing"): an arrow pressed while the dialog itself has the focus, just opened,
moves the focus in by position, whatever is chosen: Down to the top radio (None), Up to the bottom
stop (Cancel). A second Down then chooses the level after None, High, which is no change when High
was chosen; a second Up goes from Cancel to Medium's radio, and a third chooses from there. See
open question 1.

## The order walks, the base against the head

The order probe (`probes/verify_r_order_test.dart`) walks Tab, then Shift+Tab from where Tab's
walk ended, round sign-in, the Patients tab's results, New patient, edit patient, the encounter
screen, the wound care, SRH and Red flags notes, unlock and the start sheet, in each of the five
runs. Base: `order-base.log` at 0386cf7 (the Red flags walks, added to the probe later, in
`redflags-base.log`); head: `order-final.log` at 6697e78. Compared walk by walk with
`tools/walkdiff.py` (`order-final.diff`; `tools/walkshow.py` prints two walks side by side).

**The same at the base and the head**: sign-in, unlock and the start sheet (every run, both ways);
the encounter screen in Day, Night, High contrast and at 320 px; the wound care note in Day, Night,
High contrast and at 200% text; the Red flags note in Day, Night and High contrast.

**Different**, every one from W2 (the groups, the pinned search's order, the whole-list build), with
W1's wrap at the true ends:

- The Patients tab, every run, both ways. Base: Tab went on from the bottom bar to the rows already
  on screen (Demo Person 26 in Day) and never came back to the search box in 45 presses; Shift+Tab
  met 9 stops (6 at 200% text and 320 px) and none of the rows above the ones showing; at 200% text
  Tab met New patient and Born twice each and one row. Head: 28 stops each way, each once: Clear
  search, Born, the 20 rows in order, Show more, New patient, Home, Patients, Start, the search box.
- New patient, every run, both ways. Base: Tab went to Create patient after the fourth stop (after
  the first at 320 px) and never came back in 80 presses; at 200% text Tab met only the back button
  and Create patient. Head: 37 stops each way, Create patient last before the round comes back.
- Edit patient, every run. Base: Tab reached Update and save at the sixth stop and never came back
  in 80 presses (Day, Night, High contrast); 8 and 6 stops at 200% text and 320 px. Head: 20 stops
  each way, Update and save last.
- The encounter screen at 200% text. Base: Tab went round the 8 note types without the back button,
  never back in 40 presses. Head: 9 stops. Shift+Tab's walk is the same 9-stop cycle in reverse at
  both; it starts from a different stop because Tab's walk ended elsewhere.
- The wound care note at 320 px. Base met Continue twice a round, before and after Add wound; the
  head once, after it.
- The SRH note, every run. Base met Save & Close between the reasons and sections, 8 times a round
  (Day, Night, High contrast), and never came back in 120 presses at 200% text and 320 px. Head: 18
  stops at every run, the sections and reasons in order, then Save & Close and Continue.
- The Red flags note at 200% text and 320 px (against `redflags-base.log`). Base at 200% text: Tab
  went round without the back button, never back in 60 presses, and Shift+Tab met the back button
  twice and never Save & Close or Continue. Base at 320 px: Continue between each choice, 16 presses
  a round. Head: 9 stops each way, in reading order. The head's Shift+Tab walk at 200% text shows
  "never back" only because of the probe: it stops when it meets its first stop's node again, and
  that stop, Save & Close, is a child of a lazy list at that size, built afresh with a new node each
  lap (`probes/verify_r_rfnode_test.dart`: the first node unmounted, a new one in its place). The
  stops are the same 9, in the same order, every lap.

No other difference.

## What keeps working (the verification's Checked and sound list)

- Radio groups: the risk level dialog's keys are the same at the base and the head (W4's logs).
- Dialogs and sheets keep the focus: the containment probe, and W3 for the Born sheet.
- The dropdown menu, the date picker's own keys and a text field's arrow keys: as above.
- Reveal both ways with the ring's room, and the ring drawn inside at a list's ends:
  `focus_ring_test.dart` passes, and w2fix-r's bites still bite (below).
- Every stop that is not a wrap is wholly on screen with its ring, both ways, on the Patients tab,
  New patient, edit patient, the encounter, the wound care and SRH notes, in Day, at 200% text and at
  320 px (`onscreen-final.log`: 0 not wholly shown), but for the Patients rows at 200% text (46% of
  a row shows under the pinned search, the verification's question 4, inherent at that size).
- No new work every frame: the groups are built with their scroll views; the whole-list build runs
  only for a Tab move that enters or leaves a list, for one frame.
- `focus_ring_test.dart`, `contrast_test.dart` and every screen's accessibility checks: in the whole
  phone suite below.

## w2fix-r's bites

All 17 still bite at the head. The file with today's anchors:
`<scratch>/p6/w2fix-r2/bites-w2fix-r-reanchored.json`
(every `old` found once at 6697e78). Runs: `bites-w2fix-r-final.log` (15 ids, unchanged since) and
`bites-w2fix-r-head.log` (`r1-reveal-room` and `r1-reveal-policy` at 6697e78, every test of both
failing on an assertion).

Changed, in the new form:

- `r1-reveal-policy`: the anchor moved with the policy, now a class.
  - Was: old `final _traversal = ReadingOrderTraversalPolicy(requestFocusCallback: _reveal);`, new
    `final _traversal = ReadingOrderTraversalPolicy();`.
  - Now: old `_Traversal(this._ring) : super(requestFocusCallback: _reveal, secondary: ReadingOrderTraversalPolicy());`,
    new `_Traversal(this._ring) : super(secondary: ReadingOrderTraversalPolicy());`.
- `r1-reveal-room` and `r1-reveal-policy`: their Patients test is renamed, from "the Patients tab:
  Shift+Tab round from the bars below into the results shows the row it stops on" to "the Patients
  tab: Shift+Tab round from the bars below into the results shows the list’s last stop".

Why the test changed (commit 6697e78). It pressed Shift+Tab from the search box round through the
bars below the results until the focus was in a patient row, and checked the list had scrolled that
row on screen with room for its ring. With W2's whole-list build, Shift+Tab from New patient now
enters the results at their true last stop, Show more, which lay far below the list's end and
unbuilt; the move to it scrolls the list to its end, so the next stop, Demo Person 29, is already on
screen and neither the reveal's room nor its policy showed: `r1-reveal-room` no longer bit at the
head (`bites-w2fix-r-final.log`, line 4). The test now stops at the first stop back inside the
results, checks it is Show more, and checks Show more is scrolled on screen with the ring's room
(3917.5 of the list's 3929.5 scrolled, where the bare box would be 3913.5). Both bites fail it again.

## Signatures and shared files

- No public change: `FocusRing({key, required child})` and `FocusRing.ringKey` as before. Everything
  new in `focus_ring.dart` is private (`_Traversal`, `_Moves`, `_ScrollStops`).
- New shared test kit, owned by this unit: `apps/mobile/test/design/tab_kit.dart` (`describe`,
  `focused`, `tab`, `tabUntil`, `walk`, `drawnRing`, `expectRinged`, `focusWithin`, `findPeople`,
  `newPatient`, `flagsSheet`). `listPage` lives in `tab_round_test.dart`.
- The ring now hands every route a scroll behaviour of its own (`ScrollConfiguration` inside the
  ring). A screen that sets its own `ScrollConfiguration` below it replaces it, and its scroll views
  then get no group; none does today.

## Checks

All at 6697e78, in the worktree.

| Check | Exit | Result |
|---|---|---|
| `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck` | 0 | clean |
| `node tools/phi-guard.mjs` | 0 | 1231 files clean |
| `node tools/card-check.mjs` | 0 | 3 cards clean |
| `node tools/decisions-check.mjs` | 0 | 355 markers clean (this unit adds none) |
| `git diff --check 0386cf7..HEAD` | 0 | clean |
| `gitleaks git --redact --exit-code 1 --log-opts="0386cf7..HEAD" .` | 0 | after each commit, the last at 6697e78; each then pushed to `claude/p6-wip-w2fix-r2` |
| Phone, whole suite under the lock: `tool/format_check.sh && flutter analyze --fatal-infos && flutter test` | 0 | 331 files formatted, 0 changed; no analyzer issues; 4245 passed, 29 skipped, none failed (`phone-suite.log`) |
| `test/presets/done_when_presets_test.dart`, "an admin adds a Labs item…" | 0 | passed in the suite, and on its own with every test named (run, not skipped) |
| The unit's bites (`bites.json`, 7) | | all bite (`bites-final.log`; the code under them unchanged since) |
| w2fix-r's bites (17) | | all bite (above) |

No test outside this unit's files failed, so none needed reading or changing; the one test of
another unit's this unit changed is w2fix-r's, in `test/design/`, above.

## Stale design lines

- `docs/design/phase-6-orders-inventory-alerts.md` line 881 (the IF-ring card): names `tokens.dart`,
  `theme.dart`, `contrast_test.dart` and `focus_ring_test.dart`. The ring lives in
  `apps/mobile/lib/design/widgets/focus_ring.dart` and now holds Tab's order and its wrap too, held by
  `test/design/tab_round_test.dart` and `tab_order_test.dart` with their kit `tab_kit.dart`.
- The same file, line 13 (Status: "IF The focus ring | Not started | Nothing (wave 2)"): the
  coordinator's to set.
- `docs/compliance/accessibility.md` has no row saying the phone's Tab order and wrap are tested; one
  could be added at the close.

## What could not be done

Nothing of the four cards. No file outside this unit's was needed.

## Open questions

1. **The risk level dialog's first arrow (W4).** Just opened, the dialog itself has the focus, and
   an arrow key moves it in by position, whatever level is chosen: Down to the top radio (None), Up
   to Cancel. Tab's first stop is the chosen level's radio. Every level is still reached and chosen
   (W4), so nothing changed. Should the dialog open with the focus on the chosen level's radio, so
   the first arrow chooses from the chosen level? That is a change to the dialog's opening focus,
   not to Tab.
2. **The date picker's year grid.** Built whole when Tab enters it (W2), Tab now meets every year
   from the earliest, 1926, where the base began at the first year the grid had built, 2005; the
   grid had scrolled itself to the chosen year, which neither the base nor the head enters at.
   Should Tab enter the year grid at the chosen year? The grid is Flutter's own; the answer is
   either to leave it, or to leave that grid out of the whole-list build, or a year list of the
   app's own.
3. **Tab does nothing once the focus is parked on the View's scope** (the same at the base and the
   head, not from this unit). The three "flush what is being typed" lines,
   `FocusManager.instance.primaryFocus?.unfocus()` (`note_screen.dart:251`,
   `summary_screen.dart:171`, `correction_sheet.dart:170`), move the focus to the scope round the
   focused node. From a control that is the route's scope, and Tab goes on from there. But when the
   route's own scope holds the focus as the line runs (nothing on it focused yet, the action
   started by touch), the focus goes to the View's scope, above the ring, and Tab then moves nothing
   until a control is touched (`probes/verify_r_viewscope_test.dart`, `vs-base.log` and
   `vs-head.log`: four Tabs, the focus stays on the View's scope). Where the screen then goes (Save
   & Close), nothing is lost; where it stays (a refused save, for one), a keyboard user has no
   focus. Not a card of this unit's, and in screen files it does not own: whether those lines should
   leave the focus alone when it is a scope is for their owner.

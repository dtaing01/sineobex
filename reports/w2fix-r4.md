# w2fix-r4: the focus stays in sight when a line goes in above it

Branch `p6/w2fix-r4` (worktree `.claude/worktrees/p6-w2fix-r4`), base 58147c9. Backup pushes to
`claude/p6-wip-w2fix-r4` after each commit, each after a clean secret scan of base..HEAD. Scratch:
`<scratch>/p6/w2fix-r4/`
(logs under `logs/`, `bites.json`, `bites-earlier.json`, `tools/bite.py`, probes under `probes/`).

Status: done. K1, Q2 and R1 are built, tested, bitten and pushed. The walks and TalkBack's order are
unchanged, every check exits 0, and the phone's whole suite passes.

## Commits

| SHA | Subject |
|---|---|
| 5dd127f | Count what any scroll view cuts off in the Tab checks again (K1) |
| fbac9b7 | Show a tall stop's top in a dialog's own scroll view too (Q2) |
| e130568 | Bring the focused control back in sight when a line goes in above it (R1) |
| 25ac6dd | Test that a control brought back in sight is shown as Tab shows it (R1) |
| 37b2465 | Have R1's restless case draw its frames, so it holds the guard |

Head `37b24655a90eac083c896b92b395ec79357d925a`, pushed to `claude/p6-wip-w2fix-r4` (each push after
`gitleaks git --redact --exit-code 1 --log-opts="58147c9..HEAD" .` exited 0: `logs/gitleaks-*.log`).
Files changed from the base: `apps/mobile/lib/design/widgets/focus_ring.dart`,
`apps/mobile/test/design/{focus_ring_test,tab_kit,tab_order_test}.dart`, and new cases only in
`apps/mobile/test/features/encounters/{summary_screen_test,correction_sheet_test}.dart`. No screen
file, nothing under `lib/sync`, `features/sync`, `services`, `test/sync` or `docs`.

## K1 (major): `expectRinged` sees a stop any scroll view cuts off. Done

**Reproduced** (`logs/kit-head.log`): the verification's `verify_r3_kit_test.dart` at 58147c9, both
cases (the conditions chooser at 200% text and at 320 px, Condition 3 scrolled 20 px under the
chooser's title, on the screen, focused by code): `Expected: throws <Instance of 'TestFailure'>`,
`Actual: <Closure: () => void>`, `returned <null>`: the check passed a stop the dialog cuts off.

**Change** (`apps/mobile/test/design/tab_kit.dart`, `_visibleAround`): every `RenderAbstractViewport`
round the stop is intersected again (a `SingleChildScrollView`'s `_RenderSingleChildViewport` among
them), as before T4; a pinned header is taken off only where a list down the screen can hold one
(`at is! RenderViewportBase || at.axis != Axis.vertical` skips the header loop). Its doc comment
names the dialog's own scroll view.

**Tests** (`apps/mobile/test/design/tab_order_test.dart`, group "a stop a dialog’s own scroll view
cuts off does not pass as shown (K1)", beside T4's pinned-header kit case): "a condition 20 px under
the conditions chooser’s title, on the screen (day, 200% text)" and "(day, 320 wide)": the condition
has the focus, its top lies 20 px above what the chooser shows, it lies on the screen (only the
dialog cuts it off), it is ringed where it shows, and `expectRinged` throws. With the fix the probe
passes (`logs/kit-fixed.log`).

Every file that calls `expectRinged` or `expectTopRinged` passes whole with the fix
(`logs/k1-callers.log`: `tab_order_test.dart`, `tab_round_test.dart`, `correction_sheet_test.dart`,
`note_screen_test.dart`, `summary_screen_test.dart`, 151 passed), so the weaker check hid no
failure.

**Bite** (`bites.json`, `logs/bites-k1.log`): `k1-kit-every-scroll-view` (`if (at is!
RenderAbstractViewport) continue;` made `if (at is! RenderViewportBase) continue;`): both cases
fail, `Expected: throws <Instance of 'TestFailure'>`, `Actual: <Closure: () => void>`, `Which:
returned <null>`. T4's `t4-kit-pinned` (its line unchanged) still bites with the new kit
(`logs/bite-t4-kit-after-k1.log`).

## Q2 (question 2): a tall stop in a dialog's own scroll view shows its top both ways. Done

Done before R1, out of the given order: R1's rule brings a control back with `_reveal`'s own logic,
in a dialog's `SingleChildScrollView` as well as in a list, so it needs the scroll view `_listAround`
finds there first.

**Reproduced** (`logs/q2-before.log`, the new dialog case at 5dd127f): Tab onto the tall stop from
the button above shows its top; Shift+Tab onto it from the button below lines it up by its bottom:
`Expected: a numeric value within <0.5> of <24.0>`, `Actual: <-520.0>` (its ring's top edge, 544 px
above the top of what the dialog shows).

**Change** (`apps/mobile/lib/design/widgets/focus_ring.dart`): `_listAround(Element focused)` now
returns the nearest scroll view down the screen of any kind with its place, `(RenderAbstractViewport,
ScrollPosition)?`: a `RenderViewportBase` says its axis and offset itself; any other
`RenderAbstractViewport` (a `SingleChildScrollView`'s) says them through the `Scrollable` round it;
one across the screen is passed over. `_reveal` reads it as `if (_listAround(focused) case (final
list, _))`; its two T4 lines (the `spare` and the cut room) are unchanged. The place is for R1.

The walk up the elements made a fault in this commit, fbac9b7: Tab onto a control an `OverlayPortal`
draws, built in a list, threw in `getOffsetToReveal`. It was found and fixed with R1 (e130568's
`_drawnIn`; under R1, "Departures").

**Tests** (`apps/mobile/test/design/tab_order_test.dart`, group "a stop taller than what its scroll
view shows shows its top, both ways (question 2)"):
- "a dialog’s own scroll view: Tab onto its tall stop from the button above, and Shift+Tab from the
  button below, each show its top": `AlertDialog(scrollable: true)` holding a button 1200 px tall
  between two buttons; `expectTopRinged` both ways (fails at 5dd127f as above).
- "a list across the screen: …" and "a SingleChildScrollView across the screen: Shift+Tab onto a
  card taller than the list down the screen round it shows its top": cards 150 px wide and as tall as
  a 1200 px row inside the page's list; Shift+Tab from the button below onto the second card shows
  its top. Both pass at 5dd127f (the old code had the list's axis check and never looked at a
  `SingleChildScrollView`); they are the tests that make both axis checks bite (w2fix-r3's question
  4: the axis check had none).

Ring files run whole with the change (`logs/q2-ring-files.log`: `focus_ring_test`, `tab_order_test`,
`tab_round_test`, `contrast_test`, `correction_sheet_test`, `note_screen_test`,
`summary_screen_test`: 370 passed). `flutter analyze --fatal-infos`: no issues (`logs/q2-analyze.log`).

**Bites** (`bites.json`, `logs/bites-q2.log`), each failing on an assertion:
- `q2-any-scroll-view` (`other = object;` made `other = null;`: a `SingleChildScrollView` is passed
  over): the dialog case, `Expected: … within <0.5> of <24.0>`, `Actual: <-520.0>`.
- `q2-axis-list` (the list's `object.axis == Axis.vertical &&` taken out): the list across the
  screen case, `Expected: … within <0.5> of <56.0>`, `Actual: <-348.0>`.
- `q2-axis-scrollable` (the Scrollable's axis check made `… == Axis.vertical || true`): the
  `SingleChildScrollView` across the screen case, the same failure.

## R1 (major): the control the keyboard is on stays in sight when what lies above it changes. Done, at the root

**Reproduced** (`logs/r1-before.log`): the verification's probe (`probes/verify_r3_refusal_test.dart`,
verify-r3's copy) before the change, at fbac9b7 (K1 and Q2 in). 5 of 6 fail `expectRinged`, as the
verification found at 58147c9: the summary's Complete in Day, at 200% text and at 320 px, and the
sheet's Save the correction at 200% text and at 320 px. The sheet in Day passes: there the sheet
grows up from the screen's foot and the button never moves. The new screen
cases fail the same way before the change (`logs/r1-tests-before-summary.log`, 3 of 3;
`logs/r1-tests-before-sheet.log`, 4 of 5, Day passing as above), for example the sheet at 200% text:
`Save the correction, refused: InkWell "Save the correction" at Rect.fromLTRB(16.0, 948.0, 374.0, …),
only … of it can show`. With the change the probe passes 6 of 6 (`logs/r1-after.log`).

**Change** (`apps/mobile/lib/design/widgets/focus_ring.dart` only; no screen file):
- `_reveal` is split, with no change to what Tab does. After `node.requestFocus()` it calls
  `_show(focused, duration:, curve:)`. That takes `_boxOf(focused)` (a text field's bordered box, or
  the control's own, laid out) and scrolls it on screen with `_roomOf(box, list)`: its ring's room, or
  T4's top part for a stop taller than what the list shows. T4's two lines moved there unchanged.
- `_Place` and `_placeOf(node)` record where the focused control lies after a frame:
  - its node and element;
  - the scroll view down the screen round it (`_listAround`, as Q2 made it), that view's pixels, and
    its rect on the screen;
  - the control's size;
  - whether it is whole, meaning `_show` would leave the scroll view where it is. That is
    `RevealedOffset.clampOffset` of the two `getOffsetToReveal`s of `_roomOf`'s rect, clamped to the
    scroll extents, against the current pixels. At an end of the list it is as whole as it can be
    shown. A pinned header is left out, as Tab's reveal leaves it out.

  `_placeOf` returns null for no focus, a stop Tab passes over, a scope, a control in no scroll view,
  or one not laid out.
- `_RenderRing._keep()` is the first thing `_watch`'s look does after each frame drawn while the
  keyboard is in use. It keeps the place it finds, and brings the control back with `_show` only when
  all of these hold:
  - it was whole at the last look and is not now;
  - it is the same node in the same scroll view;
  - that view is at the same pixels, and at the same rect on the screen;
  - the control is the same size.

  When all of that holds, only something above the control, growing or shrinking, can have moved it.
- `_watch` forgets the kept place while the highlight mode is not traditional (a touch put the
  keyboard down). Lines that went in meanwhile are not brought back when a key is next pressed.
- `_keep` restores `_misses` after its own scroll. The scroll notification `_show` causes reaches
  `_tell()`, which counts it as news and resets the count. Without the restore, a control that never
  settles would keep the ring asking for frames for good, breaking the `r-guard` rule.
- `_listAround` returns null for a control drawn outside the scroll view it is built in: an
  `OverlayPortal`'s child, such as a menu an anchor opens. `_drawnIn` finds no scroll view among its
  render ancestors. See "Departures".
- The class's doc comment adds: "… and a line said above the control that pushes it out of sight
  scrolls it back the same way."

**How each "never" is kept.** Each line names the condition, its case in `focus_ring_test.dart` and
its bite:
- **A person's own scroll** (drag, fling, wheel, scroll bar).
  - Condition: the pixels must match the last look's. A scroll that leaves the control out of sight
    also leaves it not whole at the next look, so later lines bring nothing back.
  - Cases: "a wheel that scrolls the focused button out of sight is not undone"; "a drag that takes
    the focused button out of sight, then lines going in above it, scroll nothing".
  - Bites: `r1-same-offset` and `r1-was-shown`.
- **A change of focus** (pointer, autofocus, code). Tab's own reveal is unchanged.
  - Condition: the same node.
  - Case: "focus moved by code onto a button below the list’s foot scrolls nothing".
  - Bite: `r1-same-node`.
- **A control whose own size changed.**
  - Condition: the same size.
  - Case: "a field growing as it is typed in is scrolled only as Flutter scrolls it". The offsets the
    list goes through as four lines are typed match those of the same page without the ring.
  - Bite: `r1-same-size`.
- **The whole scroll view moving or changing size** (a page's transition, the keyboard opening).
  - Condition: the same rect on the screen. A page pushed and popped also changes the focus.
  - Cases: "the keyboard opening under a list that starts at its foot scrolls nothing of the ring’s";
    "a page pushed over the list and popped scrolls nothing of the ring’s".
  - Bite: `r1-same-place` (the keyboard case).
- **Flutter's own correction.** A corrected list keeps the control where it was, whole, so the rule
  never applies; its pixels changing is a second guard.
  - Case: "a list that corrects its own offset as a block above what it shows grows scrolls nothing
    of the ring’s" (`_Corrected`, a sliver that sets `scrollOffsetCorrection` as it grows above what
    shows).
  - Bite: none of its own. Two conditions each hold it; the pixels condition is bitten by the wheel
    case.
- **Work every frame, or a frame of its own.** The look is `_watch`'s. It runs after frames drawn
  while the keyboard is in use, and asks for one itself only under its settle-or-stop rule (see
  "Work per frame" under Limits). `_keep` asks for no frame unless it scrolls, and keeps `_misses`
  across its own scroll.
  - Case: "a control in a scroll view whose place never settles does not keep the app drawing
    frames" (`_Jumpy`, 1500 px away and back each frame). It is brought back while it moves, then the
    ring stops asking for frames.
  - Bites: `r1-guard`; the earlier `r-guard` still bites (below).
- **A touch** puts the keyboard down.
  - Condition: the place is forgotten.
  - Case: "lines going in while the keyboard is put down are not brought back when a key is pressed".
  - Bite: `r1-touch-forgets`.

**Tests.**
- `apps/mobile/test/design/focus_ring_test.dart` holds the 14 cases of the group "the control the
  keyboard is on stays in sight when what lies above it changes". Its page `linesAbove` has 30 keyed
  rows, with keyed lines going in above row 15. The nine "never" cases are listed above. The five
  others:
  - "lines going in above the focused button in a list bring it back, with room for its ring". It is
    back at the list's foot less the ring's room, with its whole ring drawn and the lines above it.
  - "lines going in above the focused button in a dialog’s own scroll view bring it back too", in an
    `AlertDialog(scrollable: true)`.
  - "lines going in above a stop taller than the list bring its top back, as Tab shows it".
    `expectTopRinged` holds before and after.
  - "lines taken away above a button bring it back from under a pinned header, below it". With a
    `PinnedHeaderSliver`, the ring's top ends at the header's foot.
  - "a button an overlay draws over the list it is built in is never scrolled for, and is no fault".
- `apps/mobile/test/features/encounters/summary_screen_test.dart`, new group "Complete pressed from
  the keyboard and refused stays in sight, ringed, below the line saying why": "day", "day, 200%
  text" and "day, 320 wide". Complete is pressed with Enter after the note changed under it. The
  focus stays on it, `expectRinged` passes, and `expectWhole` passes for "This note changed. Read it
  again.".
- `apps/mobile/test/features/encounters/correction_sheet_test.dart`, new group "a button pressed from
  the keyboard and refused stays in sight, ringed, below the line saying why":
  - Save the correction (day; day, 200% text; day, 320 wide);
  - Make the change (day, 200% text);
  - Record that it was declined (day, 200% text).

  Each checks `expectRinged`, and `expectWhole` for "Change an answer first.".
- `apps/mobile/test/design/tab_kit.dart` gains `expectWhole(tester, what, words)`: the words show
  whole within what of them can show, by the same `_visibleAround` as `expectRinged`.

Before the change, with the ring file at fbac9b7, five ring cases fail (`logs/r1b-before.log`, 9
passed and 5 failed): the list, the dialog, the tall stop, the pinned header and the overlay (Q2's
fault, under "Departures"). All 14 pass after (`logs/r1b-after.log`).
The summary's 3 and the sheet's 5 pass (`logs/r1-tests-after-summary.log`,
`logs/r1-tests-after-sheet.log`). Whole runs with the change: `test/design` and `test/features`
1698 passed (`logs/r1-design-features.log`, before the overlay guard), `test/design` and
`test/features/encounters` 696 passed (`logs/r1-design-encounters.log`). `flutter analyze
--fatal-infos`: no issues (`logs/r1-analyze.log`). `tool/format_check.sh`: clean
(`logs/r1-format.log`).

**Bites** (`bites.json`; `logs/bites-r1.log`, `logs/bites-r1-guard.log`). Each fails on an assertion:
- `r1-keep` (`_keep();` taken out of the look). It fails:
  - the list case: `Expected: … within <0.5> of <840.0>`, `Actual: <972.0>`;
  - the dialog case: `expectRinged` false, row 12 at 828–… below what shows;
  - the tall stop: its top 132 px down;
  - the pinned header: row 15 under the header;
  - the summary group: Complete at `Rect.fromLTRB(16.0, 832.0, 374.0, 880.0)`, out of sight;
  - the sheet group: Save the correction at 948, out of sight.
- `r1-was-shown` (`!before.whole ||` taken out): the drag case, `Expected: <0.0>` scroll since the
  drag, `Actual: <196.0>`.
- `r1-same-node` (`now.node != before.node ||` taken out): focus by code, `Expected: <0>`,
  `Actual: <120.0>`.
- `r1-same-offset` (the pixels line taken out): the wheel, `Expected: <400>`, `Actual: <292.0>`.
- `r1-same-place` (the scroll view's rect line taken out): the keyboard opening, `Expected: <0>`,
  `Actual: <244.0>`.
- `r1-same-size` (the size line taken out): the growing field, `Expected: [319.0]`,
  `Actual: [296.0, 319.0]`. The ring showed the field's top first, taking the caret out of sight.
- `r1-touch-forgets` (the line that forgets the place on a touch taken out): `Expected: <64.0>`,
  `Actual: <196.0>`.
- `r1-guard` (`_misses = misses;` taken out): the restless case, `Expected: false` (no frame
  scheduled), `Actual: <true>`.
- `r1-overlay` (the `_drawnIn` line taken out of `_listAround`): the overlay case, `Expected: null`,
  `Actual: 'Multiple exceptions (2) …'`. `getOffsetToReveal` throws `Null check operator used on a
  null value` (viewport.dart:1093), from `_roomOf` in the look (`logs/r1-overlay-noguard.log`).

`r1-guard` first did not bite (`logs/bites-r1.log`). A test binding draws a frame only when one is
asked for, so the restless button never moved and the ring never looked. Commit 37b2465 has the
button ask for its first frame, and checks that it was brought back and that the ring then stops; it
now bites (`logs/bites-r1-guard.log`).

Not bitten on their own:
- `now.list != before.list`. No case was found where it alone decides. It keeps the comparison to one
  scroll view: pixels and rects compared across two different views say nothing.
- `now.whole` on the first line. Taken out, a control already whole would be shown again, which
  leaves its scroll view where it is.

**Departures and additions.**
- **The overlay guard in `_listAround` (`_drawnIn`)** is not in the card. It fixes a fault my own Q2
  commit made.
  - What Q2 changed: to reach the `Scrollable` round a `SingleChildScrollView`, Q2 made `_listAround`
    walk up the focused control's elements; the base walked its render parents.
  - The fault: walking elements also finds a list that an `OverlayPortal`'s child is built in but
    not drawn in. `RenderViewportBase.getOffsetToReveal` then walks the control's render parents,
    never meets the list, and throws.
  - Evidence: the overlay case passes with the ring file at 58147c9 (`logs/overlay-at-58147c9.log`).
    At fbac9b7 Tab throws `_TypeError: Null check operator used on a null value`
    (`logs/overlay-at-fbac9b7.log`, as `logs/r1b-before.log`). With R1, every look would throw
    (`logs/r1-overlay-noguard.log`).
  - The fix: the guard keeps `_listAround` to scroll views the control is drawn in. So the fault was
    in fbac9b7 alone, fixed in e130568 two commits later. No control in `apps/mobile/lib` is drawn
    that way today: there is no `MenuAnchor`, `DropdownMenu`, `Autocomplete` or `OverlayPortal`, and
    the text field's context menu is an `OverlayEntry` built outside the field.
  - e130568's commit message is wrong on this point. It says Tab onto such a control "has thrown in
    getOffsetToReveal since T4"; it threw only from fbac9b7 on. The commit is pushed and is not
    amended (no force-push). The coordinator may correct the message if it squashes or rewords on
    landing.
- **The probe's six cases are in the two screen files**, as the card says. The verification's probe
  is not copied in whole.
- **No screen file was needed.** The fallback (a reveal in each screen) was not taken: the root rule
  keeps every "never" above.

**Limits** (not seen to fail in any test or screen here; noted for the coordinator):
- The rule looks only at the scroll view nearest the control. Where that view moves or changes size
  in the same frame as the line goes in, nothing is brought back, by the "never" for a whole scroll
  view. Two cases:
  - lines going in above a list nested in another scroll view;
  - a `shrinkWrap` list in a sheet that grows to its full height in the same frame as the line pushes
    the button out.

  The correction sheet and the summary pass at every size tested: in Day the sheet grows up from the
  foot and its button never moves, and at 200% text and 320 px it already fills the screen.
- A line taller than the list's cache room (about 250 px below what shows) pushes the focused row out
  of the rows the list builds. The row is kept alive but no longer laid out, so its place reads where
  it last was, and nothing is brought back. The earlier `x-ring-offstage` rule also takes the ring
  off. A refusal or a sync notice is one to three lines.
- A line that grows in over several frames (an `AnimatedSize` or a `SizeTransition` above the
  control) is brought back at the first look that finds the control cut off. That bring-back is the
  ring's own scroll, so the next look takes it as a scroll, and so does the place it keeps. If the
  growth keeps pushing the control after that, the control stays where the growth leaves it.
  - Why not fixed: following every frame of the growth would need another stop rule, since a control
    that never settles would then scroll each frame, and those frames are the scroll's, not ones the
    `_misses` count holds back.
  - Not met today: nothing in `apps/mobile/lib` grows a line in that way (no `AnimatedSize`,
    `AnimatedSwitcher`, `AnimatedList` or `SizeTransition`; the one `ExpansionTile`, on the patient
    screen, opens below its own header, which keeps the focus).
- **Work per frame** (a change to the verification's "no new work every frame"). `_keep` runs in the
  look that already ran after every frame drawn while the keyboard is in use: a caret's blink draws
  one, and the look already worked out the ring for its settle check.
  - It adds a walk up from the focused control to its scroll view, and four `getOffsetToReveal`
    calls.
  - It asks for no frame unless it brings a control back.
  - While the keyboard is put down nothing runs, as before.
  - The card asks for this ("`_watch` already looks again after each frame drawn ... build on it"),
    since a line going in above the control draws a frame the ring does not paint in.
- **Not mine** (the card's note), not met in these tests: the summary's Save & Close, Add referral,
  the suggestions and the assessment box lose their focus when a sync puts a notice above them in a
  `ListView(children:)`. The control is built anew, so the focus is gone before the ring can keep it
  in sight. The R1 rule keeps a control that keeps its focus. A keyed control (as in the T6 screens,
  and the synthetic pages here) keeps it.

**Stale test comment outside my cases.** `summary_screen_test.dart:556`, in T6's "Complete pressed
from the keyboard: it says why, and the focus stays on it, ringed": "Ringed where it stands: the line
said above it moves it down, here partly below the screen." With R1, Complete is brought back whole.
The case still passes (it checks the ring holds Complete's centre). It is left as it is, since the
card allows only new cases in that file; its comment could read "Ringed and brought back in sight
below the line said above it".

## What must keep working

**Walks and TalkBack's order, base against head** (`run-base-head.sh`, `logs/base-head.out`). Each
probe ran in my worktree twice: with `apps/mobile/lib/design/widgets/focus_ring.dart` at 58147c9
(then restored; `git status` clean after each), and at the head. The head's test kit was used both
times, as the last round did. Each probe's copy in `test/design/` was deleted after its run.
- **The Tab-order walk** (`w2fix-r2/probes/verify_r_order_test.dart`, all five runs): 50 passed at
  both commits. `walkdiff.py` reports 90 walks SAME and 0 other (`logs/order-diff.txt`), and the
  1355 ORDER lines are identical.
- **w2fix-r2's semantics probe** (`verify_r_semantics_test.dart`): 6 passed at both commits. Its 164
  SEM lines are identical (`logs/sem2-{base,head}.txt`).
- **verify-r3's semantics probe** (`verify_r3_semantics_test.dart`, the summary and the correction
  sheet before and after a refusal): 291 SEM lines at both commits, identical
  (`logs/sem3-{base,head}.txt`). This is the count the verification recorded. Its two cases at 200%
  text stop at both commits on the probe's own `tester.ensureVisible` of a button the list has not
  built (`Bad state: No element`), as in the verification's run ("at 200% text before it"). The
  probe fails there, not the app.

No card here changed a walk or a line.

**Earlier bites.** `bites-earlier.json` holds all 80: w2fix-r3's 26 and its 54 earlier ones, copied
unchanged. Each `old` is found exactly once at the head, so none was re-pointed. Two anchors moved
without changing their text:
- `t4-top-part` (the `spare` line) and `r1-reveal-room` (the ring's room) now lie in `_roomOf`. Tab's
  reveal reaches them through `_show`, and R1's bring-back reaches them through `_placeOf` and `_show`.
- Taking either out still takes the same rule out of Tab's reveal, which their own cases hold. It now
  also takes it out of R1's bring-back.
- `t4-kit-pinned`'s line is unchanged by K1: the header loop keeps it, and only the guard above it
  changed.
- No earlier bite pointed at `_listAround`'s axis check (w2fix-r3's question 4). Q2's
  `q2-axis-list` and `q2-axis-scrollable` are the first.

**Earlier bites, run at the head** (`tools/bite.py`, `logs/final-bites-earlier.log`). The 74 that
leave the sync files alone ran their 117 tests, and every one bites:
- 116 fail on an assertion.
- `r-guard` ("a control whose place never settles") fails with "pumpAndSettle timed out", its rule's
  own failure: the ring repainting every frame. The script counts that as an error, since it looks
  only for `TestFailure` or `Expected:`, as it did last round. Run again by hand on a clean tree, the
  same: "The following assertion was thrown running a test: pumpAndSettle timed out"
  (`logs/bite-r-guard-head.log`).

The six that change sync files were not run (under "What I could not do").

**This unit's 13 bites at the head** (`logs/final-bites-own.log`): all bite, every test on an
assertion. They are K1's one, Q2's three and R1's nine, with `r1-keep` on six tests.

**The phone's whole suite**, once, under the lock, at 37b2465:
`flock …/ci.lock sh -c 'cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos &&
flutter test'` exits 0 (`logs/final-phone-suite.log`).
- `tool/format_check.sh`: "Formatted 331 files (0 changed)".
- `flutter analyze --fatal-infos`: "No issues found!".
- `flutter test`: 4312 passed, 29 skipped, none failed. That is w2fix-r3's 4285 and this unit's 27
  new cases: K1 2, Q2 3, R1 22.

This covers `focus_ring_test.dart`, `contrast_test.dart`, `tab_round_test.dart`,
`tab_order_test.dart` and every screen's accessibility checks in Day, Night run and High contrast, at
200% text and 320 px.

**R1 and tests outside my files.** No test outside my files failed with R1: not in the whole suite,
and not in the earlier runs of `test/design` and `test/features` (1698 passed). No outside test was
changed. The only edits outside `test/design` are the two new groups, which the card allows.

## Checks, at 37b2465, each with its exit code

| Check | Exit | Result |
|---|---|---|
| `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck` | 0 | "All matched files use Prettier code style!" (`logs/final-pnpm.log`) |
| `node tools/phi-guard.mjs` | 0 | "PHI guard: 1231 files clean" |
| `node tools/card-check.mjs` | 0 | "Task card check: 3 cards clean" |
| `node tools/decisions-check.mjs` | 0 | "355 markers clean, 95 naming their row and 260 by rule"; this unit adds no `PLAN-OPEN` marker |
| `git diff --check 58147c9..HEAD` | 0 | no output |
| `gitleaks git --redact --exit-code 1 --log-opts="58147c9..HEAD" .` | 0 | "no leaks found" (and after each commit, before each backup push) |
| Phone, whole, once, under the lock: `tool/format_check.sh && flutter analyze --fatal-infos && flutter test` | 0 | 331 files formatted, 0 changed; "No issues found!"; 4312 passed, 29 skipped, none failed (`logs/final-phone-suite.log`) |
| This unit's 13 bites (`bites.json`) | — | all bite, on assertions (`logs/final-bites-own.log`) |
| 74 earlier bites, 117 tests (`bites-earlier.json`, the six sync ones left to the coordinator) | — | all bite: 116 on assertions, `r-guard` by its own "pumpAndSettle timed out" |
| Walk and TalkBack's order, base against head | — | 90 walks SAME, 1355 ORDER lines identical; 164 and 291 SEM lines identical |

## Signatures and shared files another unit could meet

- `apps/mobile/test/design/tab_kit.dart`:
  - `expectRinged` is stricter again (K1): every scroll view round a stop cuts what can show, a
    dialog's own included. A stop it passed while partly hidden by a `SingleChildScrollView` now
    fails.
  - New: `void expectWhole(WidgetTester tester, String what, Finder words)`.
  - `_visibleAround` is private, and the rest is unchanged.
- `apps/mobile/lib/design/widgets/focus_ring.dart`: no public change, since `FocusRing` and its
  constructor are as they were.
  - New private helpers: `_show`, `_boxOf`, `_roomOf`, `_placeOf`, `_drawnIn`, the `_Place` record,
    and `_RenderRing._place` and `_keep`.
  - `_listAround` now returns `(RenderAbstractViewport, ScrollPosition)?`: the nearest scroll view
    down the screen of any kind (Q2), or null for a control an overlay draws.
  - For the focus-keeping sweep (IF-keep): the ring now keeps a focused control in sight when a line
    goes in above it, so the sweep needs only to keep each control's focus (keys in a
    `ListView(children:)`), with no per-screen reveal. A control built anew has lost its focus
    before the ring can look.

## Design lines made stale

- `docs/design/phase-6-orders-inventory-alerts.md`: no line. Its IF lines say what the ring is, not
  how it scrolls: 2.3's risk 15 row ("A focus ring at 3:1 in the three themes …"), 13.1's wave 2 row
  and 13.4's IF-ring card. Wave 2's As built paragraph, which the coordinator writes, could say:
  - K1: `expectRinged` cuts what every scroll view round a stop shows.
  - Q2: T4's top part holds in any scroll view down the screen, a dialog's own included.
  - R1: the ring brings the focused control back in sight, as Tab shows it, when what lies above it
    grows or shrinks.
- Earlier reports the As built text may draw on:
  - w2fix-r3's T4, "`_listAround` … the nearest vertical list" (a `RenderViewportBase` only), is now
    any scroll view down the screen (Q2).
  - verify-r3's suggested R1 fix, a reveal in each screen, was not taken: the rule is at the root.
- `apps/mobile/test/features/encounters/summary_screen_test.dart:556`, a test comment rather than a
  design line, is stale as above.

## What I could not do

- **Six earlier bites were not run here.** `x-count-stays`, `x-backoff-never-grows`,
  `x-end-keeps-retry`, `x-no-wait`, `x-no-v5-step` and `x-card-heading-not-header` change files under
  `apps/mobile/lib/sync/` and `apps/mobile/lib/features/sync/`, which this unit is told never to
  touch, so I left them out even for a moment. Each `old` is found exactly once at the head. No file
  they change, nor any test file they run, differs from the base. The coordinator's script runs them.
- Everything else asked was done.

## Open questions for the coordinator

1. **The overlay guard (`_drawnIn` in `_listAround`) is beyond the card.** It fixes the fault Q2's
   element walk made in fbac9b7: Tab threw onto a control an `OverlayPortal` draws, when that control
   is built in a list. Without the guard, R1's look would throw after every frame. Nothing in the app
   is drawn that way today. Keep the guard? And correct e130568's message ("since T4") if the landing
   rewords it?
2. **R1's limits** (under R1): a scroll view that itself moves or changes size in the same frame, a
   line taller than the list's cache room, and a line that grows in over several frames. Each is
   left as it is, by the card's "never" or because nothing in the app does it today. Should the
   focus-keeping sweep (IF-keep) look for any of these on its screens, for example a sheet at the
   size where it first fills the screen?
3. **The stale comment at `summary_screen_test.dart:556`** ("here partly below the screen"). Reword
   it when landing? The card let me add cases to that file, not change its existing ones.
4. **The six sync bites** (under "What I could not do") are left to the coordinator's script.

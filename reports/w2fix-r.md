# w2fix-r: wave 2's focus ring findings (level R)

Worktree: /home/user/sineobex/.claude/worktrees/p6-w2fix-r, branch p6/w2fix-r, base 477e289a75f3f3b160c5dc68825c9334931e0b88.
Backup branch: claude/p6-wip-w2fix-r.

## Status

Done: R1, R2, R3, R4, R5, R6. Final checks: see the Checks section.

All six probe findings reproduce at 477e289 (each probe run alone; logs in
scratchpad p6/w2fix-r/before-*.log):
- SB-1 a: button 16,716-374,764, list ends 764; 3 px below the button `ffeef1ef`, not the ring.
- SB-1 b: row 16,498-374,700, list ends 700; 3 px below `ffeef1ef`.
- SB-1 c: button 16,56-374,104 flush with the list's top (56); 3 px above `ffffffff` (the app bar).
- SB-3: Shift+Tab from Home stops on "Demo Person 12" at 16,785.5-374,987.5; the list shows 117.5-700.
- SB-5: ring RRect 191,12-378,92.6 radius 0; under its left side `ff0a6b66` (the chosen segment's accent).
- SB-2: Tab 14 and Tab 19 stop on the bare Focus wrappers round "What do they go by?" and the legal names.

## Commits

- c012124 Scroll each Tab stop on screen with room for its ring; ring inside at a list's end (R1)
- 2cc0068 Stop Tab on New patient's name fields, not on the boxes round them (R2)
- d63e1f5 Ring a segmented button's segment inside the button's outline (R3)
- f432f51 Drop a line the segment's ring never read (R3, after its bite showed the line did nothing)
- 89da4a2 Keep Create's question heading out of Tab's order (R4)
- 1fb98c8 Send Remove this note's focus to the Add button itself (R4)
- dd6ed2c Test four ring rules no test held (R5)
- 60ae57e Check the ring's contrast on every fill a ringed control has (R6)

## R1 (SB-1, SB-3): the reveal and the ring at a list's end

What changed (`apps/mobile/lib/design/widgets/focus_ring.dart`):
- `FocusRing` (the widget app.dart already places round every page) now holds a
  `FocusTraversalGroup(policy: ReadingOrderTraversalPolicy(requestFocusCallback: _reveal))` above
  every navigator (Navigator takes its group's policy from the nearest one above it). Tab's order
  is Flutter's reading order, unchanged.
- `_reveal` focuses the node, then calls `RenderObject.showOnScreen(rect:)` on the control's box (a
  text field's bordered box) grown by `FieldRing.offset + FieldRing.width` (6 px). Why
  `showOnScreen` and not `Scrollable.ensureVisible`: ensureVisible's target is the object's paint
  bounds (it can't ask for room outside them), and its keepVisibleAtStart (Shift+Tab's) never
  scrolls forward, which is SB-3; `RenderViewportBase.showInViewport` scrolls the least in either
  direction and leaves a pinned header's overlap out (`maxScrollObstructionExtent`). A scope node
  (an empty page) falls back to Flutter's own callback.
- Departure (evidence below): the traversal intents (Next, Previous, Directional) are bound at the
  root to actions that run through this policy wherever the focus is. Without them, Tab from inside a
  group with its own policy (RadioGroup's `_SkipUnselectedRadioPolicy`, which keeps Flutter's default
  callback) scrolled as before: the existing test "each control the keyboard reaches is ringed in
  the theme’s focus ring colour" failed in all five runs at "a list row", the ring drawn inside at
  16,788-374,844 (flush with the screen's end) after Tab from the consent radios. Each group still
  sorts its own members with its own policy (`_sortAllDescendants`), so the order is unchanged; the
  radio group's skipping lives in its `sortDescendants`.
- The ring half: `_ring`'s viewport branch adds what the viewport shows (its paint clip, which leaves
  out a pinned header's overlap, or its paint bounds) to `room` instead of an endless strip along
  its axis. `_scrollAxisOf` went with the strip. A control still flush with a list's end (its very
  first or last control, or focus put there by the app) gets the inside ring.

Tests (`apps/mobile/test/design/focus_ring_test.dart`), each failing at the base for the finding's
reason (764 vs 760; 56 vs 60; 700 vs 696; 987.5 > 696.5; outside rings at 12,52-378,108 and
12,792-378,848 where inside was asked):
- SB-1 a: "Tab down a list brings each control on screen with room for its ring, every side shown"
- SB-1 b: "the Patients tab: Tab down the results brings each row on screen with room for its ring"
- SB-1 c: "Shift+Tab back up a list brings each control on screen with room for its ring, every side
  shown"
- SB-3: "the Patients tab: Shift+Tab round from the bars below into the results shows the row it
  stops on"
- ring half: "a control at the very start or end of its list is ringed inside its edge" and "a
  control the app leaves flush with its list’s end is ringed inside its edge once a key is pressed"
- New helpers in the test file: `ringRoom`, `expectWholeRing` (the ring drawn outside and its four
  sides sampled 3 px out), `shiftTab`, `focusedSurface`, `demoRows`, `signInShot`, `findPeople`
  (the pinned-box test now uses it too), `resultsList`.

Bites (scripted, `bites.json`), each failing on an assertion, tree clean after:
- r1-reveal-room (`inflate(...)` taken out): the four SB tests fail (e.g. 700 > 696.5).
- r1-reveal-policy (the callback taken off the policy): SB-1 a and SB-3 fail (987.5 > 696.5).
- r1-keys (the root actions emptied): "day each control the keyboard reaches" fails (inside ring at
  16,788-374,844).
- r1-list-ends (the endless strip back): both ring-half tests fail (outside ring drawn).

Review probes after the change (run alone, logs `after-*.log`): SB-1 a, SB-1 b, SB-3, sound B, sound
C1, sound C3, sound DD, item 6 b and the survey pass. SB-1 c's probe now fails with "Shift+Tab never
put a control at the list’s top": it looks for a control flush with the list's top, which no longer
happens (the regression test checks the 4 px of room instead). Item 6 a at 320 px and 200% fails as
at the base, unchanged (review B's question 3, not in this round).

Review B question 4 (rows partly under the pinned search box skipped): not settled by this policy;
reported, not changed. Two causes, both older than wave 2:
1. Order. Reading order sorts by each control's whole rect, including the part under the pinned
   header. Dump at the probe's step (`q4-order.log`): Person 13 at 16,143.5-374,345.5 shares a band
   with the search text (68,141.5-322,165.5) and starts further left, so it sorts before the box:
   [12, 13, search text, clear button, 14, ...]. Tab from the box goes to 14, the first row wholly
   below; Shift+Tab from 14 reaches the box. Sorting by what shows (the rect less the header's
   overlap) would change Flutter's reading order, which the brief keeps.
2. The scroll to the top. Focusing the search box scrolls the results back to the top, by Tab or by a
   tap alike (`q4-tap.log`: header 117.5 before a tap, 189.3 after). Its cause is the field's own
   caret reveal: PhiField's `scrollPadding` is 96 px all round (`FieldSpace.s7 * 2`), which reaches
   above the pinned header's top, and Flutter's viewport then treats the header as unpinned
   (`isPinned` needs the rect's leading edge inside the sliver) and scrolls to where an unpinned
   header would show that much. A standalone probe (`q4-pad.log`): a pinned header's TextField,
   list at 900, tapped: scroll padding 20 keeps 900, 80 scrolls to 16. PhiField is in
   `lib/features/patients/patient_widgets.dart`, not this unit's file.

## R2 (SB-2): New patient's two bare Focus wrappers

What changed (`apps/mobile/lib/features/patients/intake_screen.dart`): the `Focus` round "What do
they go by?" and the one round the legal names take `canRequestFocus: false, skipTraversal: true`,
as `features/forms/date_field.dart`'s wrapper does. They still hear their fields lose focus (the
likely-match check; the given name filling the name they go by).

Test (`apps/mobile/test/features/patients/intake_screen_test.dart`): "Tab through New patient stops
in each name field, never on a box round one" Tabs round the whole page (until it is back at its
first stop) and fails on any stop that holds a `phi.` field under it; it also asks that Tab reached
preferredName, legalGiven and legalFamily. At the base it failed with
`['a stop round preferredName', 'a stop round legalGiven and legalFamily']`. The whole intake test
file and intake_screen_edit_test.dart pass after the fix (56 tests), the draft and likely-match
cases that rely on the wrappers hearing focus among them.

Bites: r2-preferred-wrapper and r2-legal-wrapper (each wrapper bare again) fail the test on an
assertion, each naming its own wrapper; tree clean after.

## R3 (SB-5): a segmented button's segments

Reproduced at the base (probe `before-SB-5.log`): the Age segment, 195,16-374,88.6, ringed outside
at 191,12-378,92.6 with square corners; its left side lies on the chosen segment's accent.

Geometry (probe `r3-geometry.log`, Day, 100%): the segmented box is 16,16-374,68.6 and each
segment's surface fills its full height (the segments are laid out tight to the tallest one's tap
target), but the button draws its outline at 20 to 64.6 and paints the segments only inside it.
SegmentedButton insets the outline by half of `tapTargetVerticalPadding` above and below:
48 + density - max(label font size + padding + 2 density, 40 + density) for a padded tap target, 8 px
here (17 px label, standard density), whatever the text scale (the font size it uses is unscaled).

What changed (`apps/mobile/lib/design/widgets/focus_ring.dart`):
- `_segmentedOf(focused)` finds the SegmentedButton the focus is in (an ancestor element, at most 48
  up, as `_fieldOf` looks) and works its outline out as SegmentedButton does: the box (less
  `expandedInsets`) less the tap target padding, in the button's shape (its style's, its theme's, or
  the M3 default stadium), with the themes looked up on the button's own element (its build already
  depends on them, so the lookup adds no dependency).
- `_ring` then takes what shows of the segment (its box within the outline) as the control and adds
  the outline to `room`. The outline always cuts an outside ring off, so the ring is drawn inside,
  and the corner pick gives it the outline's rounding where the segment ends the button. The colour
  rule is unchanged: the chosen segment's surface is the accent, so its ring is on-accent.
- `_shapeOf`'s shape-to-RRect switch moved into `_rrectOf`, which both use.
- The class doc names a segmented button's outline among what cuts a ring off.

Test (`apps/mobile/test/design/focus_ring_test.dart`, all five runs): "each segment of a segmented
button is ringed inside the button’s outline, in on-accent on the chosen one". It pumps the app's
two segmented buttons (BirthField's Date of birth | Age, and NumberField's cm | in from the bundled
wound care preset), reads each button's outline from what it paints (the stroked RRect's outer edge,
`outlineOf`), Tabs to each segment and expects `drawsRing(inside(segment box within the outline,
outline's corners at the button's ends), onAccent)` on the chosen segment and `focusRing` on the
other. At the base it failed in every run for the finding's reason: "drew 12,12-199,72.6 (radius 0)
... not 16,20-195,64.6 with 22.3 at the left corners". New helpers: `outlineOf`, `segmentEdge`, page
`_Segmented`.

Bites (scripted, `bites.json`), each failing the test on an assertion, tree clean after:
- r3-outline (`_segmentedOf` returns null): the outside ring comes back.
- r3-tap-padding (the outline taken as the whole box, the brief's "box with stadium radius"): the
  ring is drawn 4 px outside the painted outline, top and bottom.
- r3-room (the outline not added to `room`): an outside ring round what shows of the segment.
- r3-shown (setting the segment's own edge to what shows) did not bite: the inside ring is built from
  the shown rectangle with the edge's corners, which are square on every segment. The line was
  removed (f432f51) rather than kept untested.

Departure (evidence above): the brief describes the outline as the button's box with a stadium
radius. It is the box less the tap target padding: 4 px above and below in this app. A ring at the box
would sit 4 px outside the outline at top and bottom (bite r3-tap-padding). The test reads the
outline from the paint rather than from the same sum, so a later Flutter that pads differently fails
it.

Seen in passing, not changed: both call sites pass `SegmentedButton.styleFrom(minimumSize: Size(48,
48))`, which has no effect. SegmentedButton copies a style into its segments without `minimumSize`
(`segmentStyleFor`), and the 48 px comes from the tap target padding (the segments' own TextButtons
are padded to 48). The outline the eye sees is 40 px high at 100% text.

The review's own SB-5 probe after the fix (`after-SB-5.log`): its first check passes (the Age
segment's ring is 195,20-374,84.6, its right corners the outline's 32.3). Its second check still
fails, as it is written: it samples the colour 3 px left of the Age segment before anything is
focused (the chosen segment's accent), where the old outside ring lay; the inside ring no longer
lies there.

## R4: the same-person sheet's heading and Add another note type's focus (IF-ring's items 2 and 3)

Heading (`apps/mobile/lib/features/patients/same_person_sheet.dart`): the question's
`Focus(autofocus: true)` now also has `skipTraversal: true`. Autofocus still puts focus there (a
screen reader starts on the question); the ring skips a skipTraversal node, and Tab and Shift+Tab go
round the two answers.

Test (`apps/mobile/test/features/patients/intake_screen_test.dart`): "Create’s question opened from
the keyboard: no ring on its heading, and Tab never stops there". It types the likely match, presses
Create patient with Enter (focus put on the button, so the sheet opens with the keyboard in use),
then checks: traditional highlight, focus on the heading, the ring paints nothing; Tab goes to Open
Del’s chart; three Shift+Tabs never land on the heading and stay in the sheet. At the base it failed on
the ring (a DRRect drawn at 16,458-374,588); with that line taken out, it failed on the first Shift+Tab
(back on the heading), so each half fails alone.

Add another note type (`apps/mobile/lib/features/encounters/encounter_screen.dart`): `_addFocus` is
now the WideButton's own `focusNode` (its existing parameter); the skipTraversal `Focus` round it
went. `focusInView` after Remove this note now lands on the button. The PX-5 test (debug label
'add a note type') still passes, and all 20 encounter screen tests pass.

Test (`apps/mobile/test/features/encounters/encounter_screen_test.dart`): "from the keyboard, the Add
button that Remove this note leaves focus on is ringed and Enter presses it". Accessible navigation
on, two notes, Social needs removed through its menu; then Shift pressed (the keyboard in use): focus
is inside the Add another note type button, the ring paints in Day's focus ring colour, and Enter
opens NoteTypesScreen. At the base each of the three checks failed alone (focus on the box round the
button; the ring painted nothing; Enter opened nothing).

Bites (scripted): r4-heading-skip (skipTraversal taken off) and r4-add-node (the wrapper back,
holding the node) each fail their test on an assertion; tree clean after.

## R5: four ring rules no test held

Each rule was already in `focus_ring.dart` at the base; the tests pass there and on the branch, and
each fails on an assertion when its rule is taken out (scripted bites, tree clean after). Tests in
`apps/mobile/test/design/focus_ring_test.dart`, after "a dialog’s focused button is ringed above the
page and the dialog":
- "a control half scrolled up under the app bar is ringed only below the app bar": a row Tabbed to,
  then scrolled so its top is 24 px above the list's top; the ring's left side is the focus ring
  colour 10 px below the list's top and not 3 px above it (over the app bar). Bite
  x-ring-ignores-clips (the paint's `clipRRect` loop over `ring.clips` taken out): fails at the
  second sample, "Expected: not 'ff0a6b66'".
- "a focused control Offstage takes off the screen is not ringed": a button ringed, then put
  Offstage; it keeps the focus and its layout, and the ring paints nothing. Bite x-ring-offstage
  (`if (!p.paintsChild(child)) return null;` taken out): "Expected: An object or closure that paints
  nothing. Actual: _RenderRing".
- "a page with nothing to focus is not ringed round its edge": a page with no control, a key pressed
  (traditional highlight); the focus is the page's own scope and the ring paints nothing. Bite
  x-ring-scope (`node is FocusScopeNode` taken out of the guard): the ring is drawn round the page.
- "a dropdown field draws its own ring round its box, and the root none": a DropdownButtonFormField
  Tabbed to; its decorator's box draws the outside ring in the focus ring colour, and the root's ring
  paints nothing. Bite x-ring-dropdown (the `_below<InputDecorator>` lookup for a dropdown taken
  out): the root draws a second ring.

## R6: the ring's contrast on every fill a ringed control has

`apps/mobile/test/design/contrast_test.dart`, in each of Day, Night run and High contrast:
- The soft tones were rows only as the surroundings of an outside ring. A control filled in one (a
  home tile in info-soft or warning-soft, a chosen review value in accent-soft, a likely match in
  warning-soft) has its inside ring on that tone under the focus highlight: a row for each of
  accent-soft, info-soft, warning-soft, critical-soft and good-soft under the highlight.
- A button, a segment and an icon button draw their own focus overlay, not the theme's highlight
  (Flutter 3.47.6: `styleFrom` derives a focused overlay of the foreground at 10%; SegmentedButton's
  M3 defaults are onSecondaryContainer or onSurface at 10%; IconButton's onSurfaceVariant at 10%).
  The old row 'the focus ring inside a filled button (on-accent on accent)' blended the theme's
  highlight (accent at 24%) over accent, which is accent again, so it never saw the button's own
  overlay (on-accent at 10%), which lightens the fill under the on-accent ring. It is replaced by one
  loop that reads the filled, outlined and text buttons' fill and focused overlay from the theme, and
  takes Flutter's defaults where the theme sets none: a filled button, an outlined button, a chosen
  segment, and a text button, a segment not chosen and an icon button on each of ground, surface and
  surface-sunken. The ring colour is the ring's own rule (on-accent where the fill is the accent).
- No bite names the old row (checked the scratchpad's bite files and the docs).

Every row passes in every theme (141 tests in the file), so no colour changes. Lowest new values,
Day: accent-soft under the highlight 3.68, info-soft 3.73, critical-soft 3.70; on-accent inside a
filled button or chosen segment under its overlay 5.10 (Night run 6.62, High contrast 7.13); the
focus ring inside a segment not chosen on surface-sunken 4.19.

The rows are value checks, not a rule. To show the new ones catch what the old ones let through,
two bites move a Day colour into the band between them (scripted, each failing on an assertion,
tree clean after):
- r6-highlight-band (Day info-soft `E1EAF8` to `BDCDE7`): "day theme the focus ring on info-soft
  under the focus highlight (a home tile) meets 3:1" fails at 2.934, while the old row "day theme the
  focus ring on info-soft meets 3:1" still passes (3.945, run by hand).
- r6-overlay-band (Day on-accent `FFFFFF` to `BCBCBC`): the filled button and chosen segment rows
  fail at 2.955 and 2.962; the old filled button row would have passed (3.343: on-accent on accent).

Seen in passing, not changed (in my files, but no screen reaches it today): a chosen FilterChip or
ChoiceChip is filled in the accent by an `Ink` decoration (chip.dart), not by its Material, whose
colour is the canvas. `_ring` reads a control's own fill only from its PhysicalShape or
PhysicalModel, so a chosen chip's inside ring would be drawn in the accent on the accent. Probe
(`hold/probe_chip_test.dart`, log `probe-chip.log`): a chosen FilterChip flush inside a Card that
clips is ringed inside at 273.4,276.5-526.6,323.5 in `ff0a6b66` (Day's accent) on its accent fill.
Every chip today sits in a padded Wrap (the form's choice field, the timeline's filters), where its
ring is outside, on the ground, so nothing shows it. An open question below.

## Open questions

1. A chosen chip's inside ring (R6, seen in passing): read an `Ink` decoration's colour as the
   control's own fill in `_ring` (so a chosen FilterChip or ChoiceChip gets on-accent), now or when
   a screen first puts a chip where its ring goes inside? Today none does. The change and its test
   would be in `lib/design/widgets/focus_ring.dart` and `test/design/focus_ring_test.dart`.
2. Review B question 4 (not in this round, analysed in R1): rows partly under the Patients tab's
   pinned search box. The scroll back to the top on focusing the box is PhiField's 96 px
   `scrollPadding` in `lib/features/patients/patient_widgets.dart` (not this unit's file); the order
   is Flutter's reading order, which the brief keeps.
3. `SegmentedButton.styleFrom(minimumSize: Size(48, 48))` at `lib/design/widgets/birth_field.dart`
   and `lib/features/forms/number_field.dart` has no effect (SegmentedButton drops a style's
   minimumSize from its segments; the 48 px tap target comes from its padding). Remove it, or leave
   it as a statement of intent? Left as it is.
4. Two of review B's probes now fail as they are written, by design: SB-1 c's (it waits for a
   control flush with the list's top, which no longer happens) and SB-5's second check (it samples
   where the old outside ring lay). The regression tests check the new behaviour instead.
5. Item 6 a at 320 px and 200% text fails as at the base (review B's question 3, not in this round).

## Stale design lines

- `docs/design/phase-6-orders-inventory-alerts.md` line 881 (IF-ring's card): it names
  `phone/design/theme.dart` as where each control's focus is drawn as a ring. The ring is drawn by
  `lib/design/widgets/focus_ring.dart` (the root's painter; the theme sets only the focus highlight's
  colour), which since R1 also reveals each Tab stop with room for its ring (a reading-order
  traversal group and root traversal actions) and since R3 works out a segmented button's outline.
  Its test list ("a focused button, field, chip, switch and list row draw it") now also has
  segments, a dropdown field, the app bar's clip, Offstage and a page's own scope.
- Line 13 (IF's row, "Not started") is the coordinator's to update when wave 2 lands.
- The brief's R3 line describing the outline as the button's box with a stadium radius: the outline
  is the box less the tap target padding (R3's departure).

# IF-ring: the phone's focus ring (plan risk 15; phase 5's VX4)

Worktree: /home/user/sineobex/.claude/worktrees/p6-if-ring, branch p6/if-ring, base a32fb61b6dc55ce28a2791e982f8467adee9ce35.
Backup branch: claude/p6-wip-if-ring (at the last commit below).

## Status

Done. Card IF-ring is built on p6/if-ring in five commits (below), tests first, and every rule bites
(23, by script). The whole phone suite passes under the lock at bec9619: +4074 ~29, all passed. One file
outside the design's row changed: the Patients tab's pinned search header (departure 6), where the
ring's top side and the floating label were cut off. Four items for other owners (last section).

## Commits (in order, on p6/if-ring)

- a0c1b64 Check the focus ring's contrast against every surface it lies on
- 265d591 Draw the focus ring round whatever the keyboard focuses on the phone
- 6f0da00 Make two focus ring tests fail on an assertion when their rule goes
- d61c916 Say what turns the focus ring on, not who might be pressing keys
- bec9619 Keep the pinned search box's focus ring and label inside its header

After each: `gitleaks git --redact --exit-code 1 --log-opts="a32fb61..HEAD" .` exit 0 ("no leaks
found"), then the backup push to claude/p6-wip-if-ring (no force; bec9619 is on the remote).

## What was built (card IF-ring)

- **One ring for the whole app, drawn at the root** (`apps/mobile/lib/design/widgets/focus_ring.dart`,
  new). `FocusRing` wraps the app in `MaterialApp.router`'s builder (`lib/app.dart`, inside
  `IdleLock`, so the idle lock's cover hides it) and draws the design system's ring
  (`outline: 2px solid var(--focus-ring); outline-offset: 2px`, `apps/website/src/styles/sineobex-field.css`
  lines 8 and 113) round whatever holds the primary focus, in a leaf render object that is its own
  repaint boundary, above every page, dialog and sheet (Stack over the Navigator's overlay), never hit
  and never in the semantics tree.
  - Only in Flutter's traditional highlight mode (a key pressed since the last touch), never for a
    touch, as `:focus-visible`.
  - Round the control's own shape: the first surface or clip above the focused box with the same rect
    (a button's `RenderPhysicalShape` with its rounded rectangle, stadium or circle; a `ClipRRect`).
  - Within every clip the control is painted in, so it never shows over a pinned header or an app bar.
  - Inside the control's edge (the design system's `.sx-rowbtn:focus-visible { outline-offset: -2px }`,
    line 184) where the outside ring would be cut off by a clip or surface below the nearest scroll
    view (only the scroll view's sides count; the screen's edges where there is none): a row filling a
    card that clips it, a tab of the bottom navigation. An inside corner the control shares with what
    cuts it takes that one's rounding (the chip's words take the chip's corners). On a filled button,
    the inside ring is drawn in on-accent, since accent on accent would not show.
  - Follows the control: a scroll repaints it in the same frame (a `ScrollNotification` listener); a new
    screen size or inset (the keyboard opening, the phone turning) in the same frame (the root depends
    on `MediaQuery` size, view insets and padding); an animation's frames in the same frame (after each
    frame, when another is already scheduled, the ring is marked to paint in it, at no cost of a frame);
    any other move a frame later (a look after each frame, asking for one more frame when the ring has
    moved). A ring that never settles stops being looked at after two misses in a row, so the app never
    draws frames for it forever.
  - A node Tab never stops at (`skipTraversal`, a section heading focus is sent to) draws no ring
    (phase 5's VX-3: the portal's tabIndex=-1 heading); a focus scope (a page, a dialog) draws none.
- **A text field draws its own ring through its focused border** (`apps/mobile/lib/design/theme.dart`):
  `FieldFocusedBorder` (an `OutlineInputBorder`) paints Material's 2 px focused border and, in
  traditional mode only, the ring outside it, leaving the gap the floating label leaves in the border
  (a `clipRect` difference over the label's extent), so the ring never cuts through the label's words
  (the design system's `.sx-input:focus-within`). Its `lerpFrom` keeps the ring through the border's
  focus animation (Material's would drop it until the animation ends). The theme's `focusedBorder` and a
  new `focusedErrorBorder` (Material's own for a focused field with an error: 2 px in the error colour)
  are `FieldFocusedBorder`s. The root skips a field whose border rings it; a field given some other
  focused border is ringed by the root round its box instead. `FieldRing` holds the ring's geometry
  (2 px wide, 2 px out; inside: flush) for both.
- **When the mode changes**, the root repaints the focused field's decorator (nothing else repaints a
  field when only the mode changes), so a touch takes a field's ring away and a key brings it back.
- **The Patients tab's search box keeps its ring whole when pinned**
  (`lib/features/patients/patients_screen.dart`, the screen that holds the control). Pinned at the top of
  its list, the box sat flush against the list's clip: the ring's top side was cut off, and so was the
  top of the floating label (5.4 px of it at normal text size, 11.7 px at 200%; the label's cut was
  there before this unit, whenever the list was scrolled with words in the box). The pinned header now
  holds the 12 px above the box that the status line held, and 4 px of the 8 below it (the room the
  ring needs, on the header's own colour); the list gives the other 4. Unpinned, nothing moves; pinned,
  the header covers 8 px more of the list. Giving it all 8 below as well (12 px more) left the flags
  filter test's "Clear risk level" button 1.5 px under the header in its 320 px run (`expectScreenOk`'s
  tap target guideline: "found Size(48.0, 46.5)"), so the gap is split.
- **No new colour value.** `focusRing` is still the getter over `accent` (tokens.dart unchanged); the
  inside ring on a filled button uses the existing `onAccent`.
- **The translucent `focusColor` fill stays** (`c.focusRing.withValues(alpha: 0.24)`): InkWell shows it
  only in the same traditional mode, so it never shows without the ring; it marks the whole control
  (a list row, a tile) where the ring marks its edge; phase 5's VX4 test relies on it
  (`patients_screen_test.dart`); and the ring is measured at 3:1 or more on the fill too (below).

Contrast of the ring (`accent`), computed from the tokens, WCAG 2.x: lowest in Day 3.66:1 (surface-sunken
under the focus highlight), Night run 4.72:1 (surface under the highlight), High contrast 5.38:1
(surface-sunken under the highlight); on plain surfaces 5.12 to 9.34. The old look (accent at 0.24 alpha
as the only sign) is 1.42 to 1.63:1. On-accent inside a filled button: 6.35 / 7.90 / 9.34.

## Tests

- `apps/mobile/test/design/contrast_test.dart`: 36 new cases (12 per theme): the ring, blended as drawn,
  at 3:1 or more on ground, surface, surface-sunken (dialogs), accent-soft, critical-soft, warning-soft
  (demo banner), good-soft, info-soft, and surface, ground and surface-sunken under the focus highlight;
  and on-accent inside a filled button. A snack bar's ink is left out on purpose, with a comment: accent
  on ink is 1.91 to 2.79:1, and no snack bar holds a control.
- `apps/mobile/test/design/focus_ring_test.dart` (new), 60 tests. In each of the five runs (Day, Night
  run, High contrast, Day at 200% text, Day at 320 px): each control reached by Tab (filled, outlined
  and text buttons, an icon button, a chosen chip, a chip, a chosen filter chip's clear button, a switch
  tile, a checkbox tile, a radio group's chosen radio, a list row, a patient row, a wide button) is
  ringed in the theme's focus ring colour, 2 px, 2 px out, round its own shape; a text field draws the
  ring round its box with the label's gap; a field with an error keeps its red border and is ringed;
  the bottom navigation's tabs are ringed inside; a button filling a card that clips it is ringed
  inside, in on-accent on a filled one; the chip's words are ringed inside with the chip's corners; a
  touch takes the ring away while the focus stays; a field touched loses its ring and gets it back on a
  key (pixels); a heading focus is sent to draws none; the app's own sign-in screen rings its Email
  field and Continue button, and passes the guideline matchers. In Day and Day at 200% text: the
  Patients tab's search box, pinned at the top of its list scrolled through 30 found demo patients,
  and focused from the keyboard, is ringed, with the ring's top side and the floating label inside the
  list's clip and the ring's bottom side inside the header (seen to fail before the screen's change:
  "Expected: a value greater than or equal to <117.5> Actual: <113.5>" at normal text size, "<337.5>
  ... <333.5>" at 200%). Once: the ring moves with a focused row as its list scrolls, in the same
  frame (pixels); it follows a focused field as its list scrolls; it
  follows a control that moves without a scroll a frame later; it keeps up frame by frame with a control
  an animation moves (pixels, six frames); it moves with a control the keyboard pushes up, in the same
  frame; a control whose place never settles does not keep the app drawing frames; a field is ringed as
  soon as it takes the focus; a dialog's focused button is ringed above the page and the dialog (pixels).
- Tests first: the first 53 ring tests ran against a stub `FocusRing` that drew nothing (wired into
  app.dart) with the theme unchanged: 43 failed on their assertions ("It painted nothing." on the ring's
  painter; "none of which were considered correct" on a field's container; pixel checks reading the
  ground colour). The 10 that passed check an absence (a touch; a place Tab skips) and bite only once a
  ring exists (bites below). The five later tests (moves without a scroll, frame by frame, the keyboard,
  never settles, as soon as it takes the focus) came with the rule each holds; each was seen to fail with
  its rule taken out (bites below). Log: scratchpad p6/if-ring/first-fail.log.
- Whole design folder: 153 tests pass at d61c916 (run9.log); with the patients folder at bec9619's
  content, 453 pass (run11.log).

## Bites (scripted: scratchpad p6/if-ring/bites.py; logs in p6/if-ring/bites/)

Each takes one rule out, runs the test that holds it, records the failure, restores the file; `git diff
--quiet` on the source after the run: exit 0 (rounds one and two; round three ran on the uncommitted
screen change, restored to it, then committed as bec9619). 23 rules, all bite, each on an assertion
(the two that did not at first are under "Fixed after the first round").

| Rule taken out | Test | Failure |
|---|---|---|
| The root's ring painter (`drawDRRect`) | each control the keyboard reaches is ringed | "It painted methods that the predicate passed to a "something" step ... none of which were considered correct" (5 of 5) |
| The ring's sides (`FieldRing.outside`'s inner edge moved to the outer) | each control the keyboard reaches is ringed | "It painted something that the predicate ... considered incorrect" (5 of 5) |
| `focusRing` given the old look's alpha (accent at 0.24) | contrast_test "the focus ring on" | "Expected: a value greater than or equal to <3.0> Actual: <1.4184231677016965>" (33 of 33) |
| The root's highlight mode check | with a touch, nothing is ringed | "Expected: An object or closure that paints nothing. Actual: _RenderRing" (5 of 5) |
| The field border's highlight mode check | with a touch, nothing is ringed | "Expected: not ... 'a rounded rectangle outline' Actual: RenderCustomPaint" (5 of 5) |
| The `skipTraversal` check | a place focus is sent but Tab never stops draws no ring | "Expected: An object or closure that paints nothing ... painted something" (5 of 5) |
| The scroll listener's repaint | the ring moves with a focused row as its list scrolls, in the same frame | "Expected: 'ff0a6b66' Actual: 'ffeef1ef'" |
| The screen (MediaQuery) repaint | the ring moves with a control the keyboard pushes up | "Expected: 'ff0a6b66' Actual: 'ffeef1ef'" |
| The paint in an already scheduled frame | the ring keeps up, frame by frame | "Expected: 'ff0a6b66' Actual: 'ffeef1ef'" |
| The two-miss guard | a control whose place never settles | "pumpAndSettle timed out" |
| The look after each frame (`_watch` in paint) | the ring follows a control that moves without a scroll | "Expected: 'ff0a6b66' Actual: 'ffeef1ef'" |
| The decorator repaint on a mode change | a field ringed from the keyboard loses the ring when touched, and gets it back | "Expected: 'ff0a6b66' Actual: 'ffeef1ef'" (5 of 5) |
| The label gap's `clipRect` | a text field draws the ring round its box, open where its label crosses it | "none of which were considered correct" (5 of 5) |
| On-accent on a filled button | a button filling a card that clips it is ringed inside | "considered incorrect" (5 of 5) |
| The cut-off check (always outside) | the tabs of the bottom navigation are ringed inside | "considered incorrect" (5 of 5) |
| The inside ring's corner taken from what cuts it (top-left) | a button the chip's card clips is ringed inside, its corners the card's | "considered incorrect" (5 of 5) |
| `FieldFocusedBorder.lerpFrom` | a field is ringed as soon as it takes the focus | "none of which were considered correct" |
| The focused error border as a `FieldFocusedBorder` | a field with an error keeps its red border and is ringed | "none of which were considered correct" (5 of 5) |
| The root's skip of a field its border rings | a text field draws the ring round its box | "Expected: An object or closure that paints nothing. Actual: _RenderRing" (5 of 5) |
| The ring above the app (Stack order swapped) | a dialog's focused button is ringed above the page and the dialog | "Expected: 'ff0a6b66' Actual: 'ffe3e8e6'" |
| `FocusRing` in app.dart's builder | the app draws the ring on its own screens | "Expected: exactly one matching candidate Actual: _KeyWidgetFinder:<Found 0 widgets with key [<'focus ring'>]>" (5 of 5) |
| The search header's room above the box (top padding back to 0) | the Patients tab's search box keeps its ring and its label whole when pinned | "Expected: a value greater than or equal to <117.5> Actual: <113.5>" (2 of 2) |
| The search header's room below the box (bottom padding 0) | the same | "Expected: a value less than or equal to <177.5> Actual: <181.5>" (2 of 2) |

Fixed after the first round (6f0da00): taking the root's highlight mode check out left "with a touch,
nothing is ringed" passing, because a tapped button never takes the focus on a phone, so nothing was
focused for the root to ring; the test now leaves the keyboard's focus on a button and touches
elsewhere. The app's case failed on a finder's StateError ("Bad state: No element"); it now checks for
the ring first. Both rerun: both bite on an assertion (second-round summary in p6/if-ring/bites/summary.md,
first round in summary-round1.md, the search header's two in summary-round3.md).

## Departures (each kept to the card's intent)

1. **Where the ring is drawn.** The design's IF-ring row names `tokens.dart` (`focusRing`) and
   `theme.dart` ("each control's focus drawn as a ring"). As built, the ring for every control but a
   text field is drawn by one root widget (`lib/design/widgets/focus_ring.dart`, new), the brief's other
   allowed shape, and the theme draws only a text field's. Why: Material's themes have no outside ring
   with a gap for most controls (a `ButtonStyle.side` sits on the edge, not 2 px out; chips, list tiles,
   switch, checkbox and radio tiles and the navigation bar have no focus outline at all), a theme cannot
   draw above a dialog's scrim or across a clip, and a control added later would need its own theme
   entry. The root rings every control, present and future, by what holds the focus.
2. **tokens.dart is unchanged.** `focusRing => accent` already meets 3:1 on every surface in the three
   themes, as drawn (contrast above and the 36 cases); the faint look was the 0.24 alpha fill used as
   the only sign, not the token.
3. **On-accent for an inside ring on a filled button.** The stylesheet never draws an inside ring on a
   filled button; the phone does where a filled button fills a card that clips it (a wide button in a
   clipped card). Accent on accent would not show, so it is drawn in the existing on-accent token
   (6.35 / 7.90 / 9.34:1 on the button's fill under the highlight).
4. **A heading focus is sent to draws no ring** (VX-3's rule, as the portal's tabIndex=-1 heading), and
   neither does a scope.
5. **app.dart**: the import and the builder line; the formatter wraps the builder's new child over three
   lines.
6. **The Patients tab's search header** (`lib/features/patients/patients_screen.dart`, not in the
   design's row; the brief allows a control's own file where needed): its padding moved so the pinned
   box's ring and floating label stay inside the list's clip (above). Only padding moved: the screen
   looks the same until the header pins. No phase 6 unit names this file.

## Signatures and shared files

- `FocusRing({Key? key, required Widget child})` in `lib/design/widgets/focus_ring.dart`;
  `@visibleForTesting static const Key FocusRing.ringKey` (the ring's painter, for tests).
- `lib/app.dart` builder: `IdleLock(... child: FocusRing(child: DemoFrame(...)))`. The units that own
  app.dart's routes next (I4-bags-screen, I4-orders-screen, I5-home) keep `FocusRing` there.
- `lib/design/theme.dart`: `abstract final class FieldRing { width = 2.0; offset = 2.0; (RRect, RRect)
  outside(RRect edge); (RRect, RRect) inside(RRect edge); }` and `class FieldFocusedBorder extends
  OutlineInputBorder { const FieldFocusedBorder({required Color ring, BorderSide borderSide, BorderRadius
  borderRadius, double gapPadding}); }`; the input theme's `focusedBorder` and new `focusedErrorBorder`.
- `test/helpers/app_harness.dart`: no change needed (AppHarness builds the real app, which now has the
  ring). Test helpers in focus_ring_test.dart are public there (`Controls`, `pumpPage`, `tabTo`,
  `drawsRing`, `colorAt`) for a later screen's own ring checks, but nothing imports them yet.

## For the screens that follow (I4, I5)

Nothing per control: any control the keyboard reaches is ringed. Keep the theme's focused border on a
text field (a field given its own `focusedBorder` is ringed by the root round its box, across its
label). A heading focus is sent to: `Focus(skipTraversal: true)`. A `Focus` that only listens
(`onFocusChange`) round a field: `canRequestFocus: false, skipTraversal: true` (as `date_field.dart`
does), or it is a Tab stop of its own. A field in a pinned header needs room inside the header for
its floating label and its ring: 12 px above the box covers the label at 200% text, 4 px below covers
the ring (as the Patients tab's search header now has). A snack bar that gets an action needs a ring
colour of its own (accent on ink is under 3:1).

## Known limits

- A control that jumps with no scroll, no new screen size or inset and no animation (a banner inserted
  above it by a rebuild) is ringed in its new place a frame later.
- A text field's ring is its border's, so where a field sits flush against a clip, its ring is cut
  there (the root's inside rule is not applied to fields). The one such place found, the Patients tab's
  search box pinned at the top of its list (the app's only pinned header), now has room for it (above).
  A field scrolled partly out of its list is cut with its ring, as a browser clips an outline.
- A search field's clear button (an icon button inside the field) is ringed outside its circle, which
  crosses the field's border line. It is legible, and the button is the thing focused.
- Page transitions Android paints from a snapshot (the zoom) do not move the render objects; for that
  transition's 300 ms, a ring round a control on the moving page would be where the control lands. Not
  probed; focus on a push goes to the new page's scope (no ring) unless a control autofocuses.

## Stale design lines (docs/design/phase-6-orders-inventory-alerts.md)

- 13.4, the IF-ring row (line 881): "`phone/design/tokens.dart` (`focusRing`), `phone/design/theme.dart`
  (each control's focus drawn as a ring at 3:1 or more against its surface, WCAG 1.4.11)". As built:
  `phone/design/widgets/focus_ring.dart` (the ring for every control, drawn at the root),
  `phone/design/theme.dart` (`FieldRing`, `FieldFocusedBorder`: a text field's ring and the focused error
  border), `phone/app.dart` (the builder), `phone/features/patients/patients_screen.dart` (the pinned
  search header's padding); tokens.dart unchanged.
- 13.2's file list (line 822): "`apps/mobile/lib/design/tokens.dart`, `theme.dart`: IF only." Now also
  `lib/design/widgets/focus_ring.dart`; and line 820's app.dart owners (routes: I4-bags-screen,
  I4-orders-screen, then I5-home) keep the builder's `FocusRing`.
- Status table (line 13): "IF The focus ring | Not started".
- `IMPLEMENTATION_PLAN.md` risk 15 (line 506) closes when this lands.

## Checks (at bec9619)

- `pnpm -s lint && pnpm -s format:check && pnpm -s typecheck`: exit 0.
- `node tools/phi-guard.mjs`: exit 0 ("1227 files clean").
- `node tools/card-check.mjs`: exit 0 ("3 cards clean").
- `node tools/decisions-check.mjs`: exit 0 ("354 markers clean"); no PLAN-OPEN marker added (no choice
  here needs a person; no decision row concerns the focus ring).
- `git diff --check a32fb61..HEAD`: exit 0.
- `flutter test test/features/patients/ test/design/` with the screen change: +453, all passed (run11.log;
  the first try, with all 8 px below the box in the header too, failed one: run10.log).
- Phone suite under the lock (`tool/format_check.sh && flutter analyze --fatal-infos && flutter test`):
  exit 0. Format: "Formatted 327 files (0 changed)"; analyze: "No issues found!"; flutter test:
  "+4074 ~29: All tests passed!" (12:24). Log: scratchpad p6/if-ring/phone-suite2.log. (At d61c916, before
  the screen change: +4072 ~29, all passed, phone-suite.log.)

## Open questions and items for other owners

1. **Two dead Tab stops on New patient** (`lib/features/patients/intake_screen.dart`, lines 1221 and
   1294, since b9b861d): a bare `Focus(onFocusChange: ...)` round "What do they go by?" and round the
   legal name fields is a Tab stop of its own, where typing goes nowhere. With the ring it now shows as a
   ring round the whole field and its helper, one Tab before the field's own ring. The fix is
   `canRequestFocus: false, skipTraversal: true` on each, as `date_field.dart` line 356 has; its
   `onFocusChange` still fires for the field inside. Not changed here: the ring shows the focus where
   it truly is, the dead stop is the screen's own (phase 5), and its fix needs its test in
   `intake_screen_test.dart`, outside this card's files (unlike departure 6, where the ring itself was
   cut off).
2. **The same-person sheet's heading is a Tab stop** (`lib/features/patients/same_person_sheet.dart`
   line 60: `Focus(autofocus: true, ...)` without `skipTraversal`), so it is ringed when reached, and
   Shift+Tab from its first button returns to it. VX-3's rule would make it `skipTraversal: true`
   (autofocus still places focus there, with no ring).
3. **Add another note type's focus** (`lib/features/encounters/encounter_screen.dart` line 167): focus is
   sent to a `skipTraversal` wrapper round the button, so it draws no ring (VX-3's rule) and Enter does
   nothing there; giving the node to the button itself would ring it and make Enter press it.
4. **A snack bar with an action** would need a ring colour of its own (accent on ink 1.91 to 2.79:1);
   none has one today.

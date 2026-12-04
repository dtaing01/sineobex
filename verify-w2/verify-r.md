# Verify R: w2fix-r (the focus ring fixes) at 9aaecd9

Worktree: /home/user/sineobex/.claude/worktrees/p6-w2-ver-r, detached at 9aaecd932364fc4b11f18d651d2bcbd73603f19c (clean at start).
Base for comparisons: my own second worktree /home/user/sineobex/.claude/worktrees/p6-w2-ver-r-base, detached at 477e289.
Probes: <scratch>/p6/verify-w2/probes-r/
(each `.dart` goes in `apps/mobile/test/design/`; `verify_r_order_test.dart` and `verify_r_onscreen_test.dart`
hold helpers the others import; outputs `<case>.head.out.txt` at 9aaecd9, `<case>.base-477e289.out.txt` at 477e289).

Status: complete. Two findings, both major: V-R1 (the stop Tab wraps to at a top-level page's or
sheet's end is focused off screen with no ring; older than wave 2, but R1's promise) and V-R2 (Tab
and Shift+Tab rounds that never reach part of a screen; new in w2fix-r). The rest of the lens is
checked and sound, or a question below.

## Findings

### V-R1 (major): SB-3 is not closed on Tab's wrap: the stop Tab or Shift+Tab wraps to at a page's end is focused off screen, with no ring

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:44-54` (`_traversal`, `_keys`) and `:116-138`
  (`_Next`, `_Previous`): the root actions run `_traversal.next/previous`, but at a page's last (first)
  stop Flutter's `_moveFocus` takes the route scope's edge behaviour, `TraversalEdgeBehavior.parentScope`
  here, and calls `focusedChild.unfocus(); parentScope.nextFocus()`. The parent is the View's scope, above
  MaterialApp and FocusRing; `FocusTraversalGroup.of` its context is Flutter's own
  `ReadingOrderTraversalPolicy` with the default callback (`Scrollable.ensureVisible`, keepVisibleAtEnd
  for Tab, which never scrolls back up, keepVisibleAtStart for Shift+Tab, which never scrolls down).
  `_reveal` never runs for the wrap. Debug print of the scope chain from Start on the Patients tab: route
  scope (edge parentScope, policy `_reveal`) → "View Scope" (edge closedLoop, policy
  ReadingOrderTraversalPolicy, callback not `_reveal`) → root. A manual `showOnScreen` on the same row
  moves the list 3917.5 → 3538 and shows it, so `_reveal` would have.
- Failure (probe `verify_r_findings_test.dart`, fails at 9aaecd9 and at 477e289: older than wave 2, but
  it is SB-3's failure, a stop nobody can see with no ring anywhere, and R1's card is "every Tab stop is
  revealed"):
  - `V-R1 a` (`V-R1_a.head.out.txt`): Patients tab, 30 found, Tab down to Start, Tab: focus on "Demo
    Person 26" at 16,-192-374,10, 0% of it on screen.
  - `V-R1 b` (`V-R1_b.head.out.txt`): New patient, Tab to Create patient after Ask later, Tab: focus on
    "Unsheltered (street or outdoors)" at 16,-459-374,-412, 0% on screen.
  - `V-R1 c` (`V-R1_c.head.out.txt`): the sexual and reproductive health note, Tab to its first stop,
    Shift+Tab: focus on the "Follow-up" section at 16,1150.5-374,1206.5, 0% on screen.
  - `V-R1 d` (`V-R1_d.head.out.txt`): a patient's Change flags sheet at 200% text (two risk levels,
    eight conditions), Tab from its last stop (Reason): focus on "Choose a risk level" at
    16,136-374,256, 0% of it inside the sheet's list (scrolled out above it). The sheet's route wraps
    the same way. Its conditions chooser, a dialog, wraps through `_traversal` (dialog routes are
    closed loops) and every stop there is shown in Day, 200% and 320 px (`sheet.head.out.txt`).
  - Also in `onscreen.head.out.txt` (every stop of a whole Tab and Shift+Tab cycle, day): edit patient,
    Shift+Tab from the first stop to "Other" at 177,933.8-299,980.8; the same note, Tab from Continue to
    "Reason" at 16,-72-374,-16. Every other stop on Patients, New patient, edit patient, the encounter,
    the wound care note and that note is wholly on screen at 9aaecd9 (at 477e289, 18 others are not).
- Fix: keep the wrap of a top-level route inside it and through `_traversal`. In `_Next.invoke` (and
  `_Previous`), when the focused node is the last (first) stop of its nearest scope
  (`policy.findLastFocus(node, ignoreCurrentFocus: true) == node`) and that scope's parent scope is
  above the ring (the View's scope, whose context has no `FocusRing` above it), request
  `policy.findFirstFocus(node, ignoreCurrentFocus: true)` (`findLastFocus`) through `_reveal` and
  return. Only there: an inner page's route scope (under the shell) has the shell's route scope for its
  parent, inside the ring, so its parentScope wrap already runs `_traversal` and is how Tab gets from
  the Patients tab's last control to the bottom bar; wrapping every scope in itself would leave the bar
  out of Tab's round. Or: give the root navigator's routes `TraversalEdgeBehavior.closedLoop`
  (`Navigator.routeTraversalEdgeBehavior`) where the router lets the app set it. Regression cases:
  V-R1 a, b, c and d, the stop wholly on screen with its ring's room, and Tab from the Patients tab's
  last control still reaching the bottom bar.

### V-R2 (major, new in w2fix-r): Tab and Shift+Tab rounds that never reach part of a screen: after the wrap, Tab never comes back to the top of New patient or to the Patients tab's search box, and Shift+Tab in the conditions chooser never reaches its buttons

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:44` and `:145-174` (`_reveal` for every stop,
  the wrap's next stops included), with V-R1's wrap path and reading order's sort.
- Failure (probe `verify_r_findings_test.dart`; each case fails at 9aaecd9 and passes at 477e289):
  - `V-R2 a` (`V-R2_a.head.out.txt`): New patient, Tab from the first stop (the app bar's button) 150
    times. After Create patient the focus cycles Unsheltered … Other, the language field, Not asked yet,
    No known allergies, Add allergy, Create patient, Choose a risk level, Create patient, Wants a card,
    Declines, Ask later, Create patient, Unsheltered … (21 stops), and never again reaches the consent
    radios, the names or Date of birth. At 477e289 the same Tabs come back to the first stop
    (`V-R2_a.base-477e289.out.txt`).
  - `V-R2 b` (`V-R2_b.head.out.txt`): Patients tab, 30 found, from Start, Tab 40 times: rows 26 to 29,
    Show more, New patient, Home, Patients, Start, row 26 … (9 stops); the search box is never reached.
    At 477e289 it is reached on the third Tab.
  - `V-R2 c` (`V-R2_c.head.out.txt`): the Change flags sheet's conditions chooser (a dialog: eight
    conditions in its scrolling content, Cancel and Done below), Day, phone size. Tab to the first
    condition, then Shift+Tab 20 times: Condition 7, 6 … 0, Condition 7 …, never Cancel or Done. At
    477e289 Shift+Tab reaches Done and Cancel on its third and fourth press
    (`V-R2_c.base-477e289.out.txt`). Tab forward still reaches them, so no trap, but Shift+Tab's order
    leaves out the dialog's buttons (WCAG 2.4.3).
  - The Tab-order walk (`verify_r_order_test.dart`, every screen in the five runs, logs
    `order.head.out.txt` and `order.base-477e289.out.txt`): walks that never come back to their first
    stop, new at 9aaecd9: New patient (Day, Night run, High contrast, 320 px), the encounter screen at
    200% text (its note types cycle, Quick encounter … Behavioral health, and the app bar's button is
    not reached again), the sexual and reproductive health note at 200% text and at 320 px (Reason …
    Follow-up, Continue, Save & Close, Reason …), the Patients results (all runs). Edit patient loops at
    both commits (Usually found … Add allergy, Update and save, Usually found …): older, not counted.
- Cause: reading order sorts by where each control is laid out, and a scroll view lays out controls past
  its visible edge, where they sort among the controls outside it. Now that every stop is revealed,
  where a scroll view stands decides the order, and the rounds close early:
  - New patient: the wrap (V-R1) lands on whatever follows the route's own scope node in the View
    scope's sort (`_sortAllDescendants` puts the current node, the route scope with its whole-screen
    rect, among the page's controls): the housing radio group, whose group box crosses the screen's
    top. From there each stop is revealed, which keeps the page scrolled near its end, so reading order
    runs on down the page and wraps again. At 477e289 the radios were not revealed (their group's
    policy kept Flutter's callback), stayed level with the app bar, and the next stop was the app bar's
    button.
  - Patients tab: the wrap's next stop is the topmost row laid out above the pinned box (review B's
    question 4), and the rows below follow it.
  - Conditions chooser (`AlertDialog(scrollable: true)`, `flag_sheet.dart:769`): its wrap is the
    dialog's own closed loop, through `_traversal`. With the content at its top, the conditions laid out
    past the visible part lie below Cancel and Done on screen, so reading order's last stop is
    Condition 7; `_reveal` scrolls it into view (content at its end, above the buttons), Shift+Tab
    climbs to Condition 0 (content back at the top) and wraps to Condition 7 again.
  w2fix-r's report says Tab's order is "Flutter's reading order, unchanged": the sort is; the order a
  person meets is not.
- Fix: V-R1's fix (a top-level route's wrap goes to its own first stop, through `_reveal`) settles New
  patient and the notes. On the Patients tab the first stop in reading order is still a row laid out
  above the pinned box while the list is scrolled, so the page needs an order of its own there (the
  header before the results, for example `FocusTraversalOrder` in `patients_screen.dart`), which is
  review B's question 4. The chooser needs its options sorted as one unit ahead of its buttons: a
  `FocusTraversalGroup` round `_ConditionsDialog`'s content does that, since `_sortAllDescendants`
  places a group by its own node's box (the content starts above the buttons) and sorts its members
  among themselves. Give such a group a policy whose callback is the ring's `_reveal`, or a field's
  Enter-next inside it (`FocusNode.nextFocus` takes the nearest group's policy) goes back to Flutter's
  `ensureVisible`. The same done generally (the root policy sorting each scroll view's descendants as
  one group) would settle all three. Regression cases: Tab round New patient (and a note at 200% text)
  comes back to its first stop; Tab from Start on the Patients results reaches the search box;
  Shift+Tab in the conditions chooser reaches Done and Cancel.

## Questions

1. A chosen chip's inside ring. `_ring` draws on-accent only where the control's own physical shape
   is filled with the accent; a chosen FilterChip or ChoiceChip (`choice_field.dart:205-206`,
   `RadioChips` in `patient_widgets.dart:190`, `timeline_section.dart:216`) paints its accent with an
   `Ink` decoration inside a Material of the canvas colour, so an inside ring there would be accent on
   accent. I found no screen where a chosen chip's outside ring is cut (every chip group is a `Wrap`
   with 4 px or more to any clip, card or list end, the Patients filters are `ChosenFilterChip`s on a
   surface Material, banners are decorations, not clips, and `_reveal` makes room at a list's ends),
   so it is not shown. Agrees with the unit's own open question 1; R6's rows leave the chosen chip out
   for the same reason.
2. A modal bottom sheet on the shell's navigator (the Patients tab's Born sheet) lets Tab out to the
   bottom bar at both commits: its route scope's parent is the shell's route scope, so the
   parentScope wrap runs `_traversal` there. A sheet on the root navigator (Change flags) and every
   dialog (closed loop) keep the focus. Is letting focus out of that sheet wanted? Unchanged by
   V-R1's proposed fix, which touches only scopes whose parent is above the ring
   (`scopes.head.out.txt`).
3. Review B's question 4 in its new form: the reveal brings a row partly under the pinned box below
   it when Tab reaches it (no row is skipped on the first pass down the results), but after the wrap
   reading order starts with the rows built above the pinned box (V-R2 b). The unit analysed Q4 and
   left it; I agree it needs an order of its own on that page rather than a policy change.
4. At 200% text a Patients row is taller than what the list shows under the pinned box (46% of it
   shown when Tab reaches it). Inherent at that size (next to review B's question 3); its ring is
   drawn inside the list's visible part.
5. Reading order still interleaves a few page-end buttons with the controls level with them (Create
   patient, Update and save): fewer than at 477e289, older than wave 2.
6. The risk level dialog's radios: arrow down from the chosen one changes nothing at both commits
   (the RadioGroup's own shortcuts); older than wave 2. The date picker's grid I checked by reading
   only (its own Shortcuts and Actions sit closer than the ring's), not by a probe.
7. `_segmentedOf` (and the older `_fieldOf`) walk up to 48 ancestors on every `_ring()` call, that is,
   every frame drawn while the keyboard is in use plus one post-frame look. Cheap at this depth; worth
   keeping per focus change if the ring ever shows in a profile.
8. The unit's report: it gives the ring's room as 6 px; it is 4 px (`FieldRing.offset` 2 +
   `FieldRing.width` 2, theme.dart:209-210). Its Status points to a Checks section the report does not
   have; the coordinator's own run of the phone suite at 9aaecd9 (`w2-suites/phone.log`: +4193 ~29 -1)
   fails only `done_when_presets_test.dart` "an admin adds a Labs item…", which fails at 721be97 too
   (not w2fix-r's).

## Checked and sound

- Mechanism: `FocusRing` holds a root `FocusTraversalGroup(policy: _traversal)` and root `Actions` for
  Next, Previous and Directional focus over every navigator; `_reveal` calls `showOnScreen` with the
  ring's 4 px room; scope nodes go to Flutter's callback. Review B's SB-1 a, SB-1 b and SB-3 probes
  pass at 9aaecd9; SB-1 c's and SB-5's old probes fail by design (they look for the old geometry).
- Root actions leave groups alone: the risk level dialog's radios and containment, the dropdown menu,
  a text field's arrow keys and the Born sheet keep their own bindings, which sit closer than the
  ring's (same behaviour at 477e289 and 9aaecd9).
- Every Tab and Shift+Tab stop that is not a wrap is wholly on screen with its ring on Patients, New
  patient, edit patient, the encounter, the wound care note and the sexual and reproductive health
  note in Day, and at 200% text and 320 px (`onscreen.head.out.txt`, `onscreen-200-320.head.out.txt`);
  at 477e289, 18 such stops were not. Inside the Change flags sheet and its conditions dialog every
  stop is shown in Day, 200% and 320 px, the dialog's wrap included (`sheet.head.out.txt`).
- No jump for pointer, autofocus or Enter-next: a tap and autofocus never go through a traversal
  policy; Enter-next (`FocusNode.nextFocus`, the nearest group's policy) now runs `_reveal` where it ran
  Flutter's `ensureVisible`, both with no animation and both followed by the field's own caret reveal,
  so the kind of move is as before.
- `_ring`'s viewport branch: a control in a list's middle keeps the outside ring, one flush with a
  list's start or end (or left there by the app) gets the inside ring, a half-scrolled one is clipped
  below the app bar; the unit's tests hold each, and the coordinator's re-run bites them
  (`w2-bites3/r/results.md`: r1-list-ends, r1-reveal-room, r1-reveal-policy, r1-keys).
- R2: no Tab stop on New patient is a box round a text field (the unit's test; bites both wrappers).
  Check-on-blur ("Smitty" → 1 possible match) and given-fills-preferred ("Delmar") work when the
  focus leaves by Tab, by Shift+Tab and by a pointer, with a control showing no check while focus
  stays (`verify_r_r2_test.dart`, `r2.head.out.txt`, 7 of 7 pass).
- R3: each segment of Date of birth / Age and of a note's unit switch is ringed inside the button's
  painted outline, with its rounding at the outer corners, on-accent on the chosen segment (the
  theme leaves `secondaryContainer` to default to `secondary`, the accent, so `ownFill == accent`
  holds), focus ring on the other; the test compares with the painted outline and bites three ways.
- R4: the same-person sheet's heading takes autofocus with no ring and no Tab stop; Tab reaches the
  first button and Shift+Tab never lands on the heading. Add another note type: `_addFocus` is the
  button's own node, ringed after a key press, and Enter opens the note types. Both tests bite.
- R5: each of the four rules taken out in turn (`work-r/r5/run.py`, logs `x-ring-*.log` in the probes
  folder) fails its test on an assertion: the clip test checks the pixel under the app bar is not
  the ring's colour; the Offstage, page-scope and dropdown tests fail on `paintsNothing`. Tree clean
  after each.
- R6: the ring's rows cover ground, surface, surface-sunken and the five soft tones, plain and under
  the focus highlight, and inside a filled, outlined and text button, a chosen and an unchosen
  segment and an icon button under their own focus overlays, in three themes, with on-accent where
  the fill is the accent. No control is filled in hi-vis, critical or ink, and no snack bar has an
  action (`SnackBarAction` appears nowhere in `lib/`), so none is missing.
- Accessibility on the touched screens: New patient's per-run test (`expectScreenOk` in Day, Night
  run, High contrast, 200% and 320 px), the encounter screen's per-run test and the ring's per-run
  tests pass in the coordinator's suite run at 9aaecd9.
- Tests outside w2fix-r's files: none changed (`git diff 721be97..9aaecd9 --stat` touches only
  focus_ring.dart, intake_screen.dart, same_person_sheet.dart, encounter_screen.dart, and the
  contrast, focus ring, encounter screen and intake screen tests).

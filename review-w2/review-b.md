# Review B: what the person sees and does (the focus ring, the sync fault's screens)

Worktree: /home/user/sineobex/.claude/worktrees/p6-w2-rev-b at 477e289 (clean but for the probe files).
Probes: <scratch>/p6/review-w2/probes-b/
- `review_b_probe_test.dart` goes in `apps/mobile/test/design/`: ring findings SB-1 to SB-5 and the
  sound cases B, C1, C3 and DD. Run one case at a time:
  `flutter test test/design/review_b_probe_test.dart --plain-name 'SB-1 a'` (use `'SB-4:'` for SB-4 alone).
- `review_b_survey_test.dart` goes in `apps/mobile/test/design/`: every Tab stop of the kinds
  focus_ring_test doesn't cover, in Day, Night run and High contrast.
- `review_b_item6_test.dart` goes in `apps/mobile/test/design/`: the Patients search box at 320 px and
  200% text, pinned and unpinned, with the offline status line; Shift+Tab under the pinned box. It
  imports `signInShot` from `review_b_probe_test.dart`.
- `review_b_fault_probe_test.dart` goes in `apps/mobile/test/features/encounters/`: the fault card's
  semantics (SB-6); Home and the visit online during a fault.
- `<case>.out.txt`: each case's own run at 477e289, one at a time. `runs-summary.txt` lists them all
  with their exit codes. `item10/` holds item 10's runs.

Status: done.

## Findings

### SB-1 (major): Tab and Shift+Tab put a control flush with a list's end, and its ring is cut off there

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:276-290`, the viewport branch of `_ring`. A
  vertical viewport adds `Rect.fromLTRB(view.left, -far, view.right, far)` to `room`, so its ends never
  count as cutting. Its clip, added to `clips`, does cut the painted ring.
- Failure:
  - Tab to a control below the fold. Flutter's traversal reveals it with `keepVisibleAtEnd`, flush with
    the list's bottom edge. Shift+Tab reveals with `keepVisibleAtStart`, flush with the top edge (under
    an app bar).
  - `_ring` sees no cut and draws the outside ring. The viewport clip then removes the side at the edge.
  - So every Tab past the first screen of any list (Patients results, a chart, a long form) shows a
    three-sided ring.
  - The unit's own rule ("inside the control's edge where the outside ring would be cut off") is not
    applied at a list's ends.
- Probes (each fails at 477e289):
  - `SB-1 a` (`SB-1a.out.txt`): a ListView of 30 OutlinedButtons over an 80 px bottom bar; Tab to row 15.
    - The button is at `16,716-374,764` and the list ends at 764.
    - 3 px left of the button is the ring (`ff0a6b66`); 3 px below it is the page (`ffeef1ef`).
  - `SB-1 b` (`SB-1b.out.txt`): the real app's Patients tab with 30 found demo patients; Tab to "Demo
    Person 20".
    - The row is at `16,498-374,700`; the list ends at 700, above the New patient bar.
    - 3 px below the row is `ffeef1ef`, not the ring.
  - `SB-1 c` (`SB-1c.out.txt`): a list under an app bar; Shift+Tab back up from row 25.
    - The button is at `16,56-374,104`, flush with the list's top (56).
    - 3 px above it is the app bar (`ffffffff`), not the ring.
- Fix, either of:
  - In the viewport branch, add the viewport's visible area to `room` instead of the infinite strip:
    `_inRing(p, clip ?? p.paintBounds)`. That area already leaves out a pinned header's overlap. A
    control whose outside ring would cross the list's end then gets the inside ring.
  - Or reveal each Tab stop with room for its ring (the same change that fixes SB-3):
    - a root `FocusTraversalGroup` whose `ReadingOrderTraversalPolicy(requestFocusCallback: ...)`
      requests focus;
    - then calls `showOnScreen(rect: bounds.inflate(FieldRing.offset + FieldRing.width))`.
- Test: the three probes as regression cases, each side of the ring whole, or
  `drawsRing(inside(edge))` at the edge.

### SB-2 (major): New patient's two bare `Focus` wrappers are Tab stops, now ringed as if they were the field

- Where: `apps/mobile/lib/features/patients/intake_screen.dart:1221` (round "What do they go by?") and
  `:1294` (round the legal given and family names). This is IF-ring's item 1 for other owners. It is a
  defect now, made worse by the ring.
- Failure: on New patient, Tab from the top.
  - Tab 14 stops on the `Focus` round "What do they go by?".
    - The root draws the ring round the whole field (`16,724-374,772`, ring colour 3 px left of it).
    - The field's own node has no focus and no text input is open, so what the person types goes
      nowhere.
  - Tab 19 does the same round both legal name fields: a ring round `16,724-374,772` (the given name
    alone is `16,724-189,772`).
  - Before IF-ring the stop showed nothing. Now it looks exactly like a focused field, one Tab before
    the field.
- Probe: `SB-2` (`SB-2.out.txt`) fails at 477e289:
  - `D: Tab 14 stops on Focus round "What do they go by?" ... the field’s own focus false, a text input open false`
  - and `Tab 19 ... round "Given name"`.
- Fix: `Focus(canRequestFocus: false, skipTraversal: true, onFocusChange: ...)` at both places, as
  `lib/design/widgets/date_field.dart` does. The wrapper still hears its fields' focus change.
- Test: in `intake_screen_test.dart`, Tab through New patient and check that no stop is an ancestor of
  a text field (the probe's loop). The existing check-on-blur and given-fills-preferred cases must
  still pass.

### SB-3 (major): Shift+Tab into the Patients results from below stops on a row nobody can see, with no ring anywhere

- Where: Flutter's default traversal under `apps/mobile/lib/app.dart` (no traversal policy of the
  app's own). The traversal is `ReadingOrderTraversalPolicy` with `defaultTraversalRequestFocusCallback`.
  A backward move reveals with `keepVisibleAtStart`, which never scrolls a list forward.
- Failure: in the Patients tab with results and the list at its top, Shift+Tab from the search box.
  - It goes round through the bottom bar: Start, Patients, Home.
  - Then it stops on "Demo Person 12", a row the list built in its cache extent at `16,785.5-374,987.5`.
    That is below the list's end at 700, behind the New patient bar and the navigation bar.
  - The list doesn't scroll to it, and the viewport clips its whole ring.
  - The person has a focused control and no sign of it (WCAG 2.4.7, 2.4.11).
  - Not new in wave 2: the ring can only show what the reveal brings into view. Its fix is SB-1's
    second fix.
- Probe: `SB-3` (`SB-3.out.txt`) fails at 477e289: `A4: Shift+Tab from Home stops on the row "Demo
  Person 12 / last seen Oct 22" at Rect.fromLTRB(16.0, 785.5, 374.0, 987.5); the list shows
  Rect.fromLTRB(0.0, 117.5, 390.0, 700.0)`.
- Fix: a root traversal policy whose `requestFocusCallback` reveals the control whichever side it is
  off the list: `showOnScreen` reveals minimally in either direction, with the ring's room (SB-1).
- Test: the probe, which checks that the row Shift+Tab stops on lies within the list's visible area and
  is ringed.

### SB-4 (minor): the ring is drawn over what covers its control: a dialog still closing, a floating snack bar

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:237-262`. `_ring` checks only `paintsChild` on
  the way up from the control. A closing route above the control, or a snack bar over it, is not on
  that path, and the root draws above everything.
- Failure a, a dialog closed from the keyboard:
  - It hands focus back to its opener at once: the route below is current as the pop starts
    (`_ModalScopeState._routeSetState`).
  - The dialog then fades out for its transition. The opener's ring is painted on top of the fading
    dialog, across its words.
  - On Android's page transition the page below is faded to nothing for most of a pop, so `paintsChild`
    hides the ring there (sound C1). On iOS the closing page slides off the opener before the ring
    shows (sound C3).
- Failure b, a floating snack bar (the app's `showDone` puts one up after an action) over the focused
  control: the control's ring is drawn on top of the snack bar, across its message, as if the snack bar
  had the focus.
- Probes, each fails at 477e289:
  - `SB-4` (`SB-4.out.txt`): the opener is at `88.6,398-301.4,446`, under the dialog's surface
    `40,286-350,558`. On the frame after Enter on "Demo: keep", while the dialog is still built, the
    pixel at the opener's ring is `ff0a6b66`.
  - `SB-4 b` (`SB-4b.out.txt`): the focused button is at `88.6,780-301.4,828`, under the snack bar
    `15,762-375,834`. The pixel at the ring's left side, inside the snack bar, is `ff0a6b66`.
- Fix:
  - a: draw no ring while a route above the control's route is still on screen. For example a
    `NavigatorObserver` in app.dart that tracks routes whose animation is neither completed nor
    dismissed, read by `_ring`; then ring the control on the frame the closing route leaves.
  - b: decide which is wanted. If the ring should not cross the snack bar, `_ring` can hit-test the
    ring's corners and centre and leave out (or clip away) what a later painted box covers. If it
    should (it does show where focus went), say so in the design.
- Test: SB-4 and SB-4 b. On the frame after Enter, no ring pixel over the dialog's surface; after
  `pumpAndSettle`, `drawsRing(outside(opener))`. Under the snack bar, whichever is decided.

### SB-5 (minor): an unchosen segment of a segmented button gets a square ring past the rounded end, with one side accent on accent

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:292-312` with `_shapeOf` (`:402-423`). The
  segmented buttons are `lib/design/widgets/birth_field.dart:163` (Date of birth / Age, on New patient)
  and `lib/features/forms/number_field.dart:258` (a note's unit switch).
- Failure:
  - A segment is a TextButton with a square shape. `_RenderSegmentedButton` clips it to the stadium
    with `canvas.clipPath`, which `describeApproximatePaintClip` doesn't report.
  - So the ring is the outside, square-cornered ring round the segment's box. Round the Age segment
    (`195,16-374,88.6`) it is `191,12-378,92.6` with radius 0, past the button's rounded end.
  - Its left side (x 191-193) lies on the chosen "Date of birth" segment. That segment is filled in
    `secondaryContainer`, which is accent, the ring's own colour: `ff0a6b66` under that side before
    focus. That is 1:1, and the 2 px gap beside it is accent too, so the side doesn't show at all.
- Probe: `SB-5` (`SB-5.out.txt`) fails at 477e289: `ring RRect.fromLTRBR(191.0, 12.0, 378.0, 92.6, 0.0),
  under its left side ff0a6b66`.
- Fix: treat a `SegmentedButton` as its segments' card.
  - Add its outline (its box, with the stadium's radius) to `room` and to the corner pick.
  - A segment then gets the inside ring, with the button's rounding at its outer corners.
  - Draw it in on-accent on the chosen segment, whose own fill is accent.
- Test: SB-5 for each segment: `drawsRing(inside(...), onAccent)` on the chosen one and `focusRing` on
  the other.

### SB-6 (minor): the sync fault card is one header node that holds all its words

- Where: `apps/mobile/lib/features/sync/needs_attention_screen.dart:758-768` (`_SyncFaultCard.build`).
  `Semantics(container: true)` wraps the card, and `Semantics(header: true)` wraps the heading's Text
  without `container: true`, so the header flag merges up into the card's one node. The screen's other
  cards do the same (lines 325, 345, 428, and 613 in `_RejectionCard`), so the pattern is older than
  wave 2; this card copies it.
- Failure: Needs attention with a sync fault, with a screen reader.
  - The card is one node, labelled "An encounter / The server’s copy of this change doesn’t match what
    this phone sent. Tell a Program Admin. / It stays on this phone and keeps trying to sync.", and
    marked as a header.
  - TalkBack reads both sentences as the heading and says "heading" after them. Moving by headings
    reads the whole card each time. What is shown as body text is announced as a heading (WCAG 1.3.1).
  - The fault test's check, `expect(tester.getSemantics(heading), isSemantics(isHeader: true))`
    (`needs_attention_fault_test.dart:58`), passes because of the merge: `getSemantics` returns the
    card's node. It never checks that the sentences are not headings.
- Probe: `review_b_fault_probe_test.dart`, "fault card semantics: the heading is a header node of its
  own, not the whole card" (`SB-6.out.txt`), fails at 477e289: the heading's node and the sentence's
  node are both `#106`, header true.
- Fix: `Semantics(container: true, header: true, child: Text(heading))` for the heading, or
  `explicitChildNodes: true` on the card's `Semantics`. Do it in this card and the four others, so the
  heading is its own header node and the sentences follow as text.
- Test: in the fault test, and for the rejection card in `needs_attention_test.dart`, the heading's
  node differs from the sentence's node, and only the heading's node is a header.

## The IF-ring report's four items for other owners (item 7)

1. The dead stops at `intake_screen.dart:1221` and `:1294`: a defect now, major. This is SB-2, with
   its fix and test.
2. `lib/features/patients/same_person_sheet.dart:60`, `Focus(autofocus: true, child: Semantics(header:
   true, ...))`: a defect now, minor.
   - Without `skipTraversal` the heading is a Tab stop. It is ringed when the sheet opens from the
     keyboard, and Shift+Tab from "Open ...’s chart" returns to it.
   - This breaks the app's own VX-3 rule (a heading focus is sent to is never a Tab stop and draws no
     ring).
   - Fix: `Focus(autofocus: true, skipTraversal: true, ...)`. Autofocus still puts focus there, and the
     root draws no ring for a `skipTraversal` node.
   - Test, in the same-person sheet's tests: open it after a key press; `ringPainter` draws nothing;
     Tab reaches the first button; Shift+Tab from it never lands on the heading.
3. `lib/features/encounters/encounter_screen.dart:167`, Add another note type's `_addFocus` wrapper
   (`skipTraversal: true`): a minor defect, unchanged by the ring.
   - After a note is removed with accessible navigation on, `focusInView` puts focus on the wrapper. It
     draws no ring (VX-3's rule), Enter does nothing there, and the next Tab goes to the button inside.
   - Fix: give `_addFocus` to the button's own focus node (a `focusNode` on `WideButton`) and drop the
     wrapper.
   - Test: remove a note with `accessibleNavigation` on after a key press. Then
     `drawsRing(outside(the button))`, and Enter opens the note types.
4. A snack bar with an action needs a ring colour of its own (accent on ink is 2.79, 1.91 and 2.25:1):
   not a defect now, since no `SnackBarAction` exists in lib. Keep it in the design notes. SB-4 b is
   the other snack bar case: a ring drawn across a snack bar that covers its control.

## I0-held's open questions that touch what the person sees

1. Other answers that repeat for good (`hash_mismatch`, no answer, `unknown`) keep the engine's
   backoff, holding every later change up to 10 minutes a push, with nothing on screen. Not a defect
   of this wave: the brief left them as they are. It is the same harm risk 16 was about, unseen. I would
   treat `hash_mismatch` and `unknown` as this unit treats another hash: counted in the outbox row,
   backed off on their own, and a fault card after three pushes in a row, each with its own sentence.
2. Should a fault block Complete? Not a defect now; keep as built. In `needsAttention()` it would block
   the visit for good, over something nobody on the phone can fix.
   - A sign-off carries the note's content hash: its answers, and the visit's patient and summary
     (`services/api/src/sync/entities/note-signoff.ts:144-155`).
   - The server refuses one whose hash differs from what it holds (`content_changed`,
     `services/api/src/encounters/rules.ts:45`), and the refusal comes back to Needs attention.
   - So a sign-off over a note the server holds differently is not taken silently. Fields outside the
     hash (the visit's place) are not checked; say so beside TM-39.
3. A change made before a stuck fixed create waits as long as the fault lasts (`createdLater`). Not a
   defect; keep. The person sees the fault card and "1 later change waits until these are resolved",
   which is true. Sent out of order it would be answered by what the server holds under the create's
   ID, which is the wrong record.
4. The fold paths supersede a stuck change and the card goes. Not a defect on screen: the field ends at
   the person's latest choice, which is what they chose. But the server's odd copy is then never
   reported by anyone. Say so in the design beside TM-39.

## Questions

1. TalkBack and Switch Access with the ring. Not reachable in a widget test.
   - With TalkBack on and a hardware keyboard, input focus and TalkBack's own focus can be on different
     controls: the root rings one and TalkBack boxes the other.
   - Switch Access moves accessibility focus without key events, so the highlight mode stays touch and
     no ring shows. That looks right.
   - Needs a device check.
2. A covered page's control taking focus. `_ring` checks `paintsChild` on the way up, and
   `_RenderTheater` doesn't override it, so a control on a kept-alive page under the top one that took
   focus would be ringed over the top page. No code path in lib does this today (focus moves only on
   the top route). Worth a test if a later screen does.
3. Item 6 at 320 px and 200% text together, unpinned, with the offline status line. The project's runs
   never combine the two, and the harness's test font draws every letter a full em wide.
   - Probe `item 6 a ... (320 wide, 200% text)` (`item6a-320wide-200pct.out.txt`) fails at 477e289:
     - the list's visible area is `0,381.5-320,496`, 114.5 px: the preview's demo banner (308 px tall
       in the test font) and the app bar take the rest;
     - the focused search box is at `16,435.8-304,507.8` and its ring reaches 511.8, past the list's
       end at 496;
     - the ring's left side shows 3 px above the list's end (`ff0a6b66`) and not past it (`ffeef1ef`),
       so the box's bottom 11.8 px and its ring's bottom side are hidden behind the New patient bar.
   - The cause: the caret reveal ran while the status line was the shorter online one. The offline
     search then made it longer, which pushed the box down, and nothing reveals the focused box again.
   - Real fonts are about half as wide, so a device (or a real-font golden) would settle whether a
     person meets it. If they do, a minor defect: reveal the header's whole box when the status line
     changes height while the box has focus.
4. Tab order under the pinned search box (probe `item 6 b`, `item6b.out.txt`, passes). Rows partly
   under the pinned box are skipped by both Tab and Shift+Tab: from the box, Tab goes to the first row
   wholly below it, and Shift+Tab from that row goes back to the box, which scrolls the results back to
   the top. This is older than wave 2 (reading order with a pinned header) and the ring is not
   involved. Worth a look when SB-3's traversal policy is written.
5. The fault card says "Tell a Program Admin" but gives nothing to tell them. Its heading is only the
   record kind or the field ("An encounter", "Street name"). It has no "Open the chart", which the
   rejection card shows when the change has a patient, and no visit, date or reference. I would add
   "Open the chart" when the entry has a patient (it moves, it doesn't fix), and name the visit's place
   and date in the heading, as a refused note's heading names its form.
6. The visit during a fault (probe "online, a fault", `fault-online.out.txt`, passes). Online, the
   faulted visit shows "On this phone only", and a faulted sign-off or note action would show "Waiting
   to send"; a refused one shows "In Needs attention". Both are true (it keeps trying), but the visit
   gives no hint of the fault the Home tile counts. Should a fault show "In Needs attention" there?
7. Home's offline waiting line during a fault says "1 change saved on this phone. It syncs when you’re
   back in signal." (the fault test expects it), though the faulted change won't sync then. A refused
   change counts the same way today (`unsynced()` counts every row but superseded ones), so this is
   not new. The Needs attention tile beside it says "1 item".
8. Needs attention's held line ("N later changes wait until these are resolved.") follows every card,
   fault cards included. With a refusal and a fault, it reads as though the fault must be resolved
   too, though only `createdLater` changes wait on a fault. A wording point.
9. The sign-out dialog during a fault says "1 item needs attention before it can sync.", and Wait never
   finishes, since `unsynced.total` never reaches 0. A refusal behaves the same today, and "Sign out
   anyway" keeps the data. Not a defect.

## Checked and sound

- Item 6, the Patients search box. In the project's own runs (320 px at 100% text, and 200% text at
  390 px), with the offline status line, unpinned and pinned, the ring's sides show, the floating label
  and the ring stay below the status line and inside the list, and pinned the header sits at the list's
  top with its ring inside it. Probe `item 6 a` passes in both: `item6a-320wide-100pct.out.txt`,
  `item6a-390wide-200pct.out.txt`. At 320 px and 200% together, pinned also passes; unpinned is
  question 3. At 200% the floating label's top is 0.3 px inside the header: the 12 px room is enough.
- A row moved under the Patients tab's pinned search box by Page Down (or a wheel) is not ringed over
  the box. The viewport's clip for the results sliver already leaves out the pinned header's overlap.
  Probe `sound B` passes: the pixel at the ring's left side inside the header is the header's
  `ffeef1ef`.
- Android's default page pop: the page below is faded to nothing for most of the transition, so its
  restored control is not ringed over the closing page. Probe `sound C1` shows no ring pixel 16 ms
  after Back.
- iOS page pop: the closing page slides off the restored control, and the ring shows only once the
  transition ends (500 ms). Probe `sound C3` passes.
- These kinds were checked at every Tab stop in Day, Night run and High contrast
  (`review_b_survey_test.dart`, `survey-*.out.txt`). Each ring was whole on every side:
  - an app bar's action, flush with the screen's edge;
  - an ExpansionTile's header, before and after it opens;
  - chosen and unchosen FilterChips in an 8 px Wrap;
  - a popup menu's items: inside, flush with the menu's sides;
  - a modal bottom sheet's rows: inside, the first with the sheet's 28 px top corners.
- Contrast of those rings: each side is 3:1 or more against the surface it is drawn on. An inside
  ring's band contrasts with what lies within it: the lowest are 3.94:1 (a menu item, Day) and
  4.41:1 (a sheet row, Day).
  - Beyond an inside ring is what lies outside the control: the menu's edge (2.25:1 in High contrast)
    and the sheet's scrim (1.25:1 in Day). The pixels under the band changed from the surface to the
    ring, which is WCAG 2.4.13's measure, so these are sound.
- A dropdown field from the keyboard draws its own ring round its box, and the root draws none for it.
  Probe `sound DD`: decorator `16,16-374,64`, ring colour 3 px left and 3 px below.
- Cost:
  - When nothing moves there are no frames. Every `pumpAndSettle` in the probes and in
    focus_ring_test ends.
  - `_watch` re-registers a post-frame callback without scheduling a frame. `_Drawn ==` compares the
    clips by value.
  - In touch mode `_ring` returns before any walk.
  - The walk is bounded by the tree's depth. `_fieldOf` looks at most 48 up and 16 down.
- The unmeasured surfaces pass 3:1 under the 0.24 highlight, in Day / Night run / High contrast:
  - info-soft (Home's tiles): 3.73 / 4.43 / 5.01;
  - warning-soft: 3.92 / 4.39 / 5.28;
  - accent-soft (a chosen row): 3.69 / 4.05 / 5.05.
  On-accent on a filled button is 6.35:1 in Day. contrast_test.dart doesn't list the first three
  under the highlight; that is a test gap, not a defect.
- Text fields: no field in lib sets a border of its own (only `theme.dart` does). Every TextField and
  dropdown gets `FieldFocusedBorder`, and `focusedErrorBorder` keeps the red border inside the ring.
  The label gap follows `OutlineInputBorder.paint`'s own arithmetic in both directions. The app has no
  right-to-left locale (no `supportedLocales`), so RTL can't be reached today.
- The fault card's words are plain, with curly apostrophes, and name no patient detail. It has no
  button, as designed. The screen lists refusals and conflicts first, then faults
  (`[...store.needsAttention(), ...store.syncFaults()]`), then the held line and the notices.
- Home online during a fault (probe "online, a fault"): "Needs attention", "1 item", "1 change waiting
  to sync", "Saved on this phone.". The tile and the waiting line agree with the fault.

## Item 10: the changed screens' own tests, one at a time at 477e289

Each file run alone (`item10/`):
- `test/features/sync_labels_test.dart`: 8 passed.
- `test/features/encounters/needs_attention_fault_test.dart`: 5 passed.
- `test/features/encounters/needs_attention_test.dart`: 42 passed.
- `test/features/patients/needs_attention_patients_test.dart`: 28 passed.
- `test/design/contrast_test.dart`: 93 passed.
- `test/design/focus_ring_test.dart`: 60 passed.
- `test/features/patients/patients_screen_test.dart`: 64 passed.
- `test/features/sync_flow_test.dart`: 23 passed.

## Probe runs at 477e289

Each case run alone (`runs-summary.txt`):
- Fail, as each finding says: SB-1 a, SB-1 b, SB-1 c, SB-2, SB-3, SB-4, SB-4 b, SB-5, SB-6, and item
  6 a at 320 px and 200% (question 3).
- Pass: sound B, sound C1, sound C3, sound DD, the survey in Day, Night run and High contrast, item 6 a
  at 320 px / 100% and at 390 px / 200%, item 6 b, and "online, a fault".

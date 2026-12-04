## Your unit: w2fix-r (level R): wave 2's focus ring findings

This is a fix round, not a design unit. Wave 2 (I0-held, the phone's per-change backoff and sync faults, plan risk 16; and IF-ring, the focus ring, plan risk 15) is merged on the landing branch and has not reached the PR yet. Two independent reviews read it. You fix the focus ring findings. Another agent, w2fix-s, fixes the sync findings at the same time.

Of the design, read only the ranges named here, not 13.1 to 13.3.

### Read first

- Review B's report, in full: {{S}}/p6/review-w2/review-b.md.
- Its probes are in {{S}}/p6/review-w2/probes-b/: `review_b_probe_test.dart`, `review_b_survey_test.dart` and `review_b_item6_test.dart`, which go in `apps/mobile/test/design/`, plus each case's `.out.txt`.
  - Copy what you need into your worktree to run it.
  - Turn the cases that show a finding into regression tests in the project's own test files. Don't commit the probe files as they are.
- IF-ring's report: {{S}}/p6/reports/if-ring.md.
- The design (docs/design/phase-6-orders-inventory-alerts.md): 2.3's risk 15 (search `| 15 |`), 13.4's `| IF-ring |`, and 13.2's rows that name app.dart, theme.dart and focus_ring.dart.

Treat the review's claims as claims to check. Reproduce each finding with its probe before you fix it.

### Your files

- You own:
  - `apps/mobile/lib/design/**`;
  - `apps/mobile/lib/app.dart`;
  - `apps/mobile/lib/features/patients/intake_screen.dart`, `same_person_sheet.dart` and `patients_screen.dart`;
  - `apps/mobile/lib/features/encounters/encounter_screen.dart`;
  - `apps/mobile/lib/design/widgets/birth_field.dart` and `apps/mobile/lib/features/forms/number_field.dart`, if SB-5 needs them;
  - their tests: `apps/mobile/test/design/**`, the intake, same-person sheet, patients and encounter screen tests.
- Never touch these; w2fix-s owns them:
  - `apps/mobile/lib/sync/**`;
  - `apps/mobile/lib/features/sync/**` (Needs attention, the sign-out dialog);
  - `services/**`;
  - `apps/mobile/test/sync/**`;
  - the Needs attention and sign-out dialog tests.

  If a fix needs one of them, stop that card and say so in your report.

### The cards, in this order

**R1 (SB-1 and SB-3): every Tab stop is revealed with room for its ring, and a ring that would cross a list's end is drawn inside.**
- The faults:
  - Flutter's default reveal puts a control flush with a list's end: at the bottom on Tab, at the top on Shift+Tab. `_ring`'s viewport branch (focus_ring.dart ~276-290) adds an infinite strip to `room`, so it draws the outside ring, and the viewport's clip cuts one side off (SB-1).
  - Shift+Tab into the Patients results from below stops on a row built in the cache extent, off screen, with no ring anywhere (SB-3).
- The fix has two halves.
  - The reveal: a root traversal policy (in app.dart, or a widget in `lib/design/widgets/` that app.dart places) whose request-focus callback reveals the focused control minimally, in whichever direction it is off its list, with the ring's room round it (`FieldRing.offset + FieldRing.width`).
    - Keep the traversal order as it is (reading order). Only the reveal changes.
    - Check what this Flutter version offers (`FocusTraversalPolicy`'s `requestFocusCallback`, `Scrollable.ensureVisible`, `RenderObject.showOnScreen`), and say which you used and why.
    - Look at Review B's Question 4: rows partly under the pinned search box are skipped by Tab and Shift+Tab. Fix it if the policy settles it cleanly; otherwise report what you found.
  - The ring: in `_ring`'s viewport branch, add the viewport's visible area to `room` instead of the infinite strip. Then a control whose outside ring would cross the list's end, where no reveal can make room, gets the inside ring. That happens at the first and last rows at the scroll's ends, and when a pointer put focus there.
- Tests: Review B's probes `SB-1 a`, `SB-1 b`, `SB-1 c` and `SB-3` as regression cases, each with every side of its ring whole, or `drawsRing(inside(...))` at an edge.
- Bite both halves separately.

**R2 (SB-2): no Tab stop on New patient is a bare wrapper.**
- The fault: the two `Focus` wrappers at intake_screen.dart ~1221 (round "What do they go by?") and ~1294 (round the legal names) are Tab stops, ringed one Tab before their field. What the person types there goes nowhere.
- The fix: give both `canRequestFocus: false, skipTraversal: true`, as `lib/design/widgets/date_field.dart` does. The wrappers still hear their fields' focus change.
- Tests, in `intake_screen_test.dart`:
  - Tab through New patient, and no stop is an ancestor of a text field;
  - the check-on-blur and given-fills-preferred cases still pass.

**R3 (SB-5): a segmented button is its segments' card.**
- The fault: a segment gets a square outside ring past the button's rounded end. On the chosen segment, whose fill is the ring's own colour, one side of the ring vanishes.
- The fix: the SegmentedButton's outline (its box, with the stadium's radius) joins `room` and the corner pick. Then a segment gets the inside ring, with the button's rounding at its outer corners, drawn in on-accent on the chosen segment.
- The buttons: birth_field.dart ~163 (Date of birth / Age) and number_field.dart ~258 (a note's unit switch).
- Tests: for each segment of both, `drawsRing(inside(...), onAccent)` on the chosen one and `focusRing` on the other.

**R4 (IF-ring's items 2 and 3 for other owners): two focus nodes in the wrong place.**
- The same-person sheet: the heading at same_person_sheet.dart ~60 becomes `Focus(autofocus: true, skipTraversal: true, …)`.
  - Test, in its tests: open it after a key press; the ring painter draws nothing; Tab reaches the first button; Shift+Tab from it never lands on the heading.
- Add another note type: encounter_screen.dart ~167's `_addFocus` becomes the button's own focus node (a `focusNode` on `WideButton`), and the wrapper goes.
  - Test: with accessible navigation on, after a key press, remove a note. The button is ringed, and Enter opens the note types.

**R5: tests for the ring rules no test holds.**
- The coordinator took each of these out of focus_ring.dart, and every test passed:
  - `x-ring-ignores-clips`: paint's `for (final clip in ring.clips) { canvas.clipRRect(clip.shift(offset)); }`;
  - `x-ring-offstage`: `_ring`'s `if (!p.paintsChild(child)) return null;`;
  - `x-ring-scope`: `node is FocusScopeNode ||` in the first check;
  - `x-ring-dropdown`: `if (dropdown) decorator = _below<InputDecorator>(focused, 16);`.
- Write a test in `focus_ring_test.dart` for each that fails on an assertion with the rule out.

**R6: the ring's contrast on every fill it can be drawn over.**
- The gap: `contrast_test.dart` checks the ring against some fills, not all of them. Review B's sound list names info-soft, warning-soft and accent-soft, and the highlight's fills.
- The fix: add every fill a ringed control can have to the ring's contrast rows, at 3:1 (WCAG 1.4.11), in Day, Night run and High contrast. If one fails, fix the colour the ring takes there, as on-accent on accent already does.

### Not in this round

The coordinator documents these; don't build them:
- SB-4: the ring drawn over a closing dialog or a floating snack bar. It is kept, because the ring shows where focus is above whatever covers its control.
- Review B's Questions 1 to 3: a device check, a covered page, and 320 px with 200% text.

### Checks and suites

- All the common checks.
- The phone's whole suite: `flock {{LOCK}} sh -c 'cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test'`.
- The new traversal policy touches every screen. Read every failure it causes in tests outside your files, and report each with its cause.
  - Never change w2fix-s's tests.
  - For any other test, you may update it only when the failure is the new reveal alone (a scroll position or a pixel), and say so in your report.
  - A failure that shows a behaviour change is reported, not hidden.

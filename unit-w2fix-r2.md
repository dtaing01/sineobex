## Your unit: w2fix-r2 (level R): Tab's round of a page, its wrap and its order

This is a fix round, not a design unit, and you are the only unit running. Wave 2 (I0-held, the phone's per-change backoff and sync faults; IF-ring, the focus ring) and its first fix round (w2fix-s, w2fix-r) are merged on the landing branch at {{BASE}} and have not reached the PR yet. An independent verification of w2fix-r found that Tab's round of a page still fails at its wrap, and that w2fix-r's reveal made the order a person meets worse. You fix that. The sync side was verified with no finding: leave it alone.

The design's As built paragraphs for wave 2 are not in the tree yet (the coordinator writes them when the wave lands). The reports below say what was built.

### Read first

- The verification's report, in full: {{S}}/p6/verify-w2/verify-r.md. Its findings are V-R1 and V-R2. Its Questions 2, 5 and 6 are cards here too (W3, W2, W4). Its Checked and sound list says what must keep working.
- Its probes, in {{S}}/p6/verify-w2/probes-r/: each `.dart` goes in `apps/mobile/test/design/` (`verify_r_order_test.dart` and `verify_r_onscreen_test.dart` hold helpers the others import), with each case's outputs at 9aaecd9 (`.head.out.txt`; the ring's code there is the same as at your base) and at 477e289 (`.base-477e289.out.txt`, wave 2 before w2fix-r).
  - Copy what you need into your worktree to run it. Turn the cases that show a finding into regression tests in the project's own test files. Don't commit the probe files as they are.
- w2fix-r's report, {{S}}/p6/reports/w2fix-r.md (what R1 built: the root's reading-order traversal group, `_reveal`, and the root's Next, Previous and Directional actions), and IF-ring's, {{S}}/p6/reports/if-ring.md.
- `apps/mobile/lib/design/widgets/focus_ring.dart` in full, and Flutter's own traversal code in this SDK (`/opt/flutter/packages/flutter/lib/src/widgets/focus_traversal.dart`: `_moveFocus`, `_sortAllDescendants`, `TraversalEdgeBehavior`, `findFirstFocus`, `findLastFocus`; `routeTraversalEdgeBehavior` in `navigator.dart`; `ScrollBehavior` in `scroll_configuration.dart`).

Treat the verification's claims as claims to check. Reproduce each finding with its probe before you fix it.

### Your files

- You own:
  - `apps/mobile/lib/design/**`;
  - `apps/mobile/lib/app.dart` and the router, if a fix belongs there;
  - `apps/mobile/lib/features/patients/patients_screen.dart` (W2's Patients order), `apps/mobile/lib/features/patients/flag_sheet.dart` (the conditions chooser, if W2's general fix doesn't settle it, and the risk level dialog for W4, wherever it lives);
  - any other screen file only where a finding on that screen can't be settled at the root, and only for that finding: say which and why in your report;
  - the tests of those files, and `apps/mobile/test/design/**`.
- Never touch `apps/mobile/lib/sync/**`, `apps/mobile/lib/features/sync/**`, `services/**`, `apps/mobile/test/sync/**` or `docs/**`. If a fix needs one of them, stop that card and say so in your report.

### The cards, in this order

**W1 (V-R1): the wrap stays inside the page, on screen, ringed.**
- The fault: at a top-level page's last stop, Flutter's `_moveFocus` takes the route scope's edge behaviour (`TraversalEdgeBehavior.parentScope`), unfocuses, and calls the View scope's `nextFocus()`. That scope sits above `FocusRing`, so Flutter's own reading-order policy picks the stop, among every route's controls, and its own reveal (`Scrollable.ensureVisible`) runs instead of `_reveal`. The stop it lands on can be wholly off screen, with no ring anywhere: V-R1 a, b, c and d (d is the Change flags sheet at 200% text, a sheet on the root navigator), and edit patient's and the note's cases in `onscreen.head.out.txt`.
- The fix: a top-level route's wrap stays inside it and goes through the root's policy and `_reveal`. Tab from its last stop lands on its first stop in its own order, and Shift+Tab from its first on its last.
  - Only a route scope whose parent is above the ring wraps in itself. A page on the shell's navigator has the shell's route scope for its parent, inside the ring: its parentScope edge already runs `_traversal`, and that is how Tab gets from the Patients tab's last control to the bottom bar. Wrapping every scope in itself would leave the bottom bar out of Tab's round.
  - Check what this Flutter version and the router offer (the root navigator's routes as a closed loop through `routeTraversalEdgeBehavior`, if the app can set it; or the edge handled in the root's `_Next` and `_Previous`, as the verification proposes), and say which you used and why.
  - A page whose scroll view builds lazily (`ListView`, `SliverList`) may have disposed its first or last stop. The wrap must still reach the page's true first (last) stop, as a browser's wrap returns to the top of the page: if the stop it would take is not the page's own first (last), bring the page's scroll views to their start (end) so the stop is built, then focus and reveal it. Say whether any screen needs this.
  - Only a Tab or Shift+Tab at an edge does this. A pointer's focus, autofocus on a screen's first build and focus moved by code never scroll the page.
- Tests: V-R1 a, b, c and d as regression cases, the stop wholly on screen with its ring's room and the ring drawn. Tab from the Patients tab's last control still reaches the bottom bar.

**W2 (V-R2, and Question 5): Tab and Shift+Tab reach every stop of a page, each once a round, in an order that holds still.**
- The fault: reading order sorts by where each control is laid out, and a scroll view lays out controls past its visible edge, where they sort among the controls outside it. Now that every stop is revealed, where a scroll view stands decides the order, and rounds close early:
  - New patient: after the wrap, Tab never comes back to the consent radios, the names or Date of birth (V-R2 a);
  - the Patients tab: from Start, Tab never reaches the search box, because rows laid out under the pinned box sort before it (V-R2 b; review B's question 4);
  - the conditions chooser (`AlertDialog(scrollable: true)`, `flag_sheet.dart` ~769): Shift+Tab from the first condition climbs the conditions and wraps to the last, never reaching Cancel or Done (V-R2 c);
  - the Tab-order walks that never return: New patient (Day, Night run, High contrast, 320 px), the encounter screen at 200% text, the sexual and reproductive health note at 200% text and at 320 px, the Patients results (every run), and edit patient (at both commits: older, but the same cause);
  - Question 5: page-end buttons (Create patient, Update and save) interleave with the controls laid out level with them.
- The fix: the verification proposes the general one, the root sorting each scroll view's controls as one unit, placed by the scroll view's own box, so nothing laid out past a scroll view's edge sorts among the controls outside it. A `FocusTraversalGroup` round each scroll view's viewport does that: `_sortAllDescendants` places a group by its own node's box and sorts its members among themselves. Consider doing it once for every scroll view (for example a `ScrollBehavior` the app sets, whose wrapper puts the group round each viewport) rather than screen by screen, and say what you chose and why. Each such group's policy must be the root's (reading order, with `_reveal` as its callback), or a field's Enter-next inside it (`FocusNode.nextFocus` takes the nearest group's policy) goes back to Flutter's `ensureVisible`. Check what it does to text fields (each has a scroll view of its own), Flutter's own routes (a dropdown menu, the date picker), and nested and horizontal scroll views.
  - The Patients tab's pinned search box sits in the same scroll view as the results, so grouping by scroll view won't order it: give the page an order of its own there (the header's controls before the results, for example `FocusTraversalOrder`), and check that TalkBack's reading order (the semantics tree) did not change with it.
- Tests: a Tab-order walk, as `verify_r_order_test.dart` does it, as a regression test over those screens and runs: each walk visits every stop and comes back to its first, with no stop visited twice before it does, and a Shift+Tab walk the same. Plus V-R2 a, b and c, and Create patient and Update and save each met once a round, after the controls above them.

**W3 (Question 2): a modal sheet keeps the focus, whichever navigator it is on.**
- The fault: a modal bottom sheet on the shell's navigator (the Patients tab's Born sheet) lets Tab out to the bottom bar, at both commits: its route scope's parent is the shell's route scope, so its parentScope edge carries on there. A sheet on the root navigator (Change flags) and every dialog keep the focus.
- The fix: a modal route's wrap (a sheet, a dialog, any popup route) stays inside it, as W1's does for a top-level page, wherever its navigator is. Only a page on the shell's navigator carries on into the shell.
- Tests: the Born sheet: Tab from its last stop lands on its first, and Shift+Tab from its first on its last, never on the bottom bar.

**W4 (Question 6): every risk level is chosen by keyboard.**
- The report: in the risk level dialog, arrow down from the chosen radio changes nothing, at both commits (the radio group's own shortcuts).
- Find out first whether a person with a keyboard can reach and choose every risk level (Tab, Shift+Tab and the arrows, from each chosen value, and with none chosen). If one can't be reached or chosen, it is a defect: fix it, in the radio group's own idiom. If every one can (for example, arrow down at the last option only stops), say so and change nothing.
- Tests: if you fix it, each risk level chosen by keyboard from the dialog, in a regression case.

### What must keep working

- Tab's order is reading order everywhere but where these cards change it. Run the verification's Tab-order walk (`verify_r_order_test.dart`) over every screen in the five runs at {{BASE}} and at your head, and diff the two logs. Every change must be one of the cards above; report any other.
- Everything the verification's Checked and sound list names: radio groups (Tab skips the radios not chosen, the arrows move between them), dialogs and sheets keep the focus, the dropdown menu and the date picker, a text field's arrows, the reveal in both directions with the ring's room, every stop that isn't a wrap wholly on screen, the inside ring at a list's ends, and no new work every frame.
- The ring's tests (`focus_ring_test.dart`, `contrast_test.dart`) and every screen's accessibility checks in Day, Night run and High contrast, at 200% text and 320 px.
- w2fix-r's bites ({{S}}/p6/w2fix-r/bites.json) must still bite: the coordinator re-runs them. If you change an anchor one of them takes out, say which, and give its new form.

### Checks and suites

- All the common checks.
- The phone's whole suite: `flock {{LOCK}} sh -c 'cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test'`. One test outside your files, `test/presets/done_when_presets_test.dart` "an admin adds a Labs item…", was fixed on the landing branch (0386cf7): it must pass.
- These changes touch every screen. Read every failure they cause in tests outside your files, and report each with its cause. You may update such a test only when the failure is a change one of the cards makes (the order a Tab meets, the stop a wrap lands on, a scroll position), and say so in your report. A failure that shows any other behaviour change is reported, not hidden.

You verify a fix to the focus ring of Sineobex's phone app before it lands. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview holds made-up patients only. The repository's CLAUDE.md is in your context; its rules that never bend are what you hold the code to.

## What you verify

Phase 6's second wave built one focus ring for the whole phone app, drawn at the root (`apps/mobile/lib/design/widgets/focus_ring.dart`). A first fix round (w2fix-r) made every Tab stop scroll on screen with room for its ring, through a reading-order traversal group at the root and root actions for the Next, Previous and Directional focus intents. An independent verification of that round found two major defects in Tab's round of a page:
- V-R1: the stop Tab or Shift+Tab wraps to at a top-level page's or sheet's end is focused off screen, with no ring, because the wrap leaves the route's scope for the View's, above the root, where Flutter's own policy and reveal run;
- V-R2: rounds that never reach part of a screen: after that wrap, Tab never comes back to the top of New patient or to the Patients tab's search box, and Shift+Tab in the conditions chooser never reaches its buttons, because reading order sorts controls laid out past a scroll view's edge among the controls outside it.
Its questions 2 (a modal sheet on the shell's navigator lets Tab out to the bottom bar), 5 (page-end buttons interleaved with the controls level with them) and 6 (the risk level dialog's radios and the arrow keys) became cards too.

Its report, in full: {{S}}/p6/verify-w2/verify-r.md (findings, questions, and the list of what it checked and found sound). Its probes: {{S}}/p6/verify-w2/probes-r/ (each `.dart` goes in `apps/mobile/test/design/`; `verify_r_order_test.dart` and `verify_r_onscreen_test.dart` hold helpers the others import).

The coordinator sent one fix unit, **w2fix-r2**. Its brief: {{S}}/p6/unit-w2fix-r2.md. Its report: {{S}}/p6/reports/w2fix-r2.md. Its commits: `{{RANGE}}`, now at `{{HEAD}}`, on top of the landing branch at `{{BASE}}`.

Treat the report's claims as claims to check, not facts. The coordinator re-runs every bite the unit lists, and w2fix-r's, by script, separately. Spend your time where a bite can't look:
- a finding the fix doesn't close: run the verification's own probes (V-R1 a, b, c; V-R2 a, b; `onscreen`; the Tab-order walk) against `{{HEAD}}`;
- a new defect the fix brings, above all on a path it touched that its tests don't reach;
- a case that passes for a reason other than its rule;
- a departure from the brief that loses the brief's intent.

## What to check

1. **The wrap.** On every screen the Tab-order walk covers, in the five runs (Day, Night run, High contrast, 200% text, 320 px), and on the Change flags sheet: Tab from the last stop lands on the first, and Shift+Tab from the first lands on the last, each wholly on screen with room for its ring, and ringed (V-R1 a to d). Tab from the Patients tab's last control still reaches the bottom bar. Say which mechanism the unit used, and whether it does what the report claims.
2. **Tab order.** Run the Tab-order walk at `{{BASE}}` (a second worktree of your own, detached there) and at `{{HEAD}}`, Tab and Shift+Tab, and diff the logs. Every change in order must be one the brief's cards call for; any other is a finding. Every walk must visit every stop and come back to its first, edit patient's included (it looped before this wave too), and page-end buttons (Create patient, Update and save) are met once a round, after the controls above them.
3. **The order's mechanism.** If the unit sorts each scroll view's controls as one unit (a group round each viewport, for example through a `ScrollBehavior`), check what that does everywhere a scroll view is: text fields (each has one), nested and horizontal scroll views, Flutter's own routes (a dropdown menu, the date picker), a field's Enter-next inside a group (it must still reveal with the ring's room, not Flutter's `ensureVisible`), and the semantics tree (TalkBack's reading order must not change).
4. **The Patients tab.** Tab from Start reaches the search box. Tab and Shift+Tab through the results, scrolled to the middle, with rows laid out under the pinned search box: no row is skipped, and none is focused out of sight. If the unit gave the page an order of its own, check that TalkBack's reading order did not change with it.
5. **The conditions chooser** (V-R2 c): Shift+Tab from the first condition reaches Done and Cancel; Tab and Shift+Tab rounds visit every condition and both buttons, in Day, at 200% text and at 320 px.
6. **Lazy lists.** A page whose scroll view builds lazily: the wrap reaches the page's true first (last) stop, not the first one still built. Check what the wrap scrolls: only the page's own scroll views, never a horizontal list or a nested scroll view in a way the person would not expect; a page with no scroll view; a page whose list is shorter than the screen.
7. **When nothing must scroll.** A pointer's focus, autofocus on a screen's first build and focus moved by code (a field's next on Enter, a sheet's heading) never scroll the page or wrap.
8. **Routes.** Every dialog and sheet keeps the focus, both ways, on whichever navigator it is: the Born sheet on the shell's navigator no longer lets Tab out to the bottom bar (W3). Flutter's own routes the app uses (a dropdown menu, the date picker): unchanged. A page on the shell's navigator: its edge carries on into the shell, so the bottom bar stays in Tab's round.
9. **Groups.** Radio groups (Tab skips the radios not chosen; the arrows move between them), the risk level dialog (every level reached and chosen by keyboard: W4), a text field's arrows (the caret moves; Tab leaves the field), segmented buttons, chips, and the bottom navigation: unchanged unless a card changed them.
10. **Cost.** No new work every frame; the ring still settles (no endless frames) after a wrap.
11. **Tests outside the unit's files that it changed** (`git diff {{BASE}}..{{HEAD}} -- apps/mobile/test`, outside `test/design/` and the unit's screen tests): the brief allowed a change only when the failure was one the cards make (the order a Tab meets, the stop a wrap lands on, a scroll position). One that hides any other behaviour change is a finding.
12. **Accessibility.** Every screen the commits touched still passes `expectScreenOk` (or its kit's guideline matchers) in Day, Night run and High contrast, at 200% text and at 320 px.

## Where you work

- Make two worktrees of your own: `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/p6-w2-ver-r2 {{HEAD}}` and the same at `{{BASE}}` as `p6-w2-ver-r2-base`. Check each with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`. Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH`. In each worktree run `(cd <worktree>/apps/mobile && flutter pub get --enforce-lockfile)` first.
- Run single test files, or single cases (`flutter test test/<file>.dart --plain-name '<name>'`), one at a time, under `nice -n 10`. The coordinator's bite runs share the machine's 4 cores. Never run a whole suite, the portal's end-to-end tests, `tools/live-sync.sh` or `tools/ci-local.sh`.
- You may write probe tests in your worktrees to show a finding. Never commit, never push. Copy each probe that shows a finding to `{{S}}/p6/verify-r2/probes/` as you go, with its output.
- Remove both worktrees when you are done (`git -C /home/user/sineobex worktree remove --force <path>`), after copying what you need.

## What a finding is

A finding is a defect you can show: V-R1 or V-R2 not closed; a stop focused off screen, unringed, or with its ring cut off; a Tab order that changed other than at the wrap; a loop; a scroll the person didn't ask for; a dialog or sheet the focus leaves; a test that passes without its rule; a screen that fails its accessibility checks; words that mislead.

For each one, give its path and line; the failure, as concrete inputs and the wrong outcome; a probe test that fails on `{{HEAD}}` where you can write one, its file and its output; a severity (blocker: a wrong outcome a person would meet or a rule that never bends; major; minor); and the fix you propose.

Something you suspect but could not show is a question, not a finding. List those apart, with what you tried.

## Report

Write your report to `{{S}}/p6/verify-r2/verify.md` as you go, so a stop leaves it. It holds your findings, your questions, what you checked and found sound (one line each), and the probes' paths. Return the same as structured output.

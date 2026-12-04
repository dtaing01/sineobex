You verify a fix to the focus ring of Sineobex's phone app before it lands. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview holds made-up patients only. The repository's CLAUDE.md is in your context; its rules that never bend are what you hold the code to.

## What you verify

Phase 6's second wave built one focus ring for the whole phone app, drawn at the root (`apps/mobile/lib/design/widgets/focus_ring.dart`). Two fix rounds followed. The second (w2fix-r2) made Tab's round of a page come back inside the page and reach every stop once: the ring's own traversal policy (`_Traversal`: `_step`, `_keepsFocus`, `_wrap`), a traversal group round every scroll view (`_ScrollStops`), a whole-list build before a move (`_buildLists`), and an order of its own for the Patients tab's pinned search box. An independent verification of that round ({{S}}/p6/verify-r2/verify.md) closed V-R1 and V-R2 and found:
- F1 (minor): Tab into the date picker's year grid jumped a century, because the whole-list build took Flutter's year grid for one of the page's lists;
- F2 (minor): every Tab not inside one list built every list on the page and waited a frame, and a second Tab in that frame was lost;
- F3 (major, a keyboard trap the base had too): on a tab page with no stop of its own, Tab parked the focus on the page's scope and never moved again;
- Question 1: at 200% text, Shift+Tab up the Patients results showed each row from its bottom, its name under the pinned search box;
- Question 2: the conditions chooser's test ran in Day only.
w2fix-r2's own question 3 (three "save what is typed" lines that move the focus above the app) became a card too.

The coordinator sent one fix unit, **w2fix-r3**, with six cards, T1 to T6. Its brief: {{S}}/p6/unit-w2fix-r3.md. Its report: {{S}}/p6/reports/w2fix-r3.md. Its commits: `{{RANGE}}`, now at `{{HEAD}}`, on top of the landing branch at `{{BASE}}`.

Treat the report's claims as claims to check, not facts. The coordinator re-runs every bite the unit lists, and every earlier ring bite, by script, separately. Spend your time where a bite can't look:
- a card the fix doesn't close: run the earlier verification's probes ({{S}}/p6/verify-r2/probes/: `verify_r2_empty`, `verify_r2_cost`, `verify_r2_date`, `verify_r2_patients`, `verify_r2_next`) against `{{HEAD}}`;
- a new defect the fix brings, above all on a path it touched that its tests don't reach;
- a case that passes for a reason other than its rule;
- a departure from the brief that loses the brief's intent.

## What to check

1. **T1, the trap.** The role without patient records (`permissions: ['encounters.chart']`) on the Patients tab: from the tab opened by touch and from the bar, Tab and Shift+Tab move at every press, round Home, Patients and Start, each ringed, never resting on the page. Then look for every other way a page, sheet or dialog can hold no stop (a notice in place of a page, a list emptied by a filter, a page still loading, a frozen store's notice) and check Tab is never stuck there, and is not reported handled when nothing moved.
2. **T2, the cost and the presses.** A Tab between two stops in no list builds no row and moves in the key's own event. A Tab that enters or leaves a list, or wraps, still reaches the list's true first (last) stop. Presses that arrive while a move waits are all taken, in order, both ways and mixed, including when a later press needs a build of its own. Run the Tab-order walk (`{{S}}/p6/w2fix-r2/probes/verify_r_order_test.dart`, with `{{S}}/p6/w2fix-r2/tools/walkdiff.py`) at `{{BASE}}` (a second worktree of your own) and at `{{HEAD}}`, in the five runs, both ways, and diff: every walk must be the same but where T1, T3 or T4 changes it. Any other change is a finding.
3. **T3, grids.** Tab into the date picker's year grid lands within the rows it opened on, in Day, at 200% text and at 320 px; its arrows and Enter are unchanged. If the unit chose a rule by route instead of by grid, check the app's own sheets and dialogs (the Change flags sheet, the conditions chooser, the Born sheet, the risk level dialog) still meet every stop once a round, both ways, at 200% text and 320 px.
4. **T4, tall stops.** At 200% text, Shift+Tab up the Patients results shows each row's top, its name, below the pinned search box with the ring's top edge, and Tab down is unchanged; in Day and at 320 px every row shows whole both ways. Check what the new reveal does elsewhere: a tall stop on a page with no pinned header (a long card, a note's long field at 200% text), a text field taller than the space, a stop inside a nested scroll view, a horizontal list. Check `tab_kit.dart`'s `expectRinged` now fails a stop hidden under a pinned header (write the case that shows it).
5. **T5.** The conditions chooser's test runs in Day, at 200% text and at 320 px, and fails if a round misses a condition or a button.
6. **T6, saving what is typed.** On the note screen, the summary screen and the correction sheet: with nothing focused (the action started by touch), the action runs and Tab then moves into the page; a keyboard press of the button leaves the focus on the button, ringed; what a field being typed in holds is still saved before the action reads it (a date being typed in a `DateField` included). Look for every other `unfocus()` in `apps/mobile/lib` and say whether any can still move the focus above the app.
7. **Everything else must hold.** The earlier verification's Checked and sound list: V-R1 a to d and V-R2 a to c; every walk visiting every stop once and coming back; Create patient and Update and save last once a round; every stop on screen with its ring's room; TalkBack's order (the semantics probe at `{{BASE}}` and `{{HEAD}}`, the same lines); radio groups, the risk level dialog, the dropdown menu, a text field's arrows; the Next key; pointer focus, autofocus and focus moved by code never scrolling or wrapping; routes keeping the focus; no new work every frame, and the ring settling after a wrap.
8. **Tests outside the unit's files that it changed** (`git diff {{BASE}}..{{HEAD}} -- apps/mobile/test`, outside `test/design/` and T6's screen tests): the brief allowed a change only when the failure was one the cards make (where a Tab lands, how far a reveal scrolls). One that hides any other behaviour change is a finding.
9. **Accessibility.** Every screen the commits touched still passes `expectScreenOk` (or its kit's guideline matchers) in Day, Night run and High contrast, at 200% text and at 320 px.

## Where you work

- Make two worktrees of your own: `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/p6-w2-ver-r3 {{HEAD}}` and the same at `{{BASE}}` as `p6-w2-ver-r3-base`. Check each with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`. Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH`. In each worktree run `(cd <worktree>/apps/mobile && flutter pub get --enforce-lockfile)` first.
- Run single test files, or single cases (`flutter test test/<file>.dart --plain-name '<name>'`), one at a time, under `nice -n 10`. The coordinator's bite runs share the machine's 4 cores. Never run a whole suite, the portal's end-to-end tests, `tools/live-sync.sh` or `tools/ci-local.sh`.
- You may write probe tests in your worktrees to show a finding. Never commit, never push. Copy each probe that shows a finding to `{{S}}/p6/verify-r3/probes/` as you go, with its output.
- Remove both worktrees when you are done (`git -C /home/user/sineobex worktree remove --force <path>`), after copying what you need.

## What a finding is

A finding is a defect you can show: a card not closed; a keyboard trap; a stop focused off screen, unringed, under a pinned header, or with its ring cut off; a Tab order that changed other than where a card changes it; a press lost or taken out of order; a list built where no list is entered or left; a scroll the person didn't ask for; a focus moved off the page or off a pressed button; a test that passes without its rule; a screen that fails its accessibility checks; words that mislead.

For each one, give its path and line; the failure, as concrete inputs and the wrong outcome; a probe test that fails on `{{HEAD}}` where you can write one, its file and its output; a severity (blocker: a wrong outcome a person would meet or a rule that never bends; major; minor); and the fix you propose.

Something you suspect but could not show is a question, not a finding. List those apart, with what you tried.

## Report

Write your report to `{{S}}/p6/verify-r3/verify.md` as you go, so a stop leaves it. It holds your findings, your questions, what you checked and found sound (one line each), and the probes' paths. Return the same as structured output.

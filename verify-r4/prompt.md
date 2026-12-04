You verify a fix to the focus ring of Sineobex's phone app before it lands. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview holds made-up patients only. The repository's CLAUDE.md is in your context; its rules that never bend are what you hold the code to.

## What you verify

Phase 6's second wave built one focus ring for the whole phone app, drawn at the root (`apps/mobile/lib/design/widgets/focus_ring.dart`). Three fix rounds followed. The third (w2fix-r3, cards T1 to T6) was verified independently ({{S}}/p6/verify-r3/verify.md): its six cards closed, and it found two defects:
- K1 (major): T4's change to the test kit's `_visibleAround` (`apps/mobile/test/design/tab_kit.dart`) skipped every scroll view that is not a `RenderViewportBase`, so `expectRinged` passed a stop a `SingleChildScrollView` cut off (an `AlertDialog(scrollable: true)`'s content: the conditions chooser);
- R1 (major): a refused keyboard press keeps the focus on the summary's Complete or the correction sheet's Save the correction (T6), but the line saying why goes in above the button and pushes it, with its ring, off the screen in four of six runs, and nothing brings it back.
Its question 2: T4's top part for a stop taller than its scroll view's room reached only a `RenderViewportBase`, not a `SingleChildScrollView`.

The coordinator sent one fix unit, **w2fix-r4**, with three cards: K1 (the kit sees every scroll view again), R1 (a rule at the root: while the keyboard is in use, a focused control that stays the same at the same size, and was shown whole with its ring's room, is brought back into sight when what lies above it changes), and Q2 (the top part in any vertical scroll view, and a test for `_listAround`'s axis check). Its brief: {{S}}/p6/unit-w2fix-r4.md; R1's list of what the rule must never do is the heart of it. Its report: {{S}}/p6/reports/w2fix-r4.md. Its commits: `{{RANGE}}`, now at `{{HEAD}}`, on top of w2fix-r3's head at `{{BASE}}`.

Treat the report's claims as claims to check, not facts. The coordinator re-runs every bite the unit lists, and every earlier ring bite, by script, separately. Spend your time where a bite can't look:
- a card the fix doesn't close: run the last verification's probes ({{S}}/p6/verify-r3/probes/: `verify_r3_kit`, `verify_r3_refusal`) against `{{HEAD}}`;
- a new defect R1's rule brings: a scroll no one asked for, a scroll that fights another (Flutter's own, a person's), a frame drawn for nothing, a control brought back that the person had left;
- a case that passes for a reason other than its rule;
- a departure from the brief that loses the brief's intent.

## What to check

1. **K1.** The kit probe fails `expectRinged` for the cut condition at 200% text and at 320 px at `{{HEAD}}`, and the new case in `tab_order_test.dart` fails if the kit skips a `SingleChildScrollView` again (revert the kit's lines in your worktree and run it). A stop under a pinned header still fails it (T4's kit case). List every test file that calls `expectRinged` or `expectTopRinged` and run each at `{{HEAD}}`: all pass, or a failure is a stop shown cut off.
2. **R1, the rule.** The refusal probe passes at `{{HEAD}}` in all six runs, and the sheet's Make the change and Record that it was declined too, at 200% text and 320 px: the focus on the button, `expectRinged`, and the line saying why shown above it as far as it fits. Then other screens where a line goes in above a focused control, without a test of their own: pick at least three from different features (a sign-in or lock screen, New patient or edit patient's save refused, a referral or flag sheet's refusal, the visit screen), press the button from the keyboard so its refusal is said, in Day, at 200% text and at 320 px, and check the button is in sight and ringed. Where a screen loses the focus from the button altogether (a `ListView(children: ...)` building it anew: a later unit's, the sweep), say so as a question with the screen, not a finding of this round.
3. **R1, the nevers.** Try to break each, with probe tests:
   - a person's own scroll: a drag or a fling that takes the focused control off screen, then a line going in above it, then frames: no scroll of the ring's; a scroll by a mouse wheel or a scroll bar the same;
   - a change of focus: pointer focus, autofocus, focus moved by code onto a control off screen: no scroll; Tab's own reveal unchanged (the walks, below);
   - a control whose size changes: a multi-line field typed into until it grows past the bottom: the caret stays in sight, the view is not taken to the field's top;
   - the whole scroll view moving or changing size: the keyboard's inset (`MediaQuery.viewInsets` growing), a page pushed and popped with the focus on a control, a dialog opening and closing: no scroll of the ring's; the phone turning (the size changing) the same, or say what it does;
   - Flutter's own correction: a sliver list whose rows above what it shows change size (built, then a long row above scrolled out of view grows): nothing scrolls but Flutter's correction;
   - an animation above the focused control (a section opening): the view follows without a jump back and forth; a control whose place never settles: frames stop (the `r-guard` case in `focus_ring_test.dart`, and one of your own); no frame drawn when nothing moves (count frames over a quiet second with the keyboard in use);
   - touch use: with the highlight mode on touch (no ring), nothing of R1's runs.
4. **Q2.** A stop taller than an `AlertDialog(scrollable: true)` shows its top both ways, with the ring's top edge; in a list across the screen, a card taller than the list down the screen round it shows its top on Shift+Tab, and the axis check's test fails without the check (revert it in your worktree). A stop that fits is revealed as before (the walks and the Patients rows at 200% text: w2fix-r3's T4 group).
5. **Everything else must hold.** The last verification's Checked and sound list: T1 to T6 as built; V-R1 a to d and V-R2 a to c; every walk visiting every stop once and coming back; Create patient and Update and save last once a round; every stop on screen with its ring's room; TalkBack's order (the semantics probes at `{{BASE}}` and `{{HEAD}}`, the same lines: `{{S}}/p6/w2fix-r2/probes/verify_r_semantics_test.dart` and `{{S}}/p6/verify-r3/work/verify_r3_semantics_test.dart`); radio groups, the risk level dialog, the dropdown menu, a text field's arrows; the Next key; the date picker's year grid; routes keeping the focus. Run the Tab-order walk (`{{S}}/p6/w2fix-r2/probes/verify_r_order_test.dart`, with `{{S}}/p6/w2fix-r2/tools/walkdiff.py`) at `{{BASE}}` (a second worktree of your own) and at `{{HEAD}}`, in the five runs, both ways, and diff: every walk must be the same. Run w2fix-r2's `verify_r_onscreen_test.dart` and `verify_r_onscreen_big_test.dart` at both: where each stop shows must be the same, or each change explained by Q2.
6. **Tests outside the unit's files that it changed** (`git diff {{BASE}}..{{HEAD}} -- apps/mobile/test`, outside `test/design/` and the two encounters test files' new cases): the brief allowed a change only when the failure was one R1 makes (a scroll that now keeps a focused control in sight). One that hides any other behaviour change is a finding.
7. **Accessibility.** Every screen the commits touched still passes `expectScreenOk` (or its kit's guideline matchers) in Day, Night run and High contrast, at 200% text and at 320 px.

## Where you work

- Make two worktrees of your own: `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/p6-w2-ver-r4 {{HEAD}}` and the same at `{{BASE}}` as `p6-w2-ver-r4-base`. Check each with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`. Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH`. In each worktree run `(cd <worktree>/apps/mobile && flutter pub get --enforce-lockfile)` first.
- Run single test files, or single cases (`flutter test test/<file>.dart --plain-name '<name>'`), one at a time, under `nice -n 10`. The machine's 4 cores are shared. Never run a whole suite, the portal's end-to-end tests, `tools/live-sync.sh` or `tools/ci-local.sh`.
- You may write probe tests in your worktrees to show a finding. Never commit, never push. Copy each probe that shows a finding to `{{S}}/p6/verify-r4/probes/` as you go, with its output.
- Remove both worktrees when you are done (`git -C /home/user/sineobex worktree remove --force <path>`), after copying what you need.

## What a finding is

A finding is a defect you can show: a card not closed; a focused control left out of sight, unringed, under a pinned header, or with its ring cut off; a scroll the person didn't ask for; a scroll that fights Flutter's or the person's; a frame drawn when nothing moves; a Tab order that changed; a press lost; a focus moved off the page or off a pressed button; a test that passes without its rule; a screen that fails its accessibility checks; words that mislead.

For each one, give its path and line; the failure, as concrete inputs and the wrong outcome; a probe test that fails on `{{HEAD}}` where you can write one, its file and its output; a severity (blocker: a wrong outcome a person would meet or a rule that never bends; major; minor); and the fix you propose.

Something you suspect but could not show is a question, not a finding. List those apart, with what you tried.

## Report

Write your report to `{{S}}/p6/verify-r4/verify.md` as you go, so a stop leaves it. It holds your findings, your questions, what you checked and found sound (one line each), and the probes' paths. Return the same as structured output.

You verify a fix to the focus ring of Sineobex's phone app before it lands. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview holds made-up patients only. The repository's CLAUDE.md is in your context; its rules that never bend are what you hold the code to.

## What you verify

Phase 6's second wave built one focus ring for the whole phone app, drawn at the root (`apps/mobile/lib/design/widgets/focus_ring.dart`). Four fix rounds followed. The fourth (w2fix-r4) added R1: a control the keyboard is on is brought back in sight when a line goes in above it (`_RenderRing._keep`). Its independent verification ({{S}}/p6/verify-r4/verify.md) found four defects in R1:
- V4-1 (major): the correction sheet left its focused button off the screen at 110% to 120% text, where the sheet grows in the same frame as the line pushes the button;
- V4-2 (minor): R1's jump ended a person's drag held still;
- V4-3 (minor): R1's jump cut short the note form's own glide to a section opened from the keyboard;
- V4-4 (minor): R1 followed only the first frame of a change above the control.

Its question 1 asked about a control the focus comes back to when a route closes, with lines added above it meanwhile.

The coordinator sent one fix unit, **w2fix-r5**, with cards V4-1, V4-2 with V4-3, V4-4 and Q1, built as one rule. Its brief: {{S}}/p6/unit-w2fix-r5.md. Its section "The rule this round leaves" is what you hold the code to. Its report: {{S}}/p6/reports/w2fix-r5.md. Its commits: `{{RANGE}}`, now at `{{HEAD}}`, on top of w2fix-r4's head at `{{BASE}}`.

Treat the report's claims as claims to check, not facts. The coordinator re-runs every bite the unit lists, and every earlier ring bite, by script, separately. Spend your time where a bite can't look:
- a card the fix doesn't close;
- a new defect the new parts bring: the bring-back put off to the next frame, the run of bring-backs and its one-way stop, the leading offset in place of the view's rect, the place parked across a route;
- a case that passes for a reason other than its rule;
- a departure from the brief that loses its intent.

## What to check

1. **Each card closes.** Run the last verification's probes at `{{HEAD}}`:
   - in {{S}}/p6/verify-r4/probes/: `verify_r4_fights_test.dart`, `verify_r4_follow_test.dart`, `verify_r4_nevers_test.dart`, `verify_r4_fields_test.dart`, `verify_r4_note_reveal_test.dart`;
   - in {{S}}/p6/verify-r4/work/: `verify_r4_sheet_grows_test.dart`, `verify_r4_sheet_scales_test.dart`, `verify_r4_summary_scales_test.dart`, `verify_r4_twoframes_test.dart`.

   Each `.dart` goes in `apps/mobile/test/design/` and imports `tab_kit.dart`. Every case that showed a finding passes. The two scale probes print no NOT RINGED WHOLE line at any size, Day at 100% to 200% text and 320 px at 85% to 130%. Nevers H is brought back. Every other "never" gives what it gave at `{{BASE}}` (the probes' `-head.log` files).

   Then show that the unit's new tests fail without their rule: put the base's ring file under the head's tests in your worktree and run the new cases.
2. **The bring-back put off to the next frame.** Try to break it with probe tests:
   - a frame of its own when nothing moves: count frames over a quiet second with the keyboard in use, before and after a bring-back;
   - between the look and the next frame, each of these, with no throw and no scroll:
     - the control loses the focus;
     - the control leaves the tree;
     - its scroll view is disposed, as when a page is replaced;
     - the ring itself leaves the tree, as when the app's root is rebuilt on a sign-out;
   - two looks before the next frame: one bring-back, not two;
   - the app's own instant reveal in the same frame (`intake_screen.dart`'s and `patient_widgets.dart`'s `ensureVisible` without a duration): the app's place stands;
   - the note form's glide at 100% text, 200% text and 320 px: never a step larger than the glide's own, never back.
3. **A person's scroll.** Each of these, then lines going in above the focused control, then the person's next move: a drag held still, a fling, a scroll bar's thumb, a trackpad pan, a wheel.
   - The person's scroll goes on as they move.
   - Nothing is brought back after they let go.
   - A pointer pressed on the list and held without moving (a hold, not yet a drag), then lines, then the drag: the drag still moves the list.
4. **The leading offset.** Each of these, with what the ring does:
   - lines above, in the same frame as the keyboard's inset grows;
   - a sheet growing because of a line below the control (nothing to bring back);
   - the phone turning;
   - a stop taller than its view (its top part, as Tab shows it);
   - a pinned header;
   - a list inside another scroll view;
   - the correction sheet's three buttons at every size the scale probes cover.
5. **The run.** A line in, then one out in the next frame (pushed one way, then the other): what happens, and could a person meet it on a screen? A control that never settles: the ring stops asking for frames (the restless case, and one of your own).
6. **Q1, the parked place.** Each of these:
   - a dialog, a sheet and a page, each closing onto the control with lines added above it: the control is brought back, ringed whole;
   - nothing changed while the route was open: nothing scrolls;
   - the person moving the focus to another control in the page after the route closes, then lines: nothing;
   - a route that closes with its focus going to another control;
   - two routes stacked and closed one by one;
   - a route closed by a touch: nothing kept;
   - the control scrolled away from by the person before the route opened: nothing brought back;
   - a route pushed by code with no key pressed.

   The unit lists the app's screens whose route adds a line above the control that opened it: check one of them, if the focus survives there today.
7. **Everything else must hold.** Run the Tab-order walk (`{{S}}/p6/w2fix-r2/probes/verify_r_order_test.dart`, with `{{S}}/p6/w2fix-r2/tools/walkdiff.py`) at `{{BASE}}` (a second worktree of your own) and at `{{HEAD}}`, in the five runs, both ways, and diff: every walk must be the same. Do the same for:
   - the two semantics probes, `{{S}}/p6/w2fix-r2/probes/verify_r_semantics_test.dart` and `{{S}}/p6/verify-r3/work/verify_r3_semantics_test.dart`: the same lines;
   - `verify_r_onscreen_test.dart` and `verify_r_onscreen_big_test.dart`: where each stop shows, the same.

   Run every test file that calls `expectRinged`, `expectTopRinged` or `expectWhole` at `{{HEAD}}`. `correction_sheet_test.dart`, `summary_screen_test.dart` and `note_screen_test.dart` pass whole, their `expectScreenOk` in Day, Night run and High contrast, at 200% text and 320 px.
8. **Tests outside the unit's files that it changed** (`git diff {{BASE}}..{{HEAD}} -- apps/mobile/test`, outside `test/design/` and the three encounters files' new cases and one reworded comment). The brief allowed a change only when the failure was one this round makes: a scroll that now keeps a focused control in sight. One that hides any other change of behaviour is a finding.

## Where you work

- Make two worktrees of your own:
  - `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/p6-w2-ver-r5 {{HEAD}}`;
  - the same at `{{BASE}}` as `p6-w2-ver-r5-base`.

  Check each with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`. Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH`. In each worktree run `(cd <worktree>/apps/mobile && flutter pub get --enforce-lockfile)` first.
- Run single test files, or single cases (`flutter test test/<file>.dart --plain-name '<name>'`), one at a time, under `nice -n 10`. The machine's 4 cores are shared with another agent. Never run a whole suite, the portal's end-to-end tests, `tools/live-sync.sh` or `tools/ci-local.sh`.
- You may write probe tests in your worktrees to show a finding. Never commit, never push. Copy each probe that shows a finding to `{{S}}/p6/verify-r5/probes/` as you go, with its output.
- Remove both worktrees when you are done (`git -C /home/user/sineobex worktree remove --force <path>`), after copying what you need.

## What a finding is

A finding is a defect you can show, with a path a person can reach. That means one of:
- a screen of this app and what a person does on it;
- a "never" of the rule broken (its brief's list, and R1's in {{S}}/p6/unit-w2fix-r4.md);
- a claim the code's comments, the tests' names or the report make that is false.

What it can look like:
- a card not closed;
- a focused control left out of sight, unringed, under a pinned header, or with its ring cut off;
- a scroll the person didn't ask for, or one that fights Flutter's or the person's;
- a frame drawn when nothing moves;
- a throw;
- a Tab order that changed;
- a press lost;
- a test that passes without its rule;
- a screen that fails its accessibility checks;
- words that mislead.

An edge that needs a page no screen has, and breaks no "never", is a **limit**, not a finding. List limits apart, each with its probe, for the documents.

For each finding, give:
- its path and line;
- the failure, as concrete inputs and the wrong outcome;
- a probe test that fails on `{{HEAD}}` where you can write one, its file and its output;
- a severity: blocker (a wrong outcome a person would meet, or a rule that never bends), major or minor;
- the fix you propose. Where you try it in your worktree, say what it passes.

Something you suspect but could not show is a question, not a finding. List those apart, with what you tried.

## Report

Write your report to `{{S}}/p6/verify-r5/verify.md` as you go, so a stop leaves it. It holds:
- your findings;
- your limits;
- your questions;
- what you checked and found sound, one line each;
- the probes' paths.

Return the same as structured output, the limits among the questions, each starting "Limit:".

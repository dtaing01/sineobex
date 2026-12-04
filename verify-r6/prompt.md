You verify a fix to the focus ring of Sineobex's phone app before it lands. Sineobex is offline-first charting for street medicine teams. It is HIPAA-regulated, and the preview holds made-up patients only. The repository's CLAUDE.md is in your context; its rules that never bend are what you hold the code to.

## What you verify

Phase 6's second wave built one focus ring for the whole phone app, drawn at the root (`apps/mobile/lib/design/widgets/focus_ring.dart`). It owns Tab's order (`_Traversal`) and R1, which brings a focused control back in sight when a line goes in above it (`_RenderRing._keep`). Five fix rounds followed. The fifth round's independent verification ({{S}}/p6/verify-r5/verify.md) found:
- F4 (blocker, older than the fifth round): on the patient chart at 320 px or 200% text, every Tab and Shift+Tab after the first stop threw, and the focus stayed on Change flags: a keyboard trap on the app's main screen. The timeline's filter chips, in a row the list keeps alive outside what it lays out, were never laid out, and Tab's sort read their rects;
- F1 (minor): R1's look threw for a focused control its list keeps but no longer lays out, and the app sent a crash report;
- F2 (minor): a false comment about a control a pinned header holds, which the fifth round stopped bringing back;
- F3 (minor): a run of bring-backs had no end;
- F5 (minor): a parked place's away route didn't follow a route that replaced it.

It also asked about the arrow keys in F4's state (question 2) and a longer chart at the phone's default size (question 3).

The coordinator sent one fix unit, **w2fix-r6**. Its brief: {{S}}/p6/unit-w2fix-r6.md. Its section "The rule this round leaves" is what you hold the code to. Its report: {{S}}/p6/reports/w2fix-r6.md. Its commits: `{{RANGE}}`, now at `{{HEAD}}`, on top of w2fix-r5's head at `{{BASE}}`.

Treat the report's claims as claims to check, not facts. The coordinator re-runs every bite the unit lists, and every earlier ring bite, by script, separately. Spend your time where a bite can't look:
- a card the fix doesn't close;
- a new defect the new parts bring: the helper that decides a control's place, controls left out of Tab's sort, the arrow keys, the run's bound, the away route that follows;
- a case that passes for a reason other than its rule;
- a screen still missing from the round tests;
- a departure from the brief that loses its intent.

## What to check

1. **Each card closes.** Run the fifth verification's probes at `{{HEAD}}`, from {{S}}/p6/verify-r5/src/ (each `.dart` goes in `apps/mobile/test/design/` and imports `tab_kit.dart`):
   - F4: `verify_r5_charttab_test.dart`, `verify_r5_chartwalk_test.dart` and `verify_r5_chart320_test.dart`. The chart's 40 presses raise no error at any size and meet the same stops at every size, as the chart opens and after a scroll through. Tab from Change flags goes to Encounter, and Shift+Tab back;
   - F1: `verify_r5_turnthrow_test.dart` and `verify_r5_turnscreens_test.dart`: no error;
   - F3: `verify_r5_run_test.dart` R3: the frames stop;
   - F5: `verify_r5_q1_test.dart` Q1J: nothing scrolls;
   - F2: `verify_r5_lead_test.dart` L5c: what the unit's comment and limit say.

   Then show that the unit's new tests fail without their rule: put the base's ring file under the head's tests in your worktree and run the new cases.
2. **The helper that decides a control's place.** Try to break it with probe tests. In each case below, press Tab, Shift+Tab and each arrow key, and let R1 look. Look for a throw, a trap (the focus stays put while a stop with a place lies ahead), a stop skipped, a stop met twice, or a ring drawn where nothing shows:
   - a row kept alive by its focus (a text field's row scrolled away);
   - a row that keeps itself alive (the chart's timeline);
   - a kept row built anew while kept, and one laid out once and then left behind;
   - a row past the list's cache room;
   - the tab shell's other tabs, an `Offstage` child, and a route below the top one;
   - a grid, and a list under a pinned header;
   - the focused control itself losing its place: the person scrolls the chart to its end with the keyboard on a timeline chip. Where does Tab go, and is that the right stop?

   Also: when `_buildLists` widens a list to a kept row, its controls come in, in reading order, and the round is still whole.
3. **Every screen's round.** The unit lists every screen a person reaches by keyboard and adds each one the round tests missed. Check its list against the app's router and the sheets and dialogs the screens open, and name any screen it left out. Walk one screen it added at 320 px and at 200% text by hand with a probe, both ways. For one screen it says the kit can't open, check the reason.
4. **The run's bound.** Each of these:
   - R3 stops, and the ring stops asking for frames;
   - the 300 ms section growing in is still followed to the end, ringed whole;
   - verify-r4's follow cases ({{S}}/p6/verify-r4/probes/verify_r4_follow_test.dart) still pass;
   - a growth over 600 ms, and the same at 120 Hz if the bound is a count of frames: is a real growth cut short? Could a person meet it on a screen?
5. **The away route.** Each of these:
   - Q1J;
   - the second dialog then closing onto the control with lines added: brought back, ringed whole;
   - a page replaced by a page, then popped onto the control;
   - two replacements in a row;
   - the fifth round's question 1 cases (`verify_r5_q1_test.dart`): each gives what it gave at `{{BASE}}`, but Q1J.
6. **The pinned header.** The comment says what the code does; the limit's case holds it. If the unit brought the base's behaviour back, try a header pinned and not pinned, and content above it growing and shrinking.
7. **Everything else must hold.** Run the Tab-order walk (`{{S}}/p6/w2fix-r2/probes/verify_r_order_test.dart`, with `{{S}}/p6/w2fix-r2/tools/walkdiff.py`) at `{{BASE}}` (a second worktree of your own) and at `{{HEAD}}`, in the five runs, both ways, and diff: every walk must be the same. Do the same for:
   - the two semantics probes, `{{S}}/p6/w2fix-r2/probes/verify_r_semantics_test.dart` and `{{S}}/p6/verify-r3/work/verify_r3_semantics_test.dart`: the same lines;
   - `verify_r_onscreen_test.dart` and `verify_r_onscreen_big_test.dart`: where each stop shows, the same;
   - the fifth verification's probes for what it found sound: `verify_r5_defer_test.dart` (frames, the look and the next frame), `verify_r5_scroll_test.dart` (a person's scroll), `verify_r5_reveal_test.dart` (the app's own reveal), `verify_r5_sheet3_test.dart`, `verify_r5_flags_test.dart` and `verify_r5_lead_test.dart`. Each gives what it gave at `{{BASE}}`, or the change a card asks for.

   Run every test file that calls `expectRinged`, `expectTopRinged` or `expectWhole` at `{{HEAD}}`. `tab_order_test.dart`, `patient_screen_test.dart`, `correction_sheet_test.dart`, `summary_screen_test.dart` and `note_screen_test.dart` pass whole, their `expectScreenOk` in Day, Night run and High contrast, at 200% text and 320 px.
8. **Tests outside the unit's files that it changed** (`git diff {{BASE}}..{{HEAD}} -- apps/mobile/test`, outside `test/design/` and the new cases the brief allows in three files). The brief allowed new cases only. Any changed line of an existing case is a finding.

## Where you work

- Make two worktrees of your own:
  - `git -C /home/user/sineobex worktree add --detach /home/user/sineobex/.claude/worktrees/p6-w2-ver-r6 {{HEAD}}`;
  - the same at `{{BASE}}` as `p6-w2-ver-r6-base`.

  Check each with `git -C <worktree> status --short` (it must print nothing) and `log --oneline -1`. Never write in /home/user/sineobex or in any other worktree. Never `cd` outside a subshell.
- Every shell: `export PATH=/opt/flutter/bin:/opt/bin:$PATH`. In each worktree run `(cd <worktree>/apps/mobile && flutter pub get --enforce-lockfile)` first.
- Run single test files, or single cases (`flutter test test/<file>.dart --plain-name '<name>'`), one at a time, under `nice -n 10`. The machine's 4 cores are shared with another agent. Never run a whole suite, the portal's end-to-end tests, `tools/live-sync.sh` or `tools/ci-local.sh`.
- You may write probe tests in your worktrees to show a finding. Never commit, never push. Copy each probe that shows a finding to `{{S}}/p6/verify-r6/probes/` as you go, with its output; put other logs in `{{S}}/p6/verify-r6/work/`.
- Remove both worktrees when you are done (`git -C /home/user/sineobex worktree remove --force <path>`), after copying what you need.

## What a finding is

A finding is a defect you can show, with a path a person can reach. That means one of:
- a screen of this app and what a person does on it;
- a "never" of the rule broken (this brief's rule, R1's list in {{S}}/p6/unit-w2fix-r4.md, and the fifth round's in {{S}}/p6/unit-w2fix-r5.md);
- a claim the code's comments, the tests' names or the report make that is false.

What it can look like:
- a card not closed;
- a throw, or a key press that does nothing while a stop lies ahead;
- a stop skipped, met twice or out of reading order;
- a focused control left out of sight, unringed, or with its ring cut off;
- a scroll the person didn't ask for, or one that fights Flutter's or the person's;
- a frame drawn when nothing moves;
- a Tab order that changed on a screen the walks cover;
- a test that passes without its rule;
- a screen that fails its accessibility checks;
- words that mislead.

An edge that needs a page no screen has, and breaks no "never", is a **limit**, not a finding. List limits apart, each with its probe, for the documents.

For each finding, give:
- its path and line;
- the failure, as concrete inputs and the wrong outcome;
- a probe test that fails on `{{HEAD}}` where you can write one, its file and its output;
- a severity: blocker (a wrong outcome a person would meet, or a rule that never bends), major or minor;
- whether it is new in this round or older (run the probe at `{{BASE}}` too);
- the fix you propose. Where you try it in your worktree, say what it passes.

Something you suspect but could not show is a question, not a finding. List those apart, with what you tried.

## Report

Write your report to `{{S}}/p6/verify-r6/verify.md` as you go, so a stop leaves it. It holds:
- your findings;
- your limits;
- your questions;
- what you checked and found sound, one line each;
- the probes' paths.

Return the same as structured output, the limits among the questions, each starting "Limit:".

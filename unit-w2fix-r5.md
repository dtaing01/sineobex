## Your unit: w2fix-r5 (level R): the focused control stays in sight at every size, and through what moves it

This is a fix round, not a design unit. It is the only ring unit; I1a builds beside you on files you never touch (the database, the packages, the presets). Wave 2 (I0-held and IF-ring) and four ring rounds are at {{BASE}}, the head of the fourth (w2fix-r4: K1, R1, Q2). They have not reached the PR yet.

The fourth round's R1 keeps a focused control in sight when a line goes in above it (`_RenderRing._keep` in `apps/mobile/lib/design/widgets/focus_ring.dart`). Its independent verification found four defects in that rule: one major, three minor. It also asked a question this round settles. You fix all five. Nothing else changes: K1 and Q2 are verified and closed.

### Read first

- The verification, in full: {{S}}/p6/verify-r4/verify.md. Its findings V4-1 to V4-4 are your first four cards; its question 1 is card Q1. Its "Checked and sound" list says what must keep working.
- Its probes and their outputs at w2fix-r4's head (`*-head.log`) and base (`*-base.log`). Each `.dart` goes in `apps/mobile/test/design/` and imports `tab_kit.dart`:
  - in {{S}}/p6/verify-r4/probes/: `verify_r4_fights_test.dart` (V4-2a, V4-2b, V4-3), `verify_r4_follow_test.dart` (V4-4), `verify_r4_nevers_test.dart` (every "never", and H, the question), `verify_r4_fields_test.dart`, `verify_r4_note_reveal_test.dart`;
  - in {{S}}/p6/verify-r4/work/: `verify_r4_sheet_grows_test.dart` (V4-1, 4 cases), `verify_r4_sheet_scales_test.dart` and `verify_r4_summary_scales_test.dart` (every text size), `verify_r4_screens_test.dart`, `verify_r4_twoframes_test.dart`.

  Turn the cases that show a defect into regression tests in the project's own test files. Don't commit the probe files as they are.
- The verifier's three tried fixes: `probes/v4-1-fix-try.diff`, `probes/v4-23-fix-try.diff` and `probes/v4-4-fix-try.diff`, with their logs (`fix-try-*`, `fix23-try-*`, `fix44-try-*`). Each was tried alone on w2fix-r4's head, never with the others. They are starting points, not answers: you make them one rule.
- w2fix-r4's report, {{S}}/p6/reports/w2fix-r4.md: what R1 is, each "never" with its condition, case and bite, and its limits.
- `focus_ring.dart` from `_show` to `_keep` (`_show`, `_boxOf`, `_roomOf`, `_listAround`, `_drawnIn`, `_Place`, `_placeOf`, `_RenderRing._watch`, `_keep`, `_tell`, `_misses`).
- Flutter's own code in this SDK (`/opt/flutter/packages/flutter/lib/src/`) for what you have to tell apart:
  - `ScrollPosition.isScrollingNotifier`, `DragScrollActivity` and `HoldScrollActivity` (which of them is "scrolling"), `ScrollPosition.jumpTo` and `goIdle` (what a jump does to a drag under way);
  - `SchedulerBinding.scheduleFrameCallback`, and the order of a frame's transient, persistent and post-frame callbacks;
  - `RenderAbstractViewport.getOffsetToReveal` (what alignment 0 depends on, and what it does not);
  - how a route closing gives the focus back (`ModalRoute`, `_ModalScopeState`, `FocusScopeNode`'s focused child; `widgets/routes.dart`, `widgets/focus_manager.dart`).

Treat the verification's claims as claims to check. Reproduce each defect with its probe at {{BASE}} before you fix it.

### Your files

- You own `apps/mobile/lib/design/widgets/focus_ring.dart` and `apps/mobile/test/design/**`.
- For tests only, you may add new cases in:
  - `apps/mobile/test/features/encounters/correction_sheet_test.dart` (V4-1);
  - `apps/mobile/test/features/encounters/note_screen_test.dart` (V4-3);
  - `apps/mobile/test/features/encounters/summary_screen_test.dart`. There you may also reword the one stale comment at line 556 of the case "Complete pressed from the keyboard: it says why, and the focus stays on it, ringed" ("here partly below the screen": R1 brings Complete back whole now). Change no other line of an existing case.
- Never touch `apps/mobile/lib/features/**` (no screen file: if a card can't be settled at the root, stop that card and say so), `apps/mobile/lib/sync/**`, `apps/mobile/test/sync/**`, `services/**` or `docs/**`. Never touch I1a's files either: `apps/mobile/lib/presets/**`, `apps/mobile/test/presets/**`, `db/**`, `packages/**`.

### The rule this round leaves

Build these five cards as one rule, not five patches. When you are done, `_keep`'s doc comment says the rule below, and each condition has a case and a bite.

A control the keyboard is on is brought back in sight, as Tab shows one (`_show`), when all of these hold between the last look that found it whole and this one:
- It kept the focus, or got it back when a route above closed (Q1).
- It is in the same scroll view, and that view:
  - has not scrolled (the same pixels);
  - is not scrolling: no drag, held or moving; no fling; no animation (V4-2);
  - is the same width.
- The control is the same size.
- Its own place in the view's content moved: what lies above it grew or shrank (V4-1).

The bring-back happens at the start of the next frame, after this frame's other callbacks. There it is dropped if the control lost the focus or left the tree, the ring left the tree, or the scroll view scrolled or began to scroll (V4-3).

After a bring-back, the place kept is where it left the control: whole. A later look that finds it pushed the same way again brings it back again. A control pushed back the other way is not chased: the run ends. A look that finds it whole, or a new focus, also ends the run (V4-4).

### The cards, in this order

**V4-1 (major): the control's own place in its view tells a line above it from the view moving.**
- The fault (verify.md, V4-1): `_keep` asks the scroll view to be at the same rect on the screen. The correction sheet's list is a `shrinkWrap` list in a modal sheet, just short of the sheet's full height at 110% to 120% text. There the line saying why grows the sheet and pushes the button down inside it in the same frame. The view's rect changed, so nothing is brought back, and the button is left off the screen:
  - Save the correction at 115% and 120%;
  - Record that it was declined at 110% and 115%, and Make the change at 115%, with "The patient asked for this change" on.
- The fix: replace the rect condition with the control's leading offset in its view's content, `list.getOffsetToReveal(box, 0, rect: room).offset`. Show from Flutter's code that alignment 0 doesn't depend on the view's size or place. That offset moves when something above the control grows or shrinks. A keyboard's inset, a page's transition, a dialog's entrance and a sheet growing to hold more don't move it. Keep a width condition: the phone turning reflows the content, and the whole view changing that way is not a line above. Keep the pixels, node, list, size and was-whole conditions.
- Tests:
  - `correction_sheet_test.dart`'s R1 group: the five failing cases above. Add a sweep of Save the correction in Day from 100% to 200% text in 5% steps, and at 320 px from 85% to 130%, one case per size: each refused from the keyboard, the focus on the button, `expectRinged`, and `expectWhole` for the line as far as it fits.
  - `focus_ring_test.dart`'s R1 group:
    - a shrink-wrapped list in a modal sheet a line's height short of full, the focused button its last row: a line going in brings it back;
    - the view getting narrower (the phone turning) scrolls nothing of the ring's.
  - Keep the keyboard-opening and the page-pushed-and-popped cases passing.
- Bites:
  - the leading offset condition taken out: the keyboard-opening case fails. This is `r1-same-place` re-pointed; say so.
  - the width condition taken out: the turning case fails, or say why no case can make it bite alone.

**V4-2 with V4-3 (minor, minor): the bring-back waits for the frame's other callbacks, and never ends a person's scroll.**
- V4-2 (verify.md): the only sign of a person's scroll is the pixels changing between two looks. A drag held still changes none: a scroll bar's thumb held, or a trackpad pan held. `_show`'s jump (`jumpTo`, then `goIdle`) ends the person's `DragScrollActivity`, and their drag stops moving the list until they let go.
- V4-3 (verify.md): the ring's look runs in a post-frame callback armed a frame earlier, so it runs before the app's own post-frame callbacks in the same frame. The note form opens a section from the keyboard and glides its header into view in a 200 ms `Scrollable.ensureVisible` from a post-frame callback (`note_form.dart`, `_reveal`). At 200% text the ring jumps 610 px first; the glide then starts from there, and the header creeps 4 px back.
- The fix, one change for both:
  - no bring-back while the scroll view is scrolling (`isScrollingNotifier`);
  - the bring-back is done at the next frame's start (`scheduleFrameCallback`), and dropped there as "The rule this round leaves" says.

  Find out which activity a pointer pressed and held without moving is (a hold, not yet a drag), and whether a jump during it costs the person anything. Say what you found. The place kept while the person scrolls is the cut one, so nothing is brought back after they let go either. Ask for no frame beyond the one a bring-back needs.
- Tests, in `focus_ring_test.dart`'s R1 group:
  - a scroll bar's thumb (a `Scrollbar` the mouse drags) taken and held, lines going in, the thumb moved: the list follows the thumb;
  - the same with a trackpad pan held;
  - a section opening above a focused header from the keyboard, with the app's own 200 ms glide from a post-frame callback: no step from one frame to the next larger than the glide's own largest, never back, and the header whole and ringed at the end;
  - the app's instant reveal in the same frame wins: where it leaves the list is where the list stays.

  In `note_screen_test.dart`, at 200% text: "History of present illness" opened from the keyboard glides, with no step over 200 px, and ends whole and ringed.

  The restless case ("a control in a scroll view whose place never settles does not keep the app drawing frames") may no longer see a bring-back while it moves: the verifier found its `_Jumpy` home again by the next frame's start. Reword its first check to what the rule promises. Keep its frame check; `r1-guard` must still bite.
- Bites:
  - the scrolling check taken out: the thumb, pan and glide cases fail;
  - the deferral taken out (the bring-back done at once in the look): the glide cases fail.

**V4-4 (minor): a change in the next frame, or one over several frames, is followed.**
- The fault (verify.md, V4-4): `_keep` keeps the place it found, the cut one, before its own jump. Every look after then returns while the control stays cut:
  - one line, then a second in the next frame, leaves the control 8 px on the screen;
  - three lines, then six, leave it wholly off;
  - an `AnimatedSize` growing 240 px over 300 ms above it leaves it off after one bring-back.
- The fix: after a bring-back, keep the place it leaves, whole, at the offset it scrolled to (with V4-3, where the deferred jump leaves it). Bring-backs in a run go one way; a control pushed back the other way is not chased.
- Tests, in `focus_ring_test.dart`'s R1 group: the follow probe's three cases, each ending ringed whole, the growth followed frame by frame. The restless case still stops asking for frames.
- Bites:
  - the kept place after a bring-back taken out (the cut place kept): the follow cases fail;
  - the one-way rule taken out: the restless case fails, or say which case does.

**Q1 (the verification's question 1): the control the focus comes back to when a route closes.**
- The gap (verify.md, question 1; `verify_r4_nevers_test.dart` H): the keyboard is on row 15. Enter opens a dialog; its button closes it, and three lines go in above row 15 in the same frame. The route gives the focus back to row 15, pushed to 924–972 on an 844 px screen, and nothing brings it back. R1 sees a new focus, the dialog's button. The app will meet this once the focus-keeping sweep keys its lists (IF-keep, next wave): a sheet or a page whose result adds a row above the button that opened it. Add problem, a flag, a referral and a correction are the likely ones.
- The fix: when the focus leaves a control for a route above (a dialog, a sheet, a page) and comes back to that same control when the route closes, the place kept as the focus left it stands as "the last look". The same conditions then hold.

  The parked place is forgotten when:
  - the focus moves to any other control in the control's own route;
  - the control leaves the tree;
  - the keyboard is put down.

  Nothing else changes for focus moved by code or by a touch: a control that never had the focus, or that the focus reaches from another control in its own route, is never scrolled for. Find a way to tell "came back when the route above closed" that Flutter gives you, and say what it is.
- Tests, in `focus_ring_test.dart`'s R1 group:
  - a dialog, and a page, each closing onto row 15 with lines added above it: brought back, ringed whole;
  - a dialog opened and closed with nothing changed scrolls nothing;
  - after the route closes, Tab to another control, then lines going in above row 15: nothing;
  - two routes stacked and closed one by one;
  - the route closed by a touch: nothing kept, nothing scrolled.

  The existing "a page pushed over the list and popped scrolls nothing of the ring’s" holds.
- Bite: the parked place taken out (a returning focus is a new focus again): the dialog and page cases fail.
- Find out which of the app's screens open a route whose result adds a line above the control that opened it, today or once that control keeps its element. List them in your report for IF-keep. IF-keep writes their tests, not you: you touch no screen.

### What must keep working

- Everything the verification's "Checked and sound" list names: every walk visiting every stop once and back, both ways, in the five runs; every stop on screen with its ring's room; TalkBack's order; and every "never" R1 keeps (a wheel, a drag, a scroll bar let go, focus by code, autofocus, a field growing, the keyboard's inset, a page pushed and popped, Flutter's own correction, no frame when nothing moves, touch).
- Run the Tab-order walk (`{{S}}/p6/w2fix-r2/probes/verify_r_order_test.dart`, with `{{S}}/p6/w2fix-r2/tools/walkdiff.py`) and the two semantics probes (`{{S}}/p6/w2fix-r2/probes/verify_r_semantics_test.dart`, `{{S}}/p6/verify-r3/work/verify_r3_semantics_test.dart`) at {{BASE}} and at your head, in the five runs. Every walk and every line must be the same; report the diff. Do the same for `{{S}}/p6/w2fix-r2/probes/verify_r_onscreen_test.dart` and `verify_r_onscreen_big_test.dart`.
- Run every verify-r4 probe listed under "Read first" at your head. Say for each case what it gave at {{BASE}} and what it gives now. Every case that showed a finding must now pass, or say why not. `verify_r4_screens_test.dart`'s cases are IF-keep's: report them unchanged.
- `focus_ring_test.dart`, `contrast_test.dart`, `tab_round_test.dart`, `tab_order_test.dart`, and every screen's accessibility checks in Day, Night run and High contrast, at 200% text and 320 px.
- Every earlier ring bite must still bite:
  - w2fix-r4's own 13 ({{S}}/p6/w2fix-r4/bites.json);
  - its 80 earlier ones ({{S}}/p6/w2fix-r4/bites-earlier.json).

  Write {{S}}/p6/{{UNIT}}/bites-earlier.json: all 93 as one list, each `old` found exactly once at your head. Re-point any whose anchor you changed, and say in your report which and why each still takes out the same rule. Run them with w2fix-r4's `{{S}}/p6/w2fix-r4/tools/bite.py`. Leave out the six that change files under `lib/sync` and `lib/features/sync`; the coordinator runs those.

### Checks and suites

- All the common checks.
- The phone's whole suite, once, at the end: `flock {{LOCK}} sh -c 'cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test'`.
- This round changes what every screen does when a focused control moves. Read every failure it causes in tests outside your files, and report each with its cause. You may update such a test only when the failure is a change this round makes (a scroll that now keeps a focused control in sight), and say so in your report. A failure that shows any other change of behaviour is reported, not hidden.
- In your report, give the rule as built, and each condition with its case and bite. List the limits you know of, each with a probe or the reason no case can show it: a line taller than the list's cache room, a nested scroll view, the phone turning.

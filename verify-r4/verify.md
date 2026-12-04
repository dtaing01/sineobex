# Verify R4: w2fix-r4 (K1, R1, Q2) at 37b2465

Worktrees (mine, detached; both removed):
- head: /home/user/sineobex/.claude/worktrees/p6-w2-ver-r4 at 37b24655a90eac083c896b92b395ec79357d925a
- base: /home/user/sineobex/.claude/worktrees/p6-w2-ver-r4-base at 58147c908094e45977db54db600cef5640d8173e

Probes: <scratch>/p6/verify-r4/probes/
Work logs: <scratch>/p6/verify-r4/work/

Status: done. Four findings (one major, three minor), five questions.

## Findings

### V4-1 (major). R1 is not closed on the correction sheet at 115% and 120% text: the sheet reaches its full height in the frame the line goes in, and Save the correction is left off the screen

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:848` (`_keep`: `if (!_same(now.shows, before.shows)) return;`),
  with `apps/mobile/lib/features/encounters/correction_sheet.dart:221-300` (a `ListView(shrinkWrap: true)` in
  a modal sheet: the list is as tall as what it holds until the sheet is full).
- Failure: Day, a 390 x 844 phone, text at 115% (Android's "Large" step) or 120%. Correct Chief concern,
  Tab onto Save the correction, Enter: refused, "Change an answer first." goes in above the button. The
  sheet was just short of its full height, so the line both grows the sheet (its list's top moves up,
  197 -> 140.5 at 115%, 153 -> 143.5 at 120%) and pushes the button down inside it. The list's rect
  changed, so `_keep` takes it for "the whole scroll view moving" and brings nothing back:
  - 115%: Save from 780-828 to 815.5-863.5, its foot 19.5 px below the 844 px screen, `expectRinged` fails;
  - 120%: Save from 780-828 to 864.5-912.5, wholly off the screen, its ring with it.
  With "The patient asked for this change" on, the same at 110% and 115%: Record that it was declined
  from 780-828 to 837.5-885.5 (110%, its foot 41.5 px below the screen) and to 871.5-919.5 (115%, wholly
  off); Make the change from 724-772 to 815.5-863.5 (115%). Each keeps the focus, unseen.
  At 100% the sheet grows and Save stays put; from 125% up the sheet was already full and R1 brings Save
  back (ringed whole at 125% to 200%, and at 320 px from 85% to 130%). So the six runs the card names
  pass, and the screen the card was written for still loses its focused button at the text size between
  them that Android offers first. Base 58147c9 has no rule at all, so this is the card left open, not a
  regression.
- Probe: `probes/verify_r4_sheet_scales_test.dart` (21 cases, Day at 100% to 200% text, 320 px at 85% to
  130%), output `probes/verify_r4_sheet_scales-head.log`: every case prints the list's and Save's rects
  before and after and whether `expectRinged` holds; the two NOT RINGED WHOLE lines are 115% and 120%.
  `probes/verify_r4_summary_scales_test.dart` (48 cases: the summary's Complete and the sheet's Make the
  change and Record that it was declined, Day at 100% to 200%, 320 px at 85% to 130%), output
  `probes/verify_r4_summary_scales-head.log`: the summary is ringed whole at every size (its list is the
  page's, which never changes size); the three NOT RINGED WHOLE lines are the asked-for buttons above.
  The probes print rather than fail, so each runs every size; a failing line is its NOT RINGED WHOLE.
  The failing probe: `probes/verify_r4_sheet_grows_test.dart` (Save the correction at 115% and 120%,
  Record that it was declined at 110%, Make the change at 115%), output
  `probes/verify_r4_sheet_grows-head.log`: 4 of 4 fail `expectRinged` with the focus on the button
  ("Save the correction ... at Rect.fromLTRB(16.0, 815.5, 374.0, 863.5), only Rect.fromLTRB(0.0, 140.5,
  390.0, 844.0) of it can show").
- The unit's report names this case among R1's limits ("a `shrinkWrap` list in a sheet that grows to its
  full height in the same frame as the line pushes the button out") and says the sheet passes "at every
  size tested": true of the three sizes tested (100%, 200%, 320 px), not of 110% to 120%, which fall
  between them. The brief's rule was to settle "both screens"; the sheet is one of them.
- Fix: tell "what lies above the control grew or shrank" by the control's own place in its scroll view's
  content, not by the view's rect: `list.getOffsetToReveal(box, 0).offset` (its leading scroll offset)
  moves when something above it grows or shrinks, and neither the keyboard's inset, a page's transition,
  a dialog's entrance nor a sheet growing to hold more changes it. Keep the pixels, node, size and was-whole
  conditions; replace `_same(now.shows, before.shows)` with "the leading offset moved" (and, if wanted, the
  view's width the same, for the phone turning). Add the 115% and 120% sheet cases to
  `correction_sheet_test.dart`'s R1 group, and a synthetic page in `focus_ring_test.dart`: a shrink-wrapped
  list in a sheet a line's height short of full, the focused button its last row.
  Tried in my worktree, not committed (`probes/v4-1-fix-try.diff`: `_Place` gains `lead`, the leading
  `getOffsetToReveal(...).offset` `_placeOf` already works out; `_keep`'s rect line becomes
  `if (_at(now.lead, before.lead) || !_at(now.shows.width, before.shows.width)) return;`): the failing
  probe passes 4 of 4 (`probes/fix-try-sheet-grows.log`), the unit's 14 R1 cases still pass, the keyboard
  opening and the page pushed and popped among them (`probes/fix-try-r1group.log`), and
  `correction_sheet_test.dart` and `summary_screen_test.dart` pass whole, 49 (`probes/fix-try-encounters.log`).

### V4-2 (minor). R1's jump ends a person's drag that is held still: a scroll bar's thumb or a trackpad pan stops moving the list

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:842-855` (`_keep`, the jump at 853): its only sign of a person's
  scroll is the pixels changing between two looks (`if (!_at(now.pixels, before.pixels)) return;`).
  A drag held still changes no pixels, and `_show`'s jump (`showOnScreen` -> `jumpTo` -> `goIdle()`)
  disposes the person's `DragScrollActivity`.
- Failure: a page of 30 buttons in a `ListView`, the keyboard in use (Tab onto row 15, offset 64). The
  person takes the list's scroll bar thumb with a mouse (or two fingers on a trackpad) and holds it,
  the row still whole. Three lines go in above row 15 (a sync notice; a refusal). Head: R1 jumps the
  list 64 -> 196, and the person's drag is gone: moving the thumb up 20 px scrolls nothing (196 ->
  196), nor does panning 60 px more (196 -> 196), until they let go and take hold again. Base 58147c9:
  the lines leave the list at 64 and the drag carries on (thumb up 20 -> 25.3; pan 60 more -> 154).
  The ring's words (`_keep`'s doc: "Nothing else is undone: a scroll (a person's, ...)") say a person's
  scroll is left alone. With a mouse or a trackpad the highlight mode stays on the keyboard, so the
  ring is drawn and R1 runs. No screen in the app has a `Scrollbar` today; a trackpad pan (a tablet
  with a keyboard case, a Chromebook) scrolls every list.
- Probe: `probes/verify_r4_fights_test.dart`, cases V4-2a (scroll bar) and V4-2b (trackpad): fail at
  head (`probes/verify_r4_fights-head.log`: "after the lines 196.0; the thumb moved up 20 -> 196.0",
  "Expected: a value less than <195.0> Actual: <196.0>"; "the pan moved 60 more -> 196.0"), pass at
  base (`probes/verify_r4_fights-base.log`). Also `probes/verify_r4_nevers_test.dart` B2 and B3, which
  print what happens at head and base (`probes/verify_r4_nevers-head.log`, `-base.log`).
- Fix: leave the control where it is while its list is being scrolled: `_keep` returns when the
  list's `position.isScrollingNotifier.value` is true (a drag, held or moving, a fling, an animated
  scroll), and the place it keeps is then the cut-off one, so nothing is brought back after the person
  lets go either (the control is where the person's scroll left it). Tried together with V4-3's fix
  (below).

### V4-3 (minor). R1's jump cuts short the note form's own glide to a section opened from the keyboard

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:812-830` (`_watch`'s post-frame look runs
  `_keep`, and `_keep` jumps at once) with `apps/mobile/lib/features/forms/note_form.dart:226-237`
  (`_toggle` closes the open section and opens the one pressed, and `_reveal` glides its header into
  view in a 200 ms `Scrollable.ensureVisible` from a post-frame callback). The ring's look was armed a
  frame earlier, so in the frame the section opens it runs first: it finds the header cut off and
  jumps; the note form's glide then starts from where the jump left it.
- Failure: the note screen, General / primary care, nothing answered yet, Day at 200% text. Tab
  through the open first section onto "History of present illness", Enter. The first section closes
  above the header (it keeps its size: no recap yet), so the header is pushed up out of sight. Base:
  the list glides 1311.5 -> 1271.8 -> 1185.5 -> ... -> 705.0, the header sliding in over 200 ms.
  Head: 1311.5 -> 701.0 in one frame (a 610 px jump), then 701.0 -> 705.0 over 200 ms, the header
  creeping 4 px back up as the note form's glide takes away the ring's room R1 gave it. Same place in
  the end; the motion the screen was written to have is gone wherever a section is opened this way at
  a size that puts its header out of sight. In Day at 100% and at 320 px the list is clamped or
  corrected in that frame, the pixels change and R1 stays out (same offsets at head and base). The
  app's other reveals are instant (`intake_screen.dart:572,582`, `patient_widgets.dart:262`): there
  the app's jump follows R1's within the same frame's callbacks and nothing shows.
- Probe: `probes/verify_r4_fights_test.dart`, case V4-3: fails at head ("offsets each frame 1311.5
  701.0 701.0 701.3 ... 705.0; largest step 610.5", "Expected: a value less than <200> Actual:
  <610.5>"), passes at base (largest step 109.0, never back). `probes/verify_r4_note_reveal_test.dart`
  prints the three runs at head and base (`probes/verify_r4_note_reveal-head.log`, `-base.log`);
  `probes/verify_r4_nevers_test.dart` N is the same on a synthetic page (head 172 -> 60 -> 64, base a
  glide 172 -> 64).
- Fix: bring the control back only after the frame's other callbacks have run, and not when a scroll
  has started by then: in `_keep`, schedule the bring-back for the next frame's start
  (`SchedulerBinding.instance.scheduleFrameCallback`) and there skip it if the control lost the focus,
  the list is scrolling (`isScrollingNotifier`, which also settles V4-2) or its pixels moved. Tried in
  my worktree, not committed (`probes/v4-23-fix-try.diff`: `_Place` carries the list's
  `ScrollPosition`): the fights probe passes 3 of 3 (`probes/fix23-try-fights.log`),
  `correction_sheet_test.dart` 21 and `summary_screen_test.dart` 28 pass
  (`probes/fix23-try-correction_sheet_test.log`, `probes/fix23-try-summary_screen_test.log`), and
  `focus_ring_test.dart` passes 88 of 89 (`probes/fix23-try-focus_ring_test.log`). The one failure is
  "a control in a scroll view whose place never settles does not keep the app drawing frames": its
  `_Jumpy` is home again by the next frame's start, so nothing scrolls and its first check ("brought
  back while it moved") fails before its frame check runs. A microtask in place of the frame callback
  (tried first) breaks that same fixture outright (`_RenderJumpy.applyPaintTransform` reads
  `currentFrameTimeStamp` outside a frame). The fixer has to settle that case's wording, and keep the
  frame check.

### V4-4 (minor). R1 follows only the first frame of a change above the control: a second change in the next frame, or a section growing in over several frames, leaves it out of sight

- Where: `apps/mobile/lib/design/widgets/focus_ring.dart:842-855` (`_keep`). The place is kept at 844
  (`final now = _place = _placeOf(...)`), before `_show` jumps at 853, so after a bring-back the place
  the ring keeps is the cut one, at the offset before its own jump. At the next look `!before.whole`
  (845) returns, and the place kept is again a cut one, so every look after returns too while the
  control stays cut.
- Failure: 30 buttons in a `ListView`, the keyboard on row 15 (offset 64, the row at 792-840 on an
  844 px screen). One line goes in above row 15, and a second in the next frame (the frame that draws
  R1's jump): R1 brings the row back once (64 -> 108) and leaves it at 836-884 after the second line,
  8 of its 48 px on the screen, focused, not ringed whole. Three lines, then six: 64 -> 196, then left
  at 924-972, wholly off the screen. A section above it growing 240 px over 300 ms (`AnimatedSize`):
  one bring-back (64 -> 76.8), then left at 1019.2-1067.2. At base there is no rule: 880-928,
  1056-1104 and 1032-1080.
- The verification brief, check 3: "an animation above the focused control (a section opening): the
  view follows without a jump back and forth". It doesn't follow. The unit's own brief words the rule
  as "shown whole ... after one frame, and ... after the next frame it isn't", which never reaches the
  frame after a bring-back, and the unit's report names the animated case a limit ("following every
  frame of the growth would need another stop rule ... Not met today: nothing in `apps/mobile/lib`
  grows a line in that way"). I found no screen that grows a line over several frames either. But a
  second change in the next frame needs no animation (a refusal, then a sync notice), and `_watch`'s
  doc (805-807) names "a section opening above it" among what the look brings back.
- Probe: `probes/verify_r4_follow_test.dart` (3 cases): 3 of 3 fail at head
  (`probes/verify_r4_follow-head.log`: "V4-4 1 then 2: tabbed: offset 64.0; after frame 1: offset
  108.0; after frame 2: offset 108.0; settled 108.0, row 15 at Rect.fromLTRB(16.0, 836.0, 374.0,
  884.0)", then `expectRinged`'s "only Rect.fromLTRB(0.0, 0.0, 390.0, 844.0) of it can show"), and at
  base, which has no rule (`probes/verify_r4_follow-base.log`).
- Fix: after a bring-back, keep the place it leaves: the offset `_show` scrolled to, shown whole. Add
  the stop rule the unit says it would need, from the brief's own words "without a jump back and
  forth": a run of bring-backs goes one way only, so a control pushed back the other way the next frame
  is not chased. Tried in my worktree, not committed (`probes/v4-4-fix-try.diff`: `_Place` gains
  `way`, the sign of the scroll `_show` would make; `_keep` keeps `_way` for the run, clears it on a
  look that finds the control whole or on a new focus, returns when the way turns, and after `_show`
  keeps the place at the new offset, whole). Results:
  - the follow probe passes 3 of 3, the growth followed frame by frame (64 -> 76.8 -> 89.6 -> ... ->
    304) with the row left at 792-840 (`probes/fix44-try-follow.log`);
  - `focus_ring_test.dart` passes 89 of 89, the restless case with it
    (`probes/fix44-try-focus_ring_test.log`);
  - the nevers probe gives what it gives at head except K, now followed and ringed whole
    (`probes/fix44-try-nevers.log`);
  - `summary_screen_test.dart` 28 and `correction_sheet_test.dart` 21 pass
    (`probes/fix44-try-summary_screen_test.log`, `probes/fix44-try-correction_sheet_test.log`).
  It leaves V4-2 as it is (B2 and B3 as at head). With V4-3's deferred bring-back, the place would be
  kept where the deferred jump leaves it.

## Questions

1. **A dialog's action says a line above the button that opened it (nevers H).** The keyboard on row 15,
   Enter opens a dialog, its button closes it and three lines go in above row 15 in the same frame. The
   route gives the focus back to row 15, pushed to 924-972 on an 844 px screen, and nothing brings it
   back; the same at base. R1 rightly sees a new focus (the dialog's button had it when the lines went
   in). Should a control the focus returns to be kept in sight too, or is that the focus-keeping sweep's?
   Probe: `probes/verify_r4_nevers_test.dart` H (`probes/verify_r4_nevers-head.log`, `-base.log`).
2. **The phone turning (nevers I).** The keyboard on row 15 at the list's foot, the phone turned to
   landscape: R1 scrolls nothing (64 before and after), and row 15 falls outside what the lazy list lays
   out (kept alive, its rect NaN), so it is neither seen nor ringed; the same at base. The brief asked to
   say what it does: this. Leave it, or keep the focused control in sight across a turn?
3. **Screens where the refusal takes the focus off the button** (check 2; the brief asks for these as
   questions, not findings). Each button pressed from the keyboard in Day, at 200% text and at 320 px
   (`probes/verify_r4_screens_test.dart`, output `probes/verify_r4_screens-head.log`). R1 moves no
   focus: in each case the screen's own rebuild or busy state does.
   - Choose a PIN (`lock_screens.dart`), Save PIN with two PINs that differ: the focus goes to the New
     PIN field in all three runs. `AuthScaffold` (`form_bits.dart`) is a `ListView(children: ...)` and
     the error goes in at its top, so the rows below it are built anew, and the new PIN field's
     `autofocus` takes the focus. The field is ringed whole and the line is shown whole.
   - Add problem (`add_problem_screen.dart`), no status chosen: the focus goes to the date's "Choose on
     the calendar" in all three runs (the same `ListView(children: ...)`, the error at its top). At 200%
     text that control is cut by what is pinned above the list (310-430, only 337.5 down shows): not
     ringed whole, and nothing scrolls it (a new focus, which R1 rightly leaves). In Day the line
     saying why is cut at the list's top (36-84).
   - The addendum sheet (`addendum_sheet.dart`), Add addendum with nothing written: `_add` sets `_busy`
     first, so the button is disabled (`onPressed: _busy ? null : _add`, line 119) and gives up the
     focus, which goes back to the Addendum field, in all three runs. At 200% text the button moves
     760 -> 988, off the screen, and the line saying why is cut (770-962). The field is ringed whole.
   - New patient: not pressed. Create patient is disabled until a date of birth is ready
     (`intake_screen.dart:946`) and sits below the list, not in it. A refusal there moves the focus to
     the first error's field by design (`_showErrors`, 566-576).
   Should the focus-keeping sweep (IF-keep) key these lists' rows, keep a busy button focusable, or put
   the focus back on the button?
4. **The stale comment at `summary_screen_test.dart:556`** ("here partly below the screen"; the unit's
   question 3): with R1, Complete is brought back whole there (the R1 cases in that file show it). Agree
   it should be reworded when landing.
5. **e130568's message says the overlay throw came "since T4"** (the unit's question 1): at base,
   `_listAround` walked render-object parents (`focus_ring.dart:581-586` at 58147c9) and never reached a
   list for a control an overlay draws; the throw came with fbac9b7's element walk, in this unit. Agree
   the message is wrong; the guard itself is needed by fbac9b7's walk.

## Checked and sound

Logs are in `work/` unless named in `probes/`.

- K1: the last verification's kit probe passes at head, 2 of 2: the cut condition fails `expectRinged` at 200% text and at 320 px (`work/kit-head.log`).
- K1: the new cases bite: with the kit's lines reverted (every non-`RenderViewportBase` skipped again) both fail (`work/k1-revert.log`); with the head's kit over the base's ring they pass (`work/k1-at-base.log`): they test the kit.
- K1: T4's pinned-header kit case still fails a row under the pinned search box (passes as a case, within `tab_order_test.dart` 69 of 69).
- K1: every file calling `expectRinged` or `expectTopRinged` passes whole at head: `tab_order_test.dart` 69, `tab_round_test.dart` 16, `correction_sheet_test.dart` 21, `note_screen_test.dart` 28, `summary_screen_test.dart` 28, `focus_ring_test.dart` 89 (`work/callers-*.log`).
- R1: the last verification's refusal probe passes at head, 6 of 6 (`work/refusal-head.log`).
- R1: Make the change and Record that it was declined at 200% text and at 320 px: the focus on the button, ringed whole, the line whole above it (`probes/verify_r4_summary_scales-head.log`, the 2.0 and 320 px lines); not at 110% to 120% (V4-1).
- R1, the summary: Complete ringed whole after its refusal at every text size from 100% to 200% and at 320 px from 85% to 130% (`probes/verify_r4_summary_scales-head.log`).
- R1 on a screen with no test of its own (check 2): the referral sheet's Add referral, a date it can't take, pressed from the keyboard: the focus stays on the button, ringed whole, and “Fix the date first” shows whole above it in Day, at 200% text and at 320 px (`probes/verify_r4_screens-head.log`). The other three screens tried lose the focus from the button (question 3).
- R1 never, a wheel: a wheel that takes the focused button above or below the list, then lines: no scroll (nevers A, A2).
- R1 never, a scroll bar drag: a thumb dragged and let go, the button out of sight, then lines: no scroll (nevers B).
- R1 never, a drag: the unit's case (a drag, then lines) holds; held still, see V4-2.
- R1 never, focus: autofocus on a button below the list's foot, then lines: no scroll (nevers E); a mouse click on a field half out of sight scrolls as at base (`probes/verify_r4_fields-head.log`, D); focus by code: the unit's case holds.
- R1 never, a field growing: four lines typed into a multi-line field at the list's foot: the same offsets with and without the ring, the caret in sight (`probes/verify_r4_fields-head.log`, F).
- R1 never, the view resizing: the keyboard's inset: no scroll of the ring's (nevers G; the row hidden under the keyboard as at base); a page pushed and popped: the unit's case holds.
- R1 never, Flutter's correction: the unit's `_Corrected` case holds; a row far above what a lazy list builds growing: no scroll (nevers J, unbuilt); a row in the list's cache above what shows growing: Flutter makes no correction there, the row is pushed out, and R1 brings it back per its rule (nevers J, cached: 320 -> 520; at base it is left at 992-1040).
- R1 never, frames: no frame asked for over a quiet second, before and after a bring-back (nevers L); the unit's restless case and the earlier r-guard case pass (in `focus_ring_test.dart` 89 of 89).
- R1 never, touch: with the highlight mode on touch, lines above a field focused by a tap scroll exactly as without the ring (nevers M).
- Q2: the dialog case fails against the base's ring (its tall stop's top at -520, `work/q2-at-base.log`) and passes at head.
- Q2: the axis check bites: without both checks the two across-the-screen cases fail (top at -348, `work/q2-axis-revert.log`); without the `RenderViewportBase` axis check alone, the list case fails; without the `Scrollable` axis check alone, the `SingleChildScrollView` case fails (`work/q2-axis-revert-1.log`, `-2.log`).
- Q2: stops that fit are revealed as before: the walks and the onscreen probes are unchanged (below), and T4's group (Patients rows at 200% text) passes.
- Check 5, the walk: w2fix-r2's order probe at base and head, 90 walks (five runs, both ways), all the same (`work/order-diff.txt`: 90 SAME).
- Check 5, TalkBack's order: w2fix-r2's semantics probe (164 lines) and verify-r3's (291 lines) the same at base and head (`work/sem-*.txt`, `work/sem2-*.txt`); verify-r3's two 200% cases stop with the probe's own "No element" at both commits, as in verify-r3's own runs.
- Check 5, where stops show: `verify_r_onscreen_test` (12 lines) and `verify_r_onscreen_big_test` (64 lines) the same at base and head (`work/verify_r_onscreen*-*.txt`); the Patients rows at 200% text show 46% (their top part) at both.
- Check 6: outside `test/design/`, the commits change only `correction_sheet_test.dart` and `summary_screen_test.dart`, each an import line and one new R1 group; no existing case changed.
- Check 7: the commits change no screen file; `correction_sheet_test.dart` and `summary_screen_test.dart` run `expectScreenOk` in Day, Night run, High contrast, 200% text and 320 px and pass whole at head.
- Check 7: the ring's contrast test (`test/design/contrast_test.dart`) passes 141 of 141 at head (`work/check7-contrast_test.log`).

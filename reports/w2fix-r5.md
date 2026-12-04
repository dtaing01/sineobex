# w2fix-r5: R1's fifth round (V4-1 to V4-4, question 1)

Worktree: /home/user/sineobex/.claude/worktrees/p6-w2fix-r5, branch p6/w2fix-r5, base 37b24655a90eac083c896b92b395ec79357d925a.
Backup branch: claude/p6-wip-w2fix-r5 (pushed after each commit; gitleaks clean each time).
Scratch: <scratch>/p6/w2fix-r5/ (logs/, tools/, probes/, bites.json, bites-earlier.json).

Status: done. Head c5095089b0e98b757041951a53f286b8a06fea53 (pushed to claude/p6-wip-w2fix-r5). Every card done; the phone suite's result is under "Checks".

## Commits

- c736959 Tell a line said above the focused control from its list moving (V4-1)
- e46dce7 Bring a pushed-out control back at the next frame's start, never while its list scrolls (V4-2, V4-3)
- 4fa7465 Test that a wheel turned as lines go in above the focused button keeps its scroll
- b89ad66 Follow a change above the focused control over several frames, one way (V4-4)
- 1e87f2e Bring back the control the focus returns to as a route above closes (question 1)
- 3092917 Lift the finger frames after it lands in the touch-closed dialog case
- 4f6b355 Say what the summary's keyboard Complete case now sees of the button (`summary_screen_test.dart`, the
  line-556 comment only: since R1 the list is scrolled on to show Complete whole, with its ring)
- c509508 Test the same-list, same-size and run-ending conditions of the bring-back rule

## V4-1 (major): the control's own place in its list's content

Changes (`apps/mobile/lib/design/widgets/focus_ring.dart`):
- `_Place` loses `shows` (the list's rect on the screen) and gains `lead`, Flutter's
  `getOffsetToReveal(box, 0, rect: Offset.zero & box.size).offset` (the control's leading edge's offset in the
  list's content), and `width`, the list's own laid-out width.
- `_keep`: `if (!_same(now.shows, before.shows)) return;` became two conditions:
  `if (!_at(now.width, before.width)) return;` and `if (!now.lead.isFinite || _at(now.lead, before.lead)) return;`.
- Departure from the card's text: the lead is taken for the control's own rect, not `rect: room`. `room` is cut to
  what the list shows for a stop taller than the list (`_roomOf`'s `spare`), and in a list that starts at its foot
  (axis up) Flutter's leading offset is `content height - rect.bottom`, so the cut room's lead moves with the list's
  height (the keyboard opening). The ring's room is the same inflation either way, so the uncut rect loses nothing.
- Infinite leads: Flutter gives `double.infinity` for a control a pinned header holds (alignment 0); such a control
  is never brought back (nothing above it pushes it), hence `!now.lead.isFinite`.

Tests:
- `correction_sheet_test.dart`, R1 group (additions only, plus one import of `FieldTheme`): the five failing sizes
  (Save the correction at 115% and 120%; Record that it was declined at 110% and 115%, Make the change at 115%, with
  "The patient asked for this change" on), and Save the correction refused from the keyboard at every text size
  100%..200% (21) and at 320 px 85%..130% (10), in 5% steps: focus on the button, `expectRinged`, and `expectWhole`
  for "Change an answer first." (it fits whole at every size, so no size needs a weaker check). At base 37b2465:
  7 fail (the five, and the sweep's 115% and 120%) with the verifier's rects, e.g. "Save the correction ... at
  Rect.fromLTRB(16.0, 815.5, 374.0, 863.5), only Rect.fromLTRB(0.0, 140.5, 390.0, 844.0) of it can show"
  (`logs/v41-base-correction.log`); with V4-1, 57 of 57 pass (`logs/v41-correction.log`).
- `focus_ring_test.dart`, R1 group: "a line going in above the focused last row of a sheet just short of full
  brings it back" (a `ListView(shrinkWrap: true)` in a scroll-controlled modal sheet, filled to two pixels short of
  the screen's height, its last row focused; the line grows the sheet and pushes the row down). Fails at base
  ("InkWell "Demo: the last row" at Rect.fromLTRB(16.0, 830.0, 374.0, 878.0), only ... 844.0", `logs/v41-base-ring-sheet.log`).
  "the screen getting narrower (the phone turning) scrolls nothing of the ring’s": 26 short lines and 6 that take
  two lines at 320 px above a button as wide as its words (`Align`), so it keeps its size and only the list's
  width tells the turn from a line said above it; passes at base and with V4-1. The first version (30 wrapping
  lines) pushed the button out of what the lazy list lays out (its rect NaN, as the verifier's nevers I), so the
  lines were cut to push it just below the foot.
- With V4-1: `focus_ring_test.dart` 91 of 91, the keyboard-opening and page-pushed-and-popped cases among them
  (`logs/v41-ring.log`).

Bites (`bites.json`, run with a copy of w2fix-r4's `tools/bite.py` whose root is this worktree, `tools/bite.py`):
- r5-lead (w2fix-r4's `r1-same-place` re-pointed: its rect line is gone, and the lead line is what now tells the
  keyboard opening from a line above): the keyboard-opening case fails, "Expected: <0> Actual: <244.0>".
- r5-width: the turning case fails, "Expected: <0.0> Actual: <60.0>".

## V4-2 and V4-3 (minor): no bring-back during a scroll; at the next frame's start

Changes (`focus_ring.dart`):
- `_Place` gains `position`, the list's `ScrollPosition`.
- `_still(position, pixels)`: not scrolling (`!position.isScrollingNotifier.value`) and at the same pixels. `_keep`'s
  pixel line became `if (!_still(now.position, before.pixels)) return;`. The place kept is set at the look's start
  (`_place = now`), so while the list scrolls the place kept is the cut one, and nothing is brought back once the
  scroll ends either.
- `_keep` no longer jumps: it ends with `SchedulerBinding.instance.scheduleFrameCallback((_) => _bringBack(now))`.
  `_bringBack(place)` runs at the next frame's start, after the frame's other callbacks (the look runs in the
  post-frame phase; the app's post-frame callbacks added in the same frame run before the next frame starts, and a
  glide's ticker registered there runs after the bring-back's callback in transient order, but the glide's
  `DrivenScrollActivity` is already begun, so `isScrolling` is true). Dropped if the ring is detached, the keyboard
  was put down (departure, below), the control's element is unmounted, the focus is elsewhere, or `_still` fails.
  It restores `_misses` around `_show` (w2fix-r4's guard, moved here).
- Frames: the bring-back's `scheduleFrameCallback` asks for exactly the frame it runs in; the look then sees
  `hasScheduledFrame` and only marks the ring for paint (no frame of its own). Nothing else asks.
- Departure: `_bringBack` is also dropped when the keyboard was put down between the look and the next frame (the
  highlight mode no longer traditional). The rule's subject is "a control the keyboard is on"; a finger put down in
  that window is the person's own doing (`_watch` already forgets the place for that). Case and bite below.

What a pointer pressed and held without moving is (probe `probes/r5_hold_test.dart`, `logs/r5_hold.log`):
- A mouse on a scroll bar's thumb: a drag from the press (`DragScrollActivity`, `isScrolling` true). The thumb's
  recognizer is alone in its arena and starts its drag at the press (`handleThumbPress` holds, then
  `handleThumbPressStart` drags at once). Nothing is brought back while it is held; the thumb still moves the list
  (64 -> 25.3 after the lines).
- Two fingers on a trackpad: likewise a drag from the press (`DragScrollActivity`); nothing brought back; the pan
  carries on (64 -> 124).
- A finger on the list where nothing else claims it: a drag at once too. A finger on a button: a hold
  (`HoldScrollActivity`, `isScrolling` false) until it moves past the slop or lifts. A finger puts the keyboard
  down (touch highlight mode), so the ring keeps no place and, with the departure above, drops a bring-back already
  asked for.
- Does a jump during a hold cost anything: only if a key is pressed while a finger rests on a button (the keyboard
  back in use, the hold still on). Probe D: the lines bring row 15 back (64 -> 196), the jump ends the hold
  (`IdleScrollActivity`), and the finger's drag that follows starts from where the jump left the list (196 -> 236
  for 80 px up, less the slop). The one thing lost is the momentum a hold carries from a fling it caught
  (`_heldPreviousVelocity`, reset by `beginActivity`), which `ScrollPhysics.carriedMomentum` turns into speed only
  on bouncing physics (iOS); Android's clamping physics carries none.

Tests (`focus_ring_test.dart`, R1 group, all new unless said):
- "a scroll bar’s thumb held as lines go in above the focused button still moves the list, and nothing is brought
  back": a `Scrollbar(interactive)` round the list, the thumb taken with a mouse, moved a pixel and back; the lines;
  the offset stands; the thumb moves the list 20 px up; let go, nothing moves. Base (V4-1 code): "Expected:
  <63.99999999999999> Actual: <196.0> nothing brought back while the person holds the list".
- "a trackpad pan held as lines go in above the focused button still moves the list": two fingers pan 30 px and
  stay; the lines; the offset stands; 60 px more moves the list; let go, nothing moves. Base: "Expected: <94.0>
  Actual: <196.0>".
- "a section opened from the keyboard, the one above it closing, glides its header in as the app glides it, never
  back": `_Sections`, a fixture made as the note form draws its sections (one open at a time, the header brought into
  view from a post-frame callback over 200 ms, as note_form.dart's `_reveal`); section 1's header focused 20 px above
  the foot; Enter; the offsets of 20 frames with the ring against the same page without it: no step larger than the
  glide's own largest (+0.5), never back, ringed whole at the end. Base: "Expected: a value less than or equal to
  <130.67> Actual: <728.0>" (one 728 px jump, then the app's glide back up 4 px).
- "a section opened from the keyboard whose header the app brings in at once ends where the app put it": the same
  with the app's instant reveal (`duration: Duration.zero`): the offsets with the ring equal those without it
  ([796, 72, ...]), ringed. Passes at base too (there the app's jump came after R1's in the same callbacks); it holds
  the bring-back's pixel check (below).
- "Shift+Tab pressed just after lines go in above the focused button scrolls nothing for the button it leaves": the
  lines, one frame, Shift+Tab before the next: row 14 focused, the offset unchanged, ringed. Base: "Expected: <64.0>
  Actual: <196.0>".
- "a finger put on the list just after lines go in above the focused button scrolls nothing for it": the lines, one
  frame, a finger on row 5 (a hold, not a scroll, the keyboard put down), then the next frame: the offset unchanged;
  the finger taken off without a press. Base: "Expected: <64.0> Actual: <196.0>".
- "a wheel turned as lines go in above the focused button leaves the list where the wheel put it" (commit 4fa7465):
  the lines and a 40 px wheel turn before one frame; the offset is the wheel's (24), the button below the foot.
  Passes at base; it holds the look's pixel check (w2fix-r4's only case for it, the wheel alone, is now caught by the
  leading offset first: a scroll moves nothing in the content).
- The restless case ("a control in a scroll view whose place never settles does not keep the app drawing frames"):
  `_RenderJumpy` now moves its child only with each frame laid out (in the persistent and post-frame phases; at a
  frame's start it is where the last frame left it, as anything laid out is), so the deferred bring-back sees the
  place the look saw. Its first check ("brought back while it moved") became what the rule promises, frame by
  frame: the offset after the first frame is still 2600 (not brought back in the frame that pushed it), the next
  frame's is greater (brought back down at that frame's start), and after any frame that moved the list the next
  does not move it again (not chased); the frame check (`hasScheduledFrame` false after 20 frames) is kept. Offsets
  at head: [2600, 3708, 3708, 3708, 2996, 2996, ...]: two bring-backs, then the ring stops asking.
- `note_screen_test.dart`: "at 200% text, History of present illness opened from the keyboard glides into view,
  ringed": General / primary care, Tab onto the header, Enter; 16 frames: every step within [-200, 0] (a glide, one
  way), the list ends above where it started, the header focused and ringed whole. Base: "Expected: be in range from
  -200 (inclusive) to 0 (inclusive) Actual: <-610.5> a glide, one way, frame 1: [1311.5, 701.0, 701.0, 701.26, ...".
- With the change: `focus_ring_test.dart` 97 of 97 (`logs/v423-ring.log`); `note_screen_test.dart`,
  `correction_sheet_test.dart` and `summary_screen_test.dart` 114 of 114 (`logs/v423-enc.log`).

Bites (`bites.json`, `logs/bites-v423.log`; all bite on an assertion):
- r5-scrolling (`_still` without `!position.isScrollingNotifier.value`): the thumb case ("Expected:
  <63.99999999999999> Actual: <196.0>"), the trackpad case ("<94.0> / <196.0>"), the section glide ("<= 130.67 /
  728.0") and the note screen ("-610.5"). The glide fails because the glide's first tick runs after the
  bring-back's callback, so the pixels have not yet moved: only the scrolling check drops it.
- r5-deferred (`_bringBack(now)` at once in the look, as w2fix-r4 did): the section glide (728.0), the note screen
  (-610.5), Shift+Tab ("<64.0> / <196.0>") and the restless case ("Expected: <2600> Actual: <3708.0> not brought
  back in the frame that pushed it").
- r5-same-offset (w2fix-r4's `r1-same-offset` re-pointed: its line is gone; the pixel part of `_still`, used by the
  look and the bring-back): the wheel-with-lines case ("Expected: <24.0> Actual: <196.0>") and the instant reveal
  ("Expected: [796.0, 72.0, ...]", the ring's 68 in its place). w2fix-r4's case for it (the wheel alone) no longer
  bites it: the wheel moves no lead, and the lead check returns first.
- r5-look-offset (the look's use only): the wheel-with-lines case. r5-bring-offset (the bring-back's use only): the
  instant reveal.
- r5-lost-focus (the focus check in `_bringBack`): Shift+Tab ("<64.0> / <196.0>").
- r5-keyboard-down (the highlight check in `_bringBack`, the departure): the finger case ("<64.0> / <196.0>").
- r1-guard (`_misses = misses;`, now in `_bringBack`; the same text, found once): run with the earlier bites.
- The drops for "the control left the tree" and "the ring left the tree" are guards with no case: between the look
  (post-frame) and the next frame's transient callbacks no build runs, and elements unmount and render objects
  detach only in a build, so neither can happen in that window in Flutter's frame order. Kept so a bring-back can
  never touch a disposed element.

## V4-4 (minor): follow a change over several frames, one way

Changes (`focus_ring.dart`):
- `_placeOf` works out the shift `_show` would make (`to`'s offset clamped to the list's extents, less the pixels)
  once; `whole` is `_at(shift, 0)` (the same test as before, written once) and the new `way` is its sign (1 on into
  the content, -1 back, 0 when whole).
- `_RenderRing._way`: the way of the run of bring-backs, 0 for none. `_keep` takes it and sets it to 0 at every
  look, so a run goes on only through a look that brings the control back again; when every other condition holds,
  `if (way != 0 && now.way != way) return;` (pushed back the other way: not chased, the run ends).
- `_bringBack`, after `_show`: `if (_placeOf(place.node) case final kept? when kept.whole) { _place = kept; _way =
  place.way; }`: the place kept is where the bring-back left the control (at the new pixels, the content not yet
  laid out again, so the same lead), whole. A look that finds it whole, or a new focus, ends the run (the reset at
  the look's start, and the early returns).
- `_keep`'s doc now states the rule as one (with the departure's "the keyboard was put down" in the drop list),
  then why each part is so; `_bringBack`'s doc says only what it adds (which frame, no other frame asked).

Tests (`focus_ring_test.dart`, R1 group, new):
- "1 then 2 lines going in above the focused button, the second in the frame that brings it back, bring it back
  twice" and the same for 3 then 6: the list scrolled on as far as both changes pushed the row (64 + 2 x 44 = 152;
  64 + 6 x 44 = 328; each line wraps to 44 px at 358 px), the row focused and ringed whole. Without V4-4 (the
  V4-2/V4-3 commit): "Expected: within 0.5 of <152.0> Actual: <108.0>" and "<328.0> / <196.0>" (one bring-back, then
  left cut), `logs/v44-base-twice.log`.
- "a section growing in above the focused button over 300 ms is followed frame by frame": an `AnimatedSize` growing
  0 -> 240 px above row 15. Each of 24 frames: the row's bottom less than the list's foot + 16 (one frame's growth
  is 12.8 px); the offsets never go back; at the end the list scrolled on by 240 and the row ringed whole. Without
  V4-4: "frame 3: Expected: a value less than <860.0> Actual: <865.6>, [64.0, 64.0, 64.0, 76.8, 76.8]"
  (`logs/v44-base-grow.log`).
- The restless case holds the run's one way (its "not brought back two frames running" check). Offsets at head
  (probe copy with a print, `logs/r5_restless_print.log`): [2600, 3708, 3708, 3708, 2996, 2996, ...], no frame
  asked after: brought back down at frame 1's start, pushed back up by frame 1 (not chased, the run ends), whole at
  frame 2, pushed up at frame 3 (a new run, up), brought back up at frame 4's start, pushed down by frame 4 (not
  chased); the second look in a row that finds the ring moving with no frame on its way stops it.
- With V4-4: `focus_ring_test.dart` 101 of 101 (`logs/v44-ring2.log`); the note, correction and summary screen files
  114 of 114 (`logs/v44-enc.log`).

Bites (`logs/bites-v44.log`):
- r5-kept (`_place = kept;` out: the place kept after a bring-back is the cut one again): the three follow cases fail
  ("<152.0> / <108.0>", "<328.0> / <196.0>", "<860.0> / <865.6>").
- r5-one-way (the way check out): the restless case fails on its not-chased check, "Expected: <3708.0> Actual:
  <2996.0> not brought back two frames running, frame 2: [2600.0, 3708.0, 2996.0, 3708.0, 2996.0, ...]" (chased
  every frame, and it never stops asking for frames).

## Question 1: the control the focus comes back to as a route above closes

Changes (`focus_ring.dart`):
- `_RenderRing._parked`: a list of `({_Place place, Route own, Route away})`: where a control lay at the last look
  before the focus left it for another route, the route it is in, and the route the focus went to.
- `_lastLook(last, now, focus)`, called by `_keep` for the look it compares with (in place of `_place` alone):
  - forgets a parked place whose control left the tree (`!place.focused.mounted`), or whose own route another
    control took the focus in (`here == own && focus is! FocusScopeNode && focus != place.node`; a route's scope
    taking the focus, as it does while a route opens or closes, is not a control);
  - parks the last look's place when the focus is on another route now (`own != here`) and the control's own route
    is still open (`own.isActive`: a control of a route that is closing is not parked);
  - for the control the focus is on, if parked: takes it off the list, and returns its parked place when the route
    the focus went to is no longer active, else the last look as before.
- `_watch`: the keyboard put down forgets every parked place with `_place` (`_parked.clear()`).
- `_routeOf(node)`: `ModalRoute.of` asked of the scope round the node (of the node itself for a scope), as
  `_keepsFocus` asks.
- `_keep`'s doc: "it kept the focus, or got it back when a route above closed (question 1: [_lastLook])", and a
  sentence on why: a dialog or a page says its answer above the button that opened it as it closes, in the frame its
  navigator gives the focus back.

The Flutter-given way to tell "came back when the route above closed": the route the focus went to (found as
`ModalRoute.of` of the focused node's scope, at the look after the focus left) is no longer active
(`Route.isActive`: false from the moment `Navigator.pop`/`removeRoute` flushes it, through its exit animation, and
after), and the focus is on the parked control again. Flutter puts it there itself: as the popped route goes, the
navigator tells the route below its next route changed (`ModalRoute.didChangeNext` -> `changedInternalState` ->
`_ModalScopeState._routeSetState`), and the route below, current again, calls
`navigator.focusNode.enclosingScope.setFirstFocus(its scope)`, which gives the focus to that scope's last focused
child: the control that opened the route. The focus change is applied in a microtask, before the frame in which the
screen's answer (built from `await showDialog(...)`'s result, also a microtask) is laid out, so the first look that
finds the control pushed is the first look on it since the route closed.

Departures and choices, for the reviewer:
- "A route above" is any route the focus went to: it is tested as no longer active, not as above. A route beside
  (a second navigator) is never closed by the focus coming back, so nothing changes there.
- The focus put back on the control by code as the route closes (`Navigator.pop(context); node.requestFocus();`)
  counts as getting it back when the route closed: it is the same frame and the same route closed. The focus put
  on it by code while the route is still open does not (the case below).
- The parked place is taken off at the return whatever happens next: a later look compares with the last look, as
  before.
- `_parked.clear()` sits where `_place = null` already did: the paint after the mode changes. A test tap puts the
  finger down and lifts it with no frame between, so the look the ring had armed ran with the focus already back
  and took the parked place off itself (its bring-back dropped, the keyboard down): the touch case first passed with
  the clear taken out. A person's finger is down for frames, with the focus still in the dialog; the touch case now
  does that (3092917) and bites. The armed look that runs once after the mode changes to touch was there before this
  round; its bring-back is always dropped (`_bringBack` checks the mode).

Tests (`focus_ring_test.dart`, R1 group, new; fixture `_Opener` (30 rows as `linesAbove`, row 15 opening a route,
rows 14 and 15 on test focus nodes, row 15 out of the list while `gone` holds), `dialogWith`, `pageWith`,
`pressWithKeys`, `pressEnter`; tabbed offset 64, three lines 132 px):
- "a dialog opened from the focused button, closed saying its answer above the button, brings the button back,
  ringed": offset 196, row 15 focused and ringed whole.
- "a page opened from the focused button, closed saying its answer above the button, brings the button back,
  ringed": the same through a `MaterialPageRoute`.
- "a dialog opened from the focused button and closed with nothing said scrolls nothing": offset 64, the row's rect
  unchanged, ringed.
- "once Tab has moved on from the button a dialog closed onto, lines going in above it scroll nothing": Shift+Tab to
  row 14, lines, offset 64; then the focus put on row 15 by code: still 64.
- "two dialogs, one opened from the other, the second saying its answer above the button, closed one by one, bring
  the button back as the first closes": the second dialog's answer goes in while the first holds the focus (64, the
  focus on its More); closing the first brings row 15 back (196), ringed.
- "a dialog closed by a touch, saying its answer above the button, scrolls nothing, nor does a key pressed after":
  64 after the touch, 64 after Shift.
- "a dialog that closes putting the focus on another row by code forgets the button it opened from": row 14 by
  code, lines, then row 15 by code: 64.
- "a button that leaves the list while the dialog it opened is open is forgotten, even back with its focus node":
  row 15 out of the list and back (same `FocusNode`), lines, the dialog closing with the focus put on row 15: 64.
- "the focus put back on the button by code while the dialog it opened is still open, as lines go in above it,
  scrolls nothing": 64 with the dialog open, 64 once it is closed (the row is no longer whole: nothing to keep).
- The existing "a page pushed over the list and popped scrolls nothing of the ring’s" holds (same offset and rect,
  ringed).
- At b89ad66's ring (`logs/q1-ring-base.log`): the dialog, page and two-dialog cases fail, "Expected: within 0.5 of
  <196.0> Actual: <64.0>"; the six "scrolls nothing" cases pass (nothing to bring back without question 1 either).
- At head: the R1 group 35 of 35 (`logs/q1-ring.log`), the ring file 110 of 110 (`logs/q1-ring-all.log`),
  `test/design` and `test/features/encounters` 756 of 756 (`logs/q1-design-enc.log`).

Bites (`logs/bites-q1.log`, `logs/bites-q1-touch.log`), all on an assertion:
- r5-parked (`return parked.away.isActive ? last : parked.place;` -> `return last;`, the parked place out): the
  dialog, page and two-dialog cases fail, "<196.0> / <64.0>".
- r5-came-back (-> `return parked.place;`, "no longer active" out): the still-open case fails, "Expected: <64.0>
  Actual: <196.0> the dialog has not closed: the focus came back by code".
- r5-forget-other (the forgetting of another control of its own route out): the "another row by code" case fails,
  "<64.0> / <196.0>".
- r5-forget-gone (the forgetting of a control that left the tree out): the "leaves the list" case fails, "<64.0> /
  <196.0>".
- r5-parked-touch (`_parked.clear()` out): the touch case fails, "<64.0> / <196.0> the keyboard put down, where the
  button lay is forgotten".

### Screens that open a route whose answer adds a line above the control that opened it (for IF-keep)

Read only (no screen touched). "Same frame" is where the line goes in as the focus comes back, which question 1 now
brings back; "later" is a line that goes in frames or seconds after (a sync, a server read), which R1's "kept the
focus" rule brings back as before, if the control was whole at the look after the return.
- Patient chart (`patients/patient_screen.dart`):
  - **Change flags** (the flags sheet): "Flags saved." goes in above the flags row, every save, same frame. The
    screen then puts the focus on the button itself (`_focusAfter` -> `focusInView`, a post-frame `ensureVisible`
    at the list's end and start), which scrolls after the ring's look: the ring drops its bring-back (the list
    scrolled) and the screen's scroll leaves the button at the foot without the ring's room.
  - **Add allergy** (sheet), **Add street name** (dialog): a refusal goes in at the top (`_problem`), above the
    button, same frame. (Their rows go in below the button.)
- Problem (`patients/problem_screen.dart`): a status move to Resolved (confirm dialog): "Status changed to Resolved"
  (or a refusal) goes in above the status buttons, same frame; **Still has this?** (sheet) and **Entered in error**
  (reason dialog): a refusal goes in above, same frame (their success leaves the screen).
- ID card (`patients/id_card_screen.dart`): **Card lost or damaged? Make a new card** (confirm dialog, reason
  sheet): the new card's rows and "New card made. It works on this phone now." go in above the button, same frame; a
  refusal at the top.
- Visit (`encounters/visit_screen.dart`): **Add addendum**, the note's and the visit's (sheet): the addendum goes in
  above its button, later (after a sync and a server read); **Reopen** (confirm dialog): a refusal goes in above it
  (`_problem` at the note), same frame; **Correct** (correction sheet): the corrected answer above its Correct
  button can change length, later; **Open the note** (the note's page): back from it, the note's recap above its
  button can have grown, by the time the screen reads it again; **Add or remove notes** (the encounter page): notes
  added go in above the button, read again on return.
- Encounter (`encounters/encounter_screen.dart`): **Add another note type** (the note types page): the new note's row
  goes in above the button, there before the focus comes back; **Remove this note** (row menu, confirm dialog): a
  refusal goes in above the notes, same frame.
- Change flags sheet (`patients/flag_sheet.dart`): **Choose risk level**, **Choose conditions** (choosers): the level
  or the conditions shown above each button change (a line of text for a chip, or more rows of chips), same frame.
- Edit details (`patients/intake_screen.dart`): **Remove** on a street name the chart holds (reason dialog): the
  row's words gain "(removed: reason)" and, where they wrap, the row grows round its button, which stays centred:
  half the growth above it, same frame.
- Referrals sheet (`encounters/referrals_sheet.dart`): **Entered in error** (reason dialog): "Referral marked…" goes
  in at the top, same frame, but the button goes too (the referral can no longer be marked): nothing to keep.
- Not above, for the record: the note form's **Add to the problem list** (status and "coming back" dialogs) says a
  refusal in the bar under the list, which grows and shortens the list from below (a view changing height, which R1
  leaves alone); Needs attention's fixes (Choose a flag, Change the reason, Attach to a patient, Choose the visit)
  settle the card, which leaves, or say a refusal in a snack bar; the Patients tab's Born, Risk level and Conditions
  choosers change chips in the same row as the button, the button's own or later ones, none before it.

## The three conditions with no case of their own (c509508)

Three conditions of the rule were there before this round but had no case that fails without them (the
earlier bite r1-same-size's case, the growing field, no longer bites: the place check and the scrolling check
now refuse it first; Flutter's caret scroll is animated). Three cases in `focus_ring_test.dart`, R1 group:
- "a focused button the app moves into another list scrolls nothing of the ring’s there" (same scroll view): two
  lists side by side, a `GlobalKey`ed button moved by the app from the left list's row 2 to the right list's row 15
  (below its foot), its focus kept. Nothing scrolls the right list (offset 0), the button below its foot. Passes at
  base and head (`logs/new-list-base.log`, `logs/new-list.log`). Bite r5-same-list (`now.list != before.list` out):
  "Expected: <0> Actual: <124.0>".
- "a button whose words grow as it is pressed, centred in a taller row at the list’s foot, scrolls nothing of the
  ring’s" (same size): row 15 is a 160 px row with the button centred in it; Enter makes its words run to three
  lines, so the button grows and its top moves up; the offset stands, the button's foot below the list's. Passes
  at base and head (`logs/new-grows-base.log`, `logs/new-grows.log`). Bites r5-same-size and the re-pointed
  r1-same-size (the size line out): "Expected: <120.0> Actual: <166.0>".
- "lines going in above the focused button, then taken away once it is scrolled up to the list’s top, bring it back
  each time" (a look that finds it whole ends the run): three lines push row 15 down, brought back down; the list
  scrolled on so the row sits just below its top; the lines taken away push it up, above the top: brought back up,
  its ring's top at the list's top. `linesAbove` takes a row count (`rows`, default 30) so this case has 50 rows
  and the list keeps its offset as the lines go (with 30 the list's end clamps it and the offset is corrected,
  which is a scroll). At base it fails earlier, on "the list keeps its offset" (<980.0> / <852.0>: base brings back
  in the frame that pushed, V4-3), `logs/new-runends-base.log`. Bite r5-run-ends (`_way = 0;` out of the look):
  "Expected: true Actual: <false> row 15, the lines above it taken away: InkWell "Demo: row 15" at
  Rect.fromLTRB(16.0, -124.0, 374.0, ...)" (the run still going down, the push up taken as the other way).
  The same reset ends a run at a new focus (`now.node != before.node` returns after it); no case of its own.
- With them: `focus_ring_test.dart` 113 of 113 (`logs/ported-ring-test.log`).

## The rule as built, condition by condition

`_keep`'s doc states the rule as the card gives it, with one addition to the drop list ("if the keyboard was put
down", the V4-2/V4-3 departure). Every bite below fails on an assertion at the final head c509508
(`logs/final-bites-own.log`: 19 bites, 30 test runs, all BITES; earlier bites `logs/final-bites-earlier.log` at
4f6b355, whose ring file is the head's).

| Condition | Code | Case | Bite |
|---|---|---|---|
| The last look found it whole | `!before.whole` | a drag takes the focused button out of sight, then lines go in above it: nothing | r1-was-shown (<0.0> / <196.0>) |
| It kept the focus | `now.node != before.node` | focus moved by code onto a button below the list's foot | r1-same-node (<0> / <120.0>) |
| Or got it back when a route above closed (Q1) | `_lastLook` | dialog, page, two dialogs closed one by one | r5-parked (<196.0> / <64.0>) |
| (the route must have closed) | `parked.away.isActive` | the focus put back by code while the dialog is open | r5-came-back (<64.0> / <196.0>) |
| (forgotten when another control of its route takes the focus) | `_parked.removeWhere` | a dialog closing onto another row by code | r5-forget-other (<64.0> / <196.0>) |
| (forgotten when it leaves the tree) | same | the button leaves the list while the dialog is open | r5-forget-gone (<64.0> / <196.0>) |
| (forgotten when the keyboard is put down) | `_parked.clear()` | a dialog closed by a touch | r5-parked-touch (<64.0> / <196.0>) |
| Same scroll view | `now.list != before.list` | a button the app moves into another list | r5-same-list (<0> / <124.0>) |
| The view has not scrolled (same pixels), at the look | `_still`, pixel part | a wheel turned as lines go in | r5-look-offset, r1-same-offset, r5-same-offset (<24.0> / <196.0>) |
| Is not scrolling (V4-2) | `_still`, `isScrolling` | a scroll bar's thumb held; a trackpad pan held | r5-scrolling (<63.99> / <196.0>; <94.0> / <196.0>) |
| Same width | `now.width` | the screen getting narrower (the phone turning) | r5-width (<0.0> / <60.0>) |
| Same size | `now.size` | a button whose words grow as it is pressed | r5-same-size, r1-same-size (<120.0> / <166.0>) |
| Its place in the content moved (V4-1) | `now.lead` | the keyboard opening under a list that starts at its foot | r5-lead, r1-same-place (<0> / <244.0>) |
| At the next frame's start | `scheduleFrameCallback` | a section's glide; the note screen at 200%; Shift+Tab just after; the restless control | r5-deferred (728.0; -610.5; <64.0> / <196.0>; <2600> / <3708.0>) |
| Dropped: the keyboard put down (departure) | `_bringBack`, the mode | a finger put on the list just after the lines | r5-keyboard-down (<64.0> / <196.0>) |
| Dropped: the control lost the focus | `primaryFocus != place.node` | Shift+Tab just after the lines | r5-lost-focus (<64.0> / <196.0>) |
| Dropped: the control left the tree | `!place.focused.mounted` | none: no build runs between the look and the next frame's start | none |
| Dropped: the ring left the tree | `!attached` | none: the same | none |
| Dropped: the view scrolled | `_still`, pixel part, at the bring-back | a section the app brings in at once | r5-bring-offset, r5-same-offset ([796, 72, ...] with the ring's 68) |
| Dropped: the view began to scroll (V4-3) | `_still`, `isScrolling`, at the bring-back | a section's glide; the note screen at 200% | r5-scrolling (<= 130.67 / 728.0; -610.5) |
| After a bring-back, the place kept is where it left the control; pushed the same way again, brought back again | `_place = kept; _way = place.way;` | 1 then 2 lines; 3 then 6; a section growing in over 300 ms | r5-kept (<152.0> / <108.0>; <328.0> / <196.0>; <860.0> / <865.6>) |
| Pushed back the other way: not chased, the run ends | `way != 0 && now.way != way` | the restless control | r5-one-way (<3708.0> / <2996.0>) |
| A look that finds it whole, or a new focus, ends the run | `_way = 0` at every look | lines in, then taken away once the row is at the list's top | r5-run-ends (true / false) |
| The keyboard put down forgets the place | `_place = null` in `_watch` | lines going in while the keyboard is put down | r1-touch-forgets (<64.0> / <196.0>) |
| The bring-back's own scroll does not reset the frame guard | `_misses = misses` | the restless control | r1-guard (false / true) |
| The bring-back itself | `_keep();` | lines above a button in a list, in a dialog, above a tall stop, under a pinned header; Complete and Save refused | r1-keep (six cases) |

`now.whole` (nothing to bring back) and `!now.lead.isFinite` (a control a pinned header holds) have no bite of
their own: the first returns where `_show` would scroll nothing, the second where Flutter gives no finite offset.

## Earlier bites (all 93)

`bites-earlier.json` holds all 93 (w2fix-r4's 13 and the 80 before them); each `old` is found once at the head
c509508. Run with `tools/bite.py` (a copy of w2fix-r4's, whose root comes from `BITE_ROOT` and defaults to this
worktree). The six that change `lib/sync` or `lib/features/sync` are left out of the run, as asked
(x-count-stays, x-backoff-never-grows, x-end-keeps-retry, x-no-wait, x-no-v5-step, x-card-heading-not-header).
Run at 4f6b355 (`logs/final-bites-earlier.log`), whose ring file is the head's; c509508 only adds cases and
`linesAbove`'s `rows` parameter (default 30, as before).
- 87 bites, 135 test runs: 133 BITES on an assertion.
- r1-same-size: NO-BITE with its old case (the growing field); re-pointed to the new growing-button case and run
  again at c509508: BITES "<120.0> / <166.0>" (`logs/repoint-same-size.log`).
- r-guard (the frame guard's `_misses++ < 2` out): ERROR, a `pumpAndSettle` time-out in `tabTo` (test line 1018):
  with the guard out the ring asks for a frame after every frame, so the app never settles. That is the failure the
  guard exists to stop, as in w2fix-r4's run; the case's own check (`hasScheduledFrame` false after 20 frames) is
  never reached. r1-guard holds the same case on an assertion.
- r1-overlay's failure is the case's own `takeException()` check ("Expected: null Actual: 'Multiple exceptions
  (2)...'"), an assertion, as before.

Re-pointed this round (each with a `repointed` note in the file):
- r1-same-offset: V4-2 folded the pixel line into `_still`; the anchor is that line and the mutation keeps only its
  scrolling part. Its case was the wheel alone, which the lead check now refuses first (a scroll moves nothing in
  the content); now the wheel turned in the frame the lines go in, where only the pixel check refuses. It is now
  the same mutation as this round's r5-look-offset.
- r1-same-place: V4-1 replaced the screen-rect line with the leading-offset line; the mutation takes out its "same
  lead" part. Same case (the keyboard opening).
- r1-touch-forgets: question 1 made the one-line `_place = null` a block that also clears the parked places; the
  mutation takes out `_place = null` only (the parked clear is r5-parked-touch). Same case.
- r1-same-size: the case, above (the same mutation as this round's r5-same-size).
- w1-wrap-reveal, w2-build-lists, r1-reveal-room keep w2fix-r4's re-points (their notes say why).

## Walks, semantics and on-screen probes, base and head

Each probe ran in a scratch copy of the head's `apps/mobile` (with `packages/` beside it), once with the base's
ring file (37b2465) and once with the head's, the test kit the head's at both (`tools/base-head.sh`,
`tools/onscreen.sh`; `logs/base-head.out`, `logs/onscreen.out`).
- Tab-order walk (`verify_r_order_test.dart`, `walkdiff.py`): 90 walks the same; 1355 ORDER lines at each, no
  line different; 50 of 50 pass at both (`logs/order-diff.txt`).
- `verify_r_semantics_test.dart`: 164 SEM lines at each, none different; 6 of 6 pass at both.
- `verify-r3`'s `verify_r3_semantics_test.dart`: 291 lines at each, none different; 10 pass and 2 fail at both
  (the two "semantics summary (day, 200% text)" cases, the probe's own "Bad state: No element", as at base).
- `verify_r_onscreen_test.dart`: 12 lines at each, none different; 6 of 6 pass at both.
- `verify_r_onscreen_big_test.dart`: 64 lines at each, none different; 12 of 12 pass at both.

## verify-r4's "Checked and sound" list, at the head

- K1: verify-r3's kit probe (`verify_r3_kit_test.dart`) passes 2 of 2 at base and head, the same lines
  (`logs/kit-base.log`, `logs/kit-head.log`); k1-kit-every-scroll-view and the three Q2 bites (q2-any-scroll-view,
  q2-axis-list, q2-axis-scrollable) bite (earlier bites); every file calling `expectRinged` or `expectTopRinged`
  passes in the phone suite.
- R1: verify-r3's refusal probe (`verify_r3_refusal_test.dart`) passes 6 of 6 at base and head, the same lines
  (`logs/refusal-base.log`, `logs/refusal-head.log`). The summary's Complete and the sheets' buttons at every size,
  and the referral sheet's Add referral: verify-r4's probes below (pass at both; the sheets now brought back at 110%
  to 120% as well).
- R1 never: nevers A, A2, B, E, G, I, J, L and M pass at both with the same lines; fields D and F the same; the
  unit's own cases (a drag then lines, focus by code, a page pushed and popped, `_Corrected`, the restless control)
  pass in `focus_ring_test.dart` 113 of 113.
- Check 5 (walks, TalkBack's order, where stops show): the same at base and head (the section above).
- Check 6: outside `test/design/` this round changes `correction_sheet_test.dart` (additions and an import),
  `note_screen_test.dart` (one case) and `summary_screen_test.dart` (one comment); no existing case there changed.
- Check 7: no screen file changed; the screen files' `expectScreenOk` runs and `contrast_test.dart` pass in the
  phone suite.

## verify-r4's probes, base and head, per case

Every probe of `p6/verify-r4/probes/` (with its `src/`), the same way (`tools/verify-r4.sh`; per case
`tools/vr4cmp.py`, `logs/vr4cmp.txt`):
- fields (4 cases): pass at both, printed lines the same.
- fights (3): all fail at base and pass at head. V4-2a, a thumb held: base stuck at 196 after the thumb moved, head
  64 -> 25.3. V4-2b, a trackpad pan held: base stuck at 196, head 94 -> 154. V4-3, the note form's glide at 200%:
  base one 610.5 px jump then 4 px back; head a glide 1311.5 -> 705.0, largest step 109.0, never back.
- follow (3): all fail at base and pass at head. 1 then 2 lines: base settles at 108, the row cut; head 152, whole.
  3 then 6: 196 -> 328. A section growing in over 300 ms: base stops at 76.8 with the row at 1019.2; head follows
  every frame to 304.0, the row at 792.
- nevers (14): pass at both. Printed lines differ, as the cards meant, in B2 (a thumb held: base stuck at 196, head
  the thumb moves the list), B3 (the trackpad, alike), H (a dialog closing with a line said above: base 64 and not
  ringed whole, head 196 and ringed whole: question 1), K (a section opening over 300 ms: followed frame by frame)
  and N (a page that reveals with its own scroll in the same frame: base jumped to 60 then crept to 64; head moves
  as the page does without the ring, 172 -> 64).
- note_reveal (3): pass at both; at 200% text the head's frames are the app's glide, the base's the ring's jump.
- screens (15): unchanged, as the brief says (IF-keep's): 12 pass at both, the same printed lines; "New patient’s
  Create patient pressed from the keyboard with nothing filled" fails at both (day, 200% text, 320 wide) on the
  probe's own finder ("Bad state: No element" in its `pressRefused`).
- sheet_grows (4): all fail at base and pass at head (V4-1): Save the correction at 115% and 120%, Record that it
  was declined at 110%, Make the change at 115%.
- sheet_scales (21): pass at both; at 1.15 and 1.2 base leaves Save below the foot (815.5..863.5, 864.5..912.5),
  head scrolls it back to 792..840.
- summary_scales (48): pass at both; at 1.1 and 1.15 the sheets' Record that it was declined and Make the change
  are left below the foot at base, brought back to 792..840 at head.
- twoframes (2): pass at both; base settles at 108 and 196, not ringed whole; head 152 and 328, ringed whole.

## Limits

Probe `probes/r5_limits_test.dart` (not committed), base and head the same (`logs/limits-base.txt`,
`logs/limits-head.txt`, identical):
- A line taller than the list's cache room going in above the focused row at the foot (a `SizedBox` 200, 300 and
  600 px tall above row 15; the default cache room is 250 px). 200 and 300: brought back (64 -> 264, 64 -> 364),
  the row whole at 792..840, ringed. 600: the row is pushed past what the lazy list lays out, but its element is
  kept alive (the button's focus keeps it), with the offset it was last laid out at. The ring reads that stale
  offset (912, `logs/limits-debug.log`), takes it for a push of 56 px and scrolls 64 -> 120; the row is still not
  laid out (its rect NaN), unringed. Without the ring nothing scrolls (60 -> 60). The same at base. Not fixed
  (beyond the cards): `_placeOf` could refuse a control its list does not paint (the `paintsChild` walk `_ring`
  does), which would take out the useless 56 px; bringing the row back would need its real offset, which the
  list does not know until it lays it out (Flutter's own `showOnScreen` has the same limit).
- A scroll view nested in another (an inner `ListView(shrinkWrap: true)` with no scrolling of its own, in an outer
  list): three lines going in above the inner list, or inside it above row 15. Both: the outer list stays at 108,
  the row pushed to 924..972 (below the 844 px foot), focused, not brought back; its ring drawn there, off screen.
  The rule looks at the nearest scroll view (`_listAround`), the inner one, which shows all it holds, so the row is
  whole in it before and after. The same at base, and without the ring.
- The phone turning, the keyboard on row 15 at the foot: in landscape the list keeps its offset (64), the row
  lies past what the shorter list lays out (rect NaN) and is not ringed; back in portrait it is at 792..840 again.
  The width check refuses on purpose (the content laid out afresh at a new width is no line said above); Flutter
  keeps the offset too. The same at base.

## Checks (at the head c509508; logs in `logs/`)

| Check | Exit | Result |
|---|---|---|
| `pnpm -s lint` | 0 | clean (`check-lint.log`) |
| `pnpm -s format:check` | 0 | "All matched files use Prettier code style!" (`check-format.log`) |
| `pnpm -s typecheck` | 0 | clean (`check-typecheck.log`) |
| `node tools/phi-guard.mjs` | 0 | "PHI guard: 1231 files clean" (`check-phi.log`) |
| `node tools/card-check.mjs` | 0 | "Task card check: 3 cards clean" (`check-card.log`) |
| `node tools/decisions-check.mjs` | 0 | "355 markers clean, 95 naming their row and 260 by rule" (`check-decisions.log`) |
| `git diff --check 37b2465..HEAD` | 0 | nothing (`check-diff.log`) |
| `gitleaks git --redact --exit-code 1 --log-opts="37b2465..HEAD" .` | 0 | after every commit, the last at c509508: "no leaks found" |
| Phone, whole, once, under the lock: `tool/format_check.sh && flutter analyze --fatal-infos && flutter test` | 0 | 331 files formatted, 0 changed; "No issues found!"; 4373 passed, 29 skipped, none failed (`phone-suite.log`, 12:43 to 12:56) |
| This round's bites (`bites.json`, 19) | 0 | 30 test runs, all BITES on an assertion (`final-bites-own.log`) |
| Earlier bites (`bites-earlier.json`, 93; 87 run) | - | 133 of 135 test runs BITES; r1-same-size re-pointed and BITES; r-guard a time-out (above) |

The phone suite's 4373 are w2fix-r4's 4312 and this round's 61: `focus_ring_test.dart` 89 -> 113,
`correction_sheet_test.dart` 21 -> 57, `note_screen_test.dart` one more. No test outside my files failed, so none
was changed for a failure.

## Signatures and shared files

- `apps/mobile/lib/design/widgets/focus_ring.dart`: no public name or signature changed (`FocusRing`, `FieldRing`
  and the rest as at base). Private only: `_Place` loses `shows` and gains `position`, `lead`, `width` and `way`;
  `_still(position, pixels)`; `_RenderRing._bringBack`, `_lastLook`, `_way`, `_parked`; `_routeOf(node)`.
- Test helpers: no shared helper changed (`tab_kit.dart`, `encounter_kit.dart` untouched). In
  `focus_ring_test.dart` (file-local): `linesAbove` gains `int rows = 30`; new fixtures `_Opener`, `_Sections`,
  `dialogWith`, `pageWith`, `pressWithKeys`, `pressEnter`; `_RenderJumpy` moves its child only with each frame laid
  out.

## Tests outside `test/design` changed (all allowed by the brief)

- `test/features/encounters/correction_sheet_test.dart`: additions only (V4-1's sizes and sweep), and an import of
  `FieldTheme`.
- `test/features/encounters/note_screen_test.dart`: one case added (V4-3, the 200% glide).
- `test/features/encounters/summary_screen_test.dart`: the line-556 comment only (4f6b355).

## Stale design lines (docs/** not touched)

`docs/design/phase-6-orders-inventory-alerts.md`:
- Line 13 (Status): "IF The focus ring | Not started | Nothing (wave 2)": the ring and its keyboard rules have been
  built through five rounds on the wave 2 branches, not yet on the PR.
- Line 294 (2.3, risk 15) and line 841 (13.3, "The phone's focus ring at 3:1 in the three themes | 2.3 | IF-ring"):
  the ring's colour only. No line names what IF-ring now also owns: Tab's reveal with room for the ring, the Tab
  wrap within a route, and the rule that brings the control the keyboard is on back in sight (R1, as built here).
  There is no "As built (IF)" paragraph in 2.3.
- Line 881 (the IF-ring card): its files leave out `phone/design/widgets/focus_ring.dart` and
  `phone-test/design/tab_kit.dart`, `tab_order_test.dart`, `tab_round_test.dart`; its words cover the drawing only.

## What could not be done

- No case for two of `_bringBack`'s drops (the control left the tree, the ring left the tree): no build runs
  between the look (post-frame) and the next frame's transient callbacks, so neither can happen in Flutter's frame
  order. Kept as guards.
- r-guard fails by a `pumpAndSettle` time-out, not an assertion in the case's body (above); r1-guard holds the same
  case on an assertion.
- The three limits above are not fixed: none is in a card, and each is the same at base and without the ring.
- No screen touched: IF-keep's screens are listed above, read only; verify-r4's screens probe is unchanged.

## Open questions

1. Kept-alive rows past the cache room (limits, first): the ring scrolls 56 px from a stale offset for a row the
   list no longer lays out, as at base. Refuse a control its list does not paint in `_placeOf`, as `_ring` does
   (no scroll, as without the ring), or leave it?
2. Nested scroll views (limits, second): the rule keeps the control in sight in its nearest scroll view only. Should
   it walk the scroll views round it, as Flutter's `showOnScreen` does, each with its own place and conditions?
3. The phone turning (limits, third): the focused control can lie out of sight in landscape until the next Tab.
   Flutter keeps the offset; the rule refuses a width change on purpose. Keep as is?
4. The departure: `_bringBack` is also dropped when the keyboard was put down between the look and the next frame
   (the rule's subject is a control the keyboard is on). The doc's drop list says so; the card's text does not.
5. "A route above" is read as any route the focus went to, tested as no longer active (`Route.isActive`), not as
   above; the focus put back on the control by code as the route closes counts as getting it back.
6. For IF-keep (the survey above): the flags sheet's "Flags saved." goes in above Change flags as the screen puts
   the focus back with a scroll of its own after the ring's look (`_focusAfter` -> `focusInView`); the ring then
   drops its bring-back (the list scrolled), and the screen's scroll leaves the button at the foot without the
   ring's room. verify-r4's New patient case (Create patient pressed with nothing filled) fails at base and head on
   the probe's own finder ("Bad state: No element" in its `pressRefused`), so it says nothing of the screen either
   way.

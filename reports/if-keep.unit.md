# IF-keep: a control keeps its focus when a line or row goes in above it

Worktree `/home/user/sineobex/.claude/worktrees/p6-if-keep`, branch `p6/if-keep`, base
e4b9c56c6d7cf6c3027dcad124001d6f0446a370. Backup pushes to `claude/p6-wip-if-keep`.

(Written as the unit goes; the sections below fill in as each step lands.)

## First: a control's own state is handed to another control

A list (and a Column, by its scan from the top) matches unkeyed children by place and type. Where
children of one kind follow each other, a child that goes in above gives each row below it the next
row's widget: the element, with everything it keeps of its own (its focus node, an InkWell's state,
an open section, a text box's own controller), stays where it was and shows another record.

Shown on the chart (probe `probes/ifkeep_handover_test.dart`, log `probes/handover-base.log`, exit 0,
Day, 200% text and 320 px alike): the keyboard is on the open problem "Demo: cough"; a problem whose
title sorts above it, "Demo: abscess", goes in (added elsewhere on the phone, as a sync's would). After
it: **the same focus node, the same TalkBack node (115), now on "Demo: abscess"**: the ring stays where
it was, TalkBack reads "Demo: abscess, Ongoing, …", and Enter opens the other problem. The row's own
focus node (each `_ProblemRow` is an InkWell that makes its own) went to the other record.

The same holds wherever rows of one kind repeat with nothing keyed: the chart's problems, allergies and
street names, a visit's notes (encounter screen and visit screen), the Patients results and flagged
rows, Needs attention's cards (a builder list: a card resolved above the focused one gives the focused
card's element, and its "Keep mine" focus, to the next change's card), the note type list's rows, the
Referrals sheet's rows, intake's street names and allergies. The keys this unit adds (by record ID)
make each row follow its record. Choose a PIN's two fields make their own focus nodes too and sit two
rows apart, the size of the refusal and its gap, so the element of "Type it again" is given "New PIN"
when the refusal goes in; its focus is not handed over only because a field's Enter (TextInputAction
done) takes the focus off the field first (probe run, first version of the handover probe).

## Step 1: shown first, at base

Probe `<scratch>/p6/if-keep/probes/ifkeep_show_test.dart`
(copied into `test/design/` to run, then removed), log `probes/show-base.saved.log`, exit 0, 12 cases.
Each case puts the keyboard's focus on the button with Tab, presses Enter (or brings in a sync), and
prints where the focus ends and TalkBack's node for the button before and after.

| Case (Day, 200% text, 320 px alike) | Focus before | Focus after | TalkBack node of the button |
|---|---|---|---|
| Choose a PIN: Save PIN pressed from the keyboard, the PINs differ ("The two PINs don’t match." goes in above) | Save PIN | the **New PIN** field | 56 → 62 (old node gone) |
| Add problem: Add problem pressed with no status ("Choose New or Ongoing." goes in above) | Add problem | **Choose on the calendar** (the keyed date field moved down into the button's place; the button's row was dropped) | 170 → 184 (gone) |
| Addendum sheet: Add addendum pressed with nothing written (a frame drawn between press and refusal, as a phone draws one) | Add addendum | the **Addendum** field (the button turned busy and gave up the focus before the refusal came back) | 147 → 152 (gone) |
| Summary: a sync brings in a teammate’s change to a note while the keyboard is on **Save & Close** ("This note changed. Read it again." goes in above the recap) | Save & Close | **Complete** (keyed `summary.complete` moved down into Save & Close's place; Save & Close's row was dropped) | 115 → 124 (gone) |

At 200% text the notice above the recap is not even built (it is off screen, past the list's cache),
and the focus still moves: the line's place shifts every row below it by index.

Why: a list matches its unkeyed rows by place. A line that goes in above a row gives the row's place
to another widget: the row is built anew (a new element, a new focus node, a new TalkBack node) or
dropped, and a keyed row that moves down takes the place of the row it lands on. The focus a keyboard
left there goes to the scope's previously focused node.

## Continued (Dec 9): the uncommitted work judged, and the Referrals sheet's failure at 200% text

A second session took the unit over at `7037c79` with nine files uncommitted (keys in seven encounter
files, step 4's check in `app_harness.dart`, `row_keys_test.dart` new). It saved them first
(`cont/uncommitted-at-start.patch`, `cont/at-start/`) and changed nothing of them until judged.

**The failure is Flutter's, reached through one key: the Referrals sheet's Add referral form
(`referrals.add`).** Bisected with the check off (`cont/runref.sh`, logs `cont/A-nocheck.log`,
`cont/B-nocheck-noadd.log`, `cont/C-nocheck-nolines.log`): all keys on, it fails; the referral lines'
keys out, it fails; only `referrals.add` out, it passes. A per-frame probe of the case
(`probes/ifkeep_referrals_frames_test.dart`, log `probes/referrals-frames.log`) shows where: not at the
refused "Mark entered in error" (line 113) but at the next one, which marks the referral and closes the
dialog. In that one frame:
1. the dialog's answer puts "Referral marked entered in error" and its gap in at the top of the sheet's
   list, so every keyed row below moves two places down, the form from row 6 to row 8;
2. Flutter clears a moved row's layout offset ("no longer accurate", `SliverMultiBoxAdaptorElement.performRebuild`)
   and gives it the old offset of its new place only when a live row stood there; row 8 had none;
3. the focus comes back to the sheet's last focused node, the Add referral Details box (typed in before),
   so the box keeps its row alive; at 200% text the moved row now lies past what the list lays out, so
   it goes to the list's keep-alive bucket unlaid, its offset still null;
4. the box, given the focus, shows its caret after the frame (`EditableTextState._scheduleShowCaretOnScreen`
   -> `RenderObject.showOnScreen`), and `RenderViewportBase.getOffsetToReveal` reads every parent
   sliver's `childScrollOffset(child)!` (viewport.dart:1098): null for the moved row.

Shown on a synthetic list (`probes/ifkeep_keepalive_move_test.dart`, log `probes/keepalive-move.log`):
a keyed row holding a focused text field, scrolled away (kept alive, not laid out), a line goes in above:
the row moves to index 22 with `layoutOffset=null`, and the next keystroke throws the same
`_TypeError` at `viewport.dart:1098:63` (the text is taken; the caret isn't brought into view).
Unkeyed, the same row is dropped instead: no error, but the field loses its focus and its own state.
Any keyed row holding a text field can meet this, only when its focused field lies past what the list
lays out as a line goes in above (a person scrolled away with the keyboard up, then a line comes, then
they type; or, as here, the focus coming back to the field in the frame the line goes in). In release
the error is reported (`error_redaction.dart` reports its type) and the caret not revealed.

A key can't avoid it: the row's place changes by however many lines go in. So the Referrals sheet's
Add referral form stays unkeyed, as at base (its focus and typed Details are still lost when a
referral or the sheet's notice goes in above it), and the check names that one row as its exemption,
with the reason. The form needs a sliver of its own below the list (a `CustomScrollView` with the
referrals in a `SliverList` and the form in a `SliverToBoxAdapter`), or Flutter's fix, to be kept
safely: that is more than a key, so it is an open question for the coordinator.

## Continued (Dec 9): the visit screens and Needs attention keyed

- `201ca20` Key the visit screens' rows (encounter page, visit, note page, note types, New visit, correction,
  referral and referral date sheets, patient finder, Notes to finish, co-sign and attest queues). Cases, from
  the keyboard, Day and 200% text: Add another note type (back from the new note, its row above the button),
  Remove this note refused (back from the question, refusal above the notes), Reopen refused, Add or remove
  notes (back from the encounter page, a note added above). The Referrals sheet's form row stays unkeyed
  (named exemption in the check, comment at the row).
- `56ade3f` Key Needs attention's cards (by change, by notice; Choose the visit's tiles by visit) and give its
  `ListView.separated` a `findItemIndexCallback`. Case: a sync brings a correction's refusal above the notice
  the keyboard is on; the focus, the ring and TalkBack's node stay.

### Found: a keyed row moved past what the list lays out has no place (Flutter), so the ring can't show it

Three of the route/sync cases fail `expectRinged` at 200% text only. In each the focus stays on the same
node (the keys hold), but the control's rect reads NaN once the row has moved (probe logs:
`cont/enc-routes-probe.log` (Add another note type: `16,792,374,840` before, NaN after),
`cont/visit-routes-probe.log` (Add or remove notes, the same), `cont/attention-probe.log` (Needs attention's
notice: `59.5,747,323.4,795` before, NaN after)). The row is keyed and focused, so it is kept alive; it moved
to an index past the list's laid-out range; `SliverMultiBoxAdaptorElement.performRebuild` sets a moved child's
`layoutOffset` to null unless a live element stood at its new index, and the list then puts it in its
keep-alive bucket without laying it out. The ring keeps in sight only a control with a place (`_hasPlace`),
so it leaves it; the person sees no ring until they scroll to it. This is the same mechanism as the Referrals
sheet's crash (there EditableText's caret reveal reached `getOffsetToReveal` with the null offset and threw).
At the base the focus was lost altogether in each of these (the row was rebuilt as another widget), so the keys
are still the better state; what is missing is the ring's (or Flutter's) part: when the focused control has no
place but sits kept alive in a list, have the list lay it out (for example by jumping the list toward the
control's index, or by scrolling by the rows' estimated extent) before revealing it. The three cases' 200% runs
check the focus only, with a comment naming this; Day runs check focus, ring and TalkBack's node.

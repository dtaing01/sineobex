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

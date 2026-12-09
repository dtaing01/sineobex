# IF-keep: a control keeps its focus when a line or row goes in above it

Worktree `.claude/worktrees/p6-if-keep`, branch `p6/if-keep`, base
e4b9c56c6d7cf6c3027dcad124001d6f0446a370. Backup pushes to `claude/p6-wip-if-keep`. Work folder
`<work>/if-keep/`: the paths `probes/`, `cont/` and `audit/` below are in it.

Status: done, at `035df99` (28 commits). The unit wrote the sections up to "Found: a keyed row
moved past what the list lays out" as it went. At the end the harness refused its write of the
whole file, so everything after "The unit's final output" below is what it returned instead:
each step's card, its checks, its open questions, what other units will meet and the design lines
it found stale. The coordinator wrote that part here at the landing, unchanged but for the layout
and the scratch paths, and corrected the addendum row of step 1's table, which the verification
found wrong (its F1).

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

Probe `<work>/if-keep/probes/ifkeep_show_test.dart`
(copied into `test/design/` to run, then removed), log `probes/show-base.saved.log`, exit 0, 12 cases.
Each case puts the keyboard's focus on the button with Tab, presses Enter (or brings in a sync), and
prints where the focus ends and TalkBack's node for the button before and after.

| Case (Day, 200% text, 320 px alike) | Focus before | Focus after | TalkBack node of the button |
|---|---|---|---|
| Choose a PIN: Save PIN pressed from the keyboard, the PINs differ ("The two PINs don’t match." goes in above) | Save PIN | the **New PIN** field | 56 → 62 (old node gone) |
| Add problem: Add problem pressed with no status ("Choose New or Ongoing." goes in above) | Add problem | **Choose on the calendar** (the keyed date field moved down into the button's place; the button's row was dropped) | 170 → 184 (gone) |
| Addendum sheet: Add addendum pressed with nothing written ("Write the addendum first." goes in above, two rows of the sheet's list) | Add addendum | the **Addendum** field (the button's row was built anew in its new place. Corrected at the landing: this row first said the button turned busy before the refusal came back, but the empty check refuses before its first wait, so no frame draws the button busy, as `7037c79` says) | 147 → 152 (gone) |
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

## The unit's final output
Returned by the unit when it finished, at `035df99`; laid out here by the coordinator.

### Step 1: shown at base (done)

**What was done.** Shown at base e4b9c56 by a probe, from the keyboard, in Day, 200% text and 320 px alike. Probe: <work>/if-keep/probes/ifkeep_show_test.dart. Log: <work>/if-keep/probes/show-base.saved.log (12 cases, exit 0).

Where the focus went:
- Choose a PIN's Save PIN, with two PINs that differ: to New PIN. TalkBack's node for the button changed from 56 to 62.
- Add problem with no status: to Choose on the calendar (170 to 184).
- The addendum sheet's Add addendum with nothing written: to the Addendum field (147 to 152).
- The summary's Save & Close, when a sync brings 'This note changed. Read it again.' above it: to Complete (115 to 124).

Cause: a list matches unkeyed rows by place. A line going in above gives the button's place to another widget, so the button's row is rebuilt or dropped, and a keyed row moving down takes its place.

A second probe shows a control's own state handed to another record (<work>/if-keep/probes/handover-base.log). On the chart, the focus node and TalkBack node 115 of 'Demo: cough' end up on 'Demo: abscess', and Enter opens the other problem.

**Tests.** Each case runs in Day, 200% text and 320 px (runs.first, runs[3], runs[4]). It checks that the focus node is the same, that the ring shows (expectRinged), and that TalkBack's node and label are the same.
- app_flow_test.dart: 'Save PIN, the two PINs differ'
- add_problem_screen_test.dart: 'Add problem pressed from the keyboard with no status keeps the focus, ringed, and its TalkBack…'
- addendum_sheet_test.dart: 'Add addendum pressed from the keyboard with nothing written keeps the focus, ringed, and its…'
- summary_screen_test.dart: 'a sync bringing in a teammate’s change while the keyboard is on Save & Close leaves the focus…'

**Bites.** k-pin-save, k-add-problem, k-addendum-add and k-summary-save-and-close each take out one key. Each test then fails on a TestFailure ('Expected: true / Actual: <false>', with the focus on another control).

**Departures.** None. The probes stay in the scratch directory and are not committed.

### Step 2: every place a line or a row can go in above a Tab stop (done)

**What was done.** Every place where a line or row can go in above a Tab stop, under lib/features and lib/design/widgets, has a verdict.

- **Lists.** Every ListView and SliverList, by screen (<work>/if-keep/audit/lists-enc.txt, <work>/if-keep/audit/lists-pat.txt). The table gives what comes and goes, the controls after it and the keys. Every row is now keyed except the one named exemption. The only builder list, Needs attention's ListView.separated, got findItemIndexCallback.
- **Columns.** 51 listed (<work>/if-keep/audit/columns-final.txt); 25 have something that changes above a control. In each, the control is keyed, or the unkeyed control it relies on is last or the only one of its kind, or the changes come from one fixed value.
- **for-loops in children lists.** 65 (<work>/if-keep/audit/forparents.txt). 20 are ListView rows, which the check holds. Of the other 45:
  - 14 keyed by this unit;
  - 3 keyed already, or through their fields' keys;
  - 10 with no Tab stop among their items;
  - 16 fixed while the screen is open, or by the definition (group_field.dart:115 FieldsInRow only while no row group has a conditional field; see open questions);
  - 2 judged low risk.
- **Wraps and Rows with controls.** 12 sites (<work>/if-keep/audit/others-final.txt).
- **Busy flags.** 15 `_busy ? null` sites in 10 handlers. The correction sheet already checks first. note_type_list's _add checks only after the online Red flags read. The others are refused by their read or write itself, so they stay as they are.

State handed over beyond focus, shown first and then keyed:
- the chart's problem rows (the probe in step 1);
- a choice's Other box: NoteTextField was remade, its typed text flushed and the soft keyboard dropped (choice.other, e627b1d);
- the note's read view: a correction's new answer, entry or section above sent the keyboard to another answer's Correct (dae2182).

**Tests.** - row_keys_test.dart:313 'a Column keeps an unkeyed control through one change at either end, not through two at once': the both-ends claim.
- The check run after every frame of the whole phone suite at 05f0e70 (+4569 pass): 689 lines, all from synthetic lists in design tests, none from a list the app makes.
- choice_field_test.dart: 'a refused pick’s line, coming and going above the box the keyboard is in, leaves the keyboard…'
- note_read_view_test.dart: 'an answer, an entry or a section a correction brings in above the Correct the keyboard is on…'

**Bites.** Each fails on a TestFailure ('Expected: same instance as FocusNode…'):
- k-choice-other;
- k-read-item, k-read-section and k-read-entry;
- k-attention-index-callback (the builder list's callback taken out).

**Departures.** Found late. The Column pass looked only for a control among a Column's own children, so it missed controls passed in by callback: the read view's Correct, which comes through itemAction. A pass over every for-loop found them, and dae2182 keyed them. Nothing at run time checks Columns the way expectRowsKeyed checks lists (open question).

### Step 3: the fix (done)

**What was done.** The fix:
- Keys only, on each list's own child, named <screen>.<control> or by record ID, in 32 files under lib/features (none in lib/design/widgets).
- One index callback: Needs attention's findItemIndexCallback.
- Home's tiles keep alive (step 6).

No key changes what a screen shows, Tab's order or TalkBack's: the walks and both semantics probes are the same at base and at the head.

The Referrals sheet's Add referral form (_AddReferral) stays unkeyed. Keyed, it would move with the lines a referral adds. At 200% text Flutter gives a moved row it hasn't laid out a null layoutOffset (SliverMultiBoxAdaptorElement.performRebuild), and the focused Details box then throws a _TypeError at viewport.dart:1098 when it shows its caret. Shown on a synthetic list (<work>/if-keep/probes/keepalive-move.log) and frame by frame on the sheet (<work>/if-keep/probes/referrals-frames.log). So, as at base, a line going in above the form still takes its focus and its typed Details.

**Tests.** The cases in steps 1 and 5. Every screen's own checks now hold the keys through expectGuidelines.

**Bites.** All 45 in <work>/if-keep/bites.json. Each of the 39 k-* bites takes out one key, the index callback or the keep-alive.

**Departures.** The addendum's empty check was not moved before its busy flag, although the brief named it. The repository's check (lib/encounters/note_actions.dart:73, private `_addendumEmpty`) runs before its first await. So the refusal arrives in a microtask, before any frame draws the button busy, and the button never gives up the focus. What moved the focus at base was the refusal's line above the button, and the key addendum.add fixes that (the case runs in Day, 200% and 320). Moving the check would copy the repository's private words into the screen and change nothing today.

Also, the Add referral form is left unkeyed, as the check's one named exemption.

### Step 4: the check (done)

**What was done.** expectGuidelines (apps/mobile/test/helpers/app_harness.dart) now calls the new public `void expectRowsKeyed()`. Its failure names the stop, the row (widget and file:line) and the list.

The rules:
- **Children lists.** A Tab stop's row needs a key of its own, not a key inside an unkeyed Padding, and no other row may have the same key.
- **Builder lists.** The row needs a key, and the delegate needs an index callback.
- **Nested lists.** A stop in a keyed row of an inner list, inside an unkeyed row of an outer list, fails on the outer row.
- **Flutter's own lists** are left out: a list counts only when a widget the app made (debugIsWidgetLocalCreation) lies between the list and the stop. This leaves out the date picker's grids and menus.
- **One exemption**, by name and with its reason: `_AddReferral in lib/features/encounters/referrals_sheet.dart`.

It is strict, as the brief asks. A sweep after every frame of the whole suite found no list the app makes that fails it. The one synthetic page in an existing test that it failed is pumpField's list (apps/mobile/test/features/forms/forms_test_helpers.dart), whose one row is now keyed 'pumpField.child'.

**Tests.** apps/mobile/test/design/row_keys_test.dart.

Group 'the check':
- 'a Tab stop in an unkeyed row of a children list fails, naming the stop and the list'
- 'every screen’s guidelines hold it: expectGuidelines fails the same row'
- 'the same row with a key passes'
- 'a button keyed inside an unkeyed Padding fails: the key that counts is the row’s own'
- 'a builder list fails without an index callback, keyed rows or not, and passes with one'
- 'two rows with one key fail: the list finds the first by it'
- 'a stop nested in a keyed row of a list inside an unkeyed row of another fails on the outer'
- 'Flutter’s own lists are left out: the date picker’s year grid and its days'

Group 'why: a line or a record that goes in above a row':
- a line above the button, keyed and unkeyed;
- rows of one kind with a record above;
- the Column's both-ends case;
- 'a press from the keyboard reaches the keyed button after the line goes in'.

**Bites.** All bite: r-guidelines-call, r-flutter-lists, r-index-callback, r-same-key, r-outer-list and r-left-unkeyed. Five screens' keys bite through the check's own words: k-flags-choose-level, k-intake-alias, k-picker-hit, k-patients-hit and k-choose-flag.

**Departures.** None. The pumpField key sits in a shared helper outside the screen tests, as step 4 allows for a synthetic page the check fails.

### Step 5: the cases (done)

**What was done.** Every case also runs its screen's own checks.

**The step-1 screens**, in Day, 200% text and 320 px, checking the focus, the ring and TalkBack's node and label: Save PIN, Add problem, Add addendum, and the summary's sync case.

**Every route on the fifth round's list**, from the keyboard, in Day and 200% text:
- Chart: Change flags with both choosers (flag_sheet_test), Add street name, Add allergy.
- Problem: Mark as Resolved, Still has this?, Entered in error.
- ID card: Make a new card.
- Visit: Reopen, Add addendum, Open the note, Add or remove notes, Correct (035df99).
- Encounter: Add another note type, Remove this note.
- Edit details: Remove on a street name.
- The Referrals sheet's Entered in error removes its own button, so there is nothing to keep.

**Sync and record cases**, in Day (some also 200% and 320 px):
- a problem going in above the one the keyboard is on (also 200% and 320 px);
- a problem's status move synced in;
- TalkBack's node after a status move;
- a refusal going in above Needs attention's notice (also 200%);
- Notes to finish coming in above the co-sign tile;
- a visit or referral coming in on the timeline;
- a risk level synced in on Patients;
- a duplicate candidate a later check puts above.

**Form cases**, in Day: a conflict's choices, an entry, a system band, a labelled group, a grid row, an Expand, a refused pick's line, and a correction's answer, entry or section.

**Sign in's Continue**, nothing typed, in Day and 320 px.

**Tests.** The screens' test files under apps/mobile/test/features/:
- app_flow_test, add_problem_screen_test, addendum_sheet_test, summary_screen_test;
- patient_screen_test, flag_sheet_test, problem_screen_test, id_card_screen_test;
- visit_screen_test, encounter_screen_test, needs_attention_test, queue_screen_test, profile_timeline_test;
- intake_screen_edit_test, intake_screen_test, patients_screen_test, patient_picker_test;
- forms: choice_field, field_host, note_form, note_form_entries, note_form_normal, note_read_view.

The whole phone suite passes at the head: +4576 ~29.

**Bites.** Each step-1 case, and most route and sync cases, has a k-* bite that fails on an assertion. Four visit route cases have no bite of their own: Reopen, Add addendum, Open the note and Correct. Correct needed no key, because what a correction adds lands below the note.

**Departures.** Three 200% runs check the focus only, not the ring or TalkBack's node:
- encounter_screen_test: Add another note type;
- visit_screen_test: Add or remove notes;
- needs_attention_test: the notice.

In each, the keyed row moves past what the list lays out. Flutter gives it a null layoutOffset, so the ring has no place to show. The control's rect is fine before and NaN after:
- <work>/if-keep/cont/enc-routes-probe.log
- <work>/if-keep/cont/visit-routes-probe.log
- <work>/if-keep/cont/attention-probe.log

The brief says this part is the ring's ('that is the ring's, not yours'), so it is reported with each screen and probe. Sign in's Continue, an extra case beyond step 1's screens, has no 200% run for the same reason (comment at app_flow_test.dart:169-171); the focus stays on Continue.

### Step 6: Home's tiles (done)

**What was done.** _TilesState (apps/mobile/lib/features/encounters/home_tiles.dart) now uses AutomaticKeepAliveClientMixin (wantKeepAlive true, super.build). Home is a ListView(children:), so the tiles keep their element and their last answer while Home is open, and the server is asked no more often. I chose this over keeping the answer outside the element because it is three lines and keeps the state where it was.

The tiles are keyed home.notesToFinish, home.cosign and home.attestation. Home at 200% text is back in tab_order_test's round group: every stop once a round, both ways.

**Tests.** - tab_order_test.dart: 'Home, from the bar (day, 200% text)', in the round group.
- queue_screen_test.dart: 'at 200% text, scrolled far past and back, the tiles show at once and the server is asked no more often'.

**Bites.** k-tiles-keepalive (wantKeepAlive => false) fails both tests on a TestFailure. The round's expected list starting 'NavigationDestination "Home"' and ending 'InkWell "Sign out"' no longer matches, and the tiles test finds 0 widgets with the text "2 visits".

**Departures.** None.

### Checks

Everything below is at the head 035df99f694b26b4906b3da4252a97a60f9cf0c0. The worktree is clean, and the backup branch claude/p6-wip-if-keep is at the same SHA.

**Suites, each under the lock**
- Whole phone suite: exit 0 at 22:24 UTC.
  - Command: `flock ci.lock sh -c 'cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test'`
  - Format: 'Formatted 332 files (0 changed)'. Analyze: 'No issues found!'. Tests: '+4576 ~29: All tests passed!' in 10:22.
  - Log: <work>/if-keep/suite-final4.log
- tools/live-sync.sh: exit 0. Each file said 'All tests passed!': live_api_test +12, live_patients_test +9, live_domain_test +6, live_encounters_test +1, live_presets_test +1. Log: <work>/if-keep/live-sync-final.log
- An earlier run at 05f0e70 (<work>/if-keep/suite-final3.log) was cut off when its session stopped. Its 'Bad state: Cannot add event while adding stream' lines come from the runner shutting down, not from a failing test.

**Common checks, each exit 0**
- pnpm -s lint
- pnpm -s format:check ('All matched files use Prettier code style!')
- pnpm -s typecheck
- node tools/phi-guard.mjs ('PHI guard: 1232 files clean')
- node tools/card-check.mjs ('Task card check: 3 cards clean')
- node tools/decisions-check.mjs ('359 markers clean, 99 naming their row and 260 by rule')
- git diff --check e4b9c56..HEAD
- `gitleaks git --redact --exit-code 1 --log-opts='e4b9c56..HEAD' .` ('no leaks found'), run after every commit, the last at 035df99.

**Bites: 45 of 45 bite, in 47 test runs**
- Bites file: <work>/if-keep/bites.json
- Table (each bite's line taken out, its tests and what they said): <work>/if-keep/bites-table-final.md
- 42 ran at e627b1d. k-read-item, k-read-section and k-read-entry ran at dae2182. 035df99 only adds a test.
- Runner: <work>/if-keep/tools/runbite3.py. It works in archive copies of the head, applies each bite alone and restores the file byte for byte. A bite counts only when the test exits non-zero, every exception is a TestFailure, and nothing failed to compile or load. tools/bites.mjs isn't in the tree at this base, and it needs a git worktree.
- Earlier units' bites on files this unit changed: 24 of 24 bite (30 runs) at e627b1d (<work>/if-keep/bites-earlier-final.out). None of them names a file that dae2182 or 035df99 changed.
- Two earlier bites had this unit's key added on their 'old' line: r4-add-node (encounter.addNoteType) and r2-preferred-wrapper (intake.preferred). Both are re-anchored with the key and bite at the head (<work>/if-keep/bites-earlier-reanchored.json).

**What kept working (base against dae2182, whose code the head has unchanged)**
- Tab's walks (verify_r_order_test, exit 0, +50): 90 of 90 are the same once the key each line prints is stripped (<work>/if-keep/co/walkdiff-dae-nokeys.txt).
- verify_r_semantics_test (exit 0, +6): the same 164 SEM lines.
- verify_r3_semantics_test: the same 291 SEM lines. It exits 1 (+10 -2) at base and at the head alike: the same two cases fail on the probe's own 'Bad state: No element'.

**Not run**
The DB, API, forms and portal suites: nothing outside apps/mobile/ changed. 59 files changed (+2502 -93): 32 in lib/features (none in lib/design/widgets) and 27 in test.

### What other units will meet

- expectGuidelines (apps/mobile/test/helpers/app_harness.dart) now ends with the public `void expectRowsKeyed()`. Any new screen or row with a Tab stop in an unkeyed list row fails its screen's checks. The fix is to key the list's own child by its role or record, and to give a builder list findChildIndexCallback or findItemIndexCallback.
- pumpField's one row is keyed 'pumpField.child'.
- home_tiles.dart's _TilesState keeps alive and its tiles are keyed, so I5-home's Supplies to restock tile needs a key of its own.
- note_read_view.dart's private _Items now takes a key. Nothing public changed.
- Nothing of I1a's or I1b's was touched.

### Open questions

1. The Referrals sheet's Add referral form (_AddReferral, referrals_sheet.dart) needs a sliver of its own before it can be keyed safely: a CustomScrollView with the referrals in a SliverList and the form in a SliverToBoxAdapter. A Flutter fix would also do. Until then, a referral or the sheet's notice going in above the form takes its focus and its typed Details. This is more than a key: who does it, and when?
2. The ring's part of the Flutter limit (focus_ring.dart, IF-ring's file): when a focused control is kept alive in a list but has no place, because it moved past what the list lays out, the list should lay out toward the control's index before revealing it. Until then, at 200% text, no ring shows after Add another note type, Add or remove notes, Needs attention's notice or Sign in's Continue until the person scrolls.
3. Add another note type (note_type_list.dart _add) checks only after `await _redFlags.finished`, the online Red flags read. So its busy button gives up the focus before a refusal can come back. Checking first would change the screen's flow, so this isn't a key. Should it change?
4. After a problem's status move, the current status isn't a Tab stop, so the keyboard drops to Back. The keyed rows keep TalkBack's node on the row. Where the keyboard should land is a screen decision.
5. Should the addendum's empty check move before its busy flag anyway, in case the repository ever awaits before checking? Today it would change nothing.
6. Should Columns get a run-time check like expectRowsKeyed? The Column audit is by hand, and it missed controls passed in by callback (the read view, found late). Without such a check, an edited Column can bring the fault back with no test failing.
7. Out of this unit's scope: grid_field.dart switches between Column and Row at a width and remakes its cells. group_field.dart's FieldsInRow wraps each field in an unkeyed SizedBox, which is safe only while no row group has a conditional field. None of the five shipped row groups has one, and the portal doesn't author showWhen. If one ever did, a field appearing earlier in the row would remake every field after it. Keying each SizedBox by its child's key would close this.
8. Two for-loops are left unkeyed as low risk. intake_screen.dart:1671 (the things to fix) changes only at Save, where the focus is. problem_field.dart:344 (_Match) changes as the box above it is typed in, or once when the code list loads.

### Design lines found stale

Line numbers are at the unit's base.

- docs/design/phase-6-orders-inventory-alerts.md:13 (Status) says 'Left: IF-keep (wave 3)…'. IF-keep is built at 035df99 (28 commits).
- docs/design/phase-6-orders-inventory-alerts.md:309 (IF-ring's known limits) should add two things. First, a keyed row moved past what its list lays out has no place until it is laid out, so the ring can't show it: three 200% route and sync cases, and Sign in's Continue. Second, a focused text field in such a row throws when EditableText reveals its caret (viewport.dart:1098), which is why the Referrals sheet's Add referral form stays unkeyed.
- docs/design/phase-6-orders-inventory-alerts.md:616 (every phone screen's checks) should add that a Tab stop in a list's row must sit in a row keyed by its role or record, and that a builder list needs an index callback. expectGuidelines now holds this through expectRowsKeyed().
- docs/design/phase-6-orders-inventory-alerts.md:837 (shared files): app_harness.dart's edit landed in IF-keep's own commits (37cda52, 642e8d2), with one named exemption. forms_test_helpers.dart (pumpField's row keyed) and tab_order_test.dart (Home's 200% run) were changed too.
- docs/design/phase-6-orders-inventory-alerts.md:897 (13.4, IF-keep's row) says ListView(children:) only. As built: the check also covers builder lists (with index callbacks) and nested lists; Columns, Wraps, Rows and for-loops were audited by hand and keyed; there is one exemption; the step-1 cases run in Day, 200% and 320, and the routes in Day and 200%, with three 200% runs checking the focus only. The row also lacks Home's tiles' keep-alive (step 6).
- docs/design/phase-6-orders-inventory-alerts.md:627 and :998 (I5-home's Supplies to restock tile): the tile goes in among Home's keyed, kept-alive tiles, so it needs a key of its own or expectRowsKeyed fails Home.

## What the verification found (added at the landing)

The verification (`<work>/verify-ifkeep/verify.md`) judged steps 1 to 9 sound but for five findings.
F1 was this report's gaps, closed above, and its addendum row, corrected above. The fix round
IF-keep-fix takes the other four. F2: at 200% text a keyed control pushed past what its list lays out
keeps the focus, out of sight, with no ring and no TalkBack node. The verification showed this on Sign
in's Continue and the problem screen's Still has this?, and the tests skip the ring at 200% for it on
seven routes. F3: the Referrals sheet's Add referral form, left unkeyed, loses the focus on a second add
from the keyboard, and a sync that brings a referral in above it erases the Details being typed. F4:
the check's exemption covers every list in that file. F5: after a person's own status move from the
keyboard, the focus goes to Back. Four of the 200% skips that send the reader here have no probe of
their own above: Still has this? and Entered in error on the problem screen, the ID card's Make a new
card and Edit details' Keep street name. F2's fix removes those skips. Where the focus goes after a
person's own status move is F5's to settle.

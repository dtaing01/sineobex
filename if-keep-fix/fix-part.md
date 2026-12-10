## Your unit: IF-keep-fix, the fix round of IF-keep's verification

IF-keep keys every list row a line or a row can go in above, so the control keeps its focus, and
TalkBack's, when a refusal, a notice or a record goes in above it. It also added a check to every
screen's guidelines, `expectRowsKeyed` in `apps/mobile/test/helpers/app_harness.dart`: a Tab stop in
an unkeyed list row fails. It is the design's 13.4 IF-keep row, and 2.3's "As built (IF-keep)".
It was built in the worktree `p6-if-keep` from `e4b9c56` to `035df99` (28 commits) and verified
independently. It landed on the PR branch with I1b's last two fix rounds, cherry-picked unchanged;
{{BASE}} is that landing as pushed, and this worktree starts there. The verification judged IF-keep
sound but for five findings. The coordinator closed the first (the report's gaps) at the landing. This
round takes the other four, F2 to F5, and one of its questions, and one finding of I1b-fix3's
verification, V3-1, on the phone's words after a removal. You are a new agent: IF-keep's
builder is gone. You build the coordinator's cards below as new commits on top of {{BASE}}.

Before any card, run these on {{BASE}}, one file at a time, under the lock:
`test/design/focus_ring_test.dart`, `test/design/tab_round_test.dart`,
`test/design/tab_order_test.dart`, `test/design/row_keys_test.dart`,
`test/features/encounters/summary_screen_test.dart`,
`test/features/patients/problem_screen_test.dart`, `test/sync/sync_controller_test.dart` and
`test/features/sync_flow_test.dart`. A failure there comes first, in a commit of its own, and is
fixed in IF-keep's, the ring's or the sync controller's code, never in another unit's; say so in
the report.

Read first:

- the verification, `{{WORK}}/verify-ifkeep/verify.md`, and its probes in
  `{{WORK}}/verify-ifkeep/probes/`: `zz_verify_step1_test.dart` and `zz_verify_more_test.dart`, with
  their logs. Each probe runs from a copy in `apps/mobile/test/`, and the copy is taken out after:
  never commit it. A finding's probe case is your first failing test, though yours goes in the
  repository's test files;
- IF-keep's report, `docs/plan/phase-6-orders-inventory-alerts/reports/if-keep.md`. Read the section
  "Found: a keyed row moved past what the list lays out", step 3's and step 5's departures, and its
  open questions 1 to 4. Read its brief, `docs/plan/phase-6-orders-inventory-alerts/units/if-keep.md`;
- the design's 2.3: "As built (IF-ring)" with its known limits, "As built (Tab's round)", "As built
  (the wave's review, Dec 4)" and "As built (IF-keep)". Then section 8's paragraph that begins
  "Every phone screen here runs its main scenario";
- the ring, `apps/mobile/lib/design/widgets/focus_ring.dart`: `_hasPlace`, the keep-in-sight rule
  (R1 of the fourth round, with the fifth round's lead offset and its bound on bring-backs), and the
  rule that gives a control the focus back when a route above it closes (the fifth round's Q1).

Every rule you add or change gets a test that fails without it, on an assertion, and a bite in your
bites file. Each case runs from the keyboard in Day, at 200% text and at 320 px, as IF-keep's step-1
cases do. Each checks the same focus node, the ring (`expectRinged`) and TalkBack's node and label,
and runs its screen's own checks (`expectScreenOk`). A case that can't hold one of these says why in
a comment, and the report has its probe.

### The cards

Build C5 first: it is the smallest, and apart from the rest. Then C1 to C4 in order. C1 and C2
change screens; C3 and C4 change the ring; C5 changes the phone's sync.

**C1. The Referrals sheet's Add referral form never moves, so it keeps its focus and what is typed
in it (F3, major; F4, minor).**

What is wrong: in `apps/mobile/lib/features/encounters/referrals_sheet.dart`, the Referrals sheet's
`ListView` (`_ReferralsState.build`) puts the form, `_AddReferral`, after these rows: the said line,
the referral lines (or "No referrals", or the frozen message) and a divider. The form is left
unkeyed on purpose (the comment at the row). Keyed, it would move with the lines, and a focused
Details box moved past what the list lays out throws when it shows its caret (Flutter's
`getOffsetToReveal`, IF-keep's report). Unkeyed, each line that goes in above builds the form anew,
with a new Details controller:

- From the keyboard, Add referral with one referral listed loses the focus to the sheet's scope, not
  ringed (the probe's "REF add 2" and "REF add 3"). IF-keep's case passes only from no referrals,
  where "No referrals" gives way to the first line and nothing moves.
- With Details typed, a sync that brings another phone's referral in above erases them, and the focus
  with them (`more-head-ref2.log`). By the code, a said line going in at the top does the same (Entered
  in error on another line).

The check's exemption, `_leftUnkeyed` in `app_harness.dart`, names `_AddReferral` in that file. That
covers every list the file makes, among them `showAddReferral`'s, whose form is its list's only row
(F4; the verification's bite M6).

The rule from now on: the form's row keeps its index whatever comes and goes above it. Put the said
line and the referral lines (or "No referrals", or the frozen message) in one row, a `Column` keyed by
its role, so nothing above the form changes the number of rows. Key the form's row by its role
(`referrals.add`). Take the exemption out of `_leftUnkeyed`, so the check holds this sheet as it holds
every other; if the set is then empty, remove it and its lookup. The `Referral added.` line below the
form stays where it is: it goes in below the form, not above.

What holds it: cases in the Referrals sheet's test file (the sheet's cases are in
`summary_screen_test.dart` and `visit_screen_test.dart`; put the new ones beside them):

- From the keyboard, with one referral listed, a second referral added keeps the focus, the ring and
  TalkBack's node on Add referral;
- Details typed ("Demo: typed before the sync"), then a sync brings another phone's referral in above:
  the Details keep their text and the focus stays in the box;
- Details typed, then Entered in error on another line puts its said line in at the top: the same.

Each runs in the three runs. At 200% text the lines above can outgrow the list's cache room. The form
then keeps its index, and the ring's keep-in-sight rule follows it. If the box still throws or the
form leaves the screen, that is C3's case: say so, and the 200% run waits for C3.

**C2. After a person's own status move from the keyboard, the focus goes to the next move (F5,
minor; it happened before IF-keep too).**

What is wrong: in `apps/mobile/lib/features/patients/problem_screen.dart`, the status rows are keyed
by their status (`problem.status.<status>`, IF-keep). Take a person who presses Move to Ongoing from
the keyboard. The row they pressed becomes the current status, which is no Tab stop. The keyboard's
focus falls back to the app bar's Back, ringed, and a second Enter leaves the problem screen (the
probe's OWNMOVE lines). TalkBack's node stays on the row, now "Ongoing, current status".

The rule from now on: after a person's own move, made with the focus on the move's button, the
keyboard's focus goes to the first row offering a move for the new status, ringed. After Move to
Ongoing that is Move to Resolved, whose Enter asks "Mark as Resolved?" before anything changes. When
the new status offers no move, the focus goes to the next Tab stop after the status rows, never above
the page. A move that asks first (Move to Resolved, the dialog) ends the same way once the dialog
closes on the move, whatever the route-close rule of the ring would bring back. A move made by touch
leaves the focus where it is. A move synced from another phone changes nothing of this: IF-keep's
case for it stands.

What holds it: a keyboard case for Move to Ongoing: the focus lands on Move to Resolved, ringed, and
Enter opens the question. A case for a move whose new status offers none, if the screen has one. Plus
IF-keep's two status cases, unchanged.

**C3. A control the keyboard is on that has no place in its list is brought into what the list lays
out, then ringed (F2, major).**

What is wrong: suppose a line taller than the list's cache room goes in above a keyed control near the
list's foot, as at 200% text. Its row moves past what the list lays out. Flutter clears a moved row's
layout offset (`SliverMultiBoxAdaptorElement.performRebuild`), and the row is kept alive with no
place. The ring keeps in sight only a control with a place (`_hasPlace`), so it leaves it. The focus
stays on the right control, but out of sight, with no ring and no TalkBack node, until the person
scrolls or presses Tab. IF-ring's As built names this as a limit, and IF-keep's verification shows it
on two screens:

- Sign in's Continue with nothing typed (`step1-head.log`: Rect NaN, node 20 gone);
- the problem screen's Still has this?, refused with the clock found wrong (`more-head.log`).

IF-keep's tests skip the ring, at 200%, for the same reason, on these cases:

- `problem_screen_test.dart`: Still has this? and Entered in error (`placed: false`);
- `encounter_screen_test.dart`: Add another note type;
- `needs_attention_test.dart`: the notice and Open the note;
- `visit_screen_test.dart`: Add or remove notes;
- `id_card_screen_test.dart`: Make the new card;
- `app_flow_test.dart`: Continue, whose 200% run is left out.

A related case is `intake_screen_edit_test.dart`'s Keep street name. There the row grows round its
button at 200% and the button falls past the view's foot, with no line above it and no scroll.

The rule from now on: when the control the keyboard is on is kept in a list but has no place there,
the ring moves the list toward the control's row until the list lays it out. Then it reveals the
control with room for its ring, as the keep-in-sight rule does. The same holds when a control's own
row grows round it and the control falls out of sight with nothing above it changing. Both run within
the ring's bound on a run of bring-backs, so a list that never lays the row out ends the run, as a
wheel's scroll does.

How is yours to choose. One way: read the row's index from its parent data, compare it with the
first and last laid-out rows, and move the list's position toward it a frame at a time, or reveal the
last laid-out row at the viewport's end, until the row has an offset. The other way puts each
come-and-go line in the row of the control under it, screen by screen. Prefer the ring's rule: it
holds for the screens I4 and I5 will build.

Keep the rule in one place in `focus_ring.dart`, named, with a comment that cites this card. Row
PL-37 of `docs/decisions-for-review.md` may later narrow the ring's own rules to what Flutter can't
do, and this one must be easy to find.

What holds it: take out the 200% skips above, so each case checks the focus, the ring and TalkBack's
node and label at 200% too. If the TalkBack node can't be the same one, because the node is dropped
while its row has no place, show that with a probe. Check the label on the node the control has after,
and say so in the case's comment. Add to `focus_ring_test.dart`, on a synthetic list:

- a line taller than the cache room going in above a focused keyed button near the list's foot: the
  button ends laid out, on screen and ringed;
- a row growing round its focused button until the button falls past the view's foot: the same;
- a list that can't lay the row out (its position at its end): the run ends within the bound.

**C4. A button drawn busy keeps the keyboard's focus, or the report shows where it goes (the
verification's question 2; IF-keep's open question 3).**

What is raised: twelve sites in six files take the button's press away while it is busy
(`onPressed: _busy ? null : ...`): `visit_screen.dart`, `correction_sheet.dart`,
`note_type_list.dart`, `addendum_sheet.dart`, `note_form.dart` and `action_field.dart`. Flutter takes
the focus off a node that can no longer take it. On a phone, a frame draws the button busy before its
answer or its refusal comes back, so the keyboard's focus may leave the button there. The tests'
fakes answer at once, so no test has shown it. Also, Add another note type
(`note_type_list.dart`'s `_add`) checks only after the online Red flags read, so its button is busy
before a refusal can come back.

First, show it. Write cases whose answer waits: the fake or scripted API answers through a
`Completer` the test completes after a pump. Cover the addendum sheet's Add addendum (a refusal), Add
another note type (a refusal after the read), a correction's Save (an answer) and the visit's Add or
remove notes. For each, record in a table in the report where the focus is after the busy frame and
after the answer.

If the focus leaves the button, build one rule, in the ring beside the route-close rule: a control
that gave up the focus only because it could no longer take it gets the focus back when it can take
it again, if the focus went nowhere else in between (it rests on the page's scope, or on nothing).
Make no change in each screen's flow. The cases above then check the focus, the ring and TalkBack's
node after the answer, in the three runs. If one rule can't do it, report why, with the probe, and
build nothing for it.

**C5. After a removal, the phone names a Program Admin only when the server held something (V3-1 of
I1b-fix3's verification, minor).**

What is wrong: when a person's access to a team ends, `_askAccess` in
`apps/mobile/lib/sync/sync_controller.dart` hands over what never synced
(`SyncEngine.uploadToQuarantine`). Once the server holds all of it (`_covers`), it wipes the team and
signs the person out with "Your access to this team ended. Records that hadn’t synced were sent to a
Program Admin to review." The server answers each change handed over either `quarantined`, held for a
Program Admin, or `recorded`: an activity log entry added to the audit chain, and, since I1b-fix3, a
change the chart already holds as the phone sent it (a push the server took whose answer never
reached the phone). The words are false whenever nothing was held:

- nothing was left to hand over: `_covers` holds for an empty set, and the words still say records
  were sent;
- every change was answered `recorded`. I1b-fix3's verification shows it through the controller: a
  phone whose two changes were both taken at push is signed out with those words, and the review queue
  holds nothing of theirs (`{{WORK}}/verify-i1b-fix3/verify.md`, V3-1; its probe
  `{{WORK}}/verify-i1b-fix3/probes/zz_ver3_controller_test.dart`, built by `make-controller-probe.py`
  from `zz_ver3_controller_case.dart.part` beside it, and its logs `controller-head-assert.log` and
  `controller-base.log`).

The comment in `uploadToQuarantine` ("Held for a Program Admin, or (an activity log entry) recorded
in the audit chain.") leaves out the second kind of `recorded`.

The rule from now on: the engine keeps, beside the changes it handed over, the ones the server
answered `quarantined` under the phone's own hash. It keeps them across its earlier hand-overs, as it
keeps `_handedOver`, so a hand-over cut off after a first answered request and finished later still
counts that request's held changes. After the wipe, the words name a Program Admin only when at least
one change was held, and then they stay as they are. When none was, they say only what is true, by
default "Your access to this team ended. Everything on this phone had already synced." (plainer
words of yours are fine: the app's voice, curly apostrophes). Correct the comment. Two things stay as
they are: the unlock's sweep of teams no longer in the profile, which shows no words, and the words
shown while the hand-over runs ("Saved records are being sent to a Program Admin."), since the phone
can't know the answers yet.

What holds it: cases in `apps/mobile/test/sync/sync_controller_test.dart`, beside its removal cases.
Each ends signed out, the team's file gone and the device wiped:

- removed with nothing unsynced: the words name no Program Admin;
- removed when every unsynced change is answered `recorded`: a change taken at push whose answer was
  lost (lost through the test server's own hooks, as the verification's probe and
  `sync_scenarios_test.dart`'s case for R1 lose it) and an activity log entry. The same words, and the
  review queue holds nothing;
- removed with one change held and one answered `recorded`: today's words;
- a hand-over cut off after a request whose answer held a change, then finished at the next try with
  only `recorded` answers: today's words. The engine's own chunking does it: a timeout shrinks the
  chunk, and the next request fails.

`features/sync_flow_test.dart`'s removal case keeps its words. Bites: the choice of words, and the
held changes kept across hand-overs.

### What the verification raised that stays

- Needs attention's card actions (`needs_attention_screen.dart`, the `Wrap` of buttons) are unkeyed.
  The verification found no way a person reaches a button going in above another, since bottom
  matching keeps the ones a sync can flip. It goes to I4's brief: I4-needs-attention edits that
  screen and keys its actions if it adds one that can go in above another. Build nothing for it.
- A run-time check for Columns, Wraps and Rows (the verification's question 3; IF-keep's open
  question 6) stays out. The design's screen checks say a control a line can go in above in a Column
  is keyed by hand.
- The addendum's empty check stays where it is (IF-keep's open question 5): it refuses before its
  first wait.
- `group_field.dart`'s `FieldsInRow` and `grid_field.dart`'s cells (open question 7), and the two
  for-loops judged low risk (open question 8), are limits for the design's As built.

### Rules for this round

- Each card's commit says which finding it closes. If you find a card wrong, or it can't be built as
  written, build the nearest thing that keeps its intent, and put your evidence in the report.
- Don't widen a card. A defect you find outside the cards goes in the report as a finding, with a
  probe.
- What must keep working, at your head against {{BASE}}:
  - the second ring round's Tab-order walk and the two semantics probes, as IF-keep ran them (its
    report's Checks, "What kept working"). They are `{{WORK}}/w2fix-r2/probes/verify_r_order_test.dart`
    (compared with `{{WORK}}/w2fix-r2/tools/walkdiff.py`),
    `{{WORK}}/w2fix-r2/probes/verify_r_semantics_test.dart` and
    `{{WORK}}/verify-r3/work/verify_r3_semantics_test.dart`, each run from a copy in
    `apps/mobile/test/design/` and taken out after. Only C2's move may change a walk: say which lines
    changed;
  - every earlier bite on a file you change: run the bites files of
    `docs/plan/phase-6-orders-inventory-alerts/bites/` with `--changed-since {{BASE}}`
    (`i0-held-and-if-ring.json` and `if-keep.json` above all).

### Files

Yours:

- `apps/mobile/lib/features/encounters/referrals_sheet.dart` (C1);
- `apps/mobile/lib/features/patients/problem_screen.dart` (C2);
- `apps/mobile/lib/design/widgets/focus_ring.dart` (C3, C4);
- `apps/mobile/lib/sync/sync_engine.dart` and `apps/mobile/lib/sync/sync_controller.dart` (C5);
- `apps/mobile/test/helpers/app_harness.dart`, for C1's removal of the exemption only. The
  coordinator owns this shared helper: make that edit in C1's commit and name it in the report;
- the test files the cards name: `summary_screen_test.dart`, `visit_screen_test.dart`,
  `problem_screen_test.dart`, `encounter_screen_test.dart`, `needs_attention_test.dart`,
  `id_card_screen_test.dart`, `intake_screen_edit_test.dart`, `app_flow_test.dart`,
  `focus_ring_test.dart`, `row_keys_test.dart` and, for C5, `sync_controller_test.dart`, and a test
  file of C4's own if it needs one;
- the copies of your report and bites file under `docs/plan/phase-6-orders-inventory-alerts/`.

Not yours:

- every other file under `apps/mobile/lib/`, among them the six files of C4's busy sites. C4's rule
  lives in the ring;
- `apps/mobile/test/sync/**` but `sync_controller_test.dart`: I2 owns `fake_server.dart` and
  `fake_reads_test.dart`, and may be building beside you. C5 loses a push's answer through the test
  server's own hooks, never by changing it;
- `services/**`, `apps/portal/**`, `packages/**`, `db/**`;
- the other shared test helpers (`apps/mobile/test/encounters/scripted_api.dart` among them). A
  waiting answer C4 needs goes in its test file, through the fake's own hooks;
- every document. The design's stale lines go in your report, for the coordinator.

### Report

Follow the standing report's shape, with a table of one row per card: what closed it (commit, test,
bite), or why it stays open. Add C4's table of the busy sites, and the verification's probes run at
your head. Add the lines the coordinator must put in later units' briefs (I4's, I5's), if any. Give
the standing fields when a structured answer is asked for. If the harness refuses your write of the
whole report, put the report's sections in your structured answer instead: the coordinator writes
them to the file.

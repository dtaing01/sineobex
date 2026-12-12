# IF-keep's brief, drafted ahead

The unit's own part of IF-keep's brief (a control keeps its focus when a line goes in above it), as
the coordinator drafted it on Dec 3 for wave 3; it was sent on Dec 4, from e4b9c56. Only its
placeholders are changed, to the templates' (`{{WORK}}` where the coordinator's scratch directory
stood; `{{BASE}}` and `{{LOCK}}` as they were): the wording and the decisions are the coordinator's.
Its brief is the standing part of `docs/plan/templates/unit-brief.md`, filled, followed by
everything below the line `<!-- unit -->`, which `tools/fill-brief.mjs` sends. Before it was sent,
the coordinator re-read it against what had landed since and filled its placeholders
(`docs/plan/agent-units.md`, "A brief"; `../README.md`). Its "Level X cards that are yours" line was
added on Dec 4, after it was sent, when the template came to ask for one; the unit is level R, so it
changes nothing.

**What it reads outside the repository.** The ring rounds' reports and verifications, in the
coordinator's scratch directory: `{{WORK}}/reports/w2fix-r3.md`, `w2fix-r5.md` and `w2fix-r6.md`
(with the sixth round's logs in `{{WORK}}/w2fix-r6/logs/`), and `{{WORK}}/verify-r3/verify.md` and
`{{WORK}}/verify-r4/verify.md` with the fourth verification's probe and its output. The design's As
built paragraphs in its 2.3 ("As built (IF-ring ...)" and "As built (Tab's round ...)") hold their
substance: wave 2 landed with them. Its "What must keep working" runs the second round's Tab-order
walk and two semantics probes, which are in that directory too, not in the repository.

---

<!-- unit -->

## Your unit: IF-keep (level R): a control keeps its focus when a line goes in above it

**Level X cards that are yours:** none.

You are one of two units running (wave 3). The other, I1a, builds the inventory tables, test vectors, preset fields and pure functions; it touches no screen, and you touch nothing of its. Phase 6's second wave (I0-held, IF-ring) and its five ring rounds are on the branch at {{BASE}}. Read design 13.4's IF-keep row, and 2.3's "As built (IF-ring ...)" and "As built (Tab's round ...)" paragraphs, in `docs/design/phase-6-orders-inventory-alerts.md`.

### The fault

Most phone screens are one `ListView(children: [...])`. A sliver list built from a children list (`SliverChildListDelegate`: `ListView(children:)`, `SliverList.list`) matches each child it has built to the new child at the same place, unless the child has a key; then it finds it by its key wherever it now is (`SliverMultiBoxAdaptorElement.performRebuild`, `SliverChildListDelegate.findIndexByKey`). The key that counts is on the list's own child, the widget in `children:` itself: a key on a button inside a `Padding` that is the list's child does nothing for the list.

When a child goes in above others (a line saying why a press was refused, `if (_problem != null) ...[ErrorMessage(_problem!), gap]`; a notice a sync brings; a row a sync adds), every unkeyed child after it is matched to the widget that now holds its old place:
- a different kind of widget there: the old element is dropped, the focus node of the control in it is disposed, and Flutter gives the focus to the control focused before it (`FocusAttachment.detach`). TalkBack's node for the control goes too;
- the same kind (a button where a button was): the element is kept and now shows the other control, with the keyboard's focus and TalkBack's node on it. Enter, or a double tap, then presses the other control.
A keyed child that moves can also take the place an unkeyed one held, and the unkeyed one is dropped: Save & Close, after the keyed Complete on the summary, is dropped when a refusal goes in above Complete.

A `Column` (in a `SingleChildScrollView`, a sheet, a dialog) matches differently (`Element.updateChildren`): from both ends while the children match, then the middle by key, and an unkeyed child in the middle is dropped, never matched by place. One line going in keeps every control. A line going in while another goes elsewhere in the same `Column` leaves the controls between them in the middle: unkeyed, each is built anew and a focus on it is lost.

The third ring round found it on the summary (a refused Complete pressed from the keyboard left the focus on Add referral) and on the correction sheet, and keyed those four buttons (`ValueKey('summary.complete')`, `correction.save`, `correction.change`, `correction.declined`): see {{WORK}}/reports/w2fix-r3.md, T6's addition. Its verification asked whether a sync's "This note changed. Read it again." above Save & Close does the same ({{WORK}}/verify-r3/verify.md, question 1: `_refused` and `_changedElsewhere` are set after a sync wherever the focus is, and new stops add rows above Save & Close, Add referral, the suggestions and the assessment box; its probe `probes/q1_verify_r3_shift_test.dart` couldn't make the notice appear without a change brought in by a sync). `ErrorMessage` goes in above the control that caused it in about forty places in `apps/mobile/lib/features`; most of those screens are children lists.

The fourth to sixth ring rounds (in the tree at {{BASE}}) keep a focused control in sight:
- when what lies above it changes;
- when the focus comes back to it as a route above closes (a dialog, a sheet, a page whose result added a row above the button that opened it).

Only a control with a place on the page is a Tab stop or kept in sight (`_hasPlace`: its box laid out, and every render object above it laid out and painting it); a control a pinned header holds is measured by the header's place (`_leadOf`); and a run of bring-backs ends a second after it began. So a control built anew in the frame a line goes in has the new element's place, and a test that wants the ring's keep-in-sight must keep the same focus node on the same control.

That helps only once the focus stays on the right control: that is this unit's job.

The fourth round's verification ({{WORK}}/verify-r4/verify.md, question 3; probe {{WORK}}/verify-r4/work/verify_r4_screens_test.dart, output {{WORK}}/verify-r4/probes/verify_r4_screens-head.log) pressed four screens' buttons from the keyboard, in Day, at 200% text and at 320 px. Three of them lose the focus from the button:
- **Choose a PIN** (`lock_screens.dart`): Save PIN with two PINs that differ. `AuthScaffold` (`form_bits.dart`) is a `ListView(children: ...)`, and the error goes in at its top. The rows below are built anew, and the new PIN field's `autofocus` takes the focus.
- **Add problem** (`add_problem_screen.dart`), with no status chosen: the same list, the same error at its top. The focus goes to the date's "Choose on the calendar", which at 200% text is cut by what is pinned above the list.
- **The addendum sheet** (`addendum_sheet.dart`): Add addendum with nothing written. `_add` sets `_busy` first, so the button is disabled (`onPressed: _busy ? null : _add`) and gives up the focus to the Addendum field before the repository's refusal comes back.

The fifth round's report ({{WORK}}/reports/w2fix-r5.md, card Q1) lists the screens whose route adds a line above the control that opened it.

### Read first

- The report and the verification named above, the sixth round's report ({{WORK}}/reports/w2fix-r6.md: cards 1, 4 and 6, "Limits" and "Open questions"), and `apps/mobile/lib/design/widgets/focus_ring.dart`'s doc comments on `_watch`, `_reveal`, `_keep`, `_hasPlace` and `_leadOf` (what the ring does when a line goes in).
- Flutter's own code in this SDK (`/opt/flutter/packages/flutter/lib/src/widgets/`): `SliverMultiBoxAdaptorElement.performRebuild` and `SliverChildListDelegate.build` and `findIndexByKey` (`sliver.dart`, `scroll_delegate.dart`), `SliverChildBuilderDelegate.findChildIndexCallback` and what this SDK's `ListView.separated` takes for it, `Element.updateChildren` (`framework.dart`), `FocusAttachment.detach` (`focus_manager.dart`).
- `apps/mobile/test/helpers/app_harness.dart` (`expectGuidelines`, called by `expectScreenOk` in `test/features/patients/patient_kit.dart` and by the forms', dialogs' and flows' tests), and `apps/mobile/test/design/tab_kit.dart` (`tabInto`, `expectRinged`, `focusWithin`).
- The note form keys its fields and sections already (`form.<path>`, `host.<path>`, `form.section.<id>` in `apps/mobile/lib/features/forms/note_form.dart`): find out whether those keys sit on the list's own children.

### What to build

1. **Show it first.** A probe at {{BASE}}, on two screens other than the summary and the correction sheet, of different features (Choose a PIN and Add problem will do: the verification's probe shows both): a press from the keyboard whose refusal line goes in above the button leaves the focus elsewhere, and TalkBack's node for the button changes (`tester.getSemantics(finder).id` before and after) or now says another control's label. And the summary's sync case: a change brought in by a sync from the test server (`apps/mobile/test/sync/fake_server.dart`; the summary's test "a Complete pressed while typing, when a note also changed: says so and finishes nothing" brings one in) while the keyboard's focus is on Save & Close: where does the focus end?
2. **The audit.** Every list in `apps/mobile/lib` built from a children list or by a builder (`ListView.builder`, `ListView.separated`, `SliverChildBuilderDelegate`), and every `Column` that holds controls in a scroll view, a sheet or a dialog. For each, what can come and go in it (an `if`, a spread, a `for` over records, a row a sync adds) and which controls that can hold the focus come after it. Write the table in your report: file and line, the list, what comes and goes, the controls after it, the fix. For each `Column`, say whether two changes can happen at once (a line in while another goes), and key the controls between them where they can; show the both-ends claim with one test. If a control keeps state of its own (a controller it makes itself, an open section) and a line going in above it would hand that state to another control, that is more than focus: show it with a probe and say so first in your report.
3. **The fix.** Each list's own child that holds a control a line or a row can go in above gets a key, named for its screen and role (`ValueKey('<screen>.<control>')`, the idiom of `summary.complete`); a child made in a `for` over records is keyed by its record's ID (with its kind, where a list holds two kinds of record). Keys are unique within their list. A builder list whose rows can move (a sync adds a row above a focused one) keys each row by its record and gives the delegate its index callback, so a moved row keeps its element; or your report says why its rows can't move above a focused one. A key never changes what a screen shows, Tab's order or TalkBack's.

   **A button that goes busy before its check.** A button disabled while its screen is busy (`onPressed: _busy ? null : …`) gives up the focus the moment it is pressed. A refusal that comes after that finds the focus on another control. Audit every `_busy ? null` site in `apps/mobile/lib/features` (there are about a dozen) and put each in your report's table: is the press refused by a check the screen can make before anything is saved?
   - Where it is: the check goes before the busy flag, with the words the refusal gives now, as the correction sheet's `_save` does. The repository keeps its own check. The addendum sheet's empty addendum is one of these.
   - Where the refusal can only come back from the write itself: say what happens to the focus, and change nothing.
4. **The check, so it can't come back.** `expectGuidelines` (`app_harness.dart`) fails a screen where a Tab stop sits in a child of a children-list sliver that has no key, naming the stop and the list. Make it strict (every such child, whether a line can go in above it today or not: a key costs nothing, and the next edit adds the `if`) unless that proves wrong somewhere: then say where and why, and narrow it no further than that. For builder lists, every child holding a Tab stop has a key and the delegate an index callback. It reads the children built when it runs; the lists Flutter's own widgets build (the date picker's year grid, a menu's list) are not the app's, and it leaves them out by a rule you name. A test in `apps/mobile/test/design/` holds the check itself: a synthetic children list with an unkeyed button fails it, the same keyed passes, a button keyed inside an unkeyed `Padding` fails it, and a builder list without the callback fails it. A synthetic page in an existing test that the check fails gets keys, and nothing else changes in that test.
5. **Tests.** On each screen from step 1, and the summary's sync case: the press from the keyboard (or the sync) leaves the focus on the button, ringed (`expectRinged`), and TalkBack's node for it is the same node with the same label, in Day, at 200% text and at 320 px. If Flutter itself gives a moved, keyed element a new node, show it on a synthetic list and say so; the label and the focus must still hold. The probe's cases fail at {{BASE}} and pass at your head. Every screen's own accessibility check now holds the keys.

   Also, each in its screen's test:
   - the addendum sheet, and each other site the busy audit moved a check on: pressed from the keyboard and refused, the focus stays on the button, ringed, with the line saying why;
   - for each screen the fifth round lists whose route adds a row above the control that opened it: the route opened from the keyboard and closed with its result in, then the focus is back on that control, ringed whole (`expectRinged`), in Day and at 200% text. If one fails because the ring doesn't bring the control back, that is the ring's, not yours: report it with the screen and the probe.

6. **Home's visit tiles at 200% text.** The sixth ring round found it ({{WORK}}/reports/w2fix-r6.md, "Found, outside my files"; logs `homeback-dbg.log`, `home-base.log` in {{WORK}}/w2fix-r6/logs/). Home is a `ListView(children:)`. At 200% text, Tab from the tiles on down scrolls them past what the list keeps, and the list lets `EncounterTiles` go. Built again, `_TilesState` (`apps/mobile/lib/features/encounters/home_tiles.dart`) starts with `_tiles` null and draws nothing until `homeTiles` answers anew. So Shift+Tab from Team setup, back up the page, finds no tile and goes on to the bar: the tiles are met going down and not coming back. It was the same before the sixth round (`home-base.log`), so it is not the ring's. A person also sees the tiles vanish and come back, and the server is asked again on each scroll back, which the class's doc comment does not list among the times it asks.
   - The fix: the tiles keep their last answer while Home lives. `AutomaticKeepAliveClientMixin` on `_TilesState` does it in a few lines (a `ListView(children:)` adds the keep-alive wrapper its children need), or the answer can be kept outside the element. Choose, and say why. The times the server is asked stay the ones the doc comment lists: when Home shows, after each sync, and when Home is on top again.
   - Tests: in `apps/mobile/test/design/tab_order_test.dart`, re-admit Home at 200% text to the round group the sixth round added (its comment at 'Home, from the bar' names the run left out, and why): every stop once a round, both ways. In the tiles' own test, the list scrolled until the tiles go, then back: the tiles show at once, and the server is asked no more often than before the scroll.
   - Bite: the keep-alive taken out fails the round case at 200% text.

### Your files

- You own:
  - the keys (and a builder's index callback) in any file under `apps/mobile/lib/features/**`, and `apps/mobile/lib/design/widgets/**` but `focus_ring.dart`;
  - `expectGuidelines` in `apps/mobile/test/helpers/app_harness.dart` (the coordinator's shared helper, yours for this card, in the commit that adds the check), and `expectScreenOk` in `apps/mobile/test/features/patients/patient_kit.dart` if it needs to change;
  - new cases in the screens' tests under `apps/mobile/test/features/**` and `apps/mobile/test/encounters/**`; new tests in `apps/mobile/test/design/`; keys on a synthetic page the check fails (step 4); in `apps/mobile/test/design/tab_order_test.dart`, only Home's run at 200% text, re-admitted (step 6).
- A key, a check moved before its busy flag (step 3), and the tiles' keep-alive (step 6) are all you change in a screen. If a screen needs more (a list that should be built another way, a focus node of its own), stop and say so in your report.
- Never touch `apps/mobile/lib/sync/**`, `apps/mobile/lib/design/widgets/focus_ring.dart`, `apps/mobile/test/sync/**` (the test server is read, never written), `services/**`, `db/**`, `packages/**`, `apps/portal/**`, `docs/**`, or I1a's files: `apps/mobile/lib/presets/**`, `apps/mobile/test/presets/**`, and any new file I1a adds. I1b, the schema unit's second part, may run beside you and owns `apps/mobile/lib/features/sync/sync_labels.dart`, `apps/mobile/test/features/sync_labels_test.dart` and `apps/mobile/test/patients/entities_test.dart`: leave them to it (a key in `sync_labels.dart` is never needed: it builds no list).

### What must keep working

- Tab's order and TalkBack's order, every screen: run w2fix-r2's Tab-order walk (`{{WORK}}/w2fix-r2/probes/verify_r_order_test.dart` with `{{WORK}}/w2fix-r2/tools/walkdiff.py`) and the two semantics probes (`{{WORK}}/w2fix-r2/probes/verify_r_semantics_test.dart`, `{{WORK}}/verify-r3/work/verify_r3_semantics_test.dart`) at {{BASE}} and at your head, in the five runs: every walk and every line the same (a node's ID may differ; its label, flags and order may not).
- Every screen's accessibility checks in Day, Night run and High contrast, at 200% text and 320 px; `focus_ring_test.dart`, `tab_round_test.dart`, `tab_order_test.dart`.
- Every ring bite from the earlier rounds still bites; the coordinator runs them by script. A key you add on a line an earlier bite's `old` names: say which in your report.

### Checks and suites

- All the common checks.
- The phone's whole suite, once, at the end: `flock {{LOCK}} sh -c 'cd apps/mobile && tool/format_check.sh && flutter analyze --fatal-infos && flutter test'`.
- `tools/live-sync.sh` once, at the end, under the lock: the keys change nothing it reads, and it shows that.

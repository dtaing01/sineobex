1. **C1, the Referrals sheet's form, from the keyboard and by sync.** In Day, at 200% text and at
   320 px, write cases with no referrals, one, two and three listed. For each, add a referral from
   the keyboard, then type Details and let a sync bring another phone's referral in above. Then type
   Details and mark another line entered in error, so its said line goes in at the top. Each time,
   record the focus node, the ring, TalkBack's node and label, and what the Details box holds. Run
   the verification's own probes, `{{WORK}}/verify-ifkeep/probes/zz_verify_more_test.dart` (REF and
   REF2), at the head. Then confirm the check now holds both of the file's lists: take out
   `addReferral.form`'s key (the verification's bite M6) and `referrals.add`'s, one at a time, and
   see a screen's checks fail.
2. **C2, the focus after a person's own status move.** Press each move the problem screen offers
   from the keyboard: New to Ongoing, Ongoing to Resolved through its question, and any other. After
   each, record where the focus lands and what a second Enter does; none may leave the screen or
   change a status without a question. Then make the same moves by touch, where the focus must not
   move. Then sync a move in from another phone while the keyboard is on a move, which IF-keep's case
   holds.
3. **C3, a control with no place brought back.** Run the verification's F2 probes at the head:
   `zz_verify_step1_test.dart` (SIGNIN Continue at 200% text) and `zz_verify_more_test.dart` (ROUTE
   Still has this? at 200%). Check that every skip the card names is gone from the tests. Then try
   to break the rule:
   - a person who scrolls the list away from the focused control with a wheel or a drag, during
     the bring-back and after it: their scroll must stand;
   - a row that can't be laid out where it is, at the list's very end or in a list shorter than its
     view;
   - a list of several hundred rows with a line going in above a control near its foot: count the
     frames and the rows built;
   - a nested list;
   - the phone turning while a bring-back runs;
   - a dialog or a sheet opening above the list in the same frame.
   For each, record whether the run ends within the ring's bound, and where the focus and TalkBack's
   node are after.
4. **C4, busy buttons.** Read the builder's table of the busy sites. Re-run two of them yourself with
   an answer that waits, chosen from the sites the table does not show. If the round built the
   ring's rule (a control that gave up the focus only because it could no longer take it gets it
   back), try to break it:
   - the person presses Tab or Shift+Tab while the button is busy;
   - the button is taken off the page while busy;
   - a route opens above it while busy;
   - the answer closes the page;
   - two busy buttons on one page.
   The focus may come back only where nothing else took it. If the round built no rule, check its
   reasons against a probe of your own.
5. **C5, the words after a removal.** Run I1b-fix3's verification probe,
   `{{WORK}}/verify-i1b-fix3/probes/zz_ver3_controller_test.dart` (built by `make-controller-probe.py`
   from `zz_ver3_controller_case.dart.part` beside it), at the head: the words name no Program Admin.
   Then, through the controller, remove the person when nothing is unsynced; when only activity log
   entries are; when only changes taken at push are; when one change is held among them; and when a
   held change was in the first answered request of a hand-over cut off and finished later. Also
   add the person back before a hand-over finishes, and switch team while one runs. For each,
   record the words, the session's state, whether the file and the device are wiped, and the review
   queue. Check that a change held for one team never makes another team's words name a Program
   Admin.
6. **Nothing else moved.** Run, at the head and at the base:
   - the second ring round's Tab-order walk, `{{WORK}}/w2fix-r2/probes/verify_r_order_test.dart`,
     compared with `{{WORK}}/w2fix-r2/tools/walkdiff.py`. Only C2's move may differ;
   - the semantics probes, `{{WORK}}/w2fix-r2/probes/verify_r_semantics_test.dart` and
     `{{WORK}}/verify-r3/work/verify_r3_semantics_test.dart`.
   Then run the earlier bites files whose files the round changed, with `--changed-since` the base
   (`i0-held-and-if-ring.json`, `if-keep.json`).

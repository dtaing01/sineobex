#!/usr/bin/env python3
"""Adds C5 to IF-keep-fix's launch kit: V3-1 of I1b-fix3's verification (the phone's words after a
removal whose hand-over the server held nothing of). Every replacement must match exactly once."""
import sys

D = sys.argv[1]


def apply(path, pairs):
    text = open(path, encoding='utf-8').read()
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            sys.exit(f'{path}: {n} matches for {old[:70]!r}')
        text = text.replace(old, new)
    open(path, 'w', encoding='utf-8').write(text)


C5 = """**C5. After a removal, the phone names a Program Admin only when the server held something (V3-1 of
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

"""

FIX = f'{D}/fix-part.md'
apply(FIX, [
    ("round takes the other four, F2 to F5, and one of its questions. You are a new agent: IF-keep's",
     "round takes the other four, F2 to F5, and one of its questions, and one finding of I1b-fix3's\n"
     "verification, V3-1, on the phone's words after a removal. You are a new agent: IF-keep's"),
    ("`test/features/encounters/summary_screen_test.dart` and\n"
     "`test/features/patients/problem_screen_test.dart`. A failure there comes first, in a commit of its\n"
     "own, and is fixed in IF-keep's or the ring's code, never in another unit's; say so in the report.",
     "`test/features/encounters/summary_screen_test.dart`,\n"
     "`test/features/patients/problem_screen_test.dart`, `test/sync/sync_controller_test.dart` and\n"
     "`test/features/sync_flow_test.dart`. A failure there comes first, in a commit of its own, and is\n"
     "fixed in IF-keep's, the ring's or the sync controller's code, never in another unit's; say so in\n"
     "the report."),
    ("Build them in this order. C1 and C2 change screens; C3 and C4 change the ring.",
     "Build C5 first: it is the smallest, and apart from the rest. Then C1 to C4 in order. C1 and C2\n"
     "change screens; C3 and C4 change the ring; C5 changes the phone's sync."),
    ("### What the verification raised that stays", C5 + "### What the verification raised that stays"),
    ("- `apps/mobile/lib/design/widgets/focus_ring.dart` (C3, C4);",
     "- `apps/mobile/lib/design/widgets/focus_ring.dart` (C3, C4);\n"
     "- `apps/mobile/lib/sync/sync_engine.dart` and `apps/mobile/lib/sync/sync_controller.dart` (C5);"),
    ("  `focus_ring_test.dart` and `row_keys_test.dart`, and a test file of C4's own if it needs one;",
     "  `focus_ring_test.dart`, `row_keys_test.dart` and, for C5, `sync_controller_test.dart`, and a test\n"
     "  file of C4's own if it needs one;"),
    ("- every other file under `apps/mobile/lib/`, among them the six files of C4's busy sites. C4's rule\n"
     "  lives in the ring;\n"
     "- `apps/mobile/test/sync/**`: I2 owns `fake_server.dart` and `fake_reads_test.dart`, and may be\n"
     "  building beside you;",
     "- every other file under `apps/mobile/lib/`, among them the six files of C4's busy sites. C4's rule\n"
     "  lives in the ring;\n"
     "- `apps/mobile/test/sync/**` but `sync_controller_test.dart`: I2 owns `fake_server.dart` and\n"
     "  `fake_reads_test.dart`, and may be building beside you. C5 loses a push's answer through the test\n"
     "  server's own hooks, never by changing it;"),
])

CHECKS = f'{D}/verify-checks.md'
apply(CHECKS, [
    ("5. **Nothing else moved.** Run, at the head and at the base:",
     "5. **C5, the words after a removal.** Run I1b-fix3's verification probe,\n"
     "   `{{WORK}}/verify-i1b-fix3/probes/zz_ver3_controller_test.dart` (built by `make-controller-probe.py`\n"
     "   from `zz_ver3_controller_case.dart.part` beside it), at the head: the words name no Program Admin.\n"
     "   Then, through the controller, remove the person when nothing is unsynced; when only activity log\n"
     "   entries are; when only changes taken at push are; when one change is held among them; and when a\n"
     "   held change was in the first answered request of a hand-over cut off and finished later. Also\n"
     "   add the person back before a hand-over finishes, and switch team while one runs. For each,\n"
     "   record the words, the session's state, whether the file and the device are wiped, and the review\n"
     "   queue. Check that a change held for one team never makes another team's words name a Program\n"
     "   Admin.\n"
     "6. **Nothing else moved.** Run, at the head and at the base:"),
])

MAKE = f'{D}/make-ifkeepfix.py'
apply(MAKE, [
    ("question on busy frames (Q2), as its cards C1 to C4; where the text below says the round's \"\n"
     "             \"report or brief, it means IF-keep-fix's.\",",
     "question on busy frames (Q2), as its cards C1 to C4. It also takes V3-1 of I1b-fix3's \"\n"
     "             f\"verification (`{P6}/verify-i1b-fix3/verify.md`), the phone's words after a removal whose \"\n"
     "             \"hand-over the server held nothing of, as C5. Where the text below says the round's \"\n"
     "             \"report or brief, it means IF-keep-fix's.\","),
    ("              \"`test/features/patients/problem_screen_test.dart`, and every other test file under \"",
     "              \"`test/features/patients/problem_screen_test.dart`, `test/sync/sync_controller_test.dart`, \"\n"
     "              \"`test/sync/sync_scenarios_test.dart`, `test/features/sync_flow_test.dart`, and every other \"\n"
     "              \"test file under \""),
    ("\"  description: 'Phase 6: IF-keep’s fix round (F2 to F5 and the busy frames), then one verification, one after the other',\",",
     "\"  description: 'Phase 6: IF-keep’s fix round (F2 to F5, the busy frames, and V3-1’s words after a removal), then one verification, one after the other',\","),
    ("\"ring and a row its list has not laid out, the busy frames' }",
     "\"ring and a row its list has not laid out, the busy frames, the words after a removal' }"),
])
print('C5 added')

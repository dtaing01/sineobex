#!/usr/bin/env python3
"""The PR description once wave 4's I1b lands: the headline, I1b's bullet under phase 6, the three new
rows under "What needs a person", and the new head's counts. To keep the description under GitHub's
65,536 characters with room for IF-keep's landing, phase 5's per-unit "Where it is" notes, which phase
5's design Status table and the plan hold in full, become five short lines. Every swap must match
exactly one line.

  DATE=<"Dec 9"> BITES=<count> VERIFY=<sentences> \
    python3 -I pr-body-i1b.py BODY.md BEFORE.json COUNTS.json OUT.md

BODY.md is the description as GitHub holds it now (fetched just before); BEFORE.json the counts the
description gives now (I1a's landing, counts-i1a.json); COUNTS.json the new head's."""
import json, os, sys

DATE, BITES, VERIFY = os.environ['DATE'], os.environ['BITES'], os.environ['VERIFY']
# Text that waits on I1b's fix round and its verification is drafted between the two brackets;
# nothing is written while one is left.
draft = open(__file__, encoding='utf-8').read().count(chr(0x27E6))
if draft:
    sys.exit(f'{draft} drafted passages are left in this script: settle them first')
lines = open(sys.argv[1], encoding='utf-8').read().split('\n')
before = json.load(open(sys.argv[2]))
c = json.load(open(sys.argv[3]))


def at(prefix):
    hits = [i for i, l in enumerate(lines) if l.startswith(prefix)]
    assert len(hits) == 1, (prefix, hits)
    return hits[0]


def swap(old, new):
    hits = [i for i, l in enumerate(lines) if old in l]
    assert len(hits) == 1, (old, hits)
    assert lines[hits[0]].count(old) == 1, old
    lines[hits[0]] = lines[hits[0]].replace(old, new)


swap("Phase 6, orders, inventory and alerts, is being built: its first two waves and the first unit of "
     "its third have landed.**",
     "Phase 6, orders, inventory and alerts, is being built: its first four waves have landed, all but "
     "the third wave's focus-keeping sweep (IF-keep), which is still being built.**")

# Phase 5's "Where it is", in five lines.
a = at('- **Where it is:** every unit is on this branch, and the phase is closed.')
b = at('**Phase 6, orders, inventory and alerts (being built)**')
assert lines[b - 1] == '' and all(not l.startswith('**') for l in lines[a + 1:b - 1]), (a, b)
lines[a:b - 1] = [
    "- **Where it is:** every unit is on this branch, and the phase is closed. Decisions D127 to D149 are "
    "in the plan's D-table, its defaults in the plan's section 6 (marked \"phase 5\"), and its risks in its "
    "design's 12.1 and the plan's section 8. Each unit's part, reviews and fixes are in the design's "
    "Status table. In short:",
    "  - **Presets** (P0 to P3): migration 0023 and the `@sineobex/presets` package, with the platform's "
    "presets taken from the PRD's words; a team revision the database holds every head to, so a write that "
    "forgets it fails at once; the eight admin routes, each write with a recent sign-in, a reason and the "
    "team lock; the phone's pull by revision and epoch, and its read-only Team setup; and the portal's "
    "pages for categories, items, bundles, flags, condition supplies and bag minimums.",
    "  - **Note types** (P4): fixed edit operations that never write a mark that decides who may read a "
    "note, so every note already written reads as it did; an installer that offers the platform's next "
    "version to a type the team edited and never overtakes the team's own; and the portal's list, editor "
    "and field supplies page.",
    "  - **Flags** (P5): migration 0024, a patient's flags as a record of changes worked out alike in "
    "TypeScript and Dart, so two phones never overwrite each other's; one read rule that hides a sensitive "
    "flag everywhere it is read, with no flag named in the audit log (CO-14); and the flag screens on the "
    "phone and in the portal.",
    "  - **The Done when and the close** (P6): the Done when on the API, the phone, the screens and "
    "against the real API; migration 0025; a whole-phase review through three lenses (17 points, 4 of them "
    "major, 16 fixed and one carried as a risk) and two verifications of its fixes (20 more, among them "
    "D142: a flag change's receipt carries the counter of the team index its change set).",
    "  - Left for phase 6's first unit, each in the plan's risks: the row-level security sweep of the "
    "synced entities' loads by id, split words in stacked tables, a held answer that keeps naming another "
    "hash, and a focus ring for the whole app.",
]

i = at('- **What needs a person:**')
wave4 = [
    f"- **Its fourth wave ({DATE}): orders and patient alerts, synced** (I1b), landed alone with the "
    "contract, since every later unit of the phase reads them:",
    "  - **Orders.** A phone sends each order made at a visit, an item handed over or a test run with its "
    "result, as a change record, and later its void if it was wrong. The server writes the stock movement "
    "through the ledger's one writer, in the order's own transaction with its audit event. It never refuses "
    "an order for a judgment, since the item is already handed over: an allergy overridden or left "
    "unchecked, or an item the giver's credential may not order, is stored and flagged for review. A void "
    "goes on the outing its dispense was on, whoever voids it and whenever, so a run's record of what it "
    "used holds both or neither.",
    "  - **Patient alerts.** Whoever charts adds or ends one, online or offline, ending it with a reason. A "
    "sensitive alert is shown only to its author and to those who hold the sensitive key (CO-18).",
    "  - **Who reads an order.** Its author always. Anyone else only if they may view patients, may read "
    "the note the order came from when a note's answer made it, and may read the item by its marks: a "
    "Medical item if they read Medical records, a sensitive one if they also hold the sensitive key, a "
    "treatment item only if their credential charts Medical. A void's reason goes to its author and the "
    "Program Admins (PL-35). Every read of an order, a sync's or a value sent back, logs `patient.viewed`, "
    "and the review queue leaves out what its reviewer may not read.",
    "  - **The phone and its test server.** The phone keeps both entities, and its local database's sixth "
    "step keeps a version 4 or 5 file's unsynced work. The test server mirrors each rule above, each parity "
    "case named as its API twin.",
    "  - **Its review.** Two independent reviewers read it, one the server and one the phone and its test "
    "server, which they compared with the real API push by push. They found 16 points. The blocker: the "
    "portal no longer typechecked, since its list of the changes a phone can send named neither entity. "
    "The major one: the test server held a change behind its sender's own create that a reviewer had "
    "rejected, or that was held in another team, or whose ID was written in other capitals, where the API "
    "refuses the change, so a phone test could learn to let go of a change no one would ever decide. Of the "
    "other fourteen, three changed what a person is told or what stock records: a held change rejected "
    "while its patient's own create still waited told its sender nothing, and neither did a second held "
    "change of the same record once they had read the first notice; and a void went on the outing whose "
    "window held the void's own time, not on its dispense's. Three more were the test server answering "
    "otherwise than the API: it took an order naming another team's visit or note, read an order at "
    "version 1 as made at the moment of the read, and decided an item no longer pending where the route "
    "refuses. The rest were tests and words: nine of the test server's rules and five of the server's had "
    "no test to fail without them, five parity cases bore no API case's name, and the test server's header "
    "left out four things it does not mirror. All sixteen are fixed in one round, each rule they touch "
    "with a test that fails without it. A second small round, running now, takes up a question the "
    "build left open: an end of a sensitive alert from someone who may not read it, applied today, will "
    "be held for a reviewer who may, as a hidden flag's change is. "
    f"{BITES} bites, re-run by script on the landed head, take out each rule and each fix one at a time, "
    f"and each makes a test fail on an assertion. {VERIFY}",
]
lines[i:i] = wave4

swap("- **What needs a person:** 40 new rows in `docs/decisions-for-review.md`",
     "- **What needs a person:** 43 new rows in `docs/decisions-for-review.md`")
swap("and whether to keep the focus ring's own Tab order (PL-37). The plan's section 7 lists them.",
     "and whether to keep the focus ring's own Tab order (PL-37); and three I1b's build and review found: "
     "whether a void after a count of its bag gives the item back (BM-106), who decides a Program Admin's "
     "void of another member's order when they are the team's only reviewer (BM-107), and who decides a "
     "held order or alert that no reviewer in the team may read (BM-108). The plan's section 7 lists them.")

swap(f"It passed on `{before['head']}`, this head,", f"It passed on `{c['head']}`, this head,")
for old in ["- DB tests ({db}) and API tests ({api})",
            "- Contract tests ({contract}),",
            "- Forms package tests ({forms}) and presets package tests ({presets}),",
            "- Flutter analyze is clean and {flutter} phone tests pass.",
            "- The phone against the real API and Postgres: {live} tests.",
            "- Portal: {portal} unit tests, and {e2e} Playwright + axe tests",
            "- The repository's tools: {tools} tests."]:
    swap(old.format(**before), old.format(**c))

# The description ends with its attribution, once.
SESSION = 'https://claude.ai/code/session_01JRsGT4Ga9ERtW7nXZy8rUC'
ROBOT = '🤖 Generated with [Claude Code](https://claude.com/claude-code)'
end = at(SESSION)
lines[end:] = [SESSION]
if not any(l == ROBOT for l in lines[:end]):
    lines[end:end] = [ROBOT, '']
assert sum(l == ROBOT for l in lines) == 1
out = '\n'.join(lines) + '\n'
assert len(out) < 65536, len(out)
open(sys.argv[4], 'w', encoding='utf-8').write(out)
print(len(out), 'characters')

#!/usr/bin/env python3
"""The PR description once wave 3's I1a lands: the headline, I1a's bullet under phase 6, and the new
head's counts. To keep the description under GitHub's 65,536 characters, phase 5's per-unit test
notes (P0 to P6), which phase 5's design and the plan hold in full, become one paragraph. Every swap
must match exactly one line.

  DATE=<"Dec 3"> BITES=<count> VERIFY=<sentence> \
    python3 -I pr-body-w3.py BODY.md BEFORE.json COUNTS.json OUT.md

BODY.md is the description as GitHub holds it now (fetched just before); BEFORE.json the counts the
description gives now (wave 2's landing), COUNTS.json the new head's, from local CI's log."""
import json, os, sys

DATE, BITES, VERIFY = os.environ['DATE'], os.environ['BITES'], os.environ['VERIFY']
# Text that waits on I1a's fix round and its verification is drafted between the two brackets;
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


# Phase 5's headline said every confirmed finding was fixed by a test, but P0 settled four points in its
# documents and CO-14 is left to counsel; what holds is that each fix has its test.
swap("and every confirmed finding is fixed by a test that fails without the fix.",
     "and each fix comes with a test that fails without it.")
swap("Phase 6, orders, inventory and alerts, is being built: its first two waves have landed.**",
     "Phase 6, orders, inventory and alerts, is being built: its first two waves and the first unit of "
     "its third have landed.**")

i = at('- **What needs a person:**')
wave3 = [
    f"- **Its third wave's first unit ({DATE}): the schema and the rules** (I1a), landed alone, since every "
    "later unit of the phase builds on it:",
    "  - **Five migrations** (0027 to 0031): the team's stock and its bags as places stock is kept, and "
    "outings, each a day's run with its members and bags; an append-only stock ledger, with each place's "
    "balance of each item kept beside it by the insert trigger, and stock alerts; an encounter's orders; a "
    "patient's alerts; and push tokens with an outbox. Each row is tied to what it records, so a later unit "
    "that writes one wrongly is refused by a rule with its own name: a dispense or a void is of its order's "
    "item, at its order's bag (or the team's stock when it has none) and by its order's quantity, and a void "
    "only of a voided order; a count's absorbing row cancels a dispense or a void of its own line, by its "
    "opposite; a stock alert is opened and closed by movements of its own line, on the outing of the "
    "movement that opened it. The push outbox holds a person, one of three fixed sentences with a count, "
    "and at most one row per person, sentence and hour; its key and its last error are held to their "
    "shapes, so no column can hold a name or free text.",
    "  - **Three item fields and the platform's marks.** An item gains the words the allergy check matches "
    "besides its name, a sensitivity that may be raised but never lowered, and how many days a place may go "
    "uncounted before a recount is due. All three are optional, so every item stored before reads as it did. "
    "The platform marks six items sensitive, among them the Pregnancy test and the Naloxone kit (CO-19), and "
    "the portal's review of a platform update names the new fields in plain words.",
    "  - **The rules, written twice.** What an order needs and who may read it, the allergy check, the "
    "chart's banners, and stock alerts with the outing a movement falls on are each written in TypeScript "
    "for the API and in Dart for the phone, against four hand-written vector files both sides read. The "
    "push sentences, which only the server sends, have vectors of their own.",
    "  - **Its review.** Two independent reviewers read it. One read the migrations and their database "
    "tests line by line, probing them as the app's role and running 1,658 random movements through the "
    "balance trigger against a model of its own; the other read the vectors, both sides' functions and the "
    "preset fields against the design. They found 14 points. The blocker: an order of a sensitive item that "
    "isn't Medical, such as the Injection kit, was shown to a custom role holding the sensitive key without "
    "the problem list's keys; it now asks both, as a sensitive note does. The major one: the push outbox's "
    "key and last error took words, so a name and an item could have been put where a push or a log "
    "reaches, though the design, the migration and its test said they couldn't; each is now held to its one "
    "shape. And an allergy and an item written alike in a script the name normalization doesn't read "
    "(Japanese, say) matched nothing, so the hard stop failed open; the check now reads the text as written "
    "too, and what it still can't see is set out for a clinician in BM-91. Of the other eleven, seven "
    "are fixed: a dispense, a void, a count's absorbing row and a stock alert were not tied to their order "
    "or their line; an instant below the millisecond and a date that is no day were read differently on "
    "each side; a note could ride on any movement, and an order's lists could hold nulls and repeats; and a "
    "case the design names was missing from the vectors. Four were words: the balance guard's comment, and "
    "three places where the design was silent on or contradicted what the code does, which the design now "
    "states. Each fix to the code comes with a test that fails without it. "
    f"{BITES} bites, re-run by script on the landed head, take out each rule and each fix one at a time, and "
    f"each makes a test fail on an assertion. {VERIFY}",
]
lines[i:i] = wave3

# Phase 5's per-unit test notes, in one paragraph.
a = at('**Phase 5, unit P0.**')
b = at("**The driver's second review.**")
assert a < b and all(not l.startswith('## ') for l in lines[a:b]), (a, b)
lines[a:b] = [
    "**Phase 5.** Each unit's tests were written before its code. A script then took the unit's rules out "
    "one at a time to see a test fail, and a test was added where none did; P1's doubled checks on a recent "
    "sign-in and on a reason fail a test only when both go. Two reviewers read each unit from P0 to P5 from "
    "different sides, and three more read the whole phase, each through one lens: sync safety and the test "
    "server; permissions, audit and PHI; accessibility and wording. Each fix comes with a test that fails "
    "without it; most units' fixes were taken out again by script to see those tests fail, and the "
    "whole-phase review's at the phase's last code commit (64 mutations, each failing a test by assertion). "
    "Among the findings: an admin could take a platform update newer than the one they reviewed; a flag "
    "order sent from an old list could undo another admin's change unseen; a Publish whose answer a gateway "
    "replaced with its own page was read as an ended session, and every held change was lost; the audit log "
    "named every flag change's flag but a sensitive one's, so its absence told which patient carried one; "
    "the phone counted a text's length in UTF-16 units where the server counts code points, so a "
    "two-emoji reason would have stayed on the phone for good; a change confirmed on the phone was dated by "
    "the phone's own clock, uncorrected; and a phone could take a team index that left out its own flag "
    "change as holding it. The reviewers compared the phone's body reader with the server's schemas on "
    "140,000 generated bodies and its flag rule with the server's for 9,768 readers and flags, and found no "
    "difference; they compared the test server with the real API push by push, and in a 325-step "
    "differential. Each unit's reviews, findings and fixes are in the Status table of "
    "`docs/design/phase-5-admin-configuration.md`.",
    "",
]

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

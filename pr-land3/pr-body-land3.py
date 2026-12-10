#!/usr/bin/env python3
"""The PR description once I1b's second and third fix rounds and IF-keep land together: the headline,
the IF-ring review's pointer to IF-keep, a bullet for IF-keep under the third wave, a sub-bullet for
the two rounds under I1b, and the new head's counts. Every swap must match exactly one line.

  DATE=<"Dec 10"> ROUNDS_BITES=<n> IFK_BITES=<n> \
    python3 -I pr-body-land3.py BODY.md BEFORE.json COUNTS.json OUT.md

BODY.md is the description as GitHub holds it now (fetched just before); BEFORE.json the counts the
description gives now (I1b's landing, counts-i1b.json); COUNTS.json the new head's. ROUNDS_BITES is
how many of the two rounds' bites ran and bit on the landing's code head, IFK_BITES IF-keep's."""
import json, os, sys

DATE, ROUNDS_BITES, IFK_BITES = os.environ['DATE'], os.environ['ROUNDS_BITES'], os.environ['IFK_BITES']
# Text that waits on I1b-fix3's report or its verification is drafted between the two brackets;
# nothing is written while one is left.
draft = open(__file__, encoding='utf-8').read().count(chr(0x27E6))
if draft:
    sys.exit(f'{draft} drafted passages are left in this script: settle them first')
lines = open(sys.argv[1], encoding='utf-8').read().replace('\r\n', '\n').split('\n')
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


swap("Phase 6, orders, inventory and alerts, is being built: its first four waves have landed, all but "
     "the third wave's focus-keeping sweep (IF-keep), which is still being built.**",
     "Phase 6, orders, inventory and alerts, is being built: its first four waves have landed, and its "
     "fifth is being built.**")

swap("when a line goes in above it: IF-keep sweeps every screen in wave 3, beside I1a.",
     "when a line goes in above it: IF-keep swept every screen in wave 3 (below).")

# I1b's review: the line said a second round was running; the two rounds get a sub-bullet of their own.
swap(" A second small round, running now, takes up a question the build left open: an end of a "
     "sensitive alert from someone who may not read it, applied today, will be held for a reviewer who "
     "may, as a hidden flag's change is.", "")
i = at('- **What needs a person:**')
assert lines[i - 1].startswith('  - **Its review.** Two independent reviewers read it, one the server '
                               'and one the phone'), lines[i - 1][:80]
lines[i:i] = [
    f"  - **Two small rounds after it ({DATE}).** The second took up a question the build left open: an "
    "end of a sensitive alert from someone who may no longer read it, such as a member whose role lost "
    "the sensitive key while their phone was offline, applied at once. It is now held for a reviewer who "
    "may read the alert, as a hidden flag's change is, while the author's own end, and anyone's end of "
    "an alert not marked sensitive, still applies at once. The round also made the test server refuse "
    "an accept of a held change the chart already holds, as the route does. Its verifier found both "
    "sound for every sender, and one fault older than either: a change handed over at a removal that the "
    "chart already held as its sender sent it went into the review queue, and a reject told its sender "
    "the change wasn't applied, so an order's notice would have invited a second order of the same "
    "thing. The third round answers such a hand-over as recorded, with the hash the server holds, and "
    "holds it for no one; another value under the ID is still held. Its verifier ran 217 hand-over "
    "cases on the API and the test server, which answer every one alike, and found no route that still "
    "brings such a change into the queue; its one finding, the phone's words after a removal whose "
    "hand-over the server held nothing of, goes to IF-keep's fix round. "
    f"{ROUNDS_BITES} bites, run by script on this head, take out each of the two rounds' rules one at a "
    "time, and each makes a test fail on an assertion.",
]

# IF-keep, under the third wave, before the fourth.
i = at('- **Its fourth wave (Dec 9): orders and patient alerts, synced** (I1b)')
lines[i:i] = [
    f"- **Its third wave's second unit ({DATE}): a control keeps its focus when a row goes in above it** "
    "(IF-keep), landed with I1b's two small rounds:",
    "  - **The fault.** Where a list's rows of one kind carried no key, Flutter matched them by place. A "
    "row going in above the one the keyboard was on, such as a problem a sync brought whose title sorts "
    "first, handed that row's focus, and TalkBack's, to the record below it: the ring stayed where it "
    "was, TalkBack read the other record, and Enter opened it. A line going in above a button, such as "
    "the reason a press was refused, took the focus off the button.",
    "  - **The sweep.** Every list's rows, across 32 files of the app's screens, now carry a key naming "
    "their record or their role, so each row follows its record and a button keeps its focus. A check in "
    "every screen test (`expectRowsKeyed`) fails a list whose row carries no key, naming the row and the "
    "list, with one exception it names. Needs attention's list finds a card by its key when one above it "
    "is resolved, and Home's tiles keep their state when scrolled out of sight. "
    f"{IFK_BITES} bites, re-run by script on this head, take out each key and the check one at a time, "
    "and each makes a test fail on an assertion.",
    "  - **Its verification.** An independent verifier ran the ring's walks five times before and after "
    "the sweep, with the same Tab order in all 90 walks, and probed each fixed button in Day, at 200% "
    "text and at 320 px. It found the sweep sound, and four faults that a fix round, IF-keep-fix, takes "
    "next: at 200% text, a button pushed past what its list lays out keeps the focus with no ring and no "
    "TalkBack node, a limit the ring had named; the Referrals sheet's add form, the check's one "
    "exception, loses the focus on a second keyboard add, and a sync erases its typed details, as before "
    "the sweep; the exception also covers a second sheet, where its reason doesn't hold; and after a "
    "person moves a problem's status from the keyboard, the focus goes to Back, so a second Enter leaves "
    "the screen, as before the sweep.",
]

# The method: when a builder commits (two builders a usage limit stopped on Dec 9 had committed nothing).
swap("- **Surviving a stop on any machine:** a builder's commits carry its report and bites file;",
     "- **Surviving a stop on any machine:** a builder commits each card as soon as its own tests pass, "
     "before the bites and the whole suites, and its commits carry its report and bites file;")

swap(f"It passed on `{before['head']}`, this head,", f"It passed on `{c['head']}`, this head,")
for old in ["- DB tests ({db}) and API tests ({api})",
            "- Contract tests ({contract}),",
            "- Forms package tests ({forms}) and presets package tests ({presets}),",
            "- Flutter analyze is clean and {flutter} phone tests pass.",
            "- The phone against the real API and Postgres: {live} tests.",
            "- Portal: {portal} unit tests, and {e2e} Playwright + axe tests",
            "- The repository's tools: {tools} tests."]:
    if old.format(**before) != old.format(**c):
        swap(old.format(**before), old.format(**c))
    else:
        swap(old.format(**before), old.format(**before))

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

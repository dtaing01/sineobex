#!/usr/bin/env python3
"""The PR description once wave 5 lands: I0-words (the portal's tables) and I2 (stock, outings and
the reads around them), together or one after the other. It condenses five of phase 6's earlier
review bullets to make room (the description must stay under GitHub's 65,536 characters), adds a
bullet per unit before "What needs a person", and puts the new head's counts in. Every swap must
match exactly one line; a condensation replaces its whole line, so it can run again.
  LAND=<both|words|i2> W_DATE=<"Dec 11"> I2_DATE=<"Dec 11"> W_BITES=<n> I2_BITES=<n> NROWS=<n> \
    python3 -I pr-body-w5.py BODY.md BEFORE.json COUNTS.json OUT.md
LAND=words lands I0-words alone; LAND=i2 lands I2 after I0-words has; LAND=both lands them together.
BODY.md is the description as GitHub holds it now (fetched just before); BEFORE.json the counts it
gives now (counts-land3.json, or the last landing's); COUNTS.json the new head's. W_BITES and I2_BITES
are how many of each unit's bites (its fix round's included) ran and bit on the landing's code head;
NROWS is how many rows phase 6 has added to docs/decisions-for-review.md."""
import json, os, sys
LAND = os.environ['LAND']
assert LAND in ('both', 'words', 'i2'), LAND
WORDS, I2 = LAND in ('both', 'words'), LAND in ('both', 'i2')
env = lambda k: os.environ[k] if k in os.environ else sys.exit(f'{k} is not set')
W_DATE, W_BITES = (env('W_DATE'), env('W_BITES')) if WORDS else ('', '')
I2_DATE, I2_BITES = (env('I2_DATE'), env('I2_BITES')) if I2 else ('', '')
NROWS = env('NROWS')
# Text that waits on the fix rounds' reports or their verification is drafted between the two
# brackets; nothing is written while one is left.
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
def condense(prefix, new):
    assert new.startswith(prefix), prefix
    lines[at(prefix)] = new

# The headline.
FOUR = "its first four waves have landed, and its fifth is being built.**"
ONE_OF_FIVE = ("its first four waves and the first unit of its fifth have landed, and the fifth's second "
               "unit is being built.**")
FIVE = "its first five waves have landed, and ⟦its sixth is being built⟧.**"
swap(*{'both': (FOUR, FIVE), 'words': (FOUR, ONE_OF_FIVE), 'i2': (ONE_OF_FIVE, FIVE)}[LAND])

# Five of the earlier review bullets, condensed. Each says what was found and fixed, by whom, and how
# the fixes were held; the reports, linked from the design's Status, keep the rest.
condense("  - **Its review.** Two independent reviewers found five problems,",
    "  - **Its review.** Two independent reviewers found five problems, each now fixed with a test that "
    "fails without it. Three left the team to row-level security: the review queue's patient of a held "
    "change (migration 0026 names the team in all fifteen lookups), the receipt a change follows or "
    "answers, and a desk's card under another team's card ID, which now answers 409 where it answered "
    "500. Two were gaps in the tests, among them the end-to-end gate's test, which took a gate allowed "
    "to fail as standing for the shards; CI's workflow now refuses `continue-on-error`. A second review "
    "of the fixes found one more gap, closed: the team test of `patient_of_change` now checks its "
    "newest body.")
condense("  - **Its review.** Two independent reviewers found ten problems.",
    "  - **Its review.** Two independent reviewers found ten problems. Nine are fixed, each with a test "
    "that fails without it, and the ring drawn over a closing dialog is kept, since it shows where the "
    "focus is. The two blockers were at a removal's hand-over: its wipe could delete the only copy of a "
    "phone's value, and a receipt for another record could confirm a change the server never applied. "
    "The hand-over now answers with the hash the server holds, the phone keeps every change it didn't "
    "take, and a receipt or a held change answers only its own change (D166). Tab's round of a page then "
    "took six fix rounds, each verified by a reader who had not written it, before its verifier found no "
    "fault a person meets, so whether to keep the ring's own Tab order or lean on Flutter's is a "
    "decision for the project lead (PL-37). The rounds also found that most screens lose a control's "
    "focus, and TalkBack's, when a line goes in above it: IF-keep swept every screen in wave 3 (below). "
    "192 bites, re-run by script on the landed head, take out each fix and the wave's main rules one at "
    "a time, and each makes a test fail on an assertion.")
condense("  - **Its review.** Two independent reviewers read it. One read the migrations",
    "  - **Its review.** Two independent reviewers read it. One read the migrations and their database "
    "tests, running 1,658 random movements through the balance trigger against a model of its own; the "
    "other read the vectors, both sides' functions and the preset fields. They found 14 points. The "
    "blocker: an order of a sensitive item that isn't Medical, such as the Injection kit, was shown to a "
    "custom role holding the sensitive key without the problem list's keys; it now asks both, as a "
    "sensitive note does. The push outbox's key and last error took words, so a name could have reached "
    "a push or a log; each now holds one shape. An allergy written in a script the name normalization "
    "doesn't read matched nothing, so the hard stop failed open; the check now reads the text as written "
    "too, and BM-91 sets out for a clinician what it still can't see. Seven more were fixed in the code "
    "and four in the words, each fix to the code with a test that fails without it. 379 bites, re-run by "
    "script on the landed head, take out each rule and each fix one at a time, and each makes a test "
    "fail on an assertion. Its verifier found that a soft hyphen or a zero width space inside a word let "
    "the hard stop miss it; a third reading now drops those characters, and the phone, the API's Node "
    "and the preview's Deno read every Unicode code point alike, checked in CI by a digest.")
condense("  - **Its review.** Two independent reviewers read it, one the server and one the phone",
    "  - **Its review.** Two independent reviewers read it, one the server and one the phone and its test "
    "server, which they compared with the real API push by push. They found 16 points. The blocker: the "
    "portal no longer typechecked. The major one: the test server held changes the API refuses, so a "
    "phone test could learn to let go of a change no one would ever decide. Three more changed what a "
    "person is told or what stock records, among them a void that went on the outing of its own time "
    "where it belongs on its dispense's; three were the test server answering otherwise than the API; "
    "the rest were tests and words. All sixteen are fixed in one round, each rule they touch with a test "
    "that fails without it. 220 bites, re-run by script on the landed head, take out each rule and each "
    "fix one at a time, and each makes a test fail on an assertion. An independent verifier re-ran both "
    "reviews' probes and mutations against the fix round, with probes of its own, and found no fault "
    "in it.")
condense("  - **Two small rounds after it (Dec 10).**",
    "  - **Two small rounds after it (Dec 10).** An end of a sensitive alert from someone who may no "
    "longer read it, such as a member whose role lost the sensitive key while their phone was offline, "
    "is now held for a reviewer who may read the alert, as a hidden flag's change is; the author's own "
    "end, and anyone's end of an alert not marked sensitive, still applies at once. A change handed over "
    "at a removal that the chart already held as its sender sent it used to go into the review queue, "
    "where a reject told its sender it wasn't applied and so invited a second order of the same thing; "
    "such a hand-over is now answered as recorded, with the hash the server holds, and held for no one. "
    "Its verifier ran 217 hand-over cases on the API and the test server, which answer every one alike. "
    "14 bites, run by script on the landed head, take out each of the two rounds' rules one at a time, "
    "and each makes a test fail on an assertion.")
if any('45 bites, re-run by script on this head,' in l for l in lines):
    swap('45 bites, re-run by script on this head,', '45 bites, re-run by script on the landed head,')

# Wave 5's bullets, before "What needs a person".
i = at('- **What needs a person:**')
if WORDS:
    how = 'landed with I2 (below)' if LAND == 'both' else 'landed alone, while I2 finished its fix round'
    lines[i:i] = [
        f"- **Its fifth wave's first unit ({W_DATE}): the portal's tables keep each word whole** "
        f"(I0-words), {how}:",
        "  - **The rule.** The portal's tables wrapped any word at any letter when their columns ran out "
        "of room, so a short word such as a place's name could split at narrow widths (plan risk 14). A "
        "table now shows its columns only where every word in it fits whole, measured in the page "
        "whenever the window's width or the table's rows change, and otherwise shows each row as a card. "
        "A word longer than any line, such as a pasted address, is the one thing that still breaks, in a "
        "table or outside one (the top bar, an allergy's lines, a duplicate pair's lines). ⟦the audit "
        "log's results (C4), if a person meets it⟧",
        "  - **Its review and fix round.** Two independent reviewers found ⟦14⟧ problems. The build had "
        "stacked each table below a fixed width chosen for demo data, and real values broke it: pages "
        "scrolled sideways at 320 px with text spacing (Team members by 285 px under a long email "
        "address), and words still split at wider widths. The fix round replaced the fixed widths with "
        "the rule above, and each table's cases now run with two data sets, long ordinary words and one "
        f"long word. {W_BITES} bites, run by the round's own script until `tools/bites.mjs` can drive a "
        "browser, take out each fix one at a time, and each makes a test fail on an assertion. ⟦Its "
        "verification⟧ A stacked table's rows are drawn as blocks with no table roles of their own, "
        "which ⟦some screen readers⟧ may not read as a table; I6's portal screens will weigh explicit "
        "roles.",
    ]
    i += 3
if I2:
    how = ', landed with I0-words (above)' if LAND == 'both' else ''
    lines[i:i] = [
        f"- **Its fifth wave's second unit ({I2_DATE}): stock, outings and the reads around them** "
        f"(I2){how}:",
        "  - **Stock.** The team's stock and each bag are places stock is kept; the team's stock is "
        "listed first, and has no ID of its own until its first movement. A restock moves up to 200 "
        "lines from the team's stock into a bag, a receipt brings stock into the team's stock, and a "
        "count writes each line's difference to the ledger, its first count setting the place up. A "
        "count above 99,999, or one that would move a line by more than 9,999, is refused as out of "
        "range. An item a place no longer carries can be marked so ⟦what that does to its alerts⟧. Each "
        "act carries an ID that is a key of its team, so an act sent twice writes once, and the second "
        "send is answered with the balances as they are now.",
        "  - **Outings.** A lead starts a day's run with its members and bags, and ends it. A bag goes on "
        "one outing a day, ended or not, and an end is stamped by the API's clock (TM-37). A phone's "
        "field bundle gives it the day by the server's clock, the person's own bags and the day's "
        "outings.",
        "  - **Reads.** Stock alerts, oldest first, and Home's count of them; a phone's copy of an alert "
        "carries neither a balance nor an outing. The supply log: a place's movements by whole UTC days, "
        "100 lines a page. The orders to review: newest first, 50 a page, each with the allergies its "
        "giver overrode and whether it was voided. A chart now carries its patient's alerts and lab "
        "orders. Every read that names a patient logs which patients it showed. ⟦F8: what the supply log "
        "and an alert show of a line the reader may not read (CO-19)⟧",
        "  - **Its review.** Two independent reviewers read it, ⟦one the routes' rules and the ledger, "
        "one the reads, permissions and the test server⟧. ⟦What they found⟧",
        "  - **Its fix round.** ⟦F1 to F9, and what its verifier found⟧ "
        f"{I2_BITES} bites, re-run by script on the landed head, take out each rule and each fix one at a "
        "time, and each makes a test fail on an assertion.",
    ]

# What needs a person.
swap("- **What needs a person:** 43 new rows", f"- **What needs a person:** {NROWS} new rows")
if I2:
    swap("which items' orders are sensitive (CO-19)",
         "which items' orders are sensitive, and what the supply log and a stock alert show of them "
         "(CO-19)")
    swap("who decides a held order or alert that no reviewer in the team may read (BM-108)",
         "who decides a held order or alert, or reviews a flagged order, that no reviewer in the team "
         "may read (BM-108)")

# How it was tested.
if WORDS:
    swap("and owner pages at 320 px, with and without text spacing.",
         "and owner pages at 320 px, with and without text spacing. Each table's words are checked ⟦at "
         "which widths⟧, with long ordinary words and with one long word.")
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

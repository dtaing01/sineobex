#!/usr/bin/env python3
"""The PR description once phase 6's second wave lands: I0-held, IF-ring, their review and fix round;
the new head and its counts. Every swap must match exactly one line.

  DATE=<"Dec 3"> BITES=<count> VERIFY=<sentence> python3 -I pr-body-w2.py BODY.md COUNTS.json OUT.md

BODY.md is the description as GitHub holds it now (fetched just before), COUNTS.json the head and the
suites' counts from local CI's log, as counts-p6b.json has them."""
import json, os, sys

DATE, BITES, VERIFY = os.environ['DATE'], os.environ['BITES'], os.environ['VERIFY']
# Text that waits on the fourth ring round's report is drafted between the two brackets; nothing is
# written while one is left.
draft = open(__file__, encoding='utf-8').read().count(chr(0x27E6))
if draft:
    sys.exit(f'{draft} drafted passages are left in this script: settle them first')
lines = open(sys.argv[1], encoding='utf-8').read().split('\n')
c = json.load(open(sys.argv[2]))
before = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'counts-p6b.json')))


def at(prefix):
    hits = [i for i, l in enumerate(lines) if l.startswith(prefix)]
    assert len(hits) == 1, (prefix, hits)
    return hits[0]


def swap(old, new):
    hits = [i for i, l in enumerate(lines) if old in l]
    assert len(hits) == 1, (old, hits)
    assert lines[hits[0]].count(old) == 1, old
    lines[hits[0]] = lines[hits[0]].replace(old, new)


swap("Phase 6, orders, inventory and alerts, is being built: its first wave has landed.**",
     "Phase 6, orders, inventory and alerts, is being built: its first two waves have landed.**")
swap("  - a held answer that keeps naming another hash, shown as a sync fault with its own backoff;",
     "  - a change whose answers keep naming another hash, or refusing the one it sent, shown as a sync fault "
     "with its own backoff;")
i = at('- **What needs a person:** 37 new rows')
wave2 = [
    f"- **Its second wave ({DATE}).** The first unit's third part and the focus ring, built side by side:",
    "  - **A stuck change** (I0-held). A change whose answers keep naming another hash, or keep refusing the "
    "hash it sent, used to hold back every later push. It now backs off on its own, counted in its own outbox "
    "row so an unlock or a restart doesn't reset it, while every other change goes at the next tick. After "
    "three pushes in a row it shows in Needs attention as a sync fault: still unconfirmed, never let go of, "
    "and still trying. Only the person's own Sync now, or Wait when signing out, sends it early. A fault "
    "doesn't block Complete, since nothing on the phone ends one (BM-105). Its card says to tell a Program "
    "Admin, who has no tool for it yet (PL-36).",
    "  - **One focus ring for the whole app** (IF-ring). It is drawn at the root round whatever the keyboard "
    "focuses, above every page, dialog and sheet, and shows only after a key press, as the web's "
    "`:focus-visible` does. It follows the control's own shape, and where an outside ring would be cut off it "
    "is drawn inside the control's edge. It is at 3:1 or more on every fill a ringed control sits on in the "
    "three themes (lowest 3.66:1). Each Tab stop is scrolled on screen with room for its ring, in either "
    "direction. Tab's round of a page, a sheet or a dialog meets every stop once, in reading order with "
    "each list's stops together, and comes back inside it; a list is built whole for a frame before Tab "
    "enters or leaves it, so its true first or last row is reached, and a page with nothing to focus is "
    "passed over. A control the keyboard is on stays in sight when a line goes in above it, such as the "
    "reason a press was refused, and when the focus comes back to it as a dialog closes; the ring never "
    "fights a person's own scroll or the app's.",
    "  - **Its review.** Two independent reviewers found ten problems. Nine are fixed, each with a test that "
    "fails without the fix, and one is kept on purpose. The two blockers were at a removal's hand-over: a "
    "change the server held under another value was counted as handed over on the hash the phone sent, so the "
    "removal's wipe deleted the only copy of the phone's value. The hand-over now answers with the hash the "
    "server holds, and the phone keeps every change it didn't take, locked. A receipt for another record "
    "carrying the same value had confirmed a change the server never applied. A receipt or a held change now "
    "answers only its own change, and any other change under its ID is refused (D166). The other fixes: Tab "
    "and Shift+Tab bring a control on screen with room for its ring; New patient's boxes round its name "
    "fields left Tab's order; a segmented button's segments are ringed inside its outline; each Needs "
    "attention card's heading is a header of its own; and a test holds the fault list's filter. The ring "
    "drawn over a closing dialog or a snack bar is kept, since it shows where the focus is. One test outside "
    "the fix units expected a forced sync to send a stuck change early, and now waits out its retry. "
    "An independent verification of the fixes found the sync side sound and two faults in Tab's round "
    "of a page: at a page's end Tab left the page for a control off screen, and around a long list a "
    "round closed early or met a stop twice. A second ring round fixed both; its own verification found "
    "a keyboard trap on a tab page with nothing to focus (older than the ring), a frame lost to a "
    "whole-list build on Tab's every press, and the date picker's year grid entered a century away. A "
    "third round fixed those, a tall row's name hidden under the Patients tab's search box, and three "
    "saves that moved the focus off the page; its verification found the test check passing a stop a "
    "dialog cut off, and a refused button pushed off the screen. A fourth round fixed both; its "
    "verification found a refused button still left off the correction sheet at 115% and 120% text, a "
    "person's held drag and the note form's glide cut short, a growing section followed for one frame "
    "only, and the control a closing dialog gives the focus back to left out of sight. A fifth round "
    "fixed those; its verification found Tab throwing on every press on the patient chart wherever its "
    "timeline lay past what its list lays out (older than that round), and four smaller faults in "
    "keeping a control in sight. A sixth round fixed those with one rule for a control's place on the "
    "page, and took every screen a person reaches by keyboard into Tab's round test; its verification "
    "found no fault a person meets, and one test that passed without the rule at 100% text, fixed on "
    "landing. The ring's own Tab order took six rounds to hold, so whether to keep it or lean on "
    "Flutter's own is a decision for the project lead (PL-37). The rounds also found that most screens lose a control's focus, and "
    "TalkBack's, when a line goes in above it: IF-keep sweeps every screen in wave 3, beside I1a. "
    f"{BITES} bites, re-run by script on the landed head, take out each fix and the wave's main rules one at "
    f"a time, and each makes a test fail on an assertion. {VERIFY}",
]
lines[i:i] = wave2
swap("- **What needs a person:** 37 new rows in `docs/decisions-for-review.md`, each a default built for "
     "review. Among them are the push provider's accounts (BF-11, PL-32), counsel's question on push (CO-16), "
     "and which items' orders are sensitive (CO-19).",
     "- **What needs a person:** 40 new rows in `docs/decisions-for-review.md`, each a default built for "
     "review. Among them are the push provider's accounts (BF-11, PL-32), counsel's question on push (CO-16), "
     "which items' orders are sensitive (CO-19), and three the second wave's build found: who fixes a "
     "sync fault, and with what (PL-36), whether a fault blocks Complete (BM-105), and whether to keep "
     "the focus ring's own Tab order (PL-37).")
swap(f"It passed on `{before['head']}`, this head,", f"It passed on `{c['head']}`, this head,")
for key, old in [('db', "- DB tests ({db}) and API tests ({api})"),
                 ('contract', "- Contract tests ({contract}),"),
                 ('forms', "- Forms package tests ({forms}) and presets package tests ({presets}),"),
                 ('flutter', "- Flutter analyze is clean and {flutter} phone tests pass."),
                 ('live', "- The phone against the real API and Postgres: {live} tests."),
                 ('portal', "- Portal: {portal} unit tests, and {e2e} Playwright + axe tests"),
                 ('tools', "- The repository's tools: {tools} tests.")]:
    swap(old.format(**before), old.format(**c))
# The description ends with its attribution, once: the robot line, a blank line and the session.
SESSION = 'https://claude.ai/code/session_01JRsGT4Ga9ERtW7nXZy8rUC'
ROBOT = '\N{ROBOT FACE} Generated with [Claude Code](https://claude.com/claude-code)'
end = [i for i, l in enumerate(lines) if l.startswith(SESSION)]
assert len(end) == 1, end
lines[end[0]:] = [SESSION]
if ROBOT not in lines:
    lines[end[0]:end[0]] = [ROBOT, '']
assert lines.count(ROBOT) == 1
out = '\n'.join(lines) + '\n'
assert len(out) < 65536, len(out)
open(sys.argv[3], 'w', encoding='utf-8').write(out)
print(len(out), 'characters')

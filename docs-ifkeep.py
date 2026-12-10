#!/usr/bin/env python3
"""IF-keep's documents, landing with I1b's second and third fix rounds. Runs after docs-i1b-fix23.py,
on the same landing worktree; every replacement must match exactly once.

  - the design: Status, the IF row, 2.3's limits sentence and an As built paragraph, the screens'
    checks, the shared files, 13.4's IF-keep and I5-home rows;
  - the plan's phase 6 row and risk 15; the accessibility page;
  - the handoff: IF-keep's and I0-words' rows; the bites index;
  - the templates of a unit's brief, a review and a verification: what to do when a tool rule
    refuses a helper agent's write of its report (IF-keep's F1);
  - the unit's report (completed at the landing) and bites file, and two earlier bites re-pointed.

  DATE="Dec 10" PUSHED=<sha> RUN=<sha> REPORT=<completed report> BITES_FILE=<the unit's bites.json> \\
  REANCHORED=<the unit's re-anchored earlier bites> python3 -I docs-ifkeep.py <landing worktree>

PUSHED: the PR head the landing starts from; RUN: the landing's code head (IF-keep's last commit),
where the bites ran."""
import json, os, sys

root = sys.argv[1]
draft = open(__file__, encoding='utf-8').read().count(chr(0x27E6))
if draft:
    sys.exit(f'{draft} drafted passages are left in this script: settle them first')

E = {k: os.environ[k] for k in ('DATE', 'PUSHED', 'RUN', 'REPORT', 'BITES_FILE', 'REANCHORED')}
for k in ('PUSHED', 'RUN'):
    E[k] = E[k][:7]
DATE = E['DATE']


def apply(path, pairs):
    p = os.path.join(root, path)
    text = open(p, encoding='utf-8').read()
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            sys.exit(f'{path}: {n} matches for {old[:80]!r}')
        text = text.replace(old, new)
    open(p, 'w', encoding='utf-8').write(text)


def line_of(path, prefix, new=None, after=None):
    """Replaces the one line starting with `prefix` by `new`, or puts `after` after it."""
    p = os.path.join(root, path)
    lines = open(p, encoding='utf-8').read().split('\n')
    hits = [i for i, l in enumerate(lines) if l.startswith(prefix)]
    if len(hits) != 1:
        sys.exit(f'{path}: {len(hits)} lines start {prefix!r}')
    i = hits[0]
    if new is not None:
        lines[i] = new
    if after is not None:
        lines[i + 1:i + 1] = after.rstrip('\n').split('\n')
    open(p, 'w', encoding='utf-8').write('\n'.join(lines))


def in_row(path, row, old, new):
    """Replaces `old` once inside the table row whose first cell is `row`."""
    p = os.path.join(root, path)
    lines = open(p, encoding='utf-8').read().split('\n')
    hits = [i for i, l in enumerate(lines) if l.startswith(f'| {row} |')]
    if len(hits) != 1:
        sys.exit(f'{path}: {len(hits)} rows {row}')
    i = hits[0]
    if lines[i].count(old) != 1:
        sys.exit(f'{path}: row {row} holds {lines[i].count(old)} of {old[:60]!r}')
    lines[i] = lines[i].replace(old, new)
    open(p, 'w', encoding='utf-8').write('\n'.join(lines))


# --- The design ---------------------------------------------------------------------------------

DESIGN = 'docs/design/phase-6-orders-inventory-alerts.md'
ifkeep_built = (
    f"**As built (IF-keep, {DATE}).** Every list row a line or a row can go in above is keyed, by its "
    "role where it is one of a kind (`addendum.add`, `summary.saveAndClose`) and by its record's ID "
    "where rows repeat (a visit's notes, the timeline's visits and referrals, the chart's problems, "
    "allergies and street names, the queues, Needs attention's cards, the patient picker's and the "
    "duplicate panel's candidates), in 32 files under `lib/features`. A refusal, a notice or a record "
    "that goes in above a control now moves the control's row with it, where it was built anew, and "
    "the control keeps the keyboard's focus, its ring and TalkBack's node. Unkeyed, a row of one kind "
    "also handed its own state to the record that went in above it: the chart's open problem gave its "
    "focus and TalkBack's node to another problem, so Enter opened that one. The one builder list, "
    "Needs attention's, finds a row by its key (`findItemIndexCallback`). `expectGuidelines` ends with "
    "`expectRowsKeyed`, so every screen's checks fail a Tab stop in a list's row unless the row itself "
    "is keyed: no two rows may share a key, a builder list needs an index callback, a list inside "
    "another is keyed at the outer row, and Flutter's own lists (the date picker's, a dropdown's) are "
    "left out. Home's tiles keep alive (`_TilesState`), so Home at 200% text is back in Tab's round "
    "and the server is asked no more often. Columns, Wraps, Rows and loops were audited by hand (the "
    "unit's report, `docs/plan/phase-6-orders-inventory-alerts/reports/if-keep.md`); nothing checks "
    "them at run time. No key changes what a screen shows, Tab's order or what TalkBack reads: the "
    "second ring round's walks and both semantics probes are the same before and after. An "
    "independent verification judged the unit sound but for five findings. The first, the report's "
    "gaps, was closed at the landing. The other four go to its fix round, IF-keep-fix. (1) At 200% "
    "text, a line taller than the list's cache room, put in above a control near the list's foot, "
    "pushes the keyed row past what the list lays out. The row has no place there, so the focus stays "
    "on the control out of sight, with no ring and no TalkBack node. This is the limit IF-ring's As "
    "built names; seven routes' cases and Sign in's Continue check only the focus at 200%. (2) The "
    "Referrals sheet's Add referral form is left unkeyed: a focused text field in a keyed row moved "
    "past what its list lays out throws when it shows its caret (Flutter's `getOffsetToReveal`). So a "
    "second add from the keyboard loses the focus, and a sync that brings a referral in above the form "
    "erases the Details being typed. (3) The check's exemption for that form covers every list in its "
    "file. (4) After a person's own move of a problem's status from the keyboard, the focus goes to "
    "Back, where a second Enter leaves the screen, as it did before the unit. The verification also "
    "asks whether a button drawn busy keeps its focus on a phone, where a frame can show it busy "
    "before a refusal comes back; the tests' fakes answer at once, so none has shown it.\n\n")
apply(DESIGN, [
    ("and I1 (I1a in wave 3, I1b in wave 4); IF-keep in flight, the rest not started",
     "I1 (I1a in wave 3, I1b in wave 4) and IF-keep (wave 3); I0-words in flight, the rest not "
     "started"),
    ("| IF The focus ring | In part. **IF-ring** landed in wave 2 (Dec 4)",
     f"| IF The focus ring | Done ({DATE}) but for IF-keep's fix round, IF-keep-fix, which runs next. "
     "**IF-ring** landed in wave 2 (Dec 4)"),
    ("Left: **IF-keep** (wave 3), which the rounds found: a control keeps its focus, and TalkBack's, "
     "when a line or a row goes in above it |",
     f"**IF-keep** landed with I1b's last two fix rounds ({DATE}), after an independent verification. "
     "Every list row a line or a row can go in above is keyed by its role or its record, so its "
     "control keeps its focus and TalkBack's, and every screen's checks fail a Tab stop in an unkeyed "
     "list row (2.3, \"As built (IF-keep)\"). Four of the verification's findings go to IF-keep-fix: a "
     "control pushed out of sight at 200% text, the Referrals sheet's form, the check's exemption, "
     "and the focus after a status move |"),
    ("the summary's and the correction sheet's buttons are keyed, and the other screens are IF-keep's, "
     "in wave 3 (13.4).",
     "the summary's and the correction sheet's buttons were keyed then, and IF-keep keyed the rest "
     "(\"As built (IF-keep)\", below)."),
    ("\n## 3. The design in one page\n", "\n" + ifkeep_built + "## 3. The design in one page\n"),
    ("In a `ListView(children: ...)`, a control a line or a row can go in above (a refusal, a notice) "
     "has a key, so it isn't built anew and its focus stays on it (IF-keep) (2.3, \"As built\").",
     "A Tab stop in a list's row sits in a row keyed by its role or its record, and a builder list "
     "finds a row by its key, so a line or a row that goes in above a control doesn't build it anew "
     "and its focus stays on it; every screen's checks fail one that isn't (`expectRowsKeyed`, in "
     "`expectGuidelines`). Nothing checks a Column, so a control a line can go in above in one is "
     "keyed by hand (2.3, \"As built (IF-keep)\")."),
    ("IF-keep (a Tab stop in a list's child has a key), as the coordinator's edit in the card's commit.",
     "IF-keep (a Tab stop in a list's child has a key), which landed in the unit's own commits, with "
     "one named exemption (the Referrals sheet's form) for its fix round to take out; it also keyed "
     "the one row of `forms_test_helpers.dart`'s `pumpField`."),
])
in_row(DESIGN, 'IF-keep', "and on the summary when a sync's notice goes in above Save & Close |",
       "and on the summary when a sync's notice goes in above Save & Close. As built: 2.3, \"As built "
       "(IF-keep)\" |")
in_row(DESIGN, 'I5-home', "(`scripted_api.dart` answers `/v1/me/counts`) |",
       "(`scripted_api.dart` answers `/v1/me/counts`); the tile keyed by its role, as Home's tiles are, "
       "which keep alive (2.3, \"As built (IF-keep)\") |")

# --- The plan and the accessibility page ---------------------------------------------------------

apply('IMPLEMENTATION_PLAN.md', [
    ("which also found a pattern on most screens that loses a control's focus when a line goes in "
     "above it: IF-keep sweeps it in wave 3, beside I1a.",
     "which also found a pattern on most screens that loses a control's focus when a line goes in "
     f"above it: IF-keep, built in wave 3, landed {DATE}, keying every list row a line or a row can go "
     "in above, with a check in every screen's test; its verification left four findings to a fix "
     "round (a control pushed out of sight at 200% text, the Referrals sheet's form, the check's "
     "exemption, the focus after a status move)."),
    ("a new control needs nothing of its own.",
     f"a new control needs nothing of its own. Since IF-keep ({DATE}), a control keeps its focus when "
     "a line or a row goes in above it in a list, and every screen's test checks that its row is "
     "keyed."),
])
apply('docs/compliance/accessibility.md', [
    ("correction sheet's buttons are keyed; phase 6's IF-keep sweeps every other screen, with a check\n"
     "  in every screen's test, before this phase's screens are built (its design, 13.4).\n",
     f"correction sheet's buttons were keyed first. Since phase 6's IF-keep ({DATE}), every list row a\n"
     "  line or a row can go in above is keyed by its role or its record, so the control keeps both\n"
     "  focuses, and every screen's test fails a Tab stop in an unkeyed list row. Left for its fix\n"
     "  round: at 200% text a control pushed past what its list lays out keeps the focus out of sight,\n"
     "  with no ring and no TalkBack node, until the next Tab; the Referrals sheet's Add referral form\n"
     "  still loses the focus, and the Details being typed, when a referral goes in above it; and after\n"
     "  a person's own move of a problem's status, the focus goes to Back (the design's 2.3, \"As built\n"
     "  (IF-keep)\").\n"),
])

# --- The handoff and the bites index ------------------------------------------------------------

HANDOFF = 'docs/plan/phase-6-orders-inventory-alerts/README.md'
in_row(HANDOFF, 'IF-keep',
       "Building, from `e4b9c56`. A usage limit stopped it on Dec 4 after six commits; a continuation "
       "took it up on Dec 9 from `7037c79`, and another limit stopped that one the same day after "
       "seventeen more, at `05f0e70`; a second continuation took it up from there, with a verifier "
       "after it. It lands after I1b, rebased onto it | `p6/if-keep`; `claude/p6-wip-if-keep` from its "
       "first commit |",
       "Built from `e4b9c56`: a usage limit stopped it on Dec 4 after six commits, and two continuations "
       "on Dec 9 finished it at `035df99`, 28 commits. Verified sound but for five findings: the "
       "report's gaps, closed at the landing (`reports/if-keep.md`), and four for its fix round, "
       f"IF-keep-fix, which runs next from the landed head. Landed {DATE} with I1b's second and third "
       f"fix rounds, in the push after `{E['PUSHED']}`: its 28 commits, cherry-picked unchanged, ending "
       f"`{E['RUN']}`. ⟦its bites at the landing's code head⟧ (`bites/if-keep.json`) | `p6/if-keep` "
       "(`035df99`); `claude/p6-wip-if-keep` (`035df99`) |")
line_of(HANDOFF, "  (I1b-fix2's report, open question 3).", after=(
    "  IF-keep's verification asks one more of I4-needs-attention (`verify-ifkeep/verify.md`,\n"
    "  question 1): Needs attention's card actions, the `Wrap` of buttons in\n"
    "  `needs_attention_screen.dart`, carry no keys. No way was found for a button to go in above\n"
    "  another today; the unit keys them if it adds one that can."))
in_row(HANDOFF, 'I0-words', "Brief drafted; not started. Runs beside I2 | None yet |",
       "Building on `p6/i0-words` from `24ceb45`, with two reviews after it, one on the rule and its "
       "reach, one on each page at every width, theme and zoom | `p6/i0-words`; "
       "`claude/p6-wip-i0-words` |")

BITES_INDEX = 'docs/plan/phase-6-orders-inventory-alerts/bites/README.md'
line_of(BITES_INDEX, '| `i1b-fix3.json` |', after=(
    "| `if-keep.json` | IF-keep: each key on a list's row, the index callback, Home's tiles' keep-alive, "
    "and the check in every screen's guidelines (`expectRowsKeyed`) | 45 | At `035df99` (Dec 9), its "
    "code head before the landing: all 45 bit, in 47 test runs, by the unit's own runner, whose "
    f"verdict rules are `tools/bites.mjs`'s. At `{E['RUN']}` ({DATE}), the landing's code head: "
    "⟦the run's outcome⟧ |"))
in_row(BITES_INDEX, '`i0-held-and-if-ring.json`', "the 34 whose files I1b changed all bit |",
       "the 34 whose files I1b changed all bit. IF-keep put its keys on the text of two entries, "
       "`r2-preferred-wrapper` and `r4-add-node`, and re-pointed them (`repointed`); "
       f"⟦at `{E['RUN']}` ({DATE}), the run with --changed-since `{E['PUSHED']}`⟧ |")

# --- The templates: a report write a tool rule refuses (IF-keep's F1) ---------------------------

apply('docs/plan/templates/unit-brief.md', [(
    "leaves it wherever it happens. Name a file in the repository by its path from the repository's\n"
    "root. It holds:",
    "leaves it wherever it happens. Write it a section at a time: a tool rule can refuse a helper\n"
    "agent's write of a whole report file. If a write of it is refused, carry on, and put each section\n"
    "you couldn't write in your structured answer; the coordinator copies them into the report when the\n"
    "unit lands, as it did for phase 6's IF-keep. Name a file in the repository by its path from the\n"
    "repository's root. It holds:")])
apply('docs/plan/templates/review.md', [(
    "the limits among them, each starting \"Limit:\"; and `sound`, one line per check that held.\n",
    "the limits among them, each starting \"Limit:\"; and `sound`, one line per check that held. A tool\n"
    "rule can refuse a helper agent's write of a whole report file: if a write of yours is refused,\n"
    "carry on, and let the structured answer hold all the report would.\n")])
apply('docs/plan/templates/verify.md', [(
    "migration; `questions`, the limits among them, each starting \"Limit:\"; and `sound`.\n",
    "migration; `questions`, the limits among them, each starting \"Limit:\"; and `sound`. A tool rule\n"
    "can refuse a helper agent's write of a whole report file: if a write of yours is refused, carry\n"
    "on, and let the structured answer hold all the report would.\n")])

# --- The unit's report and bites, and the two earlier bites re-pointed ---------------------------

PHASE = os.path.join(root, 'docs/plan/phase-6-orders-inventory-alerts')
os.makedirs(os.path.join(PHASE, 'reports'), exist_ok=True)
report = open(E['REPORT'], encoding='utf-8').read()
assert '/tmp/claude-0' not in report and '/home/user' not in report
open(os.path.join(PHASE, 'reports/if-keep.md'), 'w', encoding='utf-8').write(report)

bites = json.load(open(E['BITES_FILE'], encoding='utf-8'))
assert len(bites) == 45 and len({b['id'] for b in bites}) == 45
open(os.path.join(PHASE, 'bites/if-keep.json'), 'w', encoding='utf-8').write(
    json.dumps(bites, indent=2, ensure_ascii=False) + '\n')

earlier_path = os.path.join(PHASE, 'bites/i0-held-and-if-ring.json')
raw = open(earlier_path, encoding='utf-8').read()
earlier = json.loads(raw)
assert json.dumps(earlier, indent=2, ensure_ascii=False) + '\n' == raw
why = {
    'r2-preferred-wrapper': "IF-keep put its key, intake.preferred, on this Focus; re-pointed with the "
                            "key in place. Same rule, same test.",
    'r4-add-node': "IF-keep put its key, encounter.addNoteType, on this WideButton; re-pointed with the "
                   "key in place, which the replacement keeps on the row's Focus. Same rule, same test.",
}
for r in json.load(open(E['REANCHORED'], encoding='utf-8')):
    hits = [b for b in earlier if b['id'] == r['id']]
    assert len(hits) == 1, r['id']
    b = hits[0]
    assert b['file'] == r['file'] and b['tests'] == r['tests'], r['id']
    assert 'repointed' not in b, r['id']
    b['old'], b['new'] = r['old'], r['new']
    b['repointed'] = why[r['id']]
open(earlier_path, 'w', encoding='utf-8').write(json.dumps(earlier, indent=2, ensure_ascii=False) + '\n')

print('docs-ifkeep: every replacement matched once')

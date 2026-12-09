#!/usr/bin/env python3
"""I1b-fix2's documents, on top of I1b's landing as pushed and the round's own commits. Every
replacement must match exactly once.

  - the design: Status, the I1 row; 6.2's end of an alert hidden from its sender; 6.3's mirror list;
    the As built (I1b) paragraph's H1 sentence and its N-1 limit; an As built paragraph for the
    round;
  - BM-96's Choice; the access policy's sentence on ending an alert; the plan's phase 6 row;
  - the handoff: its As of line, I1b's row, I2's note; the bites index; I2's brief's reading.

  DATE="Dec 10" PUSHED=<sha> LANDED=<sha> UNIT=<sha> NCOMMITS=<n> BITES=<n> B3=<n> \
  python3 -I docs-i1b-fix2.py <landing worktree>

PUSHED: the PR head the landing starts from (I1b's landing as pushed); LANDED: the round's last
commit on the landing branch; UNIT: its head on p6/i1b-fix2; NCOMMITS its commits; BITES how many of
its bites ran and bit on the landed code head; B3 the entries in bites/i1b-fix2.json."""
import os, sys

root = sys.argv[1]
E = {k: os.environ[k] for k in ('DATE', 'PUSHED', 'LANDED', 'UNIT', 'NCOMMITS', 'BITES', 'B3')}
for k in ('PUSHED', 'LANDED', 'UNIT'):
    E[k] = E[k][:7]
DATE = E['DATE']

# Text that waits on the round's report or its verification is drafted between the two brackets;
# nothing is written while one is left.
draft = open(__file__, encoding='utf-8').read().count(chr(0x27E6))
if draft:
    sys.exit(f'{draft} drafted passages are left in this script: settle them first')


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
H1_62 = ("[[6.2's words from the round's report: and so is an end from a sender the alert is hidden "
         "from, for a reviewer who may read it, as a hidden flag's change is (`mayChange`, D137)]]")
fix2_built = (
    f"**As built (I1b-fix2, {DATE}).** A second fix round on I1b, from `e6b6005`, built two cards. An "
    "end of an alert is held when the alert is hidden from its sender (`mayChange` in "
    "`patient-alert.ts`, by `alertShown`; the test server's set path alike), so a member whose role "
    "lost `patients.view_sensitive` while their phone was offline can no longer end a sensitive alert "
    "a colleague wrote; a reviewer who may read the alert accepts or rejects it, the queue leaving it "
    "out for any other, and the author's own end, or anyone's end of an alert not marked sensitive, "
    "applies at once (I1b's open question 1; D136, D137). The test server refuses an accept of a held "
    "change the chart already holds, 409 `already_applied`, writing nothing and leaving it held, as "
    "the decide route does, and an API case now holds the route's answer, for the same value and for "
    "another value handed over under the change's ID (the first round's N-1). "
    "[[what the round found outside its cards, the reject of such an item, and the verification]]\n\n")
apply(DESIGN, [
    ("## Status (Dec 9): waves 1 and 2 landed", f"## Status ({DATE}): waves 1 and 2 landed"),
    ("| I1 Schema, rules and sync | Done (Dec 9) but for I1b's second fix round, I1b-fix2, which lands "
     "next. **I1a**",
     f"| I1 Schema, rules and sync | Done ({DATE}). **I1a**"),
    ("and the test server's mirror (6.4, \"As built (I1b)\") | I0-sweep and I0-held.",
     "and the test server's mirror (6.4, \"As built (I1b)\"). A second fix round, I1b-fix2, landed "
     f"alone ({DATE}) [[after an independent verification found …]]: an end of a sensitive alert from "
     "someone it is hidden from is held for a reviewer who may read it, and the test server refuses an "
     "accept of a change the chart already holds, as the decide route does (6.4, \"As built "
     "(I1b-fix2)\") | I0-sweep and I0-held."),
    # 6.2: who may end an alert.
    ("A sender without the key is held for a Program Admin, as any change is; a held alert or end",
     f"A sender without the key is held for a Program Admin, as any change is, {H1_62}; a held alert "
     "or end"),
    # 6.3: the mirror.
    ("- `voided` and `ended` as `set_once`; a void by anyone but the author held;",
     "- `voided` and `ended` as `set_once`; a void by anyone but the author held, and an end by a "
     "sender the alert is hidden from (6.2);"),
    # As built (I1b): H1 is built; N-1 is no longer a limit.
    ("An end of a sensitive alert from a sender it is hidden from is applied as I1b lands; its second "
     "fix round, I1b-fix2, holds such an end for a reviewer who may read the alert, as a change of a "
     "hidden flag is held (D136, D137; I1b's open question 1). ",
     "An end of a sensitive alert from a sender it is hidden from was applied as I1b landed; its second "
     "fix round holds it for a reviewer who may read the alert (\"As built (I1b-fix2)\", below). "),
    ("it applies an accept of a handed-over change the chart already holds, where the decide route "
     "answers 409 `already_applied` and writes nothing (N-1, in I1b-fix2); ", ""),
    ("## 7. API routes that only work online\n", fix2_built + "## 7. API routes that only work online\n"),
])

# --- The decisions document, the access policy, the plan ----------------------------------------

in_row('docs/decisions-for-review.md', 'BM-96', "online or offline, ending one with a reason |",
       "online or offline, ending one with a reason. [[BM-96's words from the round's report: An end "
       "of an alert marked sensitive from someone it is hidden from is held for a reviewer who may "
       "read it, as a change of a hidden flag is (D137)]] |")
apply('docs/compliance/access-policy.md', [
    ("Anyone who charts may end an alert, once, with a reason (BM-96). As I1b lands, that includes one "
     "marked sensitive that is hidden from them; its second fix round holds such an end for a reviewer "
     "who may read the alert (the design's 6.4, \"As built (I1b)\").",
     "Anyone who charts may end an alert, once, with a reason (BM-96); an end of one marked sensitive "
     "from someone it is hidden from is held for a reviewer who may read it, as a change of a hidden "
     "flag is (D137)."),
])
apply('IMPLEMENTATION_PLAN.md', [
    ("its two reviews found 16 points, a blocker and a major one among them, all closed in one fix "
     "round.",
     "its two reviews found 16 points, a blocker and a major one among them, all closed in one fix "
     f"round, and a second round ({DATE}) holds an end of a sensitive alert from someone it is hidden "
     "from for a reviewer who may read it."),
])

# --- The handoff, the bites index, I2's brief ----------------------------------------------------

HANDOFF = 'docs/plan/phase-6-orders-inventory-alerts/README.md'
apply(HANDOFF, [
    ("**As of Dec 9.** The PR branch, `claude/modest-feynman-1bz6ws`, was at `936b75f` on the remote\n"
     "when I1b's landing started: waves 1 and 2, I1a, and the kit this folder relies on\n"
     "(`tools/fill-brief.mjs`, `tools/bites.mjs --changed-since`, the `bites/` folder), each with its\n"
     "documents. The landing adds I1b, its fix round and their documents on top, through the landing\n"
     "branch `p6/land-i1b`, as wave 2 landed through `p6/land`, I1a through `p6/land-i1a` and the kit\n"
     "through `p6/land-kit`.",
     f"**As of {DATE}.** The PR branch, `claude/modest-feynman-1bz6ws`, was at `{E['PUSHED']}` on the "
     "remote\n"
     "when I1b-fix2's landing started: waves 1 and 2, I1a, the kit this folder relies on\n"
     "(`tools/fill-brief.mjs`, `tools/bites.mjs --changed-since`, the `bites/` folder), and I1b with\n"
     "its fix round, each with its documents. The landing adds I1b's second fix round and its\n"
     "documents on top, through the landing branch `p6/land-i1b-fix2`, as I1b landed through\n"
     "`p6/land-i1b`."),
    ("was building on `p6/i1b-fix2` from `e6b6005` when I1b landed, pushing to `claude/p6-wip-i1b-fix2`, "
     "with a verifier after it. It lands next |",
     f"built on `p6/i1b-fix2` from `e6b6005` and verified [[the verifier's outcome]], landed {DATE} in "
     f"the push after `{E['PUSHED']}`: {E['NCOMMITS']} commits ending `{E['LANDED']}`, whose "
     f"{E['BITES']} bites bit on its landed code head (`bites/i1b-fix2.json`) |"),
    ("`claude/p6-wip-i1b-rebased` (the fix round's backup) | Built; on the work branch |",
     f"`claude/p6-wip-i1b-rebased` (the fix round's backup); `p6/i1b-fix2` (`{E['UNIT']}`), "
     "`claude/p6-wip-i1b-fix2` (its backup) | Built; on the work branch |"),
    ("reader may not read (BM-108). I1b-fix2 lands before I2 starts: add its report to the brief's\n"
     "  reading then, since it changes an alert's end rule and the test server's `acceptHeld`, both of\n"
     "  which I2's parity cases can meet.",
     "reader may not read (BM-108). I1b-fix2's report joined the brief's reading when that round\n"
     f"  landed ({DATE}): it changes an alert's end rule and the test server's `acceptHeld`, both of\n"
     "  which I2's parity cases can meet."),
])

BITES_INDEX = 'docs/plan/phase-6-orders-inventory-alerts/bites/README.md'
line_of(BITES_INDEX, '| `i1b-fix.json` |', after=(
    "| `i1b-fix2.json` | I1b's second fix round: H1, an end of an alert hidden from its sender held for "
    f"review; N-1, the test server's accept of a change the chart holds | {E['B3']} | At "
    f"`{E['LANDED']}` ({DATE}), its landed code head: [[the run's outcome]] |"))
# [[the earlier files re-run with --changed-since the pushed head: i1b.json's and i1b-fix.json's rows]]

I2 = 'docs/plan/phase-6-orders-inventory-alerts/units/i2.md'
apply(I2, [
    ("`{{WORK}}/review-i1b/review-a.md` and `review-b.md`, `{{WORK}}/reports/i1b-fix.md` and\n"
     "`{{WORK}}/verify-i1b-fix/verify.md`.",
     "`{{WORK}}/review-i1b/review-a.md` and `review-b.md`, `{{WORK}}/reports/i1b-fix.md`,\n"
     "`{{WORK}}/verify-i1b-fix/verify.md` and `{{WORK}}/reports/i1b-fix2.md`."),
    ("and its verification, `{{WORK}}/verify-i1b-fix/verify.md`.",
     "and its verification, `{{WORK}}/verify-i1b-fix/verify.md`; then the second round's report, "
     "`{{WORK}}/reports/i1b-fix2.md`, which holds an end of a hidden alert for review and makes the "
     "test server's `acceptHeld` refuse a change the chart already holds."),
])

print('docs-i1b-fix2: every replacement matched once')

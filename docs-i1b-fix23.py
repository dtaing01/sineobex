#!/usr/bin/env python3
"""The documents of I1b's second and third fix rounds, which land together, on top of I1b's landing
as pushed and the rounds' own commits. Every replacement must match exactly once.

  - the design: Status, the I1 row; 5.5's and 6.2's end of an alert hidden from its sender; 6.3's
    mirror list; D160 and D166; 11 #28; the As built (I1b) paragraph's H1 sentence and its N-1
    limit; an As built paragraph for each round;
  - BM-96's and PL-36's Choice; the phone's BM-96 marker; the access policy's sentence on ending an
    alert; the plan's phase 6 row;
  - the handoff: its As of line, I1b's row and branches, I2's note, an I4 note; the bites index;
    I2's brief's reading.

  DATE="Dec 10" PUSHED=<sha> LANDED=<sha> RUN=<sha> UNIT2=<sha> UNIT3=<sha> NCOMMITS=<n> N3=<n> \
  BITES=<n> B2=<n> B3=<n> python3 -I docs-i1b-fix23.py <landing worktree>

PUSHED: the PR head the landing starts from (I1b's landing as pushed); LANDED: the last code commit
on the landing branch (I1b-fix3's head, which was built on I1b-fix2 cherry-picked onto PUSHED);
RUN: the landing's code head, where the bites ran (IF-keep's last commit, which lands after the
rounds'); UNIT2 and UNIT3: the rounds' heads on p6/i1b-fix2 and p6/i1b-fix3; NCOMMITS: the two rounds'
commits together; N3: I1b-fix3's; BITES: how many of the two rounds' bites ran and bit on the
landed code head; B2 and B3: the entries in bites/i1b-fix2.json and bites/i1b-fix3.json."""
import os, sys

root = sys.argv[1]
# Text that waits on the third round's report or its verification is drafted between the two
# brackets; nothing is written while one is left.
draft = open(__file__, encoding='utf-8').read().count(chr(0x27E6))
if draft:
    sys.exit(f'{draft} drafted passages are left in this script: settle them first')

E = {k: os.environ[k] for k in ('DATE', 'PUSHED', 'LANDED', 'RUN', 'UNIT2', 'UNIT3', 'NCOMMITS', 'N3',
                                'BITES', 'B2', 'B3')}
for k in ('PUSHED', 'LANDED', 'RUN', 'UNIT2', 'UNIT3'):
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
fix2_built = (
    f"**As built (I1b-fix2, {DATE}).** A second fix round on I1b, from `e6b6005`, built two cards. An "
    "end of an alert is held when the alert is hidden from its sender (`mayChange` in "
    "`patient-alert.ts`, by `alertShown`; the test server's set path alike), so a member whose role "
    "lost `patients.view_sensitive` while their phone was offline can no longer end a sensitive alert "
    "a colleague wrote; a reviewer who may read the alert accepts or rejects it, the queue leaving it "
    "out for any other, and the author's own end, or anyone's end of an alert not marked sensitive, "
    "applies at once (I1b's open question 1; D136, D137, D160). The test server refuses an accept of "
    "a held change the chart already holds, 409 `already_applied`, writing nothing and leaving it "
    "held, as the decide route does, and an API case now holds the route's answer (the first round's "
    "N-1). An independent verifier re-ran both on both sides and found them sound: H1 over six "
    "senders, alerts marked sensitive or not, and an end pushed, accepted and rejected (36 cells, the "
    "API and the test server alike), and N-1 for an order, an alert's end, a flag change and a "
    "visit's field. It found one defect that was there before them, F1: a reject of a handed-over "
    "change the chart already held told its sender it wasn't applied, on both sides, for every kind "
    "with a not-applied notice (an order, an alert's end, a flag change and a Complete, probed; a "
    "correction, by the code; a visit's field has none), and an order's notice would invite a second "
    "order of the same thing. The third round "
    "takes it where the item enters the queue (\"As built (I1b-fix3)\", below). Limits, as built: an "
    "end whose value is invalid is refused `validation` before H1's hold, saying nothing of the "
    "alert; an end naming an alert hidden from its sender is held where one naming an unknown ID is "
    "refused `stale_reference`, so a sender who knows a hidden alert's ID learns that it exists, as "
    "with D137's hidden flag change, though only their own phone gives them the ID; and the test "
    "server's decide helpers fail a test on a decision after an accept (B-4, by design) and serve no "
    "review queue. Two questions go to I4 and the phone's owner. A phone shows its own end of an "
    "alert now hidden from its person as ended once it is held, and still ended after a reject, since "
    "the read brings back nothing of a record it hides: should such a record leave the phone, or "
    "show that it can no longer be read? And the rejected end's notice reads in the catch-all words: "
    "what should it say?\n\n")
fix3_built = (
    f"**As built (I1b-fix3, {DATE}).** A third fix round on I1b, from `f8acd69` (I1b-fix2 "
    "cherry-picked onto I1b's landing), built one card for F1. A hand-over reads each change's "
    "receipt before holding it: this phone's own change, accepted, the same change and the same hash "
    "is answered `recorded`, with the hash the server holds, and is held for no one, as an activity "
    "log entry the chain already holds is answered (`devices.ts`, the test server's hand-over alike; "
    "D166). The phone already counts such an answer handed over (D147). Another value under the ID, "
    "PL-36's fault, is still held, and a reject of it tells its sender their value wasn't applied, "
    "which is true of it. The round departed from its brief in nothing. An independent verification "
    "found F1 closed and the rule exact. Of 217 hand-over cases, run on the API and on the test "
    "server, only this phone's accepted changes under the value they were taken with are answered "
    "otherwise than before (`recorded`, with no item, no event and nothing in the queue), and the two "
    "sides answer every hand-over alike (their decisions differ only where the limits below say). No "
    "route it tried brings a change the chart holds as sent into the "
    "queue: a push and a hand-over racing on two connections in either order, a lost answer then a "
    "re-invite and a push, and one change handed over twice in a row, twice at once and again after "
    "an accept. Limits, as built: an item held before the round landed, for a change the chart holds "
    "as sent, stays in its team's queue, where an accept answers `already_applied` and a reject still "
    "sends F1's notice. None is known, since the preview holds made-up patients only; a deploy over "
    "real held items would want a one-off check. A change ID copied into the outbox of its person's "
    "second phone would reach such an item, held under that phone, but no app flow copies an outbox "
    "and change IDs are random per phone. And the test server's decide helpers don't model a "
    "change's owner or a hidden change (`change_id_taken`, `change_hidden`): where another phone, "
    "person or team holds a receipt under the ID, or this phone's own accepted receipt is for another "
    "record (a void's or an alert's end's), which no phone reaches, they answer otherwise than the "
    "route, as before the round. The races were run on the API alone, since the test server answers "
    "one request at a time, and the verification didn't run the phone's test against the real API "
    "(`live_api_test.dart`, through `tools/live-sync.sh`), which the landing's CI runs; its one held "
    "change is a permission hold at a push, not a hand-over. The verification's one finding is the "
    "phone's (V3-1): after a "
    "removal whose hand-over the server held nothing of, the phone still signs its person out "
    "saying their records went to a Program Admin to review. It goes to IF-keep's fix round, "
    "IF-keep-fix, as its card C5.\n\n")
apply(DESIGN, [
    ("## Status (Dec 9): waves 1 and 2 landed", f"## Status ({DATE}): waves 1 and 2 landed"),
    ("| I1 Schema, rules and sync | Done (Dec 9) but for I1b's second fix round, I1b-fix2, which lands "
     "next. **I1a**",
     f"| I1 Schema, rules and sync | Done ({DATE}). **I1a**"),
    ("and the test server's mirror (6.4, \"As built (I1b)\") | I0-sweep and I0-held.",
     "and the test server's mirror (6.4, \"As built (I1b)\"). Two more small fix rounds landed together "
     f"({DATE}), each after an independent verification: I1b-fix2 holds an end of a sensitive alert "
     "from someone it is hidden from for a reviewer who may read it, and has the test server refuse "
     "an accept of a change the chart already holds, as the decide route does; I1b-fix3 answers a "
     "hand-over of a change the chart already holds as its phone sent it `recorded`, holding it for "
     "no one, so no reject tells its sender it wasn't applied (6.4, \"As built (I1b-fix2)\" and \"As "
     "built (I1b-fix3)\") | I0-sweep and I0-held."),
    # 5.5: who may end an alert.
    ("Adding an alert (`kind`, `text`, `sensitive`) and ending one with a reason both need "
     "`encounters.chart`, and both work offline (BM-96).",
     "Adding an alert (`kind`, `text`, `sensitive`) and ending one with a reason both need "
     "`encounters.chart`, and both work offline (BM-96). An end from someone the alert is hidden from "
     "is held for a reviewer who may read it (6.2)."),
    # 6.2: who may end an alert.
    ("A sender without the key is held for a Program Admin, as any change is; a held alert or end",
     "A sender without the key is held for a Program Admin, as any change is, and so is an end from "
     "a sender the alert is hidden from (one marked sensitive, from someone with no sensitive "
     "projection who did not write it), for a reviewer who may read it, as a hidden flag's change is "
     "(`mayChange`, D137), while its author's own end always applies; a held alert or end"),
    # 6.3: the mirror.
    ("- `voided` and `ended` as `set_once`; a void by anyone but the author held;",
     "- `voided` and `ended` as `set_once`; a void by anyone but the author held, and an end by a "
     "sender the alert is hidden from (6.2);"),
    # 11 #28.
    ("| 28 | BM-96 | Who adds and ends a patient alert? | `encounters.chart`, online or offline (5.5) | "
     "Brooke and Mercy |",
     "| 28 | BM-96 | Who adds and ends a patient alert? | `encounters.chart`, online or offline; an end "
     "from someone the alert is hidden from held for a reviewer who may read it (5.5, 6.2) | Brooke "
     "and Mercy |"),
    # As built (I1b): H1 is built; N-1 is no longer a limit.
    ("An end of a sensitive alert from a sender it is hidden from is applied as I1b lands; its second "
     "fix round, I1b-fix2, holds such an end for a reviewer who may read the alert, as a change of a "
     "hidden flag is held (D136, D137; I1b's open question 1). ",
     "An end of a sensitive alert from a sender it is hidden from was applied as I1b landed; its second "
     "fix round holds it for a reviewer who may read the alert (\"As built (I1b-fix2)\", below). "),
    ("it applies an accept of a handed-over change the chart already holds, where the decide route "
     "answers 409 `already_applied` and writes nothing (N-1, in I1b-fix2); ", ""),
    ("## 7. API routes that only work online\n",
     fix2_built + fix3_built + "## 7. API routes that only work online\n"),
])
in_row(DESIGN, 'D160', "or by its author. The chart answer also",
       "or by its author, and an end from someone it is hidden from is held for a reviewer who may read "
       "it, as D137 holds a hidden flag's change, its author's own end always applying. The chart "
       "answer also")
in_row(DESIGN, 'D160', "(review findings DC7, DR4; check finding DK16) |",
       "(review findings DC7, DR4; check finding DK16). An end was applied whatever its sender could "
       "read, so a role that lost the sensitive projection while offline ended a sensitive alert a "
       "colleague wrote (I1b's open question 1) |")
in_row(DESIGN, 'D166', '(2.3, "As built") |',
       '(2.3, "As built"). A hand-over of a change the chart already holds as its phone sent it (its '
       "own receipt, accepted, the same change and hash) is answered `recorded` with that hash and "
       "held for no one; another value under its ID is held, and an accept of it answers 409 "
       "`already_applied` |")
in_row(DESIGN, 'D166', "(wave 2's review A: SA-1, SA-2, SA-3) |",
       "(wave 2's review A: SA-1, SA-2, SA-3). Held, a change the chart held could not be accepted, "
       "and its reject told its sender it wasn't applied (I1b-fix2's verification, F1) |")

# --- The decisions document, the phone's marker, the access policy, the plan --------------------

in_row('docs/decisions-for-review.md', 'BM-96', "online or offline, ending one with a reason |",
       "online or offline, ending one with a reason. An end of an alert marked sensitive from someone "
       "it is hidden from is held for a reviewer who may read it, as a change of a hidden flag is "
       "(D137) |")
in_row('docs/decisions-for-review.md', 'PL-36', "though the chart holds another value under its ID |",
       "though the chart holds another value under its ID, and whose reject decides it and tells its "
       "sender their value wasn't applied, which is true of it. A change the chart holds as the phone "
       "sent it is answered `recorded` by the hand-over and held for no one (phase 6 design 6.4, \"As "
       "built (I1b-fix3)\") |")
apply('apps/mobile/lib/sync/entities.dart', [
    ("    // PLAN-OPEN (BM-96): who adds and ends a patient alert? Whoever charts (encounters.chart), "
     "online\n    // or offline, ending one with a reason, as the server's entity says.\n",
     "    // PLAN-OPEN (BM-96): who adds and ends a patient alert? Whoever charts (encounters.chart), "
     "online\n    // or offline, ending one with a reason, as the server's entity says; the server holds "
     "an end\n    // from someone the alert is hidden from for a reviewer who may read it.\n"),
])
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
     f"round. Two more rounds ({DATE}) hold an end of a sensitive alert from someone it is hidden from "
     "for a reviewer who may read it, and answer a hand-over of a change the chart already holds as "
     "sent, rather than holding it for a review whose reject told its sender it wasn't applied."),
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
     "when the landing of I1b's second and third fix rounds started: waves 1 and 2, I1a, the kit this\n"
     "folder relies on (`tools/fill-brief.mjs`, `tools/bites.mjs --changed-since`, the `bites/`\n"
     "folder), and I1b with its first fix round, each with its documents. The landing adds the two\n"
     "rounds, IF-keep and their documents on top, through the landing branch `p6/land-i1b-fix2`, as\n"
     "I1b landed through `p6/land-i1b`."),
    ("was building on `p6/i1b-fix2` from `e6b6005` when I1b landed, pushing to `claude/p6-wip-i1b-fix2`, "
     "with a verifier after it. It lands next |",
     "built on `p6/i1b-fix2` from `e6b6005` and verified sound, with one defect found that was there "
     "before it (F1: a reject of a handed-over change the chart held told its sender it wasn't "
     "applied). A third, I1b-fix3 (`i1b-fix3/brief.md`: R1, a hand-over of a change the chart holds "
     "as sent answered `recorded` and held for no one), built on `p6/i1b-fix3` from `f8acd69` "
     "(I1b-fix2 cherry-picked onto `24ceb45`), was verified sound but for one finding of the "
     "phone's, V3-1 (its words after a removal whose hand-over the server held nothing of), which "
     "goes to IF-keep-fix as its card C5. Both landed "
     f"{DATE} in the push after `{E['PUSHED']}`: {E['NCOMMITS']} commits ending `{E['LANDED']}`, "
     f"I1b-fix2's 4 and I1b-fix3's {E['N3']}, whose {E['BITES']} bites bit on the landing's code head "
     "(`bites/i1b-fix2.json`, `bites/i1b-fix3.json`) |"),
    ("`claude/p6-wip-i1b-rebased` (the fix round's backup) | Built; on the work branch |",
     f"`claude/p6-wip-i1b-rebased` (the fix round's backup); `p6/i1b-fix2` (`{E['UNIT2']}`), "
     f"`claude/p6-wip-i1b-fix2`; `p6/i1b-fix3` (`{E['UNIT3']}`), `claude/p6-wip-i1b-fix3` (their "
     "backups) | Built; on the work branch |"),
    ("reader may not read (BM-108). I1b-fix2 lands before I2 starts: add its report to the brief's\n"
     "  reading then, since it changes an alert's end rule and the test server's `acceptHeld`, both of\n"
     "  which I2's parity cases can meet.",
     "reader may not read (BM-108). The reports of I1b's second and third fix rounds joined the\n"
     f"  brief's reading when they landed ({DATE}): they change an alert's end rule, the test server's\n"
     "  `acceptHeld` and the hand-over's answer, which I2's parity cases can meet."),
])
in_row(HANDOFF, 'I2', "Brief drafted; not started. Starts once I1b has landed with CI green",
       "Brief drafted; not started. Starts from this landing's head: I1b's second and third fix "
       "rounds, with IF-keep")
line_of(HANDOFF, "  reader new to the kit, is on the work branch (`kit/cold-read-brief.md`): a start, not reviewed.",
        after=(
            "- **I4** (not written). I1b-fix2's verification asks two questions of its screens\n"
            "  (`verify-i1b-fix2/verify.md`, question 1, on the work branch). A phone shows its own end of\n"
            "  an alert now hidden from its person as ended once it is held, and still ended after a\n"
            "  reject, since the read brings back nothing of a record it hides; and the rejected end's\n"
            "  notice reads in the catch-all words. Its writer settles both in the design (what the alert\n"
            "  shows; the notice's words with the other not-applied notices', I4-needs-attention) or as a\n"
            "  decisions row, and whether End is offered at all on an alert hidden from the phone's person\n"
            "  (I1b-fix2's report, open question 3)."))

BITES_INDEX = 'docs/plan/phase-6-orders-inventory-alerts/bites/README.md'
apply(BITES_INDEX, [(
    "From I2 on, a builder's commits carry its own file here, `<unit>.json`, and a fix round's carry\n"
    "`<unit>-fix.json` (`docs/plan/templates/unit-brief.md`, \"Commits and backups\"), so the file lands\n"
    "with its unit and a stop never loses it. The files below were committed by the coordinator, each\n"
    "at its unit's landing.\n",
    "From I1b's second fix round on, a builder's commits carry its own file here, named for its unit or\n"
    "round (`<unit>.json`, `i1b-fix2.json`) (`docs/plan/templates/unit-brief.md`, \"Commits and\n"
    "backups\"), so the file lands with its unit and a stop never loses it. `i1b-fix2.json` and\n"
    "`i1b-fix3.json` came that way; the coordinator committed the others, each at its unit's landing.\n")])
line_of(BITES_INDEX, '| `i1b-fix.json` |', after=(
    "| `i1b-fix2.json` | I1b's second fix round: H1, an end of an alert hidden from its sender held for "
    f"review; N-1, the test server's accept of a change the chart holds | {E['B2']} | At "
    f"`{E['RUN']}` ({DATE}), the landing's code head (the two rounds and IF-keep): all 4 bit |\n"
    "| `i1b-fix3.json` | I1b's third fix round: R1, a hand-over of a change the chart holds as sent "
    f"answered `recorded` | {E['B3']} | At `{E['RUN']}` ({DATE}): all 10 bit |"))
# The earlier files, re-run at the landing's code head with --changed-since the pushed head.
in_row(BITES_INDEX, '`i1a.json`', "I1b changed none of their files |",
       f"I1b changed none of their files, nor did the landing of {DATE} |")
in_row(BITES_INDEX, '`kit.json`', "I1b changed none of their files |",
       f"I1b changed none of their files, nor did the landing of {DATE} |")
in_row(BITES_INDEX, '`i1b.json`', "Each re-pointed or retired entry's `note` says why |",
       f"Each re-pointed or retired entry's `note` says why. At `{E['RUN']}` ({DATE}), the landing's code head, the 98 whose files "
       "the landing changed all bit |")
in_row(BITES_INDEX, '`i1b-fix.json`', "At `e6b6005` (Dec 9): all 67 bit |",
       f"At `e6b6005` (Dec 9): all 67 bit. At `{E['RUN']}` ({DATE}), the landing's code head, the 47 whose files "
       "the landing changed all bit |")

I2 = 'docs/plan/phase-6-orders-inventory-alerts/units/i2.md'
apply(I2, [
    ("`{{WORK}}/review-i1b/review-a.md` and `review-b.md`, `{{WORK}}/reports/i1b-fix.md` and\n"
     "`{{WORK}}/verify-i1b-fix/verify.md`.",
     "`{{WORK}}/review-i1b/review-a.md` and `review-b.md`, `{{WORK}}/reports/i1b-fix.md`,\n"
     "`{{WORK}}/verify-i1b-fix/verify.md`, `{{WORK}}/reports/i1b-fix2.md` and\n"
     "`{{WORK}}/reports/i1b-fix3.md`."),
    ("and its verification, `{{WORK}}/verify-i1b-fix/verify.md`.",
     "and its verification, `{{WORK}}/verify-i1b-fix/verify.md`; then the second and third rounds' "
     "reports, `{{WORK}}/reports/i1b-fix2.md` and `i1b-fix3.md`: the second holds an end of a hidden "
     "alert for review and makes the test server's `acceptHeld` refuse a change the chart already "
     "holds; the third answers a hand-over of a change the chart holds as sent `recorded`."),
])

print('docs-i1b-fix23: every replacement matched once')

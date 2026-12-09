#!/usr/bin/env python3
"""Brings I2's drafted brief (docs/plan/phase-6-orders-inventory-alerts/units/i2.md) up to date with
I1b's fix round: its report and verification to read, review A's question 5 in the count card, F4's
void outing and the test server's outings in the reads cards, and the rows BM-106 and BM-108 where
I2's routes meet them. Every old string must occur exactly once.

  DATE=<"Dec 9"> BASE=<the head it is refreshed against> python3 -I i2-refresh.py <repo>

Text that waits on the fix round's final report and its verification is drafted between the two
brackets; nothing is written while one is left."""
import os, sys

draft = open(__file__, encoding='utf-8').read().count(chr(0x27E6))
if draft:
    sys.exit(f'{draft} drafted passages are left in this script: settle them first')
DATE, BASE = os.environ['DATE'], os.environ['BASE']
path = os.path.join(sys.argv[1], 'docs/plan/phase-6-orders-inventory-alerts/units/i2.md')
text = open(path, encoding='utf-8').read()


def apply(old, new):
    global text
    assert text.count(old) == 1, (text.count(old), old[:80])
    text = text.replace(old, new)


# The header: when it was brought up to date, and what a later re-read starts from.
apply("Dec 3 for wave 5, against the PR branch at a32fb61. Only its placeholders are changed, to the\n"
      "templates'",
      f"Dec 3 for wave 5, against the PR branch at a32fb61, and brought up to date on {DATE} with I1b's\n"
      f"fix round, against `{BASE}`. Only its placeholders are changed, to the templates'")
apply("has landed since (`git log --oneline a32fb61..<base> -- <the design> <each file it names>`) and",
      f"has landed since (`git log --oneline {BASE}..<base> -- <the design> <each file it names>`) and")
apply("**What it reads outside the repository.** I1a's and I1b's reports and I1b's two reviews, in the\n"
      "records folder (`{{WORK}}`, a worktree of the work branch): `{{WORK}}/reports/i1a.md`,\n"
      "`{{WORK}}/reports/i1a-fix.md`, `{{WORK}}/reports/i1b.md`, and `{{WORK}}/review-i1b/review-a.md` and\n"
      "`review-b.md`.",
      "**What it reads outside the repository.** I1a's and I1b's reports, I1b's two reviews, and I1b's fix\n"
      "round's report and verification, in the records folder (`{{WORK}}`, a worktree of the work branch):\n"
      "`{{WORK}}/reports/i1a.md`, `{{WORK}}/reports/i1a-fix.md`, `{{WORK}}/reports/i1b.md`,\n"
      "`{{WORK}}/review-i1b/review-a.md` and `review-b.md`, `{{WORK}}/reports/i1b-fix.md` and\n"
      "`{{WORK}}/verify-i1b-fix/verify.md`.")

# The unit's own part.
apply("the phone's side and the test server's mirror of the sync rules, the contract). You call what they "
      "built and change none of it.",
      "the phone's side and the test server's mirror of the sync rules, the contract, and the fixes of its "
      "two reviews). You call what they built and change none of it.")
apply("and its two reviews, `{{WORK}}/review-i1b/review-a.md` and `review-b.md`. Where your base's design "
      "and those reports differ on what was built, the code at your base holds, then the reports.",
      "and its two reviews, `{{WORK}}/review-i1b/review-a.md` and `review-b.md`; then its fix round's, "
      "`{{WORK}}/reports/i1b-fix.md` (\"Signatures and shared files the other unit could meet\", \"Lines "
      "for later units' cards\"), which changed some of what the reviews read, and its verification, "
      "`{{WORK}}/verify-i1b-fix/verify.md`. Where your base's design and those reports differ on what was "
      "built, the code at your base holds, then the latest report.")

# Card 6: review A's question 5.
apply("   - one row per line, under the team lock: the server reads the balance and writes `countDelta`'s "
      "quantity, a line that matches written as 0 (4.2). The database does not hold a count's quantity to "
      "the count less the balance before (I1a's verification's limits), so your test does, with a movement "
      "written between the form's read and its post;\n",
      "   - one row per line, under the team lock: the server reads the balance and writes `countDelta`'s "
      "quantity, a line that matches written as 0 (4.2). The database does not hold a count's quantity to "
      "the count less the balance before (I1a's verification's limits), so your test does, with a movement "
      "written between the form's read and its post;\n"
      "   - each line's balance read after `lockTeamWrites`, in the count's own transaction, never before "
      "it: `writeMovement` takes a count's quantity from its caller, so a count worked out before the lock "
      "loses a dispense pushed while it waited (I1b's review A, question 5). Your test commits a dispense of "
      "the line while the count waits for the lock and expects the line to end at the count; review A's "
      "concurrency case (`{{WORK}}/review-i1b/probes-a/rev-i1b-ledger.test.ts`) shows how to hold the lock "
      "from a second connection;\n")

# Card 13: the orders to review leave out what the reader may not read, as the sync review queue does.
apply("`GET /v1/team/orders-to-review` by `orderShown`: IDs, flags, author, time, never a reason; "
      "`order.review_viewed (patientIds)`.",
      "`GET /v1/team/orders-to-review` by `orderShown`: IDs, flags, author, time, never a reason; "
      "`order.review_viewed (patientIds)`. An order a reader may not read is left out of their list, so "
      "a treatment item's flagged order in a team with no reviewer whose credential charts Medical is never "
      "reviewed, as a held one is never decided (`PLAN-OPEN (BM-108)`, I1b's sync review queue). Mark your "
      "list's filter `PLAN-OPEN (BM-108)`, name your file in BM-108's Where cell, and say in your report "
      "that the row now covers the orders to review, so the coordinator widens its question when your unit "
      "lands.")

# Card 14: the test server keeps outings once its field bundle brings them (F4's line for I2).
apply("`GET /v1/inventory/alerts?surface=phone` by `alertVisibleTo`; each read the team's rows alone.",
      "`GET /v1/inventory/alerts?surface=phone` by `alertVisibleTo`; each read the team's rows alone. "
      "With outings in the test server, its movements go on them as the API's do, each with a parity case "
      "named as its API twin: a dispense on the outing `outingOf` picks (the order's `outingId` choosing "
      "when two hold its time), its void on its dispense's outing, a `count_absorbed` found at its "
      "receipt, a stock alert on its opener's outing (I1b's fix round, F4: the test server's header says "
      "what it mirrors when outings come). ⟦The fix report's \"Lines for later units' cards\" for "
      "I2-fake-reads, folded in here⟧")

# What I1a and I1b left: the void's outing and the count that does not absorb a void.
apply("- One row a statement, and a row before any row that names it: the writer keeps that, so call it "
      "once per movement, in order.\n",
      "- One row a statement, and a row before any row that names it: the writer keeps that, so call it "
      "once per movement, in order.\n"
      "- A void's movement goes on the outing its dispense is on, whoever voids it and whenever "
      "(`dispenseOuting`, I1b's fix round, F4); every other movement finds its outing by `outingFor`. A "
      "count between an order and its void does not absorb the void, so a count of the bag before a void "
      "gives the item back (`PLAN-OPEN (BM-106)`).\n")
apply("Re-read I1b's report for each signature before you call it: the names below are as I1b's build left "
      "them when this brief was written, and its reviews may have changed one.",
      "Re-read I1b's report and its fix round's for each signature before you call it: the names below are "
      f"as I1b's fix round left them on {DATE}.")

open(path, 'w', encoding='utf-8').write(text)
print('i2.md brought up to date')

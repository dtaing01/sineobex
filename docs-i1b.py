#!/usr/bin/env python3
"""I1b's documents, on top of the kit's push (936b75f) and I1b's own commits, which changed only the
Where cells of the rows it built. Every replacement must match exactly once.

  - the decisions document: the five rows I1b built read as built; BM-106 to BM-108 from review A's
    questions 2 to 4 (and the build's open question 2), with their markers in the code; the counts;
    where the rows came from;
  - the design: Status, the I1 row, an As built paragraph after 6.4, and the lines the build, its
    reviews and its fix round made stale (5.2, 6.1, 6.2, 9);
  - the plan's phase 6 row; the access policy (who reads an order or an alert, what is logged);
  - the handoff: its As of line, I1b's and IF-keep's rows, I2's note; the bites index.

  DATE="Dec 9" BITES=<n> B1=<n> B2=<n> NCOMMITS=<n> NFIX=<n> LANDED=<sha> UNIT=<sha> \
  VERIFY=<sentence> python3 -I docs-i1b.py <landing worktree>

BITES: how many of I1b's and its fix round's bites ran and bit on the landed code head; B1 and B2 the
entries in bites/i1b.json and bites/i1b-fix.json; NCOMMITS the unit's commits on the PR branch (its
build's 12 and its fix round's NFIX); LANDED the last of them there, UNIT the fix round's head on
p6/i1b; VERIFY the fix round's verification in a sentence. The landing has committed the two bites
files; this script writes only text."""
import os, re, sys

root = sys.argv[1]
E = {k: os.environ[k] for k in ('DATE', 'BITES', 'B1', 'B2', 'NCOMMITS', 'NFIX', 'LANDED', 'UNIT', 'VERIFY')}
# The documents name a commit by its short SHA, as every row before them does.
E['LANDED'], E['UNIT'] = E['LANDED'][:7], E['UNIT'][:7]
DATE = E['DATE']

# Text that waits on the fix round's report or its verification is drafted between the two
# brackets; nothing is written while one is left.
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


# --- The markers of the three new rows, in the code that holds each default ---------------------

apply('services/api/src/sync/entities/order.ts', [
    ("  // PLAN-OPEN (BM-94): who may remove (void) an order? Its author. A void by anyone else is held for a\n"
     "  // Program Admin (decide holds a refused permission), whose accept applies it as its sender made it.\n",
     "  // PLAN-OPEN (BM-94): who may remove (void) an order? Its author. A void by anyone else is held for a\n"
     "  // Program Admin (decide holds a refused permission), whose accept applies it as its sender made it.\n"
     "  // PLAN-OPEN (BM-107): who decides a Program Admin's void of another member's order in a team whose\n"
     "  // only reviewer is that admin? Nobody: no one decides their own change, so it waits for a second.\n"),
    ("    // Dated by the void's own time, held to its receipt and never before its order's, so a phone\n"
     "    // clock behind the one that placed it never dates the stock it gives back before the stock left.\n",
     "    // Dated by the void's own time, held to its receipt and never before its order's, so a phone\n"
     "    // clock behind the one that placed it never dates the stock it gives back before the stock left.\n"
     "    // PLAN-OPEN (BM-106): does a void after a count of its bag give the item back? Yes: a count\n"
     "    // between the order and its void does not absorb the void, which is right for a line charted on\n"
     "    // the wrong patient and charted again, and one too many for an order never given.\n"),
])

apply('services/api/src/sync/review.ts', [
    (" * wait for good and its sender would never be told. What else a reviewer may not read is listed\n"
     " * without its value, a mark's reason and a void's among them.\n"
     " */\n",
     " * wait for good and its sender would never be told. What else a reviewer may not read is listed\n"
     " * without its value, a mark's reason and a void's among them.\n"
     " *\n"
     " * PLAN-OPEN (BM-108): who decides a held order or alert no reviewer in the team may read? Nobody:\n"
     " * it is left out for each of them, so a team with no reviewer who may read a treatment item's order\n"
     " * (one with a credential that charts Medical) keeps it waiting, and its sender is never told.\n"
     " */\n"),
])

# --- The decisions document -----------------------------------------------------------------------

DEC = 'docs/decisions-for-review.md'

# Built by I1b (its report's stale lines): each reads as built; their Where cells are I1b's own.
for row in ('PL-30', 'PL-35', 'BM-94', 'BM-96', 'CO-18'):
    in_row(DEC, row, 'Chosen, not yet built (phase 6):', 'Chosen (phase 6):')

# BM-91: two spellings the fix round's verification found the check misses, named nowhere before.
in_row(DEC, 'BM-91',
       "in a script written without spaces (Chinese, Japanese, Thai) a word inside a longer run matches "
       "only when it is given on its own, as an allergy word;",
       "in a script written without spaces (Chinese, Japanese, Thai) a word inside a longer run matches "
       "only when it is given on its own, as an allergy word; a digit written raised is another "
       "character (\"B¹²\" does not match B12); Korean typed letter by letter, in conjoining jamo, is "
       "another word than the same syllables typed whole;")

new_rows = (
    "| BM-106 | Does removing an order after a count of its bag give the item back to the bag's line? | "
    "Chosen (phase 6, found in its review): yes. A removal is dated by its own time, so it gives its item "
    "back even when a count was taken between the order and the removal. That is right for the commonest "
    "removal, a line charted on the wrong patient and charted again on the right one: the count already "
    "lacked the item, and the removal and the new order cancel out. For an order that was never given, "
    "the count already held the item, so the line ends one above what was counted until the next count | "
    "Keep it, and recount a bag after removing an order that was never given. If such removals are common, "
    "ask on Remove whether the item was given, and date a removal of one never given by its order's time, "
    "so that a count between them takes it in | Some: one answer on the phone's Remove, carried by the "
    "removal and read by the API and the test server | `services/api/src/sync/entities/order.ts`; Phase 6 "
    "design 5.2; I1b's review A, question 2 | 6 |\n"
    "| BM-107 | Who decides a Program Admin's removal of another member's order in a team where that "
    "admin is the only reviewer? | Chosen (phase 6, found in its review): nobody, for now. A removal by "
    "anyone but the order's author is held for a Program Admin (BM-94), and nobody decides their own "
    "change, so it waits in the review queue until a second person with `team.manage_users` decides it; "
    "meanwhile the order stands on the chart and in its bag's count. A team always keeps one Program "
    "Admin (TM-21), not two | Apply a Program Admin's removal of another member's order at once, its "
    "reason kept for the author and Program Admins (PL-35): the hold is there to put a Program Admin's "
    "eyes on a removal, and one made it. Otherwise give every team a second reviewer | Little: one "
    "condition in the order's change rule, on the API and in the test server | "
    "`services/api/src/sync/entities/order.ts`; Phase 6 design 6.1; I1b's review A, question 3 | 6 |\n"
    "| BM-108 | Who decides a held order or patient alert that no reviewer in the team may read? (with "
    "counsel) | Chosen (phase 6, found in its build): nobody. The review queue leaves a held order of a "
    "sensitive or treatment item, and a held sensitive alert, out for each reviewer who may not read it "
    "(CO-19, D145), since listed it would tell them what a patient was given or told the team. A "
    "treatment item's order is read only with a credential that charts Medical, so a Program Admin with "
    "none never sees one. In a team with no reviewer who may read it, it waits for good, and its sender "
    "is never told | Give every team that orders treatment or sensitive items a reviewer who may read "
    "them, and have the portal's team page say when it has none. Listing such a change to every "
    "reviewer without its item, so that anyone could reject it, would still tell them a patient was "
    "given something sensitive | Little: a warning on the team page. Some, to list it without its item: "
    "the queue's rule, on the API and in the test server, and its tests | "
    "`services/api/src/sync/review.ts`; Phase 6 design 6.1, 6.2; I1b's build, open question 2, and its "
    "review A, question 4 | 6 |"
)
line_of(DEC, '| BM-105 |', after=new_rows)
if open(os.path.join(root, DEC), encoding='utf-8').read().count('\n| BM-106 |') != 1:
    sys.exit('decisions: BM-106 is not there once')

apply(DEC, [
    ("It holds 201 decisions: 38 for the project lead, 105 for Brooke and Mercy, 19 for counsel and 39\n",
     "It holds 204 decisions: 38 for the project lead, 108 for Brooke and Mercy, 19 for counsel and 39\n"),
    ("  BM-105 came from its build (its second wave), and PL-38 from writing its build method into the\n"
     "  repository for any capable model (Dec 4).\n",
     "  BM-105 came from its build (its second wave), PL-38 from writing its build method into the\n"
     "  repository for any capable model (Dec 4), and BM-106 to BM-108 from I1b's build and reviews\n"
     f"  ({DATE}).\n"),
])

# --- The design -------------------------------------------------------------------------------------

DESIGN = 'docs/design/phase-6-orders-inventory-alerts.md'

apply(DESIGN, [
    ("## Status (Dec 4): waves 1 and 2 landed (I0-sweep, I0-split; I0-held, IF-ring), and wave 3's I1a; "
     "IF-keep and I1b in flight, the rest not started\n",
     f"## Status ({DATE}): waves 1 and 2 landed (I0-sweep, I0-split; I0-held, IF-ring), and I1 (I1a in "
     "wave 3, I1b in wave 4); IF-keep in flight, the rest not started\n"),
    ("| I1 Schema, rules and sync | In part. **I1a** landed alone in wave 3 (Dec 4)",
     f"| I1 Schema, rules and sync | Done ({DATE}) but for I1b's second fix round, I1b-fix2, which lands "
     "next. **I1a** landed alone in wave 3 (Dec 4)"),
    ("Migrations 0027 to 0031, each row tied to what it records; the three preset fields and the "
     "platform's six sensitivity marks; the pure functions on both sides with their five vector files "
     "(4, \"As built (I1a)\"). Left: **I1b** (wave 4) |",
     "Migrations 0027 to 0031, each row tied to what it records; the three preset fields and the "
     "platform's six sensitivity marks; the pure functions on both sides with their five vector files "
     f"(4, \"As built (I1a)\"). **I1b** landed alone in wave 4 ({DATE}) with local CI green, after an "
     "independent review through two lenses (the server: the ledger against a model of 5.2, holds and "
     "notices, the read rule by reader; the phone and its test server against the API) and a fix round: "
     "16 points, a blocker and a major one among them, all closed, each rule they touch held by a test "
     "that fails without it. The two synced entities, an order "
     "and a patient alert, with the stock ledger's one writer, their read rule in `read-rules.ts`, the "
     "review queue's accept, the phone's registry and schema step `_v6`, and the test server's mirror "
     "(6.4, \"As built (I1b)\") |"),
])

i1b_built = (
    f"**As built (I1b, {DATE}).** Two synced entities, an order (`encounter_order`, "
    "`services/api/src/sync/entities/order.ts`) and a patient alert (`patient_alert`, `patient-alert.ts`), "
    "on the API, the phone and its test server, with the stock ledger's one writer, `writeMovement` "
    "(`services/api/src/inventory/movements.ts`). Under the team lock and in the change's transaction it "
    "makes a location on its first movement, dates a movement by its own time held to its receipt, finds "
    "its outing (5.2), follows a late `dispense` or `void` with its `count_absorbed`, and opens and "
    "closes stock alerts once, on the balance after both. Their read rule is in `read-rules.ts` "
    "(`orderShown`; an alert by its mark, 6.2), asked by the records read, a value sent back, the review "
    "queue and every later read; the queue leaves out a held change its reviewer may not read (D145, "
    "BM-108). The phone registers both, keeps an order's flags from its receipt (kind `orderFlags`, "
    "D143) and holds the field bundle in a table of its own, in schema step `_v6` (I0-held took `_v5`, "
    "so a version 4 and a version 5 file are tested). Departures, each kept: the wire refuses what 0029 "
    "refuses, so a valid order never meets a constraint (a bundle and its version both or neither, an "
    "override's allergies once each, a lot of 1 to 40); a void is dated by its own time held to its "
    "receipt and never before its order's, so it never gives stock back before the stock left (BM-106 "
    "asks about a count between them); an absorbing row is dated by its change's receipt, and an alert's "
    "`opened_at` and `closed_at` by the transaction; an alert's two events name its kind as `alertKind` "
    "(9), since every write event's `kind` is its history kind; a rejected held change's notice names "
    "its patient only when the team's chart holds them and is sent naming none otherwise, a flag "
    "change's too, which told nobody before (F2; 6.1, 6.2); a second notice of one record is written "
    "only for a change held after its sender read the last one, none while one is unread or when one "
    "was written since this change was held, so a flag change refused at its accept and then "
    "rejected tells once, as do an order and its void held together and two voids held before either "
    "is rejected (F3, a departure from its card, which asked only that none be unread, kept as the "
    "rule); a void's movement is on the outing its dispense is on, whoever removes it and whenever "
    "(F4, 5.2); and a change waits behind its sender's own create only while that create waits, in its "
    "team, on both sides (G1). An end of a sensitive alert from a sender it is hidden from is applied "
    "as I1b lands; its second fix round, I1b-fix2, holds such an end for a reviewer who may read the "
    "alert, as a change of a hidden flag is held (D136, D137; I1b's open question 1). The test server "
    "keeps no outings (an order's `outingId` is stored as none) and makes "
    "counts with a test hook until I2's routes; it mirrors neither the team lock, the audit events, the "
    "chart's alerts nor the review queue's listing (6.3). What the fix round and its verification "
    "left, named with their probes in the work branch's records (`reports/i1b-fix.md`, "
    "`verify-i1b-fix/verify.md`): the test server mirrors none of F4 until it holds outings, and no "
    "parity case holds its reading of the sender's own credential when it sends a value back (A-7's "
    "twin), both in I2's card; it applies an accept of a handed-over change the chart already holds, "
    "where the decide route answers 409 `already_applied` and writes nothing (N-1, in I1b-fix2); the "
    "allergy check misses five spellings, alike on the API, the test server and the pure function "
    "(BM-91 names them); a held void or end of a record the chart does not hold is listed in the "
    "review queue as \"Order from …\" or \"Patient alert from …\", with no value, to be rejected only; "
    "and the phone shows a not-applied notice that names no patient with the catch-all sentence, or "
    "for a flag change with words that ask the person to open a patient on a card that offers only "
    "**Got it**, words I4-needs-attention writes. "
    "Two independent reviewers read it, one the server, walking 48 random sequences through the real "
    "sync route against a model of 5.2 of its own and two phones pushing at once against one bag with "
    "a recount between, the other the phone and its test server against the API. They found 16 points. "
    "One was a blocker: the portal no longer typechecked, its sync labels missing the two new entities. "
    "One was major: the test server held a change behind its sender's own create after a reviewer had "
    "rejected that create, or while it was held in another team, where the API refuses the change, so "
    "the phone's tests ran against an answer the API never gives. The rest were tests that held no "
    "rule and places where the test server answered otherwise than the API. The fix round closed all "
    "16. Review A's question 1 is settled by F4; questions 2 to 4 are BM-106 to BM-108; question "
    "5, that a count's quantity must be read under the team lock its movement takes, is in I2's brief; "
    "question 6 (an allergy override's reason is read by every reader of its order) stays as designed; "
    "question 7 is 9's wording. "
    f"{E['BITES']} bites, re-run by script on the landed code head, take out each rule and each fix one "
    f"at a time, and each makes a test fail on an assertion. {E['VERIFY']}\n\n"
)

apply(DESIGN, [
    ("## 7. API routes that only work online\n", i1b_built + "## 7. API routes that only work online\n"),
    # 6.1: a held order's notice (F2, F3).
    ("A reject writes none, and its sender gets `order_not_applied`, a notice with no text naming the "
     "order and its visit's patient, as `flag_change_not_applied` names its patient "
     "(`services/api/src/sync/review.ts` 486-512), since the phone let go of the change when it was held "
     "and opens the chart by the patient; a visit with no patient names none.",
     "A reject writes none, and its sender gets `order_not_applied`, a notice with no text naming the "
     "order and its visit's patient, as `flag_change_not_applied` names its patient "
     "(`services/api/src/sync/review.ts`), since the phone let go of the change when it was held and "
     "opens the chart by the patient; a visit with no patient, or a patient the team's chart does not "
     "hold, names none, and the notice is sent all the same. A second notice of one record is written "
     "only for a change held after its sender read the last one: none while one of the same kind and "
     "record is unread, and none when one was written since this change was held, read or not "
     "(`notApplied`), so a flag change refused at its accept and then rejected, an order and its void "
     "held together, and two voids held before either is rejected each tell once."),
    # 6.2: the same for an alert.
    ("a held alert or end that is rejected leaves its sender `patient_alert_not_applied`, naming the "
     "alert and its patient, with no text,",
     "a held alert or end that is rejected leaves its sender `patient_alert_not_applied`, naming the "
     "alert, and its patient when the team's chart holds them (as 6.1's notice), with no text,"),
    # D153, DK12, 6.3 and the Done when: the notices name the patient the chart holds (F2), and are
    # told again only after a read (F3); another team's visit or note is missing too (G2).
    ("a reject tells its sender by `order_not_applied`, naming the order and its visit's patient, as a "
     "held patient alert's reject does by `patient_alert_not_applied` (6.1, 6.2)",
     "a reject tells its sender by `order_not_applied`, naming the order and its visit's patient when "
     "the team's chart holds them, as a held patient alert's reject does by `patient_alert_not_applied` "
     "(6.1, 6.2)"),
    ("| Applied: both notices name the patient, as `flag_change_not_applied` does (6.1, 6.2, 8.8, 9) |",
     "| Applied: both notices name the patient when the team's chart holds them and none otherwise, as "
     "`flag_change_not_applied` now does too, which told nobody when it had no patient to name (6.1, "
     "6.2, 8.8, 9; I1b's fix round, F2) |"),
    ("`patient_alert_not_applied` for a held alert or end, each naming its patient;",
     "`patient_alert_not_applied` for a held alert or end, each naming its patient, or none when the "
     "team's chart does not hold them, and a second of one record only for a change held after the "
     "last was read (6.1);"),
    ("another team's order, alert or bag is missing;",
     "another team's order, alert, bag, visit or note is missing;"),
    ("a reject writes none and leaves `order_not_applied` naming the patient; a held alert's reject "
     "leaves `patient_alert_not_applied` |",
     "a reject writes none and leaves `order_not_applied` naming the patient, or none when the team's "
     "chart does not hold them; a held alert's reject leaves `patient_alert_not_applied` |"),
    # Risk 7: BM-91's two spellings the fix round's verification found.
    ("as an allergy word; and, as with any misspelling, a word typed with a letter of another script "
     "that looks the same is another word (BM-91). A miss shows no stop.",
     "as an allergy word; a digit written raised is another character (\"B¹²\" does not match B12); "
     "Korean typed letter by letter, in conjoining jamo, is another word than the same syllables typed "
     "whole; and, as with any misspelling, a word typed with a letter of another script that looks the "
     "same is another word (BM-91). A miss shows no stop."),
    # 9: the alert events' detail.
    ("| `patient_alert.created`, `.ended` | The sync change applies | `kind` (never the text, never "
     "whether it is sensitive) |",
     "| `patient_alert.created`, `.ended` | The sync change applies | `alertKind`, the alert's kind (never "
     "the text, the end's reason or whether it is sensitive) |"),
    # 5.2: which outing a void's movement is on (F4).
    ("For team stock, the outings the order's author is a member of whose window holds the order's time.",
     "For team stock, the outings whoever sent the movement is a member of whose window holds its time."),
    ("An order given during a run and synced after the run ended is still on it.",
     "An order given during a run and synced after the run ended is still on it. A void is on the "
     "outing its order's dispense is on, none when that is on none, whoever voids it and whenever, a "
     "held void a Program Admin accepts later included, so an outing's record of what it used holds "
     "both or neither (`dispenseOuting`). A `count_absorbed` row is the server's own act: it is dated "
     "by the receipt of the movement it follows and found on an outing at that time, by the bag, or "
     "for team stock by the outings of whoever sent that movement, the order's `outingId` choosing "
     "among them."),
])

# --- The plan -----------------------------------------------------------------------------------------

apply('IMPLEMENTATION_PLAN.md', [
    ("all closed in one fix round. Design in `docs/design/phase-6-orders-inventory-alerts.md`:",
     f"all closed in one fix round. I1b landed alone on {DATE}: an order and a patient alert as synced "
     "records on the API, the phone and its test server, with the stock ledger's one writer and their "
     "read rule; its two reviews found 16 points, a blocker and a major one among them, all closed in one "
     "fix round. Design in `docs/design/phase-6-orders-inventory-alerts.md`:"),
    ("and three its build found, PL-36, PL-37 and BM-105; its decisions",
     "and six its build and reviews found, PL-36, PL-37 and BM-105 to BM-108; its decisions"),
])

# --- The access policy ------------------------------------------------------------------------------

POLICY = 'docs/compliance/access-policy.md'
apply(POLICY, [
    ("\n## 3. Minimum-necessary reasons\n",
     "\n**Orders and patient alerts (phase 6).** An order is read by its author, and by anyone else who "
     "may see the chart as its item's strictest marks allow, one function deciding for every read "
     "(`services/api/src/sync/read-rules.ts`): a Medical item's orders with the problem list's keys; a "
     "sensitive item's also with `patients.view_sensitive`; a treatment item's also with a credential "
     "that charts Medical, as a treatment record is (CO-19, CO-1); and a line a mapping suggested only by "
     "whoever may read the note it was suggested from. The marks are read at the order's version and as "
     "the team holds them now, the stricter counting, and a line a bundle suggested by the strictest of "
     "that bundle's items, since the bundle's name tells what it was for. Why an order was removed is "
     "read by its author and a Program Admin; anyone else reads it removed and nothing of why (PL-35). "
     "Only an order's author removes it; anyone else's removal is held for a Program Admin (BM-94). A "
     "patient alert is read with the chart, but one its author marked sensitive only with the sensitive "
     "projection or by its author (CO-18). Anyone who charts may end an alert, once, with a reason "
     "(BM-96). As I1b lands, that includes one marked sensitive that is hidden from them; its second "
     "fix round holds such an end for a reviewer who may read the alert (the design's 6.4, \"As built "
     "(I1b)\"). The review queue leaves a held order or alert out for a "
     "reviewer who may not read it, as it does a hidden flag's change (D145), so a team needs a "
     "reviewer who may read each (BM-108).\n"
     "\n## 3. Minimum-necessary reasons\n"),
    ("The review queue's view is logged with each item it shows, on its patient; what it leaves out for a "
     "reviewer is not. Reading the team's presets is not logged: they hold no patient data.\n",
     "The review queue's view is logged with each item it shows, on its patient; what it leaves out for a "
     "reviewer is not. Reading the team's presets is not logged: they hold no patient data.\n"
     "\n"
     "Phase 6 adds: an order a phone sends writes `order.created` in its change's transaction, naming its "
     "quantity, its source and the review flags it raised, never its item or its bag, and `order.flagged` "
     "when it raised one; an override of an allergy stop writes `order.allergy_override`, naming the "
     "allergies passed and the reason's length, never the reason; a removal writes `order.voided`, "
     "naming what its create's event named. A patient alert's create and end name its kind alone, never "
     "its text, the end's reason or whether it is marked sensitive, for every alert, since the audit "
     "chain is never redacted and an event that named the mark of some alerts would mark the ones it "
     "left out (CO-18). A movement of stock that opens or closes a stock alert writes "
     "`inventory.alert_opened` or `inventory.alert_closed` in its transaction, naming the alert, its kind "
     "and the balance, no patient and nothing of the line. An order or alert a phone reads through sync, "
     "or that is sent back in answer to its change, is logged as a view of its patient, as phase 4's "
     "records are.\n"),
])

# --- The handoff and the bites index ---------------------------------------------------------------

HANDOFF = 'docs/plan/phase-6-orders-inventory-alerts/README.md'
apply(HANDOFF, [
    ("**As of Dec 4.** The PR branch, `claude/modest-feynman-1bz6ws`, is at `78e2d1b` on the remote:\n"
     "waves 1 and 2 and I1a, each with its documents. Wave 2 landed through the landing branch `p6/land`,\n"
     "I1a through `p6/land-i1a`. The tools this folder relies on (`tools/fill-brief.mjs`,\n"
     "`tools/bites.mjs --changed-since`) and its `bites/` folder land in the push after `78e2d1b`.\n",
     f"**As of {DATE}.** The PR branch, `claude/modest-feynman-1bz6ws`, was at `936b75f` on the remote\n"
     "when I1b's landing started: waves 1 and 2, I1a, and the kit this folder relies on\n"
     "(`tools/fill-brief.mjs`, `tools/bites.mjs --changed-since`, the `bites/` folder), each with its\n"
     "documents. The landing adds I1b, its fix round and their documents on top, through the landing\n"
     "branch `p6/land-i1b`, as wave 2 landed through `p6/land`, I1a through `p6/land-i1a` and the kit\n"
     "through `p6/land-kit`.\n"),
    ("- **I2** reads I1a's and I1b's reports and I1b's two reviews by path, from the work branch; its\n"
     "  list of what I1b left was written before I1b's reviews, and says so. I1b's fix round changes\n"
     "  what I1b left (a void's movement goes on its dispense's outing, F4): re-read its report first.\n",
     "- **I2** reads I1a's and I1b's reports, I1b's two reviews, and I1b's fix round's report and\n"
     "  verification by path, from the work branch. Its brief was brought up to date with the fix round\n"
     f"  at I1b's landing ({DATE}): a void's movement goes on its dispense's outing (F4), a count's\n"
     "  quantity is read under the team lock its movement takes (review A's question 5), the test\n"
     "  server's movements go on outings once it holds them, and the orders to review leave out what a\n"
     "  reader may not read (BM-108). I1b-fix2 lands before I2 starts: add its report to the brief's\n"
     "  reading then, since it changes an alert's end rule and the test server's `acceptHeld`, both of\n"
     "  which I2's parity cases can meet.\n"),
])

line_of(HANDOFF, '| I1b | 4 |', new=(
    f"| I1b | 4 | Landed {DATE}, alone, in the push after `936b75f`: {E['NCOMMITS']} commits ending "
    f"`{E['LANDED']}`, its build's 12 as reviewed and its fix round's {E['NFIX']} (review A's cards F1 to "
    "F5, review B's G1 to G7, `unit-i1b-fix.md`), which a usage limit stopped on Dec 4 and a continuation "
    "finished on Dec 9 from its last commit, then verified, with no findings; then its landing "
    f"commits. {E['BITES']} bites bit on the landed code head (`bites/i1b.json`, `bites/i1b-fix.json`). "
    "A second fix round, I1b-fix2 (`i1b-fix2/brief.md` on the work branch: H1, an end of an alert hidden from its sender "
    "held for a reviewer, I1b's open question 1; N-1, the test server answering an accept of a change "
    "the chart already holds as the decide route does), was building on `p6/i1b-fix2` from "
    f"`{E['LANDED']}` when I1b landed, pushing to `claude/p6-wip-i1b-fix2`, with a verifier after it. "
    "It lands next | "
    f"`p6/i1b` (`{E['UNIT']}`); `claude/p6-wip-i1b` (`1509c5f`, as reviewed), `claude/p6-wip-i1b-fix` "
    "(`ddde502`, before I1a's landing), `claude/p6-wip-i1b-rebased` (the fix round's backup) | Built; on "
    "the work branch |"))
line_of(HANDOFF, '| IF-keep | 3 |', new=(
    f"| IF-keep | 3 | Building, from `e4b9c56`. A usage limit stopped it on Dec 4 after six commits; a "
    "continuation took it up on Dec 9 from `7037c79`, and another limit stopped that one the same day "
    "after seventeen more, at `05f0e70`; a second continuation took it up from there, with a verifier "
    "after it. It lands after I1b, rebased onto it | `p6/if-keep`; `claude/p6-wip-if-keep` from its "
    "first commit | `units/if-keep.md`, as sent; the continuations' prefaces on the work branch |"))

BITES_INDEX = 'docs/plan/phase-6-orders-inventory-alerts/bites/README.md'
# The landing re-ran the earlier files with --changed-since 936b75f: 34 of wave 2's entries ran, none
# of I1a's or the kit's.
in_row(BITES_INDEX, '`i0-held-and-if-ring.json`', "and I1a changed none of their files |",
       f"and I1a changed none of their files. At `{E['LANDED']}` ({DATE}), I1b's landed code head, the "
       "34 whose files I1b changed all bit |")
in_row(BITES_INDEX, '`i1a.json`', "and every entry's text is found there once |",
       "and every entry's text is found there once. I1b changed none of their files |")
in_row(BITES_INDEX, '`kit.json`', "all 44 bit |", "all 44 bit. I1b changed none of their files |")
line_of(BITES_INDEX, '| `kit.json` |', after=(
    "| `i1b.json` | I1b: the two synced entities, the movement writer, the read rule, the phone's "
    f"registry and schema step, the test server's mirror | {E['B1']} | At `{E['LANDED']}` ({DATE}), its "
    "landed code head: the 153 that run all bit, 145 as first written and 8 once re-pointed at the fix "
    "round's text (5) or at tests it renamed (3). The 2 retired are rules the fix round's F2 removed on "
    "purpose. Each re-pointed or retired entry's `note` says why |\n"
    f"| `i1b-fix.json` | I1b's fix round: review A's cards F1 to F5, review B's G1 to G7 | {E['B2']} | At "
    f"`{E['LANDED']}` ({DATE}): all {E['B2']} bit |"))

# --- The standing rules I1b's reviews taught ---------------------------------------------------------

apply('docs/plan/standing-rules.md', [
    ("  `_sameChange` and `_Receipt.isFor` in `apps/mobile/test/sync/fake_server.dart`.\n"
     "- **One row a statement",
     "  `_sameChange` and `_Receipt.isFor` in `apps/mobile/test/sync/fake_server.dart`.\n"
     "- **A change waits only behind a create that still waits, in its sender's team.** A change naming\n"
     "  a record whose create its own sender sent is held behind that create only while the create is\n"
     "  held for review in the sender's team. A create a reviewer rejected, or one held in another team,\n"
     "  is a record the team does not hold: the change is refused as a stale reference naming what it\n"
     "  lacks (`patient_missing`, `encounter_note_missing`, `record_missing`), and the phone keeps it\n"
     "  for a fix. The test server reads as the API does: pending items of the sender's team, IDs\n"
     "  compared lowercased. From I1b's review B, B-3 (G1 of its fix round). Held by `heldCreate` in\n"
     "  `services/api/src/sync/apply.ts` and `_heldCreate` in `apps/mobile/test/sync/fake_server.dart`,\n"
     "  with a case for each entity on both sides.\n"
     "- **One row a statement"),
    ("\n\n## Time\n",
     "\n"
     "- **A value added to a contract's list reaches every app that lists them all.** A sync entity,\n"
     "  an audit action or a notice kind added to the contract breaks every map that must name each\n"
     "  one, in another app as well (the portal's `SYNC_ENTITY` in `apps/portal/src/lib/labels.ts`, the\n"
     "  phone's labels). The unit that adds the value changes those maps in the same commit, or its\n"
     "  brief names the unit that does, and the landing waits on it. From I1b's review A, A-3, a\n"
     "  blocker: the portal no longer typechecked. Held by `pnpm -s typecheck` across the workspace.\n"
     "\n## Time\n"),
])

print('docs-i1b: every replacement matched once')

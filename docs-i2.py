#!/usr/bin/env python3
"""I2's documents, with its fix round's, at their landing. Runs on the landing worktree after I2's and
I2-fix's commits are on it (and after I0-words' landing documents, if I0-words landed first); every
replacement must match exactly once.

  - the design: Status (the heading and I2's row); 5.6's alert shown by its day; 6.4's field
    bundle; section 7's opening on act ids and its rows where the build departed from them; an As
    built paragraph for I2 and one for its fix round, at the end of section 7; 13.4's I2-seed row;
    the two lines that said a row reads "not yet built" until the phase closes;
  - the decisions document: the rows I2 built read as built, BM-108's orders to review, CO-19's
    stock alert, and the header's line on rows not yet built;
  - the access policy: the orders and supply log paragraph, and phase 6's online routes' events;
  - the plan's phase 6 row; the standing rules;
  - the handoff: its As of paragraph, I2's row, I3's and I6a's, and the notes for the briefs not yet
    written; the bites index.

  DATE="Dec 10" PUSHED=<sha> HEAD=<sha> UNIT=<sha> FIX=<sha> NCOMMITS=<n> NFIX=<n> \
  BITES=<n> BFIX=<n> python3 -I docs-i2.py <landing worktree>

PUSHED: the PR head the landing starts from; HEAD: the landing's code head (I2-fix's last commit as
landed); UNIT: I2's head as reviewed, on p6/i2 (aae74c8); FIX: I2-fix's head on p6/i2; NCOMMITS and
NFIX: I2's and I2-fix's commits; BITES and BFIX: the entries in bites/i2.json and bites/i2-fix.json."""
import os, sys, textwrap

root = sys.argv[1]
# Text that waits on the fix round's report, its verification or the landing's own runs is drafted
# between the two brackets; nothing is written while one is left.
draft = open(__file__, encoding='utf-8').read().count(chr(0x27E6))
if draft:
    sys.exit(f'{draft} drafted passages are left in this script: settle them first')

E = {k: os.environ[k] for k in ('DATE', 'PUSHED', 'HEAD', 'UNIT', 'FIX', 'NCOMMITS', 'NFIX', 'BITES',
                                'BFIX')}
for k in ('PUSHED', 'HEAD', 'UNIT', 'FIX'):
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


def paragraph_of(path, prefix, new):
    """Replaces the paragraph (up to its blank line) whose first line starts with `prefix`."""
    p = os.path.join(root, path)
    lines = open(p, encoding='utf-8').read().split('\n')
    hits = [i for i, l in enumerate(lines) if l.startswith(prefix)]
    if len(hits) != 1:
        sys.exit(f'{path}: {len(hits)} lines start {prefix!r}')
    i = hits[0]
    j = next(k for k in range(i, len(lines)) if lines[k] == '')
    lines[i:j] = new.rstrip('\n').split('\n')
    open(p, 'w', encoding='utf-8').write('\n'.join(lines))


def in_row(path, row, old, new):
    """Replaces `old` once inside the table row whose first cell is `row`."""
    p = os.path.join(root, path)
    lines = open(p, encoding='utf-8').read().split('\n')
    hits = [i for i, l in enumerate(lines) if l.startswith(f'| {row} |')]
    if len(hits) != 1:
        sys.exit(f'{path}: {len(hits)} rows named {row!r}')
    i = hits[0]
    if lines[i].count(old) != 1:
        sys.exit(f'{path}: row {row!r} holds {lines[i].count(old)} of {old[:80]!r}')
    lines[i] = lines[i].replace(old, new)
    open(p, 'w', encoding='utf-8').write('\n'.join(lines))


def after_last_row(path, first_cell_prefix, rows):
    """Puts `rows` after the last line of the file that starts with `first_cell_prefix`."""
    p = os.path.join(root, path)
    lines = open(p, encoding='utf-8').read().split('\n')
    hits = [i for i, l in enumerate(lines) if l.startswith(first_cell_prefix)]
    if not hits:
        sys.exit(f'{path}: no line starts {first_cell_prefix!r}')
    lines[hits[-1] + 1:hits[-1] + 1] = rows.rstrip('\n').split('\n')
    open(p, 'w', encoding='utf-8').write('\n'.join(lines))


def came_that_way(path, names):
    """Adds `names` to the bites index's list of files that came with their unit's own commits,
    whichever names it holds already, and wraps that paragraph again at 100 columns."""
    p = os.path.join(root, path)
    lines = open(p, encoding='utf-8').read().split('\n')
    hits = [i for i, l in enumerate(lines) if l.startswith("From I1b's second fix round on,")]
    if len(hits) != 1:
        sys.exit(f'{path}: {len(hits)} paragraphs on the files that came with their unit')
    i = hits[0]
    j = next(k for k in range(i, len(lines)) if lines[k] == '')
    text = ' '.join(lines[i:j])
    start, end = 'stop never loses it. ', ' came that way;'
    a, b = text.index(start) + len(start), text.index(end)
    have = [w.strip('`,') for w in text[a:b].replace(' and ', ' ').split()]
    assert all(w.endswith('.json') for w in have), have
    named = have + [n for n in names if n not in have]
    listed = ', '.join(f'`{n}`' for n in named[:-1]) + f' and `{named[-1]}`'
    text = text[:a] + listed + text[b:]
    lines[i:j] = textwrap.wrap(text, width=100, break_long_words=False, break_on_hyphens=False)
    open(p, 'w', encoding='utf-8').write('\n'.join(lines))


# --- The design ---------------------------------------------------------------------------------

DESIGN = 'docs/design/phase-6-orders-inventory-alerts.md'

i2_built = (
    f"**As built (I2, {DATE}).** I2 built this section's routes for inventory, outings, the field "
    "bundle and the stock alerts, Home's count, the orders in a visit read, the alerts and lab orders "
    "in a chart, and the orders to review, with the test server's reads, the permission rows, the "
    f"contract and the demo stock, from `de23687`: {E['NCOMMITS']} commits ending `{E['UNIT']}`, every "
    f"rule of its cards bitten (`bites/i2.json`, {E['BITES']} entries). Where it departed from the "
    "table, the table now says so: an owner change's and an end's `id` are stored nowhere, since no "
    "row holds either act; the same act sent again answers the balances as they are now, which no row "
    "holds as the act left them; a count line that would move a balance by more than 9999 is refused "
    "422 `count_out_of_range`, since no movement holds more (0028), where it met the check as a 500; "
    "Not carried of an item never moved at the location is 404; an outing may take no bag, "
    "`bag_taken` counts a bag on an ended outing that day too (0027's key), and an unknown bag is 404 "
    "`not_found`; an end is stamped by the API's clock, as the reads that ask whether a run is under "
    "way are (TM-37); the field bundle carries `serverDate` and leaves an archived bag out of the "
    "owned ones; and the orders to review come 50 a page, newest first, with the overridden "
    "allergies' IDs and whether the order was removed, never a reason. Also as built: an act answers "
    "200 and a new outing 201; an act's lines are 1 to 200; `item_unknown` covers an archived item; a "
    "set-up with a reason is refused `reason_invalid`; a day of year 0 is refused, as Postgres has no "
    "such day; team stock's `id` is null in the list until its first movement makes its row, and a "
    "count names it by `locationId: null`; a phone's alert carries no `balance` or `outing` key; "
    "`stockAlerts` is optional in the contract, though the API always sends it; a chart's `alerts` "
    "and `labOrders` are sent by the two routes above only, so a chart shown beside a decision "
    "carries neither and no lab order goes out unlogged; a lab order is an order holding a lab "
    "result; and the seed writes no audit event, as phase 5's seeds write none, since no one did "
    "what it records. Two independent reviews read it at that head: one of the server's online "
    "inventory (each route's key, refusals and audit, and the team in every query, by mutation and "
    "race probes), one of orders by reader, stock alerts by viewer and time, and the test server "
    "against the API by a differential. They found seven small points: a team filter and two read "
    "rules no case held, a bag that never moved given an owner of none writing a location row with "
    "no event, the seed dropping its outing without a word when another team held its ID, and the "
    "story's member order and its clock. A limit the second review found was taken as a finding: a "
    "stock alert told the minute of a dispense that the supply log shows its reader by its day "
    "only (CO-19). A fix round took all eight, with the unit's own three leftovers (\"As built "
    "(I2-fix)\", below). The triage settled one question: a movement act's ID is a key of its team, "
    "as 4.2's is, and an outing's of every team, as `bag_outings.id` is (this section's opening). "
    "Limits, as built. An online act is dated by its transaction's start, not by when it took the "
    "team lock, so of two acts racing on one location the one applied second may carry the earlier "
    "time; the review saw it once in a race probe and in none of 120 rounds since, and no balance is "
    "wrong, since the ledger takes movements in any order. An outing sent again with its own body by "
    "another person with `routes.manage` answers 201 with the outing, since `bag_outings` stores no "
    "maker, where a movement act sent by anyone else is 409 `id_taken`. An end whose body names "
    "another outing ends the path's, its `id` being read nowhere. Where the API's clock and the "
    "database's differ, a movement near an outing's end falls on either side of it. The team in the "
    "locations list's statistics query, and in most reads by IDs the team's own rows gave a step "
    "before, can be taken out with no case failing, since no answer changes. The test server sorts "
    "names lower-cased by code unit where the API sorts by English rules, so a phone test naming an "
    "accented or punctuated bag would see another order than production; its header says so. And the "
    "reads' check that a below-minimum alert's line is carried can't be reached, on either side, "
    "since a not-carried row closes the alert in its own transaction.\n\n")
fix_built = (
    f"**As built (I2-fix, {DATE}).** A fix round on I2, from `{E['UNIT']}`, built nine cards in "
    f"{E['NFIX']} commits ending `{E['FIX']}` (`bites/i2-fix.json`, {E['BFIX']} entries). "
    "⟦F1 to F9 as built, with their tests: the settings read's team on the bypass case; a page of the "
    "orders to review kept whole; an owner that changes nothing writes nothing; the seed's plain "
    "inserts and its check that the outing's ID is free; the supply log's first and last "
    "milliseconds and a stock line's alerts oldest first; the story's members A–Z and one clock; an "
    "alert opened by an order line the reader may not read shown by its day (helper, placement, the "
    "contract's fields, the test server); the test server's three leftovers. Departures. The "
    "verification: what it ran, what it found.⟧\n\n")

apply(DESIGN, [
    # Section 7's opening: act ids as built, and the triage's answer to review A's first question.
    ("Each write's form makes its act's id once (D115): a restock's, a receipt's, a count's, a "
     "removal's and an outing's id is stored on the rows it makes (`stock_movements.act_id`, "
     "`bag_outings.id`), so the same act sent again answers what those rows hold and writes nothing "
     "more, and an id another act holds is 409 `id_taken`, as `POST /v1/patients/{patientId}/flags` "
     "does.",
     "Each write's form makes its act's id once (D115). A restock's, a receipt's, a count's and a "
     "removal's id is stored on the movements it makes (`stock_movements.act_id`, a key of its team, "
     "4.2), and an outing's is the outing's own (`bag_outings.id`, a key of every team), so the same "
     "act sent again writes nothing more and answers the balances as they are now (no row holds them "
     "as the act left them) or the outing, and an id another act holds is 409 `id_taken`, as `POST "
     "/v1/patients/{patientId}/flags` does: for a movement act, another act of its team; for an "
     "outing, another outing of any team. An owner change's and an end's `id` are stored nowhere, "
     "since no row holds either act: the same form finds the owner set, or the outing ended by its "
     "sender, and writes nothing (\"As built (I2)\", below)."),
    ("| → team stock and every bag preset, A–Z, with name, owner, set-up state,",
     "| → team stock first, its `id` null until its first movement makes its row, then every bag "
     "preset, A–Z, with name, owner, set-up state,"),
    ("`{id, ownerUserId or null}` → the location. A bag is added",
     "`{id, ownerUserId or null}` → the location. ⟦F3: an owner the bag already has, none for a bag "
     "that never moved, writes nothing; the location's row is made only for a change, under its "
     "event.⟧ A bag is added"),
    ("with balance, minimum and the open alerts `alertVisibleTo` shows the caller; the page searches "
     "them |",
     "with balance, minimum and the open alerts `alertVisibleTo` shows the caller, oldest first⟦, one "
     "opened by an order line the caller may not read shown by its day only (5.6)⟧; the page searches "
     "them |"),
    ("Filters (location, item, reason, `from` and `to` dates), keyset pages →",
     "Filters (location, item, reason, `from` and `to` dates, whole UTC days), keyset pages of 100 "
     "lines →"),
    ("`{id, bagId, source: team_stock or outside, lines: [{itemId, quantity}]}` → new balances | "
     "`bag_archived`, `item_unknown` | `inventory.restocked` (bag, line count, total) |",
     "`{id, bagId, source: team_stock or outside, lines: [{itemId, quantity}], 1 to 200}` → new "
     "balances | `bag_archived`, `item_unknown` (an archived item too), 404 `not_found` (an unknown "
     "bag) | `inventory.restocked` (bag, source, line count, total) |"),
    ("| `{id, lines}` into team stock → balances | `item_unknown` | `inventory.received` |",
     "| `{id, lines}` into team stock → balances | `item_unknown` (an archived item too) | "
     "`inventory.received` (team stock, line count, total) |"),
    ("`{id, locationId, kind: setup or correction,",
     "`{id, locationId (null for team stock), kind: setup or correction,"),
    ("| `item_unknown`, `reason_invalid`; 409 `already_set_up`",
     "| `item_unknown`, `reason_invalid` (a set-up's given one too); 422 `count_out_of_range` (a line "
     "that would move a balance by more than 9999, which no movement holds: 0028); 409 "
     "`already_set_up`"),
    ("| `inventory.set_up`, or `inventory.recounted` with each line's",
     "| `inventory.set_up` (location, line count), or `inventory.recounted` with each line's"),
    ("| `reason_invalid` | `inventory.not_carried` (`itemId`, `before`) |",
     "| `reason_invalid`; 404 for an item never moved at the location | `inventory.not_carried` "
     "(`locationId`, `itemId`, `before`) |"),
    ("memberIds (1 to 3, the lead among them), name, bagIds}` → the outing | `bag_taken` (already out "
     "that day), `bag_archived`,",
     "memberIds (1 to 3, the lead among them), name, bagIds (none at all when its people take from "
     "team stock)}` → the outing (201) | `bag_taken` (already out that day, on an outing ended or not: "
     "0027's key), `bag_archived`, 404 `not_found` (an unknown bag),"),
    ("`member_not_field` (lacks `routes.view`) | `inventory.outing_created` (members, bags) |",
     "`member_not_field` (lacks `routes.view`), each naming the IDs it refuses | "
     "`inventory.outing_created` (date, lead, members, bags) |"),
    ("| `{id}` → ended; the held pushes of its members become due | `already_ended` | "
     "`inventory.outing_ended` |",
     "| `{id}` → ended, stamped by the API's clock, as the reads that ask whether a run is under way "
     "are (TM-37); the held pushes of its members become due (I3). The `id` is stored nowhere: an "
     "outing its sender ended answers ended again | `already_ended` (ended by anyone else) | "
     "`inventory.outing_ended` (its date) |"),
    ("| → 6.4's bundle | | none |", "| → 6.4's bundle, with `serverDate` | | none |"),
    ("bag, item, kind, since when, and on the portal balance and who was out with it;",
     "bag, item, kind, since when⟦ (by its day only where 5.6 says)⟧, and on the portal balance and "
     "who was out with it (a phone's alert carries neither key);"),
    ("that `orderShown` gives the caller: IDs, flags, author, time; never a reason. A link opens the "
     "visit |",
     "that `orderShown` gives the caller, newest first, 50 a page (`afterId`, `nextAfterId`): IDs, "
     "flags, the overridden allergies' IDs, author, time and whether it was removed since; never a "
     "reason. A link opens the visit |"),
    # 6.4: the field bundle as built.
    ("| The field bundle: the team's outings whose service date is the server's UTC date or a day "
     "either side, each with its lead, members and bags; the bags the person owns; per bag the items "
     "it lists, each with `inStock` (no numbers) |",
     "| The field bundle: the server's UTC date (`serverDate`), and the team's outings whose service "
     "date is that date or a day either side, each with its lead, members and bags as the outings "
     "list gives them; the bags the person owns, but an archived one; per bag of those, the items it "
     "lists, each with `inStock` (no numbers) |"),
    # 5.6: an alert opened by an order line the reader may not read.
    ("So nobody on a run is shown a stock alert, on any surface and from any bag, and the lead sees "
     "their own run's once it is over (BM-86, BM-87).\n",
     "So nobody on a run is shown a stock alert, on any surface and from any bag, and the lead sees "
     "their own run's once it is over (BM-86, BM-87).\n\n"
     "⟦F8 as built: an alert whose opening movement is an order line the reader may not read (the "
     "supply log's rule, 7, CO-19) is shown by its day only, `since` null with `day` (UTC) and "
     "`hidden`, placed after that day's timed alerts, so neither its time nor its place tells the "
     "minute of a dispense hidden from the reader; every other alert carries its time and its day. A "
     "push still arrives near that minute for whoever it goes to, which no read can hide (CO-19's "
     "row). The helper's name and file.⟧\n"),
    # 13.4: the seed writes no audit event.
    ("(each row as the API writes it: a movement per change with its audit event, balances the sum, "
     "alerts by `alertEffect`; a second run writes nothing; the PHI guard passes)",
     "(each row as the API writes it: a movement per change, balances the sum, alerts by "
     "`alertEffect`, and no audit event, since no one did what it records, as phase 5's seeds write "
     "none; a second run writes nothing⟦, and so does a run that finds the outing's ID another "
     "team's, saying so (I2-fix, F4)⟧; the PHI guard passes)"),
    # When a row stops reading "not yet built": at the landing of the unit that builds it, as I1a's
    # and I1b's landings did, not at the phase's close.
    ("and each card that builds one marks it `PLAN-OPEN (<row>):`. The close names the files its "
     "markers are in.",
     "and each card that builds one marks it `PLAN-OPEN (<row>):`. The unit that builds it names the "
     "files its markers are in, and its landing reads the row as built."),
    ("as \"Chosen, not yet built (phase 6)\" until the phase closes and names the files its markers "
     "are in.",
     "as \"Chosen, not yet built (phase 6)\" until the landing of the unit that builds it, which names "
     "the files its markers are in."),
    ("\n## 8. Screens\n", "\n" + i2_built + fix_built + "## 8. Screens\n"),
])
in_row(DESIGN, 'I2 The inventory routes and reads', '| Not started | I1 |',
       f"| Done ({DATE}). Landed in wave 5 ⟦alone, or with I0-words⟧ with local CI green, after an "
       "independent review through two lenses (the server's online inventory: each route's key, "
       "refusals and audit, and the team in every query, by mutation and race probes; orders by "
       "reader, stock alerts by viewer and time, and the test server against the API by a "
       "differential) and a fix round, ⟦verified independently⟧: seven small points and a stock "
       "alert that told the minute of a dispense hidden from its reader (CO-19), each closed with a "
       "test that fails without it. This section's routes for inventory, outings, the field bundle "
       "and the stock alerts; Home's count; the orders in a visit read, the alerts and lab orders in "
       "a chart, and the orders to review; the test server's reads, the permission rows, the "
       "contract and the demo stock (7, \"As built (I2)\" and \"As built (I2-fix)\") | I1 |")
# The heading: whatever the landings before this one left in flight.
line_of(DESIGN, '## Status (',
        new=f"## Status ({DATE}): waves 1 and 2 landed (I0-sweep, I0-split; I0-held, IF-ring), I1 (I1a "
            "in wave 3, I1b in wave 4), IF-keep (wave 3), I0-words and I2 (wave 5); ⟦what is in "
            "flight: IF-keep-fix, wave 6⟧, the rest not started")

# --- The decisions document -----------------------------------------------------------------------

DFR = 'docs/decisions-for-review.md'
apply(DFR, [(
    "each reads \"Chosen, not yet built (phase 6)\" until\nthe phase closes.",
    "each reads \"Chosen, not yet built (phase 6)\" until\nthe unit that builds it lands.")])
# The rows I2 built whole: their rule is the API's, which the portal's and the phone's pages only
# show. BM-86 (the push) waits for I3, BM-101 (Bags today) for I4.
for row in ('PL-27', 'PL-28', 'PL-29', 'PL-31', 'BM-87', 'BM-97', 'TM-37', 'TM-38'):
    in_row(DFR, row, '| Chosen, not yet built (phase 6):', '| Chosen (phase 6):')
in_row(DFR, 'BM-108', "Who decides a held order or patient alert that no reviewer in the team may "
       "read? (with counsel) |",
       "Who decides a held order or patient alert that no reviewer in the team may read, and who "
       "reviews a flagged order none may read? (with counsel) |")
in_row(DFR, 'BM-108', "In a team with no reviewer who may read it, it waits for good, and its sender "
       "is never told |",
       "In a team with no reviewer who may read it, it waits for good, and its sender is never told. "
       "The orders to review leave out, the same way, a flagged or overridden order the reader may "
       "not read, so in such a team no one reviews it either |")
in_row(DFR, 'CO-19', "and what does the supply log show of a dispense whose order the reader may not "
       "read? (with Brooke and Mercy) |",
       "and what do the supply log and a stock alert show of a dispense whose order the reader may not "
       "read? (with Brooke and Mercy) |")
in_row(DFR, 'CO-19', "by its day only, with no user, time or visit, since those are its visit's "
       "author and minute |",
       "by its day only, with no user, time or visit, since those are its visit's author and minute. "
       "⟦F8 as built: a stock alert such a dispense opened is shown to that reader by its day too, "
       "after that day's timed alerts, since its time would tell the same minute; a push about it "
       "still arrives near that minute for whoever it goes to (phase 6 design 5.6)⟧ |")
in_row(DFR, 'CO-19', "whether the Menstrual care kit should be marked |",
       "whether the Menstrual care kit should be marked. And decide whether a push about a stock "
       "alert that such a dispense opened should wait until its outing's window ends for whoever may "
       "not read the order, since its arrival tells the minute ⟦if F8's report doesn't settle it⟧ |")

# --- The access policy ----------------------------------------------------------------------------

apply('docs/compliance/access-policy.md', [
    ("so a team needs a reviewer who may read each (BM-108).",
     "so a team needs a reviewer who may read each (BM-108); the orders to review leave such an order "
     "out the same way. The supply log shows a reader a dispense of an order they may not read by its "
     "day only, with no user, time or visit, since those are its visit's author and minute⟦, and a "
     "stock alert that dispense opened by its day too⟧ (CO-19)."),
    ("An order or alert a phone reads through sync, or that is sent back in answer to its change, is "
     "logged as a view of its patient, as phase 4's records are.\n",
     "An order or alert a phone reads through sync, or that is sent back in answer to its change, is "
     "logged as a view of its patient, as phase 4's records are.\n\n"
     "Phase 6's online routes log, each in its own transaction: a bag's owner, when it changes "
     "(`inventory.bag_owner_set`, naming the new owner and the one before); a restock, a receipt, a "
     "set-up count, a correction and an item taken off a bag's list (`inventory.restocked`, "
     "`inventory.received`, `inventory.set_up`, `inventory.recounted`, `inventory.not_carried`), "
     "naming the location and the lines' count and total, and for a correction or a removal each "
     "item's balance before and after, never the reason, which is kept with the movement and shown in "
     "the supply log (PL-31); an outing made, with its date, lead, members and bags, and ended; the "
     "supply log, when a page shows any visit, as one view naming every patient whose visit it showed "
     "(`inventory.log_viewed`); and the orders to review, as one view naming the patients shown "
     "(`order.review_viewed`). Each order a visit read shows, and each lab order a chart carries, is "
     "logged as a view of its record, as phase 4's records made at a visit are. The stock pages, the "
     "stock alerts, Home's count and the field bundle name no patient and write no event; an act sent "
     "again, or one that changes nothing, writes none either.\n"),
])

# --- The plan and the standing rules ----------------------------------------------------------------

apply('IMPLEMENTATION_PLAN.md', [(
    "Design in `docs/design/phase-6-orders-inventory-alerts.md`:",
    f"I2 (wave 5) landed on {DATE}: the inventory routes, outings, the field bundle, the stock "
    "alerts' lists and Home's count, the orders in a visit read and the alerts and lab orders in a "
    "chart, the orders to review, the test server's reads and the demo stock; its two reviews found "
    "seven small points and a stock alert that told the minute of a dispense hidden from its reader "
    "(CO-19), all closed in a fix round⟦, verified⟧. Design in "
    "`docs/design/phase-6-orders-inventory-alerts.md`:")])

RULES = 'docs/plan/standing-rules.md'
apply(RULES, [
    ("  Held by migrations 0027 to 0031 (their primary keys) and each writer's plain `insert`.\n",
     "  Held by migrations 0027 to 0031 (their primary keys) and each writer's plain `insert`, the\n"
     "  demo seed's included: it finds the outing's ID free before it writes anything, and writes\n"
     "  nothing, saying why, when another team holds it (I2's review A, I2A-4; ⟦test name⟧ in\n"
     "  `db/test/demo-inventory.test.ts`).\n"
     "- **An act that changes nothing writes nothing.** A form sent again, or one asking for what\n"
     "  already holds (the owner a bag has, an outing its sender ended), answers what holds and writes\n"
     "  no row and no event. A row an act needs first (a location's, `ensureLocation`) is made only by\n"
     "  an act that changes something, under that act's event, never before the check that finds\n"
     "  nothing to change. From I2's review A (I2A-3: an owner of none on a bag that never moved wrote\n"
     "  a location row with no event). Held by `setBagOwner` in\n"
     "  `services/api/src/inventory/locations.ts` and ⟦its case⟧ in\n"
     "  `services/api/test/inventory-locations.test.ts`.\n"
     "- **What dates an order line the reader may not read is shown by its day.** A supply log line,\n"
     "  a stock alert, or any later read that would tell the time or the person of a movement whose\n"
     "  order the order rule hides from its reader, shows its day only, after that day's timed rows,\n"
     "  since its minute and person are its visit's, which a reader of the timeline holds (CO-19).\n"
     "  From I2's review B (L-1: a stock alert told the minute the supply log hides). Held by ⟦the\n"
     "  helper⟧ in `services/api/src/inventory/reads.ts`, shared by the supply log and the alerts, and\n"
     "  by `_stockAlerts` in `apps/mobile/test/sync/fake_server.dart`.\n"),
    ("  `alerts/banners.dart`).\n",
     "  `alerts/banners.dart`).\n"
     "- **A story walks on one clock.** A test or vector story whose steps are dated by more than one\n"
     "  clock (the harness's `h.clock`, the database's `now()`, the API's clock) sets them to one\n"
     "  before its first step, or its days split at midnight and its later steps fail where nothing is\n"
     "  wrong. From I2's review B (B-2: the inventory story dated its first step by the database and\n"
     "  its fourth by the harness). Held by the note in\n"
     "  `packages/contract/test-vectors/inventory-done-when.json` and ⟦the API test that walks it⟧.\n"),
])

# --- The handoff and the bites index --------------------------------------------------------------

HANDOFF = 'docs/plan/phase-6-orders-inventory-alerts/README.md'
paragraph_of(HANDOFF, '**As of ', (
    f"**As of {DATE}.** The PR branch, `claude/modest-feynman-1bz6ws`, was at `{E['PUSHED']}` on the "
    "remote\n"
    "when I2's landing started: waves 1 to 4, IF-keep, ⟦I0-words,⟧ the kit this folder relies on\n"
    "(`tools/fill-brief.mjs`, `tools/bites.mjs --changed-since`, the `bites/` folder), each with its\n"
    "documents. The landing adds I2, its fix round and their documents on top, through the landing\n"
    "branch `p6/land-i2`, as the units before it landed through theirs.\n"))
in_row(HANDOFF, 'I2',
       "Brief drafted; not started. Starts from this landing's head: I1b's second and third fix "
       "rounds, with IF-keep | None yet | `units/i2.md` |",
       f"Built from `de23687`: {E['NCOMMITS']} commits ending `{E['UNIT']}` "
       "(`reports/i2.md`). Two reviews (`review-i2/review-a.md` and `review-b.md` on the work "
       "branch) found seven small points and a limit taken as a finding (a stock alert told the "
       "minute of a dispense hidden from its reader, CO-19). A fix round, I2-fix (`i2-fix/fix-part.md` "
       f"on the work branch: F1 to F9), built on `p6/i2` from `{E['UNIT']}`, {E['NFIX']} commits "
       f"ending `{E['FIX']}` (`reports/i2-fix.md`), ⟦verified: what it found⟧. Landed {DATE} in the "
       f"push after `{E['PUSHED']}`, ending `{E['HEAD']}` ⟦bites as run⟧ | `p6/i2` (`{E['FIX']}`); "
       f"`claude/p6-wip-i2` (`{E['UNIT']}`), `claude/p6-wip-i2-fix` | `units/i2.md`, as sent; the fix "
       "round's own part on the work branch |")
in_row(HANDOFF, 'I3', "| Not started | None yet |",
       "| Not started. Can start from this landing's head | None yet |")
in_row(HANDOFF, 'I6a', "| Not started | None yet |",
       "| Not started. Can start from this landing's head⟦, I0-words having landed⟧ | None yet |")
apply(HANDOFF, [
    ("- **I2** reads I1a's and I1b's reports, I1b's two reviews, and I1b's fix round's report and\n"
     "  verification by path, from the work branch. Its brief was brought up to date with the fix round\n"
     "  at I1b's landing (Dec 9): a void's movement goes on its dispense's outing (F4), a count's\n"
     "  quantity is read under the team lock its movement takes (review A's question 5), the test\n"
     "  server's movements go on outings once it holds them, and the orders to review leave out what a\n"
     "  reader may not read (BM-108). The reports of I1b's second and third fix rounds joined the\n"
     "  brief's reading when they landed (Dec 10): they change an alert's end rule, the test server's\n"
     "  `acceptHeld` and the hand-over's answer, which I2's parity cases can meet.\n",
     "- **I2** was sent from `units/i2.md` as brought up to date at I1b's landing (Dec 9) and at the\n"
     "  landing of I1b's last two fix rounds (Dec 10). What the later units read of it is in the\n"
     "  design's section 7, \"As built (I2)\" and \"As built (I2-fix)\", and in the notes below.\n"),
    ("  reader new to the kit, is on the work branch (`kit/cold-read-brief.md`): a start, not reviewed.\n",
     "  reader new to the kit, is on the work branch (`kit/cold-read-brief.md`): a start, not reviewed.\n"
     "  I2 built what I3 reads: `outingsWhere(tx, teamId, {dates} | {ids})` in\n"
     "  `services/api/src/inventory/outings.ts`, and the end's transaction, where a comment in\n"
     "  `endOuting` marks the place the held pushes become due. I3 edits `outings.ts` there, and I1b's\n"
     "  `services/api/src/inventory/movements.ts`, whose opening movement's transaction queues a push.\n"),
    ("  another today; the unit keys them if it adds one that can.\n",
     "  another today; the unit keys them if it adds one that can.\n"
     "  It reads the field bundle as I2 built it: `serverDate`, the owned bags but an archived one,\n"
     "  and only the bags the outings or the owned list name (the design's 6.4).\n"
     "- **I5** (not written). It reads Home's `stockAlerts` (`HomeCounts`, optional in the contract\n"
     "  though the API always sends it) and a chart's `alerts` and `labOrders` (`PatientChart`), which\n"
     "  only `GET /v1/patients/{patientId}` and `POST /v1/patients/charts` send; ⟦F8: an alert's\n"
     "  `since` may be null, with its `day` and `hidden` (the design's 5.6)⟧.\n"
     "- **I6a** (not written). `apps/portal/src/lib/refusals.ts` needs words for 422\n"
     "  `count_out_of_range` (a line that would move a balance by more than 9999), which 13.4's I6-count\n"
     "  row doesn't name. Team stock's `id` is null in the list until its first movement. ⟦F8: an\n"
     "  alert shown by its day only, on the Inventory page, a location's page and Restock alerts.⟧ The\n"
     "  demo team's stock is seeded (`db/seed/demo-inventory.ts`): Demo: Outreach backpack, set up on\n"
     "  23 October 2026 with five lines, none under its minimum, owned by the resident, and out on\n"
     "  24 October on Demo: River path loop, ended; the preview holds the set-up alone. Every table\n"
     "  takes I0-words' rule (`docs/plan/standing-rules.md`, \"The portal\").\n"
     "- **I6b** (not written). The orders to review page reads `GET /v1/team/orders-to-review`: 50 a\n"
     "  page by `afterId` and `nextAfterId`, each order with `overriddenAllergyIds` and `voided`, never\n"
     "  a reason (the design's 7).\n"
     "- **I7** (not written). The inventory story (`packages/contract/test-vectors/\n"
     "  inventory-done-when.json`) walks on one clock, as its note says, and lists an outing's members\n"
     "  A–Z by display name, as the API answers (I2-fix, F6 and F7).\n"),
])

BITES_INDEX = 'docs/plan/phase-6-orders-inventory-alerts/bites/README.md'
came_that_way(BITES_INDEX, ['i2.json', 'i2-fix.json'])
after_last_row(BITES_INDEX, '| `', (
    "| `i2.json` | I2: the inventory routes and reads, outings, the field bundle, the stock alerts and "
    "Home's count, the orders in the visit read and the chart, the orders to review, the test server's "
    f"reads, the permission rows, the contract and the seed | {E['BITES']} | ⟦At `{E['HEAD']}` "
    f"({DATE}), the landing's code head: how many ran and bit, re-pointed or retired⟧ |\n"
    "| `i2-fix.json` | I2's fix round: F1 to F9 of its two reviews and its own leftovers | "
    f"{E['BFIX']} | ⟦At `{E['HEAD']}` ({DATE}): how many ran and bit⟧ |"))
# ⟦The earlier files' rows, re-run with --changed-since the pushed head: which ran, and bit.⟧

print('docs-i2: every replacement matched once')

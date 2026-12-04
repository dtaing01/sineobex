import sys
p = sys.argv[1]
s = open(p, encoding='utf-8').read()

def rep(old, new):
    global s
    assert s.count(old) == 1, old[:80]
    s = s.replace(old, new)

rep("""| 6. Orders, inventory, alerts | Shared bags and team stock; suggest then confirm; deduction from the route's bags; dispensing past the count allowed, count goes negative, Program Admin, Logistics and route lead alerted; allergy hard stop with a logged override; passive banners; push notifications with no patient details | Dispensing 3 of an item a bag holds 1 of leaves it at −2 and alerts all three roles, with nothing shown to the field user during the run | Planned: draft design in `docs/design/phase-6-orders-inventory-alerts.md`, checked against the reviewed phase 4 design and the designs of the phases before it. Its first list is 84 cards (S 3, T 28, R 27, X 26). Check its section 2 against the code when the phase starts |""",
"""| 6. Orders, inventory, alerts | Shared bags and team stock; suggest then confirm; deduction from the route's bags; dispensing past the count allowed, count goes negative, Program Admin, Logistics and route lead alerted; allergy hard stop with an alternative and a logged override; passive banners; push notifications with no patient details | Dispensing 3 of an item a bag holds 1 of leaves it at −2 and alerts all three roles, with nothing shown to the field user during the run | Planned: designed and reviewed (Nov 26), and revised from the review (Nov 27); no unit built. Design in `docs/design/phase-6-orders-inventory-alerts.md`: four reviewers read the draft against the PRD and against the code as built (`1fe1632`, phase 5 closed) and found 95 (4 blockers, 49 major, 42 minor), each checked against the source before it was applied, 82 whole and 13 in part. The Done when runs from one shared story (`packages/contract/test-vectors/inventory-done-when.json`, design 10.1) in five places. Its card list is 95 cards (T 27, R 36, X 32, no S) in nine waves, built by the frontier model with helper agents as phases 4 and 5 were (PL-9's default); its first unit, I0, carries phase 5's leftovers (risks 11 to 14 and 16), and its unit IF the focus ring (risk 15). Its defaults are rows PL-27 to PL-35, BM-85 to BM-103, CO-16 to CO-19 and TM-37 to TM-39 of `docs/decisions-for-review.md`; its decisions, D150 to D165, join the D-table when it closes |""")

rep("""Phase 6's first unit splits it across runners, which needs each spec file to stand without an earlier file's data.""",
"""Phase 6's first unit splits it across runners (card I0-split of its design's 13.4, in the phase's first wave), which needs each spec file to stand without an earlier file's data.""")

rep("""Phase 6's first unit shortens it: the API and database suites each make their own scratch database,""",
"""Phase 6's first unit shortens it (I0-split, with the split of risk 11): the API and database suites each make their own scratch database,""")

rep("""Phase 6's first unit names the team in each, with phase 5's harness:""",
"""Phase 6's first unit names the team in each (I0-sweep, in the phase's first wave, before its two new entities take the same interface), with phase 5's harness:""")

rep("""is the remedy, and phase 6's first unit applies it on each, held by the `tableWordsSplit` check""",
"""is the remedy, and phase 6's first unit applies it on each (I0-words, in the phase's fifth wave, after I0-split and before any of the phase's portal pages, whose tables take the same rule), held by the `tableWordsSplit` check""")

rep("""A focus ring for the whole app is its own unit, before phase 11's accessibility pass.""",
"""A focus ring for the whole app is its own unit, before phase 11's accessibility pass: phase 6's unit IF (IF-ring), in its second wave, before the phase's screens.""")

rep("""Phase 6's first unit adds the remedy: past a threshold the change shows in Needs attention""",
"""Phase 6's first unit adds the remedy (I0-held, in the phase's second wave; the threshold is three pushes in a row, row TM-39 of `docs/decisions-for-review.md`): past a threshold the change shows in Needs attention""")

open(p, 'w', encoding='utf-8').write(s)
print("ok")

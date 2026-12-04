#!/usr/bin/env python3
"""The PR description once phase 6's design is reviewed (p6a), from p5j: phase 6 designed and
reviewed, the Android job's Gradle cache, the new head and its counts. Usage: pr-body-p6a.py COUNTS.json"""
import json, sys

S = '<scratch>'
c = json.load(open(sys.argv[1]))
lines = open(S + '/p5/pr-body-p5j.md', encoding='utf-8').read().split('\n')


def at(prefix):
    hits = [i for i, l in enumerate(lines) if l.startswith(prefix)]
    assert len(hits) == 1, (prefix, hits)
    return hits[0]


def swap(old, new):
    hits = [i for i, l in enumerate(lines) if old in l]
    assert len(hits) == 1, (old, hits)
    lines[hits[0]] = lines[hits[0]].replace(old, new)


swap("Phase 6, orders, inventory and alerts, is next, from its draft design.**",
     "Phase 6, orders, inventory and alerts, is designed and reviewed, and its units are next.**")
swap("Phase 6 starts from its draft design, whose section 2 is checked against the code first.",
     "Phase 6's design is reviewed, and its Status table lists its units in order. The first unit "
     "carries phase 5's leftovers.")
swap("It holds 161 decisions", "It holds 197 decisions")
i = at('**The two-model build, ready for when a machine can run it**')
section = [
    "**Phase 6, orders, inventory and alerts (designed)** (`docs/design/phase-6-orders-inventory-alerts.md`). "
    "Its Done when: dispensing 3 of an item a bag holds 1 of leaves it at minus 2 and alerts the Program Admin, "
    "Logistics and the route lead, with nothing shown to the field user during the run.",
    "- **The design.**",
    "  - A count is a sum of immutable stock movements, never a number a phone writes, so two phones offline "
    "can't conflict and minus 2 is plain arithmetic.",
    "  - Phones send orders, and the server writes their stock movements. An order is never refused for a "
    "judgment rule, since the item is already handed over: a missed allergy, or a credential that may not "
    "order, is stored and flagged for review.",
    "  - The allergy hard stop is one pure function, run on the phone and again on the server.",
    "  - Stock alerts open and close with the balance, in the movement's transaction. Nobody on a run is shown "
    "one, and no phone shows a count.",
    "  - Push text comes from a fixed list of sentences with a count, and no new permission keys are added.",
    "- **Its review.** The draft was written on Nov 14, before phase 5 was built. Four reviewers read it against "
    "the code as built at phase 5's close (`1fe1632`) and against the PRD, which has not changed since Nov 21. "
    "They found 95 points, 4 of them blockers. Each was checked against the source before it was applied: 82 "
    "whole and 13 in part. A check of the revision found 24 more, and all were applied.",
    "- **How it is built:** as phases 4 and 5 were (D127, and PL-9's default), from a card index of 95 rows (27 "
    "T, 36 R, 32 X). Its first unit carries phase 5's leftovers:",
    "  - the API's own team filter wherever row-level security was the only line;",
    "  - the portal's end-to-end job split across runners;",
    "  - a held answer that keeps naming another hash, shown as a sync fault with its own backoff;",
    "  - the stacked tables' split words.",
    "- **What needs a person:** 37 new rows in `docs/decisions-for-review.md`, each a default built for review. "
    "Among them are the push provider's accounts (BF-11, PL-32), counsel's question on push (CO-16), and which "
    "items' orders are sensitive (CO-19). The plan's section 7 lists them.",
    "",
]
lines[i:i] = section
i = at('**Open decisions**')
assert lines[i - 1] == ''
lines.insert(i - 1, (
    "- the Android debug build failed on `1fe1632` before compiling anything: Maven Central answered 429 Too Many "
    "Requests while Gradle resolved its plugins. The job had no Gradle cache, so every run fetched them again. It "
    "now caches them, and only a run whose Gradle files changed meets the rate limit."))
swap("It passed on `1fe1632`, this head,", f"It passed on `{c['head']}`, this head,")
for old, new in [("- DB tests (361) and API tests (1,696)", f"- DB tests ({c['db']}) and API tests ({c['api']})"),
                 ("- Contract tests (23),", f"- Contract tests ({c['contract']}),"),
                 ("- Forms package tests (2,555) and presets package tests (696),",
                  f"- Forms package tests ({c['forms']}) and presets package tests ({c['presets']}),"),
                 ("- Flutter analyze is clean and 3,976 phone tests pass.", f"- Flutter analyze is clean and {c['flutter']} phone tests pass."),
                 ("- The phone against the real API and Postgres: 29 tests.", f"- The phone against the real API and Postgres: {c['live']} tests."),
                 ("- Portal: 598 unit tests, and 250 Playwright + axe tests", f"- Portal: {c['portal']} unit tests, and {c['e2e']} Playwright + axe tests"),
                 ("- The repository's tools: 159 tests.", f"- The repository's tools: {c['tools']} tests.")]:
    swap(old, new)
out = '\n'.join(lines)
open(S + '/p6/pr-body-p6a.md', 'w', encoding='utf-8').write(out)
print(len(out), 'characters')

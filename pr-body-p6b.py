#!/usr/bin/env python3
"""The PR description once phase 6's first wave lands (p6b), from p6a: I0-sweep, I0-split, the date
fix and its review; the new head and its counts. Usage: pr-body-p6b.py COUNTS.json REVIEW.txt
REVIEW.txt holds the review's bullet (one line, starting "- **Its review.**")."""
import json, sys

S = '<scratch>'
c = json.load(open(sys.argv[1]))
review = open(sys.argv[2], encoding='utf-8').read().rstrip('\n')
assert review.startswith('  - **Its review.**') and '\n' not in review, 'one sub-bullet line'
lines = open(S + '/p6/pr-body-p6a.md', encoding='utf-8').read().split('\n')


def at(prefix):
    hits = [i for i, l in enumerate(lines) if l.startswith(prefix)]
    assert len(hits) == 1, (prefix, hits)
    return hits[0]


def swap(old, new):
    hits = [i for i, l in enumerate(lines) if old in l]
    assert len(hits) == 1, (old, hits)
    lines[hits[0]] = lines[hits[0]].replace(old, new)


swap("Phase 6, orders, inventory and alerts, is designed and reviewed, and its units are next.**",
     "Phase 6, orders, inventory and alerts, is being built: its first wave has landed.**")
swap("Phase 6's design is reviewed, and its Status table lists its units in order. The first unit carries "
     "phase 5's leftovers.",
     "Phase 6's design is reviewed, and its Status table says which units have landed and what comes next. "
     "Its first wave carried phase 5's leftovers on the server and in CI.")
swap("**Phase 6, orders, inventory and alerts (designed)**", "**Phase 6, orders, inventory and alerts (being built)**")
i = at('- **What needs a person:** 37 new rows')
wave1 = [
    "- **Its first wave (Dec 2).** Two of the first unit's four parts, built side by side:",
    "  - **The API's own team filter** (I0-sweep). Row-level security was the only line in places where the "
    "API should name the team in its own SQL (D5). Every synced record's load by ID now names it, and so do "
    "the records read, the flag routes' ID check and a remote wipe. A scan of the whole API found fifteen more "
    "reads and writes by ID in nine files, each now fixed. Row-level security held every one of them. Without "
    "it, two would have let a person on two teams reach the other team: a push through the phone registered "
    "there, and that team's notices. Each fix has a case that runs the handlers on a database connection "
    "that bypasses row-level security, with two teams' data. Of the 48 team conditions the sweep added, 46 "
    "fail a case when taken out. The other two sit behind an earlier check that refuses first.",
    "  - **The end-to-end job in four shards** (I0-split). The portal's 250 end-to-end tests run on four "
    "runners, each with its own database and about 6 to 8 minutes of tests against a 25-minute limit. One "
    "check, which branch protection requires, passes only when every shard has. Each spec file passed alone "
    "on a fresh database, so none depends on another's data. Local CI now runs the database and API suites "
    "side by side, but it is barely shorter (48 minutes), since each suite already keeps the machine's four "
    "cores busy.",
    "  - **A test that read the real clock.** From Dec 2 one phone test failed on every commit. It typed "
    "1 December into a date that can't be in the past, and the field held it to the phone's real clock "
    "instead of the test's. The note form's and the correction sheet's date fields now use the screen's clock, "
    "and the tests type dates relative to the test's clock. The screen's today is required wherever a date's "
    "range is held, so the compiler stops a new screen that leaves it out.",
    review,
]
lines[i:i] = wave1
swap("it now has 40 minutes, and phase 6 splits it across runners.",
     "it was given 40 minutes, and since phase 6's first wave it runs in four shards, each with 25.")
swap("It passed on `cefaa34`, this head,", f"It passed on `{c['head']}`, this head,")
for old, new in [("- DB tests (361) and API tests (1,696)", f"- DB tests ({c['db']}) and API tests ({c['api']})"),
                 ("- Contract tests (23),", f"- Contract tests ({c['contract']}),"),
                 ("- Forms package tests (2,555) and presets package tests (696),",
                  f"- Forms package tests ({c['forms']}) and presets package tests ({c['presets']}),"),
                 ("- Flutter analyze is clean and 3,976 phone tests pass.", f"- Flutter analyze is clean and {c['flutter']} phone tests pass."),
                 ("- The phone against the real API and Postgres: 29 tests.", f"- The phone against the real API and Postgres: {c['live']} tests."),
                 ("- Portal: 598 unit tests, and 250 Playwright + axe tests",
                  f"- Portal: {c['portal']} unit tests, and {c['e2e']} Playwright + axe tests in four shards"),
                 ("- The repository's tools: 159 tests.", f"- The repository's tools: {c['tools']} tests.")]:
    swap(old, new)
swap("and the setup page's list of required checks.",
     "the setup page's list of required checks, and the end-to-end shards: CI's matrix, its gate and local "
     "CI's count held to one another.")
out = '\n'.join(lines)
assert len(out) < 65536, len(out)
open(S + '/p6/pr-body-p6b.md', 'w', encoding='utf-8').write(out)
print(len(out), 'characters')

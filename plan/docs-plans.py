#!/usr/bin/env python3
"""The coordinator's documents for the write-ups of Dec 11, at their landing. Runs on the landing
worktree after the writers' commits are on it; every replacement must match exactly once.
  - docs/plan/roadmap.md (new, copied from the scratch draft);
  - pointers to it: CLAUDE.md's "Where the truth lives", AGENTS.md's coordinator row, and
    docs/plan/README.md's "Where things are";
  - the plan's rows for phases 7 to 10 and 12: checked against the code, briefs drafted ahead.
The first landing holds phase 6's briefs only: it writes the roadmap as roadmap-first.py derives it
and the pointers. The second, once the later phases' check and briefs are in, replaces the roadmap
with the full draft and writes the plan's rows.
  python3 -I docs-plans.py <landing worktree> <roadmap> first|later"""
import os, shutil, sys
root, roadmap, part = sys.argv[1], sys.argv[2], sys.argv[3]
if part not in ('first', 'later'):
    sys.exit('the part is first or later')
# Text that waits on the writers' results is drafted between the two brackets; nothing is written
# while one is left in the roadmap, or, for the second landing, in this script.
for f in (roadmap,) + ((__file__,) if part == 'later' else ()):
    draft = open(f, encoding='utf-8').read().count(chr(0x27E6))
    if draft:
        sys.exit(f'{draft} drafted passages are left in {f}: settle them first')

def apply(path, pairs):
    p = os.path.join(root, path)
    text = open(p, encoding='utf-8').read()
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            sys.exit(f'{path}: {n} matches for {old[:80]!r}')
        text = text.replace(old, new)
    open(p, 'w', encoding='utf-8').write(text)

def later():
    PLAN = 'IMPLEMENTATION_PLAN.md'
    CHECKED = ("Its section 2 and its card list were checked against the code on Dec 11 (the design's "
               "\"Checked against the code\" paragraph), and each unit's brief is drafted ahead in `{plan}`, "
               "with the phase's handoff; its design review comes first when the phase starts")
    for slug, counts in (('phase-7-routes-runs', '⟦85 cards (S 3, T 31, R 30, X 21)⟧'),
                         ('phase-8-photos-documents', '⟦73 cards (S 3, T 20, R 15, X 35)⟧'),
                         ('phase-9-qr-checkins-queue', '⟦60 cards (S 3, T 18, R 18, X 21)⟧'),
                         ('phase-10-billing-exports', '⟦67 cards (S 3, T 31, R 17, X 16)⟧')):
        apply(PLAN, [(
            f"Its first list is {counts}. Check its section 2 against the code when the phase starts |",
            f"Its first list is {counts}. " + CHECKED.format(plan=f'docs/plan/{slug}/') + " |")])
    apply(PLAN, [(
        "Its first list is ⟦66 cards (S 1, T 8, R 10, X 47)⟧ |",
        "Its first list is ⟦66 cards (S 1, T 8, R 10, X 47)⟧. "
        + CHECKED.format(plan='docs/plan/phase-12-aws-production/') + " |")])


dest = os.path.join(root, 'docs/plan/roadmap.md')
if os.path.exists(dest) != (part == 'later'):
    sys.exit('docs/plan/roadmap.md ' + ('is missing' if part == 'later' else 'exists already'))
shutil.copyfile(roadmap, dest)
if part == 'later':
    later()
    print('docs-plans (later): every replacement matched once')
    sys.exit(0)

apply('CLAUDE.md', [(
    "| The current phase's design and its unit status | `docs/design/phase-<n>-<name>.md`. Its **Status** "
    "section says which units are done, which are open and what each needs. Start there. |\n",
    "| The current phase's design and its unit status | `docs/design/phase-<n>-<name>.md`. Its **Status** "
    "section says which units are done, which are open and what each needs. Start there. |\n"
    "| What is left to build, in order, and what can be built side by side | `docs/plan/roadmap.md`; each "
    "phase's handoff and its units' briefs, drafted ahead, are in `docs/plan/phase-<n>-<name>/` |\n")])

apply('AGENTS.md', [(
    "| Coordinating a phase | `docs/plan/agent-units.md`, then the phase's design (its Status first) and "
    "its handoff, `docs/plan/phase-<n>-<name>/README.md`. |",
    "| Coordinating a phase | `docs/plan/roadmap.md` for what comes next, then `docs/plan/agent-units.md`, "
    "then the phase's design (its Status first) and its handoff, `docs/plan/phase-<n>-<name>/README.md`. |")])

apply('docs/plan/README.md', [(
    "| A phase built by agent units: each unit's state, branch and brief | `docs/plan/phase-<n>-<name>/README.md`, "
    "with briefs drafted ahead in its `units/` |\n",
    "| A phase built by agent units: each unit's state, branch and brief | `docs/plan/phase-<n>-<name>/README.md`, "
    "with briefs drafted ahead in its `units/` |\n"
    "| What is left to build, in order | `docs/plan/roadmap.md` |\n")])

print('docs-plans (first): every replacement matched once')

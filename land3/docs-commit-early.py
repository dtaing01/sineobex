#!/usr/bin/env python3
"""The method's rule on when a builder commits, made exact after two builders were stopped by a usage
limit with nothing committed (phase 6, Dec 9: I1b-fix3's first builder after 233 steps, I0-words'
after about 150). Runs on the landing worktree after docs-ifkeep.py; every replacement must match
exactly once.

  python3 -I docs-commit-early.py <landing worktree>"""
import os, sys

root = sys.argv[1]


def apply(path, pairs):
    p = os.path.join(root, path)
    text = open(p, encoding='utf-8').read()
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            sys.exit(f'{path}: {n} matches for {old[:70]!r}')
        text = text.replace(old, new)
    open(p, 'w', encoding='utf-8').write(text)


apply('docs/plan/templates/unit-brief.md', [(
    "- Commit each card when it works, with its test, in a focused commit. Use a plain message saying\n"
    "  what changed and why, ending after a blank line with:",
    "- Commit each card as soon as its own tests pass (the cases it adds and the test files it\n"
    "  changes), with its test, in a focused commit. The bites, the whole suites and the other long\n"
    "  checks come after it; what they find gets a commit of its own on top. A card kept back until\n"
    "  everything has run is lost whole when a usage limit stops you: two of phase 6's builders were\n"
    "  stopped after 152 and 233 steps with nothing committed. Use a plain message saying what changed\n"
    "  and why, ending after a blank line with:")])
apply('docs/plan/agent-units.md', [(
    "- Every brief tells its agent to commit each working piece, push the backup after each commit, and\n"
    "  write its report as it goes.",
    "- Every brief tells its agent to commit each working piece as soon as its own tests pass, before\n"
    "  the bites and the whole suites, to push the backup after each commit, and to write its report\n"
    "  as it goes.")])
apply('docs/plan/templates/continuation.md', [(
    "- A usage limit can stop you too. Commit each card once its tests pass, push the backup, and keep\n"
    "  the report current as you go.",
    "- A usage limit can stop you too. Commit each card once its own tests pass, before the bites and\n"
    "  the whole suites, push the backup, and keep the report current as you go.")])
print('docs-commit-early: every replacement matched once')

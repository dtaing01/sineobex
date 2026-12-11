#!/usr/bin/env python3
"""Phase 6's handoff at the landing of the Dec 11 write-ups: its As of paragraph; I2's and
I0-words' rows as built and fixed, not landed; the brief cells of waves 6 to 9; a section on wave 5
in flight and what else comes before wave 6; the notes on the briefs, now drafted. Runs on the
landing worktree after the writers' commits are on it; every replacement must match exactly once.
  python3 -I docs-p6-handoff.py <landing worktree>"""
import os, sys
root = sys.argv[1]
draft = open(__file__, encoding='utf-8').read().count(chr(0x27E6))
if draft:
    sys.exit(f'{draft} drafted passages are left in this script: settle them first')

HANDOFF = 'docs/plan/phase-6-orders-inventory-alerts/README.md'
P = os.path.join(root, HANDOFF)


def read():
    return open(P, encoding='utf-8').read()


def write(text):
    open(P, 'w', encoding='utf-8').write(text)


def apply(pairs):
    text = read()
    for old, new in pairs:
        n = text.count(old)
        if n != 1:
            sys.exit(f'{HANDOFF}: {n} matches for {old[:80]!r}')
        text = text.replace(old, new)
    write(text)


def paragraph_of(prefix, new):
    lines = read().split('\n')
    hits = [i for i, l in enumerate(lines) if l.startswith(prefix)]
    if len(hits) != 1:
        sys.exit(f'{HANDOFF}: {len(hits)} lines start {prefix!r}')
    i = hits[0]
    j = next(k for k in range(i, len(lines)) if lines[k] == '')
    lines[i:j] = new.rstrip('\n').split('\n')
    write('\n'.join(lines))


def in_row(row, old, new):
    lines = read().split('\n')
    hits = [i for i, l in enumerate(lines) if l.startswith(f'| {row} |')]
    if len(hits) != 1:
        sys.exit(f'{HANDOFF}: {len(hits)} rows named {row!r}')
    i = hits[0]
    if lines[i].count(old) != 1:
        sys.exit(f'{HANDOFF}: row {row!r} holds {lines[i].count(old)} of {old[:80]!r}')
    lines[i] = lines[i].replace(old, new)
    write('\n'.join(lines))


paragraph_of('**As of ', (
    "**As of Dec 11.** The PR branch, `claude/modest-feynman-1bz6ws`, was at `de23687` on the remote\n"
    "when the write-ups of Dec 11 landed: waves 1 to 4, IF-keep, the kit this folder relies on\n"
    "(`tools/fill-brief.mjs`, `tools/bites.mjs --changed-since`, the `bites/` folder), each with its\n"
    "documents. Wave 5, I2 and I0-words, is built and fixed but not landed (\"Wave 5, in flight\",\n"
    "below). The briefs of waves 6 to 9 were drafted on Dec 11 against a planning base, `0d8f4e5`: the\n"
    "PR head with wave 5's two fix rounds merged in (`claude/p6-wip-plan-base`), so they name I2's\n"
    "code as built. Each was then read cold by an agent that had not written it, as its builder would\n"
    "read it, and fixed where that reading found a gap. The order of everything left, in this phase and\n"
    "the later ones, is `docs/plan/roadmap.md`.\n"))

in_row('I2',
       "Brief drafted; not started. Starts from this landing's head: I1b's second and third fix "
       "rounds, with IF-keep | None yet | `units/i2.md` |",
       "Built from `de23687`: 36 commits ending `aae74c8` (`reports/i2.md`). Two reviews "
       "(`review-i2/review-a.md` and `review-b.md` on the work branch) found seven small points and a "
       "limit taken as a finding (a stock alert told the minute of a dispense hidden from its reader, "
       "CO-19). A fix round, I2-fix (`i2-fix/fix-part.md` on the work branch: F1 to F9), built on "
       "`p6/i2` from `aae74c8`: 11 commits ending `c957e90` (`reports/i2-fix.md`). Its checks pass at "
       "its head, and its 17 bites and the 11 of I2's that it moved all bite. Not verified or landed "
       "yet (below) | `p6/i2` (`c957e90`); `claude/p6-wip-i2` (`aae74c8`), `claude/p6-wip-i2-fix` "
       "(`c957e90`) | `units/i2.md`, as sent; the fix round's own part on the work branch |")

in_row('I0-words',
       "Building on `p6/i0-words` from `24ceb45`, with two reviews after it, one on the rule and its "
       "reach, one on each page at every width, theme and zoom | `p6/i0-words`; "
       "`claude/p6-wip-i0-words` | `units/i0-words.md` |",
       "Built from `24ceb45`: a usage limit stopped it on Dec 9 with nothing committed, and a "
       "continuation on Dec 10 finished it at `3fe7949`, 11 commits (`reports/i0-words.md`). Two "
       "reviews, one on the rule and its reach, one on each page at every width, theme and zoom, found "
       "that real values broke its fixed widths. Its fix round, on I0-words rebased onto `de23687`, "
       "built the measured rule in 16 commits ending `75e67e0` (`reports/i0-words-fix.md`). Its "
       "verification stopped at a usage limit on Dec 10, part done (below). Not landed | "
       "`p6/i0-words` (`3fe7949`), `p6/i0-words-fix` (`75e67e0`); `claude/p6-wip-i0-words`, "
       "`claude/p6-wip-i0-words-fix` | `units/i0-words.md`, as sent; the fix round's brief on the work "
       "branch |")

for unit in ('I3', 'I6a', 'I4', 'I6b', 'I5', 'I7-server', 'I7'):
    in_row(unit, "| Not written |", f"| `units/{unit.lower()}.md`, drafted Dec 11 |")

apply([(
    "\n## Before a brief is used or written\n",
    "\n## Wave 5, in flight\n"
    "\n"
    "I2 and I0-words are built and fixed. Each fix round's verification is left, then one landing of\n"
    "both. Everything needed to run them is on the work branch:\n"
    "\n"
    "- **I2-fix's verification.** `i2-fix/verify-filled.md` is the verification brief\n"
    "  (`docs/plan/templates/verify.md`) filled for `c957e90`, and `i2-fix/verify-run/wf.js` sends it\n"
    "  to one agent. Not started.\n"
    "- **I0-words-fix's verification.** It started on Dec 10 and a usage limit stopped it, part done;\n"
    "  its notes so far are `verify-i0-words-fix/verify.md`. Its continuation is ready:\n"
    "  `verify-i0-words-fix/cont/brief.md` (the preamble of `docs/plan/templates/continuation.md`,\n"
    "  then the verification's brief) and `cont/wf.js`. Its scratch worktrees were in the coordinating\n"
    "  checkout. On another machine, make them again at `75e67e0` and `2c6f95c`, as the preamble says.\n"
    "- **Their landing** (`docs/plan/templates/landing.md`), from the PR head:\n"
    "  - I0-words-fix's 27 commits and I2's 47 (I2's 36, then I2-fix's 11), cherry-picked\n"
    "    unchanged. The planning base merged both onto `de23687` with no conflict;\n"
    "  - every bites file with `--changed-since` the PR head. I0-words-fix's are Playwright cases,\n"
    "    which `reports/i0-words-fix-bites.mjs` runs. At the landing, I2's 11 bites that I2-fix moved\n"
    "    are re-pointed in `bites/i2.json` from `i2-fix/i2-repointed.json`, and the two older ones\n"
    "    that no longer apply are re-pointed or retired (`reports/i2-fix.md`, \"Found outside the\n"
    "    cards\");\n"
    "  - the documents, drafted as scripts on the work branch: `docs-i0words.py`, `docs-i2.py` and\n"
    "    `pr-w5/pr-body-w5.py`. Each holds drafted passages to settle from its verification and the\n"
    "    landing's runs, and refuses to run while one is left. Bring their old strings up to date with\n"
    "    this file first;\n"
    "  - local CI on the exact commit, the push and the PR description.\n"
    "\n"
    "Two more pieces of work come before wave 6's units land:\n"
    "\n"
    "- **IF-keep-fix**: the fix round of IF-keep's verification (IF-keep's row). Its own part is\n"
    "  `if-keep-fix/fix-part.md` on the work branch. It lands before I4 starts, since both edit the\n"
    "  phone's screens.\n"
    "- **kit-pw**: a Playwright runner for `tools/bites.mjs`, so the portal's bites run by script as\n"
    "  the API's and the phone's do. I0-words-fix's `reports/i0-words-fix-bites.mjs` shows what it\n"
    "  takes. It lands before I6a does, since I6a's bites are portal cases.\n"
    "\n## Before a brief is used or written\n")])

# The notes on the briefs, now drafted: what each writer settled, and what each brief leaves open.
⟦notes⟧

print('docs-p6-handoff: every replacement matched once')

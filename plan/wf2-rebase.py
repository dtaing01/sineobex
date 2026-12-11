#!/usr/bin/env python3
"""wf2.js pointed at the second planning base: 0d8f4e5 with phase 6's remaining briefs, read cold,
on top. Every replacement must match exactly once.
  python3 -I wf2-rebase.py <wf2.js> <base2 full sha> <out.js>"""
import re, sys
src, sha, out = sys.argv[1], sys.argv[2], sys.argv[3]
if not re.fullmatch(r'[0-9a-f]{40}', sha):
    sys.exit('give the full sha')
short = sha[:7]
s = open(src, encoding='utf-8').read()


def sub(old, new, count=1):
    global s
    n = s.count(old)
    if n != count:
        sys.exit(f'{n} matches (wanted {count}) for {old[:80]!r}')
    s = s.replace(old, new)


sub("detail: 'each design against the code at 0d8f4e5 and the PRD; the phase handoff'",
    "detail: 'each design against the code at the planning base and the PRD; the phase handoff'")
sub("const BASE = '0d8f4e5c898b0a60e5214a8be54a30b339ea94a8'", f"const BASE = '{sha}'")
sub("made from the planning base ${BASE} (0d8f4e5): the PR branch's head as pushed (de23687) with "
    "phase 6's fifth wave as built and fixed but not yet landed, I2 with its fix round (p6/i2 at 03e0639) "
    "and I0-words with its fix round (p6/i0-words-fix at 75e67e0). Its backup on the remote is "
    "claude/p6-wip-plan-base.",
    f"made from the planning base ${{BASE}} ({short}). That is 0d8f4e5, the PR branch's head as pushed "
    "(de23687) with phase 6's fifth wave as built and fixed but not yet landed (I2 with its fix round, "
    "p6/i2 at 03e0639; I0-words with its fix round, p6/i0-words-fix at 75e67e0), and on top of it the "
    "briefs of phase 6's waves 6 to 9, drafted on Dec 11 and read cold: "
    "docs/plan/phase-6-orders-inventory-alerts/units/i3.md, i4.md, i5.md, i6a.md, i6b.md, i7-server.md "
    f"and i7.md. Its backup on the remote is claude/p6-wip-plan-base2.")
sub("If your branch already has commits past 0d8f4e5 that your job did not make",
    f"If your branch already has commits past {short} that your job did not make")
sub("and marked \"(phase 6's <unit>, not built yet)\".",
    "and against that unit's brief, drafted ahead (docs/plan/phase-6-orders-inventory-alerts/units/"
    "<unit>.md), which settles names and signatures the design leaves open; where the two differ, "
    "follow the brief and say so. Mark each \"(phase 6's <unit>, not built yet)\".")
sub("saying what base it was checked at (0d8f4e5: the PR head de23687 with phase 6's wave 5 as built)",
    f"saying what base it was checked at ({short}: the PR head de23687 with phase 6's wave 5 as built, "
    "and phase 6's remaining briefs)")
sub("each unit's brief drafted ahead on Dec 11 against 0d8f4e5, under units/",
    f"each unit's brief drafted ahead on Dec 11 against {short}, under units/")
sub("a paragraph saying it was drafted on Dec 11 against the planning base 0d8f4e5 (what that holds)",
    f"a paragraph saying it was drafted on Dec 11 against the planning base {short} (what that holds, "
    "and that it was made from the PR head de23687: if the planning base is gone from the remote, a "
    "builder diffs from de23687 and skips wave 5's own commits, which the brief already reflects)")
sub("(git log --oneline 0d8f4e5..<base> -- <the design> <each file it names>)",
    f"(git log --oneline {short}..<base> -- <the design> <each file it names>)")
left = [m.start() for m in re.finditer('0d8f4e5', s)]
for i in left:
    print('kept:', s[max(0, i - 60):i + 20].replace('\n', ' '))
open(out, 'w', encoding='utf-8').write(s)
print('wf2-rebase: every replacement matched once')

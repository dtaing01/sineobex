#!/usr/bin/env python3
"""The roadmap as the first landing of Dec 11 holds it: phase 6's briefs are drafted, the later
phases' check, handoffs and briefs are still being written. Derived from the full draft so that
one source is kept; every replacement must match exactly once.
  python3 -I roadmap-first.py <roadmap draft> <out>"""
import re, sys
src, out = sys.argv[1], sys.argv[2]
text = open(src, encoding='utf-8').read()


def sub(old, new):
    global text
    n = text.count(old)
    if n != 1:
        sys.exit(f'{n} matches for {old[:80]!r}')
    text = text.replace(old, new)


sub("Phases 7 to 10 and 12 are designed, not built. Each design was checked against the code on Dec 11,\n"
    "and each unit has a brief drafted ahead. Phase 11 needs people.\n",
    "Phase 6's remaining units have briefs drafted ahead on Dec 11. Phases 7 to 10 and 12 are designed,\n"
    "not built: their designs are being checked against the code, with a handoff and a brief for each\n"
    "unit. Until that work lands here, its drafts are on the backup branches `claude/p6-wip-plan-p7`,\n"
    "`-p8`, `-p9`, `-p10` and `-p12`. Phase 11 needs people.\n")
sub("critique against the PRD and the code as built by then. The Dec 11 check compared each design's\n"
    "  section 2 and card list with the code at the planning base, and fixed what had gone stale. It\n"
    "  was not that critique. Phases 7 to 10 were drafted on Dec 2, and phase 12 on Nov 19, against\n"
    "  designs rather than code. Fix the design first, then the briefs it changes.\n",
    "critique against the PRD and the code as built by then. Phases 7 to 10 were drafted on Dec 2,\n"
    "  and phase 12 on Nov 19, against designs rather than code. The check of Dec 11, under way,\n"
    "  compares each design's section 2 and card list with the code and fixes what has gone stale; it\n"
    "  is not that critique. Fix the design first, then the briefs it changes.\n")
for n, slug in ((7, 'phase-7-routes-runs'), (8, 'phase-8-photos-documents'),
                (9, 'phase-9-qr-checkins-queue'), (10, 'phase-10-billing-exports'),
                (12, 'phase-12-aws-production')):
    sub(f"| `docs/plan/{slug}/units/` |", f"| Being drafted (`claude/p6-wip-plan-p{n}`) |")
# The note on what the later phases' check fills in goes with the check.
text, n = re.subn(r'\n⟦[^⟧]*⟧\n', '\n', text)
if n != 1:
    sys.exit(f'{n} drafted passages in the order section')
if '⟦' in text:
    sys.exit('a drafted passage is left')
open(out, 'w', encoding='utf-8').write(text)
print('roadmap-first: every replacement matched once')

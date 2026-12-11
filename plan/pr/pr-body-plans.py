#!/usr/bin/env python3
"""The PR description once the Dec 11 write-ups land: a sentence on the roadmap in "Picking up the
work", and a bullet on the write-ups under "Building with any capable model". Touches no line that
wave 5's script (pr-w5/pr-body-w5.py) swaps or condenses. Every swap must match exactly one line.
  PART=<p6|all> python3 -I pr-body-plans.py BODY.md OUT.md
PART=p6: phase 6's briefs and the roadmap landed, phases 7 to 12's briefs still being drafted;
PART=all: every phase's briefs landed (run on a body that PART=p6 already changed, or on one it
didn't)."""
import os, sys
PART = os.environ['PART']
assert PART in ('p6', 'all'), PART
lines = open(sys.argv[1], encoding='utf-8').read().replace('\r\n', '\n').split('\n')


def at(prefix):
    hits = [i for i, l in enumerate(lines) if l.startswith(prefix)]
    assert len(hits) == 1, (prefix, hits)
    return hits[0]


ROADMAP = (" The order of everything left, and what can be built side by side, is "
           "`docs/plan/roadmap.md`.")
i = at("**Picking up the work:**")
if ROADMAP not in lines[i]:
    lines[i] = lines[i] + ROADMAP

BULLET = "- **The rest of the build, planned for other builders (Dec 11).**"
P6 = (BULLET + " `docs/plan/roadmap.md` gives what is left, in order: which units can be built side "
      "by side, which phases can run on a second track, what kind of model each unit needs and what "
      "waits on a person. Each of the seven units of phase 6's waves 6 to 9 has a brief drafted ahead "
      "under `docs/plan/phase-6-orders-inventory-alerts/units/`, and its handoff says where wave 5's "
      "in-flight work is and how to finish it. Each brief was read cold by an agent that had not "
      "written it, as its builder will read it, and fixed where that reading found a gap. Phases 7 to "
      "10 and 12 are being checked against the code and given briefs the same way.")
ALL = (BULLET + " `docs/plan/roadmap.md` gives what is left, in order: which units can be built side "
       "by side, which phases can run on a second track, what kind of model each unit needs and what "
       "waits on a person. Every unit left in phase 6 and in phases 7 to 10 and 12 has a brief drafted "
       "ahead under its phase's plan folder (`docs/plan/phase-<n>-<name>/units/`), with a handoff for "
       "each phase. Each later phase's design was first checked against the code as built, and each "
       "brief was read cold by an agent that had not written it, as its builder will read it. Those "
       "designs still get their full review when each phase starts, and every brief is re-read against "
       "what has landed before it is sent.")
new = P6 if PART == 'p6' else ALL
hits = [k for k, l in enumerate(lines) if l.startswith(BULLET)]
if hits:
    assert len(hits) == 1, hits
    lines[hits[0]] = new
else:
    j = at("- **Tested by outside readings.**")
    lines[j + 1:j + 1] = [new]

out = '\n'.join(lines)
assert len(out) < 65536, len(out)
open(sys.argv[2], 'w', encoding='utf-8').write(out)
print(len(out), 'characters')

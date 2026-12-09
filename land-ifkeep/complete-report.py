"""Complete IF-keep's report at the landing.

The unit wrote its report as it went, up to "Found: ...". At the end the harness refused its write of
the whole file, so the rest (each step's card, its checks, its open questions, what other units will
meet and the design lines it found stale) came back in its final output only. This script appends that
output, unchanged but for the layout and the scratch paths, corrects the addendum row the verification
found wrong (F1), and writes the result. Usage: complete-report.py <report.md> <build-result.json> <out.md>
"""
import json, re, sys

src, result, out = sys.argv[1:4]
t = open(src, encoding='utf-8').read()
b = json.load(open(result, encoding='utf-8'))
SCRATCH = '<scratch>/p6/'


def once(text, old, new):
    assert text.count(old) == 1, (text.count(old), old[:80])
    return text.replace(old, new)


t = once(t, "Worktree `/home/user/sineobex/.claude/worktrees/p6-if-keep`, branch `p6/if-keep`, base\n"
            "e4b9c56c6d7cf6c3027dcad124001d6f0446a370. Backup pushes to `claude/p6-wip-if-keep`.\n\n"
            "(Written as the unit goes; the sections below fill in as each step lands.)\n",
         "Worktree `.claude/worktrees/p6-if-keep`, branch `p6/if-keep`, base\n"
         "e4b9c56c6d7cf6c3027dcad124001d6f0446a370. Backup pushes to `claude/p6-wip-if-keep`. Work folder\n"
         "`<work>/if-keep/`: the paths `probes/`, `cont/` and `audit/` below are in it.\n\n"
         "Status: done, at `035df99` (28 commits). The unit wrote the sections up to \"Found: a keyed row\n"
         "moved past what the list lays out\" as it went. At the end the harness refused its write of the\n"
         "whole file, so everything after \"The unit's final output\" below is what it returned instead:\n"
         "each step's card, its checks, its open questions, what other units will meet and the design lines\n"
         "it found stale. The coordinator wrote that part here at the landing, unchanged but for the layout\n"
         "and the scratch paths, and corrected the addendum row of step 1's table, which the verification\n"
         "found wrong (its F1).\n")

t = once(t, "| Addendum sheet: Add addendum pressed with nothing written (a frame drawn between press and refusal, as a phone draws one) | Add addendum | the **Addendum** field (the button turned busy and gave up the focus before the refusal came back) | 147 → 152 (gone) |",
         "| Addendum sheet: Add addendum pressed with nothing written (\"Write the addendum first.\" goes in above, two rows of the sheet's list) | Add addendum | the **Addendum** field (the button's row was built anew in its new place. Corrected at the landing: this row first said the button turned busy before the refusal came back, but the empty check refuses before its first wait, so no frame draws the button busy, as `7037c79` says) | 147 → 152 (gone) |")

parts = ["\n## The unit's final output\n",
         "Returned by the unit when it finished, at `035df99`; laid out here by the coordinator.\n"]
names = {'step-1': 'Step 1: shown at base', 'step-2': 'Step 2: every place a line or a row can go in above a Tab stop',
         'step-3': 'Step 3: the fix', 'step-4': 'Step 4: the check', 'step-5': 'Step 5: the cases',
         'step-6': "Step 6: Home's tiles"}
for c in b['cards']:
    parts.append(f"\n### {names[c['id']]} ({c['status']})\n")
    for k, label in (('summary', 'What was done'), ('tests', 'Tests'), ('bite', 'Bites'), ('departure', 'Departures')):
        parts.append(f"\n**{label}.** {c[k].strip()}\n")
checks = b['checks'].strip()
i = checks.find('**The report file**')
j = checks.find('**What other units will meet**')
assert 0 < i < j
parts.append("\n### Checks\n\n" + checks[:i].strip() + "\n")
parts.append("\n### What other units will meet\n\n" + checks[j + len('**What other units will meet**'):].strip() + "\n")
parts.append("\n### Open questions\n\n" + "\n".join(f"{n}. {q.strip()}" for n, q in enumerate(b['openQuestions'], 1)) + "\n")
parts.append("\n### Design lines found stale\n\nLine numbers are at the unit's base.\n\n"
             + "\n".join(f"- {s.strip()}" for s in b['staleDesignLines']) + "\n")
parts.append("""
## What the verification found (added at the landing)

The verification (`<work>/verify-ifkeep/verify.md`) judged steps 1 to 9 sound but for five findings.
F1 was this report's gaps, closed above, and its addendum row, corrected above. The fix round
IF-keep-fix takes the other four. F2: at 200% text a keyed control pushed past what its list lays out
keeps the focus, out of sight, with no ring and no TalkBack node. The verification showed this on Sign
in's Continue and the problem screen's Still has this?, and the tests skip the ring at 200% for it on
seven routes. F3: the Referrals sheet's Add referral form, left unkeyed, loses the focus on a second add
from the keyboard, and a sync that brings a referral in above it erases the Details being typed. F4:
the check's exemption covers every list in that file. F5: after a person's own status move from the
keyboard, the focus goes to Back. Four of the 200% skips that send the reader here have no probe of
their own above: Still has this? and Entered in error on the problem screen, the ID card's Make a new
card and Edit details' Keep street name. F2's fix removes those skips. Where the focus goes after a
person's own status move is F5's to settle.
""")
t = t.rstrip('\n') + '\n' + ''.join(parts)
t = t.replace(SCRATCH, '<work>/').replace('/home/user/sineobex/.claude/worktrees/', '.claude/worktrees/')
assert '/tmp/claude-0' not in t and '/home/user' not in t
open(out, 'w', encoding='utf-8').write(t)
print('complete-report:', len(t.splitlines()), 'lines')

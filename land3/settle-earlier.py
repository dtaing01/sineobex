#!/usr/bin/env python3
"""Writes the earlier bites files' re-run (land3.sh earlier, --changed-since the pushed head, at the
landing's code head) into the two docs scripts, in place of their last drafted passages. Refuses
when any entry that ran failed to bite: that wants a look first.

  python3 -I settle-earlier.py <scratch>"""
import re, sys

S = sys.argv[1]
O = f'{S}/p6/land3'
IFK = f'{S}/p6/docs-ifkeep.py'
F23 = f'{S}/p6/docs-i1b-fix23.py'


def result(name):
    text = open(f'{O}/earlier-{name}.out', encoding='utf-8').read()
    m = re.findall(r'^(\d+) bites run, (\d+) bite, (\d+) failed; (\d+) retired; (\d+) left out', text, re.M)
    if len(m) != 1 or not text.rstrip().endswith('exit 0'):
        sys.exit(f'{name}: no single summary line ending exit 0')
    run, bite, failed, _retired, _out = map(int, m[0])
    if failed or run != bite:
        sys.exit(f'{name}: {run} run, {bite} bite, {failed} failed: look at it first')
    return run


def edit(path, old, new):
    text = open(path, encoding='utf-8').read()
    if text.count(old) != 1:
        sys.exit(f'{path}: {text.count(old)} matches for {old[:80]!r}')
    open(path, 'w', encoding='utf-8').write(text.replace(old, new))


ring, i1a, i1b, i1bfix, kit = (result(f) for f in ('i0-held-and-if-ring', 'i1a', 'i1b', 'i1b-fix', 'kit'))
print('ran:', dict(ring=ring, i1a=i1a, i1b=i1b, i1b_fix=i1bfix, kit=kit))

# The ring file's row (docs-ifkeep.py), which also says IF-keep re-pointed two of its entries.
assert ring > 0
edit(IFK, "f\"⟦at `{E['RUN']}` ({DATE}), the run with --changed-since `{E['PUSHED']}`⟧ |\")",
     f"f\"at `{{E['RUN']}}` ({{DATE}}), the landing's code head, the {ring} whose files the landing \"\n"
     "       \"changed all bit |\")")

# The other earlier files' rows (docs-i1b-fix23.py).
rows = []
for row, n, old in (('`i1a.json`', i1a, "I1b changed none of their files |"),
                    ('`kit.json`', kit, "I1b changed none of their files |"),
                    ('`i1b.json`', i1b, "Each re-pointed or retired entry's `note` says why |"),
                    ('`i1b-fix.json`', i1bfix, "At `e6b6005` (Dec 9): all 67 bit |")):
    assert '"' not in old and '{' not in old
    stem = old[:-2]
    if n == 0 and stem == 'I1b changed none of their files':
        new = 'f"I1b changed none of their files, nor did the landing of {DATE} |"'
    elif n == 0:
        new = f'f"{stem}. The landing of {{DATE}} changed none of their files |"'
    else:
        new = (f"f\"{stem}. At `{{E['RUN']}}` ({{DATE}}), the landing's code head, the {n} whose files \"\n"
               "       \"the landing changed all bit |\"")
    rows.append(f"in_row(BITES_INDEX, '{row}', \"{old}\",\n       {new})")
edit(F23, "# ⟦the earlier files re-run with --changed-since the pushed head: each row whose files the rounds\n"
          "# changed⟧\n",
     "# The earlier files, re-run at the landing's code head with --changed-since the pushed head.\n"
     + '\n'.join(rows) + '\n')
print('settled')

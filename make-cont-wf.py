"""Make a continuation workflow from a unit's workflow: its first agent's prompt headed by the
continuation preamble (docs/plan/templates/continuation.md), its meta and label renamed.
  make-cont-wf.py <wf.js> <preamble.md> <prompt const> <old label> <new name> <out.js>"""
import json, re, sys
wf, pre, var, old_label, name, out = sys.argv[1:7]
s = open(wf, encoding='utf-8').read()
m = re.search(r'^const ' + re.escape(var) + r' = (".*")$', s, re.M)
assert m, f'no {var}'
prompt = json.loads(m.group(1))
preamble = open(pre, encoding='utf-8').read().rstrip('\n')
new = preamble + '\n\n' + prompt
s = s[:m.start(1)] + json.dumps(new, ensure_ascii=False) + s[m.end(1):]
# meta: a pure literal; rename it and say it continues
n_old = re.search(r"^  name: '([^']+)',$", s, re.M)
assert n_old, 'no meta name'
s = s.replace(n_old.group(0), f"  name: '{name}',", 1)
d = re.search(r"^  description: '(.*)',$", s, re.M)
assert d, 'no meta description'
s = s.replace(d.group(0), "  description: '" + d.group(1).replace("'", "’") + " (continued after a usage limit)',", 1)
lab = f"label: '{old_label}'"
assert s.count(lab) == 1, f'label {old_label} found {s.count(lab)} times'
s = s.replace(lab, f"label: '{old_label}-cont'")
open(out, 'w', encoding='utf-8').write(s)
print('wrote', out, len(s))

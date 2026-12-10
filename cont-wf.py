"""Make a continuation's workflow from the one that stopped: its build prompt becomes the new
preamble, a newline and the unit's brief (checked to be what the old prompt held after any old
preamble); its meta name, description and the build agent's label are replaced. Nothing else changes.

python3 -I cont-wf.py <old wf.js> <VAR> <preamble.md> <brief.md> <old preamble.md or -> <name> <description> <old label> <new label> <out>
"""
import json, re, sys

old, var, pre, brief, oldpre, name, desc, oldlabel, newlabel, out = sys.argv[1:]
src = open(old, encoding='utf-8').read()
m = re.search(r'^const %s = (".*")$' % re.escape(var), src, re.M)
if not m:
    sys.exit(f'no one-line string {var} in {old}')
prompt = json.loads(m.group(1))
brief_text = open(brief, encoding='utf-8').read()
if oldpre != '-':
    op = open(oldpre, encoding='utf-8').read()
    if not prompt.startswith(op):
        sys.exit('the old prompt does not start with the old preamble')
    prompt = prompt[len(op):]
    if not prompt.startswith('\n'):
        sys.exit('no newline after the old preamble')
    prompt = prompt[1:]
if prompt != brief_text:
    sys.exit('the old prompt (less its preamble) is not the brief')
new_prompt = open(pre, encoding='utf-8').read() + '\n' + brief_text
src = src[:m.start(1)] + json.dumps(new_prompt, ensure_ascii=False) + src[m.end(1):]

def one(pattern, repl):
    global src
    found = re.findall(pattern, src, re.M)
    if len(found) != 1:
        sys.exit(f'expected one match of {pattern!r}, found {len(found)}')
    src = re.sub(pattern, lambda _: repl, src, count=1, flags=re.M)

if "'" in name or "'" in desc or '\\' in desc:
    sys.exit('a quote or backslash in the name or description')
one(r"^  name: '[^']*',$", f"  name: '{name}',")
one(r"^  description: '[^']*',$", f"  description: '{desc}',")
if src.count(f"label: '{oldlabel}'") != 1:
    sys.exit(f'expected one label {oldlabel}')
src = src.replace(f"label: '{oldlabel}'", f"label: '{newlabel}'")
open(out, 'w', encoding='utf-8').write(src)
print(f'wrote {out}: {var} {len(new_prompt)} chars')

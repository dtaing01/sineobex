#!/usr/bin/env python3
"""Reads local CI's log into the counts the PR description names.

usage: ci-counts.py <ci-full.log> <head> > counts.json
The unit tests (contract, tools, forms, presets, portal) run under pnpm's silent reporter, so the log
has no count of them: they are taken from counts-p6b.json, and the script refuses if any of those
packages changed since its head (pass --unit-changed-ok only after counting them anew)."""
import json, os, re, subprocess, sys

log, head = sys.argv[1:3]
text = re.sub(r'\x1b\[[0-9;]*m', '', open(log, encoding='utf-8', errors='replace').read())
assert 'All local CI checks passed.' in text, 'the log does not end in a pass'
tests = [int(n) for n in re.findall(r'^\s+Tests\s+(\d+) passed \(\d+\)$', text, re.M)]
assert len(tests) == 2, tests
db, api = tests
flutter_part = text.split('\n== Flutter\n', 1)[1]
alls = [int(n) for n in re.findall(r'^\d\d:\d\d \+(\d+)(?: ~\d+)?: All tests passed!$', flutter_part, re.M)]
assert len(alls) >= 2, alls
flutter, live = alls[0], sum(alls[1:])
e2e = sum(int(n) for n in re.findall(r'^\s+(\d+) passed \([\d.]+m\)$', text, re.M))
here = os.path.dirname(os.path.abspath(__file__))
before = json.load(open(os.path.join(here, 'counts-p6b.json')))
repo = '/home/user/sineobex'
changed = subprocess.run(['git', '-C', repo, 'diff', '--name-only', before['head'], head, '--', 'packages/contract',
                          'tools', 'packages/forms', 'packages/presets', 'apps/portal'],
                         capture_output=True, text=True, check=True).stdout.split()
if changed and '--unit-changed-ok' not in sys.argv:
    sys.exit(f'unit-tested packages changed since {before["head"]}: {changed[:5]}... count them anew')
f = lambda n: f'{n:,}'
out = {'head': head[:7], 'db': f(db), 'api': f(api), 'contract': before['contract'], 'forms': before['forms'],
       'presets': before['presets'], 'flutter': f(flutter), 'live': f(live), 'portal': before['portal'],
       'e2e': f(e2e), 'tools': before['tools']}
print(json.dumps(out))

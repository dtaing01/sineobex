#!/usr/bin/env python3
"""Review A's own bites: each entry takes one rule out of a migration (old must occur once), runs
the named DB test in the worktree, records whether it failed on an assertion, and restores the file.
Usage: bite.py <bites.json> <out.txt>"""
import json, subprocess, sys, re, os
WT = '/home/user/sineobex/.claude/worktrees/p6-i1a-rev-a'
env = dict(os.environ, PATH='/opt/flutter/bin:/opt/bin:' + os.environ['PATH'],
           TEST_ADMIN_DATABASE_URL='postgres://postgres:postgres@localhost:5432/postgres')
bites = json.load(open(sys.argv[1]))
out = open(sys.argv[2], 'a')
for b in bites:
    path = os.path.join(WT, b['file'])
    s = open(path).read()
    n = s.count(b['old'])
    if n != 1:
        out.write(f"{b['id']} | SKIPPED: old found {n} times\n"); out.flush(); continue
    open(path, 'w').write(s.replace(b['old'], b['new']))
    try:
        results = []
        for t in b['tests']:
            cmd = ['nice', '-n', '10', 'npx', 'vitest', 'run', t['file']]
            if t.get('name'): cmd += ['-t', t['name']]
            r = subprocess.run(cmd, cwd=os.path.join(WT, 'db'), env=env, capture_output=True, text=True, timeout=900)
            log = r.stdout + r.stderr
            tally = next((l.strip() for l in log.splitlines() if re.match(r'^\s+Tests\s', l)), '?')
            why = ' '.join(l.strip() for l in log.splitlines() if re.search(r'AssertionError|Error:', l))[:260]
            results.append(f"{t['file']}::{t.get('name','')} exit {r.returncode} [{tally}] {why}")
        out.write(f"{b['id']} | " + ' || '.join(results) + "\n"); out.flush()
    finally:
        subprocess.run(['git', '-C', WT, 'checkout', '-q', '--', b['file']])

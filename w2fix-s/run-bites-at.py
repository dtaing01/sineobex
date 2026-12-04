#!/usr/bin/env python3
"""Runs bites from bites.json against the worktree: take the rule out, run its tests, expect each to
fail on an assertion, restore, and check the tree is clean. Usage: run-bites.py [id ...]"""
import json, os, subprocess, sys

ROOT = os.environ.get('BITES_ROOT', '/home/user/sineobex/.claude/worktrees/p6-w2fix-s')
HERE = os.path.dirname(os.path.abspath(__file__))
LOGS = os.environ.get('BITES_LOGS', os.path.join(HERE, 'bites'))
env = dict(os.environ)
env['PATH'] = '/opt/flutter/bin:/opt/bin:' + env.get('PATH', '')
env['TEST_ADMIN_DATABASE_URL'] = 'postgres://postgres:postgres@localhost:5432/postgres'

bites = json.load(open(os.path.join(HERE, 'bites.json')))
wanted = set(sys.argv[1:])
results = []
for b in bites:
    if wanted and b['id'] not in wanted:
        continue
    path = os.path.join(ROOT, b['file'])
    src = open(path).read()
    n = src.count(b['old'])
    if n != 1:
        results.append((b['id'], f'old found {n} times'))
        continue
    open(path, 'w').write(src.replace(b['old'], b['new']))
    verdicts = []
    try:
        for i, t in enumerate(b['tests']):
            if t['runner'] == 'vitest':
                cmd = ['pnpm', '-s', 'vitest', 'run', t['file']] + (['-t', t['name']] if t.get('name') else [])
                cwd = os.path.join(ROOT, 'services/api')
            else:
                cmd = ['flutter', 'test', t['file']] + (['--plain-name', t['name']] if t.get('name') else [])
                cwd = os.path.join(ROOT, 'apps/mobile')
            p = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, timeout=1500)
            out = p.stdout + p.stderr
            log = os.path.join(LOGS, f"{b['id']}.{i}.log")
            open(log, 'w').write(out)
            if t['runner'] == 'vitest':
                ran = 'Tests ' in out and (' failed' in out)
                assertion = 'AssertionError' in out
                loadfail = 'Transform failed' in out or 'SyntaxError' in out or 'Failed to load' in out
                skipped_all = 'no tests' in out.lower()
            else:
                ran = 'Some tests failed' in out
                assertion = 'Expected:' in out or 'TestFailure' in out
                loadfail = 'Compilation failed' in out or 'Failed to load' in out or "Error: " in out and 'compil' in out.lower()
                skipped_all = 'No tests ran' in out or 'No tests match' in out
            ok = p.returncode != 0 and ran and assertion and not loadfail and not skipped_all
            verdicts.append(('bites' if ok else 'DOES NOT BITE', t['file'], t.get('name'), p.returncode, log))
    finally:
        open(path, 'w').write(src)
    clean = subprocess.run(['git', 'diff', '--quiet'], cwd=ROOT).returncode == 0
    results.append((b['id'], verdicts, 'clean' if clean else 'TREE DIRTY'))
for r in results:
    print(json.dumps(r))

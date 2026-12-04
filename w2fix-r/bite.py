#!/usr/bin/env python3
"""Runs bites from bites.json: applies each mutation, runs its tests, expects each to fail on an
assertion (not a compile or load error), restores the file and checks the tree is clean."""
import json, os, subprocess, sys

ROOT = '/home/user/sineobex/.claude/worktrees/p6-w2fix-r'
MOBILE = os.path.join(ROOT, 'apps/mobile')
HERE = os.path.dirname(os.path.abspath(__file__))
BITES = os.path.join(HERE, 'bites.json')
LOGS = os.path.join(HERE, 'bites')
ENV = dict(os.environ, PATH='/opt/flutter/bin:/opt/bin:' + os.environ['PATH'])

def clean():
    return subprocess.run(['git', '-C', ROOT, 'diff', '--quiet']).returncode == 0

def run(bite):
    path = os.path.join(ROOT, bite['file'])
    src = open(path).read()
    n = src.count(bite['old'])
    if n != 1:
        return f"{bite['id']}: old text found {n} times"
    if not clean():
        return f"{bite['id']}: tree not clean before"
    open(path, 'w').write(src.replace(bite['old'], bite['new']))
    out = []
    try:
        for i, t in enumerate(bite['tests']):
            log = os.path.join(LOGS, f"{bite['id']}-{i}.log")
            with open(log, 'w') as f:
                rc = subprocess.run(['flutter', 'test', t['file'], '--plain-name', t['name']], cwd=MOBILE,
                                    stdout=f, stderr=subprocess.STDOUT, env=ENV, timeout=1200).returncode
            text = open(log).read()
            ran = '+0 -1' in text or ' -1:' in text
            assertion = 'TestFailure' in text or 'Expected:' in text
            broken = 'Failed to load' in text or 'Compilation failed' in text or "Error: " in text and 'TestFailure' not in text
            verdict = 'BITES' if rc != 0 and assertion and not broken else 'NO BITE'
            out.append(f"{bite['id']}: [{verdict}] exit {rc} assertion {assertion} broken {broken} ran {ran} :: {t['name']}")
    finally:
        open(path, 'w').write(src)
    out.append(f"{bite['id']}: restored, tree clean {clean()}")
    return '\n'.join(out)

if __name__ == '__main__':
    bites = json.load(open(BITES))
    ids = sys.argv[1:]
    for b in bites:
        if not ids or b['id'] in ids:
            print(run(b), flush=True)

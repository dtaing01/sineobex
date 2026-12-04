#!/usr/bin/env python3
"""Apply one mutation, run the named tests, record the failures, restore the file.

usage: bite.py <name> <file> <old> <new> <test-file>[::<plain-name>] ...
"""
import os, re, subprocess, sys

root = '/home/user/sineobex/.claude/worktrees/p6-i0-held'
mobile = os.path.join(root, 'apps/mobile')
logs = '<scratch>/p6/i0-held/bites'
name, rel, old, new, *tests = sys.argv[1:]
path = os.path.join(root, rel)
src = open(path).read()
if src.count(old) != 1:
    sys.exit(f'{name}: the old text occurs {src.count(old)} times')
open(path, 'w').write(src.replace(old, new, 1))
env = dict(os.environ, PATH='/opt/flutter/bin:/opt/bin:' + os.environ['PATH'])
try:
    for i, t in enumerate(tests):
        file, _, plain = t.partition('::')
        cmd = ['flutter', 'test', file] + (['--plain-name', plain] if plain else [])
        out = subprocess.run(cmd, cwd=mobile, env=env, capture_output=True, text=True)
        log = os.path.join(logs, f'{name}-{i}.log')
        open(log, 'w').write(out.stdout + out.stderr)
        text = out.stdout + out.stderr
        print(f'== {name} [{t}] exit {out.returncode}', (re.findall(r'\d\d:\d\d \+\d+(?: ~\d+)?(?: -\d+)?: (?:All tests passed!|Some tests failed\.)', text) or ['(no summary)'])[-1])
        if 'Compilation failed' in text or 'Failed to load' in text:
            print('   LOAD ERROR (not an assertion)')
        # Each failing test, and the first lines of its error.
        lines = text.splitlines()
        for j, line in enumerate(lines):
            m = re.match(r'\d\d:\d\d \+\d+(?: ~\d+)? -\d+: (.*) \[E\]$', line)
            if not m:
                continue
            print('   FAILED:', m.group(1).removeprefix(file + ': ').removeprefix(plain + ' ') if plain else m.group(1))
            shown, where = 0, None
            for k in lines[j + 1:j + 40]:
                if re.match(r'\d\d:\d\d \+', k):
                    break
                w = re.match(r'\s*(test/\S+\.dart \d+:\d+)', k)
                if w and where is None:
                    where = w.group(1)
                if k.strip() and not k.strip().startswith(('package:', 'test/', 'dart:')) and shown < 4:
                    print('      ' + k.strip())
                    shown += 1
            print('      at', where)
finally:
    open(path, 'w').write(src)
    clean = subprocess.run(['git', 'diff', '--quiet'], cwd=root).returncode
    print(f'   restored; git diff --quiet exit {clean}')

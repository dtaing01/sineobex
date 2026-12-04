#!/usr/bin/env python3
"""Re-runs a unit's bites from its bites.json on a worktree the coordinator owns: takes each rule
out, runs the tests that hold it, records the first failure, and puts the rule back.

usage: run-bites.py <bites.json> <worktree> <out-dir> [id ...]   (no ids: all of them)

bites.json items: {"id", "file" (from the repository root), "old", "new",
                   "tests": [{"runner": "flutter"|"vitest", "file", "name"?, "cwd"?}]}
A test's "cwd" is its package's directory from the repository root (db, packages/presets, ...);
without one, flutter runs in apps/mobile and vitest in services/api.
"""
import json, os, re, subprocess, sys

COMPILE = re.compile(
    r'Compilation failed|Failed to load|^\S+\.dart:\d+:\d+: Error:|Transform failed|SyntaxError|'
    r'Failed to load url|Cannot find module|is not defined',
    re.M,
)


def first_failure(log):
    lines = log.splitlines()
    for i, line in enumerate(lines):
        s = line.strip()
        if s.startswith('Expected:') or s.startswith('- Expected') or s.startswith('AssertionError'):
            return ' | '.join(l.strip() for l in lines[i:i + 6] if l.strip())[:600]
        if re.search(r'pumpAndSettle timed out|StateError|Bad state|TestFailure|SqliteException|'
                     r'expected .* to (?:be|equal|deep|match|have|include|contain)', s):
            return s[:500]
    return '(no failure line found)'


def counts(runner, log):
    if runner == 'flutter':
        found = re.findall(r'\+\d+(?: ~\d+)?(?: -\d+)?: (?:Some tests failed\.|All tests passed!|No tests ran\.)', log)
        if 'No tests ran' in log or 'No tests match' in log:
            return 'NO TESTS RAN'
        return found[-1] if found else '?'
    m = re.findall(r'Tests\s+([^\n]+)', log)
    return m[-1].strip() if m else '?'


def ran_none(runner, log):
    if runner == 'flutter':
        return 'No tests ran' in log or 'No tests match' in log
    m = re.findall(r'Tests\s+([^\n]+)', log)
    return not m or not re.search(r'\d+ (?:passed|failed)', m[-1])


def main():
    # Retired on Dec 3: it counted any failing exit as a bite, so a run where Postgres refused every
    # connection read as bites (the I1a fix round's question 5). run-bites2.mjs counts a bite only
    # when every test that failed failed on an assertion.
    sys.exit('run-bites.py is retired: use node run-bites2.mjs <bites.json> <worktree> [id...]')
    bites_path, root, out, *only = sys.argv[1:]
    only = set(only)
    os.makedirs(os.path.join(out, 'logs'), exist_ok=True)
    bites = json.load(open(bites_path, encoding='utf-8'))
    env = dict(os.environ, PATH='/opt/flutter/bin:/opt/bin:' + os.environ['PATH'],
               TEST_ADMIN_DATABASE_URL='postgres://postgres:postgres@localhost:5432/postgres')
    res = open(os.path.join(out, 'results.md'), 'a', encoding='utf-8')
    for b in bites:
        if only and b['id'] not in only:
            continue
        path = os.path.join(root, b['file'])
        original = open(path, encoding='utf-8').read()
        n = original.count(b['old'])
        if n != 1:
            res.write(f"- **{b['id']}**: NOT APPLIED ({b['file']}: {n} matches)\n")
            res.flush()
            print(b['id'], 'NOT APPLIED', n, flush=True)
            continue
        verdicts = []
        try:
            open(path, 'w', encoding='utf-8').write(original.replace(b['old'], b['new']))
            for k, t in enumerate(b['tests']):
                runner, name = t['runner'], t.get('name')
                if runner == 'flutter':
                    cwd = os.path.join(root, t.get('cwd', 'apps/mobile'))
                    cmd = ['nice', '-n', '10', 'flutter', 'test', t['file']] + (['--plain-name', name] if name else [])
                else:
                    cwd = os.path.join(root, t.get('cwd', 'services/api'))
                    cmd = ['nice', '-n', '10', 'npx', 'vitest', 'run', t['file']] + (['-t', name] if name else [])
                try:
                    p = subprocess.run(cmd, cwd=cwd, env=env, capture_output=True, text=True, timeout=2400)
                    log, code = p.stdout + p.stderr, p.returncode
                except subprocess.TimeoutExpired:
                    log, code = 'TIMEOUT', 'timeout'
                open(os.path.join(out, 'logs', f"{b['id']}-{k}.log"), 'w', encoding='utf-8').write(log)
                if code == 0:
                    v = 'NO TESTS RAN' if ran_none(runner, log) else 'DOES NOT BITE'
                elif COMPILE.search(log):
                    v = 'LOAD ERROR'
                else:
                    v = 'BITES'
                label = f'`{t["file"]}`' + (f' “{name}”' if name else '')
                verdicts.append(f'{v} on {label} (exit {code}; {counts(runner, log)}): '
                                f'{first_failure(log) if code != 0 else ""}')
        finally:
            open(path, 'w', encoding='utf-8').write(original)
        clean = subprocess.run(['git', 'diff', '--quiet'], cwd=root).returncode
        res.write(f"- **{b['id']}** ({b['file']}; tree clean after: {clean == 0}):\n" + ''.join(f'  - {v}\n' for v in verdicts))
        res.flush()
        print(b['id'], [v.split(' on ')[0] for v in verdicts], 'clean' if clean == 0 else 'DIRTY', flush=True)
        if clean != 0:
            sys.exit('the tree is not clean: stopping')


if __name__ == '__main__':
    main()

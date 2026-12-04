#!/usr/bin/env python3
"""Takes a rule out, runs the cases that hold it, and puts it back.

Usage: bite.py <bites.json> [name ...]. Each bite: {"name", "file", "old", "new", "test", "pattern"}:
`old` must occur once in `file` (repository-relative); `test` is the test file under services/api;
`pattern` the -t filter. A bite counts when vitest fails on an assertion (not a load or type error).
The file is restored with git checkout and the tree checked clean (git diff --quiet) after each.
"""
import json, os, re, subprocess, sys

ROOT = '<scratch>/bite-wt'
OUT = '<scratch>/p6/land-bites'
env = dict(os.environ, PATH='/opt/flutter/bin:/opt/bin:' + os.environ['PATH'],
           TEST_ADMIN_DATABASE_URL='postgres://postgres:postgres@localhost:5432/postgres')

bites = json.load(open(sys.argv[1]))
only = set(sys.argv[2:])
assert subprocess.run(['git', '-C', ROOT, 'diff', '--quiet']).returncode == 0, 'tree not clean'
results = []
for b in bites:
    if only and b['name'] not in only:
        continue
    path = os.path.join(ROOT, b['file'])
    src = open(path).read()
    edits = b.get('edits') or [[b['old'], b['new']]]
    bad = [old for old, _ in edits if src.count(old) != 1]
    if bad:
        results.append((b['name'], 'NOT APPLIED', f'not once: {bad[0][:80]}'))
        print(b['name'], 'NOT APPLIED', bad[0][:80], flush=True)
        continue
    for old, new in edits:
        src = src.replace(old, new)
    open(path, 'w').write(src)
    try:
        r = subprocess.run(['npx', 'vitest', 'run', b['test'], '-t', b['pattern']],
                           cwd=os.path.join(ROOT, 'services/api'), env=env, capture_output=True, text=True,
                           timeout=600)
        out = r.stdout + r.stderr
        log = os.path.join(OUT, re.sub(r'[^a-z0-9]+', '-', b['name'].lower()) + '.log')
        open(log, 'w').write(out)
        assertion = 'AssertionError' in out
        failed = re.search(r'Tests\s+(\d+) failed', out)
        first = next((l.strip() for l in out.splitlines() if l.strip().startswith(('AssertionError', 'TypeError', 'Error:'))), '')
        verdict = 'BITES' if r.returncode != 0 and assertion else ('NO BITE' if r.returncode == 0 else 'FAILS OTHERWISE')
        results.append((b['name'], verdict, (failed.group(1) + ' failed; ' if failed else '') + first))
        print(b['name'], verdict, results[-1][2][:200], flush=True)
    finally:
        subprocess.run(['git', '-C', ROOT, 'checkout', '--', b['file']], check=True)
        assert subprocess.run(['git', '-C', ROOT, 'diff', '--quiet']).returncode == 0, 'not restored'
print('---')
for name, verdict, why in results:
    print(f'{verdict:16} {name}: {why[:220]}')

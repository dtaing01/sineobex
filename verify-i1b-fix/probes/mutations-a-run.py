# Review A's mutation runner (mut/run.py), pointed at the verification worktree. Each mutation is
# applied, its test files run one at a time under nice, the file restored. A mutation is bitten when
# a test fails on an assertion; the failing test names are kept.
import json, subprocess, sys, os, re
W = sys.argv[3] if len(sys.argv) > 3 else '/home/user/sineobex/.claude/worktrees/p6-i1b-ver'
OUT = os.path.dirname(os.path.abspath(__file__))
name = sys.argv[1] if len(sys.argv) > 1 else 'mutations.json'
muts = json.load(open(os.path.join(OUT, name)))
only = set(sys.argv[2].split(',')) if len(sys.argv) > 2 and sys.argv[2] else None
env = dict(os.environ, PATH='/opt/flutter/bin:/opt/bin:' + os.environ['PATH'], TEST_ADMIN_DATABASE_URL='postgres://postgres:postgres@localhost:5432/postgres')
results = []
for m in muts:
    if only and m['id'] not in only: continue
    path = os.path.join(W, m['file'])
    src = open(path).read()
    n = src.count(m['old'])
    if n != 1:
        results.append((m['id'], f'old text found {n} times')); print(m['id'], 'SKIP', n, flush=True); continue
    open(path, 'w').write(src.replace(m['old'], m['new']))
    verdicts = []
    try:
        for f, tname in m['tests']:
            cmd = ['nice', '-n', '10', 'npx', 'vitest', 'run', f] + (['-t', tname] if tname else [])
            p = subprocess.run(cmd, cwd=os.path.join(W, 'services/api'), env=env, capture_output=True, text=True, timeout=1500)
            out = p.stdout + p.stderr
            log = os.path.join(OUT, f"{m['id']}--{os.path.basename(f)}.log")
            open(log, 'w').write(out)
            failed = re.findall(r'(?m)^ FAIL\s+(.*)$', out)
            summary = re.findall(r'Tests\s+(.*)', out)
            assertion = 'AssertionError' in out
            verdicts.append((f, p.returncode, summary[-1] if summary else '?', assertion, failed))
    finally:
        open(path, 'w').write(src)
    bitten = any(rc != 0 and a for _, rc, _, a, _ in verdicts)
    results.append((m['id'], 'BITTEN' if bitten else 'NOT BITTEN', verdicts))
    print(m['id'], 'BITTEN' if bitten else 'NOT BITTEN', json.dumps(verdicts), flush=True)
json.dump(results, open(os.path.join(OUT, 'results-' + name), 'w'), indent=1)

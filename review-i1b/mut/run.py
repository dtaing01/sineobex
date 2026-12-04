import json, subprocess, sys, os, re
W = '/home/user/sineobex/.claude/worktrees/p6-i1b-rev-a'
OUT = os.path.dirname(os.path.abspath(__file__))
muts = json.load(open(os.path.join(OUT, sys.argv[1] if len(sys.argv) > 1 else 'mutations.json')))
only = set(sys.argv[2].split(',')) if len(sys.argv) > 2 else None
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
        for f, name in m['tests']:
            cmd = ['nice', '-n', '10', 'npx', 'vitest', 'run', f] + (['-t', name] if name else [])
            p = subprocess.run(cmd, cwd=os.path.join(W, 'services/api'), env=env, capture_output=True, text=True, timeout=900)
            out = p.stdout + p.stderr
            log = os.path.join(OUT, f"{m['id']}--{os.path.basename(f)}.log")
            open(log, 'w').write(out)
            failed = re.findall(r'(?m)^\s*(?:×|FAIL)\s+(.*)$', out)
            summary = re.findall(r'Tests\s+(.*)', out)
            assertion = 'AssertionError' in out
            verdicts.append((f, p.returncode, summary[-1] if summary else '?', assertion))
    finally:
        subprocess.run(['git', '-C', W, 'checkout', '--', m['file']])
    bitten = any(rc != 0 for _, rc, _, _ in verdicts)
    results.append((m['id'], 'BITTEN' if bitten else 'NOT BITTEN', verdicts))
    print(m['id'], 'BITTEN' if bitten else 'NOT BITTEN', verdicts, flush=True)
json.dump(results, open(os.path.join(OUT, 'results-' + (sys.argv[1] if len(sys.argv) > 1 else 'mutations.json')), 'w'), indent=1)

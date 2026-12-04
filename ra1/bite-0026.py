#!/usr/bin/env python3
"""Takes each `<alias>.team_id = v_team and ` out of 0026 in turn, runs the 0026 DB test, restores."""
import os, re, subprocess, sys
L = sys.argv[1]
mig = os.path.join(L, 'db/migrations/0026_patient_of_change_team.sql')
orig = open(mig, encoding='utf-8').read()
pat = re.compile(r'\b\w+\.team_id = v_team and ')
hits = list(pat.finditer(orig))
print(len(hits), 'conditions')
env = dict(os.environ, TEST_ADMIN_DATABASE_URL='postgres://postgres:postgres@localhost:5432/postgres')
results = []
try:
    for k, m in enumerate(hits):
        line = orig.count('\n', 0, m.start()) + 1
        open(mig, 'w', encoding='utf-8').write(orig[:m.start()] + orig[m.end():])
        r = subprocess.run(['npx', 'vitest', 'run', 'test/patient-of-change-team.test.ts'], cwd=os.path.join(L, 'db'),
                           env=env, capture_output=True, text=True, timeout=300)
        out = r.stdout + r.stderr
        failed = re.findall(r'×\s+(.*?)\s+\d+ms', out)
        assertion = 'AssertionError' in out
        results.append((line, m.group(0).strip(), r.returncode, assertion, failed))
        print(f'line {line}: {m.group(0).strip()!r} exit={r.returncode} assertion={assertion} failed={failed}', flush=True)
finally:
    open(mig, 'w', encoding='utf-8').write(orig)
bit = sum(1 for _, _, rc, a, _ in results if rc != 0 and a)
print(f'{bit}/{len(results)} bite')

#!/usr/bin/env python3
import os, re, subprocess, sys
L = sys.argv[1]
f = os.path.join(L, 'services/api/src/sync/apply.ts')
orig = open(f, encoding='utf-8').read()
bites = {
  'conflictOf call reads every team': ('teamReceipt(tx, actor.teamId, c.conflictOf)', 'findReceipt(tx, c.conflictOf)'),
  'follows call reads every team': ('teamReceipt(tx, actor.teamId, c.follows)', 'findReceipt(tx, c.follows)'),
  'teamReceipt names no team': ('where team_id = ${teamId} and change_id = ${changeId}', 'where change_id = ${changeId}'),
}
env = dict(os.environ, TEST_ADMIN_DATABASE_URL='postgres://postgres:postgres@localhost:5432/postgres')
try:
    for name, (old, new) in bites.items():
        assert orig.count(old) == 1, old
        open(f, 'w', encoding='utf-8').write(orig.replace(old, new))
        r = subprocess.run(['npx', 'vitest', 'run', 'test/sync.test.ts', '-t', 'a receipt another change names'],
                           cwd=os.path.join(L, 'services/api'), env=env, capture_output=True, text=True, timeout=600)
        out = r.stdout + r.stderr
        print(f'{name}: exit={r.returncode} assertion={"AssertionError" in out}')
        for line in re.findall(r'[✓×] .*', out): print('   ', line)
finally:
    open(f, 'w', encoding='utf-8').write(orig)

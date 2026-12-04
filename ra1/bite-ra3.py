#!/usr/bin/env python3
import os, re, subprocess, sys
L = sys.argv[1]
f = os.path.join(L, 'services/api/src/sync/records.ts')
orig = open(f, encoding='utf-8').read()
old_r = """         where team_id = ${teamId} and entity = 'note_signoff' and op = 'create'
           and record_id = ${v.signoffId} and status = 'rejected')"""
old_p = """         where team_id = ${teamId} and entity = 'note_signoff' and op = 'create'
           and record_id = ${v.signoffId} and status = 'pending')"""
bites = {
  'rejected held create (records.ts ~640) names no team': (old_r, old_r.replace('team_id = ${teamId} and ', '')),
  'pending held create (records.ts ~644) names no team': (old_p, old_p.replace('team_id = ${teamId} and ', '')),
}
env = dict(os.environ, TEST_ADMIN_DATABASE_URL='postgres://postgres:postgres@localhost:5432/postgres')
try:
    for name, (old, new) in bites.items():
        assert orig.count(old) == 1, old
        open(f, 'w', encoding='utf-8').write(orig.replace(old, new))
        r = subprocess.run(['npx', 'vitest', 'run', 'test/sync.test.ts', '-t', 'held sign-off|a sign-off our reviewer rejected'],
                           cwd=os.path.join(L, 'services/api'), env=env, capture_output=True, text=True, timeout=600)
        out = r.stdout + r.stderr
        print(f'{name}: exit={r.returncode} assertion={"AssertionError" in out}')
        for line in re.findall(r'[✓×] .*', out): print('   ', line)
        m = re.search(r'Tests .*', out); print('   ', m.group(0) if m else '')
finally:
    open(f, 'w', encoding='utf-8').write(orig)

# Mutation runner for review B's item 5: apply one exact replacement to the worktree's fake_server.dart,
# run the given test files one at a time, record which cases fail and how, restore the original.
import json, os, re, subprocess, sys
S = '<scratch>/p6/review-i1b'
W = '/home/user/sineobex/.claude/worktrees/p6-i1b-rev-b'
F = W + '/apps/mobile/test/sync/fake_server.dart'
ORIG = open(S + '/b-work/fake_server.orig.dart').read()
env = dict(os.environ, PATH='/opt/flutter/bin:/opt/bin:' + os.environ['PATH'])
muts = json.load(open(sys.argv[1]))
files = sys.argv[2:] or ['test/sync/fake_parity_test.dart']
out = []
assert open(F).read() == ORIG, 'worktree file differs from the saved original'
try:
    for m in muts:
        n = ORIG.count(m['old'])
        if n != 1:
            out.append({'id': m['id'], 'error': f'old occurs {n} times'}); print(m['id'], 'old occurs', n); continue
        open(F, 'w').write(ORIG.replace(m['old'], m['new']))
        res = {'id': m['id'], 'files': {}}
        for tf in files:
            p = subprocess.run(['nice', '-n', '10', 'flutter', 'test', tf, '-r', 'expanded'], cwd=W + '/apps/mobile',
                               env=env, capture_output=True, text=True, timeout=900)
            log = p.stdout + p.stderr
            name = m['id'] + '--' + os.path.basename(tf) + '.log'
            open(S + '/b-work/mut-b/' + name, 'w').write(log)
            failed = sorted(set(re.sub(r'^\d\d:\d\d \+\d+(?: ~\d+)? -\d+: ', '', l)[:-4]
                                for l in log.splitlines() if l.endswith(' [E]')))
            compile_err = 'Error: ' in log and 'Compilation failed' in log or "Failed to load" in log
            res['files'][tf] = {'rc': p.returncode, 'failed': failed, 'expected': log.count('Expected:'),
                                'compile': compile_err, 'nullcheck': log.count('Null check operator')}
            print(m['id'], tf, 'rc', p.returncode, 'failed', len(failed), 'Expected:', log.count('Expected:'),
                  'compile' if compile_err else '', flush=True)
            for f_ in failed[:6]: print('   x', f_[:150], flush=True)
        out.append(res)
finally:
    open(F, 'w').write(ORIG)
json.dump(out, open(sys.argv[1].replace('.json', '.result.json'), 'w'), indent=1)
assert open(F).read() == ORIG
print('restored')

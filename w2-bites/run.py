#!/usr/bin/env python3
"""Wave 2's bites, re-run by the coordinator on the merged head (477e289) in the bite worktree:
I0-held's fifteen (written here from its report's table, not copied from its script), IF-ring's
twenty-three (its own list, read from its script), and extras of the coordinator's own. Each takes
one rule out, runs the tests that hold it, records the first failure, and puts the rule back.

usage: run.py [id ...]   (no ids: all of them)
"""
import os, re, runpy, subprocess, sys

S = '<scratch>'
ROOT = f'{S}/bite-wt'
MOBILE = f'{ROOT}/apps/mobile'
OUT = f'{S}/p6/w2-bites'
LOGS = f'{OUT}/logs'

ENGINE = 'lib/sync/sync_engine.dart'
STORE = 'lib/sync/local_store.dart'
DB = 'lib/sync/local_db.dart'
CONTROLLER = 'lib/sync/sync_controller.dart'
SCREEN = 'lib/features/sync/needs_attention_screen.dart'
SCEN = 'test/sync/sync_scenarios_test.dart'
GROUP = (SCEN, 'a change whose answers keep naming another hash')
CTRL = ('test/sync/sync_controller_test.dart', 'a change whose answers keep naming another hash backs off alone')
V5 = ('test/sync/local_db_test.dart', 'a change’s own backoff (v5)')
WIDGET = ('test/features/encounters/needs_attention_fault_test.dart', None)

HELD = [
    ('h-b1-engine-backoff', ENGINE, '    if (unanswered > 0) return _fail(done);',
     '    if (unanswered > 0 || otherHash > 0) return _fail(done);', [CTRL, GROUP]),
    ('h-b2-row-end', ENGINE, '      if (e.otherHash > 0 || e.retryAt != null) store.otherHashEnded(e);\n', '', [GROUP]),
    ('h-b3-early-every-batch', ENGINE,
     '      final outcome = await _once(force: force || i > 0, early: force && i == 0);',
     '      final outcome = await _once(force: force || i > 0, early: force);', [GROUP]),
    ('h-b3b-report-carries', ENGINE, '      final report = await _once(force: true, early: false);',
     '      final report = await _once(force: true, early: true);', [GROUP]),
    ('h-b4-clock-guard', STORE,
     '    return retry != null && now.isBefore(retry) && (last == null || !now.isBefore(last));',
     '    return retry != null && now.isBefore(retry);', [GROUP]),
    ('h-b5-stuck-create-releases', STORE, "        if (e.op == 'create') e.recordId: e.seq,",
     "        if (e.op == 'create' && e.otherHash == 0) e.recordId: e.seq,", [GROUP]),
    ('h-b6-held-half', ENGINE,
     '    return (r.status == SyncResultStatus.accepted || held) && r.hash != null && r.hash != e.valueHash;',
     '    return r.status == SyncResultStatus.accepted && held == held && r.hash != null && r.hash != e.valueHash;',
     [GROUP]),
    ('h-b7-no-own-backoff', STORE, '      } else if (early || !_backingOff(e, now)) {',
     '      } else if (early || now == now) {', [GROUP, CTRL]),
    ('h-b8-threshold-2', STORE, '  static const syncFaultAfter = 3;', '  static const syncFaultAfter = 2;', [GROUP]),
    ('h-b9-threshold-4', STORE, '  static const syncFaultAfter = 3;', '  static const syncFaultAfter = 4;', [GROUP, WIDGET]),
    ('h-b10-snapshot-without-faults', CONTROLLER,
     '      attention: [...store.needsAttention(), ...store.syncFaults()],',
     '      attention: store.needsAttention(),', [CTRL, WIDGET]),
    ('h-b11-no-fault-state', STORE,
     "\"SELECT * FROM outbox WHERE state = 'pending' AND other_hash >= ? ORDER BY seq\"",
     "\"SELECT * FROM outbox WHERE 0 AND state = 'pending' AND other_hash >= ? ORDER BY seq\"", [GROUP, WIDGET]),
    ('h-b12-no-fault-card', SCREEN,
     '            else if (e.state == ChangeState.pending)\n              _SyncFaultCard(entry: e, encounters: encounters)\n',
     '', [WIDGET]),
    ('h-b13-any-status', ENGINE,
     '    return (r.status == SyncResultStatus.accepted || held) && r.hash != null && r.hash != e.valueHash;',
     '    return held == held && r.hash != null && r.hash != e.valueHash;', [GROUP]),
    ('h-b14-no-hash', ENGINE,
     '    return (r.status == SyncResultStatus.accepted || held) && r.hash != null && r.hash != e.valueHash;',
     '    return (r.status == SyncResultStatus.accepted || held) && r.hash != e.valueHash;', [GROUP]),
]

# The coordinator's own: rules the units' bites don't take out.
EXTRA = [
    ('x-count-stays', STORE,
     "\"UPDATE outbox SET other_hash = other_hash + 1, retry_at = ? WHERE change_id = ? AND state = 'pending'\"",
     "\"UPDATE outbox SET other_hash = other_hash, retry_at = ? WHERE change_id = ? AND state = 'pending'\"",
     [GROUP]),
    ('x-backoff-never-grows', ENGINE,
     '        store.answeredUnderOtherHash(e, backoff: _backoff(e.otherHash + 1));',
     '        store.answeredUnderOtherHash(e, backoff: _backoff(1));', [GROUP]),
    ('x-mismatch-held-counts', ENGINE,
     '        r.status == SyncResultStatus.rejected && r.quarantined == true && r.reason != RejectReason.hashMismatch;',
     '        r.status == SyncResultStatus.rejected && r.quarantined == true;', [GROUP]),
    ('x-end-keeps-retry', STORE, "'UPDATE outbox SET other_hash = 0, retry_at = NULL WHERE change_id = ?'",
     "'UPDATE outbox SET other_hash = 0 WHERE change_id = ?'", [GROUP]),
    ('x-no-wait', STORE, '    [_nowMs + backoff.inMilliseconds, e.changeId],', '    [_nowMs + 0 * backoff.inMilliseconds, e.changeId],',
     [GROUP, CTRL]),
    ('x-no-v5-step', DB, '    if (version < 5 && target >= 5) _step(db, _v5, 5);\n', '', [V5]),
    ('x-card-heading-not-header', SCREEN,
     '          Semantics(header: true, child: Text(_headingOf(entry, encounters), style: text.titleLarge)),',
     '          Text(_headingOf(entry, encounters), style: text.titleLarge),', [WIDGET]),
    ('x-ring-ignores-clips', 'lib/design/widgets/focus_ring.dart',
     '    for (final clip in ring.clips) {\n      canvas.clipRRect(clip.shift(offset));\n    }\n', '',
     [('test/design/focus_ring_test.dart', None)]),
    ('x-ring-no-own-shape', 'lib/design/widgets/focus_ring.dart', '        if (_same(at.outerRect, rect)) {',
     '        if (_same(at.outerRect, rect) && rect.isEmpty) {',
     [('test/design/focus_ring_test.dart', 'each control the keyboard reaches is ringed')]),
    ('x-ring-offstage', 'lib/design/widgets/focus_ring.dart', '      if (!p.paintsChild(child)) return null;\n', '',
     [('test/design/focus_ring_test.dart', None)]),
    ('x-ring-scope', 'lib/design/widgets/focus_ring.dart',
     'if (node == null || node is FocusScopeNode || node.skipTraversal) return null;',
     'if (node == null || node.skipTraversal) return null;', [('test/design/focus_ring_test.dart', None)]),
    ('x-ring-dropdown', 'lib/design/widgets/focus_ring.dart',
     '  if (dropdown) decorator = _below<InputDecorator>(focused, 16);\n', '',
     [('test/design/focus_ring_test.dart', None)]),
]


def ring_bites():
    mod = runpy.run_path(f'{S}/p6/if-ring/bites.py', run_name='bites')
    return [(f'r-{b[0]}', b[2], b[3], b[4], [(b[5], b[6])]) for b in mod['BITES']]


COMPILE = re.compile(r'Compilation failed|Failed to load|^\S+\.dart:\d+:\d+: Error:', re.M)


def first_failure(log):
    lines = log.splitlines()
    for i, line in enumerate(lines):
        s = line.strip()
        if s.startswith('Expected:'):
            return ' | '.join(l.strip() for l in lines[i:i + 5] if l.strip())[:500]
        if re.search(r'pumpAndSettle timed out|StateError|Bad state|TestFailure|SqliteException|Exception:', s):
            return s[:400]
    return '(no failure line found)'


def where(log, test_file):
    m = re.search(re.escape(test_file) + r' (\d+:\d+)', log)
    return m.group(1) if m else '?'


def main():
    os.makedirs(LOGS, exist_ok=True)
    only = set(sys.argv[1:])
    bites = HELD + ring_bites() + EXTRA
    env = dict(os.environ, PATH='/opt/flutter/bin:/opt/bin:' + os.environ['PATH'])
    res = open(f'{OUT}/results.md', 'a', encoding='utf-8')
    for bite_id, rel, old, new, tests in bites:
        if only and bite_id not in only:
            continue
        path = os.path.join(MOBILE, rel)
        original = open(path, encoding='utf-8').read()
        n = original.count(old)
        if n != 1:
            res.write(f'- **{bite_id}**: NOT APPLIED ({rel}: {n} matches)\n')
            res.flush()
            continue
        verdicts = []
        try:
            open(path, 'w', encoding='utf-8').write(original.replace(old, new))
            for k, (test, name) in enumerate(tests):
                cmd = ['nice', '-n', '10', 'flutter', 'test', test] + (['--plain-name', name] if name else [])
                try:
                    p = subprocess.run(cmd, cwd=MOBILE, env=env, capture_output=True, text=True, timeout=2400)
                    log, code = p.stdout + p.stderr, p.returncode
                except subprocess.TimeoutExpired:
                    log, code = 'TIMEOUT', 'timeout'
                open(f'{LOGS}/{bite_id}-{k}.log', 'w', encoding='utf-8').write(log)
                summary = (re.findall(r'\+\d+(?: ~\d+)?(?: -\d+)?: (?:Some tests failed\.|All tests passed!)', log) or ['?'])[-1]
                if code == 0:
                    v = 'DOES NOT BITE'
                elif COMPILE.search(log):
                    v = 'LOAD ERROR'
                else:
                    v = 'BITES'
                verdicts.append(f'{v} on `{test}`{" “" + name + "”" if name else ""} (exit {code}; {summary}; at {where(log, test)}): {first_failure(log) if code != 0 else ""}')
        finally:
            open(path, 'w', encoding='utf-8').write(original)
        clean = subprocess.run(['git', 'diff', '--quiet'], cwd=ROOT).returncode
        res.write(f'- **{bite_id}** ({rel}; tree clean after: {clean == 0}):\n' + ''.join(f'  - {v}\n' for v in verdicts))
        res.flush()
        print(bite_id, [v.split(' on ')[0] for v in verdicts], 'clean' if clean == 0 else 'DIRTY', flush=True)
        if clean != 0:
            sys.exit('the tree is not clean: stopping')


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""Wave 2's earlier bites (I0-held's, IF-ring's and the coordinator's own, first run on 477e289),
re-pointed to the code as the fix round left it (S4 renamed other_hash to stuck; S5 split early
from force), written as a bites.json for run-bites.py. One bite is dropped: x-mismatch-held-counts
took out a clause S4 replaced (its bite s4-order holds the new order).

usage: make-bites3.py <out bites.json>"""
import json, runpy, sys

S = '<scratch>'
M = 'apps/mobile/'
ENGINE = M + 'lib/sync/sync_engine.dart'
STORE = M + 'lib/sync/local_store.dart'
DB = M + 'lib/sync/local_db.dart'
CONTROLLER = M + 'lib/sync/sync_controller.dart'
SCREEN = M + 'lib/features/sync/needs_attention_screen.dart'
RING = M + 'lib/design/widgets/focus_ring.dart'


def t(file, name=None):
    return {'runner': 'flutter', 'file': file, **({'name': name} if name else {})}


GROUP = t('test/sync/sync_scenarios_test.dart', 'a stuck change: its answers keep naming another hash, or refusing the one it sent')
CTRL = t('test/sync/sync_controller_test.dart', 'a change whose answers keep naming another hash backs off alone')
V5 = t('test/sync/local_db_test.dart', 'a change’s own backoff (v5)')
WIDGET = t('test/features/encounters/needs_attention_fault_test.dart')
FOCUS = t('test/design/focus_ring_test.dart')
NAMED = '    final named = (r.status == SyncResultStatus.accepted || held) && r.hash != null && r.hash != e.valueHash;'

HELD = [
    ('h-b1-engine-backoff', ENGINE, '    if (unanswered > 0) return _fail(done);',
     '    if (unanswered > 0 || stuck > 0) return _fail(done);', [CTRL, GROUP]),
    ('h-b2-row-end', ENGINE, '      if (e.stuck > 0 || e.retryAt != null) store.stuckEnded(e);\n', '', [GROUP]),
    ('h-b3-early-every-batch', ENGINE,
     '      final outcome = await _once(force: force || i > 0, early: early && i == 0);',
     '      final outcome = await _once(force: force || i > 0, early: early);', [GROUP]),
    ('h-b3b-report-carries', ENGINE, '      final report = await _once(force: true, early: false);',
     '      final report = await _once(force: true, early: true);', [GROUP]),
    ('h-b4-clock-guard', STORE,
     '    return retry != null && now.isBefore(retry) && (last == null || !now.isBefore(last));',
     '    return retry != null && now.isBefore(retry);', [GROUP]),
    ('h-b5-stuck-create-releases', STORE, "        if (e.op == 'create') e.recordId: e.seq,",
     "        if (e.op == 'create' && e.stuck == 0) e.recordId: e.seq,", [GROUP]),
    ('h-b6-held-half', ENGINE, NAMED,
     '    final named = r.status == SyncResultStatus.accepted && held == held && r.hash != null && r.hash != e.valueHash;',
     [GROUP]),
    ('h-b7-no-own-backoff', STORE, '      } else if (early || !_backingOff(e, now)) {',
     '      } else if (early || now == now) {', [GROUP, CTRL]),
    ('h-b8-threshold-2', STORE, '  static const syncFaultAfter = 3;', '  static const syncFaultAfter = 2;', [GROUP]),
    ('h-b9-threshold-4', STORE, '  static const syncFaultAfter = 3;', '  static const syncFaultAfter = 4;', [GROUP, WIDGET]),
    ('h-b10-snapshot-without-faults', CONTROLLER,
     '      attention: [...store.needsAttention(), ...store.syncFaults()],',
     '      attention: store.needsAttention(),', [CTRL, WIDGET]),
    ('h-b11-no-fault-state', STORE,
     "\"SELECT * FROM outbox WHERE state = 'pending' AND stuck >= ? ORDER BY seq\"",
     "\"SELECT * FROM outbox WHERE 0 AND state = 'pending' AND stuck >= ? ORDER BY seq\"", [GROUP, WIDGET]),
    ('h-b12-no-fault-card', SCREEN,
     '            else if (e.state == ChangeState.pending)\n              _SyncFaultCard(\n',
     '            else if (e.state == ChangeState.pending && e.state != ChangeState.pending)\n              _SyncFaultCard(\n',
     [WIDGET]),
    ('h-b13-any-status', ENGINE, NAMED, '    final named = held == held && r.hash != null && r.hash != e.valueHash;', [GROUP]),
    ('h-b14-no-hash', ENGINE, NAMED,
     '    final named = (r.status == SyncResultStatus.accepted || held) && r.hash != e.valueHash;', [GROUP]),
]

EXTRA = [
    ('x-count-stays', STORE,
     "\"UPDATE outbox SET stuck = stuck + 1, stuck_on = ?, retry_at = ? WHERE change_id = ? AND state = 'pending'\"",
     "\"UPDATE outbox SET stuck = stuck, stuck_on = ?, retry_at = ? WHERE change_id = ? AND state = 'pending'\"",
     [GROUP]),
    ('x-backoff-never-grows', ENGINE, '        store.answeredStuck(e, on, backoff: _backoff(e.stuck + 1));',
     '        store.answeredStuck(e, on, backoff: _backoff(1));', [GROUP]),
    ('x-end-keeps-retry', STORE,
     "'UPDATE outbox SET stuck = 0, stuck_on = NULL, retry_at = NULL WHERE change_id = ?'",
     "'UPDATE outbox SET stuck = 0, stuck_on = NULL WHERE change_id = ?'", [GROUP]),
    ('x-no-wait', STORE, '    [on.name, _nowMs + backoff.inMilliseconds, e.changeId],',
     '    [on.name, _nowMs + 0 * backoff.inMilliseconds, e.changeId],', [GROUP, CTRL]),
    ('x-no-v5-step', DB, '    if (version < 5 && target >= 5) _step(db, _v5, 5);\n', '', [V5]),
    ('x-card-heading-not-header', SCREEN,
     '          Semantics(container: true, header: true, child: Text(_headingOf(entry, encounters), style: text.titleLarge)),',
     '          Text(_headingOf(entry, encounters), style: text.titleLarge),', [WIDGET]),
    ('x-ring-no-own-shape', RING, '        if (_same(at.outerRect, rect)) {',
     '        if (_same(at.outerRect, rect) && rect.isEmpty) {',
     [t('test/design/focus_ring_test.dart', 'each control the keyboard reaches is ringed')]),
]


def ring_bites():
    mod = runpy.run_path(f'{S}/p6/if-ring/bites.py', run_name='bites')
    return [(f'r-{b[0]}', M + b[2], b[3], b[4], [t(b[5], b[6])]) for b in mod['BITES']]


out = [{'id': i, 'file': f, 'old': o, 'new': n, 'tests': ts} for i, f, o, n, ts in HELD + ring_bites() + EXTRA]
json.dump(out, open(sys.argv[1], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(out), 'bites')

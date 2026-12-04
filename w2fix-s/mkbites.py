import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(HERE, 'bites.json')
bites = json.load(open(P)) if os.path.exists(P) and os.path.getsize(P) > 0 else []
def add(b):
    global bites
    bites = [x for x in bites if x['id'] != b['id']] + [b]
V = lambda name=None: {'runner': 'vitest', 'file': 'test/sync.test.ts', **({'name': name} if name else {})}
F = lambda file, name=None: {'runner': 'flutter', 'file': file, **({'name': name} if name else {})}
receipt = 'a receipt answers only its own change'
held = 'a change held for review answers only itself'
hoHeld = 'a hand-over under an ID this phone’s held change has, for another record, is refused, not wiped'
hoAudit = 'an activity log entry under an ID this phone’s entry has, for another record, is refused at a hand-over'
add({'id': 's1-api-entity', 'file': 'services/api/src/sync/apply.ts',
     'old': '  stored.entity === c.entity &&\n  stored.recordId', 'new': '  stored.recordId', 'tests': [V(receipt)]})
add({'id': 's1-api-record', 'file': 'services/api/src/sync/apply.ts',
     'old': '  stored.recordId === c.recordId.toLowerCase() &&\n', 'new': '',
     'tests': [V(receipt), V(held), V(hoHeld), V(hoAudit)]})
add({'id': 's1-api-op', 'file': 'services/api/src/sync/apply.ts',
     'old': '  stored.op === c.op &&\n', 'new': '', 'tests': [V(receipt)]})
add({'id': 's1-api-field', 'file': 'services/api/src/sync/apply.ts',
     'old': '  stored.op === c.op &&\n  stored.field === (c.field ?? null);', 'new': '  stored.op === c.op;', 'tests': [V(receipt)]})
add({'id': 's1-api-lowercase', 'file': 'services/api/src/sync/apply.ts',
     'old': 'stored.recordId === c.recordId.toLowerCase()', 'new': 'stored.recordId === c.recordId', 'tests': [V(receipt)]})
add({'id': 's1-api-push-receipt', 'file': 'services/api/src/sync/push.ts',
     'old': 'if (!mine || !sameChange(existing, change)) return reused', 'new': 'if (!mine) return reused', 'tests': [V(receipt)]})
add({'id': 's1-api-push-held', 'file': 'services/api/src/sync/push.ts',
     'old': '      if (!sameChange(held, change)) return reused(change.changeId);\n', 'new': '', 'tests': [V(held)]})
add({'id': 's1-api-heldFor', 'file': 'services/api/src/sync/devices.ts',
     'old': 'return held !== undefined && sameChange(held, change);', 'new': 'return held !== undefined;', 'tests': [V(hoHeld)]})
add({'id': 's1-api-recordAudit', 'file': 'services/api/src/sync/devices.ts',
     'old': "mine && existing.status === 'accepted' && sameChange(existing, change) ? recorded",
     'new': "mine && existing.status === 'accepted' ? recorded", 'tests': [V(hoAudit)]})
add({'id': 's1-fake-receipt', 'file': 'apps/mobile/test/sync/fake_server.dart',
     'old': 'return mine && existing.isFor(c) ? existing.result(this, id) : _reused(id);',
     'new': 'return mine ? existing.result(this, id) : _reused(id);',
     'tests': [F('test/sync/sync_scenarios_test.dart', 'a change under an ID the server holds for another record is refused, not confirmed, and says so'),
               F('test/sync/fake_parity_test.dart', 'a receipt or a held change answers only its own change')]})
add({'id': 's1-fake-held', 'file': 'apps/mobile/test/sync/fake_server.dart',
     'old': '|| !_sameChange(quarantine[id]!, c)) return _reused(id);', 'new': ') return _reused(id);',
     'tests': [F('test/sync/fake_parity_test.dart', 'a receipt or a held change answers only its own change')]})
add({'id': 's1-fake-handover', 'file': 'apps/mobile/test/sync/fake_server.dart',
     'old': 'if (othersHeld || (other != null && !_sameChange(quarantine[id]!, c))) {', 'new': 'if (othersHeld) {',
     'tests': [F('test/sync/sync_scenarios_test.dart', 'a hand-over under an ID the server holds for another record is not counted handed over')]})
add({'id': 's1-fake-handover-audit', 'file': 'apps/mobile/test/sync/fake_server.dart',
     'old': "final taken = mine && existing.status == 'accepted' && existing.isFor(c);",
     'new': "final taken = mine && existing.status == 'accepted';",
     'tests': [F('test/sync/sync_scenarios_test.dart', 'a hand-over under an ID the server holds for another record is not counted handed over')]})
add({'id': 's1-label', 'file': 'apps/mobile/lib/features/sync/sync_labels.dart',
     'old': "  'change_id_reused' =>", 'new': "  'change_id_reused_' =>",
     'tests': [F('test/features/sync_labels_test.dart', 'a change whose ID the server holds for another change says so'),
               F('test/features/encounters/needs_attention_fault_test.dart', 'promises no fix (day)')]})
add({'id': 's1-card-line', 'file': 'apps/mobile/lib/features/sync/needs_attention_screen.dart',
     'old': ": problem == 'change_id_reused'", 'new': ": problem == 'change_id_reused_'",
     'tests': [F('test/features/encounters/needs_attention_fault_test.dart', 'promises no fix (day)')]})
json.dump(bites, open(P, 'w'), indent=2, ensure_ascii=False)
print(len(bites))

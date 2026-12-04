import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(HERE, 'bites.json')
bites = json.load(open(P))
def add(b):
    global bites
    bites = [x for x in bites if x['id'] != b['id']] + [b]
F = lambda file, name=None: {'runner': 'flutter', 'file': file, **({'name': name} if name else {})}
SC = 'test/sync/sync_scenarios_test.dart'
three = 'three refusals of the hash it sent make it a sync fault'
whatever = 'a refusal of the hash it sent is that kind of answer whatever else it carries'
restart = 'its count is kept in the outbox across a restart'
card = 'a sync fault the server refuses for its hash says so, and whom to tell (day)'
FT = 'test/features/encounters/needs_attention_fault_test.dart'
add({'id': 's4-hash-refused-branch', 'file': 'apps/mobile/lib/sync/sync_engine.dart',
     'old': '      return StuckAnswer.hashRefused;\n', 'new': '      return null;\n',
     'tests': [F(SC, three), F(FT, card)]})
# The clause the coordinator found unbitten: a refusal that also carries a held flag and a hash must
# count as refused, not as held under another hash. Moving the check after the other-hash one is the
# same fault as dropping `r.reason != RejectReason.hashMismatch` from the old held test.
add({'id': 's4-order', 'file': 'apps/mobile/lib/sync/sync_engine.dart',
     'old': '''    if (r.status == SyncResultStatus.rejected && r.reason == RejectReason.hashMismatch) {
      return StuckAnswer.hashRefused;
    }
    final held = r.status == SyncResultStatus.rejected && r.quarantined == true;
    final named = (r.status == SyncResultStatus.accepted || held) && r.hash != null && r.hash != e.valueHash;
    return named ? StuckAnswer.otherHash : null;''',
     'new': '''    final held = r.status == SyncResultStatus.rejected && r.quarantined == true;
    final named = (r.status == SyncResultStatus.accepted || held) && r.hash != null && r.hash != e.valueHash;
    if (named) return StuckAnswer.otherHash;
    if (r.status == SyncResultStatus.rejected && r.reason == RejectReason.hashMismatch) {
      return StuckAnswer.hashRefused;
    }
    return null;''',
     'tests': [F(SC, whatever)]})
add({'id': 's4-kind-stored', 'file': 'apps/mobile/lib/sync/local_store.dart',
     'old': '[on.name, _nowMs + backoff.inMilliseconds, e.changeId]',
     'new': '[StuckAnswer.otherHash.name, _nowMs + backoff.inMilliseconds, e.changeId]',
     'tests': [F(SC, three), F(SC, whatever), F(FT, card)]})
add({'id': 's4-label', 'file': 'apps/mobile/lib/features/sync/needs_attention_screen.dart',
     'old': 'Text(syncFaultLabel(entry.stuckOn), style: text.titleMedium)',
     'new': 'Text(syncFaultLabel(null), style: text.titleMedium)',
     'tests': [F(FT, card)]})
add({'id': 's4-label-words', 'file': 'apps/mobile/lib/features/sync/sync_labels.dart',
     'old': "    StuckAnswer.hashRefused => 'The server can’t read this change the way this phone wrote it. Tell a Program Admin.',\n    StuckAnswer.otherHash || null =>",
     'new': '    StuckAnswer.hashRefused || StuckAnswer.otherHash || null =>',
     'tests': [F('test/features/sync_labels_test.dart'), F(FT, card)]})
add({'id': 's4-ended', 'file': 'apps/mobile/lib/sync/local_store.dart',
     'old': "SET stuck = 0, stuck_on = NULL, retry_at = NULL WHERE", 'new': "SET stuck = 0, retry_at = NULL WHERE",
     'tests': [F(SC, restart)]})
add({'id': 's4-engine-backoff', 'file': 'apps/mobile/lib/sync/sync_engine.dart',
     'old': '        store.answeredStuck(e, on, backoff: _backoff(e.stuck + 1));\n        stuck++;\n',
     'new': '        store.answeredStuck(e, on, backoff: _backoff(e.stuck + 1));\n        unanswered++;\n',
     'tests': [F(SC, three)]})
add({'id': 's4-migration-default', 'file': 'apps/mobile/lib/sync/local_db.dart',
     'old': "ADD COLUMN stuck_on TEXT CHECK", 'new': "ADD COLUMN stuck_on TEXT DEFAULT 'otherHash' CHECK",
     'tests': [F('test/sync/local_db_test.dart', 'a version 4 file opens with its changes kept')]})
add({'id': 's4-check', 'file': 'apps/mobile/lib/sync/local_db.dart',
     'old': " CHECK (stuck_on IN ('otherHash', 'hashRefused'))", 'new': '',
     'tests': [F('test/sync/local_db_test.dart', 'the kind of answer is one this app knows, or none')]})
json.dump(bites, open(P, 'w'), indent=2, ensure_ascii=False)
print(len(bites))

import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
P = os.path.join(HERE, 'bites.json')
bites = json.load(open(P))
def add(b):
    global bites
    bites = [x for x in bites if x['id'] != b['id']] + [b]
F = lambda file, name=None: {'runner': 'flutter', 'file': file, **({'name': name} if name else {})}
SC = 'test/sync/sync_scenarios_test.dart'
CT = 'test/sync/sync_controller_test.dart'
FT = 'test/features/encounters/needs_attention_fault_test.dart'
ctl = 'a save, an unlock and a resolved conflict leave a stuck change to its own backoff'
save = 'a save leaves a sync fault to its own backoff, and Sync now sends it at once'
wait = 'Wait as the person signs out sends a sync fault at once'
forced = 'a forced run that isn’t the person’s own try sends what came after it'
add({'id': 's5-default', 'file': 'apps/mobile/lib/sync/sync_controller.dart',
     'old': 'Future<SyncOutcome?> syncNow({bool force = true, bool early = false}) async {',
     'new': 'Future<SyncOutcome?> syncNow({bool force = true, bool early = true}) async {',
     'tests': [F(CT, ctl), F(FT, save)]})
add({'id': 's5-engine', 'file': 'apps/mobile/lib/sync/sync_engine.dart',
     'old': 'final outcome = await _once(force: force || i > 0, early: early && i == 0);',
     'new': 'final outcome = await _once(force: force || i > 0, early: force && i == 0);',
     'tests': [F(SC, forced), F(CT, ctl)]})
add({'id': 's5-controller-pass', 'file': 'apps/mobile/lib/sync/sync_controller.dart',
     'old': 'outcome = await engine.syncAll(force: force, early: early);',
     'new': 'outcome = await engine.syncAll(force: force);',
     'tests': [F(CT, ctl), F(FT, wait)]})
add({'id': 's5-home', 'file': 'apps/mobile/lib/features/home/home_screen.dart',
     'old': 'onSyncNow: () => unawaited(sync.syncNow(early: true))',
     'new': 'onSyncNow: () => unawaited(sync.syncNow())',
     'tests': [F(FT, save)]})
add({'id': 's5-wait', 'file': 'apps/mobile/lib/features/sync/sign_out_dialog.dart',
     'old': 'await widget.sync.syncNow(early: true);',
     'new': 'await widget.sync.syncNow();',
     'tests': [F(FT, wait)]})
json.dump(bites, open(P, 'w'), indent=2, ensure_ascii=False)
print(len(bites))

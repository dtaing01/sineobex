// Review A probes (not for commit).
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/sync/canonical_json.dart' show valueHash;
import 'package:sineobex_field/sync/local_store.dart';
import 'package:sineobex_field/sync/sync_engine.dart';

import 'fake_server.dart';
import 'phone_harness.dart';

void main() {
  const team = '5a1f0c2e-8b7d-4e6a-9c3b-1d2e3f4a5b6c';
  const alex = 'a0000000-0000-4000-8000-00000000000a';
  final start = DateTime.utc(2026, 10, 20, 15);

  late DateTime serverTime;
  late FakeSyncServer server;
  late TestPhone p;

  setUp(() {
    serverTime = start;
    server = FakeSyncServer(now: () => serverTime);
    p = TestPhone(userId: alex, teamId: team, transport: () => server.transportFor(alex, team), wall: start);
  });
  tearDown(() => p.close());

  void wait(Duration d) {
    p.advance(d);
    serverTime = serverTime.add(d);
  }

  // SA: a sync fault whose server copy is a change held for review under another value is "handed over"
  // at a removal on the hash the phone sent now (devices.ts uploadQuarantine, and the test server's
  // mirror of it), so the removal's wipe deletes the only copy of the phone's value.
  test('a held sync fault is not counted as handed over while the server holds another value', () async {
    // Alex can't chart a visit: the server holds it for review.
    server.permissions[alex] = {...FakeSyncServer.healthcareStaff}..remove('encounters.chart');
    p.store.createEncounter(kind: 'medical');
    final stuck = p.store.outbox().single;
    // Plan risk 16's premise: the server already holds another value under the change's ID, held for
    // review as this phone's own change.
    final deviceId = await p.device.deviceId(team);
    final other = <String, Object?>{'kind': 'non_medical'};
    server.quarantine[stuck.changeId] = {
      'changeId': stuck.changeId,
      'entity': stuck.entity,
      'recordId': stuck.recordId,
      'op': 'create',
      'value': other,
      'valueHash': valueHash(other),
    };
    server.held[stuck.changeId] = (userId: alex, deviceId: deviceId, reason: 'permission', waitsOn: null);
    for (var i = 0; i < LocalStore.syncFaultAfter; i++) {
      wait(SyncEngine.maxBackoff);
      expect(await p.engine.syncAll(), isA<SyncDone>());
    }
    expect(p.store.syncFaults().map((e) => e.changeId), [stuck.changeId], reason: 'a sync fault');

    // Alex is removed: the phone hands over what never synced, then the controller wipes once the
    // server holds every change (SyncController._covers).
    server.removedUsers.add(alex);
    final handed = await p.engine.uploadToQuarantine();
    expect(valueHash(server.quarantine[stuck.changeId]!['value']), isNot(stuck.valueHash));
    expect(
      handed,
      isNot(contains(stuck.changeId)),
      reason: 'the server holds another value under its ID: nothing of the phone’s value is stored',
    );
  });

  // The same through devices.ts recordAudit: an activity log entry whose ID the chain already holds
  // under another value is answered "recorded" on the hash the phone sent now.
  test('an activity log sync fault is not counted as handed over while the chain holds another value', () async {
    p.store.appendAudit('note.viewed');
    final sent = p.store.outbox().single;
    expect(await p.engine.syncAll(), isA<SyncDone>());
    p.store.appendAudit('patient.viewed');
    final stuck = p.store.outbox().single;
    // Plan risk 16's premise, as the API stores it: the chain holds another entry under the ID, with
    // its receipt from this phone.
    server.receipts[stuck.changeId] = server.receipts[sent.changeId]!;
    server.audit.add({'action': 'note.viewed', 'changeId': stuck.changeId, 'userId': alex});
    for (var i = 0; i < LocalStore.syncFaultAfter; i++) {
      wait(SyncEngine.maxBackoff);
      expect(await p.engine.syncAll(), isA<SyncDone>());
    }
    expect(p.store.syncFaults().map((e) => e.changeId), [stuck.changeId], reason: 'a sync fault');

    server.removedUsers.add(alex);
    final handed = await p.engine.uploadToQuarantine();
    expect(server.audit.where((a) => a['changeId'] == stuck.changeId).map((a) => a['action']), ['note.viewed']);
    expect(
      handed,
      isNot(contains(stuck.changeId)),
      reason: 'the chain holds another entry under its ID: the phone’s read is logged nowhere',
    );
  });
  // Verify S: probe case 2's plant (another entry's receipt under the ID) without its fault precondition.
  // With SA-3 the push refuses it as change_id_reused, so no fault forms; the hand-over must still not
  // count it, the phone keep it, and the chain keep only its own entry.
  test('verify-s: another entry’s receipt under the ID is refused, kept, and not handed over', () async {
    p.store.appendAudit('note.viewed');
    final sent = p.store.outbox().single;
    expect(await p.engine.syncAll(), isA<SyncDone>());
    p.store.appendAudit('patient.viewed');
    final stuck = p.store.outbox().single;
    server.receipts[stuck.changeId] = server.receipts[sent.changeId]!;
    server.audit.add({'action': 'note.viewed', 'changeId': stuck.changeId, 'userId': alex});
    expect(await p.engine.syncAll(), isA<SyncDone>());
    final e = p.store.entry(stuck.changeId)!;
    expect(e.state, ChangeState.rejected);
    expect(e.details?['problem'], 'change_id_reused');
    expect(p.store.syncFaults(), isEmpty);
    server.removedUsers.add(alex);
    final handed = await p.engine.uploadToQuarantine();
    expect(handed, isNot(contains(stuck.changeId)));
    expect(p.store.entry(stuck.changeId), isNotNull);
    expect(server.audit.where((a) => a['changeId'] == stuck.changeId).map((a) => a['action']), ['note.viewed']);
  });
}

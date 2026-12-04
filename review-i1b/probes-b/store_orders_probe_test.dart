// Review B probe (not for commit): the phone's store with orders and alerts, on the test server
// (lens item 2). Every person, item and value is made up.
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/api/transport.dart';
import 'package:sineobex_field/sync/canonical_json.dart' show valueHash;
import 'package:sineobex_field/sync/entities.dart';
import 'package:sineobex_field/sync/local_store.dart';
import 'package:sineobex_field/sync/sync_engine.dart';

import '../presets/platform_presets.dart';
import '../sync/fake_server.dart';
import '../sync/phone_harness.dart';
import '../sync/test_note_types.dart';

/// The test server behind a switch: off, every request fails as a dropped network does.
class _Switch implements ApiTransport {
  _Switch(this.inner);
  final ApiTransport inner;
  bool offline = false;

  @override
  Future<Object?> send(String method, String path, {Map<String, String>? query, Object? body}) {
    if (offline) throw const NetworkException('offline');
    return inner.send(method, path, query: query, body: body);
  }
}

void main() {
  const team = '5a1f0c2e-8b7d-4e6a-9c3b-1d2e3f4a5b6c';
  const teamB = '6b2a1d3f-9c8e-4f7b-8d4c-2e3f4a5b6c7d';
  const alex = 'a0000000-0000-4000-8000-00000000000a';
  final start = DateTime.utc(2026, 10, 20, 15);

  late DateTime serverTime;
  late FakeSyncServer server;
  late Map<String, String> presets;
  late String patient;
  final phones = <TestPhone>[];

  setUp(() {
    serverTime = start;
    server = FakeSyncServer(now: () => serverTime);
    server.homeTeam = team;
    presets = givePlatformPresets(server, team);
    patient = server.seedPatient(preferredName: 'Demo Ash', team: team);
  });
  tearDown(() {
    for (final p in phones) {
      p.close();
    }
    phones.clear();
  });

  (TestPhone, _Switch) phone({String user = alex, String teamId = team}) {
    final link = _Switch(server.transportFor(user, teamId));
    final p = TestPhone(userId: user, teamId: teamId, transport: () => link, wall: start);
    phones.add(p);
    return (p, link);
  }

  Map<String, Object?> orderAt(String visit, {String item = 'item.gauze', Map<String, Object?> more = const {}}) => {
    'encounterId': visit,
    'itemId': presets[item],
    'itemVersion': 1,
    'quantity': 2,
    'locationId': null,
    'outingId': null,
    'source': 'manual',
    'bundleId': null,
    'bundleVersion': null,
    'mapId': null,
    'noteId': null,
    'labResult': null,
    'lot': null,
    'expiry': null,
    'allergyOverride': null,
    ...more,
  };
  Map<String, Object?> alertOn(String patientId, {bool sensitive = false}) => {
    'patientId': patientId,
    'kind': 'safety',
    'text': 'Demo: dog at the camp entrance',
    'sensitive': sensitive,
  };

  test('orders and alerts made offline wait, then each leaves the phone on a receipt naming its hash', () async {
    final (p, link) = phone();
    link.offline = true;
    final visit = p.store.createEncounter(kind: 'medical', patientId: patient);
    final order = p.store.createRecord(entityOrder, orderAt(visit));
    final alert = p.store.createRecord(entityPatientAlert, alertOn(patient, sensitive: true));
    p.store.setField(alert, 'ended', {'reason': 'Demo: no longer a concern'});
    final offline = await p.engine.syncAll();
    expect(offline, isNot(isA<SyncDone>()));
    final waiting = {for (final e in p.store.outbox()) e.changeId: e.valueHash};
    expect(waiting, hasLength(4));
    link.offline = false;
    final done = await p.engine.syncAll(force: true) as SyncDone;
    expect([done.confirmed, done.rejected], [4, 0]);
    expect(p.store.outbox(), isEmpty);
    for (final MapEntry(key: id, value: hash) in waiting.entries) {
      expect(server.receipts[id]!.hash, hash, reason: id);
    }
    expect(server.records[order]!.teamId, team);
    expect(server.records[alert]!.fields['ended']!.value, {'reason': 'Demo: no longer a concern'});
    expect([for (final m in server.movements) (m.orderId, m.reason, m.quantity)], [(order, 'dispense', -2)]);
  });

  test('statusAfter: a voided order reads voided and an ended alert ended, here and once confirmed', () async {
    final (p, _) = phone();
    final visit = p.store.createEncounter(kind: 'medical', patientId: patient);
    final order = p.store.createRecord(entityOrder, orderAt(visit));
    final alert = p.store.createRecord(entityPatientAlert, alertOn(patient));
    p.store
      ..setField(order, 'voided', {'reason': 'Demo: charted on the wrong person'})
      ..setField(alert, 'ended', {'reason': 'Demo: no longer a concern'});
    expect([p.store.record(order)!.status, p.store.record(alert)!.status], ['voided', 'ended']);
    await p.engine.syncAll();
    expect(p.store.outbox(), isEmpty);
    expect([server.records[order]!.status, server.records[alert]!.status], ['voided', 'ended']);
    expect([p.store.record(order)?.status, p.store.record(alert)?.status], ['voided', 'ended']);
  });

  test('an order made at a visit with no patient is filed under the patient the visit is given later', () async {
    final (p, _) = phone();
    final visit = p.store.createEncounter(kind: 'medical');
    final order = p.store.createRecord(entityOrder, orderAt(visit));
    expect(p.store.record(order)!.patientId, isNull);
    p.store.setField(visit, 'patientId', patient);
    expect(p.store.record(order)!.patientId, patient);
    final alert = p.store.createRecord(entityPatientAlert, alertOn(patient));
    expect(p.store.record(alert)!.patientId, patient);
    await p.engine.syncAll();
    expect(p.store.outbox(), isEmpty);
  });

  test('an order from a refused note waits behind it on the phone, and the note’s fix sends both', () async {
    final (p, _) = phone();
    final visit = p.store.createEncounter(kind: 'medical', patientId: patient);
    await p.engine.syncAll();
    final note = p.store.createNote(
      encounterId: visit,
      noteTypeKey: testNote.key,
      noteTypeVersion: testNote.version,
      data: {'vitals.temp_c': 38.2},
    );
    final noteCreate = p.store.outbox().single;
    server.malformed.add(noteCreate.changeId);
    final order = p.store.createRecord(
      entityOrder,
      orderAt(
        visit,
        more: {
          'source': 'mapping',
          'mapId': presets['field_supply_map.wound_care_dressing_applied'],
          'noteId': note,
        },
      ),
    );
    await p.engine.syncAll();
    expect(p.store.needsAttention().map((e) => e.recordId), [note]);
    expect(p.store.heldCount(), 1);
    expect(server.records[order], isNull);
    server.malformed.clear();
    p.store.fixRejected(noteCreate.changeId, {
      'encounterId': visit,
      'noteTypeKey': testNote.key,
      'noteTypeVersion': testNote.version,
    });
    final done = await p.engine.syncAll(force: true) as SyncDone;
    expect([done.rejected, p.store.outbox().length], [0, 0]);
    expect(server.records[order]?.fields['voided']?.value, isNull);
    expect(server.records[order], isNotNull);
  });

  test('an order from a held note is held with it: both leave the phone, and nothing moves', () async {
    final (p, _) = phone();
    server.credentials[alex] = 'none';
    final visit = p.store.createEncounter(kind: 'medical', patientId: patient);
    await p.engine.syncAll();
    final note = p.store.createNote(
      encounterId: visit,
      noteTypeKey: testMedical.key,
      noteTypeVersion: testMedical.version,
      data: {'care.plan': 'Demo: dressing changed'},
    );
    final order = p.store.createRecord(
      entityOrder,
      orderAt(
        visit,
        more: {
          'source': 'mapping',
          'mapId': presets['field_supply_map.wound_care_dressing_applied'],
          'noteId': note,
        },
      ),
    );
    await p.engine.syncAll();
    expect(p.store.outbox(), isEmpty);
    expect(p.store.inReviewCount(), greaterThanOrEqualTo(2));
    expect(server.held.values.map((h) => h.reason).toList(), ['permission', 'awaiting_review']);
    expect(server.records[order], isNull);
    expect(server.movements, isEmpty);
  });

  test('a void behind a refused create waits on the phone; the create’s fix sends both: one dispense, one void', () async {
    final (p, _) = phone();
    final visit = p.store.createEncounter(kind: 'medical', patientId: patient);
    await p.engine.syncAll();
    // A bag the team does not hold: refused, settled by choosing again.
    final order = p.store.createRecord(entityOrder, orderAt(visit, more: {'locationId': 'b0000000-0000-4000-8000-0000000000b1'}));
    await p.engine.syncAll();
    final refused = p.store.needsAttention().single;
    expect([refused.recordId, refused.reason, refused.details?['problem']], [order, 'validation', 'unknown_bag']);
    p.store.setField(order, 'voided', {'reason': 'Demo: given from the wrong bag'});
    await p.engine.syncAll(force: true);
    expect(p.store.heldCount(), 1);
    expect(server.records[order], isNull);
    p.store.fixRejected(refused.changeId, orderAt(visit));
    final done = await p.engine.syncAll(force: true) as SyncDone;
    expect([done.rejected, p.store.outbox().length], [0, 0]);
    expect(server.records[order]!.status, 'voided');
    expect([for (final m in server.movements) (m.orderId, m.reason, m.quantity)], [
      (order, 'dispense', -2),
      (order, 'void', 2),
    ]);
  });

  test('a flagged order’s receipt keeps its flags until the server’s record brings them', () async {
    final (p, _) = phone();
    server.credentials[alex] = 'none';
    final visit = p.store.createEncounter(kind: 'medical', patientId: patient);
    final order = p.store.createRecord(entityOrder, orderAt(visit, item: 'item.acetaminophen', more: {'quantity': 1}));
    expect(p.store.orderFlags(order), isEmpty);
    await p.engine.syncAll();
    expect(p.store.outbox(), isEmpty);
    final receipt = server.receipts.values.singleWhere((r) => r.recordId == order);
    expect(receipt.details?['flags'], isNotEmpty);
    expect(p.store.receiptKept(order, keptOrderFlags), isNotNull);
    expect(p.store.orderFlags(order), receipt.details!['flags']);
    printOnFailure('open: ${p.store.recordIds(openOnly: true)} attrs: ${p.store.record(order)?.attributes}');
    // A read of the order brings the server's record, flags and all.
    expect(await p.engine.openServerRecord(entityOrder, order), isTrue);
    printOnFailure('after read: ${p.store.record(order)?.attributes}');
    expect(p.store.record(order)?.attributes['flags'], receipt.details!['flags']);
    expect(p.store.orderFlags(order), receipt.details!['flags']);
  });

  test('a freeze hands over exactly the waiting changes, orders, voids, alerts and ends among them', () async {
    final (p, _) = phone();
    await p.engine.syncAll();
    final visit = p.store.createEncounter(kind: 'medical', patientId: patient);
    final order = p.store.createRecord(entityOrder, orderAt(visit));
    p.store.setField(order, 'voided', {'reason': 'Demo: charted on the wrong person'});
    final alert = p.store.createRecord(entityPatientAlert, alertOn(patient, sensitive: true));
    p.store.setField(alert, 'ended', {'reason': 'Demo: no longer a concern'});
    server.removedUsers.add(alex);
    expect(await p.engine.syncAll(), isA<SyncAccessLost>());
    final waiting = p.store.outbox().map((e) => e.changeId).toSet();
    expect(waiting, hasLength(5));
    final handed = await p.engine.uploadToQuarantine();
    expect(handed, waiting);
    expect(server.quarantine.keys.toSet(), waiting);
    expect(
      {for (final c in server.quarantine.values) c['valueHash']},
      {for (final e in p.store.outbox()) e.valueHash},
    );
    expect(server.movements, isEmpty);
  });

  test('one phone, two teams: each change waits in its own team’s file and reaches its own team', () async {
    final (a, _) = phone();
    final b = TestPhone(
      userId: alex,
      teamId: teamB,
      transport: () => server.transportFor(alex, teamB),
      wall: start,
      dir: a.dir,
    );
    phones.add(b);
    givePlatformPresets(server, teamB);
    final patientB = server.seedPatient(preferredName: 'Demo Birch', team: teamB);
    final visit = a.store.createEncounter(kind: 'medical', patientId: patient);
    final order = a.store.createRecord(entityOrder, orderAt(visit));
    final alert = b.store.createRecord(entityPatientAlert, alertOn(patientB));
    expect(a.path, isNot(b.path));
    expect({for (final e in a.store.outbox()) e.recordId}, {visit, order});
    expect({for (final e in b.store.outbox()) e.recordId}, {alert});
    await a.engine.syncAll();
    await b.engine.syncAll();
    expect([a.store.outbox(), b.store.outbox()], [isEmpty, isEmpty]);
    expect([server.records[order]!.teamId, server.records[alert]!.teamId], [team, teamB]);
  });

  test('a sign-out that keeps work keeps every unsynced order, void, alert and end, and their hashes', () async {
    final (p, _) = phone();
    final visit = p.store.createEncounter(kind: 'medical', patientId: patient);
    final order = p.store.createRecord(entityOrder, orderAt(visit));
    await p.engine.syncAll();
    p.store.setField(order, 'voided', {'reason': 'Demo: charted on the wrong person'});
    final alert = p.store.createRecord(entityPatientAlert, alertOn(patient));
    p.store.setField(alert, 'ended', {'reason': 'Demo: no longer a concern'});
    final before = {for (final e in p.store.outbox()) e.changeId: valueHash(e.value)};
    expect(before, hasLength(3));
    p.store.clearServerData();
    expect({for (final e in p.store.outbox()) e.changeId: valueHash(e.value)}, before);
    await p.restart();
    expect({for (final e in p.store.outbox()) e.changeId: valueHash(e.value)}, before);
    await p.engine.syncAll();
    expect(p.store.outbox(), isEmpty);
    expect([server.records[order]!.status, server.records[alert]!.status], ['voided', 'ended']);
  });
}

// Review B probe (not for commit): rules of the test server's orders and ledger that no case of
// fake_parity_test.dart bites (taking each out leaves every case passing). Each case here passes on
// 1509c5f and fails with its rule taken out (b-work/mut-b). Every person and value is made up.
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/sync/canonical_json.dart';
import 'package:sineobex_field/sync/entities.dart';
import 'package:uuid/uuid.dart';

import '../presets/platform_presets.dart';
import '../sync/fake_server.dart';

void main() {
  const team = '11111111-1111-4111-8111-111111111111';
  var clock = DateTime.utc(2026, 11, 2, 12);
  late FakeSyncServer server;
  late Map<String, String> presets;
  var seq = 0;
  String uuid() => const Uuid().v4();

  setUp(() async {
    clock = DateTime.utc(2026, 11, 2, 12);
    server = FakeSyncServer(now: () => clock);
    server.homeTeam = team;
    server.permissions['kim'] = {...FakeSyncServer.healthcareStaff};
    server.credentials['kim'] = 'attending';
    await server.handle('kim', team, 'POST', '/v1/devices', {
      'deviceId': 'dev-kim',
      'platform': 'android',
      'appVersion': 'test',
      'publicKey': 'key-dev-kim',
    });
    presets = givePlatformPresets(server, team);
  });

  Map<String, Object?> change(
    String entity,
    Map<String, Object?> value, {
    String op = 'create',
    String? id,
    String? field,
    DateTime? at,
    bool clockVerified = true,
  }) => {
    'changeId': uuid(),
    'seq': ++seq,
    'entity': entity,
    'recordId': id ?? uuid(),
    'op': op,
    'field': ?field,
    'value': value,
    'valueHash': valueHash(value),
    'baseVersion': 0,
    'deviceTime': (at ?? clock).toIso8601String(),
    'clockVerified': clockVerified,
  };

  Future<Map<String, Object?>> send(Map<String, Object?> c) async {
    final body = await server.handle('kim', team, 'POST', '/v1/sync/push', {
      'deviceId': 'dev-kim',
      'clock': {'deviceTime': clock.toIso8601String()},
      'unsynced': {'counts': <String, Object?>{}},
      'changes': [c],
    }) as Map<String, Object?>;
    return (body['results']! as List).single as Map<String, Object?>;
  }

  Future<Map<String, Object?>> read(String id) async {
    final body = await server.handle('kim', team, 'POST', '/v1/sync/records', {
      'records': [
        {'entity': entityOrder, 'id': id},
      ],
    }) as Map<String, Object?>;
    return (body['records']! as List).single as Map<String, Object?>;
  }

  String gauze() => presets['item.gauze']!;
  Map<String, Object?> line(String visit, {int quantity = 1, String? labResult}) => {
    'encounterId': visit,
    'itemId': gauze(),
    'itemVersion': 1,
    'quantity': quantity,
    'locationId': null,
    'outingId': null,
    'source': 'manual',
    'bundleId': null,
    'bundleVersion': null,
    'mapId': null,
    'noteId': null,
    'labResult': labResult,
    'lot': null,
    'expiry': null,
    'allergyOverride': null,
  };
  Matcher isHeld = allOf(containsPair('status', 'rejected'), containsPair('quarantined', true));
  List<(String, String, String?)> noticesAbout(String recordId) => [
    for (final n in server.notices)
      if (n.recordId == recordId) (n.userId, n.kind, n.patientId),
  ];

  test('a rejected order on a visit held with it names the visit’s patient (patient_of_change, through the '
      'visit’s held create)', () async {
    final patient = server.seedPatient(preferredName: 'Demo Ash', team: team);
    // Kim's role was lowered while her phone was offline: the visit and its order are both held.
    server.permissions['kim'] = {'patients.view'};
    final visit = change(entityEncounter, {'kind': 'medical', 'patientId': patient});
    expect(await send(visit), isHeld);
    final order = change(entityOrder, line(visit['recordId']! as String));
    expect(await send(order), isHeld);
    server.rejectHeld(order['changeId']! as String);
    expect(noticesAbout(order['recordId']! as String), [('kim', 'order_not_applied', patient)]);
  });

  test('a rejected void of a held order, rejected first, names the order’s patient (through the order’s '
      'held create), and the order’s rejection tells nothing more', () async {
    final patient = server.seedPatient(preferredName: 'Demo Birch', team: team);
    final visit = server.seed(entityEncounter, {'kind': 'medical', 'patientId': patient}, by: 'kim', team: team);
    server.permissions['kim'] = {'patients.view'};
    final order = change(entityOrder, line(visit));
    expect(await send(order), isHeld);
    final voiding = change(
      entityOrder,
      {'reason': 'Demo: given in error'},
      op: 'set',
      id: order['recordId']! as String,
      field: 'voided',
    );
    expect(await send(voiding), isHeld);
    server.rejectHeld(voiding['changeId']! as String);
    expect(noticesAbout(order['recordId']! as String), [('kim', 'order_not_applied', patient)]);
    server.rejectHeld(order['changeId']! as String);
    expect(noticesAbout(order['recordId']! as String), hasLength(1));
  });

  test('an order keeps the clock mark it was sent with, is read with its void unset, and stores an empty lab '
      'result as none', () async {
    final visit = server.seed(entityEncounter, {'kind': 'medical'}, by: 'kim', team: team);
    final order = change(entityOrder, line(visit, labResult: ''), clockVerified: false);
    expect(await send(order), containsPair('status', 'accepted'));
    final r = await read(order['recordId']! as String);
    final attributes = r['attributes']! as Map<String, Object?>;
    expect(attributes['clockVerified'], isFalse, reason: 'order.ts stores clock_verified as sent');
    expect(attributes.containsKey('labResult'), isTrue);
    expect(attributes['labResult'], isNull, reason: 'order.ts writes an empty lab result as null');
    final fields = r['fields']! as Map<String, Object?>;
    expect(fields.keys, contains('voided'), reason: 'order.ts load sends values.voided = null for an order not voided');
    expect(fields['voided'], containsPair('version', 0));
  });

  test('a void dated before a count of its line is absorbed, the absorbed row dated by its receipt, the void '
      'with its own clock mark; then the line is the count', () async {
    final visit = server.seed(entityEncounter, {'kind': 'medical'}, by: 'kim', team: team);
    final order = change(entityOrder, line(visit), at: clock.subtract(const Duration(minutes: 10)));
    expect(await send(order), containsPair('status', 'accepted'));
    server.countLine(team, null, gauze(), 5, at: clock.add(const Duration(minutes: 5)));
    clock = clock.add(const Duration(minutes: 10));
    final voiding = change(
      entityOrder,
      {'reason': 'Demo: given in error'},
      op: 'set',
      id: order['recordId']! as String,
      field: 'voided',
      at: DateTime.utc(2026, 11, 2, 12),
      clockVerified: false,
    );
    expect(await send(voiding), containsPair('status', 'accepted'));
    final moves = server.movements;
    expect([for (final m in moves) m.reason], ['dispense', 'setup_count', 'void', 'count_absorbed']);
    final voidRow = moves[2];
    final absorbed = moves[3];
    expect(voidRow.clockVerified, isFalse, reason: 'movements.ts writes the change’s clock mark');
    expect(absorbed.absorbs, voidRow.id);
    expect(absorbed.effectiveAt, absorbed.receivedAt, reason: 'count_absorbed is the server’s act, at its receipt');
    expect(server.balanceOf(team, null, gauze())!.quantity, 5);
  });

  test('a count carries a line a dispense made', () async {
    final visit = server.seed(entityEncounter, {'kind': 'medical'}, by: 'kim', team: team);
    expect(await send(change(entityOrder, line(visit))), containsPair('status', 'accepted'));
    expect(server.balanceOf(team, null, gauze())!.carried, isFalse);
    server.countLine(team, null, gauze(), 3);
    expect(server.balanceOf(team, null, gauze()), (quantity: 3, carried: true));
  });
}

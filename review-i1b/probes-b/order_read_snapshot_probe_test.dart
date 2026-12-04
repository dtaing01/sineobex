// Review B probe (not for commit): an order as the sync read sends it, on the phone's test server.
// The API sends the row's version (bookkeeping adds one at the void) and createdAt as its receipt
// (order.ts load, `createdAt: r.receivedAt`); see the differential (compare-*-tight.out:
// records[encounter_order].version 2 vs 1, createdAt and updatedAt). Every person is made up.
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/sync/canonical_json.dart';
import 'package:sineobex_field/sync/entities.dart';
import 'package:uuid/uuid.dart';

import '../presets/platform_presets.dart';
import '../sync/fake_server.dart';

void main() {
  const team = '11111111-1111-4111-8111-111111111111';
  var now = DateTime.utc(2026, 11, 2, 12);
  late FakeSyncServer server;
  late Map<String, String> presets;
  var seq = 0;
  String uuid() => const Uuid().v4();

  Map<String, Object?> change(String entity, String op, Object? value, {String? recordId, String? field}) => {
    'changeId': uuid(),
    'seq': ++seq,
    'entity': entity,
    'recordId': recordId ?? uuid(),
    'op': op,
    'field': ?field,
    'value': value,
    'valueHash': valueHash(value),
    'baseVersion': 0,
    'deviceTime': now.toIso8601String(),
    'clockVerified': true,
  };

  Future<Map<String, Object?>> handle(String path, Object? body) async =>
      await server.handle('ana', team, 'POST', path, body) as Map<String, Object?>;

  setUp(() async {
    server = FakeSyncServer(now: () => now);
    server.homeTeam = team;
    server.permissions['ana'] = {...FakeSyncServer.healthcareStaff};
    server.credentials['ana'] = 'attending';
    await server.handle('ana', team, 'POST', '/v1/devices', {
      'deviceId': 'dev-ana',
      'platform': 'android',
      'appVersion': 'test',
      'publicKey': 'key-dev-ana',
    });
    presets = givePlatformPresets(server, team);
  });

  test('a voided order reads at version 2, made when the server received it', () async {
    final visit = server.seed(entityEncounter, {'kind': 'medical'}, by: 'ana');
    final made = change(entityOrder, 'create', {
      'encounterId': visit,
      'itemId': presets['item.gauze'],
      'itemVersion': 1,
      'quantity': 1,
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
    });
    Future<void> push(Map<String, Object?> c) => handle('/v1/sync/push', {
      'deviceId': 'dev-ana',
      'clock': {'deviceTime': now.toIso8601String()},
      'unsynced': {'counts': <String, Object?>{}},
      'changes': [c],
    });
    await push(made);
    final received = now;
    now = now.add(const Duration(minutes: 5));
    await push(
      change(entityOrder, 'set', {'reason': 'Demo: charted on the wrong person'}, recordId: made['recordId']! as String, field: 'voided'),
    );
    now = now.add(const Duration(minutes: 5));
    final read = await handle('/v1/sync/records', {
      'records': [
        {'entity': entityOrder, 'id': made['recordId']},
      ],
    });
    final record = (read['records']! as List).single as Map<String, Object?>;
    expect(record['status'], 'voided');
    expect(record['version'], 2, reason: 'order.ts load sends the row version; the void added one');
    expect(DateTime.parse(record['createdAt']! as String), received, reason: 'createdAt is its receipt');
  });
}

// Review B probe (not for commit): an order naming another team's visit or note, on the phone's test
// server. The API refuses both before anything else (apply.ts parents read in the sender's team):
// stale_reference encounter_missing and encounter_note_missing; see the differential's trace,
// steps 39, 76, 85, 119, 130 of trace-160.json. Every person and item is made up.
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/sync/canonical_json.dart';
import 'package:sineobex_field/sync/entities.dart';
import 'package:uuid/uuid.dart';

import '../presets/platform_presets.dart';
import '../sync/fake_server.dart';
import '../sync/test_note_types.dart';

void main() {
  const teamA = '11111111-1111-4111-8111-111111111111';
  const teamB = '22222222-2222-4222-8222-222222222222';
  final now = DateTime.utc(2026, 11, 2, 12);
  late FakeSyncServer server;
  late Map<String, String> presetsB;
  var seq = 0;
  String uuid() => const Uuid().v4();

  setUp(() async {
    server = FakeSyncServer(now: () => now);
    server.homeTeam = teamA;
    for (final (user, team) in [('ana', teamA), ('bo', teamB)]) {
      server.permissions[user] = {...FakeSyncServer.healthcareStaff};
      server.credentials[user] = 'attending';
      await server.handle(user, team, 'POST', '/v1/devices', {
        'deviceId': 'dev-$user',
        'platform': 'android',
        'appVersion': 'test',
        'publicKey': 'key-dev-$user',
      });
    }
    givePlatformPresets(server, teamA);
    presetsB = givePlatformPresets(server, teamB);
  });

  Map<String, Object?> order(String encounterId, String itemId, {String? noteId, String? mapId}) {
    final value = {
      'encounterId': encounterId,
      'itemId': itemId,
      'itemVersion': 1,
      'quantity': 1,
      'locationId': null,
      'outingId': null,
      'source': noteId == null ? 'manual' : 'mapping',
      'bundleId': null,
      'bundleVersion': null,
      'mapId': mapId,
      'noteId': noteId,
      'labResult': null,
      'lot': null,
      'expiry': null,
      'allergyOverride': null,
    };
    return {
      'changeId': uuid(),
      'seq': ++seq,
      'entity': entityOrder,
      'recordId': uuid(),
      'op': 'create',
      'value': value,
      'valueHash': valueHash(value),
      'baseVersion': 0,
      'deviceTime': now.toIso8601String(),
      'clockVerified': true,
    };
  }

  Future<Map<String, Object?>> sendAsBo(Map<String, Object?> c) async {
    final body = await server.handle('bo', teamB, 'POST', '/v1/sync/push', {
      'deviceId': 'dev-bo',
      'clock': {'deviceTime': now.toIso8601String()},
      'unsynced': {'counts': <String, Object?>{}},
      'changes': [c],
    }) as Map<String, Object?>;
    return (body['results']! as List).single as Map<String, Object?>;
  }

  test('an order naming another team’s visit is refused as the API refuses it', () async {
    final patientA = server.seedPatient(preferredName: 'Demo Ash', team: teamA);
    final visitA = server.seed(entityEncounter, {'kind': 'medical', 'patientId': patientA}, by: 'ana', team: teamA);
    final r = await sendAsBo(order(visitA, presetsB['item.gauze']!));
    expect(r, allOf(containsPair('status', 'rejected'), containsPair('reason', 'stale_reference')));
    expect(r['details'], {'problem': 'encounter_missing'});
    expect(server.movements, isEmpty, reason: 'nothing of stock moves for a refused order');
  });

  test('an order naming another team’s note is refused as the API refuses it', () async {
    final visitB = server.seed(entityEncounter, {'kind': 'medical'}, by: 'bo', team: teamB);
    final visitA = server.seed(entityEncounter, {'kind': 'medical'}, by: 'ana', team: teamA);
    final noteA = server.seed(entityNote, {
      'encounterId': visitA,
      'noteTypeKey': testNote.key,
      'noteTypeVersion': testNote.version,
      'data': const {'care.plan': 'Demo: dressing changed'},
    }, by: 'ana', team: teamA);
    final r = await sendAsBo(
      order(visitB, presetsB['item.gauze']!, noteId: noteA, mapId: presetsB['field_supply_map.wound_care_dressing_applied']),
    );
    expect(r, allOf(containsPair('status', 'rejected'), containsPair('reason', 'stale_reference')));
    expect(r['details'], {'problem': 'encounter_note_missing'});
  });
}

// Review B probe (not for commit): a change naming its sender's own held create by an ID in capitals,
// on the phone's test server. The API holds it with that create ('awaiting_review': apply.ts
// heldCreate reads quarantine_items.record_id, a uuid column, so the case it was written in does not
// matter); see trace-await.json steps 16 and 17 (zz-review-b-diff.test.ts, DIFF_MODE=await). Every
// person and value is made up.
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/sync/canonical_json.dart';
import 'package:sineobex_field/sync/entities.dart';
import 'package:uuid/uuid.dart';

import '../presets/platform_presets.dart';
import '../sync/fake_server.dart';
import '../sync/test_note_types.dart';

void main() {
  const team = '11111111-1111-4111-8111-111111111111';
  final now = DateTime.utc(2026, 11, 2, 12);
  late FakeSyncServer server;
  late Map<String, String> presets;
  var seq = 0;
  String uuid() => const Uuid().v4();

  setUp(() async {
    server = FakeSyncServer(now: () => now);
    server.homeTeam = team;
    // Kim charts under no credential (her Medical note is held at the gate); Nell charts and may not
    // register a patient (her patient is held for permission).
    server.permissions['kim'] = {...FakeSyncServer.healthcareStaff};
    server.credentials['kim'] = 'none';
    server.permissions['nell'] = {'encounters.chart'};
    server.credentials['nell'] = 'attending';
    for (final user in ['kim', 'nell']) {
      await server.handle(user, team, 'POST', '/v1/devices', {
        'deviceId': 'dev-$user',
        'platform': 'android',
        'appVersion': 'test',
        'publicKey': 'key-dev-$user',
      });
    }
    presets = givePlatformPresets(server, team);
  });

  Map<String, Object?> change(String entity, Map<String, Object?> value, {String op = 'create', String? id, String? field}) => {
    'changeId': uuid(),
    'seq': ++seq,
    'entity': entity,
    'recordId': id ?? uuid(),
    'op': op,
    'field': ?field,
    'value': value,
    'valueHash': valueHash(value),
    'baseVersion': 0,
    'deviceTime': now.toIso8601String(),
    'clockVerified': true,
  };

  Future<Map<String, Object?>> send(String user, Map<String, Object?> c) async {
    final body = await server.handle(user, team, 'POST', '/v1/sync/push', {
      'deviceId': 'dev-$user',
      'clock': {'deviceTime': now.toIso8601String()},
      'unsynced': {'counts': <String, Object?>{}},
      'changes': [c],
    }) as Map<String, Object?>;
    return (body['results']! as List).single as Map<String, Object?>;
  }

  test('an order naming its sender’s held note in capitals waits with it, as the API holds it', () async {
    final patient = server.seedPatient(preferredName: 'Demo Ash', team: team);
    final visit = server.seed(entityEncounter, {'kind': 'medical', 'patientId': patient}, by: 'kim', team: team);
    final note = change(entityNote, {
      'encounterId': visit,
      'noteTypeKey': testMedical.key,
      'noteTypeVersion': testMedical.version,
      'data': const {'care.plan': 'Demo: plan'},
    });
    expect(await send('kim', note), allOf(containsPair('reason', 'permission'), containsPair('quarantined', true)));
    final order = change(entityOrder, {
      'encounterId': visit,
      'itemId': presets['item.gauze'],
      'itemVersion': 1,
      'quantity': 1,
      'locationId': null,
      'outingId': null,
      'source': 'mapping',
      'bundleId': null,
      'bundleVersion': null,
      'mapId': presets['field_supply_map.wound_care_dressing_applied'],
      'noteId': (note['recordId']! as String).toUpperCase(),
      'labResult': null,
      'lot': null,
      'expiry': null,
      'allergyOverride': null,
    });
    expect(
      await send('kim', order),
      allOf(containsPair('reason', 'awaiting_review'), containsPair('quarantined', true)),
    );
  });

  test('an alert naming its sender’s held patient in capitals waits with it, as the API holds it', () async {
    final patient = change(entityPatient, {
      'preferredName': 'Demo Fern',
      'consent': {
        'id': uuid(),
        'decision': 'given',
        'method': 'verbal',
        'scriptVersion': '2026-10-1',
        'language': 'en',
      },
      'privacyNotice': {'id': uuid(), 'decision': 'acknowledged'},
    });
    expect(await send('nell', patient), allOf(containsPair('reason', 'permission'), containsPair('quarantined', true)));
    final alert = change(entityPatientAlert, {
      'patientId': (patient['recordId']! as String).toUpperCase(),
      'kind': 'clinical',
      'text': 'Demo: marked',
      'sensitive': true,
    });
    expect(
      await send('nell', alert),
      allOf(containsPair('reason', 'awaiting_review'), containsPair('quarantined', true)),
    );
  });

  test('(pre-existing) a visit naming its sender’s held patient in capitals waits with it too', () async {
    final patient = change(entityPatient, {
      'preferredName': 'Demo Gale',
      'consent': {
        'id': uuid(),
        'decision': 'given',
        'method': 'verbal',
        'scriptVersion': '2026-10-1',
        'language': 'en',
      },
      'privacyNotice': {'id': uuid(), 'decision': 'acknowledged'},
    });
    expect(await send('nell', patient), allOf(containsPair('reason', 'permission'), containsPair('quarantined', true)));
    final visit = change(entityEncounter, {
      'kind': 'medical',
      'patientId': (patient['recordId']! as String).toUpperCase(),
    });
    expect(
      await send('nell', visit),
      allOf(containsPair('reason', 'awaiting_review'), containsPair('quarantined', true)),
    );
  });
}

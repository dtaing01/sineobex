// Review B probe (not for commit): a change naming its sender's own create that a reviewer has
// already rejected. The API's heldCreate reads only a pending item (apply.ts 676-681: status =
// 'pending'), so the change is refused stale_reference, not held; the phone keeps it and shows it.
// Every person and value is made up.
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

  Map<String, Object?> patientCreate(String name) => change(entityPatient, {
    'preferredName': name,
    'consent': {'id': uuid(), 'decision': 'given', 'method': 'verbal', 'scriptVersion': '2026-10-1', 'language': 'en'},
    'privacyNotice': {'id': uuid(), 'decision': 'acknowledged'},
  });

  test('an order naming its sender’s note a reviewer rejected is refused, as the API refuses it', () async {
    final patient = server.seedPatient(preferredName: 'Demo Ash', team: team);
    final visit = server.seed(entityEncounter, {'kind': 'medical', 'patientId': patient}, by: 'kim', team: team);
    final note = change(entityNote, {
      'encounterId': visit,
      'noteTypeKey': testMedical.key,
      'noteTypeVersion': testMedical.version,
      'data': const {'care.plan': 'Demo: plan'},
    });
    expect(await send('kim', note), allOf(containsPair('reason', 'permission'), containsPair('quarantined', true)));
    server.rejectHeld(note['changeId']! as String);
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
      'noteId': note['recordId'],
      'labResult': null,
      'lot': null,
      'expiry': null,
      'allergyOverride': null,
    });
    final answer = await send('kim', order);
    printOnFailure('$answer');
    expect(answer, allOf(containsPair('status', 'rejected'), containsPair('reason', 'stale_reference')));
    expect(answer['quarantined'], isNull);
  });

  test('an alert naming its sender’s patient a reviewer rejected is refused, as the API refuses it', () async {
    final patient = patientCreate('Demo Fern');
    expect(await send('nell', patient), allOf(containsPair('reason', 'permission'), containsPair('quarantined', true)));
    server.rejectHeld(patient['changeId']! as String);
    final alert = change(entityPatientAlert, {
      'patientId': patient['recordId'],
      'kind': 'clinical',
      'text': 'Demo: marked',
      'sensitive': false,
    });
    final answer = await send('nell', alert);
    printOnFailure('$answer');
    expect(answer, allOf(containsPair('status', 'rejected'), containsPair('reason', 'stale_reference')));
    expect(answer['quarantined'], isNull);
  });

  test('(pre-existing) a visit naming its sender’s patient a reviewer rejected is refused too', () async {
    final patient = patientCreate('Demo Gale');
    expect(await send('nell', patient), allOf(containsPair('reason', 'permission'), containsPair('quarantined', true)));
    server.rejectHeld(patient['changeId']! as String);
    final visit = change(entityEncounter, {'kind': 'medical', 'patientId': patient['recordId']});
    final answer = await send('nell', visit);
    printOnFailure('$answer');
    expect(answer, allOf(containsPair('status', 'rejected'), containsPair('reason', 'stale_reference')));
    expect(answer['quarantined'], isNull);
  });
  test('an order naming its sender’s note held in another team is refused, as the API refuses it', () async {
    const teamB = '22222222-2222-4222-8222-222222222222';
    await server.handle('kim', teamB, 'POST', '/v1/devices', {
      'deviceId': 'dev-kim-b',
      'platform': 'android',
      'appVersion': 'test',
      'publicKey': 'key-dev-kim-b',
    });
    final presetsB = givePlatformPresets(server, teamB);
    final patientA = server.seedPatient(preferredName: 'Demo Ash', team: team);
    final visitA = server.seed(entityEncounter, {'kind': 'medical', 'patientId': patientA}, by: 'kim', team: team);
    final patientB = server.seedPatient(preferredName: 'Demo Birch', team: teamB);
    final visitB = server.seed(entityEncounter, {'kind': 'medical', 'patientId': patientB}, by: 'kim', team: teamB);
    final note = change(entityNote, {
      'encounterId': visitA,
      'noteTypeKey': testMedical.key,
      'noteTypeVersion': testMedical.version,
      'data': const {'care.plan': 'Demo: plan'},
    });
    expect(await send('kim', note), allOf(containsPair('reason', 'permission'), containsPair('quarantined', true)));
    final order = change(entityOrder, {
      'encounterId': visitB,
      'itemId': presetsB['item.gauze'],
      'itemVersion': 1,
      'quantity': 1,
      'locationId': null,
      'outingId': null,
      'source': 'mapping',
      'bundleId': null,
      'bundleVersion': null,
      'mapId': presetsB['field_supply_map.wound_care_dressing_applied'],
      'noteId': note['recordId'],
      'labResult': null,
      'lot': null,
      'expiry': null,
      'allergyOverride': null,
    });
    final body = await server.handle('kim', teamB, 'POST', '/v1/sync/push', {
      'deviceId': 'dev-kim-b',
      'clock': {'deviceTime': now.toIso8601String()},
      'unsynced': {'counts': <String, Object?>{}},
      'changes': [order],
    }) as Map<String, Object?>;
    final answer = (body['results']! as List).single as Map<String, Object?>;
    printOnFailure('$answer');
    // apply.ts heldCreate reads team_id = the sender's team: team A's held note is none of team B's.
    expect(answer, allOf(containsPair('status', 'rejected'), containsPair('reason', 'stale_reference')));
    expect(answer['quarantined'], isNull);
  });
}

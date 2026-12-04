// Review B probe (not for commit): the test server's decision helpers against review.ts
// decideQuarantine, which answers 404 for an item it does not hold and 409 already_decided for one
// decided before. Every person and value is made up.
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/sync/canonical_json.dart';
import 'package:sineobex_field/sync/entities.dart';
import 'package:uuid/uuid.dart';

import '../sync/fake_server.dart';

void main() {
  const team = '11111111-1111-4111-8111-111111111111';
  final now = DateTime.utc(2026, 11, 2, 12);
  late FakeSyncServer server;
  var seq = 0;
  String uuid() => const Uuid().v4();

  setUp(() async {
    server = FakeSyncServer(now: () => now);
    server.homeTeam = team;
    server.permissions['nell'] = {'encounters.chart'};
    server.credentials['nell'] = 'attending';
    await server.handle('nell', team, 'POST', '/v1/devices', {
      'deviceId': 'dev-nell',
      'platform': 'android',
      'appVersion': 'test',
      'publicKey': 'key-dev-nell',
    });
  });

  Future<Map<String, Object?>> heldPatient() async {
    final value = {
      'preferredName': 'Demo Fern',
      'consent': {'id': uuid(), 'decision': 'given', 'method': 'verbal', 'scriptVersion': '2026-10-1', 'language': 'en'},
      'privacyNotice': {'id': uuid(), 'decision': 'acknowledged'},
    };
    final c = {
      'changeId': uuid(),
      'seq': ++seq,
      'entity': entityPatient,
      'recordId': uuid(),
      'op': 'create',
      'value': value,
      'valueHash': valueHash(value),
      'baseVersion': 0,
      'deviceTime': now.toIso8601String(),
      'clockVerified': true,
    };
    await server.handle('nell', team, 'POST', '/v1/sync/push', {
      'deviceId': 'dev-nell',
      'clock': {'deviceTime': now.toIso8601String()},
      'unsynced': {'counts': <String, Object?>{}},
      'changes': [c],
    });
    return c;
  }

  test('deciding a change it never held', () {
    expect(() => server.acceptHeld(uuid()), throwsA(isA<TypeError>()));
    expect(() => server.rejectHeld(uuid()), throwsA(isA<TypeError>()));
  });

  test('accepting a change twice', () async {
    final c = await heldPatient();
    expect(server.acceptHeld(c['changeId']! as String)['status'], 'accepted');
    expect(() => server.acceptHeld(c['changeId']! as String), throwsA(isA<TypeError>()));
  });

  test('accepting a change after rejecting it: the API answers 409 already_decided', () async {
    final c = await heldPatient();
    server.rejectHeld(c['changeId']! as String);
    final outcome = server.acceptHeld(c['changeId']! as String);
    printOnFailure('$outcome');
    expect(outcome['status'], isNot('accepted'));
  });
}

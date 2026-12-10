// Verification probe for I1b-fix3, check 3, through the test server (not committed): the twin of
// zz-ver3-twice.test.ts. The same changes handed over twice in a row and again after a reviewer's
// accept (the test server answers one request at a time, so "at once" is the API's alone). Every
// person and value is made up. Writes a JSON summary.
import 'dart:convert';
import 'dart:io';

import 'package:cryptography/cryptography.dart' show Ed25519, SimpleKeyPair;
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/sync/canonical_json.dart';
import 'package:sineobex_field/sync/entities.dart';

import '../presets/platform_presets.dart';
import 'fake_server.dart';

void main() {
  const team = '5a1f0c2e-8b7d-4e6a-9c3b-1d2e3f4a5b6c';
  const admin = 'ad000000-0000-4000-8000-0000000000ad';
  const eve = 'e0000000-0000-4000-8000-0000000000e0';
  final now = DateTime.utc(2026, 10, 22, 15);
  final out = Platform.environment['TWICE_OUT'] ?? 'twice-fake.json';
  var ids = 0;
  var seq = 0;
  String uuid() => 'f0f00000-0000-4000-8000-${(++ids).toString().padLeft(12, '0')}';

  test('ver3 twice through the test server', () async {
    final server = FakeSyncServer(now: () => now);
    server.permissions[admin] = {...FakeSyncServer.healthcareStaff, 'team.manage_users'};
    server.permissions[eve] = FakeSyncServer.healthcareStaff;
    final presets = givePlatformPresets(server, team);
    final keys = <String, SimpleKeyPair>{};
    Future<void> register(String u) async {
      final k = await Ed25519().newKeyPair();
      keys[u] = k;
      await server.handle(u, team, 'POST', '/v1/devices', {
        'deviceId': 'dev-$u',
        'platform': 'android',
        'appVersion': 'test',
        'publicKey': base64Url.encode((await k.extractPublicKey()).bytes),
      });
    }

    Map<String, Object?> change(String entity, String op, Object? value) => {
      'changeId': uuid(),
      'seq': ++seq,
      'entity': entity,
      'recordId': uuid(),
      'op': op,
      'value': value,
      'valueHash': valueHash(value),
      'baseVersion': 0,
      'deviceTime': now.toIso8601String(),
      'clockVerified': true,
    };
    Future<List<Map<String, Object?>>> send(List<Map<String, Object?>> changes) async {
      final body =
          await server.handle(eve, team, 'POST', '/v1/sync/push', {
                'deviceId': 'dev-$eve',
                'clock': {'deviceTime': now.toIso8601String()},
                'unsynced': {'counts': <String, Object?>{}},
                'changes': changes,
              })
              as Map<String, Object?>;
      return (body['results']! as List<Object?>).cast<Map<String, Object?>>();
    }

    Future<List<Map<String, Object?>>> handOver(List<Map<String, Object?>> changes) async {
      final payload = {'purpose': 'quarantine', 'deviceId': 'dev-$eve', 'changes': changes};
      final signature = await Ed25519().sign(utf8.encode(canonicalJson(payload)), keyPair: keys[eve]!);
      final body =
          await server.handle(eve, team, 'POST', '/v1/devices/dev-$eve/quarantine', {
                'payload': payload,
                'signature': base64Url.encode(signature.bytes),
              })
              as Map<String, Object?>;
      return (body['results']! as List<Object?>).cast<Map<String, Object?>>();
    }

    List<Object?> answers(List<Map<String, Object?>> results) => [
      for (final r in results) {'changeId': r['changeId'], 'status': r['status'], 'hash': r['hash'], 'details': r['details']},
    ];

    await register(eve);
    await register(admin);
    final patient = server.seedPatient(preferredName: 'Demo Hazel');
    final visit = change(entityEncounter, 'create', {'kind': 'medical', 'patientId': patient});
    expect([for (final r in await send([visit])) r['status']], ['accepted']);
    Map<String, Object?> gauze(int quantity) => {
      'encounterId': visit['recordId'],
      'itemId': presets['item.gauze'],
      'itemVersion': 1,
      'quantity': quantity,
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
    };
    final x = change(entityOrder, 'create', gauze(1));
    expect([for (final r in await send([x])) r['status']], ['accepted']);
    final y = change(entityOrder, 'create', gauze(2));
    final both = [x, y];
    String name(Object? h) => h == x['valueHash'] ? '#X' : (h == y['valueHash'] ? '#Y' : '$h');
    List<Object?> said(List<Map<String, Object?>> results) => [
      for (final r in results) [r['status'], name(r['hash'])],
    ];
    Map<String, Object?> state() => {
      'items': [
        for (final c in both)
          if (server.quarantine.containsKey(c['changeId']))
            [c == x ? 'X' : 'Y', server.rejectedHeld.contains(c['changeId']) ? 'rejected' : 'pending'],
      ],
      'receipts': [
        for (final c in both)
          if (server.receipts[c['changeId']] != null)
            [c == x ? 'X' : 'Y', server.receipts[c['changeId']]!.status, name(server.receipts[c['changeId']]!.hash)],
      ],
      'chart': [for (final c in both) if (server.records.containsKey(c['recordId'])) c == x ? 'X' : 'Y'],
    };
    final steps = <String, Object?>{};
    server.removedUsers.add(eve);
    steps['first'] = said(await handOver(both));
    steps['afterFirst'] = state();
    steps['second'] = said(await handOver(both));
    steps['afterSecond'] = state();
    try {
      server.acceptHeld(y['changeId']! as String, by: admin);
      steps['accept'] = 200;
    } on Object catch (e) {
      steps['accept'] = '$e';
    }
    steps['afterAccept'] = state();
    steps['afterAcceptHandOver'] = said(await handOver(both));
    steps['afterFourth'] = state();
    File(out).writeAsStringSync(const JsonEncoder.withIndent(' ').convert(steps));
    // ignore: avoid_print
    print('TWICE ${jsonEncode(steps)}');
  });
}

// I1b-fix3's probe of the brief's second try through the test server (not committed), the API
// probe's "2" (services/api/test/zz-f1-stays.test.ts): a hand-over whose answer is lost, then a
// re-invite and a push of the same changes, then a reviewer's decision and a second removal and
// hand-over. (The first try, a push racing the hand-over, needs two transactions at once; the test
// server answers one request at a time.) Every person and value is made up. Writes a JSON summary.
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
  final out = Platform.environment['STAYS_OUT'] ?? 'f1-stays-fake.json';
  var ids = 0;
  var seq = 0;
  String uuid() => 'f0f00000-0000-4000-8000-${(++ids).toString().padLeft(12, '0')}';

  test('2 through the test server', () async {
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
    final taken = change(entityOrder, 'create', gauze(1));
    expect([for (final r in await send([taken])) r['status']], ['accepted']);
    final toAccept = change(entityOrder, 'create', gauze(2));
    final toReject = change(entityOrder, 'create', gauze(3));
    final all = [taken, toAccept, toReject];
    Map<String, Object?> state(Map<String, Object?> c) {
      final id = c['changeId']! as String;
      final r = server.receipts[id];
      return {
        'receipt': r == null ? null : [r.status, r.hash == c['valueHash'] ? 'its hash' : 'another hash'],
        'held': server.quarantine.containsKey(id)
            ? (server.rejectedHeld.contains(id) ? 'rejected' : 'pending')
            : null,
        'inChart': server.records.containsKey(c['recordId']),
      };
    }

    Map<String, Object?> snapshot() => {
      'taken': state(taken),
      'toAccept': state(toAccept),
      'toReject': state(toReject),
    };
    final steps = <String, Object?>{};
    server.removedUsers.add(eve);
    steps['firstHandOver'] = [for (final r in await handOver(all)) r['status']];
    steps['afterFirstHandOver'] = snapshot();
    server.removedUsers.remove(eve);
    steps['pushAfterReinvite'] = answers(await send(all));
    steps['afterPush'] = snapshot();
    final decisions = <Object?>[];
    try {
      server.acceptHeld(toAccept['changeId']! as String, by: admin);
      decisions.add(200);
    } on Object catch (e) {
      decisions.add('$e');
    }
    try {
      server.rejectHeld(toReject['changeId']! as String);
      decisions.add(200);
    } on Object catch (e) {
      decisions.add('$e');
    }
    steps['decisions'] = decisions;
    steps['afterDecisions'] = snapshot();
    steps['pushAfterDecisions'] = answers(await send(all));
    server.removedUsers.add(eve);
    steps['secondHandOver'] = answers(await handOver(all));
    steps['afterSecondHandOver'] = snapshot();
    File(out).writeAsStringSync(const JsonEncoder.withIndent(' ').convert(steps));
    // ignore: avoid_print
    print('TRY 2 ${jsonEncode(steps)}');
  });
}

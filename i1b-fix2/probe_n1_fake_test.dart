// Probe (not committed): what the test server's acceptHeld did before N-1's check, for a handed-over
// change the chart holds, under its own value and under another. Run with the check taken out.
import 'dart:convert';

import 'package:cryptography/cryptography.dart' show Ed25519;
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/sync/canonical_json.dart';
import 'package:sineobex_field/sync/entities.dart';

import 'fake_server.dart';

void main() {
  const team = '5a1f0c2e-8b7d-4e6a-9c3b-1d2e3f4a5b6c';
  const alex = 'a0000000-0000-4000-8000-00000000000a';
  const admin = 'ad000000-0000-4000-8000-0000000000ad';
  final now = DateTime.utc(2026, 10, 22, 15);
  var ids = 0;
  var seq = 0;
  String uuid() => 'f0f00000-0000-4000-8000-${(++ids).toString().padLeft(12, '0')}';

  test('probe', () async {
    final server = FakeSyncServer(now: () => now);
    server.permissions[admin] = {...FakeSyncServer.healthcareStaff, 'team.manage_users'};
    final keys = await Ed25519().newKeyPair();
    await server.handle(alex, team, 'POST', '/v1/devices', {
      'deviceId': 'dev-alex',
      'platform': 'android',
      'appVersion': 'test',
      'publicKey': base64Url.encode((await keys.extractPublicKey()).bytes),
    });
    Map<String, Object?> change(Object? value, String recordId) => {
      'changeId': uuid(),
      'seq': ++seq,
      'entity': entityPatient,
      'recordId': recordId,
      'op': 'set',
      'field': 'usualArea',
      'value': value,
      'valueHash': valueHash(value),
      'baseVersion': 1,
      'deviceTime': now.toIso8601String(),
      'clockVerified': true,
    };
    final charted = [
      for (var i = 0; i < 2; i++)
        change('Demo: Oak Street lot', server.seedPatient(usualArea: 'Demo: Elm Street underpass')),
    ];
    await server.handle(alex, team, 'POST', '/v1/sync/push', {
      'deviceId': 'dev-alex',
      'clock': {'deviceTime': now.toIso8601String()},
      'unsynced': {'counts': <String, Object?>{}},
      'changes': charted,
    });
    server.removedUsers.add(alex);
    final [same, taken] = charted;
    final other = {...taken, 'value': 'Demo: south lot', 'valueHash': valueHash('Demo: south lot')};
    final payload = {'purpose': 'quarantine', 'deviceId': 'dev-alex', 'changes': [same, other]};
    final signature = await Ed25519().sign(utf8.encode(canonicalJson(payload)), keyPair: keys);
    await server.handle(alex, team, 'POST', '/v1/devices/dev-alex/quarantine', {
      'payload': payload,
      'signature': base64Url.encode(signature.bytes),
    });
    for (final c in [same, other]) {
      final id = c['changeId']! as String;
      final f0 = server.records[c['recordId']]!.fields['usualArea']!;
      final before = (f0.value, f0.version, f0.changeId == id);
      final reviews0 = server.reviews.length;
      final answer = server.acceptHeld(id, by: admin);
      final f = server.records[c['recordId']]!.fields['usualArea']!;
      // ignore: avoid_print
      print('PROBE ${c == same ? 'same' : 'other'}: answer $answer; field before $before after '
          '${(f.value, f.version, f.changeId == id)}; receipt ${server.receipts[id]!.status} '
          'hash is the push\'s ${server.receipts[id]!.hash == valueHash('Demo: Oak Street lot')}; '
          'still held ${server.quarantine.containsKey(id)}; reviews opened ${server.reviews.length - reviews0}');
    }
  });
}

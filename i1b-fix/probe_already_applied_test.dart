// Probe (I1b-fix, outside the cards; not committed). A change the chart already holds, handed over
// again after a removal because its push's answer never reached the phone, is held by the test
// server as the API holds it (devices.ts handOver → apply.ts quarantine, which reads no receipt). The
// decide route then refuses an accept: 409 already_applied, nothing written (review.ts
// decideQuarantine, PL-36's marker). The test server's acceptHeld applies it instead.
//
// Run from apps/mobile after copying this file into test/sync/:
//   flutter test test/sync/probe_already_applied_test.dart
import 'dart:convert';

import 'package:cryptography/cryptography.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/api/transport.dart';
import 'package:sineobex_field/sync/canonical_json.dart';
import 'package:sineobex_field/sync/entities.dart';

import 'fake_server.dart';

void main() {
  const team = '5a1f0c2e-8b7d-4e6a-9c3b-1d2e3f4a5b6c';
  const alex = 'a0000000-0000-4000-8000-00000000000a';
  const changeId = 'f0f00000-0000-4000-8000-000000000001';
  final now = DateTime.utc(2026, 10, 22, 15);

  for (final (label, handedValue) in [
    ('the same value (the answer lost)', 'Demo: Oak Street lot'),
    ('another value under its ID (PL-36’s fault)', 'Demo: south lot'),
  ]) {
    test('probe: accepting a hand-over of a change the chart already holds: $label', () async {
      final server = FakeSyncServer(now: () => now);
      final algorithm = Ed25519();
      final keys = await algorithm.newKeyPair();
      final publicKey = await keys.extractPublicKey();
      await server.handle(alex, team, 'POST', '/v1/devices', {
        'deviceId': 'dev-alex',
        'platform': 'android',
        'appVersion': 'test',
        'publicKey': base64Url.encode(publicKey.bytes),
      });
      final p = server.seedPatient(usualArea: 'Demo: Elm Street underpass');
      Map<String, Object?> change(String value) => {
        'changeId': changeId,
        'seq': 1,
        'entity': entityPatient,
        'recordId': p,
        'op': 'set',
        'field': 'usualArea',
        'value': value,
        'valueHash': valueHash(value),
        'baseVersion': 1,
        'deviceTime': now.toIso8601String(),
        'clockVerified': true,
      };
      final pushed =
          await server.handle(alex, team, 'POST', '/v1/sync/push', {
                'deviceId': 'dev-alex',
                'clock': {'deviceTime': now.toIso8601String()},
                'unsynced': {'counts': <String, Object?>{}},
                'changes': [change('Demo: Oak Street lot')],
              })
              as Map<String, Object?>;
      final pushedStatus = ((pushed['results']! as List).single as Map)['status'];
      expect(pushedStatus, 'accepted');
      final versionBefore = server.records[p]!.fields['usualArea']!.version;

      // The phone never heard; Alex is removed; the phone hands the change over, signed.
      server.removedUsers.add(alex);
      final payload = {
        'purpose': 'quarantine',
        'deviceId': 'dev-alex',
        'changes': [change(handedValue)],
      };
      final signature = await algorithm.sign(utf8.encode(canonicalJson(payload)), keyPair: keys);
      final handed =
          await server.handle(alex, team, 'POST', '/v1/devices/dev-alex/quarantine', {
                'payload': payload,
                'signature': base64Url.encode(signature.bytes),
              })
              as Map<String, Object?>;
      // ignore: avoid_print
      print('hand-over answered: ${handed['results']}');
      // ignore: avoid_print
      print('held: ${server.quarantine.containsKey(changeId)}, receipt: ${server.receipts[changeId]?.status}');
      expect(server.quarantine.containsKey(changeId), isTrue, reason: 'held, as the API holds it');

      // The decide route: 409 already_applied, nothing written. The test server:
      Object? answered;
      try {
        answered = server.acceptHeld(changeId);
      } catch (e) {
        answered = e;
      }
      final field = server.records[p]!.fields['usualArea']!;
      // ignore: avoid_print
      print(
        'acceptHeld answered: $answered; usualArea now "${field.value}" at version ${field.version} '
        '(was $versionBefore); still held: ${server.quarantine.containsKey(changeId)}; '
        'receipt now: ${server.receipts[changeId]?.status}',
      );
      expect(answered, isA<ApiException>().having((e) => e.code, 'code', 'already_applied'));
      expect([field.value, field.version], ['Demo: Oak Street lot', versionBefore]);
    });
  }
}

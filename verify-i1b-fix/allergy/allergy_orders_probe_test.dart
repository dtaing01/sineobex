import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/orders/allergy_check.dart' show allergyMatches;
import 'package:sineobex_field/sync/canonical_json.dart';
import 'package:sineobex_field/sync/entities.dart';

import '../presets/platform_presets.dart';
import '../sync/fake_server.dart';

// Verification probe (I1b-fix, check 5): every allergyMatches vector through an order pushed to the
// test server, as services/api/test/zz-ver-allergy-orders.test.ts pushes it to the API. Every person
// and reason is made up.
void main() {
  const team = '5a1f0c2e-8b7d-4e6a-9c3b-1d2e3f4a5b6c';
  const alex = 'a0000000-0000-4000-8000-00000000000a';
  const admin = 'ad000000-0000-4000-8000-0000000000ad';
  final now = DateTime.utc(2026, 10, 22, 15);
  var seq = 0;
  var ids = 0;
  String uuid() => 'f0f00000-0000-4000-8000-${(++ids).toString().padLeft(12, '0')}';

  test('records each vector case through an order', () async {
    final server = FakeSyncServer(now: () => now);
    Future<void> register(String user) => server.handle(user, team, 'POST', '/v1/devices', {
      'deviceId': 'dev-$user',
      'platform': 'android',
      'appVersion': 'test',
      'publicKey': 'key-$user',
    });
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
    Future<List<Map<String, Object?>>> send(String user, List<Map<String, Object?>> changes) async {
      final body =
          await server.handle(user, team, 'POST', '/v1/sync/push', {
                'deviceId': 'dev-$user',
                'clock': {'deviceTime': now.toIso8601String()},
                'unsynced': {'counts': <String, Object?>{}},
                'changes': changes,
              })
              as Map<String, Object?>;
      return (body['results']! as List<Object?>).cast<Map<String, Object?>>();
    }

    for (final user in [alex, admin]) {
      await register(user);
    }
    server.credentials[admin] = 'none';
    server.permissions[admin] = {...FakeSyncServer.healthcareStaff, 'team.manage_users'};
    final presets = givePlatformPresets(server, team);

    final vectors =
        jsonDecode(File(Platform.environment['ALLERGY_CASES'] ?? '../../packages/contract/test-vectors/allergy-check.json').readAsStringSync())
            as Map<String, Object?>;
    final cases = ((vectors['cases']! as Map<String, Object?>)['allergyMatches']! as List<Object?>)
        .cast<Map<String, Object?>>();
    final out = <Object?>[];
    for (final (k, c) in cases.indexed) {
      final input = c['input']! as Map<String, Object?>;
      final terms = (input['allergenTerms']! as List<Object?>).cast<String>();
      final item = server.addPreset(team, 'item', {
        'name': input['itemName'],
        'categoryId': presets['order_category.otc'],
        'unit': 'tablet',
        'medical': true,
        'captureLot': false,
        'result': null,
        if (terms.isNotEmpty) 'allergenTerms': terms,
      });
      final patient = server.seedPatient(preferredName: 'Demo V$k');
      final idOf = <String, String>{};
      for (final a in (input['allergies']! as List<Object?>).cast<Map<String, Object?>>()) {
        idOf[a['id']! as String] = server.seed(entityAllergy, {'patientId': patient, 'substance': a['substance']});
      }
      for (final a in (input['allergies']! as List<Object?>).cast<Map<String, Object?>>()) {
        if (a['status'] != 'entered_in_error') continue;
        final mark = change(
          entityAllergy,
          'set',
          {'reason': 'Demo: recorded on the wrong patient'},
          recordId: idOf[a['id']]!,
          field: 'enteredInError',
        );
        expect([for (final r in await send(admin, [mark])) r['status']], ['accepted']);
      }
      final visit = server.seed(entityEncounter, {'kind': 'medical', 'patientId': patient}, by: alex);
      final pure = allergyMatches(
        itemName: input['itemName']! as String,
        allergenTerms: terms,
        allergies: [
          for (final a in (input['allergies']! as List<Object?>).cast<Map<String, Object?>>())
            (id: a['id']! as String, substance: a['substance']! as String, active: a['status'] == 'active'),
        ],
      );
      final expected = [for (final id in ((c['expected'] as List<Object?>?)?.cast<String>() ?? pure)) idOf[id]!];
      final all = idOf.values.toList();
      final tries = <(String, List<String>?)>[
        ('no override', null),
        ('override the expected', expected.isNotEmpty ? expected : null),
        ('override every allergy', all.isNotEmpty ? all : null),
        ('override all but the first expected', expected.isNotEmpty ? [...all.where((id) => id != expected[0])] : null),
      ];
      final answers = <Object?>[];
      for (final (label, override) in tries) {
        final made = change(entityOrder, 'create', {
          'encounterId': visit,
          'itemId': item,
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
          'allergyOverride': override == null || override.isEmpty
              ? null
              : {'allergyIds': override, 'reason': 'Demo: took it last month with no reaction'},
        });
        final r = (await send(alex, [made])).single;
        answers.add({
          'label': label,
          'sent': override == null || override.isEmpty ? 'none' : override.length,
          'status': r['status'],
          'reason': r['reason'],
          'flags': (r['details'] as Map<String, Object?>?)?['flags'] ?? const <Object?>[],
        });
      }
      out.add({'name': c['name'], 'vector': (c['expected'] as List<Object?>?)?.length, 'pure': pure.length, 'expectedCount': expected.length, 'answers': answers});
      server.archivePreset(team, item);
    }
    File(Platform.environment['ALLERGY_OUT'] ?? '/dev/null').writeAsStringSync(jsonEncode(out));
  });
}

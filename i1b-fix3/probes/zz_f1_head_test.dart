// I1b-fix3's probe of review finding F1 at the unit's head (not committed): the API probe's cells
// (services/api/test/zz-f1-head.test.ts) through the test server, from I1b-fix2's verification probe
// (verify-i1b-fix2/probes/zz_ver_n1_kinds_test.dart). A handed-over change the chart already holds,
// for an order, an alert's end, a flag change, a visit's field and a Complete, each under its own
// value and under another; what the hand-over answers and holds, and what a reject of each held item
// tells its sender. Writes a JSON summary to compare with the API's.
import 'dart:convert';
import 'dart:io';

import 'package:cryptography/cryptography.dart' show Ed25519, SimpleKeyPair;
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/api/transport.dart';
import 'package:sineobex_field/encounters/content_hash.dart';
import 'package:sineobex_field/forms/definition.dart';
import 'package:sineobex_field/sync/canonical_json.dart';
import 'package:sineobex_field/sync/entities.dart';

import '../presets/platform_presets.dart';
import 'fake_server.dart';
import 'test_note_types.dart';

void main() {
  const team = '5a1f0c2e-8b7d-4e6a-9c3b-1d2e3f4a5b6c';
  const admin = 'ad000000-0000-4000-8000-0000000000ad';
  const ana = 'a0000000-0000-4000-8000-0000000000a0';
  final now = DateTime.utc(2026, 10, 22, 15);
  final out = Platform.environment['F1_OUT'] ?? 'f1-head-fake.json';
  var ids = 0;
  var seq = 0;
  String uuid() => 'f0f00000-0000-4000-8000-${(++ids).toString().padLeft(12, '0')}';

  test('F1 at the head by kind through the test server', () async {
    final server = FakeSyncServer(now: () => now);
    server.permissions[admin] = {...FakeSyncServer.healthcareStaff, 'team.manage_users'};
    server.permissions[ana] = FakeSyncServer.healthcareStaff;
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
    Future<List<Map<String, Object?>>> send(String u, List<Map<String, Object?>> changes) async {
      final body =
          await server.handle(u, team, 'POST', '/v1/sync/push', {
                'deviceId': 'dev-$u',
                'clock': {'deviceTime': now.toIso8601String()},
                'unsynced': {'counts': <String, Object?>{}},
                'changes': changes,
              })
              as Map<String, Object?>;
      return (body['results']! as List<Object?>).cast<Map<String, Object?>>();
    }

    Future<Map<String, Object?>> handOver(String u, List<Map<String, Object?>> changes) async {
      final payload = {'purpose': 'quarantine', 'deviceId': 'dev-$u', 'changes': changes};
      final signature = await Ed25519().sign(utf8.encode(canonicalJson(payload)), keyPair: keys[u]!);
      return await server.handle(u, team, 'POST', '/v1/devices/dev-$u/quarantine', {
            'payload': payload,
            'signature': base64Url.encode(signature.bytes),
          })
          as Map<String, Object?>;
    }

    String chartOf(String recordId) {
      final r = server.records[recordId]!;
      return jsonEncode({
        'status': r.status,
        'attributes': r.attributes,
        'fields': {
          for (final e in r.fields.entries) e.key: [e.value.value, e.value.version, e.value.by],
        },
      });
    }

    await register(ana);
    await register(admin);
    final problems = <String>[];
    void check(bool cond, String what) {
      if (!cond) problems.add(what);
    }

    final made = <Map<String, Object?>>[];
    var i = 0;
    for (final kind in ['order', 'alertEnd', 'flag', 'visitField', 'complete']) {
      for (final variant in ['same', 'other']) {
        final patient = server.seedPatient(preferredName: 'Demo P${++i}');
        late Map<String, Object?> c;
        late Object? other;
        String? noteId;
        Future<String> visit() async {
          final v = change(entityEncounter, 'create', {'kind': 'medical', 'patientId': patient});
          final [answer] = await send(ana, [v]);
          check(answer['status'] == 'accepted', '$kind/$variant: visit $answer');
          return v['recordId']! as String;
        }

        switch (kind) {
          case 'order':
            final value = {
              'encounterId': await visit(),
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
            };
            c = change(entityOrder, 'create', value);
            other = {...value, 'quantity': 2};
          case 'alertEnd':
            final alert = change(entityPatientAlert, 'create', {
              'patientId': patient,
              'kind': 'safety',
              'text': 'Demo: ask before any exam',
              'sensitive': false,
            });
            final [answer] = await send(ana, [alert]);
            check(answer['status'] == 'accepted', '$kind/$variant: alert $answer');
            c = change(
              entityPatientAlert,
              'set',
              {'reason': 'Demo: moved indoors last week'},
              recordId: alert['recordId']! as String,
              field: 'ended',
            );
            other = {'reason': 'Demo: another reason'};
          case 'flag':
            final value = {
              'patientId': patient,
              'flagId': presets['flag.high'],
              'action': 'set',
              'reason': 'Demo: seen unwell twice',
            };
            c = change(entityFlagChange, 'create', value);
            other = {...value, 'reason': 'Demo: another reason'};
          case 'visitField':
            c = change(entityEncounter, 'set', 'Demo: by the river', recordId: await visit(), field: 'locationText');
            other = 'Demo: under the bridge';
          case 'complete':
            final v = await visit();
            const answers = {'care.plan': 'Demo: dressing changed'};
            final note = change(entityNote, 'create', {
              'encounterId': v,
              'noteTypeKey': testNote.key,
              'noteTypeVersion': testNote.version,
              'data': answers,
            });
            final [answer] = await send(ana, [note]);
            check(answer['status'] == 'accepted', '$kind/$variant: note $answer');
            noteId = note['recordId']! as String;
            final value = {
              'noteId': noteId,
              'act': 'complete',
              'contentHash': noteContentHash(
                noteId: noteId,
                encounterId: v,
                patientId: patient,
                summary: null,
                definition: NoteTypeDef.fromJson(server.noteTypes[(testNote.key, testNote.version)]!),
                answers: answers,
              ),
              'claimedCredential': null,
              'statementVersion': 'complete-2026-11',
            };
            c = change(entitySignoff, 'create', value);
            other = {...value, 'statementVersion': 'complete-2026-10'};
        }
        final [pushed] = await send(ana, [c]);
        check(pushed['status'] == 'accepted', '$kind/$variant: push $pushed');
        final handed = variant == 'same' ? c : {...c, 'value': other, 'valueHash': valueHash(other)};
        made.add({
          'kind': kind,
          'variant': variant,
          'change': c,
          'handed': handed,
          'patient': patient,
          'noteId': noteId,
          'before': chartOf((noteId ?? c['recordId'])! as String),
        });
      }
    }

    server.removedUsers.add(ana);
    final handedOver = await handOver(ana, [for (final m in made) m['handed']! as Map<String, Object?>]);
    final handResults = (handedOver['results']! as List<Object?>).cast<Map<String, Object?>>();

    final cells = <Map<String, Object?>>[];
    for (final (n, m) in made.indexed) {
      final c = m['change']! as Map<String, Object?>;
      final handed = m['handed']! as Map<String, Object?>;
      final changeId = c['changeId']! as String;
      final chartId = (m['noteId'] ?? c['recordId'])! as String;
      final label = '${m['kind']}/${m['variant']}';
      final cell = <String, Object?>{'label': label, 'kind': m['kind'], 'variant': m['variant']};
      cell['handOver'] = [
        handResults[n]['status'],
        handResults[n]['hash'] == handed['valueHash'] ? 'its own hash' : 'another hash',
        handResults[n]['hash'] == c['valueHash'] ? 'the stored hash' : 'not the stored hash',
      ];
      final isHeld = server.quarantine.containsKey(changeId);
      cell['item'] = isHeld ? [server.held[changeId]?.reason, 'pending'] : null;
      if (m['variant'] == 'same') {
        check(handResults[n]['status'] == 'recorded', '$label: answered ${handResults[n]['status']}');
        check(handResults[n]['hash'] == c['valueHash'], '$label: answer names another hash');
        check(!isHeld, '$label: held');
      } else {
        check(handResults[n]['status'] == 'quarantined', '$label: answered ${handResults[n]['status']}');
        check(handResults[n]['hash'] == handed['valueHash'], '$label: held answer names another hash');
        check(isHeld, '$label: not held');
      }
      if (!isHeld) {
        cell['reject'] = 'no item to reject';
        // What the review helpers do with an ID nothing holds: the route would answer 404 for an
        // item that is not there.
        try {
          server.acceptHeld(changeId, by: admin);
          cell['acceptHelper'] = 'applied';
        } on StateError catch (e) {
          cell['acceptHelper'] = 'StateError: ${e.message.split('.').first}';
        } on ApiException catch (e) {
          cell['acceptHelper'] = [e.status, e.code];
        }
      } else {
        final accepts = <Object?>[];
        for (var k = 0; k < 2; k++) {
          final audit = server.serverAudit.length;
          final notices = server.notices.length;
          try {
            server.acceptHeld(changeId, by: admin);
            accepts.add([200, null]);
          } on ApiException catch (e) {
            accepts.add([e.status, e.code]);
          }
          check(server.serverAudit.length == audit, '$label: accept $k wrote an event');
          check(server.notices.length == notices, '$label: accept $k wrote a notice');
        }
        cell['accepts'] = accepts;
        try {
          server.rejectHeld(changeId);
          cell['reject'] = 200;
        } on ApiException catch (e) {
          cell['reject'] = [e.status, e.code];
        }
        cell['itemAfter'] = server.rejectedHeld.contains(changeId) ? 'rejected' : 'pending';
      }
      cell['chartUnchanged'] = chartOf(chartId) == m['before'];
      check(cell['chartUnchanged'] == true, '$label: chart changed');
      cell['notices'] = [
        for (final x in server.notices)
          if (x.userId == ana && (x.recordId == c['recordId'] || (m['noteId'] != null && x.noteId == m['noteId'])))
            [x.kind, x.entity, x.patientId == m['patient']],
      ];
      // The finding's claim: the chart holds this very change, so no not-applied notice is true.
      check(
        m['variant'] != 'same' || (cell['notices']! as List).isEmpty,
        '$label: the chart holds it, yet its sender is told ${jsonEncode(cell['notices'])}',
      );
      cells.add(cell);
    }
    File(out).writeAsStringSync(const JsonEncoder.withIndent(' ').convert({'cells': cells}));
    // ignore: avoid_print
    print('PROBLEMS ${jsonEncode(problems)}');
    for (final c in cells) {
      // ignore: avoid_print
      print('F1 CELL ${jsonEncode(c)}');
    }
    expect(problems, isEmpty);
  });
}

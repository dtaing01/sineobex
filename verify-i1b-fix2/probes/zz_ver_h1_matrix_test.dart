// Verification probe for I1b-fix2's H1 (not committed): the API matrix's cells through the test
// server (services/api/test/zz-ver-h1-matrix.test.ts), every sender, alert and path, without the
// queue, which the test server does not keep (6.3). Writes a JSON summary to compare with the API's.
import 'dart:convert';
import 'dart:io';

import 'package:cryptography/cryptography.dart' show Ed25519, SimpleKeyPair;
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/sync/canonical_json.dart';
import 'package:sineobex_field/sync/entities.dart';

import 'fake_server.dart';

void main() {
  const team = '5a1f0c2e-8b7d-4e6a-9c3b-1d2e3f4a5b6c';
  const admin = 'ad000000-0000-4000-8000-0000000000ad';
  const pat = 'ba000000-0000-4000-8000-0000000000ba';
  const text = 'Demo: a dog sleeps in the tent, ask before opening it';
  const marked = 'Demo: takes daily pills, ask about them in private';
  const endReason = 'Demo: moved indoors last week';
  final now = DateTime.utc(2026, 10, 22, 15);
  final out = Platform.environment['H1_OUT'] ?? 'h1-fake-matrix.json';
  var ids = 0;
  var seq = 0;
  String uuid() => 'f0f00000-0000-4000-8000-${(++ids).toString().padLeft(12, '0')}';
  String user(int i) => 'e0000000-0000-4000-8000-${i.toString().padLeft(12, '0')}';

  const charting = {'patients.view', 'patients.edit', 'encounters.chart'};
  const nonChartSens = {'patients.view', 'patients.edit', 'patients.view_sensitive', 'billing.view_codes'};
  const senders = ['authorSens', 'authorNoSens', 'otherSens', 'otherNoSens', 'noChart', 'noChartSens'];
  const paths = ['push', 'accept', 'reject'];

  bool charts(String k) => !['noChart', 'noChartSens'].contains(k);
  bool shown(String k, bool sensitive) =>
      !sensitive || ['authorSens', 'authorNoSens', 'otherSens', 'noChartSens'].contains(k);

  test('H1 matrix through the test server', () async {
    final server = FakeSyncServer(now: () => now);
    server.permissions[admin] = {...FakeSyncServer.healthcareStaff, 'team.manage_users'};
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

    Map<String, Object?> change(String op, Object? value, {String? recordId, String? field}) => {
      'changeId': uuid(),
      'seq': ++seq,
      'entity': entityPatientAlert,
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

    await register(pat);
    await register(admin);
    final patient = server.seedPatient(preferredName: 'Demo Ash');
    final problems = <String>[];
    void check(bool cond, String what) {
      if (!cond) problems.add(what);
    }

    final cells = <Map<String, Object?>>[];
    var n = 0;
    for (final kind in senders) {
      for (final sensitive in [true, false]) {
        for (final path in paths) {
          final label = '$kind/${sensitive ? 'sensitive' : 'plain'}/$path';
          final m = user(++n);
          await register(m);
          server.permissions[m] = switch (kind) {
            'otherNoSens' => charting,
            'noChart' => FakeSyncServer.chw,
            'noChartSens' => nonChartSens,
            _ => FakeSyncServer.healthcareStaff,
          };
          final author = kind.startsWith('author') ? m : pat;
          final made = change('create', {
            'patientId': patient,
            'kind': 'clinical',
            'text': sensitive ? marked : text,
            'sensitive': sensitive,
          });
          final [madeAnswer] = await send(author, [made]);
          check(madeAnswer['status'] == 'accepted', '$label: alert create $madeAnswer');
          if (kind == 'authorNoSens') server.permissions[m] = charting;
          final alertId = made['recordId']! as String;
          final end = change('set', {'reason': endReason}, recordId: alertId, field: 'ended');
          final willApply = charts(kind) && shown(kind, sensitive);
          final cell = <String, Object?>{
            'label': label,
            'kind': kind,
            'sensitive': sensitive,
            'path': path,
            'expectedOnPush': willApply ? 'applied' : 'held',
          };
          String? heldBy;
          if (path == 'push' || !willApply) {
            final [answer] = await send(m, [end]);
            cell['pushAnswer'] = {
              'status': answer['status'],
              'reason': answer['reason'],
              'quarantined': answer['quarantined'] ?? false,
              'server': answer['server'],
              'details': answer['details'],
            };
            if (willApply) {
              check(answer['status'] == 'accepted', '$label: expected applied, got $answer');
            } else {
              check(
                answer['status'] == 'rejected' && answer['reason'] == 'permission' && answer['quarantined'] == true,
                '$label: expected held, got $answer',
              );
              heldBy = 'push';
            }
          } else {
            server.removedUsers.add(m);
            final handed = await handOver(m, [end]);
            cell['handOver'] = handed['results'];
            heldBy = 'handover';
          }
          cell['heldBy'] = heldBy;
          final changeId = end['changeId']! as String;
          if (path != 'push') {
            cell['itemReason'] = server.held[changeId]?.reason;
            try {
              if (path == 'accept') {
                server.acceptHeld(changeId, by: admin);
              } else {
                server.rejectHeld(changeId);
              }
              cell['decision'] = 200;
            } on Object catch (e) {
              cell['decision'] = '$e';
              problems.add('$label: $path threw $e');
            }
            if (heldBy == 'push') {
              final [again] = await send(m, [end]);
              cell['retryAnswer'] = {
                'status': again['status'],
                'reason': again['reason'],
                'quarantined': again['quarantined'] ?? false,
                'server': again['server'],
                'details': again['details'],
              };
              final t = jsonEncode(again);
              check(!t.contains(endReason) && !t.contains(marked) && !t.contains(text), '$label: retry carries $t');
            }
          }
          String? who(String? id) => id == null
              ? null
              : id == m
              ? 'sender'
              : id == admin
              ? 'admin'
              : id == pat
              ? 'pat'
              : id;
          final rec = server.records[alertId]!;
          final ended = rec.fields['ended'];
          cell['row'] = {
            'status': rec.status,
            'endedBy': who(ended?.by),
            'reasonIsEnd': (ended?.value as Map?)?['reason'] == endReason,
            'version': 1 + (ended?.version ?? 0),
          };
          cell['history'] = [
            for (final h in server.history)
              if (h['recordId'] == alertId) [h['kind'], who(h['by'] as String?), who(h['approvedBy'] as String?)],
          ];
          final notices = [
            for (final x in server.notices)
              if (x.userId == m) [x.kind, x.entity, x.recordId == alertId, x.patientId == patient],
          ];
          cell['notices'] = notices;
          final isEnded = rec.status == 'ended';
          if (path == 'push') {
            check(isEnded == willApply, '$label: ended $isEnded, expected $willApply');
            check(notices.isEmpty, '$label: notices $notices');
          } else if (path == 'accept') {
            check(isEnded && ended?.by == m, '$label: accept left ${cell['row']}');
            check(notices.isEmpty, '$label: notices after accept $notices');
          } else {
            check(!isEnded, '$label: reject left it ended');
            check(
              notices.length == 1 &&
                  notices.single[0] == 'patient_alert_not_applied' &&
                  notices.single[2] == true &&
                  notices.single[3] == true,
              '$label: reject notices $notices',
            );
          }
          cells.add(cell);
        }
      }
    }
    File(out).writeAsStringSync(const JsonEncoder.withIndent(' ').convert({'cells': cells}));
    // ignore: avoid_print
    print('PROBLEMS ${jsonEncode(problems)}');
    expect(problems, isEmpty);
  });
}

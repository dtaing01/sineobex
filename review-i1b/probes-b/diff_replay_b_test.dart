// Review B probe (not for commit): replays the API's recorded world and trace (services/api/test/
// zz-review-b-diff.test.ts) on the phone's test server and writes its answers, step for step, and
// its ledger, for compare_b.py.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/api/transport.dart';
import 'package:sineobex_field/sync/entities.dart';

import '../sync/fake_server.dart';

void main() {
  test('replays the API trace on the test server', () async {
    final trace = jsonDecode(File(Platform.environment['DIFF_TRACE_IN']!).readAsStringSync()) as Map<String, Object?>;
    final world = trace['world']! as Map<String, Object?>;
    var clock = DateTime.now().toUtc();
    final server = FakeSyncServer(now: () => clock);
    final team = world['team']! as String;
    final admin = world['admin']! as String;
    server.homeTeam = team;
    for (final n in (world['names']! as List).cast<Map<String, Object?>>()) {
      server.names[n['id']! as String] = n['displayName']! as String;
    }
    for (final u in (world['users']! as List).cast<Map<String, Object?>>()) {
      server.permissions[u['userId']! as String] = {...(u['permissions']! as List).cast<String>()};
      server.credentials[u['userId']! as String] = u['credential']! as String;
    }
    for (final p in (world['presets']! as List).cast<Map<String, Object?>>()) {
      final t = p['teamId']! as String;
      final head = FakePreset(p['id']! as String, p['kind']! as String, p['originKey'] as String?)
        ..currentVersion = p['currentVersion']! as int
        ..state = p['state']! as String
        ..revision = server.takePresetRevision(t);
      for (final MapEntry(:key, :value) in (p['versions']! as Map<String, Object?>).entries) {
        head.versions[int.parse(key)] = (value! as Map).cast<String, Object?>();
      }
      server.presetsOf(t).heads[head.id] = head;
    }
    server.noteTypes[('test_sensitive', 1)] = restrictedNoteTypes[1];
    for (final p in (world['patients']! as List).cast<Map<String, Object?>>()) {
      server.seedPatient(id: p['id']! as String, preferredName: 'Demo person', by: admin, team: p['teamId']! as String);
    }
    for (final a in (world['allergies']! as List).cast<Map<String, Object?>>()) {
      server.seed(
        entityAllergy,
        {'patientId': a['patientId'], 'substance': a['substance']},
        id: a['id']! as String,
        by: admin,
        team: a['teamId']! as String,
      );
    }
    for (final m in (world['merges']! as List).cast<Map<String, Object?>>()) {
      server.merge(m['merged']! as String, m['into']! as String);
    }
    for (final d in (world['devices']! as List).cast<Map<String, Object?>>()) {
      await server.handle(d['user']! as String, d['team']! as String, 'POST', '/v1/devices', {
        'deviceId': d['deviceId'],
        'platform': 'android',
        'appVersion': 'test',
        'publicKey': 'key-${d['deviceId']}',
      });
    }
    final out = <Map<String, Object?>>[];
    Future<Map<String, Object?>> run(Future<Object?> Function() f) async {
      try {
        return {'status': 200, 'body': await f()};
      } on ApiException catch (e) {
        return {
          'status': e.status,
          'body': {
            'error': {'code': e.code, 'details': e.details},
          },
        };
      } on Object catch (e, s) {
        return {
          'status': -1,
          'body': {'thrown': '$e', 'stack': '$s'.split('\n').take(6).join(' | ')},
        };
      }
    }

    for (final s in (trace['steps']! as List).cast<Map<String, Object?>>()) {
      clock = DateTime.parse(s['at']! as String).toUtc();
      switch (s['op']) {
        case 'push':
          out.add(
            await run(
              () => server.handle(s['user']! as String, s['team']! as String, 'POST', '/v1/sync/push', {
                'deviceId': s['deviceId'],
                'clock': {'deviceTime': s['deviceTime']},
                'unsynced': {'counts': <String, Object?>{}},
                'changes': s['changes'],
              }),
            ),
          );
        case 'http':
          out.add(
            await run(
              () => server.handle(
                s['user']! as String,
                s['team']! as String,
                s['method']! as String,
                s['path']! as String,
                s['body'],
              ),
            ),
          );
        case 'decide':
          final api = s['response']! as Map<String, Object?>;
          if (api['status'] != 200) {
            out.add({'status': 'skipped'});
            continue;
          }
          final changeId = s['changeId']! as String;
          if (s['decision'] == 'accept') {
            out.add(await run(() async => server.acceptHeld(changeId, by: s['by']! as String)));
          } else {
            out.add(
              await run(() async {
                server.rejectHeld(changeId);
                return {'ok': true};
              }),
            );
          }
        case 'perms':
          server.permissions[s['user']! as String] = {...(s['perms']! as List).cast<String>()};
          out.add({'status': 0});
        case 'credential':
          server.changeCredential(
            s['user']! as String,
            s['credential']! as String,
            at: DateTime.parse(s['changedAt']! as String),
          );
          out.add({'status': 0});
        case 'count':
          server.countLine(
            s['team']! as String,
            s['bag'] as String?,
            s['item']! as String,
            s['counted']! as int,
            at: DateTime.parse(s['receivedAt']! as String),
            by: s['by']! as String,
          );
          out.add({'status': 0});
        default:
          out.add({'status': -2});
      }
    }
    final byId = {for (final m in server.movements) m.id: m};
    final lines = <(String, String?, String)>{for (final m in server.movements) (m.teamId, m.bagId, m.itemId)};
    final ledger = {
      'movements': [
        for (final m in server.movements)
          {
            'teamId': m.teamId,
            'locationId': m.bagId,
            'itemId': m.itemId,
            'quantity': m.quantity,
            'reason': m.reason,
            'orderId': m.orderId,
            'counted': m.counted,
            'effectiveAt': m.effectiveAt.toUtc().toIso8601String(),
            'absorbsReason': m.absorbs == null ? null : byId[m.absorbs]?.reason,
            'absorbsOrder': m.absorbs == null ? null : byId[m.absorbs]?.orderId,
          },
      ],
      'balances': [
        for (final (t, b, i) in lines)
          {
            'teamId': t,
            'locationId': b,
            'itemId': i,
            'quantity': server.balanceOf(t, b, i)?.quantity,
            'carried': server.balanceOf(t, b, i)?.carried,
          },
      ],
      'alerts': [
        for (final a in server.stockAlerts)
          {'teamId': a.teamId, 'locationId': a.bagId, 'itemId': a.itemId, 'kind': a.kind, 'open': a.closedAt == null},
      ],
    };
    File(
      Platform.environment['DIFF_TRACE_OUT']!,
    ).writeAsStringSync(jsonEncode({'steps': out, 'ledger': ledger}, toEncodable: (o) => o.toString()));
  });
}

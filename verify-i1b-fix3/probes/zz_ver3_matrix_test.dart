// Verification probe of I1b-fix3's R1 through the test server (not committed): the API probe's
// matrix (zz-ver3-matrix.test.ts) cell for cell. The hand-over's answer by kind, by the value handed
// over, by the receipt the push left and by whose receipt it is; what it holds; then what an accept
// and a reject of each item left pending do. The test server keeps no audit chain of holds and no
// review queue route: its pending items stand for the queue. Every person and value is made up.
// Writes a JSON summary to compare with the API's.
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
  const teamA = '5a1f0c2e-8b7d-4e6a-9c3b-1d2e3f4a5b6c';
  const teamB = '6b2f1d3e-9c8e-4f7b-8d4c-2e3f4a5b6c7d';
  const admin = 'ad000000-0000-4000-8000-0000000000ad';
  const nell = 'a0000000-0000-4000-8000-0000000000a0';
  const olive = 'b0000000-0000-4000-8000-0000000000b0';
  const xena = 'c0000000-0000-4000-8000-0000000000c0';
  final now = DateTime.utc(2026, 10, 22, 15);
  final out = Platform.environment['MATRIX_OUT'] ?? 'matrix-fake.json';
  var ids = 0;
  var seq = 0;
  String uuid() => 'f0f00000-0000-4000-8000-${(++ids).toString().padLeft(12, '0')}';
  const kinds = ['order', 'orderVoid', 'alert', 'alertEnd', 'flag', 'complete', 'correction', 'visitField', 'audit'];
  const whoses = ['this', 'otherPhone', 'otherPerson', 'otherTeam'];
  const receiptsKinds = ['accepted', 'refused', 'held'];

  test('R1 matrix through the test server', () async {
    final server = FakeSyncServer(now: () => now);
    server.permissions[admin] = {...FakeSyncServer.healthcareStaff, 'team.manage_users'};
    final keys = <String, SimpleKeyPair>{};
    // device -> (user, team)
    final pushers = <String, ({String user, String team, String device})>{
      'this': (user: nell, team: teamA, device: 'dev-nell'),
      'otherPhone': (user: nell, team: teamA, device: 'dev-nell-2'),
      'otherPerson': (user: olive, team: teamA, device: 'dev-olive'),
      'otherTeam': (user: xena, team: teamB, device: 'dev-xena'),
    };
    Future<void> register(({String user, String team, String device}) p) async {
      final k = await Ed25519().newKeyPair();
      keys[p.device] = k;
      await server.handle(p.user, p.team, 'POST', '/v1/devices', {
        'deviceId': p.device,
        'platform': 'android',
        'appVersion': 'test',
        'publicKey': base64Url.encode((await k.extractPublicKey()).bytes),
      });
    }

    for (final w in whoses) {
      await register(pushers[w]!);
    }
    final presets = {teamA: givePlatformPresets(server, teamA), teamB: givePlatformPresets(server, teamB)};

    Map<String, Object?> change(
      String entity,
      String op,
      Object? value, {
      String? recordId,
      String? field,
      int baseVersion = 0,
    }) => {
      'changeId': uuid(),
      'seq': ++seq,
      'entity': entity,
      'recordId': recordId ?? uuid(),
      'op': op,
      'field': ?field,
      'value': value,
      'valueHash': valueHash(value),
      'baseVersion': baseVersion,
      'deviceTime': now.toIso8601String(),
      'clockVerified': true,
    };
    Future<List<Map<String, Object?>>> send(
      ({String user, String team, String device}) p,
      List<Map<String, Object?>> changes,
    ) async {
      final body =
          await server.handle(p.user, p.team, 'POST', '/v1/sync/push', {
                'deviceId': p.device,
                'clock': {'deviceTime': now.toIso8601String()},
                'unsynced': {'counts': <String, Object?>{}},
                'changes': changes,
              })
              as Map<String, Object?>;
      return (body['results']! as List<Object?>).cast<Map<String, Object?>>();
    }

    Future<Map<String, Object?>> ok(
      ({String user, String team, String device}) p,
      Map<String, Object?> c,
      String what,
    ) async {
      final r = await send(p, [c]);
      expect(r.map((x) => x['status']).toList(), ['accepted'], reason: '$what: ${jsonEncode(r)}');
      return r.single;
    }

    Future<Map<String, Object?>> handOver(String device, List<Map<String, Object?>> changes) async {
      final payload = {'purpose': 'quarantine', 'deviceId': device, 'changes': changes};
      final signature = await Ed25519().sign(utf8.encode(canonicalJson(payload)), keyPair: keys[device]!);
      return await server.handle(nell, teamA, 'POST', '/v1/devices/$device/quarantine', {
            'payload': payload,
            'signature': base64Url.encode(signature.bytes),
          })
          as Map<String, Object?>;
    }

    var n = 0;
    String patient(({String user, String team, String device}) p) =>
        server.seedPatient(preferredName: 'Demo P${++n}', team: p.team);
    Future<String> visit(({String user, String team, String device}) p, String patientId) async {
      final c = change(entityEncounter, 'create', {'kind': 'medical', 'patientId': patientId});
      await ok(p, c, 'visit');
      return c['recordId']! as String;
    }

    const answers = {'care.plan': 'Demo: dressing changed'};
    Future<Map<String, Object?>> completeValue(
      ({String user, String team, String device}) p,
      String patientId,
    ) async {
      final v = await visit(p, patientId);
      final note = change(entityNote, 'create', {
        'encounterId': v,
        'noteTypeKey': testNote.key,
        'noteTypeVersion': testNote.version,
        'data': answers,
      });
      await ok(p, note, 'note');
      final noteId = note['recordId']! as String;
      return {
        'noteId': noteId,
        'act': 'complete',
        'contentHash': noteContentHash(
          noteId: noteId,
          encounterId: v,
          patientId: patientId,
          summary: null,
          definition: NoteTypeDef.fromJson(server.noteTypes[(testNote.key, testNote.version)]!),
          answers: answers,
        ),
        'claimedCredential': null,
        'statementVersion': 'complete-2026-11',
      };
    }

    Map<String, Object?> orderValue(({String user, String team, String device}) p, String enc, int quantity) => {
      'encounterId': enc,
      'itemId': presets[p.team]!['item.gauze'],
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

    Future<
      ({String entity, String recordId, String op, String? field, int baseVersion, Object? good, Object? other, Object? bad})
    >
    prepare(String kind, ({String user, String team, String device}) p) async {
      switch (kind) {
        case 'order':
          final enc = await visit(p, patient(p));
          return (
            entity: entityOrder,
            recordId: uuid(),
            op: 'create',
            field: null,
            baseVersion: 0,
            good: orderValue(p, enc, 1),
            other: orderValue(p, enc, 2),
            bad: orderValue(p, enc, 0),
          );
        case 'orderVoid':
          final enc = await visit(p, patient(p));
          final order = change(entityOrder, 'create', orderValue(p, enc, 1));
          await ok(p, order, 'order to void');
          return (
            entity: entityOrder,
            recordId: order['recordId']! as String,
            op: 'set',
            field: 'voided',
            baseVersion: 0,
            good: {'reason': 'Demo: given in error'},
            other: {'reason': 'Demo: another reason'},
            bad: {'reason': 'x'},
          );
        case 'alert':
          final good = {
            'patientId': patient(p),
            'kind': 'safety',
            'text': 'Demo: ask before any exam',
            'sensitive': false,
          };
          return (
            entity: entityPatientAlert,
            recordId: uuid(),
            op: 'create',
            field: null,
            baseVersion: 0,
            good: good,
            other: {...good, 'text': 'Demo: another text'},
            bad: {...good, 'kind': 'bogus'},
          );
        case 'alertEnd':
          final alert = change(entityPatientAlert, 'create', {
            'patientId': patient(p),
            'kind': 'safety',
            'text': 'Demo: ask before any exam',
            'sensitive': false,
          });
          await ok(p, alert, 'alert to end');
          return (
            entity: entityPatientAlert,
            recordId: alert['recordId']! as String,
            op: 'set',
            field: 'ended',
            baseVersion: 0,
            good: {'reason': 'Demo: moved indoors last week'},
            other: {'reason': 'Demo: another reason'},
            bad: {'reason': 'x'},
          );
        case 'flag':
          final good = {
            'patientId': patient(p),
            'flagId': presets[p.team]!['flag.high'],
            'action': 'set',
            'reason': 'Demo: seen unwell twice',
          };
          return (
            entity: entityFlagChange,
            recordId: uuid(),
            op: 'create',
            field: null,
            baseVersion: 0,
            good: good,
            other: {...good, 'reason': 'Demo: another reason'},
            bad: {...good, 'action': 'bogus'},
          );
        case 'complete':
          final good = await completeValue(p, patient(p));
          return (
            entity: entitySignoff,
            recordId: uuid(),
            op: 'create',
            field: null,
            baseVersion: 0,
            good: good,
            other: {...good, 'statementVersion': 'complete-2026-10'},
            bad: {...good, 'act': 'bogus'},
          );
        case 'correction':
          final done = await completeValue(p, patient(p));
          final r = await ok(p, change(entitySignoff, 'create', done), 'complete before a correction');
          expect((r['details'] as Map<String, Object?>?)?['effect'], 'completed');
          final good = {
            'noteId': done['noteId'],
            'changes': [
              {'field': 'data.care.plan', 'newValue': 'Demo: rest, fluids and a recheck', 'baseVersion': 1},
            ],
            'reason': 'Demo: the recheck was left out',
            'requestedByPatient': false,
            'declined': false,
            'claimedCredential': null,
            'signoffId': null,
          };
          return (
            entity: entityCorrection,
            recordId: uuid(),
            op: 'create',
            field: null,
            baseVersion: 0,
            good: good,
            other: {...good, 'reason': 'Demo: another reason'},
            bad: {...good, 'reason': 'x'},
          );
        case 'visitField':
          return (
            entity: entityEncounter,
            recordId: await visit(p, patient(p)),
            op: 'set',
            field: 'locationText',
            baseVersion: 0,
            good: 'Demo: by the river',
            other: 'Demo: under the bridge',
            bad: 42,
          );
        default:
          return (
            entity: entityAudit,
            recordId: uuid(),
            op: 'append',
            field: null,
            baseVersion: 0,
            good: {'action': 'patient.searched', 'resultCount': 3},
            other: {'action': 'patient.searched', 'resultCount': 4},
            bad: {'action': 'bogus.action'},
          );
      }
    }

    final cells = <Map<String, Object?>>[];
    for (final whose in whoses) {
      for (final receipt in receiptsKinds) {
        for (final kind in kinds) {
          if (kind == 'audit' && receipt == 'held') continue;
          final variants = whose == 'this' && receipt == 'accepted'
              ? ['same', 'other', 'otherRecord']
              : ['same', 'other'];
          for (final variant in variants) {
            final p = pushers[whose]!;
            final spec = await prepare(kind, p);
            final pushed = change(
              spec.entity,
              spec.op,
              receipt == 'refused' ? spec.bad : spec.good,
              recordId: spec.recordId,
              field: spec.field,
              baseVersion: spec.baseVersion,
            );
            final otherValue = receipt == 'refused' ? spec.good : spec.other;
            final handed = switch (variant) {
              'same' => pushed,
              'other' => {...pushed, 'value': otherValue, 'valueHash': valueHash(otherValue)},
              _ => {...pushed, 'recordId': uuid()},
            };
            cells.add({
              'label': '$kind/$whose/$receipt/$variant',
              'whose': whose,
              'receipt': receipt,
              'variant': variant,
              'pushed': pushed,
              'handed': handed,
              'out': <String, Object?>{},
            });
          }
        }
      }
    }
    Map<String, Object?> outOf(Map<String, Object?> c) => c['out']! as Map<String, Object?>;
    Future<void> pushOne(Map<String, Object?> c) async {
      final r = await send(pushers[c['whose']]!, [c['pushed']! as Map<String, Object?>]);
      final x = r.isEmpty ? null : r.single;
      outOf(c)['push'] = x == null ? ['none'] : [x['status'], x['reason'], x['quarantined'] ?? false];
    }

    for (final c in cells.where((x) => x['receipt'] != 'held')) {
      await pushOne(c);
    }
    // Permission holds: each pusher's role lowered to what billing_data holds, its held cells sent.
    const billing = {'patients.view', 'billing.view_codes', 'inventory.view', 'exports.billing', 'exports.grant'};
    for (final group in [
      ['this', 'otherPhone'],
      ['otherPerson'],
      ['otherTeam'],
    ]) {
      final user = pushers[group.first]!.user;
      server.permissions[user] = billing;
      for (final c in cells.where((x) => x['receipt'] == 'held' && group.contains(x['whose']))) {
        await pushOne(c);
      }
      server.permissions[user] = FakeSyncServer.healthcareStaff;
    }
    for (final c in cells) {
      final r = server.receipts[(c['pushed']! as Map<String, Object?>)['changeId']];
      outOf(c)['receiptRow'] = r == null ? null : [r.status, r.reason, r.quarantined];
    }

    // Nell is removed from team A; her first phone hands each cell's change over on its own.
    server.removedFromTeam.add('$nell/$teamA');
    int pendingOf() => server.held.entries
        .where((e) => e.value.userId == nell && server.heldInTeam[e.key] == teamA && !server.rejectedHeld.contains(e.key))
        .length;
    int receiptsOf() => server.receipts.values.where((r) => r.userId == nell).length;
    String devName(String d) => switch (d) {
      'dev-nell' => 'P',
      'dev-nell-2' => 'P2',
      'dev-olive' => 'O',
      'dev-xena' => 'X',
      _ => '?',
    };
    String userName(String u) => switch (u) {
      nell => 'nell',
      olive => 'olive',
      xena => 'xena',
      _ => 'someone',
    };
    for (final c in cells) {
      final pushed = c['pushed']! as Map<String, Object?>;
      final handed = c['handed']! as Map<String, Object?>;
      final id = pushed['changeId']! as String;
      final pendingBefore = pendingOf();
      final receiptsBefore = receiptsOf();
      Object? res;
      int status;
      String? code;
      try {
        final r = await handOver('dev-nell', [handed]);
        res = (r['results']! as List<Object?>).single;
        status = 200;
      } on ApiException catch (e) {
        status = e.status;
        code = e.code;
      }
      final m = res as Map<String, Object?>?;
      final hash = m?['hash'];
      final hashIs = hash == null
          ? 'none'
          : hash == handed['valueHash'] && hash == pushed['valueHash']
          ? 'handed=pushed'
          : hash == handed['valueHash']
          ? 'handed'
          : hash == pushed['valueHash']
          ? 'pushed'
          : 'another';
      outOf(c)['handOver'] = [status, m?['status'] ?? code, m?['reason'], hashIs];
      outOf(c)['recordedNamesStoredHash'] = m?['status'] == 'recorded'
          ? hash == pushed['valueHash'] && hash == handed['valueHash']
          : null;
      outOf(c)['pendingDelta'] = pendingOf() - pendingBefore;
      outOf(c)['receiptsDelta'] = receiptsOf() - receiptsBefore;
      final item = server.quarantine[id];
      final h = server.held[id];
      outOf(c)['items'] = item == null
          ? <Object?>[]
          : [
              [
                server.heldInTeam[id] == teamA ? 'A' : 'B',
                userName(h!.userId),
                devName(h.deviceId),
                h.reason,
                server.rejectedHeld.contains(id) ? 'rejected' : 'pending',
                valueHash(item['value']) == handed['valueHash']
                    ? 'handed'
                    : valueHash(item['value']) == pushed['valueHash']
                    ? 'pushed'
                    : 'another',
              ],
            ];
    }
    for (final c in cells) {
      final id = (c['pushed']! as Map<String, Object?>)['changeId']! as String;
      final h = server.held[id];
      outOf(c)['queued'] =
          h != null && h.userId == nell && server.heldInTeam[id] == teamA && !server.rejectedHeld.contains(id);
    }

    List<Object?> decide(String id, String decision) {
      final notices = server.notices.length;
      List<Object?> answer;
      try {
        if (decision == 'accept') {
          final outcome = server.acceptHeld(id, by: admin);
          answer = outcome['status'] == 'accepted' ? [200, null] : [409, 'cannot_apply'];
        } else {
          server.rejectHeld(id);
          answer = [200, null];
        }
      } on ApiException catch (e) {
        answer = [e.status, e.code];
      }
      final state = server.rejectedHeld.contains(id)
          ? 'rejected'
          : server.quarantine.containsKey(id)
          ? 'pending'
          : 'accepted';
      return [decision, ...answer, server.notices.length - notices, state];
    }

    for (final c in cells) {
      final pushed = c['pushed']! as Map<String, Object?>;
      final id = pushed['changeId']! as String;
      final h = server.held[id];
      if (h == null || h.userId != nell || server.heldInTeam[id] != teamA || server.rejectedHeld.contains(id)) {
        outOf(c)['decisions'] = 'no item';
        continue;
      }
      final n1 = c['whose'] == 'this' && c['receipt'] == 'accepted' && c['variant'] == 'other';
      final seen = server.notices.length;
      final steps = <Object?>[];
      for (final decision in n1 ? ['accept', 'accept', 'reject'] : ['accept', 'reject']) {
        if (decision == 'reject' && !n1 && (steps.first! as List<Object?>)[1] == 200) break;
        steps.add(decide(id, decision));
      }
      outOf(c)['decisions'] = steps;
      outOf(c)['notices'] = [
        for (final x in server.notices.skip(seen))
          if (x.userId == nell) '${x.kind} ${x.entity}${x.recordId == pushed['recordId'] ? '' : ' (another record)'}',
      ];
    }

    final summary = [
      for (final c in cells) {'label': c['label'], ...outOf(c)},
    ];
    File(out).writeAsStringSync(const JsonEncoder.withIndent(' ').convert(summary));
    // ignore: avoid_print
    print('CELLS ${summary.length}');
  });
}

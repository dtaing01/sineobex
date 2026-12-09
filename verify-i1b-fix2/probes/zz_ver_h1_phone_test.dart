// Verification probe for I1b-fix2's H1 on the phone (not committed): what the sender's phone holds and
// shows when an end of an alert is held by the server, after a reviewer rejects it, and when the end is
// tried again. A phone (store, engine, server notices) against the test server. Two senders: Kit, who
// charts but lost sight of a sensitive alert they opened while they could read it (H1's new hold), and
// Cam, who doesn't chart, ending a plain alert. Every person and alert is made up.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/api/generated/api.dart';
import 'package:sineobex_field/features/sync/sync_labels.dart';
import 'package:sineobex_field/patients/patient_providers.dart';
import 'package:sineobex_field/sync/entities.dart';
import 'package:sineobex_field/sync/local_store.dart';

import 'fake_server.dart';
import 'phone_harness.dart';

void main() {
  const team = '5a1f0c2e-8b7d-4e6a-9c3b-1d2e3f4a5b6c';
  const pat = 'ba000000-0000-4000-8000-0000000000ba';
  const kit = 'c1000000-0000-4000-8000-0000000000c1';
  const cam = 'c2000000-0000-4000-8000-0000000000c2';
  const charting = {'patients.view', 'patients.edit', 'encounters.chart'};
  final start = DateTime.utc(2026, 10, 22, 15);
  final out = Platform.environment['H1P_OUT'] ?? 'h1-phone.json';

  test('H1 on the phone: held end, reject, and the end tried again', () async {
    final server = FakeSyncServer(now: () => start);
    final phones = <TestPhone>[];
    final result = <String, Object?>{};
    try {
      final patient = server.seedPatient(preferredName: 'Demo Ash', team: team);
      Future<Map<String, Object?>> run(String who, String sender, bool sensitive, Set<String> lowered) async {
        final s = <String, Object?>{};
        server.permissions[sender] = FakeSyncServer.healthcareStaff;
        final alert = server.seed(entityPatientAlert, {
          'patientId': patient,
          'kind': 'clinical',
          'text': sensitive ? 'Demo: takes daily pills, ask in private' : 'Demo: a dog sleeps in the tent',
          'sensitive': sensitive,
        }, by: pat, team: team);
        final p = TestPhone(userId: sender, teamId: team, transport: () => server.transportFor(sender, team), wall: start);
        phones.add(p);
        await p.clock.check();
        // Opened while their role could read it, then the role is lowered while the phone is offline.
        s['opened'] = await p.engine.openServerRecord(entityPatientAlert, alert);
        server.permissions[sender] = lowered;
        p.store.setField(alert, 'ended', {'reason': 'Demo: moved indoors last week'});
        final endChange = p.store.outbox().single.changeId;
        final done = await p.engine.syncAll();
        s['sync'] = done.runtimeType.toString();
        s['heldOnServer'] = server.quarantine.containsKey(endChange);
        s['serverStatus'] = server.records[alert]!.status;
        final afterPush = p.store.record(alert);
        s['afterPush'] = {
          'phoneStatus': afterPush?.status,
          'phoneEnded': afterPush?.fields['ended']?.value != null,
          'inReview': p.store.inReviewCount(),
          'syncCardLine': p.store.inReviewCount() > 0
              ? '${plural(p.store.inReviewCount(), 'record was', 'records were')} sent to a Program Admin to review.'
              : null,
          'rejectedOnPhone': p.store.outbox().where((e) => e.state == ChangeState.rejected).length,
          'notices': [for (final n in p.store.notices()) n.kind],
        };
        server.rejectHeld(endChange);
        final notices = ServerNotices(p.store, SineobexApi(server.transportFor(sender, team)));
        await notices.sync();
        await p.engine.syncAll();
        final afterReject = p.store.record(alert);
        s['afterReject'] = {
          'phoneStatus': afterReject?.status,
          'phoneEnded': afterReject?.fields['ended']?.value != null,
          'serverStatus': server.records[alert]!.status,
          'notices': [
            for (final n in p.store.notices()) [n.kind, n.patientId == patient, noticeLabel(n.kind, null)],
          ],
        };
        // The end tried again: with the same reason, and with another.
        p.store.setField(alert, 'ended', {'reason': 'Demo: moved indoors last week'});
        final sameSent = p.store.outbox().length;
        p.store.setField(alert, 'ended', {'reason': 'Demo: moved indoors, checked again'});
        final otherSent = p.store.outbox().length;
        final again = p.store.outbox().lastOrNull?.changeId;
        await p.engine.syncAll();
        s['triedAgain'] = {
          'sameReasonQueued': sameSent,
          'otherReasonQueued': otherSent,
          'heldAgain': again != null && server.quarantine.containsKey(again),
          'serverStatus': server.records[alert]!.status,
          'phoneStatus': p.store.record(alert)?.status,
          'inReview': p.store.inReviewCount(),
        };
        result[who] = s;
        return s;
      }

      await run('kit: charts, lost sight of a sensitive alert', kit, true, charting);
      await run('cam: doesn’t chart, plain alert', cam, false, FakeSyncServer.chw);
    } finally {
      for (final p in phones) {
        p.close();
      }
    }
    File(out).writeAsStringSync(const JsonEncoder.withIndent(' ').convert(result));
    // ignore: avoid_print
    print('H1P ${jsonEncode(result)}');
  });
}

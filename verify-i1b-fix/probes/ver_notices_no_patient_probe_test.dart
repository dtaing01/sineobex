import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/design/widgets/status_chip.dart';
import 'package:sineobex_field/features/patients/patient_screen.dart';
import 'package:sineobex_field/patients/consent_script.dart';
import 'package:sineobex_field/sync/entities.dart';
import 'package:sineobex_field/sync/local_store.dart';

import '../features/patients/patient_kit.dart';
import '../sync/fake_server.dart';

/// Verification probe (I1b-fix, F2): what Needs attention shows for the three not-applied notices when
/// they name no patient. Made-up people and records only.
void main() {
  Future<void> openAttention(WidgetTester tester) async {
    await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Home')));
    await settle(tester);
    await tapOn(tester, find.text('Needs attention'));
  }

  /// Every button on the screen, by its words.
  List<String> buttons(WidgetTester tester) => [
    for (final b in tester.widgetList<ButtonStyleButton>(find.byWidgetPredicate((w) => w is ButtonStyleButton)))
      if (b.child case Text(:final data?)) data,
  ];

  for (final run in runs) {
    testWidgets('three not-applied notices naming no patient, of records this phone never held (${runName(run)})', (
      tester,
    ) async {
      final handle = tester.ensureSemantics();
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      seedP1(h.server);
      await syncAndRefresh(tester, h);
      for (final (i, kind, entity) in [
        (1, noticeOrderNotApplied, entityOrder),
        (2, noticePatientAlertNotApplied, entityPatientAlert),
        (3, noticeFlagChangeNotApplied, entityFlagChange),
      ]) {
        h.server.notices.add(
          FakeNotice(
            'f2a90000-0000-4000-8000-00000000000$i',
            h.patients.userId,
            kind,
            entity,
            'f2b90000-0000-4000-8000-00000000000$i',
            h.server.now(),
          ),
        );
      }
      h.wall = h.wall.add(const Duration(minutes: 3));
      await syncAndRefresh(tester, h);
      expect(
        h.sync.store!.notices().map((n) => (n.kind, n.patientId)),
        unorderedEquals([
          (noticeOrderNotApplied, null),
          (noticePatientAlertNotApplied, null),
          (noticeFlagChangeNotApplied, null),
        ]),
      );
      await openAttention(tester);
      expect(tester.takeException(), isNull);
      // Each card in turn, scrolled to: its words, and its buttons (Got it only: nothing to open).
      final words = {
        'Something changed after it synced.': 2,
        'A flag change you made wasn’t applied. Open the patient to check their flags.': 1,
      };
      for (final MapEntry(key: text, value: n) in words.entries) {
        await reveal(tester, find.text(text));
        var seen = 0;
        for (final card in find.ancestor(of: find.text(text), matching: find.byType(StatusBanner)).evaluate()) {
          seen++;
          final inCard = [
            for (final b in tester.widgetList<ButtonStyleButton>(
              find.descendant(of: find.byWidget(card.widget), matching: find.byWidgetPredicate((w) => w is ButtonStyleButton)),
            ))
              if (b.child case Text(:final data?)) data,
          ];
          debugPrint('card "$text": $inCard');
          expect(inCard, ['Got it'], reason: text);
        }
        expect(seen, greaterThanOrEqualTo(1));
        expect(n, greaterThanOrEqualTo(1));
      }
      await expectScreenOk(tester);
      // Got it settles each, with nothing thrown.
      for (var left = 3; left > 0; left--) {
        await expectShown(tester, find.widgetWithText(TextButton, 'Got it').first);
        await tapOn(tester, find.widgetWithText(TextButton, 'Got it').first);
        await settle(tester);
        expect(tester.takeException(), isNull);
        expect(h.sync.store!.notices().where((n) => n.readAt == null), hasLength(left - 1));
      }
      handle.dispose();
    });
  }

  testWidgets('the sending phone: an alert and a risk level held behind its held patient, rejected; then the patient', (
    tester,
  ) async {
    final handle = tester.ensureSemantics();
    final h = await signIn(tester);
    seedP1(h.server);
    final high = h.server.addPreset(h.patients.teamId, 'flag', {
      'name': 'Demo: High',
      'tier': 'primary',
      'criteria': '',
      'color': 'red',
      'rank': 10,
      'sensitive': false,
    });
    await syncAndRefresh(tester, h);
    final store = h.sync.store!;
    // Removed from patients.edit at the desk: the intake is held for a Program Admin.
    h.server.permissions[h.patients.userId] = {...FakeSyncServer.healthcareStaff}..remove('patients.edit');
    final patient = store.createRecord(entityPatient, {
      'preferredName': 'Wren',
      'consent': {
        'id': 'f2c90000-0000-4000-8000-000000000001',
        'decision': 'given',
        'method': 'verbal',
        'scriptVersion': consentScriptVersion,
        'language': 'en',
      },
      'privacyNotice': {'id': 'f2c90000-0000-4000-8000-000000000002', 'decision': 'acknowledged'},
    });
    final intake = store.outbox().singleWhere((e) => e.recordId == patient).changeId;
    await syncAndRefresh(tester, h);
    debugPrint('intake held: ${h.server.held[intake]?.reason}');
    h.server.permissions[h.patients.userId] = FakeSyncServer.healthcareStaff;
    final alert = store.createRecord(entityPatientAlert, {
      'patientId': patient,
      'kind': 'safety',
      'text': 'Demo: dog at the camp entrance',
      'sensitive': false,
    });
    final risk = store.createRecord(entityFlagChange, {
      'patientId': patient,
      'flagId': high,
      'action': 'set',
      'reason': 'Demo: left hospital',
    });
    final alertChange = store.outbox().singleWhere((e) => e.recordId == alert).changeId;
    final riskChange = store.outbox().singleWhere((e) => e.recordId == risk).changeId;
    await syncAndRefresh(tester, h);
    debugPrint('alert held: ${h.server.held[alertChange]?.reason}; risk held: ${h.server.held[riskChange]?.reason}');
    h.server
      ..rejectHeld(alertChange)
      ..rejectHeld(riskChange);
    debugPrint('server notices: ${h.server.notices.map((n) => (n.kind, n.patientId)).toList()}');
    h.wall = h.wall.add(const Duration(minutes: 3));
    await syncAndRefresh(tester, h);
    debugPrint('local notices: ${store.notices().map((n) => (n.kind, n.patientId == patient)).toList()}');
    debugPrint('local patient record held: ${store.record(patient) != null}');
    await openAttention(tester);
    expect(tester.takeException(), isNull);
    debugPrint('buttons (patient still waiting): ${buttons(tester)}');
    // The patient's create rejected too: what the cards offer then.
    h.server.rejectHeld(intake);
    h.wall = h.wall.add(const Duration(minutes: 3));
    await syncAndRefresh(tester, h);
    debugPrint('local patient record held after its create was rejected: ${store.record(patient) != null}');
    debugPrint('server holds the patient: ${h.server.records.containsKey(patient)}');
    final shown = buttons(tester);
    debugPrint('buttons (patient rejected): $shown');
    final opens = find.byWidgetPredicate(
      (w) => w is OutlinedButton && w.child is Text && ((w.child! as Text).data ?? '').startsWith('Open'),
    );
    if (opens.evaluate().isNotEmpty) {
      await tapOn(tester, opens.first);
      await settle(tester);
      expect(tester.takeException(), isNull);
      debugPrint('opened: PatientScreen ${find.byType(PatientScreen).evaluate().length}');
    }
    handle.dispose();
  });
}

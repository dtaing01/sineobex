import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/sync/entities.dart';
import 'package:sineobex_field/sync/local_store.dart';

import '../features/patients/patient_kit.dart';
import '../sync/fake_server.dart';

/// Verification probe (I1b-fix, F3 on the phone): a second not-applied notice of a record whose first
/// the person read here (Got it, the read sent at the next sync) is a second card, not swallowed by
/// the first. Made-up people and records only.
void main() {
  Future<void> openAttention(WidgetTester tester) async {
    await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Home')));
    await settle(tester);
    await tapOn(tester, find.text('Needs attention'));
  }

  for (final (kind, entity) in [
    (noticeOrderNotApplied, entityOrder),
    (noticePatientAlertNotApplied, entityPatientAlert),
    (noticeFlagChangeNotApplied, entityFlagChange),
  ]) {
    testWidgets('a second $kind of one record, after the first was read here, is a second card', (tester) async {
      final h = await signIn(tester);
      seedP1(h.server);
      final p1 = p1Id;
      await syncAndRefresh(tester, h);
      const record = 'f3b90000-0000-4000-8000-000000000001';
      h.server.notices.add(
        FakeNotice('f3a90000-0000-4000-8000-000000000001', h.patients.userId, kind, entity, record, h.server.now(),
            patientId: p1),
      );
      h.wall = h.wall.add(const Duration(minutes: 3));
      await syncAndRefresh(tester, h);
      final store = h.sync.store!;
      expect(store.notices().where((n) => n.recordId == record), hasLength(1));
      await openAttention(tester);
      await tapOn(tester, find.widgetWithText(TextButton, 'Got it').first);
      await settle(tester);
      expect(store.notices().where((n) => n.readAt == null), isEmpty);
      // The read reaches the server at the next contact.
      h.wall = h.wall.add(const Duration(minutes: 3));
      await syncAndRefresh(tester, h);
      expect(h.server.notices.single.readAt, isNotNull, reason: 'the read was sent');
      // The person tried again; that change was held and rejected: the server tells again.
      h.server.notices.add(
        FakeNotice('f3a90000-0000-4000-8000-000000000002', h.patients.userId, kind, entity, record, h.server.now(),
            patientId: p1),
      );
      h.wall = h.wall.add(const Duration(minutes: 3));
      await syncAndRefresh(tester, h);
      final mine = store.notices().where((n) => n.recordId == record).toList();
      debugPrint('$kind: ${[for (final n in mine) (n.readAt == null ? 'unread' : 'read')]}');
      expect(mine, hasLength(2));
      expect(mine.where((n) => n.readAt == null), hasLength(1));
      expect(tester.takeException(), isNull);
    });
  }
}

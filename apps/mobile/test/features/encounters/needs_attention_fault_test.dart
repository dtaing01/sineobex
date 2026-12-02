import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/encounters/encounter_models.dart' show VisitKind;

import 'encounter_kit.dart';

/// Needs attention for a change the server keeps answering under a hash this phone never sent (plan
/// risk 16, row TM-39; card I0-held): from its third push in a row a sync fault, saying what happened
/// and whom to tell, with no button, since nothing on the phone fixes it. Home counts it in Needs
/// attention and as waiting to sync. Offline, in the three themes, at 200% text and 320 wide.
void main() {
  /// A visit started here whose create the server answers, three pushes in a row, with the receipt of
  /// a visit sent before it: the server holds another change under the create's ID. Then no signal.
  Future<String> faulted(WidgetTester tester, AppHarness h) async {
    final store = h.sync.store!;
    String createOf(String visit) =>
        store.outbox().singleWhere((e) => e.recordId == visit && e.op == 'create').changeId;
    final sent = createOf(startVisit(h));
    h.server.offline = false;
    await syncAndRefresh(tester, h);
    // At another place, so its value, and its hash, is its own.
    final visit = h.encounters.repository.startEncounter(
      kind: VisitKind.medical,
      patientId: p1Id,
      locationText: 'Demo: by the river',
    );
    final create = createOf(visit);
    h.server.receipts[create] = h.server.receipts[sent]!;
    for (var i = 0; i < 3; i++) {
      await syncAndRefresh(tester, h);
    }
    h.server.offline = true;
    await syncAndRefresh(tester, h);
    expect(store.outbox().map((e) => [e.changeId, e.otherHash]), [
      [create, 3],
    ]);
    return create;
  }

  for (final run in runs) {
    testWidgets('a sync fault says what happened and whom to tell, and Home counts it (${runName(run)})', (
      tester,
    ) async {
      final handle = tester.ensureSemantics();
      final h = await signInToChart(tester, run: run);
      await faulted(tester, h);
      await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Home')));
      await settle(tester);
      // Still waiting to sync, and one item in Needs attention.
      await expectShown(tester, find.text('1 change saved on this phone. It syncs when you’re back in signal.'));
      await expectShown(tester, find.text('1 item'));
      await expectScreenOk(tester);

      await tapOn(tester, find.text('Needs attention'));
      expect(location(tester), '/attention');
      final heading = find.text('An encounter');
      await expectShown(tester, heading);
      expect(tester.getSemantics(heading), isSemantics(isHeader: true));
      await expectShown(
        tester,
        find.text('The server’s copy of this change doesn’t match what this phone sent. Tell a Program Admin.'),
      );
      await expectShown(tester, find.text('It stays on this phone and keeps trying to sync.'));
      expect(find.byType(FilledButton), findsNothing);
      expect(find.byType(OutlinedButton), findsNothing);
      await expectScreenOk(tester);
      handle.dispose();
    });
  }
}

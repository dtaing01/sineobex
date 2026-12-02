import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'encounter_kit.dart';

/// Needs attention for a change the server keeps answering under a hash this phone never sent (plan
/// risk 16, row TM-39; card I0-held): from its third push in a row a sync fault, saying what happened
/// and whom to tell, with no button, since nothing on the phone fixes it. Home counts it in Needs
/// attention and as waiting to sync. And for a change the server refuses because it holds another
/// change under its ID (review finding SA-3). Offline, in the three themes, at 200% text and 320 wide.
void main() {
  /// A visit started here and sent, its summary set and sent, then set again to other words, which the
  /// server answers, three pushes in a row, with the first set's receipt: it holds another value under
  /// the change's ID, for the same field of the same visit. Then no signal.
  Future<String> faulted(WidgetTester tester, AppHarness h) async {
    final store = h.sync.store!;
    final visit = startVisit(h);
    h.server.offline = false;
    await syncAndRefresh(tester, h);
    store.setField(visit, 'summary', 'Demo: seen at the shelter door');
    final sent = store.outbox().single.changeId;
    await syncAndRefresh(tester, h);
    store.setField(visit, 'summary', 'Demo: seen by the river');
    final set = store.outbox().single.changeId;
    h.server.receipts[set] = h.server.receipts[sent]!;
    for (var i = 0; i < 3; i++) {
      await syncAndRefresh(tester, h);
    }
    h.server.offline = true;
    await syncAndRefresh(tester, h);
    expect(store.outbox().map((e) => [e.changeId, e.otherHash]), [
      [set, 3],
    ]);
    return set;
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
      final heading = find.text('Summary');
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

  /// Two visits started here and sent; the first's summary set and sent, then the second's to the same
  /// words, which the server answers from the first's receipt, held under the second's ID: it holds
  /// another change under that ID, so it refuses this one (review finding SA-3). Then no signal.
  Future<String> reusedId(WidgetTester tester, AppHarness h) async {
    final store = h.sync.store!;
    final first = startVisit(h);
    final second = startVisit(h);
    h.server.offline = false;
    await syncAndRefresh(tester, h);
    store.setField(first, 'summary', 'Demo: seen at the shelter door');
    final onFirst = store.outbox().single.changeId;
    await syncAndRefresh(tester, h);
    store.setField(second, 'summary', 'Demo: seen at the shelter door');
    final onSecond = store.outbox().single.changeId;
    h.server.receipts[onSecond] = h.server.receipts[onFirst]!;
    await syncAndRefresh(tester, h);
    h.server.offline = true;
    expect(store.needsAttention().map((e) => [e.changeId, e.details?['problem']]), [
      [onSecond, 'change_id_reused'],
    ]);
    return onSecond;
  }

  // Review finding SA-3: the phone makes no new ID for such a change, and nothing on it gets one past
  // another change's: the card says what happened and whom to tell, and promises no fix.
  for (final run in runs) {
    testWidgets('a change under an ID the server holds for another says whom to tell, and promises no fix '
        '(${runName(run)})', (tester) async {
      final handle = tester.ensureSemantics();
      final h = await signInToChart(tester, run: run);
      await reusedId(tester, h);
      await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Home')));
      await settle(tester);
      await tapOn(tester, find.text('Needs attention'));
      expect(location(tester), '/attention');
      await expectShown(tester, find.text('Summary'));
      await expectShown(
        tester,
        find.text(
          'The server already holds another change under this one’s ID, so it can’t take this one. '
          'Tell a Program Admin.',
        ),
      );
      // Its card is built whole by now: a line promising a fix fails here, before any scroll looks for
      // the one it shows instead.
      expect(find.textContaining('fix'), findsNothing);
      await expectShown(tester, find.text('It stays on this phone, with what depends on it.'));
      expect(find.byType(FilledButton), findsNothing);
      expect(find.byType(OutlinedButton), findsNothing);
      await expectScreenOk(tester);
      handle.dispose();
    });
  }
}

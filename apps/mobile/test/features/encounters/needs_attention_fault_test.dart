import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/sync/local_store.dart' show StuckAnswer;
import 'package:sineobex_field/sync/sync_engine.dart' show RefreshReason;

import 'encounter_kit.dart';

/// Needs attention for a change the server keeps answering under a hash this phone never sent, or
/// refusing the one it sent (plan risk 16, row TM-39; card I0-held; review A and B, question 1): from
/// its third push in a row a sync fault, saying what happened, by the kind of answer, and whom to tell,
/// with no button, since nothing on the phone fixes it. Home counts it in Needs attention and as
/// waiting to sync. And for a change the server refuses because it holds another change under its ID
/// (review finding SA-3). Offline, in the three themes, at 200% text and 320 wide. Only the person's
/// own try sends a sync fault before its own backoff ends (review A, question 1).
void main() {
  /// The card heading [heading] is a node of its own, a header, and [line] on the same card is text on
  /// another node: a screen reader reads the heading alone as one (review finding SB-6). Merged into
  /// the card's node, every sentence on the card was read as its heading.
  void expectOwnHeading(WidgetTester tester, String heading, Finder line) {
    final title = find.text(heading);
    final card = find.ancestor(of: title, matching: find.byType(Column)).first;
    final top = tester.getSemantics(title);
    final under = tester.getSemantics(find.descendant(of: card, matching: line));
    expect(top.id, isNot(under.id), reason: 'the heading is a node of its own');
    expect(top, isSemantics(label: heading, isHeader: true));
    expect(under, isSemantics(isHeader: false));
  }

  /// A sync as the person's own try asks for one (Sync now, Wait as they sign out), and the refreshers
  /// after it: a change waiting out its own backoff goes too, as a fault's pushes in a row here need,
  /// on a clock that stands still.
  Future<void> tryNow(WidgetTester tester, AppHarness h) async {
    await tester.runAsync(() async {
      await h.sync.syncNow(early: true);
      await h.sync.refreshNow(reason: RefreshReason.manual);
    });
    await tester.pumpAndSettle();
  }

  /// Back to the tabs, as the system's back takes the person there, then Home.
  Future<void> home(WidgetTester tester) async {
    for (var i = 0; i < 5 && find.byType(NavigationBar).hitTestable().evaluate().isEmpty; i++) {
      await back(tester);
    }
    await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Home')));
    await settle(tester);
  }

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
      await tryNow(tester, h);
    }
    h.server.offline = true;
    await syncAndRefresh(tester, h);
    expect(store.outbox().map((e) => [e.changeId, e.stuck]), [
      [set, 3],
    ]);
    return set;
  }

  /// A visit started here and sent, then its summary set, which the server refuses for its hash three
  /// pushes in a row: it reads the value differently from how this phone wrote it (spoiled here in the
  /// row). Then no signal.
  Future<String> refusedHash(WidgetTester tester, AppHarness h) async {
    final store = h.sync.store!;
    final visit = startVisit(h);
    h.server.offline = false;
    await syncAndRefresh(tester, h);
    store.setField(visit, 'summary', 'Demo: seen by the river');
    final set = store.outbox().single.changeId;
    store.database.execute('UPDATE outbox SET value_hash = ? WHERE change_id = ?', ['0' * 64, set]);
    for (var i = 0; i < 3; i++) {
      await tryNow(tester, h);
    }
    h.server.offline = true;
    await syncAndRefresh(tester, h);
    expect(store.outbox().map((e) => [e.changeId, e.stuck, e.stuckOn]), [
      [set, 3, StuckAnswer.hashRefused],
    ]);
    return set;
  }

  // Review A and B, question 1: the server reads one of the change's values differently from how this
  // phone wrote it, at every push. The card says so, and whom to tell.
  for (final run in runs) {
    testWidgets('a sync fault the server refuses for its hash says so, and whom to tell (${runName(run)})', (
      tester,
    ) async {
      final handle = tester.ensureSemantics();
      final h = await signInToChart(tester, run: run);
      await refusedHash(tester, h);
      await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Home')));
      await settle(tester);
      await tapOn(tester, find.text('Needs attention'));
      expect(location(tester), '/attention');
      await expectShown(tester, find.text('Summary'));
      // Its card is built whole by now: the other kind's words fail here, before any scroll looks for
      // this kind's.
      expect(find.textContaining('server’s copy'), findsNothing);
      await expectShown(
        tester,
        find.text('The server can’t read this change the way this phone wrote it. Tell a Program Admin.'),
      );
      await expectShown(tester, find.text('It stays on this phone and keeps trying to sync.'));
      expect(find.byType(FilledButton), findsNothing);
      expect(find.byType(OutlinedButton), findsNothing);
      await expectScreenOk(tester);
      handle.dispose();
    });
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
      const said = 'The server’s copy of this change doesn’t match what this phone sent. Tell a Program Admin.';
      await expectShown(tester, find.text(said));
      expectOwnHeading(tester, 'Summary', find.text(said));
      await expectShown(tester, find.text('It stays on this phone and keeps trying to sync.'));
      expect(find.byType(FilledButton), findsNothing);
      expect(find.byType(OutlinedButton), findsNothing);
      await expectScreenOk(tester);
      handle.dispose();
    });
  }

  // Review A, question 1: every forced run sent a sync fault before its own backoff ended, so each save
  // sent it again. Only the person's own try does: Sync now on Home, and Wait as they sign out.
  testWidgets('a save leaves a sync fault to its own backoff, and Sync now sends it at once', (tester) async {
    final h = await signInToChart(tester);
    final set = await faulted(tester, h);
    final store = h.sync.store!;
    h.server.offline = false;
    // Another visit's assessment, saved and closed: its screen asks for a sync as it closes.
    final visit = startVisit(h);
    await go(tester, '/encounters/$visit/summary');
    await tester.enterText(find.byKey(const ValueKey('phi.form.summary')), 'Demo: fed and warm');
    await tester.pump();
    await tapOn(tester, find.text('Save & Close'));
    await settle(tester);
    expect(h.server.records[visit]?.fields['summary']?.value, 'Demo: fed and warm', reason: 'the save went');
    expect(store.outbox().map((e) => [e.changeId, e.stuck]), [
      [set, 3],
    ], reason: 'and the fault waits out its own backoff');

    await home(tester);
    await tapOn(tester, find.widgetWithText(OutlinedButton, 'Sync now'));
    await settle(tester);
    expect(store.outbox().map((e) => [e.changeId, e.stuck]), [
      [set, 4],
    ], reason: 'the person’s own try sends it at once');
  });

  testWidgets('Wait as the person signs out sends a sync fault at once', (tester) async {
    final h = await signInToChart(tester);
    final set = await faulted(tester, h);
    final store = h.sync.store!;
    h.server.offline = false;
    await home(tester);
    await tapOn(tester, find.widgetWithText(TextButton, 'Sign out'));
    expect(find.text('Some records haven’t synced'), findsOneWidget);
    await tester.tap(find.widgetWithText(FilledButton, 'Wait'));
    await settle(tester);
    expect(store.outbox().map((e) => [e.changeId, e.stuck]), [
      [set, 4],
    ]);
    // It stays: the dialog stays open, and signing out goes on only as the person chooses.
    expect(find.text('Some records haven’t synced'), findsOneWidget);
  });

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

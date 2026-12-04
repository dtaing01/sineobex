import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/encounters/encounter_models.dart' show VisitKind;
import 'package:sineobex_field/features/patients/patient_labels.dart' show shortDate;
import 'package:sineobex_field/features/sync/sync_labels.dart' show timeOfDay;
import 'package:sineobex_field/sync/local_store.dart' show OutboxEntry, StuckAnswer;
import 'package:sineobex_field/sync/sync_engine.dart' show RefreshReason;

import 'encounter_kit.dart';

/// Needs attention for a change the server keeps answering under a hash this phone never sent, or
/// refusing the one it sent (plan risk 16, row TM-39; card I0-held; review A and B, question 1): from
/// its third push in a row a sync fault, saying what happened, by the kind of answer, whom to tell and
/// when the change was made, with Open the chart when it has a patient and no other button, since
/// nothing on the phone fixes it (review B, question 5). Home counts it in Needs attention and as
/// waiting to sync; signing out says it won't sync until it's fixed on the server, apart from what
/// needs the person's attention (review A, question 4). And for a change the server refuses because
/// it holds another change under its ID (review finding SA-3). Offline, in the three themes, at 200%
/// text and 320 wide. Only the person's own try sends a sync fault before its own backoff ends (review
/// A, question 1).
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

  /// When the change [changeId] was made, as its fault card says it: in the app's date and time
  /// (review B, question 5).
  String madeLine(WidgetTester tester, AppHarness h, String changeId) {
    final OutboxEntry e = h.sync.store!.outbox().singleWhere((e) => e.changeId == changeId);
    final t = e.correctedTime ?? e.deviceTime;
    return 'This change was made on ${shortDate(t, h.wall)} at ${timeOfDay(tester.element(find.byType(Scaffold).last), t)}.';
  }

  /// Nothing of P1 on screen, in text or in what a screen reader hears, as on a rejection card: no
  /// name, no descriptor, no place (review B, question 5).
  void expectNothingOfP1(WidgetTester tester) {
    expectNoLegalName(tester);
    for (final part in [
      RegExp('\\b${p1['preferredName']}\\b'),
      RegExp(RegExp.escape(p1['visualDescriptor']! as String)),
      RegExp(RegExp.escape(p1['usualArea']! as String)),
    ]) {
      expect(find.textContaining(part), findsNothing);
      expect(find.bySemanticsLabel(part), findsNothing);
    }
  }

  /// A visit started here for P1 (a non-medical one for nobody when [noPatient]) and sent, its summary
  /// set and sent, then set again to other words, which the server answers, three pushes in a row, with
  /// the first set's receipt: it holds another value under the change's ID, for the same field of the
  /// same visit. Then no signal.
  Future<String> faulted(WidgetTester tester, AppHarness h, {bool noPatient = false}) async {
    final store = h.sync.store!;
    final visit = noPatient ? startVisit(h, kind: VisitKind.nonMedical, noPatient: true) : startVisit(h);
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
      final set = await refusedHash(tester, h);
      await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Home')));
      await settle(tester);
      await tapOn(tester, find.text('Needs attention'));
      expect(location(tester), '/attention');
      await expectShown(tester, find.text('Summary'));
      // Its card is built whole by now: the other kind's words, and a card without when the change was
      // made or without Open the chart, fail here, before any scroll looks for this kind's.
      expect(find.textContaining('server’s copy'), findsNothing);
      expect(find.text(madeLine(tester, h, set)), findsOneWidget);
      // Open the chart moves the person; nothing on the card fixes a fault.
      expect(find.byType(FilledButton), findsNothing);
      expect(find.byType(OutlinedButton), findsOneWidget);
      expect(find.widgetWithText(OutlinedButton, 'Open the chart'), findsOneWidget);
      await expectShown(
        tester,
        find.text('The server can’t read this change the way this phone wrote it. Tell a Program Admin.'),
      );
      await expectShown(tester, find.text(madeLine(tester, h, set)));
      await expectShown(tester, find.text('It stays on this phone and keeps trying to sync.'));
      await expectShown(tester, find.widgetWithText(OutlinedButton, 'Open the chart'));
      expectNothingOfP1(tester);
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
      final set = await faulted(tester, h);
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
      // Its card is built whole by now: when the change was made, which the person can tell a Program
      // Admin, and Open the chart fail here if missing, before any scroll looks for them (review B,
      // question 5).
      expect(find.text(madeLine(tester, h, set)), findsOneWidget);
      expect(find.byType(FilledButton), findsNothing);
      expect(find.byType(OutlinedButton), findsOneWidget);
      expect(find.widgetWithText(OutlinedButton, 'Open the chart'), findsOneWidget);
      const said = 'The server’s copy of this change doesn’t match what this phone sent. Tell a Program Admin.';
      await expectShown(tester, find.text(said));
      expectOwnHeading(tester, 'Summary', find.text(said));
      await expectShown(tester, find.text(madeLine(tester, h, set)));
      await expectShown(tester, find.text('It stays on this phone and keeps trying to sync.'));
      expectNothingOfP1(tester);
      await expectScreenOk(tester);

      // Open the chart: the visit's patient's, where the person can see what the change was about.
      await tapOn(tester, find.widgetWithText(OutlinedButton, 'Open the chart'));
      expect(location(tester), '/patients/$p1Id');
      handle.dispose();
    });
  }

  testWidgets('a sync fault with no patient says when it was made, with no button', (tester) async {
    final h = await signInToChart(tester);
    final set = await faulted(tester, h, noPatient: true);
    await home(tester);
    await tapOn(tester, find.text('Needs attention'));
    expect(location(tester), '/attention');
    await expectShown(tester, find.text('Summary'));
    // Its card is built whole by now: a button, or a card without when the change was made, fails here.
    expect(find.text(madeLine(tester, h, set)), findsOneWidget);
    expect(find.byType(FilledButton), findsNothing);
    expect(find.byType(OutlinedButton), findsNothing);
    await expectShown(
      tester,
      find.text('The server’s copy of this change doesn’t match what this phone sent. Tell a Program Admin.'),
    );
    await expectShown(tester, find.text(madeLine(tester, h, set)));
    await expectShown(tester, find.text('It stays on this phone and keeps trying to sync.'));
  });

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
  /// another change under that ID, so it refuses this one (review finding SA-3). Then no signal. A sync
  /// fault made before it waits out its own backoff meanwhile, in the outbox before what this makes.
  Future<String> reusedId(WidgetTester tester, AppHarness h) async {
    final store = h.sync.store!;
    final first = startVisit(h);
    final second = startVisit(h);
    h.server.offline = false;
    await syncAndRefresh(tester, h);
    store.setField(first, 'summary', 'Demo: seen at the shelter door');
    final onFirst = store.outbox().last.changeId;
    await syncAndRefresh(tester, h);
    store.setField(second, 'summary', 'Demo: seen at the shelter door');
    final onSecond = store.outbox().last.changeId;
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

  // Review A, question 4: the sign-out dialog said a sync fault would finish syncing the next time the
  // person signs in, and counted it as needing their attention. It says it won't sync until it's fixed
  // on the server, and whom to tell; without a fault its words are as they were.
  const keptBody =
      'Signing out won’t delete them. They stay encrypted on this phone and finish syncing the next '
      'time you sign in here. Nobody else who signs in on this phone can see them.';
  const faultBody =
      'Signing out won’t delete them. They stay encrypted on this phone. Nobody else who signs in on '
      'this phone can see them.';
  const faultLine = '1 change won’t sync until it’s fixed on the server. Tell a Program Admin.';
  const restLine = 'The rest finish syncing the next time you sign in here.';

  for (final run in runs) {
    testWidgets('signing out with a sync fault says it won’t sync until it’s fixed on the server '
        '(${runName(run)})', (tester) async {
      final handle = tester.ensureSemantics();
      final h = await signInToChart(tester, run: run);
      await faulted(tester, h);
      await home(tester);
      await tapOn(tester, find.widgetWithText(TextButton, 'Sign out'));
      expect(find.text('Some records haven’t synced'), findsOneWidget);
      expect(find.text(faultBody), findsOneWidget);
      // Only the fault waits: nothing else finishes syncing, and nothing needs the person's attention.
      expect(find.text(faultLine), findsOneWidget);
      expect(find.textContaining('finish syncing'), findsNothing);
      expect(find.textContaining('attention'), findsNothing);
      await expectScreenOk(tester);
      handle.dispose();
    });
  }

  testWidgets('signing out with a sync fault, a refusal and other work counts each as it is', (tester) async {
    final h = await signInToChart(tester);
    await faulted(tester, h);
    // A refusal the person must see to, then a visit that syncs with signal.
    await reusedId(tester, h);
    startVisit(h);
    final store = h.sync.store!;
    expect(store.syncFaults(), hasLength(1));
    expect(store.needsAttention(), hasLength(1));
    await home(tester);
    await tapOn(tester, find.widgetWithText(TextButton, 'Sign out'));
    expect(find.text(faultBody), findsOneWidget);
    expect(find.text('$faultLine $restLine'), findsOneWidget);
    expect(find.text('1 item needs attention before it can sync.'), findsOneWidget);
  });

  testWidgets('signing out with a refusal and no sync fault keeps the words as they were', (tester) async {
    final h = await signInToChart(tester);
    await reusedId(tester, h);
    await home(tester);
    await tapOn(tester, find.widgetWithText(TextButton, 'Sign out'));
    expect(find.text('Some records haven’t synced'), findsOneWidget);
    expect(find.text(keptBody), findsOneWidget);
    expect(find.text('1 item needs attention before it can sync.'), findsOneWidget);
    expect(find.textContaining('fixed on the server'), findsNothing);
  });

  // The attention line said "before it can sync" whatever the count (w2fix-s's open question).
  testWidgets('signing out with two refusals says they need attention before they can sync', (tester) async {
    final h = await signInToChart(tester);
    final store = h.sync.store!;
    final taken = startVisit(h);
    final visits = [startVisit(h), startVisit(h)];
    h.server.offline = false;
    await syncAndRefresh(tester, h);
    store.setField(taken, 'summary', 'Demo: seen at the shelter door');
    final onTaken = store.outbox().last.changeId;
    await syncAndRefresh(tester, h);
    final reused = <String>[];
    for (final visit in visits) {
      store.setField(visit, 'summary', 'Demo: seen at the shelter door');
      reused.add(store.outbox().last.changeId);
      h.server.receipts[reused.last] = h.server.receipts[onTaken]!;
    }
    await syncAndRefresh(tester, h);
    h.server.offline = true;
    expect(store.needsAttention().map((e) => e.changeId), unorderedEquals(reused));
    await home(tester);
    await tapOn(tester, find.widgetWithText(TextButton, 'Sign out'));
    expect(find.text('2 items need attention before they can sync.'), findsOneWidget);
  });
}

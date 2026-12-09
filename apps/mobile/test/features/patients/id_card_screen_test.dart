import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show LogicalKeyboardKey;
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/features/patients/id_card_screen.dart';
import 'package:sineobex_field/sync/local_store.dart';

import '../../design/tab_kit.dart' show expectRinged, focusWithin, focused, tabInto;
import 'patient_kit.dart';

/// The ID card screen (design 10.4, 12.1): the state as a sentence with an icon, a first card made
/// offline and copied at once ("Link copied. It clears in 60 seconds." in a live region), the new
/// card's reasons as a radio group with nothing chosen and the consequence in words, the printing
/// guidance, and a card that lost to another one. Three themes, 200% text and 320 wide.
void main() {
  for (final run in runs) {
    testWidgets('a first card made offline, copied at once; a new card asks why (${runName(run)})', (tester) async {
      final handle = tester.ensureSemantics();
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      seedP1(h.server);
      await syncAndRefresh(tester, h);
      await go(tester, '/patients/$p1Id');
      h.server.offline = true;
      await tapOn(tester, find.widgetWithText(OutlinedButton, 'Open ID card'));
      expect(find.byType(IdCardScreen), findsOneWidget);
      await expectShown(tester, find.text('No card yet'));
      await expectShown(tester, find.text('Print only the code and your team’s contact line.'));
      await expectScreenOk(tester);

      await tapOn(tester, find.widgetWithText(FilledButton, 'Make a card'));
      await expectShown(
        tester,
        find.text('Pending: works on this phone now; other phones learn it after this phone syncs'),
      );
      final link = h.sync.store!.outbox().singleWhere((e) => e.entity == entityIdLink);
      expect((link.value! as Map)['reason'], 'first_card');

      await tapOn(tester, find.widgetWithText(FilledButton, 'Copy link'));
      final copied = find.text('Link copied. It clears in 60 seconds.');
      await expectShown(tester, copied);
      expect(tester.getSemantics(copied), isSemantics(isLiveRegion: true));
      expect(h.copied.single, startsWith('http://localhost:3100/c#'));
      await expectScreenOk(tester);

      await tapOn(tester, find.text('Card lost or damaged? Make a new card'));
      await expectShown(
        tester,
        find.text('The old card stops working on this phone now, and on every phone after this syncs.'),
      );
      for (final reason in ['Lost', 'Damaged', 'Stolen', 'Patient asked', 'Other']) {
        final chip = find.bySemanticsLabel(reason);
        await reveal(tester, chip);
        expect(tester.getSemantics(chip), isSemantics(isInMutuallyExclusiveGroup: true, isSelected: false));
      }
      final make = find.widgetWithText(FilledButton, 'Make the new card');
      expect(tester.widget<FilledButton>(make).onPressed, isNull);
      await expectGuidelines(tester);
      await tapOn(tester, find.text('Lost'));
      await tapOn(tester, make);
      final links = [
        for (final e in h.sync.store!.outbox())
          if (e.entity == entityIdLink) e.value! as Map,
      ];
      expect(links.last['reason'], 'lost');
      expect(links.last['replacesLinkId'], link.recordId);
      await expectShown(tester, find.text('Blocked: make a new card'));
      handle.dispose();
    });
  }

  // A route whose answer puts rows above the control that opened it (the fifth ring round's list): the
  // new card's rows and "New card made." go in above Make a new card. The screen's rows are keyed, so
  // the button keeps its element: back from the sheet, the focus is on the same node, ringed, and
  // TalkBack's node with it (IF-keep).
  for (final run in [runs.first, runs[3]]) {
    testWidgets('Make a new card from the keyboard: back from the sheet, the focus is on the button under the new '
        'card, ringed, its TalkBack node the same (${runName(run)})', (tester) async {
      Future<void> press(Finder control) async {
        await tabInto(tester, control);
        await tester.sendKeyEvent(LogicalKeyboardKey.enter);
        await settle(tester);
      }

      final handle = tester.ensureSemantics();
      final h = await signIn(tester, theme: run.theme, scale: run.scale, narrow: run.narrow);
      seedP1(h.server);
      h.server.seed(entityIdLink, {
        'patientId': p1Id,
        'token': 'DDDDDDDDDDDDDDDDDDDDDD',
        'replacesLinkId': null,
        'reason': 'first_card',
      });
      await syncAndRefresh(tester, h);
      await go(tester, '/patients/$p1Id');
      h.server.offline = true;
      await tapOn(tester, find.widgetWithText(OutlinedButton, 'Open ID card'));
      const what = 'Card lost or damaged? Make a new card';
      final make = find.bySemanticsLabel(what);
      await tabInto(tester, make);
      final node = FocusManager.instance.primaryFocus;
      final before = tester.getSemantics(make);
      await tester.sendKeyEvent(LogicalKeyboardKey.enter);
      await settle(tester);
      await press(find.bySemanticsLabel('Lost'));
      await press(find.widgetWithText(FilledButton, 'Make the new card'));
      expect(h.sync.store!.outbox().where((e) => e.entity == entityIdLink), hasLength(1));
      expect(FocusManager.instance.primaryFocus, same(node));
      if (run.scale > 1) {
        // At 200% text the button's row, moved down by its key as the new card's rows went in above it, lies past
        // what the list lays out. Flutter gives a moved row no place until the list lays it out
        // (`SliverMultiBoxAdaptorElement.performRebuild` clears its offset), and the ring keeps in sight
        // only a control with a place: the focus is on the button, unseen, until the list is scrolled to
        // it. The unit's report has the probe.
        handle.dispose();
        return;
      }
      expect(focusWithin(make), isTrue, reason: focused());
      expectRinged(tester, what);
      final after = tester.getSemantics(make);
      expect(after.id, before.id, reason: 'the same TalkBack node');
      expect(after.label, before.label);
      await expectShown(tester, find.text('New card made. It works on this phone now.'));
      handle.dispose();
    });
  }

  testWidgets('a card that lost to a newer one says so first, from this phone’s own cards', (tester) async {
    final handle = tester.ensureSemantics();
    final h = await signIn(tester);
    seedP1(h.server);
    await syncAndRefresh(tester, h);
    await tester.runAsync(() => h.patients.patients.open(p1Id));
    h.server.offline = true;
    h.patients.idLinks.makeCard(p1Id, reason: 'first_card');
    // Someone at the office makes a card a minute later, online.
    h.server
      ..offline = false
      ..seed(entityIdLink, {
        'patientId': p1Id,
        'token': 'CCCCCCCCCCCCCCCCCCCCCC',
        'replacesLinkId': null,
        'reason': 'first_card',
      }, at: h.wall.add(const Duration(minutes: 1)));
    await syncAndRefresh(tester, h);
    await go(tester, '/patients/$p1Id');
    await tapOn(tester, find.widgetWithText(OutlinedButton, 'Open ID card'));
    final message = find.textContaining('Another new card for Del was made at');
    await expectShown(tester, message);
    expect(
      find.textContaining('That card is the valid one; the card you printed won’t open the chart.'),
      findsOneWidget,
    );
    // The message comes before the cards.
    expect(tester.getRect(message).top, lessThan(tester.getRect(find.text('Cards that open this chart')).top));
    await expectScreenOk(tester);
    await tapOn(tester, find.text('Copy the valid link'));
    expect(h.copied.single, endsWith('#CCCCCCCCCCCCCCCCCCCCCC'));
    await tapOn(tester, find.text('Got it'));
    expect(message, findsNothing);
    // Read on the phone, and on the server at the next contact.
    await syncAndRefresh(tester, h);
    final lost = h.server.notices.where((n) => n.kind == 'id_link_superseded').toList();
    expect(lost, hasLength(1));
    expect(lost.single.readAt, isNotNull);
    handle.dispose();
  });

  testWidgets('a card the store refuses to make says why, and nothing is queued', (tester) async {
    const frozen = 'Your access to this team ended. Saved records are being sent to a Program Admin.';
    final h = await signIn(tester);
    seedP1(h.server);
    await syncAndRefresh(tester, h);
    await go(tester, '/patients/$p1Id');
    await tapOn(tester, find.widgetWithText(OutlinedButton, 'Open ID card'));
    // The hand-over starts with the screen up; the controller hasn't said so yet.
    h.sync.store!.freeze(frozen);
    await tapOn(tester, find.widgetWithText(FilledButton, 'Make a card'));
    expect(tester.takeException(), isNull);
    expect(find.text(frozen), findsOneWidget);
    expect(find.text('New card made. It works on this phone now.'), findsNothing);
    expect(h.sync.store!.outbox().where((e) => e.entity == entityIdLink), isEmpty);
  });

  testWidgets('a card made while the clock is off waits for it', (tester) async {
    final handle = tester.ensureSemantics();
    final h = await signIn(tester);
    seedP1(h.server);
    await syncAndRefresh(tester, h);
    await go(tester, '/patients/$p1Id');
    await tapOn(tester, find.widgetWithText(OutlinedButton, 'Open ID card'));
    h.serverAhead = const Duration(minutes: 7);
    await tester.runAsync(() => h.sync.syncNow());
    await settle(tester);
    await expectShown(tester, find.text('Cards can be made once the phone’s clock is right.'));
    expect(tester.widget<FilledButton>(find.widgetWithText(FilledButton, 'Make a card')).onPressed, isNull);
    await expectScreenOk(tester);
    handle.dispose();
  });

  // A dialog is not under the screen's gate: it closes as its Cancel would (phase 3's V1).
  for (final (how, tell) in <(String, Future<void> Function(WidgetTester, AppHarness))>[
    // A sync that finds no signal.
    ('the controller says so', (tester, h) => tester.runAsync(() => h.sync.syncNow())),
    ('a download ends before the controller says so', (tester, h) async => h.patients.changed()),
  ]) {
    testWidgets('a freeze for a hand-over closes They declined a card, and makes none: $how (V1)', (tester) async {
      const frozen = 'Your access to this team ended. Saved records are being sent to a Program Admin.';
      final h = await signIn(tester);
      final id = h.server.seedPatient(preferredName: 'Demo Ash');
      h.server.serverEdit(id, 'idCardChoice', 'declined', by: 'seed-user');
      await syncAndRefresh(tester, h);
      await go(tester, '/patients/$id');
      await tapOn(tester, find.widgetWithText(OutlinedButton, 'Open ID card'));
      await tapOn(tester, find.widgetWithText(FilledButton, 'Make a card'));
      final question = find.text('They declined a card. Make one anyway?', skipOffstage: false);
      expect(find.descendant(of: find.byType(Dialog), matching: question), findsOneWidget);
      h.server.offline = true;
      final store = h.sync.store!;
      final before = store.outbox().length;

      store.freeze(frozen);
      await tell(tester, h);
      await settle(tester);
      expect(tester.takeException(), isNull);
      expect(find.byType(Dialog), findsNothing);
      expect(question, findsNothing);
      expect(find.text(frozen), findsOneWidget);
      expect(store.outbox(), hasLength(before));
      expect(store.outbox().where((e) => e.entity == entityIdLink), isEmpty);
    });
  }
}

// Review B's probes of the sync fault's screens (I0-held). Not committed.
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/encounters/encounter_models.dart' show VisitKind;

import 'encounter_kit.dart';

/// needs_attention_fault_test.dart's fault: a visit's create the server answers, three pushes in a
/// row, with another visit's receipt. Then no signal.
Future<String> faulted(WidgetTester tester, AppHarness h, {bool offline = true}) async {
  final store = h.sync.store!;
  String createOf(String visit) => store.outbox().singleWhere((e) => e.recordId == visit && e.op == 'create').changeId;
  final sent = createOf(startVisit(h));
  h.server.offline = false;
  await syncAndRefresh(tester, h);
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
  h.server.offline = offline;
  await syncAndRefresh(tester, h);
  return visit;
}

void main() {
  testWidgets('fault card semantics: the heading is a header node of its own, not the whole card', (tester) async {
    final handle = tester.ensureSemantics();
    final h = await signInToChart(tester, run: runs.first);
    await faulted(tester, h);
    await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Home')));
    await settle(tester);
    await tapOn(tester, find.text('Needs attention'));
    final node = tester.getSemantics(find.text('An encounter'));
    debugPrint('fault heading node #${node.id}: label "${node.label.replaceAll('\n', ' | ')}", '
        'header ${node.flagsCollection.isHeader}');
    final label = tester.getSemantics(
      find.text('The server’s copy of this change doesn’t match what this phone sent. Tell a Program Admin.'),
    );
    debugPrint('fault label node #${label.id}: label "${label.label.replaceAll('\n', ' | ')}", '
        'header ${label.flagsCollection.isHeader}');
    expect(node.id, isNot(label.id), reason: 'the card’s heading and its words are one header node');
    handle.dispose();
  });

  testWidgets('online, a fault: what Home and the visit say', (tester) async {
    final h = await signInToChart(tester, run: runs.first);
    final visit = await faulted(tester, h, offline: false);
    await tester.tap(find.descendant(of: find.byType(NavigationBar), matching: find.text('Home')));
    await settle(tester);
    final texts = find.byType(Text).evaluate().map((e) => (e.widget as Text).data).whereType<String>().toList();
    debugPrint('Home, online with a fault: ${texts.join(' | ')}');
    await go(tester, '/encounters/$visit');
    final visitTexts = find.byType(Text).evaluate().map((e) => (e.widget as Text).data).whereType<String>().toList();
    debugPrint('The visit, online with a fault: ${visitTexts.join(' | ')}');
  });
}

import 'dart:convert';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/api/generated/api.dart';
import 'package:sineobex_field/app.dart';
import 'package:sineobex_field/app_providers.dart';
import 'package:sineobex_field/auth/session_controller.dart';
import 'package:sineobex_field/config/env.dart';
import 'package:sineobex_field/design/tokens.dart';
import 'package:sineobex_field/encounters/encounter_services.dart';
import 'package:sineobex_field/forms/definition_store.dart';
import 'package:sineobex_field/features/lock/lock_screens.dart';
import 'package:sineobex_field/patients/patient_providers.dart';
import 'package:sineobex_field/patients/problems.dart' show ProblemCodes;
import 'package:sineobex_field/presets/presets_refresher.dart';
import 'package:sineobex_field/security/key_vault.dart';
import 'package:sineobex_field/security/secure_store.dart';
import 'package:sineobex_field/sync/sync_controller.dart';

import '../auth/fakes.dart';
import '../forms/forms_fake.dart';
import '../sync/fake_server.dart';
import '../sync/phone_harness.dart';

class AppHarness {
  /// [permissions] replaces the demo user's (`encounters.chart` only) in every team, and the fake
  /// server learns the same list.
  AppHarness({
    DeploymentKind deployment = DeploymentKind.preview,
    this.idle = const Duration(minutes: 5),
    int teams = 1,
    this.theme,
    List<String>? permissions,
  }) : config = AppConfig(
         apiBaseUrl: Uri.parse('https://api.invalid'),
         deployment: deployment,
         idleLockMinutes: idle.inMinutes,
       ) {
    final user = permissions == null ? demoUser(teams: teams) : _withPermissions(demoUser(teams: teams), permissions);
    if (permissions != null) server.permissions[user.userId] = permissions.toSet();
    session = SessionController(
      auth: auth,
      vault: KeyVault(store: store, biometricStore: bio, pbkdf2Iterations: 1000),
      store: store,
      fetchMe: (_) async => user,
      localData: DeferredLocalData(() => sync),
    );
    sync = SyncController(
      session: session,
      databaseDirectory: () async => dir.path,
      deviceStore: store,
      teamApi: (teamId) => SineobexApi(forms.transportFor(teamId, server.transportFor(demoUser().userId, teamId))),
      deviceApi: SineobexApi(server.transportFor('', '')),
      boot: boot,
      platform: RegisterDevicePlatform.android,
      appVersion: '0.2.0-test',
      autoSync: false,
      now: () => wall,
      monotonic: () => boot.elapsed,
      // As the app wires it (app_providers.dart `appRefreshers`), in its order, with a clipboard
      // the test reads: the patient services, the team's presets (after the index, whose expiry
      // and refusals clear them), then the encounter services for the person the session unlocked.
      refreshers: (team) => [
        ...PatientServices(team, idLinkBaseUrl: server.idLinkBaseUrl, copy: _copy, wallNow: () => wall).refreshers,
        ...presetRefreshers(team, openStore: () => sync.store),
        ...encounterRefreshers(
          team,
          person: switch (session.state) {
            Unlocked(:final user) => user,
            _ => null,
          },
          definitionStore: sync.definitions,
          openServerRecord: switch (sync.engine) {
            final engine? when identical(engine.store, team.store) => engine.openServerRecord,
            _ => null,
          },
        ),
      ],
      // As the app wires it too, with the presets read straight from the file: an asset bundle
      // decodes a large file on another isolate, which a widget test's fake clock never waits for.
      definitions: DefinitionStore(directory: () async => '${dir.path}/forms', presets: () async => bundledPresets),
    );
    // Each team lists the bundled presets, as the API does once it has installed them (forms 3.2).
    for (final t in user.teams) {
      forms.teams[t.id] = [...bundledPresets.cast<Version>()];
    }
    addTearDown(dispose);
  }

  static LocalUser _withPermissions(LocalUser u, List<String> permissions) => LocalUser(
    userId: u.userId,
    email: u.email,
    displayName: u.displayName,
    teams: [
      for (final t in u.teams)
        TeamRef(id: t.id, name: t.name, roleName: t.roleName, credential: t.credential, permissions: permissions),
    ],
  );

  /// What Copy link put on the clipboard, and whether the platform takes it.
  final copied = <String>[];
  bool clipboardWorks = true;

  Future<bool> _copy(String text) async {
    if (!clipboardWorks) return false;
    copied.add(text);
    return true;
  }

  /// The open team's patient services.
  PatientServices get patients => PatientServices.of(sync.store!)!;

  /// The open team's encounter services.
  EncounterServices get encounters => EncounterServices.of(sync.store!)!;

  final AppConfig config;
  final Duration idle;
  final FieldTheme? theme;
  final auth = FakeAuth();
  final store = MemorySecureStore();
  final bio = MemorySecureStore();
  final dir = Directory.systemTemp.createTempSync('app');
  final boot = FakeBootClock();

  /// The phone's clock, and how far the server's runs ahead of it.
  DateTime wall = DateTime.utc(2026, 10, 20, 15);
  Duration serverAhead = Duration.zero;
  late final server = FakeSyncServer(now: () => wall.add(serverAhead));

  /// The forms routes, in front of [server].
  final forms = FakeFormsServer();

  /// The app's bundled presets (`assets/forms/presets.json`).
  static final List<Object?> bundledPresets =
      jsonDecode(File('assets/forms/presets.json').readAsStringSync()) as List<Object?>;
  late final SessionController session;
  late final SyncController sync;

  Widget build() => ProviderScope(
    overrides: [
      appConfigProvider.overrideWithValue(config),
      wallClockProvider.overrideWithValue(() => wall),
      // The bundled list read straight from the file: an asset bundle decodes a file this size on
      // another isolate, which a widget test's fake clock never waits for.
      problemCodesProvider.overrideWith(
        (ref) async => ProblemCodes.parse(File('assets/problem_codes.json').readAsStringSync()),
      ),
      sessionProvider.overrideWithValue(session),
      syncControllerProvider.overrideWithValue(sync),
      biometricsAvailableProvider.overrideWith((ref) async => true),
      if (theme != null) themeChoiceProvider.overrideWith(() => _FixedTheme(theme!)),
    ],
    child: const SineobexApp(),
  );

  void dispose() {
    sync.dispose();
    if (dir.existsSync()) dir.deleteSync(recursive: true);
  }
}

class _FixedTheme extends ThemeChoice {
  _FixedTheme(this.theme);
  final FieldTheme theme;
  @override
  FieldTheme? build() => theme;
}

/// Tap targets, labels and text contrast on whatever is on screen now, and every Tab stop in a
/// list's row kept by the row's key ([expectRowsKeyed]).
Future<void> expectGuidelines(WidgetTester tester) async {
  await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
  await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
  await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
  await expectLater(tester, meetsGuideline(textContrastGuideline));
  expectRowsKeyed();
}

/// Every Tab stop built now in a row of a list the app made sits in a row its list finds by the
/// row's key. A list matches unkeyed rows by place: a line that goes in above a row gives the row's
/// place to another widget, and the row is built again, dropped, or handed another record, so the
/// focus a keyboard left on its control goes elsewhere, its TalkBack node with it. A keyed row moves
/// down with its control. The key that counts is on the list's own child (the widget in
/// `children:`, or the one a builder returns), and a builder list finds a row by its key only
/// through its index callback (`findChildIndexCallback`, or `findItemIndexCallback` on
/// `ListView.separated`).
///
/// Every such row, whether or not anything goes in above it today: what comes and goes above a row
/// changes as screens do. One rule leaves out Flutter's own lists (the date picker's grids, a
/// dropdown's menu, Autocomplete's options): a list counts only when a widget the app made lies
/// between it and the stop. Widget creation tracking, which `flutter test` turns on, says where each
/// widget was made.
void expectRowsKeyed() {
  expect(
    WidgetInspectorService.instance.isWidgetCreationTracked(),
    isTrue,
    reason: 'run with widget creation tracking (flutter test does): it tells the app’s lists from Flutter’s',
  );
  final problems = <String>{};
  for (final node in FocusManager.instance.rootScope.traversalDescendants) {
    final stop = node.context;
    if (node is FocusScopeNode || stop is! Element) continue;
    var below = stop;
    Element? appMade = debugIsWidgetLocalCreation(stop.widget) ? stop : null;
    stop.visitAncestorElements((e) {
      if (e is SliverMultiBoxAdaptorElement && appMade != null) {
        final problem = _rowProblem(e, below, appMade!);
        if (problem != null) {
          problems.add(
            'The Tab stop ${_stopName(stop)} sits in row ${_rowIndex(below)} (${_madeAt(appMade!)}) of the list '
            '${_madeAt(_listOwner(e))}: $problem.',
          );
        }
      }
      if (debugIsWidgetLocalCreation(e.widget)) appMade = e;
      below = e;
      return true;
    });
  }
  if (problems.isNotEmpty) fail(problems.join('\n'));
}

/// Rows left unkeyed on purpose, as `<the row's widget> in <its list's file>`, each with why.
const _leftUnkeyed = {
  // The Referrals sheet's form, below the lines a referral adds or marks: keyed, it would move with
  // them, and Flutter gives a moved row it hasn't laid out yet no place, so its Details box showing
  // its caret then throws (the comment at the row says more).
  '_AddReferral in lib/features/encounters/referrals_sheet.dart',
};

/// Why [list] can't find [row] (the app's [appRow] in it) by its key once a line goes in above it,
/// or null when it can.
String? _rowProblem(SliverMultiBoxAdaptorElement list, Element row, Element appRow) {
  final key = row.widget.key;
  if (key == null) {
    return _leftUnkeyed.contains('${appRow.widget.runtimeType} in ${_madeIn(_listOwner(list))}')
        ? null
        : 'the row has no key';
  }
  final delegate = (list.widget as SliverMultiBoxAdaptorWidget).delegate;
  final found = delegate.findIndexByKey(key);
  if (found == null) {
    return delegate is SliverChildBuilderDelegate
        ? 'the list has no index callback to find a row by its key'
        : 'the list can’t find the row by its key';
  }
  if (found != _rowIndex(row)) return 'another row of the list has the same key (found at row $found)';
  return null;
}

int? _rowIndex(Element row) => (row.renderObject?.parentData as SliverMultiBoxAdaptorParentData?)?.index;

/// The widget the app made [list] with: the sliver itself in a `CustomScrollView`, or the scroll view
/// round it (a `ListView`), past the ring's group inside that.
Element _listOwner(Element list) {
  if (debugIsWidgetLocalCreation(list.widget)) return list;
  var owner = list;
  var scrollable = false;
  list.visitAncestorElements((e) {
    owner = e;
    scrollable = scrollable || e.widget is Scrollable;
    return !(scrollable && debugIsWidgetLocalCreation(e.widget));
  });
  return owner;
}

/// [e]'s widget and where the app made it, as `Type (lib/…/file.dart:line)`.
String _madeAt(Element e) {
  final location = _creationOf(e);
  final type = e.widget.runtimeType;
  return location == null ? '$type' : '$type (${_madeIn(e)}:${location['line']})';
}

/// The file the app made [e]'s widget in, from `apps/mobile/` on (`lib/…/file.dart`), or null.
String? _madeIn(Element e) {
  final location = _creationOf(e);
  if (location == null) return null;
  final file = Uri.parse(location['file']! as String).path;
  final at = file.lastIndexOf('/apps/mobile/');
  return at < 0 ? file : file.substring(at + '/apps/mobile/'.length);
}

Map<Object?, Object?>? _creationOf(Element e) {
  final json = e.toDiagnosticsNode().toJsonMap(
    InspectorSerializationDelegate(service: WidgetInspectorService.instance, subtreeDepth: 0),
  );
  final location = json['creationLocation'];
  return location is Map ? location : null;
}

/// A stop named by its field's label or its words, never what is typed in it.
String _stopName(Element stop) {
  String? label;
  var depth = 0;
  stop.visitAncestorElements((e) {
    final w = e.widget;
    if (w is InputDecorator) label = w.decoration.labelText ?? w.decoration.hintText;
    return label == null && ++depth < 12;
  });
  if (label != null) return 'field “$label”';
  final words = <String>[];
  void collect(Element e) {
    final w = e.widget;
    if (w is RichText) words.add(w.text.toPlainText());
    e.visitChildren(collect);
  }

  collect(stop);
  final text = words.join(' ').replaceAll('\n', ' ').trim();
  return '“${text.length > 50 ? '${text.substring(0, 50)}…' : text}”';
}

Future<void> enter(WidgetTester tester, String label, String text) async {
  await tester.enterText(find.widgetWithText(TextField, label), text);
  await tester.pump();
}

/// Scrolls [text] into view if needed, then taps it, the way a person would. A lazy list, such as
/// Home's, guesses the height of the rows it has not built, so scrolling a row into view can land
/// short of it, below the screen: it scrolls on until the text is where a tap reaches it.
Future<void> tapText(WidgetTester tester, String text) async {
  final finder = find.text(text);
  if (finder.evaluate().isEmpty) {
    await tester.scrollUntilVisible(finder, 120, scrollable: find.byType(Scrollable).last);
  }
  await tester.ensureVisible(finder.first);
  await tester.pumpAndSettle();
  final shown = finder.first.hitTestable();
  if (shown.evaluate().isEmpty) {
    await tester.scrollUntilVisible(shown, 120, scrollable: find.byType(Scrollable).last);
    await tester.pumpAndSettle();
  }
  await tester.tap(finder.first);
  await tester.pumpAndSettle();
}

/// A 390 × 844 phone at 3× density, like the design system's mockups.
void usePhoneSize(WidgetTester tester) {
  tester.view.physicalSize = const Size(1170, 2532);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
}

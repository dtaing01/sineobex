import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/api/generated/api.dart';
import 'package:sineobex_field/api/transport.dart';
import 'package:sineobex_field/auth/session_controller.dart';
import 'package:sineobex_field/patients/patient_providers.dart';
import 'package:sineobex_field/security/key_vault.dart';
import 'package:sineobex_field/security/secure_store.dart';
import 'package:sineobex_field/sync/canonical_json.dart' show valueHash;
import 'package:sineobex_field/sync/device_identity.dart';
import 'package:sineobex_field/sync/local_db.dart';
import 'package:sineobex_field/sync/local_store.dart';
import 'package:sineobex_field/sync/sync_controller.dart';
import 'package:sineobex_field/sync/sync_engine.dart';

import 'package:sineobex_field/sync/entities.dart';

import '../auth/fakes.dart';
import '../presets/platform_presets.dart';
import 'fake_server.dart';
import 'phone_harness.dart';
import 'uplink.dart';

/// The controller with its automatic checks on, as on a real phone: remote wipe while locked or
/// signed out, teams that dropped out of the profile, and the clock across teams. (Second review.)
void main() {
  const pin = '482913';
  final userId = demoUser().userId;
  late Directory dir;
  late FakeSyncServer server;
  late MemorySecureStore store;
  late _HeldStore vaultStore;
  late KeyVault vault;
  late FakeBootClock boot;
  late SessionController session;
  late SyncController sync;
  late DateTime wall;
  var profileTeams = <String>['team-0'];
  final requests = <SentRequest>[];
  RefresherFactory? refreshers;
  var refreshInterval = const Duration(minutes: 15);

  /// Requests to these paths wait until their completer completes.
  final holds = <String, Completer<void>>{};

  /// Changes whose answers name a hash the phone never sent, at every push (plan risk 16).
  final otherHash = <String>{};

  /// Runs at sign-out right after the server's copies were cleared, before the session ends.
  Future<void> Function()? afterClear;

  LocalUser me() {
    final all = demoUser(teams: 2);
    return LocalUser(
      userId: all.userId,
      email: all.email,
      displayName: all.displayName,
      teams: all.teams.where((t) => profileTeams.contains(t.id)).toList(),
    );
  }

  /// A fresh app process on the same phone: the keystore and the files stay.
  Future<void> launch() async {
    session = SessionController(
      auth: FakeAuth(),
      vault: vault,
      store: store,
      fetchMe: (_) async => me(),
      localData: _AfterClear(DeferredLocalData(() => sync), () async => afterClear?.call()),
    );
    sync = SyncController(
      session: session,
      databaseDirectory: () async => dir.path,
      deviceStore: store,
      teamApi: (teamId) =>
          SineobexApi(_ZzFault(_OtherHash(_Held(Uplink(server.transportFor(userId, teamId), log: requests), holds), otherHash))),
      deviceApi: SineobexApi(_ZzAnswers(Uplink(server.transportFor('', ''), log: requests))),
      boot: boot,
      platform: RegisterDevicePlatform.android,
      appVersion: '0.2.0-test',
      interval: const Duration(hours: 1),
      refreshers: refreshers,
      refreshInterval: refreshInterval,
      now: () => wall,
      monotonic: () => boot.elapsed,
    );
    await session.start();
    // Opening the app asks by itself, signed out or locked.
    expect(sync.checksStarted, 1);
    await sync.checkDevices();
  }

  setUp(() async {
    dir = Directory.systemTemp.createTempSync('controller');
    wall = DateTime.utc(2026, 10, 20, 15);
    profileTeams = ['team-0'];
    requests.clear();
    refreshers = null;
    refreshInterval = const Duration(minutes: 15);
    holds.clear();
    otherHash.clear();
    afterClear = null;
    server = FakeSyncServer(now: () => wall);
    store = MemorySecureStore();
    vaultStore = _HeldStore(store);
    vault = KeyVault(store: vaultStore, biometricStore: MemorySecureStore(), pbkdf2Iterations: 1000);
    boot = FakeBootClock();
    await launch();
  });
  tearDown(() {
    sync.dispose();
    dir.deleteSync(recursive: true);
  });

  /// Waits for the open, the unlock sweep and the first sync to finish.
  Future<void> idle() async {
    await sync.ready();
    for (var i = 0; i < 400 && sync.snapshot.syncing; i++) {
      await Future<void>.delayed(const Duration(milliseconds: 5));
    }
  }

  Future<void> signIn() async {
    await session.signIn('clinician@example.com', validPassword);
    await session.verifyCode(validCode);
    if (session.state is NeedsPin) {
      await session.setPin(pin);
    } else {
      await sync.checkDevices();
      await session.unlockWithPin(pin);
    }
    await idle();
  }

  Future<void> openTeam(String teamId) async {
    await session.selectTeam(teamId);
    await idle();
  }

  Future<void> lock() async {
    final before = sync.checksStarted;
    await session.lock();
    expect(sync.checksStarted, greaterThan(before), reason: 'every lock asks by itself');
    await sync.checkDevices();
  }

  bool teamFile(String teamId) => File(LocalDatabase.fileFor(dir.path, userId, teamId)).existsSync();
  String deviceOf(String teamId) => server.devices.entries.firstWhere((d) => d.value.teamId == teamId).key;

  test('a locked phone asks on every lock whether to wipe, and wipes when told', () async {
    await signIn();
    sync.store!.createEncounter(kind: 'medical');
    await lock();
    expect(teamFile('team-0'), isTrue);
    await session.unlockWithPin(pin);
    await idle();
    // Before: only the first lock of an app process asked.
    server.devices[deviceOf('team-0')]!.status = 'wipe_requested';
    await lock();
    expect(teamFile('team-0'), isFalse);
    expect(session.state, isA<SignedOut>());
    expect(server.devices[deviceOf('team-0')]!.status, 'wiped');
  });

  test('data kept by a sign-out at the lock screen can still be wiped, after a restart too', () async {
    await signIn();
    sync.store!.createEncounter(kind: 'medical');
    await lock();
    final before = sync.checksStarted;
    await session.signOut();
    expect(sync.checksStarted, greaterThan(before), reason: 'signing out asks by itself');
    await sync.checkDevices();
    expect(teamFile('team-0'), isTrue);
    expect(await session.keptUsers(), [userId]);

    server.devices[deviceOf('team-0')]!.status = 'wipe_requested';
    sync.dispose();
    await launch();
    expect(session.state, isA<SignedOut>());
    expect(teamFile('team-0'), isFalse);
    expect(await session.keptUsers(), isEmpty);
    expect(await vault.hasVault(userId), isFalse);
    expect(server.devices[deviceOf('team-0')]!.status, 'wiped');
  });

  /// Server data in the open team's file: an index row, its name, and a cached chart's scope.
  void seedServerCopies() {
    final db = sync.store!.database;
    db.execute("INSERT INTO team_index (patient_id, entry_json) VALUES ('p-index', '{}')");
    db.execute(
      "INSERT INTO patient_names (name, patient_id, source, origin) VALUES ('zee', 'p-index', 'preferred', 'index')",
    );
    sync.store!.addScope('p-cached');
    sync.store!.setKv('index.version', '3.idx1');
  }

  /// What of the server's data a team's file still holds, read with [key] (the app is signed out).
  List<int> serverCopiesIn(String teamId, Uint8List key) {
    final db = LocalDatabase.open(LocalDatabase.fileFor(dir.path, userId, teamId), key);
    try {
      int n(String sql) => db.db.select(sql).first.values.first! as int;
      return [
        n('SELECT count(*) FROM team_index'),
        n('SELECT count(*) FROM patient_names'),
        n('SELECT count(*) FROM cache_scopes'),
        n("SELECT count(*) FROM kv WHERE key LIKE 'index.%'"),
        n('SELECT count(*) FROM outbox'),
      ];
    } finally {
      db.close();
    }
  }

  test('signing out deletes the server’s copies from every team file and keeps local work', () async {
    profileTeams = ['team-0', 'team-1'];
    await signIn();
    await openTeam('team-1');
    seedServerCopies();
    await openTeam('team-0');
    seedServerCopies();
    server.offline = true;
    sync.store!.createEncounter(kind: 'medical');
    // Two cached charts, one with a street name added here and not yet synced.
    final worked = server.seedPatient(preferredName: 'Quillon');
    final cleared = server.seedPatient(preferredName: 'Ottoline');
    for (final (id, name) in [(worked, 'quillon'), (cleared, 'ottoline')]) {
      sync.store!.importServerRecord(
        ServerRecord(
          entity: entityPatient,
          id: id,
          status: 'active',
          authorUserId: userId,
          attributes: const {},
          fields: {'preferredName': ServerField(value: name, version: 1)},
        ),
        open: false,
      );
      sync.store!.database.execute(
        "INSERT INTO patient_names (name, patient_id, source, origin) VALUES (?, ?, 'preferred', 'cache')",
        [name, id],
      );
    }
    sync.store!.createRecord(entityAlias, {'patientId': worked, 'alias': 'Quill'});
    final key = session.databaseKey!;
    // "Log out anyway": unsynced work stays, the server's copies don't (design 6.3).
    await session.signOut(keepUnsynced: true);
    expect(serverCopiesIn('team-0', key), [0, 1, 0, 0, 2]);
    expect(serverCopiesIn('team-1', key), [0, 0, 0, 0, 0]);
    // Offline, the worker still finds the patient whose work waits; the cleared chart is gone.
    final db = LocalDatabase.open(LocalDatabase.fileFor(dir.path, userId, 'team-0'), key);
    List<Object?> found(String trigram) => [
      for (final r in db.db.select('SELECT DISTINCT patient_id FROM patient_names WHERE patient_names MATCH ?', [
        '"$trigram"',
      ]))
        r['patient_id'],
    ];
    expect(found('qui'), [worked]);
    expect(found('ott'), isEmpty);
    db.close();
    expect(await store.read(serverCopiesStaleKey(LocalDatabase.fileFor(dir.path, userId, 'team-0'))), isNull);
  });

  test('a sign-out from the lock screen marks each file; the next open clears it before anything reads it', () async {
    await signIn();
    seedServerCopies();
    server.offline = true;
    sync.store!.createEncounter(kind: 'medical');
    final key = session.databaseKey!;
    final marker = serverCopiesStaleKey(LocalDatabase.fileFor(dir.path, userId, 'team-0'));
    await lock();
    await session.signOut();
    expect(await store.read(marker), '1');
    expect(serverCopiesIn('team-0', key), [1, 1, 1, 1, 1]);

    // The first moment the open file can be read, the index is already gone.
    List<int>? firstSeen;
    sync.addListener(() {
      final open = sync.store;
      if (open != null && firstSeen == null) {
        firstSeen = [open.database.select('SELECT count(*) AS n FROM team_index').first['n']! as int];
      }
    });
    await signIn();
    expect(firstSeen, [0]);
    expect(await store.read(marker), isNull);
    expect(sync.store!.unsynced().total, 1);
  });

  // Review P3: the open file was cleared in place, so an index page or a chart that arrived
  // before the session closed it was written back, legal name and a new 24-hour scope included.
  test('downloads still on their way at “Sign out anyway” write nothing back', () async {
    // A field role, which holds the team index.
    refreshers = (t) => patientRefreshers(
      OpenTeam(
        userId: t.userId,
        teamId: t.teamId,
        store: t.store,
        api: t.api,
        clock: t.clock,
        permissions: FakeSyncServer.healthcareStaff.toList(),
      ),
      idLinkBaseUrl: 'http://localhost:3100',
    );
    sync.dispose();
    await launch();
    final p = server.seedPatient(preferredName: 'Del', legalName: {'given': 'Demo', 'family': 'Afterclear'});
    await signIn();
    await sync.refreshNow();
    final services = PatientServices.of(sync.store!)!;
    expect(services.index.state.present, isTrue);
    sync.store!.createEncounter(kind: 'medical');
    final key = session.databaseKey!;

    // A new patient moves the index on; its page and a chart opened a moment ago are on their way.
    server.seedPatient(preferredName: 'Quill', legalName: {'given': 'Demo', 'family': 'Afterclear'});
    holds['/v1/patients/index'] = Completer<void>();
    holds['/v1/patients/charts'] = Completer<void>();
    final indexRun = sync.refreshNow().then<Object?>((_) => null, onError: (Object e) => e);
    // A chart download that finds its database closed fails; it writes nothing.
    final chartRun = services.charts
        .fetch([p], reason: FetchChartsReason.opened, opened: true)
        .then<void>((_) {}, onError: (Object _) {});
    await Future<void>.delayed(const Duration(milliseconds: 20));
    Object? refreshError;
    afterClear = () async {
      // Both answers arrive after the clear, before the session has ended.
      for (final h in holds.values) {
        h.complete();
      }
      refreshError = await indexRun;
      await chartRun;
    };
    await session.signOut(keepUnsynced: true);
    expect(refreshError, isNull, reason: 'a refresher that finds its database closed fails quietly');

    final db = LocalDatabase.open(LocalDatabase.fileFor(dir.path, userId, 'team-0'), key);
    try {
      int n(String sql) => db.db.select(sql).first.values.first! as int;
      expect(
        [
          n('SELECT count(*) FROM team_index'),
          n('SELECT count(*) FROM team_index_staging'),
          n('SELECT count(*) FROM patient_names'),
          n('SELECT count(*) FROM records WHERE patient_id IS NOT NULL'),
          n('SELECT count(*) FROM cache_scopes'),
          n("SELECT count(*) FROM kv WHERE key LIKE 'index.%'"),
          n("SELECT count(*) FROM fields WHERE value_json LIKE '%Afterclear%'"),
          n('SELECT count(*) FROM outbox'),
        ],
        [0, 0, 0, 0, 0, 0, 0, 1],
      );
    } finally {
      db.close();
    }
  });

  test('the open team’s refreshers run at open, after each sync, and on their own timer', () async {
    final reasons = <RefreshReason>[];
    OpenTeam? team;
    refreshers = (t) {
      team = t;
      return [_Refresher(reasons.add)];
    };
    refreshInterval = const Duration(milliseconds: 20);
    sync.dispose();
    await launch();
    await signIn();
    expect(team!.teamId, 'team-0');
    expect(team!.permissions, demoUser().teams.first.permissions);
    expect(identical(team!.store, sync.store), isTrue);
    expect(reasons.take(2), [RefreshReason.opened, RefreshReason.afterSync]);
    await Future<void>.delayed(const Duration(milliseconds: 80));
    expect(reasons.skip(2), contains(RefreshReason.timer));
    // Pull to refresh.
    await sync.refreshNow();
    expect(reasons.last, RefreshReason.manual);
    // Locked: nothing runs.
    await lock();
    final ran = reasons.length;
    await Future<void>.delayed(const Duration(milliseconds: 80));
    expect(reasons, hasLength(ran));
  });

  // Verification finding VS1: an unlock starts its refreshers and its push together. The run's first
  // refresher (the note type list on a real phone) still waits on its answer when the push begins, so
  // the team index's, after it, waits for the push to be answered.
  test('at an unlock, the team index is asked for only once the unlock’s push is answered', () async {
    final first = _Gate();
    refreshers = (t) => [
      first,
      ...patientRefreshers(
        OpenTeam(
          userId: t.userId,
          teamId: t.teamId,
          store: t.store,
          api: t.api,
          clock: t.clock,
          permissions: FakeSyncServer.healthcareStaff.toList(),
        ),
        idLinkBaseUrl: 'http://localhost:3100',
      ),
    ];
    sync.dispose();
    await launch();
    await signIn();
    await sync.refreshNow();
    expect(PatientServices.of(sync.store!)!.index.state.present, isTrue);
    sync.store!.createEncounter(kind: 'medical');
    await lock();
    // Locked long enough that the unlock asks for the index again.
    wall = wall.add(const Duration(minutes: 20));
    boot.advance(const Duration(minutes: 20));
    first.gate = Completer<void>();
    holds['/v1/sync/push'] = Completer<void>();
    final before = requests.length;
    List<String> sent() => [for (final r in requests.skip(before)) r.path];
    Future<void> settle() async {
      for (var i = 0; i < 50; i++) {
        await Future<void>.delayed(Duration.zero);
      }
    }

    await session.unlockWithPin(pin);
    await sync.ready();
    await settle();
    expect(sync.snapshot.syncing, isTrue, reason: 'the unlock’s push is held');
    first.gate!.complete();
    await settle();
    expect(sent(), isNot(contains('/v1/patients/index')), reason: 'the index waits for the push');
    holds['/v1/sync/push']!.complete();
    await idle();
    await sync.refreshNow();
    final paths = sent();
    expect(paths.indexOf('/v1/patients/index'), greaterThan(paths.indexOf('/v1/sync/push')));
    expect(sync.store!.unsynced().total, 0);
  });

  // Verification finding VR8: a run asked for while a push was under way waited for it, then started
  // the moment it ended, before the controller acted on what it brought: a phone its Program Admin had
  // ordered wiped asked for the team index first.
  for (final brings in ['a wipe order', 'a spent device ID', 'lost access']) {
    test('a run waiting on a push that brings $brings ends without asking the server for anything', () async {
      refreshers = (t) => patientRefreshers(
        OpenTeam(
          userId: t.userId,
          teamId: t.teamId,
          store: t.store,
          api: t.api,
          clock: t.clock,
          permissions: FakeSyncServer.healthcareStaff.toList(),
        ),
        idLinkBaseUrl: 'http://localhost:3100',
      );
      sync.dispose();
      await launch();
      await signIn();
      await sync.refreshNow();
      expect(PatientServices.of(sync.store!)!.index.state.present, isTrue);
      sync.store!.createEncounter(kind: 'medical');
      final device = deviceOf('team-0');
      Future<void> settle() async {
        for (var i = 0; i < 50; i++) {
          await Future<void>.delayed(Duration.zero);
        }
      }

      final push = holds['/v1/sync/push'] = Completer<void>();
      final syncing = sync.syncNow();
      await settle();
      final before = requests.length;
      List<String> sent() => [for (final r in requests.skip(before)) r.path];
      // The timer's run waits for the push, and pull to refresh for the timer's run.
      final runs = [sync.refreshNow(reason: RefreshReason.timer), sync.refreshNow()];
      await settle();
      expect(sent(), isEmpty);
      switch (brings) {
        case 'a wipe order':
          server.devices[device]!.status = 'wipe_requested';
        case 'a spent device ID':
          server.devices[device]!.status = 'wiped';
        default:
          server.refuseCode = 'team_suspended';
      }
      push.complete();
      final outcome = await syncing;
      await Future.wait(runs);
      await settle();
      expect(sent(), [
        '/v1/sync/push',
        if (brings == 'a wipe order') '/v1/devices/$device/wiped',
        if (brings == 'lost access') '/v1/devices/$device/status',
      ], reason: 'no refresher asks for anything once the push brought $brings');
      switch (brings) {
        case 'a wipe order':
          expect(outcome, isA<SyncWipeRequested>());
          expect(teamFile('team-0'), isFalse);
          expect(session.state, isA<SignedOut>());
        case 'a spent device ID':
          expect(outcome, isA<SyncDeviceSpent>());
        default:
          expect(outcome, isA<SyncAccessLost>());
          server.refuseCode = null;
      }
      if (brings == 'a wipe order') return;
      // Only the runs asked for before it: the next one asks.
      await sync.refreshNow(reason: RefreshReason.timer);
      expect(sent(), contains('/v1/patients/index'));
    });
  }

  test(
    'a run whose first refresher was still under way when a push brought a spent device ID starts no other',
    () async {
      // The run didn't wait for the push, which began and ended while its note type list downloaded.
      final first = _Gate();
      refreshers = (t) => [
        first,
        ...patientRefreshers(
          OpenTeam(
            userId: t.userId,
            teamId: t.teamId,
            store: t.store,
            api: t.api,
            clock: t.clock,
            permissions: FakeSyncServer.healthcareStaff.toList(),
          ),
          idLinkBaseUrl: 'http://localhost:3100',
        ),
      ];
      sync.dispose();
      await launch();
      await signIn();
      await sync.refreshNow();
      sync.store!.createEncounter(kind: 'medical');
      first.gate = Completer<void>();
      final before = requests.length;
      final run = sync.refreshNow(reason: RefreshReason.timer);
      await Future<void>.delayed(Duration.zero);
      server.devices[deviceOf('team-0')]!.status = 'wiped';
      expect(await sync.syncNow(), isA<SyncDeviceSpent>());
      first.gate!.complete();
      await run;
      expect([for (final r in requests.skip(before)) r.path], ['/v1/sync/push']);
    },
  );

  // Verification finding VR2's error: a lock closed the database while a push was on its way, and its
  // answer then threw out of syncNow ("This database has already been closed"), an unhandled error
  // where nothing awaits it (the open's push, the timer's).
  test('a push whose database a lock closed under it ends quietly, and its change confirms after the unlock', () async {
    final reasons = <RefreshReason>[];
    refreshers = (_) => [_Refresher(reasons.add)];
    sync.dispose();
    await launch();
    await signIn();
    final encounter = sync.store!.createEncounter(kind: 'medical');
    final push = holds['/v1/sync/push'] = Completer<void>();
    final syncing = sync.syncNow().then<Object?>((o) => o, onError: (Object e) => e);
    for (var i = 0; i < 50; i++) {
      await Future<void>.delayed(Duration.zero);
    }
    expect(sync.snapshot.syncing, isTrue, reason: 'the push is held');
    // The timer's run waits for the push.
    reasons.clear();
    final run = sync.refreshNow(reason: RefreshReason.timer);
    await lock();
    push.complete();
    expect(await syncing, isA<SyncClosed>(), reason: 'it ends without an error');
    await run;
    expect(reasons, isEmpty, reason: 'nothing runs for a database the lock closed');
    expect(server.records[encounter], isNotNull, reason: 'the server stored it');
    await session.unlockWithPin(pin);
    await idle();
    expect(sync.store!.outbox(), isEmpty, reason: 'its stored receipt confirmed it at the unlock’s push');
  });

  test('a status this app version doesn’t know never deletes anything', () async {
    await signIn();
    sync.store!.createEncounter(kind: 'medical');
    server.devices[deviceOf('team-0')]!.status = 'suspended';
    final outcome = await sync.syncNow();
    expect((outcome! as SyncFailed).code, 'device_status_unknown');
    expect(sync.store!.unsynced().total, 1);
    await lock();
    expect(teamFile('team-0'), isTrue);
  });

  test('a team that dropped out of the profile hands its unsynced work to quarantine at unlock', () async {
    profileTeams = ['team-0', 'team-1'];
    await signIn();
    await openTeam('team-1');
    server.offline = true;
    sync.store!.createEncounter(kind: 'medical');
    final waiting = sync.store!.outbox().single.changeId;
    await openTeam('team-0');
    await session.signOut(keepUnsynced: true);
    server.offline = false;
    // Removed from team 1 while signed out: it is gone from /v1/me and the team picker.
    server.removedFromTeam.add('$userId/team-1');
    profileTeams = ['team-0'];
    await signIn();
    expect(server.quarantine.keys, [waiting]);
    expect(teamFile('team-1'), isFalse);
    expect(teamFile('team-0'), isTrue);
    expect(server.devices[deviceOf('team-1')]!.status, 'wiped');
    expect(sync.snapshot.elsewhere, 0);
  });

  test('a clock another team found to be off pauses charting in this team too', () async {
    profileTeams = ['team-0', 'team-1'];
    await signIn();
    await openTeam('team-0');
    expect(sync.snapshot.clock.state.name, 'verified');
    wall = wall.subtract(const Duration(hours: 2));
    await sync.checkClock();
    expect(sync.snapshot.clock.paused, isTrue);
    server.offline = true;
    await openTeam('team-1');
    expect(sync.snapshot.clock.paused, isTrue);
    expect(() => sync.store!.createEncounter(kind: 'medical'), throwsA(isA<ChartingPaused>()));
  });

  // ---- third review ----

  for (final (moment, heldKey) in [('checking the PIN', 'dbkey.pin'), ('finishing the unlock', 'bio.enabled')]) {
    test('a wipe that lands while the person is $moment stops the unlock', () async {
      await signIn();
      sync.store!.createEncounter(kind: 'medical');
      await lock();
      server.devices[deviceOf('team-0')]!.status = 'wipe_requested';
      // The unlock is waiting on the keystore when the wipe lands.
      vaultStore
        ..heldKey = heldKey
        ..hold = Completer<void>();
      final unlocking = session.unlockWithPin(pin);
      await Future<void>.delayed(const Duration(milliseconds: 50));
      await sync.checkDevices();
      expect(session.state, isA<SignedOut>());
      vaultStore.hold!.complete();
      await unlocking;
      expect(session.state, isA<SignedOut>());
      expect(session.databaseKey, isNull);
      await sync.ready();
      expect(sync.store, isNull);
      expect(LocalDatabase.filesForUser(dir.path, userId), isEmpty);
    });
  }

  test('a wipe that lands while signing in again leaves no sign-in behind for the wiped person', () async {
    await signIn();
    sync.store!.createEncounter(kind: 'medical');
    await lock();
    await session.signOut();
    server.devices[deviceOf('team-0')]!.status = 'wipe_requested';
    // Signing in again on this phone asks for the same PIN; the wipe lands during it.
    await session.signIn('clinician@example.com', validPassword);
    await session.verifyCode(validCode);
    vaultStore.hold = Completer<void>();
    final unlocking = session.unlockWithPin(pin);
    await Future<void>.delayed(const Duration(milliseconds: 50));
    await sync.checkDevices();
    vaultStore.hold!.complete();
    await unlocking;
    expect(session.state, isA<SignedOut>());
    expect(await store.read('u:$userId:refresh'), isNull);
    expect(await store.read('current.user'), isNull);
  });

  test('a device the server can’t answer for doesn’t stop the rest of the check', () async {
    profileTeams = ['team-0', 'team-1'];
    server.offline = true;
    await signIn();
    // Team 0 was first opened offline: its device ID was never registered.
    await openTeam('team-0');
    sync.store!.createEncounter(kind: 'medical');
    server.offline = false;
    await openTeam('team-1');
    server.devices[deviceOf('team-1')]!.status = 'wipe_requested';
    var statusCalls = 0;
    server.onRequest = (path) {
      if (path.endsWith('/status')) statusCalls++;
    };
    await lock();
    expect(teamFile('team-1'), isFalse);
    expect(teamFile('team-0'), isTrue);
    expect(statusCalls, 1, reason: 'the unregistered device is not asked about');
  });

  test('a failed status request skips only its own team', () async {
    profileTeams = ['team-0', 'team-1'];
    await signIn();
    await openTeam('team-0');
    await openTeam('team-1');
    sync.store!.createEncounter(kind: 'medical');
    final failing = deviceOf('team-0');
    server.devices[deviceOf('team-1')]!.status = 'wipe_requested';
    server.onRequest = (path) {
      if (path.contains(failing)) throw const NetworkException('timeout');
    };
    await lock();
    expect(teamFile('team-1'), isFalse);
    expect(teamFile('team-0'), isTrue);
  });

  test('dropping a team acts only for the person it was meant for', () async {
    profileTeams = ['team-0', 'team-1'];
    await signIn();
    await openTeam('team-0');
    await session.dropTeam('team-0', userId: 'someone-else');
    expect((session.state as Unlocked).user.teams.map((t) => t.id), ['team-0', 'team-1']);
    expect(sync.store, isNotNull);
  });

  test('a hand-over that couldn’t finish stops freezing charting once sync works again', () async {
    await signIn();
    server.removedFromTeam.add('$userId/team-0');
    server.onRequest = (path) {
      if (path.endsWith('/quarantine')) throw const NetworkException('offline');
    };
    sync.store!.createEncounter(kind: 'medical');
    await sync.syncNow();
    expect(() => sync.store!.createEncounter(kind: 'medical'), throwsA(isA<ChartingPaused>()));
    // Removed by mistake, and added back.
    server.removedFromTeam.clear();
    server.onRequest = null;
    expect(await sync.syncNow(), isA<SyncDone>());
    sync.store!.createEncounter(kind: 'medical');
  });

  test('screens hear of a freeze at once, before the hand-over is sent', () async {
    // Screens review V1: a chart on screen goes when the store freezes, so the freeze itself tells
    // the listeners. Waiting for the upload to end would leave the chart up on a dead link.
    await signIn();
    server.removedFromTeam.add('$userId/team-0');
    var heardWhileFrozen = false;
    sync.addListener(() => heardWhileFrozen = heardWhileFrozen || (sync.store?.frozen ?? false));
    final heardBeforeUpload = <bool>[];
    server.onRequest = (path) {
      if (path.endsWith('/quarantine')) {
        heardBeforeUpload.add(heardWhileFrozen);
        throw const NetworkException('offline');
      }
    };
    sync.store!.createEncounter(kind: 'medical');
    await sync.syncNow();
    expect(heardBeforeUpload, [true]);
  });

  test('a removal keeps changes the server couldn’t read on the phone, locked, and says so', () async {
    // Review finding: the hand-over left them out and the wipe then deleted them, while the notice
    // said every unsynced record had been sent.
    await signIn();
    sync.store!.createEncounter(kind: 'medical');
    sync.store!.createEncounter(kind: 'non_medical');
    final unreadable = sync.store!.outbox().last;
    server.malformed.add(unreadable.changeId);
    await sync.syncNow();
    expect(sync.store!.entry(unreadable.changeId)!.state, ChangeState.rejected);
    server.malformed.clear();
    sync.store!.createEncounter(kind: 'medical');
    server.removedFromTeam.add('$userId/team-0');
    await sync.syncNow();
    // Both readable encounters reach the Program Admin; the unreadable one can't.
    expect(server.quarantine, hasLength(2));
    expect(server.quarantine.keys, isNot(contains(unreadable.changeId)));
    expect(teamFile('team-0'), isTrue);
    expect(session.state, isA<Unlocked>());
    expect(sync.snapshot.frozen, contains('couldn’t be sent'));
    expect(sync.store!.entry(unreadable.changeId), isNotNull);
  });

  test('a removal keeps on the phone, locked, every change the hand-over didn’t take, and says how many', () async {
    // Review finding SA-1: a change the server holds under another value, or one it refused, was left
    // under words saying it was being sent to a Program Admin, though no hand-over ever takes it.
    await signIn();
    for (final kind in ['medical', 'medical', 'non_medical']) {
      sync.store!.createEncounter(kind: kind);
    }
    final [underOther, refused, taken] = sync.store!.outbox();
    Map<String, Object?> change(OutboxEntry e, String recordId, Map<String, Object?> value) => {
      'changeId': e.changeId,
      'entity': e.entity,
      'recordId': recordId,
      'op': e.op,
      'value': value,
      'valueHash': valueHash(value),
    };
    // Plan risk 16's premise for the first: the server holds this phone's own change for review under
    // its ID, with another value. Under the second's, someone else's change waits.
    final other = <String, Object?>{'kind': 'non_medical'};
    server.quarantine[underOther.changeId] = change(underOther, underOther.recordId, other);
    server.held[underOther.changeId] = (
      userId: userId,
      deviceId: deviceOf('team-0'),
      reason: 'permission',
      waitsOn: null,
    );
    server.quarantine[refused.changeId] = change(refused, 'e1e00000-0000-4000-8000-000000000002', other);
    server.held[refused.changeId] = (
      userId: 'b0000000-0000-4000-8000-00000000000b',
      deviceId: 'dev-someone-else',
      reason: 'access_removed',
      waitsOn: null,
    );
    server.removedFromTeam.add('$userId/team-0');
    await sync.syncNow();
    expect(server.quarantine[taken.changeId], isNotNull, reason: 'what it could take, it took');
    expect(server.quarantine[underOther.changeId]!['value'], other);
    expect(teamFile('team-0'), isTrue);
    expect(session.state, isA<Unlocked>());
    expect(
      sync.snapshot.frozen,
      'Your access to this team ended. 2 records couldn’t be sent to a Program Admin. They stay locked on '
      'this phone until an administrator erases them.',
    );
    expect(sync.store!.outbox().map((e) => e.changeId), [underOther.changeId, refused.changeId, taken.changeId]);
  });

  test('a wipe whose confirmation couldn’t be sent is confirmed later, after a restart too', () async {
    // Review finding: the device ID was forgotten anyway, so the server and the admin's page
    // showed "wipe requested" forever.
    await signIn();
    sync.store!.createEncounter(kind: 'medical');
    final device = deviceOf('team-0');
    server.devices[device]!.status = 'wipe_requested';
    server.onRequest = (path) {
      if (path.endsWith('/wiped')) throw const NetworkException('offline');
    };
    await lock();
    expect(teamFile('team-0'), isFalse);
    expect(server.devices[device]!.status, 'wipe_requested');
    expect(await UnconfirmedWipes(store).all(), hasLength(1));
    server.onRequest = null;
    sync.dispose();
    await launch();
    expect(server.devices[device]!.status, 'wiped');
    expect(await UnconfirmedWipes(store).all(), isEmpty);
  });

  test('work charted under a device ID the server counts as wiped is kept and syncs under a new one', () async {
    // Review finding: 'wiped' was read as a wipe order, deleting work no admin ordered erased.
    await signIn();
    final spent = deviceOf('team-0');
    // As if this phone's earlier wipe was confirmed but forgetting the ID didn't finish.
    server.devices[spent]!.status = 'wiped';
    final encounter = sync.store!.createEncounter(kind: 'medical');
    expect(await sync.syncNow(), isA<SyncDeviceSpent>());
    expect(teamFile('team-0'), isTrue);
    expect(await sync.syncNow(), isA<SyncDone>());
    expect(server.records[encounter], isNotNull);
    expect(server.devices.keys.where((d) => d != spent && server.devices[d]!.teamId == 'team-0'), hasLength(1));
  });

  test('a wipe the app didn’t finish completes before the team can be opened', () async {
    await signIn();
    final kept = sync.store!.createEncounter(kind: 'medical');
    await lock();
    // The app died after writing the wipe down, before deleting the file.
    await UnconfirmedWipes(store)
        .put(UnconfirmedWipe(userId: userId, teamId: 'team-0', deviceId: deviceOf('team-0'), wipedAt: wall));
    server.offline = true;
    await session.unlockWithPin(pin);
    await idle();
    expect(sync.store!.record(kept), isNull);
    expect(sync.store!.unsynced().total, 0);
  });

  // ---- fourth review ----

  /// The timer's ticks, 20 seconds apart. Returns what the phone sent meanwhile.
  Future<List<SentRequest>> ticks(int n) async {
    final before = requests.length;
    for (var i = 0; i < n; i++) {
      wall = wall.add(const Duration(seconds: 20));
      await sync.tick();
    }
    return requests.sublist(before);
  }

  Iterable<SentRequest> pushes(List<SentRequest> sent) => sent.where((r) => r.path == '/v1/sync/push');
  Iterable<SentRequest> handOvers(List<SentRequest> sent) => sent.where((r) => r.path.endsWith('/quarantine'));
  Iterable<SentRequest> statusChecks(List<SentRequest> sent) => sent.where((r) => r.path.endsWith('/status'));

  test('a hand-over that can’t finish isn’t sent again on every tick, and a wipe order still lands', () async {
    // Review finding: while the app stayed unlocked, every 20 s tick pushed, was refused, and
    // handed over everything again (up to 5,000 changes, several MB), with no backoff.
    await signIn();
    for (var i = 0; i < 80; i++) {
      sync.store!.createEncounter(kind: 'medical');
    }
    final unreadable = sync.store!.outbox()[40];
    server.malformed.add(unreadable.changeId);
    await sync.syncNow();
    server.malformed.clear();
    server.removedFromTeam.add('$userId/team-0');
    await sync.syncNow();
    expect(server.quarantine, hasLength(79));
    expect(sync.snapshot.frozen, contains('couldn’t be sent'));

    final sent = await ticks(5);
    expect(pushes(sent), isEmpty);
    expect(handOvers(sent).fold(0, (n, r) => n + r.changes), 0, reason: 'the server holds all of it already');
    expect(statusChecks(sent).length, lessThan(5), reason: 'asked again after a backoff');
    expect(sync.snapshot.frozen, contains('couldn’t be sent'));
    expect(sync.snapshot.nextAttempt, isNotNull);

    // "Sync now" tries at once.
    final before = requests.length;
    await sync.syncNow();
    expect(pushes(requests.sublist(before)), hasLength(1));
    expect(statusChecks(requests.sublist(before)), hasLength(1));

    // The check at lock still carries out a wipe order.
    server.devices[deviceOf('team-0')]!.status = 'wipe_requested';
    await lock();
    expect(teamFile('team-0'), isFalse);
    expect(session.state, isA<SignedOut>());
  });

  test('a hand-over the review queue had no room for finishes on a later tick, then the phone wipes', () async {
    await signIn();
    for (var i = 0; i < 3; i++) {
      sync.store!.createEncounter(kind: 'medical');
    }
    var full = true;
    server.onRequest = (path) {
      if (full && path.endsWith('/quarantine')) {
        throw const ApiException(
          409,
          'quarantine_full',
          'Your phones have handed over more than a Program Admin can review.',
        );
      }
    };
    server.removedFromTeam.add('$userId/team-0');
    await sync.syncNow();
    expect(sync.snapshot.frozen, isNotNull);

    final sent = await ticks(5);
    expect(pushes(sent), isEmpty);
    expect(handOvers(sent).length, lessThan(5));
    expect(teamFile('team-0'), isTrue);

    // A Program Admin works through the queue; the next try after the backoff hands over.
    full = false;
    wall = wall.add(const Duration(minutes: 11));
    await sync.tick();
    expect(server.quarantine, hasLength(3));
    expect(teamFile('team-0'), isFalse);
    expect(session.state, isA<SignedOut>());
  });

  test('access given back while a hand-over waits: a tick sees it and syncing goes on', () async {
    await signIn();
    sync.store!.createEncounter(kind: 'medical');
    server.onRequest = (path) {
      if (path.endsWith('/quarantine')) throw const NetworkException('offline');
    };
    server.removedFromTeam.add('$userId/team-0');
    await sync.syncNow();
    expect(sync.snapshot.frozen, isNotNull);
    server.removedFromTeam.clear();
    server.onRequest = null;
    wall = wall.add(const Duration(minutes: 11));
    await sync.tick();
    expect(sync.snapshot.frozen, isNull);
    await ticks(1);
    expect(sync.store!.outbox(), isEmpty);
  });

  test('a refused sign-in is asked about again after a backoff, not on every tick', () async {
    // The same finding, without a removal: a suspended team's phone pushed and asked with its
    // device key every 20 seconds.
    await signIn();
    sync.store!.createEncounter(kind: 'medical');
    server.refuseCode = 'team_suspended';
    expect(await sync.syncNow(), isA<SyncAccessLost>());
    final sent = await ticks(30);
    expect(pushes(sent).length, lessThan(15));
    expect(sync.store!.unsynced().total, 1);
    expect(sync.snapshot.frozen, isNull);
  });

  test('a change whose answers keep naming another hash backs off alone: the next tick sends what came after '
      'it', () async {
    // Plan risk 16 (design 2.3): phase 5's second verification measured a new change waiting 180 s behind
    // one the server answered under another hash, every later change waiting out the engine's backoff.
    await signIn();
    sync.store!.createEncounter(kind: 'medical');
    final stuck = sync.store!.outbox().single.changeId;
    otherHash.add(stuck);
    await sync.syncNow();
    for (var i = 1; i < 5; i++) {
      // Each tick once its own backoff is over sends it again.
      wall = wall.add(SyncEngine.maxBackoff);
      boot.advance(SyncEngine.maxBackoff);
      await sync.tick();
    }
    expect(sync.store!.entry(stuck)!.stuck, 5);
    // A sync fault since its third: in what Home and Needs attention count, and still waiting to sync.
    expect(sync.snapshot.attention.map((e) => e.changeId), [stuck]);
    expect(sync.snapshot.unsynced.total, 1);
    expect(sync.store!.needsAttention(), isEmpty, reason: 'nothing for the person to fix');

    final later = sync.store!.createEncounter(kind: 'non_medical');
    final sent = await ticks(1);
    expect(pushes(sent).map((r) => r.changes), [1, 0], reason: 'the later change alone, then the report');
    expect(server.records.containsKey(later), isTrue);
    expect(sync.store!.outbox().map((e) => e.changeId), [stuck]);
    expect(sync.snapshot.nextAttempt, isNull);
    expect(sync.snapshot.attention.map((e) => e.changeId), [stuck]);
    // The ticks while it backs off send nothing.
    expect(pushes(await ticks(1)), isEmpty);
  });

  // Review A, question 1: every run the controller forced sent a stuck change before its own backoff
  // ended: each save, the store's open and a resolved conflict. Three saves in a minute made a sync
  // fault, and a large value went again at every save on a weak signal. Only the person's own try sends
  // it early (Sync now and the sign-out dialog's Wait, whose screens' tests tap them).
  test('a save, an unlock and a resolved conflict leave a stuck change to its own backoff; the person’s own try '
      'sends it', () async {
    await signIn();
    sync.store!.createEncounter(kind: 'medical');
    final stuck = sync.store!.outbox().single.changeId;
    otherHash.add(stuck);
    await sync.syncNow();
    for (var i = 1; i < 3; i++) {
      wall = wall.add(SyncEngine.maxBackoff);
      boot.advance(SyncEngine.maxBackoff);
      await sync.tick();
    }
    // A sync fault, backing off 10 to 20 seconds on the phone's clock, which stands still from here.
    expect(sync.store!.entry(stuck)!.stuck, 3);

    // A save: the screens ask for a sync as each one ends.
    final saved = sync.store!.createEncounter(kind: 'non_medical');
    var before = requests.length;
    expect(await sync.syncNow(), isA<SyncDone>());
    expect(pushes(requests.sublist(before)).map((r) => r.changes), [1, 0], reason: 'the save alone, then the report');
    expect(server.records.containsKey(saved), isTrue);
    expect(sync.store!.entry(stuck)!.stuck, 3, reason: 'a save leaves it');

    // The store's open, after a lock.
    await lock();
    before = requests.length;
    await session.unlockWithPin(pin);
    await idle();
    expect(pushes(requests.sublist(before)).map((r) => r.changes), everyElement(0));
    expect(sync.store!.entry(stuck)!.stuck, 3, reason: 'an unlock leaves it');

    // A conflict the person resolves.
    server.serverEdit(saved, 'summary', 'Demo: seen at the bridge', by: 'c0000000-0000-4000-8000-00000000000c');
    sync.store!.setField(saved, 'summary', 'Demo: seen by the river');
    expect(await sync.syncNow(), isA<SyncDone>());
    final conflict = sync.store!.outbox().singleWhere((e) => e.state == ChangeState.conflict).changeId;
    before = requests.length;
    expect(await sync.resolveConflict(conflict, keepMine: true), isTrue);
    expect(pushes(requests.sublist(before)).map((r) => r.changes), [1, 0], reason: 'the choice alone');
    expect(server.records[saved]!.fields['summary']!.value, 'Demo: seen by the river');
    expect(sync.store!.entry(stuck)!.stuck, 3, reason: 'a resolved conflict leaves it');
    expect(sync.store!.outbox().map((e) => e.changeId), [stuck]);

    // The person's own try sends it at once.
    before = requests.length;
    expect(await sync.syncNow(early: true), isA<SyncDone>());
    expect(pushes(requests.sublist(before)).map((r) => r.changes), [1]);
    expect(sync.store!.entry(stuck)!.stuck, 4);
  });

  // Review finding SA-4: nothing held syncFaults()'s `state = 'pending'`. A fold on the field (a resolved
  // conflict, a fixed refusal) covers a stuck change with the person's choice: it isn't a fault of theirs
  // to see any more, and it goes with the choice's receipt.
  test('a sync fault folded into a conflict the person resolves on its field leaves Needs attention, and goes '
      'with the choice’s receipt', () async {
    await signIn();
    final visit = sync.store!.createEncounter(kind: 'medical');
    expect(await sync.syncNow(), isA<SyncDone>());
    sync.store!.setField(visit, 'summary', 'Demo: seen at the shelter door');
    final stuck = sync.store!.outbox().single.changeId;
    otherHash.add(stuck);
    await sync.syncNow();
    for (var i = 1; i < 3; i++) {
      wall = wall.add(SyncEngine.maxBackoff);
      boot.advance(SyncEngine.maxBackoff);
      await sync.tick();
    }
    expect(sync.store!.syncFaults().map((e) => e.changeId), [stuck]);

    // A teammate changes the field on the server, and the person sets it again here: a conflict.
    server.serverEdit(visit, 'summary', 'Demo: seen by the bridge', by: 'c0000000-0000-4000-8000-00000000000c');
    sync.store!.setField(visit, 'summary', 'Demo: seen by the river');
    expect(await sync.syncNow(), isA<SyncDone>());
    final conflict = sync.store!.outbox().singleWhere((e) => e.state == ChangeState.conflict).changeId;
    expect(sync.snapshot.attention.map((e) => e.changeId), [conflict, stuck]);

    // The person keeps theirs, with no signal: the choice covers every change on the field, the fault's.
    server.offline = true;
    expect(await sync.resolveConflict(conflict, keepMine: true), isTrue);
    expect(sync.store!.syncFaults(), isEmpty);
    expect(sync.snapshot.attention, isEmpty);
    expect(sync.store!.entry(stuck)!.state, ChangeState.superseded, reason: 'kept until the choice is confirmed');
    expect(sync.store!.record(visit)!.fields['summary']!.value, 'Demo: seen by the river');

    server.offline = false;
    expect(await sync.syncNow(), isA<SyncDone>());
    expect(sync.store!.entry(stuck), isNull, reason: 'the choice’s receipt covers it');
    expect(sync.store!.outbox(), isEmpty);
    expect(server.records[visit]!.fields['summary']!.value, 'Demo: seen by the river');
    expect(sync.store!.record(visit)!.fields['summary']!.value, 'Demo: seen by the river');
  });

  test('a wipe order on a later batch of a sync is carried out', () async {
    // Review finding: only the first batch's outcome counted; this came back as done.
    await signIn();
    for (var i = 0; i < 150; i++) {
      sync.store!.createEncounter(kind: 'medical');
    }
    final device = deviceOf('team-0');
    var count = 0;
    server.onRequest = (path) {
      if (path == '/v1/sync/push' && ++count == 2) server.devices[device]!.status = 'wipe_requested';
    };
    expect(await sync.syncNow(), isA<SyncWipeRequested>());
    expect(teamFile('team-0'), isFalse);
    expect(session.state, isA<SignedOut>());
    expect(server.devices[device]!.status, 'wiped');
  });

  // ---- I1b-fix3 verification probe (not committed) ----

  test('ZZ-VER3 a mix handed over through the controller', () async {
    // A phone whose person is removed hands over, through the controller: an order the server took as
    // sent (its answer lost), an order the server took under another value than the phone sent (a
    // server fault, PL-36's; its answer lost too), and two orders never sent. What counts as handed
    // over, whether the phone wipes and confirms it, what waits for review, and what a Program Admin's
    // accept and reject tell the sender. Every patient and value is made up.
    final presets = givePlatformPresets(server, 'team-0');
    await signIn();
    final s = sync.store!;
    final patient = server.seedPatient(preferredName: 'Demo Linden', team: 'team-0');
    Map<String, Object?> order(String visit, int quantity) => {
      'encounterId': visit,
      'itemId': presets['item.gauze'],
      'itemVersion': 1,
      'quantity': quantity,
      'locationId': null,
      'outingId': null,
      'source': 'manual',
      'bundleId': null,
      'bundleVersion': null,
      'mapId': null,
      'noteId': null,
      'labResult': null,
      'lot': null,
      'expiry': null,
      'allergyOverride': null,
    };
    final out = <String, Object?>{};
    final visit = s.createEncounter(kind: 'medical', patientId: patient);
    final asSent = s.createRecord(entityOrder, order(visit, 1));
    final faulty = s.createRecord(entityOrder, order(visit, 1));
    String changeOf(String recordId) => s.outbox().firstWhere((e) => e.recordId == recordId).changeId;
    final ids = <String, String>{'visit': changeOf(visit), 'asSent': changeOf(asSent), 'faulty': changeOf(faulty)};
    zzFault[ids['faulty']!] = order(visit, 2);
    server.dropPushResponses = 1;
    await sync.syncNow();
    await idle();
    zzFault.clear();
    out['afterLostPush'] = {
      'serverHolds': [for (final r in [visit, asSent, faulty]) server.records[r] != null],
      'phoneOutbox': s.outbox().length,
    };
    final neverSent = s.createRecord(entityOrder, order(visit, 3));
    final neverSent2 = s.createRecord(entityOrder, order(visit, 4));
    ids['neverSent'] = changeOf(neverSent);
    ids['neverSent2'] = changeOf(neverSent2);
    final label = {for (final e in ids.entries) e.value: e.key};
    final phoneHash = {for (final e in s.outbox()) e.changeId: e.valueHash};
    final device = deviceOf('team-0');

    server.removedFromTeam.add('$userId/team-0');
    await sync.syncNow();
    await idle();
    out['handOverAnswers'] = [
      for (final a in zzAnswers)
        for (final r in ((a! as Map<String, Object?>)['results']! as List<Object?>).cast<Map<String, Object?>>())
          [label[r['changeId']] ?? 'other', r['status'], r['hash'] == phoneHash[r['changeId']] ? 'its own hash' : 'another hash'],
    ];
    out['heldForReview'] = [for (final id in server.quarantine.keys) label[id] ?? 'other'];
    out['teamFileLeft'] = teamFile('team-0');
    out['deviceStatus'] = server.devices[device]!.status;
    final state = session.state;
    out['session'] = state is SignedOut ? ['SignedOut', state.notice] : [state.runtimeType.toString()];
    out['frozen'] = sync.snapshot.frozen;

    // A Program Admin decides what waits.
    List<Object?> decide(String name, String decision) {
      final id = ids[name]!;
      final before = server.notices.length;
      Object? answer;
      try {
        answer = decision == 'accept'
            ? (server.acceptHeld(id)['status'] == 'accepted' ? 200 : 'refused')
            : (() {
                server.rejectHeld(id);
                return 200;
              })();
      } on ApiException catch (e) {
        answer = [e.status, e.code];
      } on StateError catch (e) {
        answer = 'StateError: ${e.message.split(' already').first.split(' holds').first}';
      }
      return [name, decision, answer, server.notices.length - before];
    }

    out['decisions'] = [
      decide('asSent', 'accept'),
      decide('asSent', 'reject'),
      decide('faulty', 'accept'),
      decide('faulty', 'accept'),
      decide('faulty', 'reject'),
      decide('neverSent', 'accept'),
      decide('neverSent2', 'reject'),
    ];
    final names = {visit: 'visit', asSent: 'asSent', faulty: 'faulty', neverSent: 'neverSent', neverSent2: 'neverSent2'};
    out['notices'] = [
      for (final n in server.notices)
        if (n.userId == userId) [n.kind, names[n.recordId] ?? 'other'],
    ];
    out['chart'] = {
      for (final e in {'asSent': asSent, 'faulty': faulty, 'neverSent': neverSent, 'neverSent2': neverSent2}.entries)
        e.key: server.records[e.value] == null ? null : (server.records[e.value]!.attributes['quantity']),
    };
    File(Platform.environment['ZZ_OUT'] ?? 'zz-controller.json')
        .writeAsStringSync(const JsonEncoder.withIndent(' ').convert(out));
    // ignore: avoid_print
    print('ZZ ${jsonEncode(out)}');
  });

  test('ZZ-VER3 all of it on the chart already', () async {
    // The phone's only unsynced work is a visit and an order the server took as sent, their answer
    // lost; its person is removed. What the hand-over answers, what waits for review, and the words
    // the person is left with.
    final presets = givePlatformPresets(server, 'team-0');
    await signIn();
    final s = sync.store!;
    final patient = server.seedPatient(preferredName: 'Demo Linden', team: 'team-0');
    final visit = s.createEncounter(kind: 'medical', patientId: patient);
    s.createRecord(entityOrder, {
      'encounterId': visit,
      'itemId': presets['item.gauze'],
      'itemVersion': 1,
      'quantity': 1,
      'locationId': null,
      'outingId': null,
      'source': 'manual',
      'bundleId': null,
      'bundleVersion': null,
      'mapId': null,
      'noteId': null,
      'labResult': null,
      'lot': null,
      'expiry': null,
      'allergyOverride': null,
    });
    server.dropPushResponses = 1;
    await sync.syncNow();
    await idle();
    final unsynced = s.outbox().length;
    zzAnswers.clear();
    server.removedFromTeam.add('$userId/team-0');
    await sync.syncNow();
    await idle();
    final state = session.state;
    final out = {
      'unsyncedBeforeRemoval': unsynced,
      'handOverAnswers': [
        for (final a in zzAnswers)
          for (final r in ((a! as Map<String, Object?>)['results']! as List<Object?>).cast<Map<String, Object?>>())
            r['status'],
      ],
      'heldForReview': server.quarantine.length,
      'deviceStatus': server.devices[deviceOf('team-0')]!.status,
      'session': state is SignedOut ? ['SignedOut', state.notice] : [state.runtimeType.toString()],
    };
    // ignore: avoid_print
    print('ZZ2 ${jsonEncode(out)}');
    // The finding: nothing waits for review, so the person's words must not say it was sent there.
    expect(out['heldForReview'], 0);
    expect((state as SignedOut).notice, isNot(contains('sent to a Program Admin to review')));
  });

}

/// Holds each request to a path in [holds] until its completer completes (an answer still on its
/// way).
class _Held implements ApiTransport {
  _Held(this.inner, this.holds);
  final ApiTransport inner;
  final Map<String, Completer<void>> holds;

  @override
  Future<Object?> send(String method, String path, {Map<String, String>? query, Object? body}) async {
    await holds[path]?.future;
    return inner.send(method, path, query: query, body: body);
  }
}

/// [LocalData] that runs [after] once the server's copies are cleared, before the session ends.
class _AfterClear implements LocalData {
  _AfterClear(this.inner, this.after);
  final LocalData inner;
  final Future<void> Function() after;

  @override
  Future<bool> hasAny(String userId) => inner.hasAny(userId);
  @override
  Future<int?> unsynced(String userId, Uint8List key) => inner.unsynced(userId, key);
  @override
  Future<void> erase(String userId) => inner.erase(userId);
  @override
  Future<void> clearServerCopies(String userId, Uint8List key) async {
    await inner.clearServerCopies(userId, key);
    await after();
  }

  @override
  Future<void> markServerCopiesStale(String userId) => inner.markServerCopiesStale(userId);

  @override
  Future<void> afterSignIn(LocalUser user) => inner.afterSignIn(user);
}

class _Refresher implements AfterSyncRefresher {
  _Refresher(this.onRefresh);
  final void Function(RefreshReason) onRefresh;
  @override
  Future<void> refresh(RefreshReason reason) async => onRefresh(reason);
}

/// A refresher that, while [gate] is set, waits for it: a slow first download (the note type list).
class _Gate implements AfterSyncRefresher {
  Completer<void>? gate;
  @override
  Future<void> refresh(RefreshReason reason) async => gate?.future;
}

/// The vault's keystore, with a way to hold a read of the wrapped key after it has been read (a
/// PIN or biometric check in progress).
class _HeldStore implements SecureStore {
  _HeldStore(this.inner);
  final SecureStore inner;
  Completer<void>? hold;
  String heldKey = 'dbkey.pin';

  @override
  Future<String?> read(String key) async {
    final value = await inner.read(key);
    final h = hold;
    if (h != null && key.endsWith(heldKey)) await h.future;
    return value;
  }

  @override
  Future<void> write(String key, String value) => inner.write(key, value);
  @override
  Future<void> delete(String key) => inner.delete(key);
  @override
  Future<Map<String, String>> readAll() => inner.readAll();
}

/// Names, in each push's answers for the changes in [ids], a hash the phone never sent: a server that
/// goes on holding another value under their IDs (plan risk 16).
class _OtherHash implements ApiTransport {
  _OtherHash(this.inner, this.ids);
  final ApiTransport inner;
  final Set<String> ids;

  @override
  Future<Object?> send(String method, String path, {Map<String, String>? query, Object? body}) async {
    final answer = await inner.send(method, path, query: query, body: body);
    if (path != '/v1/sync/push' || ids.isEmpty) return answer;
    final copy = jsonDecode(jsonEncode(answer)) as Map<String, Object?>;
    for (final r in (copy['results']! as List<Object?>).cast<Map<String, Object?>>()) {
      if (r['hash'] is String && ids.contains(r['changeId'])) r['hash'] = '0' * 64;
    }
    return copy;
  }
}

final zzFault = <String, Object?>{};
final zzAnswers = <Object?>[];

/// The push carries another value, under its hash, for each change in [zzFault].
class _ZzFault implements ApiTransport {
  _ZzFault(this.inner);
  final ApiTransport inner;

  @override
  Future<Object?> send(String method, String path, {Map<String, String>? query, Object? body}) {
    if (path != '/v1/sync/push' || zzFault.isEmpty) return inner.send(method, path, query: query, body: body);
    final copy = jsonDecode(jsonEncode(body)) as Map<String, Object?>;
    for (final c in (copy['changes']! as List<Object?>).cast<Map<String, Object?>>()) {
      final v = zzFault[c['changeId']];
      if (v != null) {
        c['value'] = v;
        c['valueHash'] = valueHash(v);
      }
    }
    return inner.send(method, path, query: query, body: copy);
  }
}

/// Keeps each hand-over's answer.
class _ZzAnswers implements ApiTransport {
  _ZzAnswers(this.inner);
  final ApiTransport inner;

  @override
  Future<Object?> send(String method, String path, {Map<String, String>? query, Object? body}) async {
    final a = await inner.send(method, path, query: query, body: body);
    if (path.endsWith('/quarantine')) zzAnswers.add(jsonDecode(jsonEncode(a)));
    return a;
  }
}

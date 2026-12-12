import 'dart:async';
import 'dart:io';
import 'dart:math';

import 'package:flutter/foundation.dart';
import 'package:path/path.dart' as p;

import '../api/generated/api.dart';
import '../auth/session_controller.dart';
import '../forms/definition_store.dart';
import '../forms/forms_api.dart';
import '../security/secure_store.dart';
import 'clock.dart';
import 'device_identity.dart';
import 'local_db.dart';
import 'local_store.dart';
import 'sync_engine.dart';

/// What the sync screens show. No patient details: counts, states and times only.
@immutable
class SyncSnapshot {
  const SyncSnapshot({
    this.open = false,
    this.unsynced = const UnsyncedSummary({}, null),
    this.attention = const [],
    this.held = 0,
    this.inReview = 0,
    this.clock = const ClockStatus(ClockState.unverified, null),
    this.syncing = false,
    this.offline = false,
    this.lastSyncedAt,
    this.nextAttempt,
    this.elsewhere = 0,
    this.frozen,
  });

  /// A team's database is open (the app is unlocked with a team chosen).
  final bool open;
  final UnsyncedSummary unsynced;

  /// What Needs attention lists, and Home and sign-out count: rejections and conflicts, then sync
  /// faults (plan risk 16), each still waiting to sync.
  final List<OutboxEntry> attention;

  /// The sync faults in [attention]: changes that wait on the server, not on the person, so signing out
  /// counts them apart (review A, question 4).
  int get faults => attention.where((e) => e.state == ChangeState.pending).length;

  final int held;
  final int inReview;
  final ClockStatus clock;
  final bool syncing;
  final bool offline;
  final DateTime? lastSyncedAt;
  final DateTime? nextAttempt;

  /// Unsynced changes in this person's other team databases on the phone, which sync only when
  /// that team is open. Null when one of them couldn't be read.
  final int? elsewhere;

  /// Why nothing new can be saved in this team (its access ended), or null.
  final String? frozen;
}

/// The open team, as an [AfterSyncRefresher] needs it.
class OpenTeam {
  const OpenTeam({
    required this.userId,
    required this.teamId,
    required this.store,
    required this.api,
    required this.clock,
    required this.permissions,
  });
  final String userId;
  final String teamId;
  final LocalStore store;

  /// The API as the signed-in person in [teamId].
  final SineobexApi api;
  final ClockSync clock;

  /// The person's permission keys in the team, as /v1/me last reported them.
  final List<String> permissions;
}

/// The refreshers for one open team (lib/patients/: the team index and the chart cache).
typedef RefresherFactory = List<AfterSyncRefresher> Function(OpenTeam team);

/// The secure-store marker of a database whose server copies must go before anything reads it
/// (sign-out from the lock screen, with no key to open it; design 6.3).
String serverCopiesStaleKey(String path) => 'serverCopiesStale:${p.basename(path)}';

/// Opens the person's encrypted database while the app is unlocked, keeps it syncing, and acts on
/// what the server says about the phone (module 9).
///
/// The database closes when the app locks, so the key leaves memory with the lock. A remote wipe
/// or removal from the team is acted on only after the server confirms it to this phone's device
/// key; a refused sign-in alone never deletes anything.
class SyncController extends ChangeNotifier implements LocalData {
  SyncController({
    required this.session,
    required this.databaseDirectory,
    required this.deviceStore,
    required this.teamApi,
    required this.deviceApi,
    required this.boot,
    required this.platform,
    required this.appVersion,
    this.autoSync = true,
    this.interval = const Duration(seconds: 20),
    this.refreshers,
    this.refreshInterval = const Duration(minutes: 15),
    DateTime Function()? now,
    this.monotonic,
    this.definitions,
    this.heldNoteTypes,
  }) : _now = now ?? DateTime.now,
       _definitionSync = definitions == null ? null : DefinitionSync(definitions) {
    session.addListener(_onSession);
  }

  final SessionController session;

  /// Where the databases live (application support, excluded from backups).
  final Future<String> Function() databaseDirectory;
  final SecureStore deviceStore;

  /// The API as the signed-in person in [teamId].
  final SineobexApi Function(String teamId) teamApi;

  /// The API without a sign-in, for requests signed with the device key.
  final SineobexApi deviceApi;
  final BootClock boot;
  final RegisterDevicePlatform platform;
  final String appVersion;
  final bool autoSync;
  final Duration interval;

  /// Makes the open team's refreshers; none when null.
  final RefresherFactory? refreshers;

  /// How often the refreshers run on their own while unlocked (INDEX_CHECK_INTERVAL): sync only
  /// ticks while something is sendable, and the index must still be checked and expired.
  final Duration refreshInterval;
  final DateTime Function() _now;

  /// For the clock check between syncs (tests drive it; the app uses a Stopwatch).
  final Duration Function()? monotonic;

  /// The teams' note type definitions (phase 4 forms 3.4): fetched after sign-in and at each sync,
  /// deleted with the team's data. None when null.
  final DefinitionStore? definitions;

  /// The note type versions the open team's notes name (the phone domain layer's query). Each one
  /// the phone doesn't hold is fetched with the team's list, so a draft on a version the list no
  /// longer names still opens offline after "Log out anyway" and a sign-in again (forms 3.4).
  /// None when null.
  final Iterable<NoteTypeVersion> Function(LocalStore store)? heldNoteTypes;
  final DefinitionSync? _definitionSync;
  Future<void>? _signInFetch;

  LocalDatabase? _db;
  LocalStore? _store;
  SyncEngine? _engine;
  ClockSync? _clock;
  String? _userId;
  String? _teamId;
  Timer? _timer;
  Timer? _refreshTimer;
  bool _syncing = false;
  bool _offline = false;
  DateTime? _lastSyncedAt;
  Future<void>? _opening;
  int? _elsewhere = 0;

  LocalStore? get store => _store;
  SyncEngine? get engine => _engine;

  SyncSnapshot get snapshot {
    final store = _store;
    if (store == null) return const SyncSnapshot();
    return SyncSnapshot(
      open: true,
      unsynced: store.unsynced(),
      attention: [...store.needsAttention(), ...store.syncFaults()],
      held: store.heldCount(),
      inReview: store.inReviewCount(),
      clock: _clock?.status ?? const ClockStatus(ClockState.unverified, null),
      syncing: _syncing,
      offline: _offline,
      lastSyncedAt: _lastSyncedAt,
      nextAttempt: _engine?.nextAttempt,
      elsewhere: _elsewhere,
      frozen: store.frozenMessage,
    );
  }

  void _onSession() {
    final s = session.state;
    final key = session.databaseKey;
    if (s is Unlocked && key != null) {
      _deviceTimer?.cancel();
      _deviceTimer = null;
      if (autoSync && !_swept) {
        _swept = true;
        _sweeping = _sweepDropped(s.user, key).catchError((Object _) {});
      }
      final teamId = s.user.teamId;
      if (teamId == null) return _close();
      if (_userId == s.user.userId && _teamId == teamId && _db != null) return;
      _close();
      _opening = _open(s.user.userId, teamId, key);
    } else {
      _swept = false;
      _close();
      if (!autoSync || s is Starting) return;
      // Every lock, wrong PIN and sign-out asks again, and so does a timer while nobody is
      // signed in: a lost phone may sit at the lock screen with the app open for days.
      _deviceTimer ??= Timer.periodic(deviceCheckInterval, (_) => unawaited(checkDevices()));
      unawaited(checkDevices());
    }
  }

  /// How often a locked or signed-out phone asks whether it must wipe.
  static const deviceCheckInterval = Duration(minutes: 5);
  Timer? _deviceTimer;
  Future<void>? _checking;
  Future<void>? _sweeping;

  /// This unlock's sweep of dropped teams has started. (A flag, not the key: the key must leave
  /// memory with the lock.)
  bool _swept = false;

  /// Asks, with each team's device key, whether an admin asked to wipe this phone's data, for
  /// every database on the phone that isn't open: the locked person's (including teams no longer
  /// in their profile) and data kept by people who signed out. Deleting the files needs no key;
  /// handing unsynced work to quarantine does, so that waits for an unlock ([_sweepDropped]).
  /// Runs one check at a time; the returned future completes when it is done.
  ///
  /// PLAN-OPEN (TM-19): what does a remote wipe do on a phone that is never unlocked again (plan
  /// section 6, D20)? It deletes the team's database files from the lock screen.
  Future<void> checkDevices() => _checking ??= (() {
    checksStarted++;
    // Bounded, so one answer that never finishes can't block every later check.
    return _checkDevices().timeout(checkTimeout).catchError((Object _) {}).whenComplete(() => _checking = null);
  })();

  static const checkTimeout = Duration(minutes: 2);

  /// How many device checks have started (tests use it to see that a lock asks by itself).
  @visibleForTesting
  int checksStarted = 0;

  Future<void> _checkDevices() async {
    final dir = await databaseDirectory();
    await _finishWipes(dir);
    final s = session.state;
    final locked = s is Locked ? s.user : null;
    final open = s is Unlocked ? s.user.userId : null;
    final users = {...await session.keptUsers(), ?locked?.userId}..remove(open);
    for (final userId in users) {
      final device = DeviceIdentity(store: deviceStore, userId: userId);
      var wiped = 0;
      for (final path in LocalDatabase.filesForUser(dir, userId)) {
        final teamId = LocalDatabase.teamOf(path);
        final deviceId = await device.existingDeviceId(teamId);
        // A device ID made offline was never registered: the server can't know it or order its wipe.
        if (deviceId == null || !await device.isRegistered(teamId)) continue;
        final requests = DeviceRequests(api: deviceApi, device: device, now: _now);
        final DeviceStatusResult status;
        try {
          status = await requests.status(deviceId);
        } on Exception {
          continue; // This file stays as it is; the others are still checked.
        }
        if (status.status == DeviceStatus.wiped) {
          await device.forgetTeam(teamId); // Spent: see SyncDeviceSpent. The data stays.
          continue;
        }
        if (status.status != DeviceStatus.wipeRequested) continue;
        // The person may have unlocked meanwhile and opened this very file.
        if (_db?.path == path) continue;
        await _wipe(path, device, deviceId, teamId);
        await session.dropTeam(teamId, userId: userId);
        wiped++;
      }
      if (wiped == 0 || LocalDatabase.filesForUser(dir, userId).isNotEmpty) continue;
      final now = session.state;
      if (now is Locked && now.user.userId == userId) {
        await session.endAfterWipe('An administrator erased Sineobex data on this phone.');
      } else {
        await session.forgetKeptUser(userId);
      }
    }
  }

  /// The one way a remote wipe deletes data (module 9). Only an explicit order (wipe_requested)
  /// comes here: 'wiped' means the order was already carried out, and a status this app version
  /// doesn't know keeps the data.
  ///
  /// The wipe is written down before anything is deleted, then the device ID is spent, then the
  /// files go, then the server is told. If the app dies or is offline part way, [_finishWipes]
  /// completes it later, and [_open] won't open a file whose wipe hasn't finished.
  Future<void> _wipe(String path, DeviceIdentity device, String deviceId, String teamId) async {
    final wipes = UnconfirmedWipes(deviceStore);
    final wipe = UnconfirmedWipe(userId: device.userId, teamId: teamId, deviceId: deviceId, wipedAt: _now().toUtc());
    await wipes.put(wipe);
    if (_db?.path == path) _close();
    await device.forgetTeam(teamId);
    LocalDatabase.deleteFiles(path);
    await definitions?.forgetTeam(wipe.userId, teamId);
    await wipes.put(wipe.asDeleted());
    await _confirmWipe(wipes, wipe);
  }

  Future<void> _confirmWipe(UnconfirmedWipes wipes, UnconfirmedWipe wipe) async {
    try {
      final device = DeviceIdentity(store: deviceStore, userId: wipe.userId);
      await DeviceRequests(
        api: deviceApi,
        device: device,
        now: _now,
      ).confirmWiped(wipe.deviceId, wipedAt: wipe.wipedAt);
      await wipes.remove(wipe.deviceId);
    } on Exception {
      // Shown as "wipe requested" until a later check reaches the server.
    }
  }

  /// Completes wipes the app didn't finish and confirms the ones the server hasn't heard about.
  Future<void> _finishWipes(String dir) async {
    final wipes = UnconfirmedWipes(deviceStore);
    for (final wipe in await wipes.all()) {
      final device = DeviceIdentity(store: deviceStore, userId: wipe.userId);
      if (await device.existingDeviceId(wipe.teamId) == wipe.deviceId) await device.forgetTeam(wipe.teamId);
      if (!wipe.deleted) {
        final path = LocalDatabase.fileFor(dir, wipe.userId, wipe.teamId);
        if (_db?.path == path) continue; // Can't happen: _open finishes the wipe first.
        LocalDatabase.deleteFiles(path);
        await definitions?.forgetTeam(wipe.userId, wipe.teamId);
        await wipes.put(wipe.asDeleted());
      }
      await _confirmWipe(wipes, wipe);
    }
  }

  /// Teams that dropped out of the person's profile (removed or suspended while the phone was
  /// away) can't be opened from the team picker, so their databases are dealt with at unlock:
  /// wiped on an admin's order, or, when the person's access ended, handed to quarantine and then
  /// wiped, as an open team would be.
  Future<void> _sweepDropped(LocalUser user, Uint8List key) async {
    final dir = await databaseDirectory();
    final device = DeviceIdentity(store: deviceStore, userId: user.userId);
    for (final path in LocalDatabase.filesForUser(dir, user.userId)) {
      final teamId = LocalDatabase.teamOf(path);
      if (user.teams.any((t) => t.id == teamId)) continue;
      final deviceId = await device.existingDeviceId(teamId);
      if (deviceId == null || !await device.isRegistered(teamId)) continue;
      final DeviceStatusResult status;
      try {
        status = await DeviceRequests(api: deviceApi, device: device, now: _now).status(deviceId);
      } on Exception {
        continue;
      }
      if (!identical(session.databaseKey, key)) return; // Locked meanwhile: the next unlock tries again.
      if (status.status == DeviceStatus.wiped) {
        await device.forgetTeam(teamId);
      } else if (status.status == DeviceStatus.wipeRequested) {
        await _wipe(path, device, deviceId, teamId);
      } else if (status.status == DeviceStatus.active && status.access == DeviceStatusResultAccess.removed) {
        final db = LocalDatabase.open(path, key);
        final clock = ClockSync(boot: boot, references: DatabaseClockReferences(db), wallNow: _now);
        final store = LocalStore(db, userId: user.userId, stamp: clock.stamp, now: _now)
          ..freeze('Your access to this team ended.');
        final engine = SyncEngine(
          store: store,
          api: deviceApi,
          device: device,
          clock: clock,
          teamId: teamId,
          platform: platform,
          appVersion: appVersion,
          now: _now,
        );
        var handedOver = false;
        try {
          handedOver = _covers(await engine.uploadToQuarantine(), store);
        } on Exception {
          // Tried again at the next unlock.
        } finally {
          db.close();
        }
        if (handedOver) await _wipe(path, device, deviceId, teamId);
      }
    }
    final open = _store;
    if (identical(session.databaseKey, key) && open != null) {
      _elsewhere = _count(LocalDatabase.filesForUser(dir, user.userId).where((f) => f != open.path), key);
      notifyListeners();
    }
  }

  /// The server holds every unconfirmed change in [store], and none is left that it couldn't read.
  /// A change it couldn't read can't be handed over, and a removal isn't a wipe order: such a file
  /// stays, locked, until an administrator orders the wipe (module 9: never dropped).
  static bool _covers(Set<String>? held, LocalStore store) =>
      (held ?? const <String>{}).containsAll(store.handOverIds()) && store.unreadableCount() == 0;

  /// Waits for the database the current session opened, and for the unlock's sweep of teams no
  /// longer in the profile (tests use this).
  ///
  /// Not for the sign-in's fetch of note types ([definitionsFetched]): that starts in the zone
  /// that unlocked, a widget test's fake clock, and a wait on it from another zone never ends.
  Future<void> ready() async {
    await _opening;
    await _sweeping;
  }

  /// Waits for the last sign-in's fetch of every team's note types (tests use this).
  Future<void> definitionsFetched() async => _signInFetch;

  /// Bumped by every open and close: an open that a newer one or a close overtook while it
  /// waited stops, so no second connection (with the key) or timer outlives the lock.
  int _openToken = 0;

  Future<void> _open(String userId, String teamId, Uint8List key) async {
    final token = ++_openToken;
    final dir = await databaseDirectory();
    Directory(dir).createSync(recursive: true);
    final booted = await boot.read();
    if (token != _openToken) return;
    // The session may have locked or changed team while we waited. From the open to `_db = db`
    // nothing awaits, so no device check can delete this file while it is open.
    final s = session.state;
    if (s is! Unlocked || s.user.userId != userId || s.user.teamId != teamId || !identical(session.databaseKey, key)) {
      return;
    }
    // A wipe of this team that didn't finish (the app died part way) finishes before anything
    // can open what it covered.
    for (final wipe in await UnconfirmedWipes(deviceStore).all()) {
      if (wipe.userId == userId && wipe.teamId == teamId && !wipe.deleted) {
        LocalDatabase.deleteFiles(LocalDatabase.fileFor(dir, userId, teamId));
        await definitions?.forgetTeam(userId, teamId);
        await UnconfirmedWipes(deviceStore).put(wipe.asDeleted());
      }
    }
    if (token != _openToken) return;
    final path = LocalDatabase.fileFor(dir, userId, teamId);
    // Signed out from the lock screen: the server's copies in this file go before anything reads
    // it (design 6.3).
    final stale = await deviceStore.read(serverCopiesStaleKey(path)) != null;
    if (token != _openToken) return;
    final db = LocalDatabase.open(path, key);
    final others = LocalDatabase.filesForUser(dir, userId).where((f) => f != db.path).toList();
    if (booted != null) _shareClockReference(db, others, key, booted.bootId);
    final clock = ClockSync(boot: boot, references: DatabaseClockReferences(db), wallNow: _now, monotonic: monotonic);
    final store = LocalStore(
      db,
      userId: userId,
      stamp: clock.stamp,
      chartingPaused: () => clock.status.paused,
      now: _now,
    );
    if (stale) store.clearServerData();
    _db = db;
    _clock = clock;
    _store = store;
    _userId = userId;
    _teamId = teamId;
    _elsewhere = _count(others, key);
    _engine = SyncEngine(
      store: store,
      api: teamApi(teamId),
      device: DeviceIdentity(store: deviceStore, userId: userId),
      clock: clock,
      teamId: teamId,
      platform: platform,
      appVersion: appVersion,
      deviceApi: deviceApi,
      now: _now,
      random: Random.secure(),
    );
    final team = OpenTeam(
      userId: userId,
      teamId: teamId,
      store: store,
      api: _engine!.api,
      clock: clock,
      permissions: s.user.team?.permissions ?? const [],
    );
    final definitionSync = _definitionSync;
    if (definitionSync != null) {
      // First: a note type list is small, and a slow index download shouldn't hold it up.
      final held = heldNoteTypes;
      _engine!.refreshers.add(
        DefinitionRefresher(
          definitionSync,
          FormsApi(_engine!.api),
          userId: userId,
          teamId: teamId,
          held: held == null ? null : () => held(store),
        ),
      );
    }
    _engine!.refreshers.addAll(refreshers?.call(team) ?? const []);
    if (stale) await deviceStore.delete(serverCopiesStaleKey(path));
    await clock.check();
    if (token != _openToken) return;
    notifyListeners();
    if (autoSync) {
      _timer?.cancel();
      _timer = Timer.periodic(interval, (_) => unawaited(_tick()));
      _refreshTimer?.cancel();
      _refreshTimer = Timer.periodic(refreshInterval, (_) => unawaited(refreshNow(reason: RefreshReason.timer)));
      unawaited(refreshNow(reason: RefreshReason.opened));
      unawaited(syncNow());
    }
  }

  /// Runs the open team's refreshers now (pull to refresh; the controller's timer and an unlock).
  Future<void> refreshNow({RefreshReason reason = RefreshReason.manual}) async {
    final engine = _engine;
    if (engine == null) return;
    await engine.runRefreshers(reason);
    if (identical(engine, _engine)) notifyListeners();
  }

  /// Gives [db] the newest clock reference any of this person's databases measured since boot.
  static void _shareClockReference(LocalDatabase db, List<String> others, Uint8List key, String bootId) {
    final mine = DatabaseClockReferences(db);
    final theirs = <String?>[];
    for (final path in others) {
      try {
        final other = LocalDatabase.open(path, key);
        try {
          theirs.add(DatabaseClockReferences(other).readClockReference());
        } finally {
          other.close();
        }
      } catch (_) {
        // Unreadable: its unsynced count says so; the clock just doesn't use it.
      }
    }
    final current = mine.readClockReference();
    final best = DatabaseClockReferences.newest([current, ...theirs], bootId);
    if (best != null && best != current) mine.writeClockReference(best);
  }

  void _close() {
    _openToken++;
    _timer?.cancel();
    _timer = null;
    _refreshTimer?.cancel();
    _refreshTimer = null;
    _db?.close();
    _db = null;
    _store = null;
    _engine = null;
    _clock = null;
    _userId = null;
    _teamId = null;
    _opening = null;
    _elsewhere = 0;
    notifyListeners();
  }

  Future<void> _tick() async {
    await _clock?.check();
    final engine = _engine;
    if (engine != null && engine.store.frozen) {
      // A removal's hand-over that couldn't finish. A push would be refused, so none is sent; the
      // device key asks again once the backoff is over, which also sees a wipe order, or that
      // access is back.
      if (!engine.backingOff) {
        await _checkAccess(engine);
        if (identical(engine, _engine) && engine.store.frozen) engine.backOff();
      }
    } else if (engine != null && engine.store.sendable(limit: 1).isNotEmpty) {
      await syncNow(force: false);
    }
    notifyListeners();
  }

  /// One timer tick, as the timer runs it (tests drive the clock).
  @visibleForTesting
  Future<void> tick() => _tick();

  /// Rechecks the clock when the app comes back to the foreground. [fresh] ("Check again") asks
  /// the server for its time first, so a clock the person just fixed is seen right away.
  Future<ClockStatus?> checkClock({bool fresh = false}) async {
    final engine = _engine;
    final status = fresh && engine != null ? await engine.refreshClock() : await _clock?.check();
    notifyListeners();
    return status;
  }

  /// The app went to the background (see [ClockSync.suspend]).
  void suspendClock() => _clock?.suspend();

  /// The person's choice on a conflict card, sent at once. False when the card was out of date
  /// (a newer conflict arrived for the field); the screen redraws with the current values.
  Future<bool> resolveConflict(String changeId, {required bool keepMine}) async {
    final store = _store;
    if (store == null) return false;
    final done = store.resolveConflict(changeId, keepMine: keepMine);
    notifyListeners();
    if (done) await syncNow();
    return done;
  }

  /// Sends what is waiting. [force] ignores the engine's backoff: every run but the timer's (a save,
  /// the store's open, a resolved conflict, Sync now, the sign-out progress). [early] also sends a change
  /// waiting out its own backoff (a stuck one, plan risk 16): only the person's own try, Sync now on Home
  /// and Wait as they sign out (review A, question 1). Sent by every forced run, three saves in a minute
  /// made it a sync fault, and a large value went again at every save on a weak signal.
  Future<SyncOutcome?> syncNow({bool force = true, bool early = false}) async {
    final engine = _engine;
    if (engine == null || _syncing) return null;
    _syncing = true;
    notifyListeners();
    SyncOutcome outcome;
    try {
      outcome = await engine.syncAll(force: force, early: early);
    } finally {
      _syncing = false;
    }
    _offline = outcome is SyncOffline;
    if (outcome is SyncDone) {
      _lastSyncedAt = _now();
      // The server took a push, so access is back (a removal undone before the hand-over ended).
      if (identical(engine, _engine)) engine.store.unfreeze();
    }
    if (identical(engine, _engine)) {
      switch (outcome) {
        case SyncWipeRequested():
          await _wipeTeam(engine, 'An administrator erased this team’s data on this phone.');
        case SyncDeviceSpent():
          await engine.device.forgetTeam(engine.teamId);
        case SyncAccessLost():
          await _checkAccess(engine);
        default:
          break;
      }
    }
    notifyListeners();
    return outcome;
  }

  /// The server refused the sign-in. Ask with the device key what happened before acting.
  ///
  /// Every await here can outlast the team being open (the app locks, or the person switches
  /// team), so each step checks [engine] is still the open one before acting on its database.
  /// One check runs at a time: a push refused meanwhile waits for it instead of handing over twice.
  Future<void> _checkAccess(SyncEngine engine) =>
      _accessCheck ??= _askAccess(engine).whenComplete(() => _accessCheck = null);
  Future<void>? _accessCheck;

  Future<void> _askAccess(SyncEngine engine) async {
    final DeviceStatusResult? status;
    try {
      status = await engine.signedStatus();
    } on Exception {
      return; // Offline or unknown: keep everything and try again later.
    }
    if (status == null || !identical(engine, _engine)) return;
    if (status.status == DeviceStatus.wiped) {
      await engine.device.forgetTeam(engine.teamId);
    } else if (status.status == DeviceStatus.wipeRequested) {
      await _wipeTeam(engine, 'An administrator erased this team’s data on this phone.');
    } else if (status.status == DeviceStatus.active && status.access == DeviceStatusResultAccess.removed) {
      // Hand over what never synced, so no care record is lost, then wipe. Nothing new may be
      // written from now on: a change saved during the upload would miss it and be wiped.
      engine.store.freeze('Your access to this team ended. Saved records are being sent to a Program Admin.');
      // Screens stop showing a chart the moment the store freezes (screens review V1), so they hear
      // of it now, not when the upload ends: on a dead link it never does.
      notifyListeners();
      final Set<String>? held;
      try {
        held = await engine.uploadToQuarantine();
      } on Exception {
        return; // Tried again after a backoff ([_tick]), or at once on "Sync now".
      }
      if (!identical(engine, _engine)) return; // Closed mid-upload: the next open starts over.
      // Without a device key nothing can be handed over, so unsynced work stays (encrypted).
      if (!_covers(held, engine.store)) {
        if (held != null) {
          // Every change the server didn't take: one it couldn't read, one it refused, and one it holds
          // under another value (D147, review finding SA-1). Sent again, each is answered the same, so
          // the person hears now that it stays, not that it is on its way.
          final left = engine.store.unreadableCount() + engine.store.handOverIds().difference(held).length;
          engine.store.freeze(
            'Your access to this team ended. ${left == 1 ? 'One record' : '$left records'} couldn’t be sent to a '
            'Program Admin. ${left == 1 ? 'It stays' : 'They stay'} locked on this phone until an administrator '
            'erases ${left == 1 ? 'it' : 'them'}.',
          );
          notifyListeners();
        }
        return;
      }
      await _wipeTeam(
        engine,
        'Your access to this team ended. Records that hadn’t synced were sent to a Program Admin to review.',
      );
    } else if (status.status == DeviceStatus.active &&
        status.access == DeviceStatusResultAccess.active &&
        engine.store.frozen) {
      // Added back before the hand-over finished: charting and syncing go on as before.
      engine.store.unfreeze();
      notifyListeners();
    }
  }

  /// Remote wipe: the one time unconfirmed data is deleted (module 9), and only on the server's
  /// word to this device key. The wipe is confirmed to the server when it can be reached.
  ///
  /// Everything comes from [engine], never from what is open now: the person may have switched
  /// team while the device-key requests were in flight, and the open team is not the one wiped.
  Future<void> _wipeTeam(SyncEngine engine, String notice) async {
    final userId = engine.store.userId;
    final teamId = engine.teamId;
    final path = engine.store.path;
    final deviceId = await engine.device.existingDeviceId(teamId);
    if (deviceId != null) {
      await _wipe(path, engine.device, deviceId, teamId);
    } else {
      if (_db?.path == path) _close();
      LocalDatabase.deleteFiles(path);
      await definitions?.forgetTeam(userId, teamId);
    }
    final user = switch (session.state) {
      Unlocked(:final user) || Locked(:final user) => user,
      _ => null,
    };
    if (user == null || user.userId != userId) return;
    if (user.teams.every((t) => t.id == teamId)) {
      await session.endAfterWipe(notice);
    } else {
      await session.dropTeam(teamId, userId: userId);
    }
  }

  /// Deletes every database this user has here (sign-out with nothing pending, wrong-PIN wipe).
  /// An open database is closed first.
  Future<void> eraseUser(String userId) async {
    if (_userId == userId) _close();
    final dir = await databaseDirectory();
    for (final path in LocalDatabase.filesForUser(dir, userId)) {
      LocalDatabase.deleteFiles(path);
    }
    await definitions?.forgetUser(userId);
  }

  @override
  Future<bool> hasAny(String userId) async => LocalDatabase.filesForUser(await databaseDirectory(), userId).isNotEmpty;

  @override
  Future<int?> unsynced(String userId, Uint8List key) async =>
      _count(LocalDatabase.filesForUser(await databaseDirectory(), userId), key);

  @override
  Future<void> erase(String userId) => eraseUser(userId);

  /// Sign-out with the key in memory ("Log out anyway" included): the server's copies go from every
  /// team database of the user, the open one too, and local work stays (design 6.3, D20). A file
  /// that can't be opened now is marked, so the next open clears it first.
  ///
  /// The open file is closed first and cleared through a connection of its own, as the others are:
  /// a download still on its way (an index page, a chart opened a moment ago) then finds its
  /// connection closed and can't write the server's data back after the clear (review P3). The
  /// session ends right after this, so nothing opens the file again meanwhile.
  @override
  Future<void> clearServerCopies(String userId, Uint8List key) async {
    for (final path in LocalDatabase.filesForUser(await databaseDirectory(), userId)) {
      if (_store?.path == path) _close();
      try {
        final db = LocalDatabase.open(path, key);
        try {
          LocalStore(
            db,
            userId: userId,
            stamp: () => ClockStamp(deviceTime: _now().toUtc(), correctedTime: null, verified: false),
            now: _now,
          ).clearServerData();
        } finally {
          db.close();
        }
      } catch (_) {
        await deviceStore.write(serverCopiesStaleKey(path), '1');
      }
    }
    // Server data too (forms 3.4), and plain files: no key is needed to delete them.
    await definitions?.forgetUser(userId);
  }

  /// Sign-out from the lock screen: no key to open the files, so each is marked and cleared first
  /// thing at its next open.
  @override
  Future<void> markServerCopiesStale(String userId) async {
    for (final path in LocalDatabase.filesForUser(await databaseDirectory(), userId)) {
      await deviceStore.write(serverCopiesStaleKey(path), '1');
    }
    // These need no key, so they go now.
    await definitions?.forgetUser(userId);
  }

  /// Every team's note type list and the definitions it names, fetched right after sign-in, so a
  /// team first opened offline still offers its note types (forms 3.4). The open team's also
  /// comes with its refreshers; a fetch already running for a team is shared. A team that fails
  /// keeps what it had, and the next sync in that team tries again.
  ///
  /// The fetch belongs to this sign-in: each team's generation is taken before the first request,
  /// and the fetch stops once the person is no longer the one unlocked. A sign-out part way (with
  /// the next person's token in [teamApi]) then asks for nothing more and writes nothing back.
  @override
  Future<void> afterSignIn(LocalUser user) async {
    final definitionSync = _definitionSync;
    final definitions = this.definitions;
    if (definitionSync == null || definitions == null) return;
    final generations = {for (final team in user.teams) team.id: definitions.generation(user.userId, team.id)};
    final run = _signInFetch = () async {
      for (final team in user.teams) {
        final now = session.state;
        if (now is! Unlocked || now.user.userId != user.userId) return;
        try {
          await definitionSync.refresh(
            user.userId,
            team.id,
            FormsApi(teamApi(team.id)),
            generation: generations[team.id],
          );
        } on Object {
          // Offline, refused or signed out meanwhile: nothing was kept that didn't check out.
        }
      }
    }();
    await run;
  }

  /// Unsynced changes across [paths]; null if any of them can't be read with [key].
  int? _count(Iterable<String> paths, Uint8List key) {
    var total = 0;
    for (final path in paths) {
      final open = _store;
      if (open != null && open.path == path) {
        total += open.unsynced().total;
        continue;
      }
      try {
        final db = LocalDatabase.open(path, key);
        try {
          total += LocalStore.unsyncedIn(db);
        } finally {
          db.close();
        }
      } catch (_) {
        return null;
      }
    }
    return total;
  }

  @override
  void dispose() {
    _deviceTimer?.cancel();
    _refreshTimer?.cancel();
    session.removeListener(_onSession);
    _close();
    super.dispose();
  }
}

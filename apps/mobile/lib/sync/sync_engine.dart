import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:sqlite3/sqlite3.dart' show SqliteException;

import '../api/generated/api.dart';
import '../api/transport.dart';
import '../auth/auth_provider.dart';
import 'clock.dart';
import 'device_identity.dart';
import 'local_store.dart';

/// What one sync attempt ended with.
sealed class SyncOutcome {
  const SyncOutcome();
}

class SyncDone extends SyncOutcome {
  const SyncDone({
    required this.sent,
    required this.confirmed,
    required this.rejected,
    required this.conflicts,
    this.unanswered = 0,
    this.stuck = 0,
  });
  final int sent;
  final int confirmed;
  final int rejected;
  final int conflicts;

  /// Sent but not confirmed, and not stuck: no answer, an accepted answer naming no hash, a conflict
  /// without the server's value or a status this app doesn't know. Sent again after the engine's
  /// backoff, which every change waits out: they come from a server and a phone out of step, not from
  /// one change.
  final int unanswered;

  /// Stuck (plan risk 16): answered under a hash the phone never sent, or refused for the one it sent.
  /// Each sent again after its own backoff, which nothing else waits out.
  final int stuck;
}

/// No answer (airplane mode, a dead zone, a timeout). Nothing is lost; it tries again later.
class SyncOffline extends SyncOutcome {
  const SyncOffline(this.reason);
  final String reason;
}

/// The server refused this person (removed, disabled, team suspended, or the session ended). The
/// phone checks with its device key whether to hand its work to quarantine and wipe.
class SyncAccessLost extends SyncOutcome {
  const SyncAccessLost(this.code);
  final String code;
}

/// A Program Admin asked to wipe this phone. Nothing more is sent.
class SyncWipeRequested extends SyncOutcome {
  const SyncWipeRequested();
}

/// The server counts this device ID as wiped, so its wipe already happened: what the phone holds
/// under it now was charted afterwards. The ID is spent; the data is kept and syncs under a new one.
class SyncDeviceSpent extends SyncOutcome {
  const SyncDeviceSpent();
}

/// Waiting out a backoff after failures.
class SyncWaiting extends SyncOutcome {
  const SyncWaiting(this.until);
  final DateTime until;
}

class SyncFailed extends SyncOutcome {
  const SyncFailed(this.code);
  final String code;
}

/// The team's database closed while the push was under way (a lock, a sign-out, a team switch), so
/// nothing more was done here. What it sent stays pending: the server's stored receipts confirm it
/// at the next push.
class SyncClosed extends SyncOutcome {
  const SyncClosed();
}

/// Why the refreshers run now.
enum RefreshReason {
  /// The team's database was just opened (an unlock, a team switch).
  opened,

  /// A sync reached the server.
  afterSync,

  /// The controller's own timer, while unlocked.
  timer,

  /// The person asked (pull to refresh).
  manual,
}

/// Downloads server data that isn't a change's receipt after a sync: the team search index and
/// the cached charts (lib/patients/, design sections 6 and 7). Each decides from [RefreshReason]
/// and its own bookkeeping whether to ask the server now, and handles being offline itself.
abstract interface class AfterSyncRefresher {
  Future<void> refresh(RefreshReason reason);
}

/// Sends the outbox and applies receipts (module 9 "Sync protocol").
///
/// 1. Unconfirmed changes go in small batches, oldest first.
/// 2. The server answers each one: accepted (with its hash), rejected (with a reason) or conflict.
/// 3. A matching hash confirms the change and the purge runs; a mismatch or no answer leaves it
///    unconfirmed, to be sent again after a backoff.
///
/// Every batch is safe to send twice: the server returns the stored receipt for a change ID it
/// already has, so a response lost after the server committed (app killed, network dropped) is
/// recovered by sending the same batch again.
class SyncEngine {
  SyncEngine({
    required this.store,
    required this.api,
    required this.device,
    required this.clock,
    required this.teamId,
    required this.platform,
    required this.appVersion,
    SineobexApi? deviceApi,
    DateTime Function()? now,
    Random? random,
  }) : deviceApi = deviceApi ?? api,
       _now = now ?? DateTime.now,
       _random = random ?? Random();

  final LocalStore store;
  final SineobexApi api;

  /// The API without a sign-in, for requests signed with the device key ([api] if not given).
  final SineobexApi deviceApi;
  final DeviceIdentity device;
  final ClockSync clock;
  final String teamId;
  final RegisterDevicePlatform platform;
  final String appVersion;
  final DateTime Function() _now;
  final Random _random;

  static const batchSize = 100;
  static const firstBackoff = Duration(seconds: 5);
  static const maxBackoff = Duration(minutes: 10);

  /// Run after every sync that reached the server, and when the controller asks (its timer, an
  /// unlock, pull to refresh). Registered by the controller for the open team.
  final refreshers = <AfterSyncRefresher>[];

  int _failures = 0;
  DateTime? _nextAttempt;
  DateTime? get nextAttempt => _nextAttempt;

  /// A backoff is running: [syncOnce] waits for [nextAttempt] unless forced.
  bool get backingOff {
    final wait = _nextAttempt;
    return wait != null && _now().isBefore(wait);
  }

  /// 5 s, 10 s, 20 s ... up to 10 minutes after [failures] in a row (the engine's own, by default),
  /// each with up to half taken off at random so a team's phones coming back into signal don't all
  /// retry at once.
  Duration _backoff([int? failures]) {
    final exp = firstBackoff * pow(2, min((failures ?? _failures) - 1, 16)).toInt();
    final capped = exp > maxBackoff ? maxBackoff : exp;
    return capped * (0.5 + _random.nextDouble() * 0.5);
  }

  /// Something tried in place of a push didn't finish (a removal's hand-over, which goes on while
  /// pushes are refused): the next try waits as it would after a failed push.
  void backOff() {
    _failures++;
    _nextAttempt = _now().add(_backoff());
  }

  SyncOutcome _fail(SyncOutcome outcome) {
    backOff();
    return outcome;
  }

  void _succeed() {
    _failures = 0;
    _nextAttempt = null;
  }

  /// Sends everything that may go now, batch after batch, stopping at the first batch that wasn't
  /// fully answered (its backoff then applies). [force] ignores the engine's backoff. [early] also
  /// sends, in the first batch, a change waiting out its own backoff (a stuck one, plan risk 16): only
  /// the person's own try asks for that, with [force] (review A, question 1). It goes once in the run,
  /// never again in a later batch or the report.
  ///
  /// Any batch's outcome other than [SyncDone] is the result, not only the first's: a wipe order,
  /// lost access or a spent device ID must be acted on, and after a failure work is still waiting.
  ///
  /// No refresher starts while its batches are under way ([_pushes]); its own refreshers run after
  /// them. When they end with a wipe order, lost access or a spent device ID, a run asked for before
  /// then, one that waited for them included, starts no more refreshers ([_stops]).
  ///
  /// A push whose database closed under it ends quietly with [SyncClosed] (review finding VR2): its
  /// answer can't be written down, and an error here would go unhandled wherever nothing awaits it
  /// (the controller's open and timer).
  Future<SyncOutcome> syncAll({bool force = false, bool early = false, int maxBatches = 50}) async {
    try {
      return await _syncAll(force: force, early: early, maxBatches: maxBatches);
    } on StateError {
      if (!store.closed) rethrow;
      return const SyncClosed();
    }
  }

  Future<SyncOutcome> _syncAll({required bool force, required bool early, required int maxBatches}) async {
    final ended = Completer<void>();
    _pushes.add(ended.future);
    final SyncOutcome outcome;
    try {
      outcome = await _pushAll(force: force, early: early, maxBatches: maxBatches);
      if (outcome is SyncWipeRequested || outcome is SyncDeviceSpent || outcome is SyncAccessLost) _stops++;
    } finally {
      _pushes.remove(ended.future);
      ended.complete();
    }
    if (outcome is! SyncDone) return outcome;
    await _refreshOpenRecords();
    await runRefreshers(RefreshReason.afterSync);
    return outcome;
  }

  /// The pushes under way, each until its batches end.
  final _pushes = <Future<void>>{};

  /// How many pushes ended with a wipe order, lost access or a spent device ID. The controller acts
  /// on each next; a run that waited for the push would otherwise start in the gap, and a phone its
  /// Program Admin ordered wiped download the team index first (review finding VR8).
  int _stops = 0;

  /// [syncAll]'s batches, and the report after them.
  Future<SyncOutcome> _pushAll({required bool force, required bool early, required int maxBatches}) async {
    var sent = 0, confirmed = 0, rejected = 0, conflicts = 0, unanswered = 0, stuck = 0;
    for (var i = 0; i < maxBatches; i++) {
      final outcome = await _once(force: force || i > 0, early: early && i == 0);
      if (outcome is! SyncDone) return outcome;
      sent += outcome.sent;
      confirmed += outcome.confirmed;
      rejected += outcome.rejected;
      conflicts += outcome.conflicts;
      unanswered += outcome.unanswered;
      stuck += outcome.stuck;
      // Stop at anything unanswered. Otherwise go on while something is sendable: confirming a
      // fixed create releases the notes that waited for it, which go in the next batch.
      if (outcome.unanswered > 0 || outcome.sent == 0) break;
      if (store.sendable(limit: 1).isEmpty) break;
    }
    // Each push reports what the phone held before its batch. With nothing more to send, nothing
    // would correct that until the next change, and the admin's devices page would show work the
    // server already has as waiting on the phone (and lost if it is wiped): one more push, with no
    // changes, reports what is left. Without an answer, the next push reports instead.
    if (_reportOutdated() && store.sendable(limit: 1).isEmpty) {
      final report = await _once(force: true, early: false);
      if (report is SyncWipeRequested || report is SyncDeviceSpent || report is SyncAccessLost) return report;
    }
    return SyncDone(
      sent: sent,
      confirmed: confirmed,
      rejected: rejected,
      conflicts: conflicts,
      unanswered: unanswered,
      stuck: stuck,
    );
  }

  /// The refreshers' run in progress, if any.
  Future<void>? _refreshing;

  /// Runs every refresher in turn, best effort: a failure is the next run's to retry, and never
  /// the sync's outcome. One run at a time: a call while one runs waits for it, then runs its own
  /// (a timer tick during a sync's refresh). Nothing runs while the store is frozen for a
  /// removal's hand-over (D21): the server's data isn't this person's to download any more, and a
  /// search of it couldn't be logged. Nor once a push that ended after the call brought a wipe
  /// order, lost access or a spent device ID ([_stops]). Nothing is awaited unless a run or a push
  /// is in progress, so a call never waits on a future made in another zone (a widget test's fake
  /// clock).
  ///
  /// This phone's own pushes go first: each refresher waits to start until no push's batches are
  /// under way, so what it downloads holds what the push stored. How the phone weighs its own flag
  /// changes against the team index doesn't rest on that order (phase 5 design 6.1, review finding
  /// VR1): a refresher already running when a push begins is not stopped, its index request can be
  /// timed out and asked again or reach the server late, and a new engine after a lock doesn't see
  /// the old one's push, so an index can still be worked out during a push and leave its change out.
  /// The team index counter a receipt names tells the phone whether an index holds the change.
  Future<void> runRefreshers(RefreshReason reason) async {
    final stops = _stops;
    for (var running = _refreshing; running != null; running = _refreshing) {
      await running;
    }
    final run = _runRefreshers(reason, stops);
    _refreshing = run;
    try {
      await run;
    } finally {
      if (identical(_refreshing, run)) _refreshing = null;
    }
  }

  /// [stops] is [_stops] when the run was asked for.
  Future<void> _runRefreshers(RefreshReason reason, int stops) async {
    for (final r in [...refreshers]) {
      // Before each refresher, not only the first: a run that began before the push (an unlock's,
      // whose note type list goes first) would otherwise start the index's download during it.
      for (var push = _pushes.firstOrNull; push != null; push = _pushes.firstOrNull) {
        await push;
      }
      // Nor on a closed database: the run belongs to the team a lock or a sign-out just closed.
      if (store.frozen || store.closed || _stops != stops) return;
      try {
        await r.refresh(reason);
      } on Object {
        // Best effort: what didn't download is asked for again later. A refresher whose database
        // closed while it waited (a lock, a sign-out) throws a StateError, which ends here too.
      }
    }
  }

  /// One batch. [force] ignores the engine's backoff, and [early] each change's own (see [syncAll]).
  Future<SyncOutcome> syncOnce({bool force = false, bool early = false}) => _once(force: force, early: early);

  /// [early]: a change waiting out its own backoff goes too.
  Future<SyncOutcome> _once({required bool force, required bool early}) async {
    final wait = _nextAttempt;
    if (!force && wait != null && _now().isBefore(wait)) return SyncWaiting(wait);
    try {
      return await _syncOnce(early: early);
    } on NetworkException catch (e) {
      return _fail(SyncOffline(e.reason));
    } on AuthException catch (e) {
      // Refreshing the session needs the network too; "unavailable" is just being offline.
      return _fail(e.code == AuthErrorCode.unavailable ? const SyncOffline('offline') : SyncAccessLost(e.code.name));
    } on ApiException catch (e) {
      // A refusal backs off too: each one has the controller ask with the device key, and a
      // removal hand over its work.
      if (e.status == 401 || e.status == 403) return _fail(SyncAccessLost(e.code));
      if (e.code == 'device_not_registered') {
        await device.clearRegistration(teamId);
        return _fail(SyncFailed(e.code));
      }
      return _fail(SyncFailed(e.code));
    } on SqliteException {
      // A full disk, most likely. The exception's text carries the statement's bound values,
      // which can be clinical, so it goes no further than this.
      return _fail(const SyncFailed('storage'));
    }
  }

  /// The API refuses request bodies over 1 MiB (app.ts). Changes are added in order until the
  /// next would pass this, leaving room for the rest of the request; one always goes, since a
  /// single change is at most [maxValueBytes] plus its fields.
  static const maxBatchBytes = 900 * 1024;

  /// What one request may carry now. A request that timed out goes again with half as much, down
  /// to one change, and each answer doubles it back toward [batchSize] and [maxBatchBytes]: on a
  /// weak uplink a full batch can take longer to send than the transport allows, and sent the same
  /// way again it would time out on every try. (The server may have committed it anyway, since the
  /// upload goes on after the timeout; the smaller batch then gets its receipts.)
  int _batchLimit = batchSize;
  int _byteLimit = maxBatchBytes;

  /// Only a timeout says anything about size: a connection that fails at once doesn't.
  void _shrink(List<OutboxEntry> timedOut) {
    if (timedOut.isEmpty) return;
    _batchLimit = max(1, timedOut.length ~/ 2);
    _byteLimit = max(1, timedOut.fold(0, (n, e) => n + _size(e)) ~/ 2);
  }

  void _grow() {
    _batchLimit = min(batchSize, _batchLimit * 2);
    _byteLimit = min(maxBatchBytes, _byteLimit * 2);
  }

  int _size(OutboxEntry e) => utf8.encode(jsonEncode(_wire(e).toJson())).length + 1;

  List<OutboxEntry> _fit(List<OutboxEntry> entries) {
    var bytes = 0;
    final out = <OutboxEntry>[];
    for (final e in entries) {
      bytes += _size(e);
      if (out.isNotEmpty && bytes > _byteLimit) break;
      out.add(e);
    }
    return out;
  }

  /// What the server last stored as this phone's unsynced report.
  UnsyncedSummary? _reported;

  bool _reportOutdated() {
    final now = store.unsynced(), reported = _reported;
    return reported == null ||
        reported.oldest != now.oldest ||
        reported.counts.length != now.counts.length ||
        now.counts.entries.any((e) => reported.counts[e.key] != e.value);
  }

  Future<void> _ensureRegistered(String deviceId) async {
    if (await device.isRegistered(teamId)) return;
    await api.registerDevice(
      body: RegisterDevice(
        deviceId: deviceId,
        platform: platform,
        appVersion: appVersion,
        publicKey: await device.publicKey(),
      ),
    );
    await device.markRegistered(teamId);
  }

  Future<SyncOutcome> _syncOnce({required bool early}) async {
    final deviceId = await device.deviceId(teamId);
    await _ensureRegistered(deviceId);
    final batch = _fit(store.sendable(limit: _batchLimit, early: early));
    final unsynced = store.unsynced();
    final before = await clock.boot.read();
    final wallBefore = _now().toUtc();
    if (batch.isNotEmpty) store.recordAttempt(batch);
    final SyncPushResult res;
    try {
      res = await api.syncPush(
        body: SyncPush(
          deviceId: deviceId,
          clock: SyncPushClock(deviceTime: wallBefore),
          unsynced: SyncPushUnsynced(counts: unsynced.counts, oldest: unsynced.oldest),
          changes: batch.map(_wire).toList(),
        ),
      );
    } on NetworkException catch (e) {
      if (e.reason == 'timeout') _shrink(batch);
      rethrow;
    } on ApiException catch (e) {
      final malformed = _malformed(e, batch.length);
      if (malformed.isEmpty) rethrow;
      // The server read none of the batch because of these, and would refuse it the same way
      // every time: they become rejections the person can see, and the rest goes again.
      for (final i in malformed) {
        store.reject(
          batch[i],
          reason: 'validation',
          message: 'This change can’t be read by the server.',
          details: const {'problem': 'malformed'},
        );
      }
      return SyncDone(
        sent: batch.length,
        confirmed: 0,
        rejected: malformed.length,
        conflicts: 0,
        unanswered: batch.length - malformed.length,
      );
    }
    _reported = unsynced;
    if (batch.isNotEmpty) _grow();
    final after = await clock.boot.read();
    await clock.recordServerTime(
      serverTime: res.serverTime,
      before: before,
      after: after,
      wallBefore: wallBefore,
      wallAfter: _now().toUtc(),
    );
    switch (res.device.status) {
      case DeviceStatus.active:
        break;
      case DeviceStatus.wipeRequested:
        return const SyncWipeRequested();
      case DeviceStatus.wiped:
        return const SyncDeviceSpent();
      case DeviceStatus.unknown:
        // A state this app version doesn't know: keep everything and stop until an update. The
        // server keeps what it applied; its receipts come back on the next try.
        return _fail(const SyncFailed('device_status_unknown'));
    }

    final byId = {for (final r in res.results) r.changeId: r};
    var confirmed = 0, rejected = 0, conflicts = 0, unanswered = 0, stuck = 0;
    for (final e in batch) {
      final r = byId[e.changeId];
      if (r == null) {
        unanswered++;
        continue;
      }
      // An answer that confirms nothing and comes back the same at every push, for good, makes the
      // change stuck (plan risk 16): accepted or held under a hash the phone never sent (D147), from a
      // server holding another value under its ID, or a refusal of the hash it sent, from a server
      // reading one of its values differently from how this phone wrote it. It backs off on its own,
      // on the same schedule, counting the pushes in a row, and the rest go at the next tick. Any other
      // answer ends the row.
      final on = _stuckOn(e, r);
      if (on != null) {
        store.answeredStuck(e, on, backoff: _backoff(e.stuck + 1));
        stuck++;
        continue;
      }
      if (e.stuck > 0 || e.retryAt != null) store.stuckEnded(e);
      switch (r.status) {
        case SyncResultStatus.accepted:
          // A receipt confirms only the exact value: the server's hash must match ours. One naming
          // another hash backs off on its own (above); one naming none waits out the engine's backoff.
          if (r.hash == e.valueHash) {
            // Kept but not applied, redirected, a card's outcome: the receipt says (design 2.5).
            final s = r.server;
            store.confirm(
              e,
              serverVersion: r.serverVersion ?? 0,
              server: s == null
                  ? null
                  : ServerField(value: s.value, version: s.version, changedBy: s.changedBy, changedAt: s.changedAt),
              details: r.details,
            );
            confirmed++;
          } else {
            unanswered++;
          }
        case SyncResultStatus.rejected:
          if (r.quarantined == true) {
            // Held by the server for a Program Admin: stored there, so it can leave the phone. Its
            // details say what the server kept of it (a flag change's hold time). Held under another
            // hash, it confirms nothing and backs off on its own (above), as an accepted one does: the
            // stored receipt, naming the hash the phone sent, confirms it at a later push.
            if (r.hash == e.valueHash) {
              store.confirm(e, serverVersion: r.serverVersion ?? 0, details: r.details, inReview: true);
              confirmed++;
            } else {
              unanswered++;
            }
          } else {
            store.reject(e, reason: r.reason?.wire ?? 'validation', message: r.message, details: r.details);
            rejected++;
          }
        case SyncResultStatus.conflict:
          final s = r.server;
          if (s == null) {
            unanswered++;
          } else {
            store.conflict(
              e,
              ServerField(value: s.value, version: s.version, changedBy: s.changedBy, changedAt: s.changedAt),
            );
            conflicts++;
          }
        case SyncResultStatus.unknown:
          unanswered++;
      }
    }
    final done = SyncDone(
      sent: batch.length,
      confirmed: confirmed,
      rejected: rejected,
      conflicts: conflicts,
      unanswered: unanswered,
      stuck: stuck,
    );
    // Changes the server didn't answer stay unconfirmed and go again after a backoff.
    if (unanswered > 0) return _fail(done);
    _succeed();
    return done;
  }

  /// The kind of answer for [e] that leaves it stuck, or null: a refusal of the hash the phone sent,
  /// whatever else the answer carries, or an accepted or held answer naming a hash that isn't the
  /// change's own. One naming no hash, a conflict without the server's value and a status this app
  /// doesn't know are left unanswered, to the engine's backoff.
  static StuckAnswer? _stuckOn(OutboxEntry e, SyncResult r) {
    if (r.status == SyncResultStatus.rejected && r.reason == RejectReason.hashMismatch) {
      return StuckAnswer.hashRefused;
    }
    final held = r.status == SyncResultStatus.rejected && r.quarantined == true;
    final named = (r.status == SyncResultStatus.accepted || held) && r.hash != null && r.hash != e.valueHash;
    return named ? StuckAnswer.otherHash : null;
  }

  /// The batch positions a 422 names (`changes.3.field`), or none if it names something else.
  static Set<int> _malformed(ApiException e, int batchLength) {
    if (e.status != 422) return const {};
    final fields = e.details?['fields'];
    if (fields is! List<Object?>) return const {};
    final out = <int>{};
    for (final f in fields) {
      final path = f is Map<String, Object?> ? f['path'] : null;
      final m = path is String ? RegExp(r'^changes\.(\d+)(\.|$)').firstMatch(path) : null;
      final i = m == null ? null : int.parse(m.group(1)!);
      if (i == null || i >= batchLength) return const {};
      out.add(i);
    }
    return out;
  }

  SyncChange _wire(OutboxEntry e) => SyncChange(
    changeId: e.changeId,
    seq: e.seq,
    entity: ChangeEntity.fromJson(e.entity),
    recordId: e.recordId,
    op: SyncChangeOp.fromJson(e.op),
    field: e.field,
    value: e.value,
    valueHash: e.valueHash,
    baseVersion: e.baseVersion,
    follows: e.follows,
    supersedes: e.supersedes,
    conflictOf: e.conflictOf,
    resolution: e.resolution == null ? null : SyncChangeResolution.fromJson(e.resolution!),
    deviceTime: e.deviceTime,
    correctedTime: e.correctedTime,
    clockVerified: e.clockVerified,
  );

  /// Takes the server's newer values for records open here (someone else's edits to a shared
  /// draft). Fields with local edits waiting keep the person's value.
  Future<void> _refreshOpenRecords() async {
    final waiting = {for (final e in store.outbox().where((e) => e.op == 'create')) e.recordId};
    final ids = store.recordIds(openOnly: true).where((id) => !waiting.contains(id)).toList();
    for (var i = 0; i < ids.length; i += 50) {
      final chunk = ids.sublist(i, min(i + 50, ids.length));
      final refs = [
        for (final id in chunk)
          if (store.record(id) case final r?) RecordRef(entity: RecordEntity.fromJson(r.entity), id: id),
      ];
      if (refs.isEmpty) continue;
      try {
        final res = await api.fetchRecords(body: FetchRecords(records: refs));
        for (final s in res.records) {
          store.importServerRecord(serverRecordFrom(s));
        }
      } on Exception {
        return; // Refreshing is best effort; the next sync tries again.
      }
    }
  }

  /// Opens the server's copy of a record to work on here (a teammate's draft). False if the
  /// server doesn't have it.
  Future<bool> openServerRecord(String entity, String id) async {
    final res = await api.fetchRecords(
      body: FetchRecords(
        records: [RecordRef(entity: RecordEntity.fromJson(entity), id: id)],
      ),
    );
    if (res.records.isEmpty) return false;
    store.importServerRecord(serverRecordFrom(res.records.first));
    return true;
  }

  /// Asks the server for its time ("Check again"), so a clock the person just fixed is seen
  /// without waiting for something to sync. Offline, the stored reference is checked again.
  Future<ClockStatus> refreshClock() async {
    try {
      final before = await clock.boot.read();
      final wallBefore = _now().toUtc();
      final res = await api.getServerTime();
      final after = await clock.boot.read();
      return await clock.recordServerTime(
        serverTime: res.serverTime,
        before: before,
        after: after,
        wallBefore: wallBefore,
        wallAfter: _now().toUtc(),
      );
    } on Exception {
      return clock.check();
    }
  }

  /// Hands a removed user's unsynced work to quarantine, signed with the device key (module 9:
  /// "It is sent to a quarantine queue for a Program Admin to review, so no care record is
  /// lost"). Returns the change IDs the server now holds with a matching hash, or null when the
  /// phone has no device key to sign with.
  ///
  /// A later call sends only what the server doesn't hold yet: a hand-over that couldn't finish (a
  /// change the server can't read, a full review queue) is tried again, and all of it can be
  /// megabytes. A chunk that times out goes again at once with half as much, down to one change,
  /// since no later push would carry it and the wipe waits for it.
  Future<Set<String>?> uploadToQuarantine() async {
    final deviceId = await device.existingDeviceId(teamId);
    if (deviceId == null) return null;
    var entries = [
      for (final e in store.handOver())
        if (!_handedOver.contains(e.changeId)) e,
    ];
    while (entries.isNotEmpty) {
      final chunk = _fit(entries.take(_batchLimit).toList());
      final payload = SignedQuarantinePayload(
        deviceId: deviceId,
        purpose: 'quarantine',
        changes: chunk.map(_wire).toList(),
      );
      final QuarantineReceipt res;
      try {
        res = await deviceApi.uploadQuarantine(
          deviceId: deviceId,
          body: SignedQuarantine(payload: payload, signature: await device.sign(payload.toJson())),
        );
      } on NetworkException catch (e) {
        if (e.reason != 'timeout' || chunk.length == 1) rethrow;
        _shrink(chunk);
        continue;
      }
      _grow();
      entries = entries.sublist(chunk.length);
      final byId = {for (final r in res.results) r.changeId: r};
      for (final e in chunk) {
        final r = byId[e.changeId];
        // Held for a Program Admin, or (an activity log entry) recorded in the audit chain.
        final kept =
            r?.status == QuarantineReceiptResultsItemStatus.quarantined ||
            r?.status == QuarantineReceiptResultsItemStatus.recorded;
        if (kept && r!.hash == e.valueHash) _handedOver.add(e.changeId);
      }
    }
    return {..._handedOver};
  }

  /// What this engine's earlier hand-overs left with the server.
  final _handedOver = <String>{};

  /// Asks, with the device key, whether this phone must wipe or its user lost access.
  Future<DeviceStatusResult?> signedStatus() async {
    final deviceId = await device.existingDeviceId(teamId);
    if (deviceId == null) return null;
    return DeviceRequests(api: deviceApi, device: device, now: _now).status(deviceId);
  }

  /// Reports a finished wipe, so the admin's device page shows it.
  Future<void> confirmWiped(String deviceId) =>
      DeviceRequests(api: deviceApi, device: device, now: _now).confirmWiped(deviceId);
}

/// Requests a phone signs with its device key instead of a sign-in.
class DeviceRequests {
  DeviceRequests({required this.api, required this.device, DateTime Function()? now}) : _now = now ?? DateTime.now;
  final SineobexApi api;
  final DeviceIdentity device;
  final DateTime Function() _now;

  Future<DeviceStatusResult> status(String deviceId) async {
    final payload = SignedStatusPayload(deviceId: deviceId, purpose: 'status', sentAt: _now().toUtc());
    return api.deviceStatus(
      deviceId: deviceId,
      body: SignedStatus(payload: payload, signature: await device.sign(payload.toJson())),
    );
  }

  Future<void> confirmWiped(String deviceId, {DateTime? wipedAt}) async {
    final payload = SignedWipedPayload(deviceId: deviceId, purpose: 'wiped', wipedAt: (wipedAt ?? _now()).toUtc());
    await api.confirmWiped(
      deviceId: deviceId,
      body: SignedWiped(payload: payload, signature: await device.sign(payload.toJson())),
    );
  }
}

ServerRecord serverRecordFrom(RecordSnapshot s) => ServerRecord(
  entity: s.entity.wire,
  id: s.id,
  status: s.status,
  authorUserId: s.authorUserId,
  attributes: s.attributes,
  fields: {
    for (final MapEntry(key: name, value: f) in s.fields.entries)
      name: ServerField(value: f.value, version: f.version, changedBy: f.changedBy, changedAt: f.changedAt),
  },
);

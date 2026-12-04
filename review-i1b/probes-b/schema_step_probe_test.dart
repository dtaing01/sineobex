// Review B probe (not for commit): real version 4 and 5 files, opened by the code of their own
// commits (old/local_db_v4.dart is 753cae7^'s, old/local_db_v5.dart is 6eeb9c4's), with work in
// them as the store writes it, then opened by this app (v6) and synced to the test server. Every
// person and value is made up.
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/sync/local_db.dart';
import 'package:sineobex_field/sync/sync_engine.dart';
import 'package:sqlite3/sqlite3.dart';

import '../sync/fake_server.dart';
import '../sync/phone_harness.dart';
import '../sync/test_note_types.dart';
import 'old/local_db_v4.dart' as v4;
import 'old/local_db_v5.dart' as v5;

void main() {
  const team = '5a1f0c2e-8b7d-4e6a-9c3b-1d2e3f4a5b6c';
  const alex = 'a0000000-0000-4000-8000-00000000000a';
  final start = DateTime.utc(2026, 10, 20, 15);
  final key = Uint8List.fromList(List<int>.generate(32, (i) => (i * 31 + 7) % 256));

  late DateTime serverTime;
  late FakeSyncServer server;

  setUp(() {
    serverTime = start;
    server = FakeSyncServer(now: () => serverTime);
    server.homeTeam = team;
  });

  List<String> columns(Database db, String table) => [
    for (final c in db.select('PRAGMA table_info($table)')) c['name']! as String,
  ];

  for (final from in [4, 5]) {
    test('a real version $from file with work in it opens as version 6 with its work kept, then syncs', () async {
      final patient = server.seedPatient(preferredName: 'Demo Ash', team: team);
      // The work, as this app's store writes it: a visit, a note with an answer, an edit.
      final scratch = TestPhone(userId: alex, teamId: team, transport: () => server.transportFor(alex, team), wall: start);
      final visit = scratch.store.createEncounter(kind: 'medical', patientId: patient);
      final note = scratch.store.createNote(
        encounterId: visit,
        noteTypeKey: testNote.key,
        noteTypeVersion: testNote.version,
        data: {'vitals.temp_c': 38.2},
      );
      scratch.store.setField(note, 'data.vitals.pulse', 96);
      final rows = <String, List<Map<String, Object?>>>{
        for (final t in ['outbox', 'records', 'fields', 'kv'])
          t: [for (final r in scratch.db.db.select('SELECT * FROM $t')) Map<String, Object?>.of(r)],
      };
      scratch.close();
      expect(rows['outbox'], hasLength(3));

      // The old app's file, made by its own open, holding that work.
      final dir = Directory.systemTemp.createTempSync('phone-v$from');
      final path = LocalDatabase.fileFor(dir.path, alex, team);
      final Database old = from == 4 ? v4.LocalDatabase.open(path, key).db : v5.LocalDatabase.open(path, key).db;
      expect(old.select('PRAGMA user_version').first.values.first, from);
      for (final MapEntry(key: table, value: list) in rows.entries) {
        final have = columns(old, table);
        for (final r in list) {
          final cols = [for (final c in r.keys) if (have.contains(c)) c];
          old.execute(
            'INSERT OR REPLACE INTO $table (${cols.join(', ')}) VALUES (${List.filled(cols.length, '?').join(', ')})',
            [for (final c in cols) r[c]],
          );
        }
      }
      // A version 5 file's first change backs off: it met another hash, its retry is due.
      final first = rows['outbox']!.first['change_id']! as String;
      if (from == 5) {
        old.execute("UPDATE outbox SET stuck = 1, stuck_on = 'otherHash', retry_at = ? WHERE change_id = ?", [
          start.subtract(const Duration(minutes: 1)).millisecondsSinceEpoch,
          first,
        ]);
      }
      final before = [for (final r in old.select('SELECT * FROM outbox ORDER BY seq')) Map<String, Object?>.of(r)];
      final kvBefore = {for (final r in old.select('SELECT key, value FROM kv')) r['key']: r['value']};
      old.dispose();

      // This app opens it.
      final p = TestPhone(userId: alex, teamId: team, transport: () => server.transportFor(alex, team), wall: start, dir: dir);
      addTearDown(p.close);
      expect(p.db.db.select('PRAGMA user_version').first.values.first, LocalDatabase.schemaVersion);
      expect(LocalDatabase.schemaVersion, 6);
      final after = [for (final r in p.db.db.select('SELECT * FROM outbox ORDER BY seq')) Map<String, Object?>.of(r)];
      expect(after.length, before.length);
      for (var i = 0; i < before.length; i++) {
        for (final c in before[i].keys) {
          expect(after[i][c], before[i][c], reason: '${before[i]['change_id']} $c');
        }
        if (from == 4) expect([after[i]['stuck'], after[i]['stuck_on'], after[i]['retry_at']], [0, null, null]);
      }
      expect(columns(p.db.db, 'inventory_bundle'), ['id', 'body_json', 'downloaded_at']);
      expect(p.db.db.select('SELECT count(*) AS n FROM inventory_bundle').first['n'], 0);
      expect({for (final r in p.db.db.select('SELECT key, value FROM kv')) r['key']: r['value']}, kvBefore);
      expect(p.db.db.select('SELECT count(*) AS n FROM team_index').first['n'], 0);
      expect(p.store.outbox().map((e) => e.changeId), [for (final r in before) r['change_id']]);

      // The kept work syncs, each change on a receipt naming its own hash.
      final done = await p.engine.syncAll(force: true) as SyncDone;
      expect([done.confirmed, done.rejected], [3, 0]);
      expect(p.store.outbox(), isEmpty);
      for (final r in before) {
        expect(server.receipts[r['change_id']]!.hash, r['value_hash']);
      }
      expect(server.records[note]!.fields['data.vitals.pulse']!.value, 96);
    });
  }
}

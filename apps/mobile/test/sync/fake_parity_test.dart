import 'dart:convert';
import 'dart:io';

import 'package:cryptography/cryptography.dart' show Ed25519, SimpleKeyPair;
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/api/generated/api.dart';
import 'package:sineobex_field/api/transport.dart';
import 'package:sineobex_field/encounters/content_hash.dart';
import 'package:sineobex_field/forms/definition.dart';
import 'package:sineobex_field/forms/effective.dart';
import 'package:sineobex_field/sync/canonical_json.dart';
import 'package:sineobex_field/sync/entities.dart';

import '../presets/platform_presets.dart';
import 'fake_server.dart';
import 'test_note_types.dart';

/// Where the fake used to answer differently from the API (review finding P8), each pinned to what
/// services/api does: notices (patients/id-links.ts, sync/entities/fields.ts, sync/review.ts), the
/// push (sync/push.ts, sync/apply.ts) and the sync read (routes/sync.ts, sync/review.ts). Phase 4's
/// rules (lifecycle 4.9) follow, each case named after the API test that holds the same rule.
/// A note as a phone holds it: enough to hash it the way the phone does (lifecycle 4.5).
typedef Held = ({
  String noteId,
  String encounterId,
  String? patientId,
  String? summary,
  TestNoteType type,
  Map<String, Object?> answers,
});

/// The note lifecycle's vectors (packages/contract/test-vectors), which the API's own readers hold
/// it to: the fake's sign-off, hash and credential rules answer every case the same.
Map<String, Object?> vectors(String name) =>
    jsonDecode(File('../../packages/contract/test-vectors/$name.json').readAsStringSync()) as Map<String, Object?>;

/// push.ts reused: the answer for a change under an ID the server holds for another change.
const reusedMessage =
    'The server already holds another change under this one’s ID, so it can’t take this one. Tell a Program Admin.';

void main() {
  const team = '5a1f0c2e-8b7d-4e6a-9c3b-1d2e3f4a5b6c';
  const alex = 'a0000000-0000-4000-8000-00000000000a';
  const blair = 'b0000000-0000-4000-8000-00000000000b';
  const casey = 'c0000000-0000-4000-8000-00000000000c';
  const dana = 'd0000000-0000-4000-8000-00000000000d';
  const admin = 'ad000000-0000-4000-8000-0000000000ad';
  final now = DateTime.utc(2026, 10, 22, 15);
  late FakeSyncServer server;
  var seq = 0;
  var ids = 0;
  String uuid() => 'f0f00000-0000-4000-8000-${(++ids).toString().padLeft(12, '0')}';

  setUp(() {
    server = FakeSyncServer(now: () => now);
    seq = 0;
  });

  SineobexApi as(String user) => SineobexApi(server.transportFor(user, team));

  Future<void> register(String user, String device) => server.handle(user, team, 'POST', '/v1/devices', {
    'deviceId': device,
    'platform': 'android',
    'appVersion': 'test',
    'publicKey': 'key-$device',
  });

  /// A change as a phone sends it.
  Map<String, Object?> change(
    String entity,
    String op,
    Object? value, {
    String? recordId,
    String? field,
    int baseVersion = 0,
    Map<String, Object?> more = const {},
  }) => {
    'changeId': uuid(),
    'seq': ++seq,
    'entity': entity,
    'recordId': recordId ?? uuid(),
    'op': op,
    'field': ?field,
    'value': value,
    'valueHash': valueHash(value),
    'baseVersion': baseVersion,
    'deviceTime': now.toIso8601String(),
    'clockVerified': true,
    ...more,
  };

  Future<Map<String, Object?>> push(
    String user,
    String device,
    List<Map<String, Object?>> changes, {
    DateTime? clock,
  }) async => await server.handle(user, team, 'POST', '/v1/sync/push', {
    'deviceId': device,
    'clock': {'deviceTime': (clock ?? now).toIso8601String()},
    'unsynced': {'counts': <String, Object?>{}},
    'changes': changes,
  }) as Map<String, Object?>;

  List<Map<String, Object?>> results(Map<String, Object?> body) =>
      (body['results']! as List<Object?>).cast<Map<String, Object?>>();

  Map<String, Object?> consented(Map<String, Object?> v) => {
    ...v,
    'consent': {'id': uuid(), 'decision': 'given', 'method': 'verbal', 'scriptVersion': '2026-10-1', 'language': 'en'},
    'privacyNotice': {'id': uuid(), 'decision': 'acknowledged'},
  };

  // services/api/test/sync-patients.test.ts holds the same case (review finding MR-3, for every
  // entity's IDs, as the flag change's are).
  test(
    'reads a record’s ID and its parents’ in capitals as the database writes them: stored, found and read in lowercase',
    () async {
      await register(alex, 'dev-capitals');
      final p = server.seedPatient(preferredName: 'Demo Cedar');
      final visit = uuid();
      final made = change(entityEncounter, 'create', {
        'kind': 'medical',
        'patientId': p.toUpperCase(),
      }, recordId: visit.toUpperCase());
      final allergy = change(entityAllergy, 'create', {
        'patientId': p.toUpperCase(),
        'substance': 'Demo: Latex',
        'encounterId': visit.toUpperCase(),
      });
      expect(
        [
          for (final r in results(await push(alex, 'dev-capitals', [made, allergy]))) r['status'],
        ],
        ['accepted', 'accepted'],
      );
      expect(server.records[visit]?.patientId, p);
      // Read by its ID in capitals, each comes back as stored.
      final read =
          (await server.handle(alex, team, 'POST', '/v1/sync/records', {
                'records': [
                  {'entity': entityEncounter, 'id': visit.toUpperCase()},
                  {'entity': entityAllergy, 'id': (allergy['recordId']! as String).toUpperCase()},
                ],
              }))!
              as Map<String, Object?>;
      expect(read['missing'], isEmpty);
      final [visitRead, allergyRead] = (read['records']! as List<Object?>).cast<Map<String, Object?>>();
      expect([visitRead['id'], allergyRead['id']], [visit, allergy['recordId']]);
      expect(((visitRead['fields']! as Map<String, Object?>)['patientId']! as Map<String, Object?>)['value'], p);
      expect(allergyRead['attributes'], allOf(containsPair('patientId', p), containsPair('encounterId', visit)));
    },
  );

  // services/api/test/patients-charts.test.ts holds the same case: a chart is read under row-level
  // security, so another team's patient is none of this team's (review finding MR-4, for the chart).
  test('answers 404 for a patient the team doesn’t have, and audits nothing', () async {
    const neighbour = 'e4000000-0000-4000-8000-0000000000e4';
    const otherTeam = '6b2a1d3f-9c8e-4f7b-8d4c-2e3f4a5b6c7d';
    server.permissions[neighbour] = FakeSyncServer.healthcareStaff;
    await register(alex, 'dev-chart');
    final intake = change(entityPatient, 'create', consented({'preferredName': 'Demo Wren'}));
    expect(results(await push(alex, 'dev-chart', [intake])).single['status'], 'accepted');
    final p = intake['recordId']! as String;
    final before = server.serverAudit.length;
    for (final (who, inTeam, id) in [(neighbour, otherTeam, p), (alex, team, uuid())]) {
      await expectLater(
        server.handle(who, inTeam, 'GET', '/v1/patients/$id', null),
        throwsA(isA<ApiException>().having((e) => e.status, 'status', 404)),
        reason: '$who asks for $id',
      );
    }
    expect(server.serverAudit.sublist(before), isEmpty);
    // The team's own member reads it.
    final chart = (await server.handle(alex, team, 'GET', '/v1/patients/$p', null))! as Map<String, Object?>;
    expect(chart['canonicalId'], p);
  });

  // Review finding S3: another team's member reads none of the team's patients, through any read.
  // Each case is named as the API's that holds it: patients-index.test.ts, patients-search.test.ts and
  // patients-charts.test.ts; the match check's candidates are the team's as matching.test.ts holds them.
  // The team's patient is seeded, as most phone tests seed theirs: it belongs to the test's own team.
  group('another team’s member', () {
    const neighbour = 'e4000000-0000-4000-8000-0000000000e4';
    const otherTeam = '6b2a1d3f-9c8e-4f7b-8d4c-2e3f4a5b6c7d';
    late String ours;
    late String theirs;

    setUp(() async {
      server.permissions[neighbour] = FakeSyncServer.healthcareStaff;
      await register(alex, 'dev-alex');
      ours = server.seedPatient(preferredName: 'Wrenna');
      theirs = server.seedPatient(preferredName: 'Wrenna', team: otherTeam);
    });

    Future<Map<String, Object?>> asked(String who, String inTeam, String path, Map<String, Object?> body) async =>
        (await server.handle(who, inTeam, 'POST', path, body))! as Map<String, Object?>;

    test('the team index: never shows another team’s patient', () async {
      List<Object?> entries(Map<String, Object?> page) => [
        for (final e in page['entries']! as List) (e as Map)['patientId'],
      ];
      expect(entries(await asked(alex, team, '/v1/patients/index', {'limit': 100})), [ours]);
      final forThem = await asked(neighbour, otherTeam, '/v1/patients/index', {'limit': 100});
      expect(
        [entries(forThem), forThem['redirects']],
        [
          [theirs],
          isEmpty,
        ],
      );
    });

    test('search: never shows another team’s patient', () async {
      List<Object?> hits(Map<String, Object?> found) => [
        for (final h in found['hits']! as List) (h as Map)['patientId'],
      ];
      final body = {'name': 'Wrenna', 'surface': 'phone'};
      expect(hits(await asked(alex, team, '/v1/patients/search', body)), [ours]);
      expect(hits(await asked(neighbour, otherTeam, '/v1/patients/search', body)), [theirs]);
    });

    test('the charts bundle: never shows another team’s patient', () async {
      final bundle = await asked(neighbour, otherTeam, '/v1/patients/charts', {
        'patientIds': [ours, theirs],
        'reason': 'opened',
      });
      expect([for (final c in bundle['charts']! as List) (c as Map)['canonicalId']], [theirs]);
      expect(bundle['missing'], [ours]);
      // A chart of the team's own, asked alone by another team's member: 404, as the API answers it.
      await expectLater(
        server.handle(neighbour, otherTeam, 'GET', '/v1/patients/$ours', null),
        throwsA(isA<ApiException>().having((e) => e.status, 'status', 404)),
      );
    });

    test('the match check: never shows another team’s patient', () async {
      final found = await asked(neighbour, otherTeam, '/v1/patients/match', {
        'preferredName': 'Wrenna',
        'surface': 'phone',
      });
      expect([for (final c in found['candidates']! as List) (c as Map)['patientId']], [theirs]);
    });

    // Review finding VS5: duplicates.test.ts holds the same case. The rematch's candidates are the
    // patient's own team's, with a birth as well as a name, which the queue's threshold takes.
    test('the duplicate rematch: never pairs another team’s patient', () async {
      const birth = {'precision': 'day', 'date': '1951-04-12'};
      server.seedPatient(preferredName: 'Demo Oakley', birth: birth, team: otherTeam);
      Future<(Map<String, Object?>, Object?)> pushed() async {
        final intake = change(entityPatient, 'create', consented({'preferredName': 'Demo Oakley', 'birth': birth}));
        final answer = results(await push(alex, 'dev-alex', [intake])).single;
        final index = await asked(alex, team, '/v1/patients/index', {'limit': 100});
        final entry = (index['entries']! as List).cast<Map<String, Object?>>().singleWhere(
          (e) => e['patientId'] == intake['recordId'],
        );
        return (answer, entry['duplicate']);
      }

      final (mine, mineHint) = await pushed();
      expect([mine['status'], (mine['details'] as Map?)?['possibleDuplicate'], mineHint], ['accepted', null, null]);
      expect(server.pairs, isEmpty);
      // The control: a second of the team's own, as alike, is paired with the first.
      final (twin, twinHint) = await pushed();
      expect([(twin['details'] as Map?)?['possibleDuplicate'], (twinHint as Map?)?['status']], [true, 'open']);
      expect(server.pairs, hasLength(1));
    });
  });

  // services/api/test/sync.test.ts holds these cases, 'the API’s own team filter, on a connection that
  // bypasses row-level security' (D146): another team's chart is none of this team's, through a push or
  // the records read. The test server keeps a team on a patient, a visit, a note, a flag change, an
  // order and an alert (review finding B-1 for the visit and the note), so these cases name those it
  // keeps one on; the flag changes' group reads another team's flag change so.
  group('another team’s chart', () {
    const otherTeam = '6b2a1d3f-9c8e-4f7b-8d4c-2e3f4a5b6c7d';
    late String theirPatient;
    late String theirVisit;
    late String theirNote;
    late String theirOrder;
    late String theirAlert;

    setUp(() async {
      await register(alex, 'dev-alex');
      server.permissions[alex] = {...FakeSyncServer.healthcareStaff, 'team.manage_users'};
      final theirPresets = givePlatformPresets(server, otherTeam);
      theirPatient = server.seedPatient(preferredName: 'Demo Wren', team: otherTeam);
      theirVisit = server.seed(entityEncounter, {'kind': 'medical', 'patientId': theirPatient}, team: otherTeam);
      theirNote = server.seed(entityNote, {
        'encounterId': theirVisit,
        'noteTypeKey': testNote.key,
        'noteTypeVersion': testNote.version,
        'data': const {'care.plan': 'Demo: water and socks'},
      }, team: otherTeam);
      server.finishNote(theirNote);
      theirOrder = server.seed(entityOrder, {
        'encounterId': theirVisit,
        'itemId': theirPresets['item.gauze'],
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
      }, team: otherTeam);
      theirAlert = server.seed(entityPatientAlert, {
        'patientId': theirPatient,
        'kind': 'safety',
        'text': 'Demo: dog in the tent',
        'sensitive': false,
      }, team: otherTeam);
    });

    /// Their records as the server holds them: each field's value and version, and the record's state.
    List<Object?> theirRecords() => [
      for (final id in [theirPatient, theirVisit, theirNote, theirOrder, theirAlert])
        if (server.records[id] case final r?)
          [
            r.status,
            {
              for (final MapEntry(:key, :value) in r.fields.entries) key: [value.value, value.version],
            },
            jsonEncode(r.attributes),
          ],
    ];

    // The API reads each record by its ID in the team, as a parent (not locked) and as the record a set
    // changes (locked): every change naming their visit or their note as a parent, of every kind that
    // names one, is a stale reference to a missing one, and a set of either a missing record.
    for (final entity in [entityEncounter, entityNote]) {
      test('loads another team’s $entity as no record of the team’s, locked or not', () async {
        final presets = givePlatformPresets(server, team);
        final ourPatient = server.seedPatient(preferredName: 'Demo Fern');
        final ourVisit = server.seed(entityEncounter, {'kind': 'medical', 'patientId': ourPatient}, by: alex);
        final ourProblem = server.seed(entityProblem, {
          'patientId': ourPatient,
          'title': 'Demo: cough',
          'status': 'new',
        }, by: alex);
        Map<String, Object?> order(String encounterId, [Map<String, Object?> more = const {}]) =>
            change(entityOrder, 'create', {
              'encounterId': encounterId,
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
              ...more,
            });
        final naming = entity == entityEncounter
            ? [
                change(entityNote, 'create', {
                  'encounterId': theirVisit,
                  'noteTypeKey': testNote.key,
                  'noteTypeVersion': testNote.version,
                  'data': const {'care.plan': 'Demo: socks given'},
                }),
                change(entityAllergy, 'create', {
                  'patientId': ourPatient,
                  'substance': 'Demo: latex',
                  'encounterId': theirVisit,
                }),
                change(entityProblem, 'create', {
                  'patientId': ourPatient,
                  'title': 'Demo: cellulitis, left shin',
                  'status': 'new',
                  'encounterId': theirVisit,
                }),
                change(entityProblemNote, 'create', {
                  'problemId': ourProblem,
                  'text': 'Demo: better today',
                  'encounterId': theirVisit,
                }),
                change(entityAddendum, 'create', {
                  'encounterId': theirVisit,
                  'noteId': null,
                  'text': 'Demo: called back',
                  'signoffId': null,
                }),
                change(entityReferral, 'create', {
                  'patientId': ourPatient,
                  'referredOn': '2026-10-20',
                  'details': 'Demo: dental clinic on Main St',
                  'encounterId': theirVisit,
                }),
                order(theirVisit),
                change(
                  entityProblem,
                  'set',
                  {'status': 'ongoing', 'encounterId': theirVisit},
                  recordId: ourProblem,
                  field: 'status',
                  baseVersion: 1,
                ),
              ]
            : [
                change(entitySignoff, 'create', {
                  'noteId': theirNote,
                  'act': 'complete',
                  'contentHash': noteContentHash(
                    noteId: theirNote,
                    encounterId: theirVisit,
                    patientId: theirPatient,
                    summary: null,
                    definition: NoteTypeDef.fromJson(server.noteTypes[(testNote.key, testNote.version)]!),
                    answers: const {'care.plan': 'Demo: water and socks'},
                  ),
                  'claimedCredential': null,
                  'statementVersion': 'complete-2026-11',
                }),
                change(entityAddendum, 'create', {
                  'encounterId': ourVisit,
                  'noteId': theirNote,
                  'text': 'Demo: called back',
                  'signoffId': null,
                }),
                change(entityCorrection, 'create', {
                  'noteId': theirNote,
                  'changes': [
                    {'field': 'data.care.plan', 'newValue': 'Demo: water, socks and a blanket', 'baseVersion': 1},
                  ],
                  'reason': 'Demo: the wrong field was picked',
                  'requestedByPatient': false,
                  'declined': false,
                  'claimedCredential': null,
                  'signoffId': null,
                }),
                order(ourVisit, {
                  'source': 'mapping',
                  'mapId': presets['field_supply_map.wound_care_dressing_applied'],
                  'noteId': theirNote,
                }),
              ];
        final set = entity == entityEncounter
            ? change(
                entityEncounter,
                'set',
                'Demo: not ours to write',
                recordId: theirVisit,
                field: 'summary',
                baseVersion: 1,
              )
            : change(
                entityNote,
                'set',
                'Demo: not ours to write',
                recordId: theirNote,
                field: 'data.care.plan',
                baseVersion: 1,
              );
        final before = theirRecords();
        final count = server.records.length;
        final answers = results(await push(alex, 'dev-alex', [...naming, set]));
        expect(
          [
            for (final r in answers) [r['status'], r['reason'], (r['details'] as Map?)?['problem']],
          ],
          [
            for (final _ in naming) ['rejected', 'stale_reference', '${entity}_missing'],
            ['rejected', 'stale_reference', 'record_missing'],
          ],
        );
        expect(server.records, hasLength(count));
        expect(theirRecords(), before);
        expect([
          for (final m in server.movements)
            if (m.teamId == team) m,
        ], isEmpty);
      });
    }

    test('a push changes nothing of another team’s chart: a set of their records, a void of their order, an end of '
        'their alert and a sign-off of their note are stale references', () async {
      final before = theirRecords();
      final movements = server.movements.length;
      final changes = [
        change(
          entityEncounter,
          'set',
          'Demo: not ours to write',
          recordId: theirVisit,
          field: 'summary',
          baseVersion: 1,
        ),
        change(
          entityPatient,
          'set',
          'Demo: not ours to name',
          recordId: theirPatient,
          field: 'preferredName',
          baseVersion: 1,
        ),
        // A create whose parent is their note: the parent check reads it in the team.
        change(entitySignoff, 'create', {
          'noteId': theirNote,
          'act': 'complete',
          'contentHash': noteContentHash(
            noteId: theirNote,
            encounterId: theirVisit,
            patientId: theirPatient,
            summary: null,
            definition: NoteTypeDef.fromJson(server.noteTypes[(testNote.key, testNote.version)]!),
            answers: const {'care.plan': 'Demo: water and socks'},
          ),
          'claimedCredential': null,
          'statementVersion': 'complete-2026-11',
        }),
        // A void of their order: it would give their stock back.
        change(entityOrder, 'set', {'reason': 'Demo: not ours to void'}, recordId: theirOrder, field: 'voided'),
        change(entityPatientAlert, 'set', {'reason': 'Demo: not ours to end'}, recordId: theirAlert, field: 'ended'),
      ];
      final answers = results(await push(alex, 'dev-alex', changes));
      expect(
        [
          for (final r in answers) [r['status'], r['reason'], (r['details'] as Map?)?['problem']],
        ],
        [
          ['rejected', 'stale_reference', 'record_missing'],
          ['rejected', 'stale_reference', 'record_missing'],
          ['rejected', 'stale_reference', 'encounter_note_missing'],
          ['rejected', 'stale_reference', 'record_missing'],
          ['rejected', 'stale_reference', 'record_missing'],
        ],
      );
      expect(theirRecords(), before);
      expect(server.movements, hasLength(movements));
    });

    test('the records read fetches none of another team’s records: each is missing, and nothing is logged', () async {
      final logged = server.serverAudit.length;
      final refs = [
        {'entity': entityPatient, 'id': theirPatient},
        {'entity': entityEncounter, 'id': theirVisit},
        {'entity': entityNote, 'id': theirNote},
        {'entity': entityOrder, 'id': theirOrder},
        {'entity': entityPatientAlert, 'id': theirAlert},
      ];
      final read =
          (await server.handle(alex, team, 'POST', '/v1/sync/records', {'records': refs}))! as Map<String, Object?>;
      expect([read['records'], read['missing']], [isEmpty, refs]);
      expect(server.serverAudit, hasLength(logged));
    });
  });

  test('a card conflict tells every member who manages the team’s people, naming the valid card', () async {
    server.permissions[admin] = {...FakeSyncServer.healthcareStaff, 'team.manage_users'};
    const gone = 'ad000000-0000-4000-8000-0000000000ae';
    server.permissions[gone] = {...FakeSyncServer.healthcareStaff, 'team.manage_users'};
    server.removedUsers.add(gone);
    final p = server.seedPatient();
    final card = {'patientId': p, 'replacesLinkId': null, 'reason': 'first_card'};
    final older = server.seed(entityIdLink, {...card, 'token': 'HHHHHHHHHHHHHHHHHHHHHH'}, by: alex);
    final newer = server.seed(
      entityIdLink,
      {...card, 'token': 'JJJJJJJJJJJJJJJJJJJJJJ'},
      by: blair,
      at: now.add(const Duration(minutes: 1)),
    );
    expect(
      [for (final n in server.notices) (n.userId, n.kind, n.recordId)],
      [(alex, 'id_link_superseded', older), (blair, 'id_link_kept', newer), (admin, 'id_link_conflict', newer)],
    );
    expect((await as(admin).listNotices()).single.kind, 'id_link_conflict');
  });

  test('“keep theirs” on a draft tells its author when the kept value was someone else’s', () async {
    final encounter = server.seed(entityEncounter, {'kind': 'medical'}, by: alex);
    server.serverEdit(encounter, 'location', const {'lat': 42.33, 'lng': -83.05}, by: blair);
    await register(casey, 'dev-casey');
    await register(alex, 'dev-alex');
    Future<List<String>> choose(String user, String device) async {
      final mine = change(
        entityEncounter,
        'set',
        const {'lat': 42.34, 'lng': -83.04},
        recordId: encounter,
        field: 'location',
        baseVersion: 1,
      );
      final keep = change(
        entityEncounter,
        'set',
        const {'lat': 42.34, 'lng': -83.04},
        recordId: encounter,
        field: 'location',
        baseVersion: 2,
        more: {'conflictOf': mine['changeId'], 'resolution': 'keep_server'},
      );
      return [
        for (final r in results(await push(user, device, [mine, keep]))) r['status']! as String,
      ];
    }

    // The author keeping a teammate's value hears nothing; someone else keeping it tells the author.
    expect(await choose(alex, 'dev-alex'), ['conflict', 'accepted']);
    expect(server.notices, isEmpty);
    expect(await choose(casey, 'dev-casey'), ['conflict', 'accepted']);
    expect(
      [for (final n in server.notices) (n.userId, n.kind, n.entity, n.recordId)],
      [(alex, 'conflict_resolved', entityEncounter, encounter)],
    );
  });

  test('a push measured more than 5 minutes off stores none of its times as verified', () async {
    await register(alex, 'dev-alex');
    final off = change(entityPatient, 'create', consented({'preferredName': 'Demo Fen'}));
    final res = await push(alex, 'dev-alex', [off], clock: now.subtract(const Duration(minutes: 7)));
    expect((res['clock']! as Map<String, Object?>)['flagged'], isTrue);
    expect(results(res).single['status'], 'accepted');
    final right = change(entityPatient, 'create', consented({'preferredName': 'Demo Gale'}));
    await push(alex, 'dev-alex', [right]);
    expect(
      [server.records[off['recordId']]!.clockVerified, server.records[right['recordId']]!.clockVerified],
      [false, true],
    );
    final chart = await as(alex).getPatient(patientId: off['recordId']! as String);
    expect(chart.patient.attributes['clockVerified'], isFalse);
  });

  test('a held change is answered without details, the same on a retry', () async {
    server.permissions[casey] = FakeSyncServer.chw;
    await register(casey, 'dev-casey');
    final p = server.seedPatient();
    final problem = change(entityProblem, 'create', {'patientId': p, 'title': 'Cough', 'status': 'new'});
    final first = results(await push(casey, 'dev-casey', [problem])).single;
    expect(first, {
      'changeId': problem['changeId'],
      'status': 'rejected',
      'reason': 'permission',
      'message': 'rejected: permission',
      'quarantined': true,
      'hash': problem['valueHash'],
    });
    expect(results(await push(casey, 'dev-casey', [problem])).single, first);

    // What a held change waits on is the server's to know (its audit event), not the phone's.
    server.permissions[casey] = FakeSyncServer.healthcareStaff;
    final note = change(entityProblemNote, 'create', {'problemId': problem['recordId'], 'text': 'Better today.'});
    final waiting = results(await push(casey, 'dev-casey', [note])).single;
    expect([waiting['reason'], waiting.containsKey('details')], ['awaiting_review', isFalse]);
    expect(server.held[note['changeId']]!.waitsOn, problem['changeId']);
  });

  // The test server's decision helpers stand in for the portal's decide route (review.ts
  // decideQuarantine), which answers 409 already_decided to a second decision of an item, either way
  // (services/api/test/sync.test.ts holds it for a reject after an accept in 'a change the person may
  // no longer make goes to quarantine; an admin accepts it onto the chart'). Review finding B-4: an
  // accept after a reject applied the change.
  test('a held change rejected is decided: accepted or rejected again, it answers already_decided and applies '
      'nothing', () async {
    server.permissions[casey] = FakeSyncServer.chw;
    await register(casey, 'dev-casey');
    final p = server.seedPatient();
    final problem = change(entityProblem, 'create', {'patientId': p, 'title': 'Cough', 'status': 'new'});
    expect(results(await push(casey, 'dev-casey', [problem])).single['reason'], 'permission');
    final id = problem['changeId']! as String;
    server.rejectHeld(id);
    final told = server.notices.length;
    final decided = throwsA(isA<ApiException>().having((e) => (e.status, e.code), 'answer', (409, 'already_decided')));
    expect(() => server.acceptHeld(id), decided);
    expect(() => server.rejectHeld(id), decided);
    // Still held and rejected: nothing reached the chart, and nobody was told again.
    expect(server.records[problem['recordId']], isNull);
    expect([server.quarantine.containsKey(id), server.rejectedHeld.contains(id)], [true, true]);
    expect(server.receipts[id]?.status, isNot('accepted'));
    expect(server.notices, hasLength(told));
  });

  // The test server's own, as the decide route answers 404 for an item it does not hold: a test that
  // decides a change the test server never held, or one already on the chart, fails naming the change
  // (review finding B-4), where it failed on a null check.
  test('deciding a change the test server never held, or one already on the chart, fails naming it', () async {
    server.permissions[casey] = FakeSyncServer.chw;
    await register(casey, 'dev-casey');
    final p = server.seedPatient();
    final problem = change(entityProblem, 'create', {'patientId': p, 'title': 'Cough', 'status': 'new'});
    expect(results(await push(casey, 'dev-casey', [problem])).single['reason'], 'permission');
    final id = problem['changeId']! as String;
    final never = uuid();
    Matcher naming(String changeId, String what) =>
        throwsA(isA<StateError>().having((e) => e.message, 'message', allOf(contains(changeId), contains(what))));
    expect(() => server.acceptHeld(never), naming(never, 'holds no change'));
    expect(() => server.rejectHeld(never), naming(never, 'holds no change'));
    expect(server.acceptHeld(id)['status'], 'accepted');
    expect(() => server.acceptHeld(id), naming(id, 'already reached the chart'));
    expect(() => server.rejectHeld(id), naming(id, 'already reached the chart'));
    // The accept stands.
    expect(server.records[problem['recordId']], isNotNull);
    expect(server.receipts[id]!.status, 'accepted');
  });

  // A phone's own key, registered for its device, and a hand-over signed with it, as the phone sends one.
  Future<SimpleKeyPair> registerSigned(String user, String device) async {
    final keys = await Ed25519().newKeyPair();
    await server.handle(user, team, 'POST', '/v1/devices', {
      'deviceId': device,
      'platform': 'android',
      'appVersion': 'test',
      'publicKey': base64Url.encode((await keys.extractPublicKey()).bytes),
    });
    return keys;
  }

  Future<List<Map<String, Object?>>> handOver(
    String user,
    String device,
    SimpleKeyPair keys,
    List<Map<String, Object?>> changes,
  ) async {
    final payload = {'purpose': 'quarantine', 'deviceId': device, 'changes': changes};
    final signature = await Ed25519().sign(utf8.encode(canonicalJson(payload)), keyPair: keys);
    return results(
      await server.handle(user, team, 'POST', '/v1/devices/$device/quarantine', {
        'payload': payload,
        'signature': base64Url.encode(signature.bytes),
      }) as Map<String, Object?>,
    );
  }

  /// An order of the team's gauze at [encounterId], as a phone makes one.
  Map<String, Object?> gauzeAt(Map<String, String> presets, String encounterId) => {
    'encounterId': encounterId,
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
  };

  /// [c] under another value, as a fault hands it over (PL-36).
  Map<String, Object?> under(Map<String, Object?> c, Object? value) => {
    ...c,
    'value': value,
    'valueHash': valueHash(value),
  };

  // services/api/test/sync.test.ts holds the same case (review finding F1). A change taken at push,
  // whose answer never reached the phone before its person was removed, was held again by the
  // hand-over: its accept answers already_applied (review finding N-1), so the one decision left was a
  // reject, which told its sender a change the chart holds wasn't applied. The hand-over answers it
  // recorded now, under its receipt's hash, and holds nothing; another value under its ID, and a
  // change whose push was refused or in conflict, are held as before. Not mirrored: the cap and the
  // `sync.quarantined` event, which the test server keeps none of.
  test('a hand-over of a change the chart already holds as sent is answered recorded and holds nothing', () async {
    final keys = await registerSigned(alex, 'dev-alex');
    final second = await registerSigned(alex, 'dev-alex-2');
    final presets = givePlatformPresets(server, team);
    Future<void> taken(Map<String, Object?> c) async => expect(
      [
        for (final r in results(await push(alex, 'dev-alex', [c]))) r['status'],
      ],
      ['accepted'],
      reason: '$c',
    );
    final asSent = <Map<String, Object?>>[];
    final held = <Map<String, Object?>>[];
    for (final same in [true, false]) {
      final patient = server.seedPatient(preferredName: 'Demo Linden');
      final visit = server.seed(entityEncounter, {'kind': 'medical', 'patientId': patient}, by: alex);
      final order = gauzeAt(presets, visit);
      final ordered = change(entityOrder, 'create', order);
      await taken(ordered);
      final alert = change(entityPatientAlert, 'create', {
        'patientId': patient,
        'kind': 'safety',
        'text': 'Demo: ask before any exam',
        'sensitive': false,
      });
      await taken(alert);
      final ended = change(
        entityPatientAlert,
        'set',
        {'reason': 'Demo: moved indoors last week'},
        recordId: alert['recordId']! as String,
        field: 'ended',
      );
      await taken(ended);
      final flag = {
        'patientId': patient,
        'flagId': presets['flag.high'],
        'action': 'set',
        'reason': 'Demo: seen unwell twice',
      };
      final flagged = change(entityFlagChange, 'create', flag);
      await taken(flagged);
      const answers = {'care.plan': 'Demo: dressing changed'};
      final note = server.seed(entityNote, {
        'encounterId': visit,
        'noteTypeKey': testNote.key,
        'noteTypeVersion': testNote.version,
        'data': answers,
      }, by: alex);
      String hashOf(Map<String, Object?> answers) => noteContentHash(
        noteId: note,
        encounterId: visit,
        patientId: patient,
        summary: null,
        definition: NoteTypeDef.fromJson(server.noteTypes[(testNote.key, testNote.version)]!),
        answers: answers,
      );
      final complete = {
        'noteId': note,
        'act': 'complete',
        'contentHash': hashOf(answers),
        'claimedCredential': null,
        'statementVersion': 'complete-2026-11',
      };
      final completed = change(entitySignoff, 'create', complete);
      await taken(completed);
      if (same) {
        asSent.addAll([ordered, ended, flagged, completed]);
      } else {
        held.addAll([
          under(ordered, {...order, 'quantity': 2}),
          under(ended, {'reason': 'Demo: another reason'}),
          under(flagged, {...flag, 'reason': 'Demo: another reason'}),
          under(completed, {
            ...complete,
            'contentHash': hashOf({'care.plan': 'Demo: another plan'}),
          }),
        ]);
      }
    }
    // Refused at push, its answer lost as well: held as before.
    final refused = change(entityNote, 'create', {
      'encounterId': uuid(),
      'noteTypeKey': testNote.key,
      'noteTypeVersion': testNote.version,
    });
    expect(
      [
        for (final r in results(await push(alex, 'dev-alex', [refused]))) r['status'],
      ],
      ['rejected'],
    );
    held.add(refused);
    // In conflict at push, over a teammate's answer in their draft, its answer lost as well: held as
    // before.
    final draft = server.seed(entityNote, {
      'encounterId': server.seed(entityEncounter, {
        'kind': 'medical',
        'patientId': server.seedPatient(preferredName: 'Demo Linden'),
      }, by: blair),
      'noteTypeKey': testNote.key,
      'noteTypeVersion': testNote.version,
      'data': {'care.plan': 'Demo: dressing changed'},
    }, by: blair);
    final conflicted = change(entityNote, 'set', 'Demo: another plan', recordId: draft, field: 'data.care.plan');
    expect(
      [
        for (final r in results(await push(alex, 'dev-alex', [conflicted]))) r['status'],
      ],
      ['conflict'],
    );
    held.add(conflicted);
    server.removedUsers.add(alex);
    final [reviews, notices] = [server.reviews.length, server.notices.length];

    expect(await handOver(alex, 'dev-alex', keys, [...asSent, ...held]), [
      for (final c in asSent) {'changeId': c['changeId'], 'status': 'recorded', 'hash': c['valueHash']},
      for (final c in held) {'changeId': c['changeId'], 'status': 'quarantined', 'hash': c['valueHash']},
    ]);
    // Each recorded answer names the hash its receipt holds, the push's, left as the push stored it.
    expect(
      [
        for (final c in asSent) [server.receipts[c['changeId']]!.status, server.receipts[c['changeId']]!.hash],
      ],
      [
        for (final c in asSent) ['accepted', c['valueHash']],
      ],
    );
    // Only those are held, and nothing else is written.
    expect(
      [
        for (final c in [...asSent, ...held])
          if (server.quarantine.containsKey(c['changeId'])) c['changeId'],
      ],
      [for (final c in held) c['changeId']],
    );
    expect([server.reviews.length, server.notices.length], [reviews, notices]);

    // Only this phone's own change, and this very one: another phone's hand-over under its ID, the
    // person's own or a teammate's, or this phone's of another record, is held as before.
    final blairs = await registerSigned(blair, 'dev-blair');
    server.removedUsers.add(blair);
    for (final (user, device, keyPair, c) in [
      (alex, 'dev-alex-2', second, asSent[0]),
      (blair, 'dev-blair', blairs, asSent[1]),
      (alex, 'dev-alex', keys, {...asSent[2], 'recordId': uuid()}),
    ]) {
      expect(await handOver(user, device, keyPair, [c]), [
        {'changeId': c['changeId'], 'status': 'quarantined', 'hash': c['valueHash']},
      ], reason: '${c['entity']}');
    }
  });

  // services/api/test/sync.test.ts holds the same case (review finding N-1). A change taken at push,
  // whose answer never reached the phone before its person was removed, handed over under another
  // value than it was taken with (PL-36's fault; under the value it was taken with, the hand-over
  // answers it recorded, review finding F1): the decide route answers its accept 409 already_applied,
  // writes nothing and leaves it held (review.ts decideQuarantine, PL-36's marker). acceptHeld opened
  // a review against the change's own write and put that value's hash on its receipt. Its reject
  // tells its sender what a reject tells of the value they sent, which wasn't applied.
  test('a change handed over under another value than the chart holds: an accept answers already_applied and '
      'writes nothing, and an order’s reject tells its sender it wasn’t applied', () async {
    final keys = await registerSigned(alex, 'dev-alex');
    final presets = givePlatformPresets(server, team);
    final patient = server.seedPatient(usualArea: 'Demo: Elm Street underpass');
    final visit = server.seed(entityEncounter, {'kind': 'medical', 'patientId': patient}, by: alex);
    final area = change(
      entityPatient,
      'set',
      'Demo: Oak Street lot',
      recordId: patient,
      field: 'usualArea',
      baseVersion: 1,
    );
    final order = gauzeAt(presets, visit);
    final ordered = change(entityOrder, 'create', order);
    expect(
      [
        for (final r in results(await push(alex, 'dev-alex', [area, ordered]))) r['status'],
      ],
      ['accepted', 'accepted'],
    );
    List<Object?> charted() {
      final f = server.records[patient]!.fields['usualArea']!;
      return [f.value, f.version, f.changeId, jsonEncode(server.records[ordered['recordId']]!.attributes)];
    }

    final before = charted();
    server.removedUsers.add(alex);

    // The phone never heard, and hands each over under another value, as a fault would.
    final others = [
      under(area, 'Demo: south lot'),
      under(ordered, {...order, 'quantity': 2}),
    ];
    expect(await handOver(alex, 'dev-alex', keys, others), [
      for (final c in others) {'changeId': c['changeId'], 'status': 'quarantined', 'hash': c['valueHash']},
    ]);
    final applied = throwsA(
      isA<ApiException>().having((e) => (e.status, e.code, e.message), 'answer', (
        409,
        'already_applied',
        'This change already reached the chart.',
      )),
    );
    final pushed = {
      for (final c in [area, ordered]) c['changeId']: c['valueHash'],
    };
    for (final c in others) {
      final id = c['changeId']! as String;
      expect(() => server.acceptHeld(id, by: admin), applied);
      // Still held, and not decided; its receipt is the push's.
      expect([server.quarantine.containsKey(id), server.rejectedHeld.contains(id)], [true, false], reason: id);
      expect([server.receipts[id]!.status, server.receipts[id]!.hash], ['accepted', pushed[id]], reason: id);
      server.rejectHeld(id);
    }
    // Nothing reached the chart a second time, no review was opened, and the order's reject told
    // its sender the value they sent wasn't applied, naming it and its patient.
    expect(charted(), before);
    expect(server.reviews, isEmpty);
    expect(
      [
        for (final n in server.notices)
          if (n.userId == alex) [n.kind, n.entity, n.recordId, n.patientId],
      ],
      [
        ['order_not_applied', entityOrder, ordered['recordId'], patient],
      ],
    );
  });

  // services/api/test/sync.test.ts holds the same case, and sync-orders.test.ts and
  // sync-patient-alerts.test.ts (as the phase 6 groups below do) the same for an order and an alert.
  test('a change naming its sender’s own create a reviewer rejected is refused stale_reference, not held', () async {
    await register(dana, 'dev-dana');
    server.permissions[dana] = const {'patients.view', 'billing.view_codes'};
    final intake = change(entityPatient, 'create', consented({'preferredName': 'Demo Quill'}));
    expect(
      results(await push(dana, 'dev-dana', [intake])).single,
      allOf(containsPair('reason', 'permission'), containsPair('quarantined', true)),
    );
    server.permissions.remove(dana);
    Map<String, Object?> visitNaming(String patientId) =>
        change(entityEncounter, 'create', {'kind': 'medical', 'patientId': patientId});
    // While it waits, a visit naming the patient waits with it, named in capitals too.
    final waiting = visitNaming((intake['recordId']! as String).toUpperCase());
    expect(
      results(await push(dana, 'dev-dana', [waiting])).single,
      allOf(containsPair('reason', 'awaiting_review'), containsPair('quarantined', true)),
    );
    server.rejectHeld(intake['changeId']! as String);
    final visit = visitNaming(intake['recordId']! as String);
    final answer = results(await push(dana, 'dev-dana', [visit])).single;
    expect(answer, {
      'changeId': visit['changeId'],
      'status': 'rejected',
      'reason': 'stale_reference',
      'message': answer['message'],
      'details': {'problem': 'patient_missing'},
    });
    expect(server.records[visit['recordId']], isNull);
    expect(server.quarantine.containsKey(visit['changeId']), isFalse);
  });

  test('a change ID someone else holds is refused as reused and never stored; a handed-over one stays held', () async {
    await register(alex, 'dev-alex');
    await register(alex, 'dev-alex-2');
    await register(blair, 'dev-blair');
    final p = server.seedPatient(usualArea: 'Demo: Elm Street underpass');
    final mine = change(entityPatient, 'set', 'Demo: Oak Street lot', recordId: p, field: 'usualArea', baseVersion: 1);
    final first = results(await push(alex, 'dev-alex', [mine])).single;
    expect(first['status'], 'accepted');
    for (final (user, device) in [(blair, 'dev-blair'), (alex, 'dev-alex-2')]) {
      expect(results(await push(user, device, [mine])).single, {
        'changeId': mine['changeId'],
        'status': 'rejected',
        'reason': 'validation',
        'message': reusedMessage,
        'details': {'problem': 'change_id_reused'},
      });
    }
    expect(results(await push(alex, 'dev-alex', [mine])).single, first);

    // Blair's change handed over after a removal, as the hand-over leaves it: no receipt, held.
    final handed = change(entityPatient, 'set', 'Demo: south lot', recordId: p, field: 'usualArea', baseVersion: 2);
    server.quarantine[handed['changeId']! as String] = handed;
    server.held[handed['changeId']! as String] = (
      userId: blair,
      deviceId: 'dev-blair',
      reason: 'access_removed',
      waitsOn: null,
    );
    expect(results(await push(alex, 'dev-alex', [handed])).single['details'], {'problem': 'change_id_reused'});
    final again = results(await push(blair, 'dev-blair', [handed])).single;
    expect(
      [again['reason'], again['details'], again['quarantined'], again['hash']],
      [
        'permission',
        {'problem': 'held_for_review', 'decision': 'pending'},
        true,
        handed['valueHash'],
      ],
    );
    expect(server.records[p]!.fields['usualArea']!.value, 'Demo: Oak Street lot');
    expect(server.receipts.containsKey(handed['changeId']), isFalse);
    // Rejected by a Program Admin, it still stays held, and says so ('a held change its phone pushes
    // normally once the person is back stays held for review', services/api/test/sync.test.ts).
    server.rejectHeld(handed['changeId']! as String);
    expect(results(await push(blair, 'dev-blair', [handed])).single['details'], {
      'problem': 'held_for_review',
      'decision': 'rejected',
    });
    expect(server.records[p]!.fields['usualArea']!.value, 'Demo: Oak Street lot');
  });

  // services/api/test/sync.test.ts holds the same cases (review finding SA-3): 'a receipt answers only
  // its own change: …' and 'a change held for review answers only itself: …'.
  test('a receipt or a held change answers only its own change: the same value for another record, field, op or '
      'entity under its ID is refused', () async {
    await register(alex, 'dev-alex');
    final a = change(entityEncounter, 'create', {'kind': 'medical'});
    final b = change(entityEncounter, 'create', {'kind': 'medical'});
    expect(
      [
        for (final r in results(await push(alex, 'dev-alex', [a, b]))) r['status'],
      ],
      ['accepted', 'accepted'],
    );
    const value = 'Demo: seen at the shelter door';
    final aId = a['recordId']! as String, bId = b['recordId']! as String;
    final onA = change(entityEncounter, 'set', value, recordId: aId, field: 'summary', baseVersion: 1);
    final answer = results(await push(alex, 'dev-alex', [onA])).single;
    expect([answer['status'], answer['hash']], ['accepted', onA['valueHash']]);
    Map<String, Object?> under(Map<String, Object?> c, Object? id) => {...c, 'changeId': id};
    Map<String, Object?> reused(Object? id) => {
      'changeId': id,
      'status': 'rejected',
      'reason': 'validation',
      'message': reusedMessage,
      'details': {'problem': 'change_id_reused'},
    };
    // Each names something other than onA in one place only.
    final elsewhere = {
      'entity': change(entityPatient, 'set', value, recordId: aId, field: 'summary', baseVersion: 1),
      'record': change(entityEncounter, 'set', value, recordId: bId, field: 'summary', baseVersion: 1),
      'op': change(entityEncounter, 'create', value, recordId: aId, field: 'summary', baseVersion: 1),
      'field': change(entityEncounter, 'set', value, recordId: aId, field: 'locationText', baseVersion: 1),
    };
    for (final MapEntry(key: differs, value: c) in elsewhere.entries) {
      expect(
        results(await push(alex, 'dev-alex', [under(c, onA['changeId'])])).single,
        reused(onA['changeId']),
        reason: 'another $differs',
      );
    }
    expect(
      [server.records[aId]!.fields['summary']?.value, server.records[aId]!.fields['locationText']?.value],
      [value, null],
    );
    expect(server.records[bId]!.fields['summary'], isNull);
    for (final again in [
      onA,
      {...onA, 'recordId': aId.toUpperCase()},
    ]) {
      expect(results(await push(alex, 'dev-alex', [again])).single, answer);
    }

    // A change handed over after a removal, as the hand-over leaves it: no receipt, held. Another
    // record's change of the same value under its ID, once its person is back, is no answer of it.
    final handed = change(entityEncounter, 'create', {'kind': 'medical'});
    server.quarantine[handed['changeId']! as String] = handed;
    server.held[handed['changeId']! as String] = (
      userId: alex,
      deviceId: 'dev-alex',
      reason: 'access_removed',
      waitsOn: null,
    );
    final other = under(change(entityEncounter, 'create', {'kind': 'medical'}), handed['changeId']);
    expect(results(await push(alex, 'dev-alex', [other])).single, reused(handed['changeId']));
    expect(results(await push(alex, 'dev-alex', [handed])).single['details'], {
      'problem': 'held_for_review',
      'decision': 'pending',
    });
    expect(server.records.containsKey(other['recordId']), isFalse);
  });

  test('a sync read needs each kind’s permission, hides sensitive problems, and is logged', () async {
    final p = server.seedPatient();
    final plain = server.seed(entityProblem, {'patientId': p, 'title': 'Cough', 'status': 'new'});
    final sensitive = server.seed(entityProblem, {
      'patientId': p,
      'title': 'Low mood',
      'status': 'ongoing',
      'code': {'system': 'icd10cm', 'code': 'F32.9'},
    });
    final note = server.seed(entityProblemNote, {'problemId': sensitive, 'text': 'Demo: talked it through.'});
    final encounter = server.seed(entityEncounter, {'kind': 'medical', 'patientId': p});
    final refs = [
      for (final (entity, id) in [
        (entityPatient, p),
        (entityProblem, plain),
        (entityProblem, sensitive),
        (entityProblemNote, note),
        (entityEncounter, encounter),
        (entityPatient, uuid()),
        (entityProblem, p),
      ])
        RecordRef(entity: RecordEntity.fromJson(entity), id: id),
    ];
    server.permissions[alex] = FakeSyncServer.healthcareStaff.difference({'patients.view_sensitive'});
    final got = await as(alex).fetchRecords(body: FetchRecords(records: refs));
    expect(got.records.map((r) => r.id), [p, plain, encounter]);
    expect(got.missing.map((r) => r.id), [sensitive, note, refs[5].id, p]);
    expect(
      [
        for (final a in server.serverAudit) [a['action'], a['entityId'], a['patientId'], a['details']],
      ],
      [
        [
          'patient.viewed',
          p,
          p,
          {'source': 'sync'},
        ],
        [
          'patient.viewed',
          plain,
          p,
          {'source': 'sync'},
        ],
        [
          'encounter.viewed',
          encounter,
          p,
          {'source': 'sync'},
        ],
      ],
    );

    server.permissions[alex] = FakeSyncServer.healthcareStaff;
    expect((await as(alex).fetchRecords(body: FetchRecords(records: refs.sublist(2, 4)))).records, hasLength(2));
    // A community health worker reads patient records, never problems or encounters.
    server.permissions[casey] = FakeSyncServer.chw;
    for (final ref in [refs[1], refs[4]]) {
      await expectLater(
        as(casey).fetchRecords(body: FetchRecords(records: [refs[0], ref])),
        throwsA(isA<ApiException>().having((e) => e.status, 'status', 403)),
      );
    }
  });

  // services/api/test/problems-sync.test.ts, 'a note on a problem names the problem’s patient in its
  // snapshot' (lifecycle 8.4, review finding LRA-1).
  test('a note on a problem names the problem’s patient in its snapshot', () async {
    final p = server.seedPatient();
    final problem = server.seed(entityProblem, {'patientId': p, 'title': 'Cough', 'status': 'new'});
    final note = server.seed(entityProblemNote, {'problemId': problem, 'text': 'Demo: dressing changed.'});
    final got = await as(alex).fetchRecords(
      body: FetchRecords(
        records: [RecordRef(entity: RecordEntity.problemNote, id: note)],
      ),
    );
    expect(got.records.single.attributes, {
      'problemId': problem,
      'text': 'Demo: dressing changed.',
      'encounterId': null,
      'writtenAt': now.toIso8601String(),
      'patientId': p,
    });
  });

  // Phase 4, lifecycle 4.9 rules 1 to 6 and 13. Each case has the name of the API test that holds
  // the same rule (services/api/test/sync-encounters.test.ts; rule 13's is
  // db/test/encounter-lifecycle.test.ts) and expects what that test expects of the API.
  group('phase 4: the encounter and its notes', () {
    setUp(() async {
      for (final user in [alex, blair, casey, dana]) {
        await register(user, 'dev-$user');
      }
    });

    Future<List<Map<String, Object?>>> send(String user, List<Map<String, Object?>> changes) async =>
        results(await push(user, 'dev-$user', changes));

    Map<String, Object?> setOn(
      String entity,
      String recordId,
      String field,
      Object? value,
      int baseVersion, {
      Map<String, Object?> more = const {},
    }) => change(entity, 'set', value, recordId: recordId, field: field, baseVersion: baseVersion, more: more);

    String visitOf({String? patientId, String kind = 'medical', String by = alex}) =>
        server.seed(entityEncounter, {'kind': kind, 'patientId': ?patientId}, by: by);

    Map<String, Object?> noteValue(String encounterId, TestNoteType type, [Map<String, Object?>? data]) => {
      'encounterId': encounterId,
      'noteTypeKey': type.key,
      'noteTypeVersion': type.version,
      'data': ?data,
    };

    String noteOn(String encounterId, {TestNoteType type = testNote, String by = alex}) =>
        server.seed(entityNote, noteValue(encounterId, type, const {'care.plan': 'Demo: rest and fluids'}), by: by);

    Map<String, Object?> taken(Map<String, Object?> c, int serverVersion) => {
      'changeId': c['changeId'],
      'status': 'accepted',
      'serverVersion': serverVersion,
      'hash': c['valueHash'],
    };

    /// Kept in history, not applied: the field as the record holds it, and why.
    Map<String, Object?> kept(Map<String, Object?> c, Object? value, int version, String problem) => {
      ...taken(c, version),
      'server': allOf(containsPair('value', value), containsPair('version', version)),
      'details': {'outcome': 'history_only', 'problem': problem},
    };

    Matcher refused(String problem) => allOf(
      containsPair('status', 'rejected'),
      containsPair('reason', 'validation'),
      containsPair('details', {'problem': problem}),
    );

    /// Refused, with exactly these details.
    Matcher refusedWith(Map<String, Object?> details) => allOf(
      containsPair('status', 'rejected'),
      containsPair('reason', 'validation'),
      containsPair('details', details),
    );

    /// Held for a Program Admin (lifecycle 4.2): the phone may let go of it, and is told nothing more.
    Map<String, Object?> heldOnly(Map<String, Object?> c) => {
      'changeId': c['changeId'],
      'status': 'rejected',
      'reason': 'permission',
      'message': 'rejected: permission',
      'quarantined': true,
      'hash': c['valueHash'],
    };

    Matcher refusedAt(String path) => allOf(
      containsPair('status', 'rejected'),
      containsPair('reason', 'validation'),
      containsPair('details', {
        'problems': [containsPair('path', path)],
      }),
    );

    List<String> told(String recordId) => [
      for (final n in server.notices)
        if (n.recordId == recordId) '${n.userId} ${n.kind}',
    ]..sort();

    /// Notices on a note, in the order made: who, what kind, and on which entity.
    List<String> noticesOn(String noteId) => [
      for (final n in server.notices)
        if (n.recordId == noteId) '${n.userId} ${n.kind} ${n.entity}',
    ];

    List<(String, Object?, String)> historyOf(String recordId, String field) => [
      for (final h in server.history)
        if (h['recordId'] == recordId && h['field'] == field) (h['kind']! as String, h['value'], '${h['version']}'),
    ];

    Future<RecordSnapshot> read(String entity, String id) async => (await as(alex).fetchRecords(
      body: FetchRecords(
        records: [RecordRef(entity: RecordEntity.fromJson(entity), id: id)],
      ),
    )).records.single;

    group('the encounter’s fields (lifecycle 4.3)', () {
      test('a create takes a place typed by hand; kind, place and summary are fields, and status is not', () async {
        final p = server.seedPatient();
        final create = change(entityEncounter, 'create', {
          'kind': 'non_medical',
          'patientId': p,
          'location': {'lat': 42.33, 'lng': -83.05},
          'locationText': 'Demo: by the river steps',
        });
        expect(await send(alex, [create]), [taken(create, 1)]);
        final id = create['recordId']! as String;
        expect(
          {for (final MapEntry(:key, :value) in server.records[id]!.fields.entries) key: value.version},
          {'patientId': 1, 'location': 1, 'locationText': 1, 'kind': 1},
        );
        expect(
          [
            for (final h in server.history)
              if (h['recordId'] == id && h['kind'] == 'created') h['field'],
          ]..sort(),
          ['kind', 'location', 'locationText', 'patientId'],
        );
        final snapshot = await read(entityEncounter, id);
        expect(snapshot.status, 'draft');
        expect(snapshot.attributes.keys.toList()..sort(), [
          'clockVerified',
          'hasFinishedNote',
          'startedAt',
          'startedDeviceTime',
        ]);
        expect(snapshot.attributes['hasFinishedNote'], isFalse);
        expect(snapshot.fields.keys.toList()..sort(), ['kind', 'location', 'locationText', 'patientId', 'summary']);
        expect([snapshot.fields['kind']!.value, snapshot.fields['kind']!.version], ['non_medical', 1]);
        expect(
          [snapshot.fields['locationText']!.value, snapshot.fields['locationText']!.version],
          ['Demo: by the river steps', 1],
        );
        expect([snapshot.fields['summary']!.value, snapshot.fields['summary']!.version], [null, 0]);
      });

      test(
        'summary and place are set by the draft rule: what was seen is replaced, what was not is a conflict',
        () async {
          final id = visitOf();
          final summary = setOn(entityEncounter, id, 'summary', 'Demo: cough for a week, no fever', 0);
          final place = setOn(entityEncounter, id, 'locationText', 'Demo: north parking lot', 1);
          expect(await send(alex, [summary, place]), [taken(summary, 1), taken(place, 2)]);
          final other = setOn(entityEncounter, id, 'summary', 'Demo: seen at the shelter door', 0);
          expect(await send(blair, [other]), [
            allOf(
              containsPair('status', 'conflict'),
              containsPair(
                'server',
                allOf(containsPair('value', 'Demo: cough for a week, no fever'), containsPair('version', 1)),
              ),
            ),
          ]);
          final cleared = setOn(entityEncounter, id, 'summary', null, 1);
          expect(await send(alex, [cleared]), [taken(cleared, 2)]);
          expect(server.records[id]!.fields['summary']!.value, isNull);
        },
      );

      // services/api/test/sync-answers-sent-back.test.ts, 'is held for review from a sender the sync
      // read withholds it from, whatever version it names', 'settles a choice … made on a conflict a
      // phone holds from before the hold' and 'is held, not kept in history, after a finished note'
      // (review findings PA-4, VS-1).
      test(
        'a Medical visit’s summary from a sender the sync read withholds it from is held, whatever version it names',
        () async {
          // Casey charts with encounters.chart alone: the sync read leaves a Medical visit's summary out,
          // and a conflict he could never see into would never settle.
          server.permissions[casey] = {'encounters.chart'};
          final id = visitOf(by: casey);
          final caseysFirst = setOn(entityEncounter, id, 'summary', 'Demo: Casey first words', 0);
          expect(await send(casey, [caseysFirst]), [heldOnly(caseysFirst)]);
          final alexs = setOn(entityEncounter, id, 'summary', 'Demo: Alex Medical assessment', 0);
          expect(await send(alex, [alexs]), [taken(alexs, 1)]);
          final caseys = setOn(entityEncounter, id, 'summary', 'Demo: Casey again', 1);
          expect(await send(casey, [caseys]), [heldOnly(caseys)]);
          expect(await send(casey, [caseys]), [
            allOf(containsPair('status', 'rejected'), containsPair('quarantined', true)),
          ]);
          // A choice made on a conflict a phone holds from before the hold, at version 0: held too.
          for (final resolution in ['replace', 'keep_server']) {
            final choice = setOn(
              entityEncounter,
              id,
              'summary',
              'Demo: Casey again',
              0,
              more: {'conflictOf': uuid(), 'resolution': resolution},
            );
            expect(await send(casey, [choice]), [heldOnly(choice)], reason: resolution);
          }
          expect(server.records[id]!.fields['summary']!.value, 'Demo: Alex Medical assessment');
          // Blair, who may read it, is sent it.
          final blairs = setOn(entityEncounter, id, 'summary', 'Demo: Blair from an old copy', 0);
          expect(
            (await send(blair, [blairs])).single['server'],
            containsPair('value', 'Demo: Alex Medical assessment'),
          );
          // Held, not kept in history, once the visit holds a finished note.
          server.finishNote(noteOn(id));
          final late = setOn(entityEncounter, id, 'summary', 'Demo: Casey late words', 1);
          expect(await send(casey, [late]), [heldOnly(late)]);
          // On a Non-Medical visit it goes as it is.
          final outreach = visitOf(kind: 'non_medical', by: casey);
          final words = setOn(entityEncounter, outreach, 'summary', 'Demo: Alex outreach words', 0);
          await send(alex, [words]);
          final mine = setOn(entityEncounter, outreach, 'summary', 'Demo: Casey outreach', 0);
          expect((await send(casey, [mine])).single['server'], containsPair('value', 'Demo: Alex outreach words'));
        },
      );

      // services/api/test/sync-answers-sent-back.test.ts, 'by the sync read’s rules for the record
      // (VA-1)': A1, 'a first answer to a sender who may edit but not read the patient …', A3 and 'a
      // conflict on it is held for review …'.
      test('a value sent back follows the sync read’s rules for the record: nothing of what the sender may not read, and a conflict on it is held', () async {
        const nothing = {'value': null, 'version': 0, 'changedBy': null, 'changedAt': null};
        final p = server.seedPatient(preferredName: 'Demo Robin');
        // A1: kept both, then the sender's role reads no patient record; the retry carries nothing.
        final name = change(entityPatient, 'set', 'Demo Robbie', recordId: p, field: 'preferredName');
        final first = (await send(dana, [name])).single;
        expect(first['details'], containsPair('outcome', 'kept_both'));
        expect(first['server'], containsPair('value', 'Demo Robin'));
        server.permissions[dana] = {'encounters.chart'};
        final reads = server.serverAudit.length;
        expect((await send(dana, [name])).single['server'], nothing);
        expect(server.serverAudit.length, reads);
        // A first answer to a sender who may edit the patient but not read it.
        server.permissions[casey] = {'patients.edit'};
        final edit = change(entityPatient, 'set', 'Demo Robbie', recordId: p, field: 'preferredName');
        final edited = (await send(casey, [edit])).single;
        expect(edited['details'], containsPair('outcome', 'kept_both'));
        expect(edited['server'], nothing);
        // A3: a sensitive problem, to a sender without patients.view_sensitive.
        server.permissions[blair] = {'patients.view', 'encounters.chart'};
        final problem = server.seed(entityProblem, {
          'patientId': p,
          'title': 'Low mood',
          'status': 'ongoing',
          'code': {'system': 'icd10cm', 'code': 'F32.9'},
        });
        server.serverEdit(problem, 'status', const {'status': 'resolved', 'encounterId': null}, by: alex);
        Map<String, Object?> observed(String at) => change(
          entityProblem,
          'set',
          const {'status': 'ongoing', 'encounterId': null},
          recordId: problem,
          field: 'status',
          baseVersion: 0,
          more: {'deviceTime': at, 'correctedTime': at},
        );
        final older = observed('2000-01-01T00:00:00.000Z');
        final kept = (await send(blair, [older])).single;
        expect(kept['details'], containsPair('outcome', 'history_only'));
        expect(kept['server'], nothing);
        expect((await send(blair, [older])).single['server'], nothing);
        // A newer observation out of Resolved is a conflict: held for review from this sender…
        final newer = observed('2099-01-01T00:00:00.000Z');
        expect(await send(blair, [newer]), [heldOnly(newer)]);
        // …and the conflict it was from one who may read the problem.
        final alexs = observed('2099-01-01T00:00:00.000Z');
        expect((await send(alex, [alexs])).single, containsPair('status', 'conflict'));
      });

      test('a summary holds 1 to 4,000 characters and a place 1 to 200, with no space at either end', () async {
        final id = visitOf();
        for (final (field, value) in [
          ('summary', ''),
          ('summary', 'x' * 4001),
          ('summary', ' Demo: a space before'),
          ('summary', 'Demo: a line end after\n'),
          ('summary', 42),
          ('locationText', ''),
          ('locationText', 'y' * 201),
          ('locationText', 'Demo: a space after '),
          ('kind', 'telehealth'),
          ('kind', null),
        ]) {
          expect(await send(alex, [setOn(entityEncounter, id, field, value, 0)]), [refusedAt('')], reason: field);
        }
        final longest = setOn(entityEncounter, id, 'summary', 'Demo:${'é' * 3995}', 0);
        final widest = setOn(entityEncounter, id, 'locationText', 'Demo:${'y' * 195}', 1);
        expect(
          [
            for (final r in await send(alex, [longest, widest])) r['status'],
          ],
          ['accepted', 'accepted'],
        );
        for (final locationText in ['', 'y' * 201, ' Demo: padded']) {
          final create = change(entityEncounter, 'create', {'kind': 'medical', 'locationText': locationText});
          expect(await send(alex, [create]), [refusedAt('locationText')]);
        }
        final withSummary = change(entityEncounter, 'create', {'kind': 'medical', 'summary': 'Demo: early'});
        expect(await send(alex, [withSummary]), [containsPair('reason', 'validation')]);
      });

      test('status is no longer a field: the database works it out from the notes', () async {
        final id = visitOf();
        for (final value in ['completed', 'draft']) {
          expect(await send(alex, [setOn(entityEncounter, id, 'status', value, 1)]), [refused('unknown_field')]);
        }
        expect((await read(entityEncounter, id)).status, 'draft');
        expect(historyOf(id, 'status'), isEmpty);
      });

      test('kind goes to Medical from any version, and a move back is kept in history, not applied', () async {
        final id = visitOf(kind: 'non_medical');
        // Blair never saw the kind (version 0): the switch applies all the same, since it only goes one way.
        final medical = setOn(entityEncounter, id, 'kind', 'medical', 0);
        expect(await send(blair, [medical]), [taken(medical, 2)]);
        final back = setOn(entityEncounter, id, 'kind', 'non_medical', 2);
        final answered = await send(alex, [back]);
        expect(answered, [
          {
            ...taken(back, 2),
            'server': allOf(
              containsPair('value', 'medical'),
              containsPair('version', 2),
              containsPair('changedBy', blair),
            ),
            'details': {'outcome': 'history_only', 'problem': 'kind_cannot_go_back'},
          },
        ]);
        expect(
          [server.records[id]!.fields['kind']!.value, server.records[id]!.fields['kind']!.version],
          ['medical', 2],
        );
        expect(historyOf(id, 'kind'), [
          ('created', 'non_medical', '1'),
          ('set', 'medical', '2'),
          ('kept_both', 'non_medical', '2'),
        ]);
        // Sent twice, it answers the same.
        expect(await send(alex, [back]), answered);

        // Medical again changes nothing; a kind never conflicts, so there is nothing to resolve.
        final again = setOn(entityEncounter, id, 'kind', 'medical', 1);
        final resolved = setOn(entityEncounter, id, 'kind', 'medical', 2, more: {'resolution': 'replace'});
        expect(await send(alex, [again, resolved]), [taken(again, 2), refused('nothing_to_resolve')]);
        expect(historyOf(id, 'kind'), hasLength(3));
        expect(server.notices, isEmpty);
      });

      const late = {'outcome': 'history_only', 'problem': 'encounter_has_finished_note'};

      test(
        'once a note is finished, a change to the patient, place or summary is kept in history, and the sender is told',
        () async {
          final [first, second] = [server.seedPatient(), server.seedPatient()];
          final id = visitOf(patientId: first);
          server.finishNote(noteOn(id));
          final before = {for (final MapEntry(:key, :value) in server.records[id]!.fields.entries) key: value.value};
          final changes = [
            setOn(entityEncounter, id, 'summary', 'Demo: written after the note was done', 0),
            setOn(entityEncounter, id, 'locationText', 'Demo: south parking lot', 1),
            setOn(entityEncounter, id, 'location', const {'lat': 42.3, 'lng': -83.0}, 1),
            setOn(entityEncounter, id, 'patientId', second, 1),
            // The answer to a conflict, which saw the value it replaces, is kept all the same.
            setOn(entityEncounter, id, 'locationText', 'Demo: by the clinic van', 1, more: {'resolution': 'replace'}),
          ];
          const held = {'summary': null, 'locationText': null, 'location': null};
          final answered = await send(blair, changes);
          expect(answered, [
            for (final c in changes)
              {
                ...taken(c, c['field'] == 'summary' ? 0 : 1),
                'server': allOf(
                  containsPair('value', c['field'] == 'patientId' ? first : held[c['field']]),
                  containsPair('version', c['field'] == 'summary' ? 0 : 1),
                ),
                'details': late,
              },
          ]);
          expect({for (final MapEntry(:key, :value) in server.records[id]!.fields.entries) key: value.value}, before);
          expect(
            [
              for (final h in server.history)
                if (h['recordId'] == id && h['kind'] != 'created') [h['field'], h['value'], h['kind']],
            ],
            [
              for (final c in changes) [c['field'], c['value'], 'kept_both'],
            ],
          );
          // ...and so is whoever acts as the note's author (3.6; review finding REC-2).
          expect(told(id), [
            for (final _ in changes) '$alex late_change_kept',
            for (final _ in changes) '$blair late_change_kept',
          ]);
          expect(server.notices.every((n) => n.entity == entityEncounter), isTrue);

          // Sent twice, it answers the same, and nothing more is kept or told.
          expect(await send(blair, changes), answered);
          expect(told(id), hasLength(2 * changes.length));
        },
      );

      test('a late change to the envelope tells whoever acts as the author of each finished note, once each, never the sender twice', () async {
        final id = visitOf(patientId: server.seedPatient());
        // Two of Alex's notes, one of Casey's, and a draft of Blair's, which settles nothing.
        server.finishNote(noteOn(id));
        server.finishNote(noteOn(id));
        server.finishNote(noteOn(id, by: casey));
        noteOn(id, by: blair);
        final fromBlair = setOn(entityEncounter, id, 'summary', 'Demo: one more line', 0);
        final fromCasey = setOn(entityEncounter, id, 'summary', 'Demo: another line', 0);
        expect((await send(blair, [fromBlair])).single['details'], late);
        expect((await send(casey, [fromCasey])).single['details'], late);
        final notices = [
          for (final n in server.notices)
            if (n.recordId == id) n.userId,
        ];
        expect(notices.sublist(0, 3), unorderedEquals([alex, blair, casey]));
        expect(notices.sublist(3), unorderedEquals([alex, casey]));
      });

      test(
        'a signed visit keeps a late change too, and takes a new note: an encounter is never locked whole',
        () async {
          final p = server.seedPatient();
          final id = visitOf(patientId: p);
          server.finishNote(noteOn(id, type: testMedical), status: 'signed');
          expect((await read(entityEncounter, id)).status, 'signed');
          final summary = setOn(entityEncounter, id, 'summary', 'Demo: one more line', 0);
          expect(await send(alex, [summary]), [allOf(containsPair('serverVersion', 0), containsPair('details', late))]);
          expect(told(id), ['$alex late_change_kept']);
          // The note is the unit (4.4): a teammate's new note on the signed visit is taken, and the visit
          // is a draft again while it is.
          final note = change(entityNote, 'create', noteValue(id, testNote, const {'care.plan': 'Demo: later'}));
          expect(await send(blair, [note]), [taken(note, 1)]);
          expect((await read(entityEncounter, id)).status, 'draft');
        },
      );

      test(
        'while every note of the visit is a draft, the draft rule applies; another visit’s finished note is no lock',
        () async {
          final finished = visitOf();
          server.finishNote(noteOn(finished));
          final open = visitOf();
          noteOn(open);
          final summary = setOn(entityEncounter, open, 'summary', 'Demo: still writing', 0);
          expect(await send(alex, [summary]), [taken(summary, 1)]);
          expect(server.records[open]!.fields['summary']!.value, 'Demo: still writing');
          expect(told(open), isEmpty);
        },
      );

      test('the kind still goes to Medical after a finished note, and still never back', () async {
        final id = visitOf(kind: 'non_medical');
        server.finishNote(noteOn(id));
        final medical = setOn(entityEncounter, id, 'kind', 'medical', 1);
        final back = setOn(entityEncounter, id, 'kind', 'non_medical', 2);
        expect(await send(alex, [medical, back]), [
          taken(medical, 2),
          containsPair('details', {'outcome': 'history_only', 'problem': 'kind_cannot_go_back'}),
        ]);
        expect(server.records[id]!.fields['kind']!.value, 'medical');
        expect(told(id), isEmpty);
      });

      test(
        'a visit with no patient can be given one after a finished note; one with the same value is no change',
        () async {
          final p = server.seedPatient();
          final id = visitOf();
          server.finishNote(noteOn(id));
          // Blair never saw the blank (version 0): a blank holds nothing to overwrite.
          final named = setOn(entityEncounter, id, 'patientId', p, 0);
          final same = setOn(entityEncounter, id, 'locationText', null, 0);
          expect(await send(blair, [named, same]), [taken(named, 2), taken(same, 1)]);
          expect(server.records[id]!.fields['patientId']!.value, p);
          expect([for (final h in historyOf(id, 'patientId')) h.$1], ['created', 'filled_blank']);
          expect(told(id), isEmpty);
          // Named now, it is held like the rest of the envelope.
          final moved = setOn(entityEncounter, id, 'patientId', server.seedPatient(), 2);
          expect(await send(blair, [moved]), [
            allOf(containsPair('status', 'accepted'), containsPair('details', late)),
          ]);
          expect(server.records[id]!.fields['patientId']!.value, p);
        },
      );

      test(
        'a visit moves its patient’s last seen to when it started: later only, and never past the server’s clock',
        () async {
          // Read where the phone reads it: the team index, its version, and the match check (FAK-5).
          final earlier = DateTime.utc(2026, 10, 1, 10);
          final p = server.seedPatient(at: earlier);
          Future<Map<String, Object?>> index() async =>
              await server.handle(alex, team, 'POST', '/v1/patients/index', {'limit': 100}) as Map<String, Object?>;
          String? lastSeenOn(Map<String, Object?> body) => [
            for (final e in (body['entries']! as List<Object?>).cast<Map<String, Object?>>())
              if (e['patientId'] == p) e['lastSeenOn'] as String?,
          ].single;
          final held = await index();
          expect(lastSeenOn(held), '2026-10-01');
          Map<String, Object?> visit(String? patientId, Map<String, Object?> time) =>
              change(entityEncounter, 'create', {'kind': 'medical', 'patientId': ?patientId}, more: time);

          // Started later than it was last seen (clock-corrected time): moved to the start.
          final seen = visit(p, {'correctedTime': '2026-10-20T14:30:04.000Z'});
          // Started earlier: not moved back.
          final older = visit(p, {'correctedTime': '2026-10-15T09:00:00.000Z'});
          expect(
            [
              for (final r in await send(alex, [seen, older])) r['status'],
            ],
            ['accepted', 'accepted'],
          );
          expect(server.records[p]!.seenAt, DateTime.utc(2026, 10, 20, 14, 30, 4));
          // The index the phone holds is no longer current.
          final moved = await server.handle(alex, team, 'POST', '/v1/patients/index', {
            'have': held['version'],
            'limit': 100,
          }) as Map<String, Object?>;
          expect(moved['version'], isNot(held['version']));
          expect(lastSeenOn(moved), '2026-10-20');
          // Stamped after the server's clock: moved to the server's clock, never past it (review
          // finding REC-4). The visit happened, and a phone's wrong clock sets no future.
          final ahead = visit(p, {'deviceTime': '2026-10-23T09:00:00.000Z'});
          expect(
            [
              for (final r in await send(alex, [ahead])) r['status'],
            ],
            ['accepted'],
          );
          expect(server.records[p]!.seenAt, now);

          // A patient set that applies moves the new patient's last seen to the visit's start.
          final q = server.seedPatient(at: earlier);
          final unnamed = visit(null, {'correctedTime': '2026-10-19T12:00:00.000Z'});
          expect(
            [
              for (final r in await send(alex, [unnamed])) r['status'],
            ],
            ['accepted'],
          );
          server.finishNote(noteOn(unnamed['recordId']! as String));
          final named = setOn(entityEncounter, unnamed['recordId']! as String, 'patientId', q, 1);
          expect(
            [
              for (final r in await send(alex, [named])) r['status'],
            ],
            ['accepted'],
          );
          expect(server.records[q]!.seenAt, DateTime.utc(2026, 10, 19, 12));

          // One kept in history moves nothing.
          final r = server.seedPatient(at: earlier);
          final again = setOn(entityEncounter, unnamed['recordId']! as String, 'patientId', r, 2);
          expect((await send(alex, [again])).single['details'], late);
          expect(server.records[r]!.seenAt, earlier);
        },
      );

      test('a patient is never taken off a visit', () async {
        final p = server.seedPatient();
        final named = visitOf(patientId: p);
        final off = setOn(entityEncounter, named, 'patientId', null, 1);
        expect(await send(alex, [off]), [kept(off, p, 1, 'patient_cannot_be_removed')]);
        expect(server.records[named]!.fields['patientId']!.value, p);
        expect(told(named), isEmpty);
        // A move to another patient, before any note is finished, is the draft rule's.
        final moved = setOn(entityEncounter, named, 'patientId', server.seedPatient(), 1);
        expect(await send(alex, [moved]), [taken(moved, 2)]);
        // Nobody to take off: nothing changes.
        final nobody = visitOf();
        final none = setOn(entityEncounter, nobody, 'patientId', null, 1);
        expect(await send(alex, [none]), [taken(none, 1)]);
      });
    });

    group('the note’s create (lifecycle 4.4)', () {
      test('a version past the largest a change may name is refused by the schema, and the queue goes on', () async {
        final visit = visitOf();
        final past = change(entityNote, 'create', {...noteValue(visit, testNote), 'noteTypeVersion': 3000000000});
        final known = change(entityNote, 'create', noteValue(visit, testNote));
        final answers = await send(alex, [past, known]);
        expect(answers.first, refusedAt('noteTypeVersion'));
        expect(answers.last, taken(known, 1));
        // Sent again, it answers the same from its receipt, and the queue still moves.
        expect((await send(alex, [past])).single['status'], 'rejected');
      });

      test('names a key and version the team holds, or is refused unknown_note_type, and the queue goes on', () async {
        final id = visitOf(patientId: server.seedPatient());
        final unknown = [
          change(entityNote, 'create', noteValue(id, (key: 'demo_unknown', version: 1))),
          change(entityNote, 'create', noteValue(id, (key: testNote.key, version: 2))),
          // A note with no version is a phase 2 preview row: no new one is made.
          change(entityNote, 'create', {'encounterId': id, 'noteTypeKey': testNote.key}),
        ];
        final known = change(entityNote, 'create', noteValue(id, testNote));
        expect(await send(alex, [...unknown, known]), [
          for (final _ in unknown) refused('unknown_note_type'),
          taken(known, 1),
        ]);
        for (final c in unknown) {
          expect(server.records[c['recordId']], isNull);
        }
        expect(server.records[known['recordId']]!.medical, isFalse);
      });

      test(
        'a Medical note needs a visit that names a patient, ahead of the Medical gate; named, the same create is taken',
        () async {
          final p = server.seedPatient();
          final id = visitOf();
          final medical = change(entityNote, 'create', noteValue(id, testMedical, const {'vitals.pulse': 88}));
          final social = change(entityNote, 'create', noteValue(id, testNote));
          expect(await send(alex, [medical, social]), [refused('medical_note_needs_patient'), taken(social, 1)]);
          expect(server.records[medical['recordId']], isNull);

          // The worker names the patient; the store sends the note's create again as the fix of the refused one.
          final named = setOn(entityEncounter, id, 'patientId', p, 1);
          final again = change(
            entityNote,
            'create',
            medical['value'],
            recordId: medical['recordId']! as String,
            more: {'supersedes': medical['changeId']},
          );
          expect(await send(alex, [named, again]), [taken(named, 2), taken(again, 1)]);
          expect(server.records[medical['recordId']]!.medical, isTrue);
          expect(server.records[medical['recordId']]!.fields['data.vitals.pulse']!.value, 88);
          expect(server.receipts[medical['changeId']]!.resolved, isTrue);
        },
      );

      test('a Medical note makes its visit Medical, as a change of the visit’s kind', () async {
        final p = server.seedPatient();
        final visit = change(entityEncounter, 'create', {'kind': 'non_medical', 'patientId': p});
        final id = visit['recordId']! as String;
        final social = change(entityNote, 'create', noteValue(id, testNote));
        expect(await send(alex, [visit, social]), [taken(visit, 1), taken(social, 1)]);
        expect(
          [server.records[id]!.fields['kind']!.value, server.records[id]!.fields['kind']!.version],
          ['non_medical', 1],
        );

        final medical = change(entityNote, 'create', noteValue(id, testMedical));
        expect(await send(alex, [medical]), [taken(medical, 1)]);
        final kind = server.records[id]!.fields['kind']!;
        expect([kind.value, kind.version, kind.by, kind.changeId], ['medical', 2, alex, medical['changeId']]);
        expect(
          [
            for (final h in server.history)
              if (h['recordId'] == id && h['field'] == 'kind')
                [h['version'], h['value'], h['previous'], h['kind'], h['by'], h['changeId']],
          ],
          [
            [1, 'non_medical', null, 'created', alex, visit['changeId']],
            [2, 'medical', 'non_medical', 'set', alex, medical['changeId']],
          ],
        );

        // Medical already: another Medical note leaves the visit as it is.
        final more = change(entityNote, 'create', noteValue(id, testMedical));
        expect(await send(alex, [more]), [taken(more, 1)]);
        expect(server.records[id]!.fields['kind']!.version, 2);

        // A Medical note held by the gate makes nothing Medical (review finding FAK-4).
        final other = change(entityEncounter, 'create', {'kind': 'non_medical', 'patientId': p});
        expect(await send(alex, [other]), [taken(other, 1)]);
        final otherId = other['recordId']! as String;
        server.credentials[dana] = 'chw';
        final held = change(entityNote, 'create', noteValue(otherId, testMedical));
        expect(await send(dana, [held]), [heldOnly(held)]);
        final otherKind = server.records[otherId]!.fields['kind']!;
        expect([otherKind.value, otherKind.version], ['non_medical', 1]);
        expect(
          [
            for (final h in server.history)
              if (h['recordId'] == otherId && h['field'] == 'kind') h['kind'],
          ],
          ['created'],
        );
      });

      test('is taken whatever state the visit’s other notes are in', () async {
        final id = visitOf(patientId: server.seedPatient());
        server.finishNote(noteOn(id, type: testMedical));
        final later = change(entityNote, 'create', noteValue(id, testNote, const {'care.followup': 'Demo: Friday'}));
        expect(await send(blair, [later]), [taken(later, 1)]);
      });
    });

    group('a finished note, and its reopen (lifecycle 4.4)', () {
      late String patient;
      setUp(() => patient = server.seedPatient());

      /// A visit of the patient with one draft note of [type], by Alex.
      String noteBy({TestNoteType type = testNote}) => noteOn(visitOf(patientId: patient), type: type);
      Map<String, Object?> setNote(
        String note,
        String field,
        Object? value, [
        int baseVersion = 1,
        Map<String, Object?> more = const {},
      ]) => setOn(entityNote, note, field, value, baseVersion, more: more);

      test('a late change to a finished note is kept in history: the sender is told, and the author when it is someone else', () async {
        final note = noteBy(type: testMedical);
        server.finishNote(note);
        final theirs = [
          setNote(note, 'data.care.plan', 'Demo: written after it was done'),
          setNote(note, 'data.vitals.pulse', 90, 0),
        ];
        final own = setNote(note, 'data.care.plan', 'Demo: the author, late');
        final answered = [
          ...await send(blair, theirs),
          ...await send(alex, [own]),
        ];
        expect(answered, [
          kept(theirs[0], 'Demo: rest and fluids', 1, 'note_finished'),
          kept(theirs[1], null, 0, 'note_finished'),
          kept(own, 'Demo: rest and fluids', 1, 'note_finished'),
        ]);
        expect(server.records[note]!.fields['data.care.plan']!.value, 'Demo: rest and fluids');
        expect(server.records[note]!.fields.containsKey('data.vitals.pulse'), isFalse);
        expect(
          [
            for (final h in server.history)
              if (h['recordId'] == note && h['field'] == 'data.care.plan' && h['kind'] != 'created')
                [h['version'], h['value'], h['previous'], h['kind']],
          ],
          [
            [1, theirs[0]['value'], 'Demo: rest and fluids', 'kept_both'],
            [1, own['value'], 'Demo: rest and fluids', 'kept_both'],
          ],
        );
        // Each person once a change: the sender, and the acting author when the sender is someone else.
        expect(
          told(note),
          [
            for (final id in [blair, alex, blair, alex, alex]) '$id late_change_kept',
          ]..sort(),
        );
        expect(server.notices.every((n) => n.entity == entityNote), isTrue);

        // Sent twice, it answers the same, and nothing more is kept or told.
        expect([
          ...await send(blair, theirs),
          ...await send(alex, [own]),
        ], answered);
        expect(told(note), hasLength(5));
      });

      test('a signed note keeps a late change as a completed one does: record_locked is gone', () async {
        final note = noteBy(type: testMedical);
        server.finishNote(note, status: 'signed');
        final late = setNote(note, 'data.care.plan', 'Demo: after signing');
        expect(await send(alex, [late]), [kept(late, 'Demo: rest and fluids', 1, 'note_finished')]);
        expect(told(note), ['$alex late_change_kept']);
      });

      test('the person who acts as the author is the one told: the assignee, once a note is assigned', () async {
        final note = noteBy(type: testMedical);
        server.finishNote(note);
        server.records[note]!.assignedTo = blair;
        final late = setNote(note, 'data.care.plan', 'Demo: from Casey');
        final assignees = setNote(note, 'data.care.plan', 'Demo: from Blair');
        expect(
          [
            for (final r in await send(casey, [late])) r['details'],
          ],
          [
            {'outcome': 'history_only', 'problem': 'note_finished'},
          ],
        );
        expect(
          [
            for (final r in await send(blair, [assignees])) r['details'],
          ],
          [
            {'outcome': 'history_only', 'problem': 'note_finished'},
          ],
        );
        expect(
          told(note),
          [
            for (final id in [casey, blair, blair]) '$id late_change_kept',
          ]..sort(),
        );
      });

      test('a late change is kept before its answer is checked, and says nothing of whether it would count', () async {
        final note = noteBy();
        server.finishNote(note);
        final changes = [
          setNote(note, 'data.vitals.pulse', 'fast', 0),
          setNote(note, 'data.vitals.bp', 120, 0),
          setNote(note, 'data.more.detail', 'Demo: one more thing', 0),
        ];
        expect(await send(alex, changes), [for (final c in changes) kept(c, null, 0, 'note_finished')]);
        // Phase 2's open pattern still answers first, before the note is loaded.
        expect(await send(alex, [setNote(note, 'data.Vitals', 1, 0)]), [refused('unknown_field')]);
      });

      test(
        'a late change goes through the draft rule’s first steps: the same value, and the answer to a conflict',
        () async {
          final note = noteBy();
          server.finishNote(note);
          final same = setNote(note, 'data.care.plan', 'Demo: rest and fluids', 0);
          final keep = setNote(note, 'data.care.plan', 'Demo: theirs', 1, {'resolution': 'keep_server'});
          final replace = setNote(note, 'data.care.plan', 'Demo: theirs', 1, {'resolution': 'replace'});
          expect(await send(blair, [same, keep, replace]), [
            taken(same, 1),
            taken(keep, 1),
            kept(replace, 'Demo: rest and fluids', 1, 'note_finished'),
          ]);
          expect(server.records[note]!.fields['data.care.plan']!.value, 'Demo: rest and fluids');
          // The keep_server answer tells the author as phase 2's draft rule does; the kept value, both.
          expect(told(note), ['$alex conflict_resolved', '$alex late_change_kept', '$blair late_change_kept']..sort());
        },
      );

      test('a stale answer to a conflict on a finished note is kept in history, never asked again', () async {
        final note = noteBy();
        server.finishNote(note);
        // Blair kept the value he was shown, which is not the one the note holds now (NOT-10).
        final keep = setNote(note, 'data.care.plan', 'Demo: theirs', 0, {'resolution': 'keep_server'});
        expect(await send(blair, [keep]), [kept(keep, 'Demo: rest and fluids', 1, 'note_finished')]);
        expect(server.records[note]!.fields['data.care.plan']!.value, 'Demo: rest and fluids');
        expect(historyOf(note, 'data.care.plan').where((h) => h.$1 != 'created'), [('kept_both', 'Demo: theirs', '1')]);
      });

      test('a late change at a new path is kept however many answers the note holds', () async {
        final note = server.seed(
          entityNote,
          noteValue(visitOf(patientId: patient), testNote, {
            for (var i = 0; i < maxNoteFields; i++) 'rows.e${'$i'.padLeft(7, '0')}.n': i,
          }),
          by: alex,
        );
        server.finishNote(note);
        final late = setNote(note, 'data.care.plan', 'Demo: one more', 0);
        expect(await send(alex, [late]), [kept(late, null, 0, 'note_finished')]);
      });

      group('the reopen: a set of status to draft', () {
        Map<String, Object?> reopen(String note, [int baseVersion = 1, Map<String, Object?> more = const {}]) =>
            setNote(note, 'status', 'draft', baseVersion, more);
        String visitOfNote(String note) => server.records[note]!.attributes['encounterId']! as String;

        test('applies for the author of a Medical note that waits for a co-signer and was never signed', () async {
          final note = noteBy(type: testMedical);
          server.finishNote(note);
          expect((await read(entityEncounter, visitOfNote(note))).status, 'completed');

          // The phone holds the status at its own version: a reopen never conflicts.
          final back = reopen(note, 0);
          expect(await send(alex, [back]), [taken(back, 2)]);
          final n = server.records[note]!;
          expect(
            [n.fields['status']!.value, n.fields['status']!.version, n.completedAt, n.completedBy],
            ['draft', 2, null, null],
          );
          expect((await read(entityEncounter, visitOfNote(note))).status, 'draft');
          expect(
            [
              for (final h in server.history)
                if (h['recordId'] == note && h['field'] == 'status' && h['kind'] != 'created')
                  [h['version'], h['value'], h['previous'], h['kind']],
            ],
            [
              [2, 'draft', 'completed', 'set'],
            ],
          );
          expect(told(note), isEmpty);

          // Now a draft: a reopen from anyone changes nothing, and the draft rule is back.
          final again = reopen(note, 0);
          final edit = setNote(note, 'data.care.plan', 'Demo: one more look');
          expect(await send(blair, [again]), [taken(again, 2)]);
          expect(await send(alex, [edit]), [taken(edit, 2)]);
          expect(historyOf(note, 'status'), hasLength(2));
          // Sent twice, it answers the same.
          expect(await send(alex, [back]), [taken(back, 2)]);
        });

        test(
          'keeps the rest in history: a note ever signed, a completed Non-Medical note, and someone else’s reopen',
          () async {
            final signedNote = noteBy(type: testMedical);
            server.finishNote(signedNote, status: 'signed');
            // A student's correction leaves a co-signed note completed: it was signed once.
            final onceSigned = noteBy(type: testMedical);
            server.finishNote(onceSigned, everSigned: true);
            final nonMedical = noteBy();
            server.finishNote(nonMedical);
            final waiting = noteBy(type: testMedical);
            server.finishNote(waiting);

            final own = [reopen(signedNote), reopen(onceSigned), reopen(nonMedical)];
            final theirs = [reopen(signedNote), reopen(nonMedical), reopen(waiting)];
            final answered = [...await send(alex, own), ...await send(blair, theirs)];
            expect(answered, [
              kept(own[0], 'signed', 1, 'note_finished'),
              kept(own[1], 'completed', 1, 'note_finished'),
              kept(own[2], 'completed', 1, 'note_finished'),
              kept(theirs[0], 'signed', 1, 'note_finished'),
              kept(theirs[1], 'completed', 1, 'note_finished'),
              kept(theirs[2], 'completed', 1, 'not_author'),
            ]);
            for (final id in [signedNote, onceSigned, nonMedical, waiting]) {
              expect(server.records[id]!.fields['status']!.value, isNot('draft'));
              expect(historyOf(id, 'status'), contains(('kept_both', 'draft', '1')));
            }
            List<String> late(List<String> ids) => [for (final id in ids) '$id late_change_kept']..sort();
            expect(told(signedNote), late([alex, blair, alex]));
            expect(told(onceSigned), late([alex]));
            expect(told(nonMedical), late([alex, blair, alex]));
            // "Only the note’s author can do that. Nothing was changed.": to the sender alone.
            expect(told(waiting), ['$blair change_not_applied']);
            expect([...await send(alex, own), ...await send(blair, theirs)], answered);
          },
        );

        test('the acting author reopens: the assignee once a note is assigned, and no longer its writer', () async {
          final note = noteBy(type: testMedical);
          server.finishNote(note);
          server.records[note]!.assignedTo = blair;
          final writers = reopen(note);
          final assignees = reopen(note);
          expect(await send(alex, [writers]), [kept(writers, 'completed', 1, 'not_author')]);
          expect(await send(blair, [assignees]), [taken(assignees, 2)]);
          expect(server.records[note]!.fields['status']!.value, 'draft');
        });

        test(
          'a status of completed is kept in history: Complete is a sign-off, and nothing else finishes a note',
          () async {
            final draft = noteBy(type: testMedical);
            final done = noteBy();
            server.finishNote(done);
            final changes = [setNote(draft, 'status', 'completed'), setNote(done, 'status', 'completed')];
            expect(await send(alex, changes), [
              kept(changes[0], 'draft', 1, 'use_signoff'),
              kept(changes[1], 'completed', 1, 'use_signoff'),
            ]);
            expect(server.records[draft]!.fields['status']!.value, 'draft');
            expect(told(draft), isEmpty);
            expect(told(done), isEmpty);
          },
        );

        test('a status set never conflicts, so there is nothing to resolve', () async {
          final note = noteBy(type: testMedical);
          server.finishNote(note);
          final answers = [
            reopen(note, 1, {'resolution': 'replace'}),
            reopen(note, 1, {'resolution': 'keep_server'}),
          ];
          expect(await send(alex, answers), [refused('nothing_to_resolve'), refused('nothing_to_resolve')]);
          expect(server.records[note]!.fields['status']!.value, 'completed');
        });
      });
    });

    // Rule 12: services/api/test/sync-encounters.test.ts, 'the Medical gate (lifecycle 4.2)'. Alex
    // is an attending, Blair a student, Casey a community health worker, Dana holds no credential.
    group('the Medical gate (lifecycle 4.2)', () {
      late String patient;
      setUp(() {
        patient = server.seedPatient();
        server.credentials
          ..[blair] = 'student'
          ..[casey] = 'chw'
          ..[dana] = 'none';
      });

      test('a Medical note’s create needs a credential that charts Medical: held for review, never refused', () async {
        final id = visitOf(patientId: patient);
        for (final who in [casey, dana]) {
          final create = change(entityNote, 'create', noteValue(id, testMedical, const {'vitals.pulse': 88}));
          expect(await send(who, [create]), [heldOnly(create)]);
          expect(server.records[create['recordId']], isNull);
          expect(server.held[create['changeId']]!.reason, 'permission');
        }
        for (final who in [alex, blair]) {
          final create = change(entityNote, 'create', noteValue(id, testMedical, const {'vitals.pulse': 88}));
          expect(await send(who, [create]), [taken(create, 1)]);
          expect(server.records[create['recordId']]!.medical, isTrue);
        }
      });

      test('a Non-Medical note is not gated and is not Medical', () async {
        final id = visitOf(patientId: patient);
        final typed = change(entityNote, 'create', noteValue(id, testNote, const {'care.plan': 'Demo: rest'}));
        expect(await send(dana, [typed]), [taken(typed, 1)]);
        expect(server.records[typed['recordId']]!.medical, isFalse);
        final edit = setOn(entityNote, typed['recordId']! as String, 'data.care.plan', 'Demo: fluids', 1);
        expect(await send(dana, [edit]), [taken(edit, 2)]);
      });

      test(
        'a set of an answer or of the status of a Medical note is held for someone who cannot chart Medical',
        () async {
          final note = server.seed(
            entityNote,
            noteValue(visitOf(patientId: patient), testMedical, const {'vitals.pulse': 88}),
            by: alex,
          );
          for (final who in [casey, dana]) {
            final changes = [
              setOn(entityNote, note, 'data.vitals.pulse', 90, 1),
              setOn(entityNote, note, 'status', 'draft', 1),
              // The gate comes first: an answer the type refuses is held too, and checked when accepted.
              setOn(entityNote, note, 'data.vitals.pulse', 'fast', 1),
            ];
            expect(await send(who, changes), [
              heldOnly(changes[0]),
              // A reopen from someone who does not act as the author changes nothing, whatever their
              // credential: not_author answers before the gate (4.1; RD-8). The author's is held.
              taken(changes[1], 1),
              heldOnly(changes[2]),
            ]);
          }
          expect(server.records[note]!.fields['data.vitals.pulse']!.value, 88);
          final own = setOn(entityNote, note, 'data.vitals.pulse', 92, 1);
          final students = setOn(entityNote, note, 'data.care.plan', 'Demo: fluids', 0);
          expect(await send(alex, [own]), [taken(own, 2)]);
          expect(await send(blair, [students]), [taken(students, 1)]);
        },
      );

      test(
        'a credential lowered while the phone was offline holds its change; an admin’s accept lets it through',
        () async {
          server.credentials[dana] = 'np';
          final create = change(
            entityNote,
            'create',
            noteValue(visitOf(patientId: patient, by: dana), testMedical, const {'vitals.temp_c': 38.2}),
          );
          expect(await send(dana, [create]), [taken(create, 1)]);
          final note = create['recordId']! as String;
          // Made offline, before the credential went down; sent after.
          final late = setOn(entityNote, note, 'data.vitals.temp_c', 38.6, 1);
          server.changeCredential(dana, 'chw');
          expect(await send(dana, [late]), [heldOnly(late)]);
          expect(server.records[note]!.fields['data.vitals.temp_c']!.value, 38.2);

          expect(
            server.acceptHeld(late['changeId']! as String, by: admin),
            taken(late, 2)
              ..remove('changeId')
              ..remove('hash'),
          );
          expect(server.records[note]!.fields['data.vitals.temp_c']!.value, 38.6);
          final written = server.history.lastWhere((h) => h['recordId'] == note && h['field'] == 'data.vitals.temp_c');
          expect([written['version'], written['by'], written['approvedBy']], [2, dana, admin]);
        },
      );

      // services/api/test/sync-reads.test.ts, 'the Medical gate (lifecycle 4.2; 4.9 rule 12)'.
      test('holds every kind of change to a Medical note from a credential lowered offline; an addendum changes no note and is taken', () async {
        server.noteTypes[(testRedFlags.key, testRedFlags.version)] = redFlagsNoteType;
        server.credentials[dana] = 'attending';
        final visit = visitOf(patientId: patient, by: dana);
        String noteBy(TestNoteType type, Map<String, Object?> data) =>
            server.seed(entityNote, noteValue(visit, type, data), by: dana);
        server.finishNote(noteBy(testRedFlags, const {'flags.any': 'no'}), status: 'signed');
        final draft = noteBy(testMedical, const {'care.plan': 'Demo: fluids'});
        final completed = noteBy(testMedical, const {'care.plan': 'Demo: rest'});
        server.finishNote(completed);
        final signed = noteBy(testMedical, const {'care.plan': 'Demo: sleep'});
        server.finishNote(signed, status: 'signed');

        // Made offline, before the credential went down; sent after.
        final created = change(entityNote, 'create', noteValue(visit, testMedical));
        final answer = setOn(entityNote, draft, 'data.care.plan', 'Demo: fluids and rest', 1);
        final reopen = setOn(entityNote, completed, 'status', 'draft', 1);
        final signoff = change(entitySignoff, 'create', {
          'noteId': draft,
          'act': 'sign',
          'contentHash': noteContentHash(
            noteId: draft,
            encounterId: visit,
            patientId: patient,
            summary: null,
            definition: NoteTypeDef.fromJson(server.noteTypes[(testMedical.key, 1)]!),
            answers: const {'care.plan': 'Demo: fluids'},
          ),
          'claimedCredential': 'attending',
          'statementVersion': 'sign-2026-11',
        });
        final correction = change(entityCorrection, 'create', {
          'noteId': signed,
          'changes': [
            {'field': 'data.care.plan', 'newValue': 'Demo: sleep and food', 'baseVersion': 1},
          ],
          'reason': 'Demo: left out',
          'requestedByPatient': false,
          'declined': false,
          'claimedCredential': 'attending',
          'signoffId': null,
        });
        final addendum = change(entityAddendum, 'create', {
          'encounterId': visit,
          'noteId': signed,
          'text': 'Demo: called back',
          'signoffId': null,
        });
        server.changeCredential(dana, 'chw');
        final gated = [created, answer, reopen, signoff, correction];
        expect(await send(dana, [...gated, addendum]), [for (final c in gated) heldOnly(c), taken(addendum, 1)]);

        // Nothing of the held changes reached the chart.
        expect(server.records[draft]!.fields['data.care.plan']!.value, 'Demo: fluids');
        expect(server.records[completed]!.fields['status']!.value, 'completed');
        expect(server.records[signed]!.fields['data.care.plan']!.value, 'Demo: sleep');
        for (final c in [created, signoff, correction]) {
          expect(server.records[c['recordId']], isNull);
        }
        expect([for (final c in gated) server.held[c['changeId']]!.reason], List.filled(gated.length, 'permission'));
      });

      test('a sign-off, a reopen or a correction from someone who does not act as the author is stored with no effect, whatever their credential', () async {
        // 4.1's second table: not_author answers before the gate, for all three alike (RD-8).
        server.noteTypes[(testRedFlags.key, testRedFlags.version)] = redFlagsNoteType;
        server.credentials[dana] = 'attending';
        server.credentials[blair] = 'attending';
        final visit = visitOf(patientId: patient, by: dana);
        String noteBy(TestNoteType type, Map<String, Object?> data) =>
            server.seed(entityNote, noteValue(visit, type, data), by: dana);
        server.finishNote(noteBy(testRedFlags, const {'flags.any': 'no'}), status: 'signed');
        final draft = noteBy(testMedical, const {'care.plan': 'Demo: fluids'});
        final completed = noteBy(testMedical, const {'care.plan': 'Demo: rest'});
        server.finishNote(completed);
        final signed = noteBy(testMedical, const {'care.plan': 'Demo: sleep'});
        server.finishNote(signed, status: 'signed');

        final signoff = change(entitySignoff, 'create', {
          'noteId': draft,
          'act': 'sign',
          'contentHash': noteContentHash(
            noteId: draft,
            encounterId: visit,
            patientId: patient,
            summary: null,
            definition: NoteTypeDef.fromJson(server.noteTypes[(testMedical.key, 1)]!),
            answers: const {'care.plan': 'Demo: fluids'},
          ),
          'claimedCredential': 'attending',
          'statementVersion': 'sign-2026-11',
        });
        final reopen = setOn(entityNote, completed, 'status', 'draft', 2);
        final correction = change(entityCorrection, 'create', {
          'noteId': signed,
          'changes': [
            {'field': 'data.care.plan', 'newValue': 'Demo: sleep and food', 'baseVersion': 1},
          ],
          'reason': 'Demo: left out',
          'requestedByPatient': false,
          'declined': false,
          'claimedCredential': 'attending',
          'signoffId': null,
        });
        server.changeCredential(blair, 'chw');
        final answers = await send(blair, [signoff, reopen, correction]);
        expect(
          [
            for (final r in answers) [r['status'], r['reason'], r['details']],
          ],
          [
            [
              'accepted',
              null,
              {'effect': 'none', 'reason': 'not_author', 'status': 'draft', 'attestation': 'not_needed'},
            ],
            [
              'accepted',
              null,
              {'outcome': 'history_only', 'problem': 'not_author'},
            ],
            [
              'accepted',
              null,
              {'outcome': 'not_author', 'status': 'signed', 'attestation': 'not_needed'},
            ],
          ],
        );
        expect(server.held, isEmpty);
        expect(server.records[completed]!.fields['status']!.value, 'completed');
        expect(server.records[signed]!.fields['data.care.plan']!.value, 'Demo: sleep');
      });
    });

    // Rule 14: services/api/test/sync-encounters.test.ts, 'a note’s answers (lifecycle 4.4)'. Alex and
    // Blair chart on the Non-Medical test type.
    group('a note’s answers (lifecycle 4.4)', () {
      late String visit;
      setUp(() => visit = visitOf(patientId: server.seedPatient()));
      String noteWith(Map<String, Object?> data) => server.seed(entityNote, noteValue(visit, testNote, data), by: alex);
      Map<String, Object?> setNote(String note, String field, Object? value, [int baseVersion = 0]) =>
          setOn(entityNote, note, field, value, baseVersion);
      String entry(int n) => 'rows.e${'$n'.padLeft(7, '0')}';
      const at = '2026-10-20T14:40:00.000Z';

      test('each answer is checked against the note’s type once the note is loaded', () async {
        final note = noteWith(const {'vitals.pulse': 88});
        final wrong = [
          ('data.vitals.pulse', 'fast', 'wrong_type'),
          ('data.vitals.pulse', 301, 'out_of_range'),
          // One decimal: 38.25 is not one of its values.
          ('data.vitals.temp_c', 38.25, 'out_of_range'),
          ('data.care.followup', 'Demo: ${'x' * 200}', 'too_long'),
          ('data.vitals.bp', 120, 'unknown_path'),
          ('data.rows.notanentry.text', 'Demo: a row', 'unknown_path'),
          ('data.rows.e0000001.n', 'two', 'wrong_type'),
          // A tick stores true; unticking writes null.
          ('data.more.none', false, 'wrong_type'),
        ];
        final sets = [for (final (field, value, _) in wrong) setNote(note, field, value)];
        final right = [
          setNote(note, 'data.vitals.pulse', 96, 1),
          setNote(note, 'data.vitals.temp_c', 38.2),
          // Null clears an answer, wherever one is stored.
          setNote(note, 'data.care.followup', null),
        ];
        expect(await send(alex, [...sets, ...right]), [
          for (final (_, _, problem) in wrong) refused(problem),
          taken(right[0], 2),
          taken(right[1], 1),
          taken(right[2], 0),
        ]);
        expect(
          [
            server.records[note]!.fields['data.vitals.pulse']!.value,
            server.records[note]!.fields['data.vitals.temp_c']!.value,
          ],
          [96, 38.2],
        );
        // Phase 2's open pattern still answers first, before the note is loaded.
        expect(await send(alex, [setNote(note, 'data.Vitals', 1)]), [refused('unknown_field')]);
      });

      test('a create’s answers are checked too, each refusal naming the answer’s path', () async {
        final cases = [
          (const {'vitals.pulse': 'fast'}, const {'problem': 'wrong_type', 'path': 'vitals.pulse'}),
          (const {'care.plan': 'Demo: rest', 'vitals.bp': 120}, const {'problem': 'unknown_path', 'path': 'vitals.bp'}),
          (const {'wound.length_cm': 100}, const {'problem': 'out_of_range', 'path': 'wound.length_cm'}),
        ];
        final creates = [for (final (data, _) in cases) change(entityNote, 'create', noteValue(visit, testNote, data))];
        final fine = change(
          entityNote,
          'create',
          noteValue(visit, testNote, const {'vitals.pulse': 88, 'care.plan': null}),
        );
        expect(await send(alex, [...creates, fine]), [
          for (final (_, details) in cases) refusedWith(details),
          taken(fine, 1),
        ]);
        for (final c in creates) {
          expect(server.records[c['recordId']], isNull);
        }
      });

      test('a note holds up to 1,000 answers', () async {
        expect(maxNoteFields, 1000);
        final data = {
          for (var i = 0; i < maxNoteFields / 2; i++) ...{'${entry(i)}.entryAt': at, '${entry(i)}.n': i},
        };
        final full = change(entityNote, 'create', noteValue(visit, testNote, data));
        final over = change(entityNote, 'create', noteValue(visit, testNote, {...data, 'care.plan': 'Demo: one more'}));
        final [made, refusedOver] = await send(alex, [full, over]);
        expect(made, taken(full, 1));
        expect(refusedOver, allOf(containsPair('status', 'rejected'), containsPair('reason', 'validation')));
        final again = setNote(full['recordId']! as String, 'data.${entry(0)}.n', 7, 1);
        final more = setNote(full['recordId']! as String, 'data.care.plan', 'Demo: one more');
        expect(await send(alex, [again, more]), [taken(again, 2), refused('too_many_fields')]);
      });

      test('an answer that will not count is taken, and its receipt says why', () async {
        // Blair removed the first row and ticked "Nothing more"; Alex, offline, wrote into both.
        final note = noteWith({
          '${entry(1)}.entryAt': at,
          '${entry(1)}.entryRemoved': true,
          '${entry(2)}.entryAt': at,
          'more.none': true,
        });
        Map<String, Object?> counted(Map<String, Object?> c, int version, [String? why]) => {
          ...taken(c, version),
          if (why != null) 'details': {'notCounted': why},
        };
        final sets = [
          setNote(note, 'data.${entry(1)}.text', 'Demo: the first row'),
          setNote(note, 'data.${entry(1)}.entryAt', at, 1),
          setNote(note, 'data.more.detail', 'Demo: more to say'),
          // In an entry that is there, and in a field that shows: nothing to say.
          setNote(note, 'data.${entry(2)}.text', 'Demo: the second row'),
          setNote(note, 'data.care.plan', 'Demo: rest'),
          // A clear holds no answer to count. The removal itself is what it says.
          setNote(note, 'data.more.detail', null, 1),
          setNote(note, 'data.${entry(2)}.entryRemoved', true),
          setNote(note, 'data.${entry(2)}.text', 'Demo: the second row, again', 1),
        ];
        final answered = await send(alex, sets);
        expect(answered, [
          counted(sets[0], 1, 'removed_entry'),
          counted(sets[1], 1, 'removed_entry'),
          counted(sets[2], 1, 'hidden_field'),
          counted(sets[3], 1),
          counted(sets[4], 1),
          counted(sets[5], 2),
          counted(sets[6], 1),
          counted(sets[7], 2, 'removed_entry'),
        ]);
        // Kept on the chart as sent: shown again if the field shows again.
        expect(server.records[note]!.fields['data.${entry(1)}.text']!.value, 'Demo: the first row');
        // Sent twice, it answers the same, from its receipt.
        expect(await send(alex, sets), answered);

        // Only a value on the chart is told so: a conflict, or the answer to one that keeps the
        // server's value, says nothing of it.
        final blairs = setNote(note, 'data.more.detail', 'Demo: from Blair', 2);
        expect(await send(blair, [blairs]), [counted(blairs, 3, 'hidden_field')]);
        final unseen = setNote(note, 'data.more.detail', 'Demo: from Alex', 2);
        final [conflict] = await send(alex, [unseen]);
        expect([conflict['status'], conflict.containsKey('details')], ['conflict', isFalse]);
        final keep = setOn(
          entityNote,
          note,
          'data.more.detail',
          'Demo: from Alex',
          3,
          more: {'conflictOf': unseen['changeId'], 'resolution': 'keep_server'},
        );
        expect(await send(alex, [keep]), [taken(keep, 3)]);
        // The same value again is still a value that does not count.
        final same = setNote(note, 'data.more.detail', 'Demo: from Blair', 3);
        expect(await send(blair, [same]), [counted(same, 3, 'hidden_field')]);
      });

      test(
        'a rule that throws on a definition is refused definition_error, writes nothing, and the queue goes on',
        () async {
          final testNoteType = testNoteTypes.first;
          // A row whose hash is not its definition's (D79).
          server.noteTypes[('test_forged', 1)] = {...testNoteType, 'key': 'test_forged'};
          server.forged.add(('test_forged', 1));
          // Two fields that each show only while the other is filled: the interpreter throws on it.
          server.noteTypes[('test_looped', 1)] = {
            ...testNoteType,
            'key': 'test_looped',
            'sections': [
              {
                'id': 'loop',
                'title': 'Loop',
                'fields': [
                  for (final (id, other) in [('a', 'b'), ('b', 'a')])
                    {
                      'id': id,
                      'kind': 'text',
                      'label': id.toUpperCase(),
                      'lines': 'one',
                      'maxLength': 200,
                      'showWhen': {'field': 'loop.$other', 'filled': true},
                    },
                ],
              },
            ],
          };
          final looped = change(entityNote, 'create', noteValue(visit, (key: 'test_looped', version: 1)));
          expect(await send(alex, [looped]), [taken(looped, 1)]);
          // A note naming a version the team does not hold, from before any check: none can be made now.
          final stray = noteWith(const {});
          server.records[stray]!.attributes['noteTypeVersion'] = 9;

          final throwing = [
            change(entityNote, 'create', noteValue(visit, (key: 'test_forged', version: 1))),
            setNote(looped['recordId']! as String, 'data.loop.a', 'Demo: round and round'),
            setNote(stray, 'data.care.plan', 'Demo: rest'),
          ];
          final after = change(entityNote, 'create', noteValue(visit, testNote));
          expect(await send(alex, [...throwing, after]), [
            for (final _ in throwing) refused('definition_error'),
            taken(after, 1),
          ]);
          expect(server.records[throwing[0]['recordId']], isNull);
          expect(server.records[looped['recordId']]!.fields.keys, ['status']);
          expect(historyOf(looped['recordId']! as String, 'data.loop.a'), isEmpty);
        },
      );
    });

    // Rule 16, a set: services/api/test/sync-reads.test.ts, 'a set of an answer the sender may not see
    // (4.4, 6.4 rule 5)'. Alex (Ana there) is an attending and the author; Dana (Ben) holds no
    // credential; Blair (Sky) is a student; Casey (Dee) has a custom role with patients.view and
    // encounters.chart only, and no credential.
    group('a set of an answer the sender may not see (4.4, 6.4 rule 5)', () {
      const e1 = 'e0000001';
      const e2 = 'e0000002';
      const at = '2026-10-20T14:50:00Z';
      const answers = <String, Object?>{
        'general.notes': 'Demo: walked over from the shelter',
        'exam.findings': 'Demo: no lesions seen',
        'moud.dose': 'Demo: 8 mg',
        'meds.given': 'Demo: none today',
        'systems.seen': ['heart', 'gu'],
        // A diagnosis whose code is on the sensitive list, and one whose code is not.
        'dx.$e1.entryAt': at,
        'dx.$e1.diagnosis.code': 'F11.20',
        'dx.$e1.diagnosis.label': 'Demo: opioid use',
        'dx.$e1.note': 'Demo: talk again next week',
        'dx.$e2.entryAt': at,
        'dx.$e2.diagnosis.code': 'J02.9',
        'dx.$e2.diagnosis.label': 'Demo: sore throat',
      };
      late String patient;
      setUp(() {
        for (final d in restrictedNoteTypes) {
          server.noteTypes[(d['key']! as String, d['version']! as int)] = d;
        }
        patient = server.seedPatient();
        server.credentials
          ..[dana] = 'none'
          ..[blair] = 'student'
          ..[casey] = 'none';
        server.permissions[casey] = {'patients.view', 'encounters.chart'};
      });
      String restrictedNote(Map<String, Object?> data, {TestNoteType type = testRestricted}) =>
          server.seed(entityNote, noteValue(visitOf(patientId: patient), type, data), by: alex);
      Map<String, Object?> set(String note, String path, Object? value, [int baseVersion = 1]) =>
          setOn(entityNote, note, 'data.$path', value, baseVersion);

      test('is held for review by what the answer could hold, never by what it holds: one set, one answer, on any note; the author always sets their own', () async {
        final n = restrictedNote(answers);
        // Nothing here the sender may not see: no exam, no treatment, no sensitive option picked, and
        // no sensitive diagnosis. Each set is answered here as on the note that holds them, so
        // whether it is held tells the sender nothing of what a note holds (review finding RD-10).
        const bareAnswers = <String, Object?>{
          'general.notes': 'Demo: walked over from the shelter',
          'systems.seen': ['heart'],
          'dx.$e2.entryAt': at,
          'dx.$e2.diagnosis.code': 'J02.9',
        };
        final bare = restrictedNote(bareAnswers);
        final notes = {
          n: {for (final path in answers.keys) path: 1},
          bare: {for (final path in bareAnswers.keys) path: 1},
        };
        final cases = <(String, String, Object?, String, int?)>[
          (dana, 'exam.findings', 'Demo: a small rash', 'held', null),
          // Not seen, and so a conflict with the answer held there, but held before that is asked.
          (dana, 'exam.findings', 'Demo: something else', 'held', 0),
          (dana, 'moud.dose', 'Demo: 12 mg', 'held', null),
          // An ordering credential's section.
          (dana, 'meds.given', 'Demo: one tablet', 'held', null),
          // A picker with a sensitive exam's option, whatever it holds and whatever is sent.
          (dana, 'systems.seen', ['lungs', 'gu'], 'held', null),
          (dana, 'systems.seen', ['heart'], 'held', null),
          (dana, 'systems.seen', ['heart', 'lungs'], 'held', null),
          (dana, 'general.notes', 'Demo: walked over from the park', 'accepted', null),
          // With patients.view_sensitive, any diagnosis's entry.
          (dana, 'dx.$e2.note', 'Demo: rest and fluids', 'accepted', null),
          // A student reads the treatment record, and orders nothing.
          (blair, 'moud.dose', 'Demo: 12 mg', 'accepted', null),
          (blair, 'meds.given', 'Demo: one tablet', 'held', null),
          // Without patients.view_sensitive, every answer of a section of diagnoses, sensitive or not.
          (casey, 'dx.$e1.note', 'Demo: something else', 'held', null),
          (casey, 'dx.$e2.note', 'Demo: rest and fluids', 'held', null),
          (casey, 'dx.$e2.entryRemoved', true, 'held', null),
          (casey, 'general.notes', 'Demo: back at the shelter', 'accepted', null),
        ];
        final heldOnN = <Map<String, Object?>>[];
        for (final (user, path, value, expected, base) in cases) {
          for (final MapEntry(key: note, value: versions) in notes.entries) {
            final c = set(note, path, value, base ?? versions[path] ?? 0);
            final answer = (await send(user, [c])).single;
            final label = '$user $path $value on ${note == n ? 'the full note' : 'the bare one'}';
            if (expected == 'held') {
              expect(answer, heldOnly(c), reason: label);
              if (note == n) heldOnN.add(c);
            } else {
              expect(answer, taken(c, answer['serverVersion']! as int), reason: label);
              versions[path] = answer['serverVersion']! as int;
            }
          }
        }
        // ...and any answer of a note they may not read at all.
        final talk = restrictedNote(const {'talk.notes': 'Demo: talked about sleep'}, type: testSensitive);
        final onTalk = set(talk, 'talk.notes', 'Demo: something else');
        expect(await send(casey, [onTalk]), [heldOnly(onTalk)]);
        // Whoever acts as the author sets every answer of their own note.
        final own = set(n, 'exam.findings', 'Demo: a small rash');
        expect(await send(alex, [own]), [taken(own, 2)]);
        final held = server.records[n]!.fields;
        expect(
          [
            for (final path in ['exam.findings', 'moud.dose', 'meds.given', 'systems.seen', 'dx.$e1.note'])
              held['data.$path']!.value,
          ],
          [
            'Demo: a small rash',
            'Demo: 12 mg',
            'Demo: none today',
            ['heart', 'gu'],
            'Demo: talk again next week',
          ],
        );
        expect(server.records[bare]!.fields['data.systems.seen']!.value, ['heart']);

        // An admin's accept is the approval: the held change applies as it was sent. Why it was
        // held is the reviewer's to read, never its sender's.
        final meds = heldOnN.firstWhere((c) => c['field'] == 'data.meds.given');
        expect(server.held[meds['changeId']]!.reason, 'permission');
        expect(server.acceptHeld(meds['changeId']! as String)['status'], 'accepted');
        expect(server.records[n]!.fields['data.meds.given']!.value, 'Demo: one tablet');
      });

      test('every place a sensitive exam’s mark can sit is held without the key, whatever the note holds: an option, its Other text, a region, a grid’s rows, an entry around one', () async {
        const w = 'e0000003';
        // What the mark hides is there on one note, and only what it does not hide on the other.
        const fullAnswers = <String, Object?>{
          'look.systems': ['other'],
          'look.systems_other': 'Demo: a scrape',
          'look.skin.region': 'groin',
          'look.rows.rectal': 'Demo: clear',
          'wounds.$w.entryAt': at,
          'wounds.$w.where': 'groin',
          'look.notes': 'Demo: walked over',
        };
        const bareAnswers = <String, Object?>{
          'look.systems': ['heart'],
          'look.skin.region': 'arm',
          'look.rows.head': 'Demo: clear',
          'wounds.$w.entryAt': at,
          'wounds.$w.where': 'arm',
          'wounds.$w.size': 'Demo: 2 cm',
          'look.notes': 'Demo: walked over',
        };
        final full = restrictedNote(fullAnswers, type: testMarked);
        final bare = restrictedNote(bareAnswers, type: testMarked);
        final notes = {
          full: {for (final path in fullAnswers.keys) path: 1},
          bare: {for (final path in bareAnswers.keys) path: 1},
        };
        final cases = <(String, Object?, String)>[
          ('look.systems', ['heart'], 'held'),
          ('look.systems_other', 'Demo: a cut', 'held'),
          ('look.skin.region', 'arm', 'held'),
          ('look.rows.head', 'Demo: a bump', 'held'),
          ('look.rows.rectal', 'Demo: a bump', 'held'),
          ('wounds.$w.where', 'arm', 'held'),
          ('wounds.$w.entryAt', at, 'held'),
          ('wounds.$w.size', 'Demo: 3 cm', 'accepted'),
          ('look.notes', 'Demo: walked back', 'accepted'),
        ];
        Future<void> sendAs(String user, String path, Object? value, String expected) async {
          for (final MapEntry(key: note, value: versions) in notes.entries) {
            final c = set(note, path, value, versions[path] ?? 0);
            final answer = (await send(user, [c])).single;
            final label = '$user $path on ${note == full ? 'the full note' : 'the bare one'}';
            if (expected == 'held') {
              expect(answer, heldOnly(c), reason: label);
            } else {
              expect(answer, taken(c, answer['serverVersion']! as int), reason: label);
              versions[path] = answer['serverVersion']! as int;
            }
          }
        }

        // Dana holds patients.view_sensitive and not patients.view_sensitive_exams.
        for (final (path, value, expected) in cases) {
          await sendAs(dana, path, value, expected);
        }
        // With the key, each is the draft rule's.
        server.permissions[dana] = {...FakeSyncServer.healthcareStaff, 'patients.view_sensitive_exams'};
        await sendAs(dana, 'look.skin.region', 'arm', 'accepted');
        await sendAs(dana, 'wounds.$w.entryAt', '2026-10-20T14:55:00Z', 'accepted');
        server.permissions.remove(dana);
        expect(
          [
            for (final path in ['look.systems', 'look.skin.region', 'look.rows.rectal', 'wounds.$w.where'])
              server.records[full]!.fields['data.$path']!.value,
          ],
          [
            ['other'],
            'arm',
            'Demo: clear',
            'groin',
          ],
        );
        // Whoever acts as the author is never held by it: the set check asks that first, and so does
        // the rule itself.
        final type = NoteTypeDef.fromJson(restrictedNoteTypes.firstWhere((d) => d['key'] == testMarked.key));
        final asAuthor = FakeSyncServer.noteReader({'patients.view', 'encounters.chart'}, 'none', actsAsAuthor: true);
        expect(FakeSyncServer.mayHoldHidden(type, 'look.systems', asAuthor), isFalse);
        final asOther = FakeSyncServer.noteReader({'patients.view', 'encounters.chart'}, 'none', actsAsAuthor: false);
        expect(FakeSyncServer.mayHoldHidden(type, 'look.systems', asOther), isTrue);
      });

      test('an answer that does not count is hidden by where it is: beside a sensitive diagnosis, or a pick of a sensitive exam', () async {
        const assess = <String, Object?>{
          'assess.diagnosis.code': 'F11.20',
          'assess.diagnosis.label': 'Demo: opioid use',
          'assess.none': true,
          // Does not count while assess.none is ticked, in the section the diagnosis takes with it.
          'assess.detail': 'Demo: takes it daily under the bridge',
        };
        final n = restrictedNote(assess, type: testAssess);
        // Not seen, and so a conflict, a fill or a write into a section Casey may not see: held.
        final caseys = [
          set(n, 'assess.detail', 'Demo: something else', 0),
          set(n, 'assess.detail', 'Demo: written blind'),
        ];
        expect(await send(casey, caseys), [for (final c in caseys) heldOnly(c)]);
        expect(server.records[n]!.fields['data.assess.detail']!.value, assess['assess.detail']);
        // Dana may see the section: an answer that does not count there is the draft rule's, as before.
        final danas = [set(n, 'assess.detail', 'Demo: from Dana', 0)];
        expect((await send(dana, danas)).single['status'], 'conflict');

        // A pick of a sensitive exam's option that does not count, beside a diagnosis that is not sensitive.
        final picked = restrictedNote(const {
          'assess.diagnosis.code': 'J02.9',
          'assess.none': true,
          'assess.seen': ['heart', 'gu'],
        }, type: testAssess);
        final onPicked = [
          set(picked, 'assess.seen', ['heart'], 0),
          set(picked, 'assess.seen', ['gu'], 0),
          set(picked, 'assess.detail', 'Demo: from Dana', 0),
        ];
        final answered = await send(dana, onPicked);
        expect(answered.sublist(0, 2), [for (final c in onPicked.sublist(0, 2)) heldOnly(c)]);
        expect(answered[2]['details'], {'notCounted': 'hidden_field'});

        // A correction of the answer that does not count is missing for Casey, and her late change is held.
        // It stays hidden, so it is stored as no change (lifecycle 4.7 step 7), and kept all the same.
        server.finishNote(n);
        final correction = change(entityCorrection, 'create', {
          'noteId': n,
          'changes': [
            {'field': 'data.assess.detail', 'newValue': 'Demo: uses daily under the bridge', 'baseVersion': 1},
          ],
          'reason': 'Demo: left out',
          'requestedByPatient': false,
          'declined': false,
          'claimedCredential': null,
          'signoffId': null,
        });
        expect((await send(alex, [correction])).single['details'], containsPair('outcome', 'no_change'));
        Future<List<String>> reads(String user) async => [
          for (final r in (await as(user).fetchRecords(
            body: FetchRecords(
              records: [RecordRef(entity: RecordEntity.noteCorrection, id: correction['recordId']! as String)],
            ),
          )).records)
            r.id,
        ];
        expect(await reads(casey), isEmpty);
        expect(await reads(dana), [correction['recordId']]);
        final late = [set(n, 'assess.detail', 'Demo: later', 0)];
        expect(await send(casey, late), [heldOnly(late.single)]);
      });

      // encounters-timeline.test.ts, 'a visit’s status, as the reader is shown it' (review finding
      // LRD-2): the stored status counts every note, so it told of a note the reader may not read.
      test('a visit’s status in the sync read is worked out from the notes the reader may read', () async {
        final visit = visitOf(patientId: patient, kind: 'non_medical');
        final talk = server.seed(
          entityNote,
          noteValue(visit, testSensitive, const {'talk.notes': 'Demo: talked about sleep'}),
          by: alex,
        );
        server.finishNote(talk);
        Future<List<String>> statusFor(String user) async => [
          for (final r in (await as(user).fetchRecords(
            body: FetchRecords(
              records: [RecordRef(entity: RecordEntity.encounter, id: visit)],
            ),
          )).records)
            r.status,
        ];
        expect(server.records[visit]!.status, 'completed');
        expect(await statusFor(casey), ['draft']);
        expect(await statusFor(alex), ['completed']);
      });

      // encounters-read.test.ts, 'a correction made while its entry held a sensitive diagnosis'
      // (review finding LRD-1): asked of the note as it is now, it was shown once a later correction
      // moved the code off the sensitive list.
      test('a correction made while its entry held a sensitive diagnosis stays missing once the code is corrected away, in any order', () async {
        Map<String, Object?> fix(String note, List<(String, Object?, int)> changes, [String? recordId]) =>
            change(entityCorrection, 'create', {
              'noteId': note,
              'changes': [
                for (final (path, value, base) in changes)
                  {'field': 'data.$path', 'newValue': value, 'baseVersion': base},
              ],
              'reason': 'Demo: fixing the entry',
              'requestedByPatient': false,
              'declined': false,
              'claimedCredential': null,
              'signoffId': null,
            }, recordId: recordId);
        Future<List<String>> reads(String user, List<String> ids) async => [
          for (final r in (await as(user).fetchRecords(
            body: FetchRecords(
              records: [for (final id in ids) RecordRef(entity: RecordEntity.noteCorrection, id: id)],
            ),
          )).records)
            r.id,
        ];
        // Two pushes, then one push holding both.
        for (final together in [false, true]) {
          final n = restrictedNote({
            'general.notes': 'Demo: walked over',
            'dx.$e1.entryAt': at,
            'dx.$e1.diagnosis.code': 'F11.20',
            'dx.$e1.diagnosis.label': 'Demo: opioid use',
            'dx.$e1.note': 'Demo: started buprenorphine',
          });
          server.finishNote(n);
          final first = fix(n, [('dx.$e1.note', 'Demo: buprenorphine 8 mg', 1)]);
          final second = fix(n, [
            ('dx.$e1.diagnosis.code', 'J02.9', 1),
            ('dx.$e1.diagnosis.label', 'Demo: sore throat', 1),
            ('dx.$e1.note', 'Demo: throat swab', 2),
          ]);
          final sent = together
              ? await send(alex, [first, second])
              : [
                  ...await send(alex, [first]),
                  ...await send(alex, [second]),
                ];
          expect([for (final a in sent) (a['details']! as Map)['outcome']], ['corrected', 'corrected']);
          final ids = [first['recordId']! as String, second['recordId']! as String];
          expect(await reads(casey, ids), isEmpty);
          expect(await reads(alex, ids), ids);
        }
      });

      test('a removal of an entry hidden from the sender, and a write into a removed one that holds a sensitive diagnosis, are held', () async {
        final n = restrictedNote(const {
          'general.notes': 'Demo: walked over from the shelter',
          'dx.$e1.entryAt': at,
          'dx.$e1.diagnosis.code': 'F11.20',
          'dx.$e2.entryAt': at,
          'dx.$e2.diagnosis.code': 'J02.9',
        });
        // Casey's phone still holds E1's ID from before its code became sensitive.
        final caseys = [
          set(n, 'dx.$e1.entryRemoved', true, 0),
          set(n, 'dx.$e1.note', 'Demo: something else', 0),
          // An entry she may see is held too: any entry of the section could hold one (RD-10).
          set(n, 'dx.$e2.entryRemoved', true, 0),
        ];
        expect(await send(casey, caseys), [for (final c in caseys) heldOnly(c)]);
        // Removed by its author, the entry still holds the diagnosis: nothing is written into it blind.
        final removal = set(n, 'dx.$e1.entryRemoved', true, 0);
        expect(await send(alex, [removal]), [taken(removal, 1)]);
        final into = set(n, 'dx.$e1.note', 'Demo: written blind', 0);
        expect(await send(casey, [into]), [heldOnly(into)]);
        // Dana, who may see the diagnosis, writes into the removed entry as the draft rule says.
        final danas = [set(n, 'dx.$e1.note', 'Demo: from Dana', 0)];
        expect((await send(dana, danas)).single['details'], {'notCounted': 'removed_entry'});
        final held = server.records[n]!.fields;
        expect(
          [
            for (final path in ['diagnosis.code', 'entryRemoved', 'note']) held['data.dx.$e1.$path']!.value,
          ],
          ['F11.20', true, 'Demo: from Dana'],
        );
      });

      test('a section that needs an ordering credential holds the author’s create, set and correction too, until an admin accepts', () async {
        // Blair is a student: she charts, and orders nothing. A resident lowered offline is the same.
        final visit = visitOf(patientId: patient, by: blair);
        final create = change(
          entityNote,
          'create',
          noteValue(visit, testRestricted, const {
            'general.notes': 'Demo: walked over',
            'meds.given': 'Demo: two tablets',
          }),
        );
        final own = server.seed(
          entityNote,
          noteValue(visit, testRestricted, const {'general.notes': 'Demo: walked over'}),
          by: blair,
        );
        final sets = [set(own, 'meds.given', 'Demo: one tablet', 0), set(own, 'general.notes', 'Demo: later')];
        final answered = await send(blair, [create, ...sets]);
        expect(answered.sublist(0, 2), [heldOnly(create), heldOnly(sets[0])]);
        expect(answered[2], taken(sets[1], 2));
        expect(server.records.containsKey(create['recordId']), isFalse);
        expect(server.records[own]!.fields.containsKey('data.meds.given'), isFalse);
        // A correction of a finished note's Medication section, by its author.
        final finished = restrictedNote(const {'meds.given': 'Demo: none today'});
        server.finishNote(finished);
        server.credentials[alex] = 'student';
        final correction = change(entityCorrection, 'create', {
          'noteId': finished,
          'changes': [
            {'field': 'data.meds.given', 'newValue': 'Demo: one tablet', 'baseVersion': 1},
          ],
          'reason': 'Demo: the wrong amount',
          'requestedByPatient': false,
          'declined': false,
          'claimedCredential': 'student',
          'signoffId': null,
        });
        expect(await send(alex, [correction]), [heldOnly(correction)]);
        server.credentials[alex] = 'attending';
        // An attending orders: the author's own set goes through.
        final anas = [set(finished, 'general.notes', 'Demo: later', 0)];
        expect((await send(alex, anas)).single['status'], 'accepted');
        // The admin's accept applies the held set as it was sent.
        expect(server.acceptHeld(sets[0]['changeId']! as String)['status'], 'accepted');
        expect(server.records[own]!.fields['data.meds.given']!.value, 'Demo: one tablet');
      });

      test('whoever acts as the author once a note is assigned reads and sets its hidden answers; the first author no longer does', () async {
        final n = restrictedNote(answers);
        // Assigned by an admin once Alex has left (3.8): Dana acts as the author now (review finding RD-9).
        server.records[n]!.assignedTo = dana;
        final danas = [set(n, 'exam.findings', 'Demo: a small rash')];
        final alexs = [set(n, 'exam.findings', 'Demo: something else', 2)];
        expect(await send(dana, danas), [taken(danas.single, 2)]);
        expect(await send(alex, alexs), [heldOnly(alexs.single)]);
        expect(server.records[n]!.fields['data.exam.findings']!.value, 'Demo: a small rash');
      });

      test('any change of a note the sender may not read at all is held, with nothing told of its state', () async {
        final talk = restrictedNote(const {'talk.notes': 'Demo: talked about sleep'}, type: testSensitive);
        server.finishNote(talk);
        final visit = server.records[talk]!.attributes['encounterId']! as String;
        // Casey holds the note's ID from before her role was lowered (review finding RD-11).
        final caseys = [
          change(entitySignoff, 'create', {
            'noteId': talk,
            'act': 'complete',
            'contentHash': '0' * 64,
            'claimedCredential': null,
            'statementVersion': 'complete-2026-11',
          }),
          setOn(entityNote, talk, 'status', 'draft', 1),
          change(entityCorrection, 'create', {
            'noteId': talk,
            'changes': [
              {'field': 'data.talk.notes', 'newValue': 'Demo: a guess', 'baseVersion': 1},
            ],
            'reason': 'Demo: the wrong field was picked',
            'requestedByPatient': false,
            'declined': false,
            'claimedCredential': null,
            'signoffId': null,
          }),
          change(entityAddendum, 'create', {
            'encounterId': visit,
            'noteId': talk,
            'text': 'Demo: called back',
            'signoffId': null,
          }),
        ];
        expect(await send(casey, caseys), [for (final c in caseys) heldOnly(c)]);
        // Dana may read it: hers is answered as before.
        final danas = [setOn(entityNote, talk, 'status', 'draft', 1)];
        expect((await send(dana, danas)).single['details'], containsPair('outcome', 'history_only'));
        expect(server.records[talk]!.fields['status']!.value, 'completed');
      });

      test('on a finished note too: held, where a late change would send back the answer it keeps', () async {
        final n = restrictedNote(answers);
        server.finishNote(n);
        final hidden = set(n, 'exam.findings', 'Demo: a small rash');
        final plain = set(n, 'general.notes', 'Demo: later');
        expect(await send(dana, [hidden, plain]), [
          heldOnly(hidden),
          kept(plain, answers['general.notes'], 1, 'note_finished'),
        ]);
      });
    });

    group('a retry is answered from its receipt, as the sender may see the field now (4.4, 6.4 rule 2)', () {
      const e2 = 'e0000002';
      const nothing = {'value': null, 'version': 0, 'changedBy': null, 'changedAt': null};
      late String patient;
      setUp(() {
        for (final d in restrictedNoteTypes) {
          server.noteTypes[(d['key']! as String, d['version']! as int)] = d;
        }
        patient = server.seedPatient();
        server.credentials
          ..[dana] = 'none'
          ..[casey] = 'none';
        server.permissions[casey] = {'patients.view', 'encounters.chart'};
      });
      String restrictedNote(Map<String, Object?> data) =>
          server.seed(entityNote, noteValue(visitOf(patientId: patient), testRestricted, data), by: alex);
      Map<String, Object?> set(String note, String path, Object? value, [int baseVersion = 1]) =>
          setOn(entityNote, note, 'data.$path', value, baseVersion);

      test('a conflict whose answer the sender may no longer see is sent with a field that holds nothing, whatever it holds; one still shown is sent as it is', () async {
        final n = restrictedNote(const {
          'general.notes': 'Demo: walked over from the shelter',
          'systems.seen': ['heart'],
          'dx.$e2.entryAt': '2026-10-20T14:50:00Z',
          'dx.$e2.diagnosis.code': 'J02.9',
        });
        final talk = server.seed(
          entityNote,
          noteValue(visitOf(patientId: patient), testSensitive, const {'talk.notes': 'Demo: talked about sleep'}),
          by: alex,
        );
        // Dana sees sensitive exams and Casey sensitive diagnoses when they push. Neither saw the
        // answer held there, which they may see: a conflict that shows it.
        final danas = [
          set(n, 'systems.seen', ['lungs'], 0),
          set(n, 'general.notes', 'Demo: from Dana', 0),
        ];
        final caseys = [
          set(n, 'dx.$e2.diagnosis.code', 'J03.9', 0),
          // A note Casey will not be able to read at all.
          set(talk, 'talk.notes', 'Demo: a guess', 0),
        ];
        server.permissions[dana] = {...FakeSyncServer.healthcareStaff, 'patients.view_sensitive_exams'};
        server.permissions[casey] = FakeSyncServer.healthcareStaff;
        final first = [...await send(dana, danas), ...await send(casey, caseys)];
        // Their roles are lowered again before the phones retry.
        server.permissions.remove(dana);
        server.permissions[casey] = {'patients.view', 'encounters.chart'};
        expect(
          [
            for (final r in first) [r['status'], (r['server']! as Map)['value']],
          ],
          [
            [
              'conflict',
              ['heart'],
            ],
            ['conflict', 'Demo: walked over from the shelter'],
            ['conflict', 'J02.9'],
            ['conflict', 'Demo: talked about sleep'],
          ],
        );
        // A retry answers as a fresh set would be held: by what the field could hold, so the same
        // before and after the author charts a GU exam and a sensitive diagnosis (review finding RD-10).
        Map<String, Object?> nothingFor(Map<String, Object?> c) => {
          'changeId': c['changeId'],
          'status': 'conflict',
          'serverVersion': 0,
          'server': nothing,
        };
        Future<List<Map<String, Object?>>> retried() async => [
          ...await send(dana, danas),
          ...await send(casey, caseys),
        ];
        final before = await retried();
        expect([before[0], before[2], before[3]], [nothingFor(danas[0]), nothingFor(caseys[0]), nothingFor(caseys[1])]);
        final alexs = [
          set(n, 'systems.seen', ['heart', 'gu']),
          set(n, 'dx.$e2.diagnosis.code', 'F11.20'),
          set(n, 'general.notes', 'Demo: walked over from the park'),
        ];
        expect([for (final r in await send(alex, alexs)) r['status']], ['accepted', 'accepted', 'accepted']);
        final again = await retried();
        expect([again[0], again[2], again[3]], [nothingFor(danas[0]), nothingFor(caseys[0]), nothingFor(caseys[1])]);
        expect(
          again[1]['server'],
          allOf(containsPair('value', 'Demo: walked over from the park'), containsPair('version', 2)),
        );
        // The author's own retry is answered with the field as it is.
        final own = [
          set(n, 'systems.seen', ['lungs'], 0),
        ];
        for (var i = 0; i < 2; i++) {
          expect(((await send(alex, own)).single['server']! as Map)['value'], ['heart', 'gu']);
        }
      });

      test('a late change kept in history is sent with a field that holds nothing once its sender may no longer see what it could hold', () async {
        final n = restrictedNote(const {
          'general.notes': 'Demo: walked over from the shelter',
          'systems.seen': ['heart'],
        });
        server.finishNote(n);
        final late = [
          set(n, 'systems.seen', ['lungs']),
        ];
        server.permissions[dana] = {...FakeSyncServer.healthcareStaff, 'patients.view_sensitive_exams'};
        final kept = (await send(dana, late)).single;
        server.permissions.remove(dana);
        expect(kept['server'], containsPair('value', ['heart']));
        expect(kept['details'], {'outcome': 'history_only', 'problem': 'note_finished'});
        // Nothing GU is charted, and the retry still shows nothing: the picker could hold one.
        expect((await send(dana, late)).single, {...kept, 'server': nothing});
        final correction = change(entityCorrection, 'create', {
          'noteId': n,
          'changes': [
            {
              'field': 'data.systems.seen',
              'newValue': ['heart', 'gu'],
              'baseVersion': 1,
            },
          ],
          'reason': 'Demo: the GU exam was left out',
          'requestedByPatient': false,
          'declined': false,
          'claimedCredential': null,
          'signoffId': null,
        });
        expect((await send(alex, [correction])).single['details'], containsPair('outcome', 'corrected'));
        expect((await send(dana, late)).single, {...kept, 'server': nothing});
      });
    });

    // Rules 7 to 10: services/api/test/sync-signoffs.test.ts and sync-corrections.test.ts. Alex is an
    // attending unless a case says otherwise. The phone's hash is worked out here from what the test
    // holds, as the API's tests do, never read from the fake.
    group('sign-offs (lifecycle 4.6)', () {
      late String patient;
      setUp(() {
        server.noteTypes[(testRedFlags.key, testRedFlags.version)] = redFlagsNoteType;
        patient = server.seedPatient();
      });

      Held noteHeld(String encounterId, TestNoteType type, Map<String, Object?> answers, {String by = alex}) {
        final visit = server.records[encounterId]!;
        return (
          noteId: server.seed(entityNote, noteValue(encounterId, type, answers), by: by),
          encounterId: encounterId,
          patientId: visit.fields['patientId']?.value as String?,
          summary: visit.fields['summary']?.value as String?,
          type: type,
          answers: answers,
        );
      }

      String hashOf(Held n) => noteContentHash(
        noteId: n.noteId,
        encounterId: n.encounterId,
        patientId: n.patientId,
        summary: n.summary,
        definition: NoteTypeDef.fromJson(server.noteTypes[(n.type.key, n.type.version)]!),
        answers: n.answers,
      );

      /// A sign-off as the phone makes one; a `sign` claims the credential its saved profile shows.
      Map<String, Object?> signoff(
        String user,
        Held n,
        String act, {
        String? hash,
        String? claimed,
        bool claimsNothing = false,
        String? recordId,
        String? supersedes,
        String? at,
        bool clockVerified = true,
      }) => change(
        entitySignoff,
        'create',
        {
          'noteId': n.noteId,
          'act': act,
          'contentHash': hash ?? hashOf(n),
          'claimedCredential': claimsNothing ? null : claimed ?? (act == 'sign' ? server.credentialOf(user) : null),
          'statementVersion': act == 'sign' ? 'sign-2026-11' : 'complete-2026-11',
        },
        recordId: recordId,
        more: {
          'supersedes': ?supersedes,
          if (at != null) ...{'deviceTime': at, 'correctedTime': at},
          'clockVerified': clockVerified,
        },
      );

      /// The same sign-off record sent again, as the phone's fix path sends it.
      Map<String, Object?> again(String user, Held n, String act, Map<String, Object?> refusedOne) => signoff(
        user,
        n,
        act,
        recordId: refusedOne['recordId']! as String,
        supersedes: refusedOne['changeId']! as String,
      );

      Map<String, Object?> applied(Map<String, Object?> c, String effect, String status, String attestation) => {
        ...taken(c, 1),
        'details': {'effect': effect, 'status': status, 'attestation': attestation, 'hashMatches': true},
      };

      /// Stored with no effect. `hashMatches` goes only to whoever acts as the author: null leaves it out.
      Map<String, Object?> noEffect(
        Map<String, Object?> c,
        String reason,
        String status,
        String attestation,
        bool? hashMatches,
      ) => {
        ...taken(c, 1),
        'details': {
          'effect': 'none',
          'reason': reason,
          'status': status,
          'attestation': attestation,
          'hashMatches': ?hashMatches,
        },
      };

      /// A visit of the patient with [by]'s Red flags note answered and a draft of [type].
      ({String visit, Held flags, Held note}) chartedVisit(
        String by, {
        TestNoteType type = testMedical,
        Map<String, Object?> answers = const {},
      }) {
        final visit = visitOf(patientId: patient, by: by);
        return (
          visit: visit,
          flags: noteHeld(visit, testRedFlags, const {'flags.any': 'no'}, by: by),
          note: noteHeld(visit, type, {'care.plan': 'Demo: rest and fluids', ...answers}, by: by),
        );
      }

      test('every case of signoffEffect in note-lifecycle.json, from the note as the server holds it', () async {
        final cases = ((vectors('note-lifecycle')['cases']! as Map<String, Object?>)['signoffEffect']! as List<Object?>)
            .cast<Map<String, Object?>>();
        expect(cases.length, greaterThanOrEqualTo(38));
        expect(cases.where((c) => (c['expected']! as Map<String, Object?>)['reason'] == 'empty'), hasLength(4));
        // Each test type with one required answer more, so the finish check can fail.
        TestNoteType withRequired(TestNoteType type) {
          final d = server.noteTypes[(type.key, type.version)]!;
          final key = '${type.key}_required';
          server.noteTypes[(key, 1)] = {
            ...d,
            'key': key,
            'sections': [
              ...d['sections']! as List<Object?>,
              {
                'id': 'must',
                'title': 'Must',
                'fields': [
                  {
                    'id': 'answer',
                    'kind': 'text',
                    'label': 'Answer',
                    'lines': 'one',
                    'maxLength': 200,
                    'required': true,
                  },
                ],
              },
            ],
          };
          return (key: key, version: 1);
        }

        final types = {false: withRequired(testNote), true: withRequired(testMedical)};
        final plainTypes = {false: testNote, true: testMedical};
        for (final c in cases) {
          final input = c['input']! as Map<String, Object?>;
          final expected = c['expected']! as Map<String, Object?>;
          final medical = input['medicalNote'] == true;
          // An empty draft holds no answer: its finish check passes only on a type with none required.
          final empty = input['emptyDraft'] == true;
          final signer = input['actsAsAuthor'] == true ? alex : blair;
          // The credential found at the signature: held then, raised to an attending since, so the
          // gate (which reads the credential now) lets every case through.
          final found = switch ((input['canSign'], input['needsAttestation'])) {
            (true, false) => 'attending',
            (true, true) => 'resident',
            (false, true) => 'student',
            _ => 'chw',
          };
          final visit = visitOf(patientId: patient);
          if (medical && input['redFlagsDone'] == true) {
            server.finishNote(noteHeld(visit, testRedFlags, const {'flags.any': 'no'}).noteId);
          }
          final n = empty
              ? noteHeld(visit, (input['finishOk'] == true ? plainTypes : types)[medical]!, const {})
              : noteHeld(visit, types[medical]!, {
                  'care.plan': 'Demo: rest and fluids',
                  if (input['finishOk'] == true) 'must.answer': 'Demo: done',
                });
          if (input['noteStatus'] != 'draft') server.finishNote(n.noteId, status: input['noteStatus']! as String);
          server.credentials[signer] = found;
          server.changeCredential(signer, 'attending', at: now.add(const Duration(minutes: 1)));
          final s = signoff(
            signer,
            n,
            input['act']! as String,
            hash: input['hashMatches'] == true ? null : '0' * 64,
            claimsNothing: true,
          );
          final answered = await send(signer, [s]);
          final reason = c['name']! as String;
          final status = server.records[n.noteId]!.fields['status']!.value;
          if (expected['refuse'] case final String problem) {
            expect(answered, [refused(problem)], reason: reason);
            expect([status, server.records[s['recordId']]], [input['noteStatus'], isNull], reason: reason);
          } else if (expected['effect'] == 'none') {
            expect(answered, [
              noEffect(
                s,
                expected['reason']! as String,
                input['noteStatus']! as String,
                'not_needed',
                // Told only to whoever acts as the author.
                input['actsAsAuthor'] == true ? input['hashMatches']! as bool : null,
              ),
            ], reason: reason);
            expect([status, server.records[s['recordId']]!.status], [input['noteStatus'], 'none'], reason: reason);
            expect(noticesOn(n.noteId), [
              if (expected['reason'] == 'not_author') '$signer change_not_applied $entityNote',
            ], reason: reason);
          } else {
            final effect = expected['effect']! as String;
            expect(answered, [
              applied(s, effect, expected['statusAfter']! as String, expected['attestationAfter']! as String),
            ], reason: reason);
            expect(status, expected['statusAfter'], reason: reason);
            expect(noticesOn(n.noteId), [
              if (effect == 'saved_unsigned') '$signer note_saved_unsigned $entityNote',
            ], reason: reason);
          }
          server.credentials.clear();
          server.credentialChanges.clear();
        }
      });

      test(
        'a Non-Medical note is completed: the sign-off row, then the note, in one change with one audit event',
        () async {
          server.credentials[dana] = 'none';
          final visit = visitOf(by: dana);
          final note = noteHeld(visit, testNote, const {'care.plan': 'Demo: rest and fluids'}, by: dana);
          final done = signoff(dana, note, 'complete');
          final answered = await send(dana, [done]);
          expect(answered, [applied(done, 'completed', 'completed', 'not_needed')]);
          final n = server.records[note.noteId]!;
          expect(
            [
              n.fields['status']!.value,
              n.fields['status']!.version,
              n.completedAt,
              n.completedBy,
              n.signoffId,
              n.everSigned,
            ],
            ['completed', 2, now.toIso8601String(), dana, null, false],
          );
          expect(server.records[done['recordId']]!.attributes, {
            'noteId': note.noteId,
            'act': 'complete',
            'effect': 'completed',
            'contentHash': (done['value']! as Map<String, Object?>)['contentHash'],
            'signerName': FakeSyncServer.defaultName,
            'signerCredential': 'none',
            'claimedCredential': null,
            'needsAttestation': false,
            'statementVersion': 'complete-2026-11',
            'signedAt': now.toIso8601String(),
            'clockVerified': true,
          });
          expect(historyOf(note.noteId, 'status'), [('created', 'draft', '1'), ('set', 'completed', '2')]);
          expect((await read(entityEncounter, visit)).status, 'completed');
          // Sent twice, it answers the same from its receipt, and nothing more is written.
          expect(await send(dana, [done]), answered);
          expect(historyOf(note.noteId, 'status'), hasLength(2));

          // A Non-Medical note is never signed: `sign` is a `complete`, whatever the credential.
          final social = noteHeld(visit, testNote, const {'care.plan': 'Demo: housing list'});
          final signs = signoff(alex, social, 'sign');
          expect(await send(alex, [signs]), [applied(signs, 'completed', 'completed', 'not_needed')]);
          expect(server.records[social.noteId]!.signoffId, isNull);
        },
      );

      test('a Medical note: an attending’s sign is signed with nothing held, a resident’s waits for attestation, and complete waits for a co-signer', () async {
        final ours = chartedVisit(alex, answers: const {'vitals.pulse': 88});
        final flags = signoff(alex, ours.flags, 'sign');
        final note = signoff(alex, ours.note, 'sign');
        expect(await send(alex, [flags, note]), [
          applied(flags, 'signed', 'signed', 'not_needed'),
          applied(note, 'signed', 'signed', 'not_needed'),
        ]);
        final n = server.records[ours.note.noteId]!;
        expect(
          [n.attestation, n.completedAt, n.completedBy, n.everSigned, n.signoffId],
          ['not_needed', now.toIso8601String(), alex, isTrue, note['recordId']],
        );
        expect(server.records[note['recordId']]!.attributes, containsPair('signerCredential', 'attending'));
        expect((await read(entityEncounter, ours.visit)).status, 'signed');

        server.credentials[blair] = 'resident';
        final hers = chartedVisit(blair);
        final blairs = [signoff(blair, hers.flags, 'sign'), signoff(blair, hers.note, 'sign')];
        expect(await send(blair, blairs), [for (final c in blairs) applied(c, 'signed', 'signed', 'waiting')]);
        expect(server.records[blairs[1]['recordId']]!.attributes, containsPair('needsAttestation', true));

        final waits = chartedVisit(alex);
        final completes = [signoff(alex, waits.flags, 'complete'), signoff(alex, waits.note, 'complete')];
        expect(await send(alex, completes), [
          for (final c in completes) applied(c, 'completed', 'completed', 'not_needed'),
        ]);
        expect(
          [server.records[waits.note.noteId]!.signoffId, server.records[waits.note.noteId]!.everSigned],
          [null, false],
        );
        expect((await read(entityEncounter, waits.visit)).status, 'completed');
      });

      test(
        'sign from a credential that cannot sign is saved unsigned for a co-signer, and the signer is told',
        () async {
          server.credentials[blair] = 'student';
          final his = chartedVisit(blair);
          // His phone's saved profile still showed resident.
          final flags = signoff(blair, his.flags, 'complete');
          final note = signoff(blair, his.note, 'sign', claimed: 'resident');
          expect(await send(blair, [flags, note]), [
            applied(flags, 'completed', 'completed', 'not_needed'),
            applied(note, 'saved_unsigned', 'completed', 'not_needed'),
          ]);
          expect(
            server.records[note['recordId']]!.attributes,
            allOf(
              containsPair('signerCredential', 'student'),
              containsPair('claimedCredential', 'resident'),
              containsPair('needsAttestation', true),
            ),
          );
          expect(noticesOn(his.note.noteId), ['$blair note_saved_unsigned $entityNote']);
          expect(noticesOn(his.flags.noteId), isEmpty);
        },
      );

      test('a second sign-off of a finished note is stored and changes nothing; its receipt says whether it saw what was signed', () async {
        final ours = chartedVisit(alex);
        await send(alex, [signoff(alex, ours.flags, 'sign'), signoff(alex, ours.note, 'sign')]);
        final versions = {
          for (final MapEntry(:key, :value) in server.records[ours.note.noteId]!.fields.entries) key: value.version,
        };
        final same = signoff(alex, ours.note, 'sign');
        final other = signoff(alex, ours.note, 'complete', hash: 'ab' * 32);
        expect(await send(alex, [same, other]), [
          noEffect(same, 'already_finished', 'signed', 'not_needed', true),
          noEffect(other, 'already_finished', 'signed', 'not_needed', false),
        ]);
        expect({
          for (final MapEntry(:key, :value) in server.records[ours.note.noteId]!.fields.entries) key: value.version,
        }, versions);
        expect([server.records[same['recordId']]!.status, server.records[other['recordId']]!.status], ['none', 'none']);
        expect(noticesOn(ours.note.noteId), isEmpty);
      });

      test(
        'the second phone’s hash is compared with the signature that finished the note, not with the note as it is now',
        () async {
          // A Non-Medical note on a visit with no patient, completed from one phone (NOT-7).
          final visit = visitOf(kind: 'non_medical');
          final note = noteHeld(visit, testNote, const {'care.plan': 'Demo: rest and fluids'});
          final first = signoff(alex, note, 'complete');
          expect(await send(alex, [first]), [applied(first, 'completed', 'completed', 'not_needed')]);
          // The visit is then given a patient, which is always allowed: the note's hash moves with it.
          expect(
            (await send(alex, [setOn(entityEncounter, visit, 'patientId', patient, 1)])).single['status'],
            'accepted',
          );

          // The second phone signed what the first one did: it saw exactly what was signed.
          final same = signoff(alex, note, 'complete');
          final now = signoff(alex, (
            noteId: note.noteId,
            encounterId: visit,
            patientId: patient,
            summary: null,
            type: testNote,
            answers: note.answers,
          ), 'complete');
          expect(await send(alex, [same, now]), [
            noEffect(same, 'already_finished', 'completed', 'not_needed', true),
            noEffect(now, 'already_finished', 'completed', 'not_needed', false),
          ]);

          // Reopened, changed and finished again: the later signature is the one compared with.
          final ours = chartedVisit(alex);
          final waits = [signoff(alex, ours.flags, 'sign'), signoff(alex, ours.note, 'complete')];
          expect((await send(alex, waits)).map((r) => (r['details']! as Map)['effect']), ['signed', 'completed']);
          final reopen = setOn(entityNote, ours.note.noteId, 'status', 'draft', 2);
          final plan = setOn(entityNote, ours.note.noteId, 'data.care.plan', 'Demo: rest, fluids and a recheck', 1);
          expect((await send(alex, [reopen, plan])).map((r) => [r['status'], r['details']]), [
            ['accepted', null],
            ['accepted', null],
          ]);
          final edited = (
            noteId: ours.note.noteId,
            encounterId: ours.note.encounterId,
            patientId: ours.note.patientId,
            summary: ours.note.summary,
            type: ours.note.type,
            answers: const <String, Object?>{'care.plan': 'Demo: rest, fluids and a recheck'},
          );
          final again = signoff(alex, edited, 'complete');
          expect((await send(alex, [again])).map((r) => (r['details']! as Map)['effect']), ['completed']);
          final old = signoff(alex, ours.note, 'complete');
          final fresh = signoff(alex, edited, 'complete');
          expect((await send(alex, [old, fresh])).map((r) => (r['details']! as Map)['hashMatches']), [false, true]);
        },
      );

      test(
        'a sign-off from someone who does not act as the author is stored with no effect, and the sender is told',
        () async {
          server.credentials[blair] = 'resident';
          final ours = chartedVisit(alex);
          final theirs = signoff(blair, ours.note, 'sign');
          // Whether a hash matches is told to the author only: to Blair it would check any guess (RD-2).
          final guess = signoff(blair, ours.note, 'sign', hash: 'ab' * 32);
          expect(await send(blair, [theirs, guess]), [
            noEffect(theirs, 'not_author', 'draft', 'not_needed', null),
            noEffect(guess, 'not_author', 'draft', 'not_needed', null),
          ]);
          expect(server.records[theirs['recordId']]!.author, blair);
          expect(noticesOn(ours.note.noteId), [
            '$blair change_not_applied $entityNote',
            '$blair change_not_applied $entityNote',
          ]);

          // Assigned to Blair after Alex left (3.8): Blair acts as the author now, and Alex no longer does.
          server.records[ours.note.noteId]!.assignedTo = blair;
          final flags = signoff(alex, ours.flags, 'sign');
          final writers = signoff(alex, ours.note, 'sign');
          expect(await send(alex, [flags, writers]), [
            applied(flags, 'signed', 'signed', 'not_needed'),
            noEffect(writers, 'not_author', 'draft', 'not_needed', null),
          ]);
          final assignees = signoff(blair, ours.note, 'sign');
          expect(await send(blair, [assignees]), [applied(assignees, 'signed', 'signed', 'waiting')]);
          // On a finished note too: the first writer, no longer the author, is not told whether it matches.
          final late = signoff(alex, ours.note, 'sign');
          expect(await send(alex, [late]), [noEffect(late, 'already_finished', 'signed', 'waiting', null)]);
          expect(
            [server.records[ours.note.noteId]!.completedBy, server.records[ours.note.noteId]!.signoffId],
            [blair, assignees['recordId']],
          );
        },
      );

      test('content_changed, incomplete and red_flags_first, each fixed by sending the same record again', () async {
        final visit = visitOf(patientId: patient);
        // The Red flags note the app added, its red-flag question not answered yet. (Not empty: an
        // empty draft's sign-off changes nothing, as below.)
        final flags = noteHeld(visit, testRedFlags, const {'flags.note': 'Demo: asked, no answer yet'});
        final note = noteHeld(visit, testMedical, const {'care.plan': 'Demo: rest'});
        final noteFirst = signoff(alex, note, 'sign', hash: 'cd' * 32);
        final flagsFirst = signoff(alex, flags, 'sign');
        expect(await send(alex, [noteFirst, flagsFirst]), [refused('content_changed'), refused('incomplete')]);
        final noteSecond = again(alex, note, 'sign', noteFirst);
        expect(await send(alex, [noteSecond]), [refused('red_flags_first')]);
        for (final n in [flags, note]) {
          expect(server.records[n.noteId]!.fields['status']!.value, 'draft');
        }
        for (final c in [noteFirst, flagsFirst]) {
          expect(server.records[c['recordId']], isNull);
        }

        // One Complete fixes them all: the red-flag answer, then the Red flags note first.
        final answer = setOn(entityNote, flags.noteId, 'data.flags.any', 'no', 0);
        final answered = (
          noteId: flags.noteId,
          encounterId: visit,
          patientId: patient,
          summary: null,
          type: testRedFlags,
          answers: const <String, Object?>{'flags.note': 'Demo: asked, no answer yet', 'flags.any': 'no'},
        );
        final flagsFix = again(alex, answered, 'sign', flagsFirst);
        final noteFix = again(alex, note, 'sign', noteSecond);
        expect(await send(alex, [answer, flagsFix, noteFix]), [
          taken(answer, 1),
          applied(flagsFix, 'signed', 'signed', 'not_needed'),
          applied(noteFix, 'signed', 'signed', 'not_needed'),
        ]);
        expect(
          [
            for (final c in [noteFirst, flagsFirst, noteSecond]) server.receipts[c['changeId']]!.resolved,
          ],
          [true, true, true],
        );
      });

      // sync-signoffs.test.ts, review finding SFN-7 as the coordinator decided.
      test('an empty draft’s sign-off changes nothing, and so settles the refusal of an earlier one', () async {
        final visit = visitOf(patientId: patient);
        final note = noteHeld(visit, testMedical, const {'care.plan': 'Demo: rest'});
        final first = signoff(alex, note, 'sign', hash: 'cd' * 32);
        expect(await send(alex, [first]), [refused('content_changed')]);
        final blank = setOn(entityNote, note.noteId, 'data.care.plan', null, 1);
        final removed = (
          noteId: note.noteId,
          encounterId: visit,
          patientId: patient,
          summary: null,
          type: testMedical,
          answers: const <String, Object?>{'care.plan': null},
        );
        final fix = again(alex, removed, 'sign', first);
        expect(await send(alex, [blank, fix]), [taken(blank, 2), noEffect(fix, 'empty', 'draft', 'not_needed', true)]);
        expect(server.records[note.noteId]!.fields['status']!.value, 'draft');
        expect(server.records[note.noteId]!.completedAt, isNull);
        expect(server.records[fix['recordId']]!.status, 'none');
        expect(noticesOn(note.noteId), isEmpty);
        expect(server.receipts[first['changeId']]!.resolved, isTrue);
      });

      test('only a finished Red flags note of the visit counts, and a Non-Medical note never waits for one', () async {
        final elsewhere = chartedVisit(alex);
        expect(
          (await send(alex, [signoff(alex, elsewhere.flags, 'sign')])).single['details'],
          containsPair('effect', 'signed'),
        );
        // This visit's Red flags note is answered but not finished; another visit's is finished.
        final here = chartedVisit(alex);
        final social = noteHeld(here.visit, testNote, const {'care.plan': 'Demo: housing list'});
        final medical = signoff(alex, here.note, 'complete');
        final nonMedical = signoff(alex, social, 'complete');
        expect(await send(alex, [medical, nonMedical]), [
          refused('red_flags_first'),
          applied(nonMedical, 'completed', 'completed', 'not_needed'),
        ]);
        // A completed Red flags note is finished: one that waits for a co-signer counts.
        final flags = signoff(alex, here.flags, 'complete');
        final fix = again(alex, here.note, 'sign', medical);
        expect(await send(alex, [flags, fix]), [
          applied(flags, 'completed', 'completed', 'not_needed'),
          applied(fix, 'signed', 'signed', 'not_needed'),
        ]);
      });

      test('a note with no version has no type to hash it by: definition_error, and the queue goes on', () async {
        final visit = visitOf();
        final preview = noteHeld(visit, testNote, const {});
        server.records[preview.noteId]!.attributes['noteTypeVersion'] = null;
        final stuck = signoff(alex, preview, 'complete', hash: 'ef' * 32);
        final next = signoff(alex, noteHeld(visit, testNote, const {'care.plan': 'Demo: rest'}), 'complete');
        expect(await send(alex, [stuck, next]), [
          refused('definition_error'),
          applied(next, 'completed', 'completed', 'not_needed'),
        ]);
        expect(server.records[stuck['recordId']], isNull);
      });

      group('the content hash (lifecycle 4.5)', () {
        test('covers the visit’s patient and summary: a sign-off on what changed since is refused, and the same record sent again is taken', () async {
          final visit = visitOf(patientId: patient);
          final summary = setOn(entityEncounter, visit, 'summary', 'Demo: seen by the river', 0);
          expect(await send(alex, [summary]), [taken(summary, 1)]);
          final flags = noteHeld(visit, testRedFlags, const {'flags.any': 'no'});
          final note = noteHeld(visit, testMedical, const {'care.plan': 'Demo: rest'});
          // Blair rewrites the summary while every note is a draft: the draft rule takes it.
          final rewrite = setOn(entityEncounter, visit, 'summary', 'Demo: seen by the bridge', 1);
          expect(await send(blair, [rewrite]), [taken(rewrite, 2)]);
          final stale = [signoff(alex, flags, 'sign'), signoff(alex, note, 'sign')];
          expect(await send(alex, stale), [refused('content_changed'), refused('content_changed')]);
          expect(server.records[note.noteId]!.fields['status']!.value, 'draft');

          // The person looks again and completes: the phone sends the same records with the new hash.
          Held seen(Held n) => (
            noteId: n.noteId,
            encounterId: n.encounterId,
            patientId: n.patientId,
            summary: 'Demo: seen by the bridge',
            type: n.type,
            answers: n.answers,
          );
          final fixes = [again(alex, seen(flags), 'sign', stale[0]), again(alex, seen(note), 'sign', stale[1])];
          expect(await send(alex, fixes), [for (final c in fixes) applied(c, 'signed', 'signed', 'not_needed')]);
          expect([for (final c in stale) server.receipts[c['changeId']]!.resolved], [true, true]);

          // A visit moved to another patient between what was seen and what is held: refused too.
          final moved = chartedVisit(alex);
          final other = server.seedPatient();
          final move = setOn(entityEncounter, moved.visit, 'patientId', other, 1);
          expect(await send(blair, [move]), [taken(move, 2)]);
          final old = signoff(alex, moved.flags, 'sign');
          expect(await send(alex, [old]), [refused('content_changed')]);
          final f = moved.flags;
          final fixed = again(
            alex,
            (
              noteId: f.noteId,
              encounterId: f.encounterId,
              patientId: other,
              summary: f.summary,
              type: f.type,
              answers: f.answers,
            ),
            'sign',
            old,
          );
          expect(await send(alex, [fixed]), [applied(fixed, 'signed', 'signed', 'not_needed')]);
        });

        test(
          'is taken over the answers that count, and a finished note keeps only those, each one dropped in its history',
          () async {
            const at = '2026-10-20T14:40:00.000Z';
            String entry(int n) => 'rows.e${'$n'.padLeft(7, '0')}';
            final visit = visitOf(patientId: patient);
            final flags = noteHeld(visit, testRedFlags, const {'flags.any': 'no'});
            final answers = <String, Object?>{
              'care.plan': 'Demo: dress daily',
              // A clear holds no answer.
              'care.followup': null,
              // Hidden while "Nothing more" is ticked.
              'more.none': true,
              'more.detail': 'Demo: one more thing',
              // A removed entry, and one that is there.
              '${entry(1)}.entryAt': at,
              '${entry(1)}.n': 3,
              '${entry(1)}.entryRemoved': true,
              '${entry(2)}.entryAt': at,
              '${entry(2)}.n': 4,
            };
            final note = noteHeld(visit, testMedical, answers);
            // A teammate's answer that does not count changes nothing that is signed.
            final hidden = setOn(entityNote, note.noteId, 'data.more.detail', 'Demo: from Blair', 1);
            expect((await send(blair, [hidden])).single['details'], {'notCounted': 'hidden_field'});
            final signs = [signoff(alex, flags, 'sign'), signoff(alex, note, 'sign')];
            expect(await send(alex, signs), [for (final c in signs) applied(c, 'signed', 'signed', 'not_needed')]);

            final fields = server.records[note.noteId]!.fields;
            expect(
              {
                for (final MapEntry(:key, :value) in fields.entries)
                  if (key.startsWith('data.') && value.value != null) key.substring(5): value.value,
              },
              {'care.plan': 'Demo: dress daily', 'more.none': true, '${entry(2)}.entryAt': at, '${entry(2)}.n': 4},
            );
            final dropped = {
              'care.followup': null,
              'more.detail': 'Demo: from Blair',
              '${entry(1)}.entryAt': at,
              '${entry(1)}.n': 3,
              '${entry(1)}.entryRemoved': true,
            };
            expect(
              {for (final path in dropped.keys) path: fields['data.$path']!.version},
              {for (final path in dropped.keys) path: path == 'more.detail' ? 3 : 2},
            );
            expect(
              {
                for (final h in server.history)
                  if (h['recordId'] == note.noteId &&
                      h['changeId'] == signs[1]['changeId'] &&
                      (h['field']! as String).startsWith('data.'))
                    (h['field']! as String).substring(5): [h['value'], h['previous']],
              },
              {
                for (final MapEntry(:key, :value) in dropped.entries) key: [null, value],
              },
            );
          },
        );

        test('every case of note-content-hash.json: the hash a sign-off is checked against, and what a finished note keeps', () async {
          final file = vectors('note-content-hash');
          final definitions = vectors('forms-conformance')['definitions']! as Map<String, Object?>;
          final cases = (file['cases']! as List<Object?>).cast<Map<String, Object?>>();
          expect(cases.length, greaterThanOrEqualTo(21));
          for (final c in cases) {
            final reason = c['name']! as String;
            final definition = definitions[c['definition']]! as Map<String, Object?>;
            final type = (key: definition['key']! as String, version: definition['version']! as int);
            server.noteTypes[(type.key, type.version)] = definition;
            final patientId = c['patientId'] as String?;
            final encounterId = c['encounterId']! as String;
            final noteId = c['noteId']! as String;
            // The note as the database holds it, each answer as stored: some the type refuses, or
            // that would not count.
            server.records.remove(noteId);
            if (!server.records.containsKey(encounterId)) {
              if (patientId != null && !server.records.containsKey(patientId)) server.seedPatient(id: patientId);
              server.seed(entityEncounter, {'kind': 'medical', 'patientId': ?patientId}, id: encounterId, by: alex);
            }
            server.records[encounterId]!.fields
              ..['patientId'] = FakeField(patientId, 1, alex, null, null)
              ..['summary'] = FakeField(c['summary'], 1, alex, null, null);
            final medical = !(definition['kinds']! as List<Object?>).contains('non_medical');
            server.records[noteId] = FakeRecord(
              id: noteId,
              entity: entityNote,
              author: alex,
              attributes: {'encounterId': encounterId, 'noteTypeKey': type.key, 'noteTypeVersion': type.version},
              fields: {
                'status': FakeField('draft', 1, alex, null, null),
                for (final MapEntry(:key, :value) in (c['answers']! as Map<String, Object?>).entries)
                  'data.$key': FakeField(value, 1, alex, null, null),
              },
            )..medical = medical;
            final held = (
              noteId: noteId,
              encounterId: encounterId,
              patientId: patientId,
              summary: c['summary'] as String?,
              type: type,
              answers: c['answers']! as Map<String, Object?>,
            );
            final wrong = signoff(alex, held, 'complete', hash: c['hash'] == 'ab' * 32 ? 'cd' * 32 : 'ab' * 32);
            expect(await send(alex, [wrong]), [refused('content_changed')], reason: reason);
            final right = signoff(alex, held, 'complete', hash: c['hash']! as String);
            final [answer] = await send(alex, [right]);
            // Past the hash, the note may still ask for an answer or for its Red flags note first.
            expect(answer['details'], isNot({'problem': 'content_changed'}), reason: reason);
            if (answer['status'] == 'accepted') {
              expect(
                {
                  for (final MapEntry(:key, :value) in server.records[noteId]!.fields.entries)
                    if (key.startsWith('data.') && value.value != null) key.substring(5): value.value,
                },
                c['effective'],
                reason: reason,
              );
            }
          }
        });
      });

      group('the credential a sign-off is recorded under, and the Medical gate (lifecycle 3.5, 4.2)', () {
        test('every case of signed-under.json, as the fake finds a credential', () {
          final cases = (vectors('signed-under')['cases']! as List<Object?>).cast<Map<String, Object?>>();
          expect(cases.length, greaterThanOrEqualTo(38));
          expect(FakeSyncServer.capabilities.keys.toSet(), credentials);
          for (final c in cases) {
            final input = c['input']! as Map<String, Object?>;
            final expected = c['expected']! as Map<String, Object?>;
            SignedUnder found() => FakeSyncServer.signedUnder(
              current: (input['current']! as Map<String, Object?>)['credential']! as String,
              laterChanges: [
                for (final change in (input['laterChanges']! as List<Object?>).cast<Map<String, Object?>>())
                  (
                    changedAt: change['changedAt']! as String,
                    oldCredential: (change['oldValue']! as Map<String, Object?>)['credential']! as String,
                  ),
              ],
              signedAt: input['signedAt']! as String,
              receivedAt: input['receivedAt']! as String,
              clockVerified: input['clockVerified']! as bool,
              notBefore: input['notBefore']! as String,
              claimed: input['claimed'] as String?,
            );
            if (expected['throws'] case final String message) {
              expect(
                found,
                throwsA(isA<StateError>().having((e) => e.message, 'message', message)),
                reason: c['name'] as String,
              );
              continue;
            }
            final f = found();
            expect(
              [f.credential, f.timeTrusted, f.canSign, f.needsAttestation, f.claimDiffers],
              [
                for (final k in ['credential', 'timeTrusted', 'canSign', 'needsAttestation', 'claimDiffers'])
                  expected[k],
              ],
              reason: c['name'] as String,
            );
          }
        });

        test('a signature’s time is the clock-corrected one; the phone’s own time is kept beside it', () async {
          final charted = chartedVisit(alex);
          expect((await send(alex, [signoff(alex, charted.flags, 'sign')])).single['status'], 'accepted');
          // The phone's clock runs three hours slow; its last measured offset corrects it.
          final corrected = now.toIso8601String();
          final device = now.subtract(const Duration(hours: 3)).toIso8601String();
          final sign = signoff(alex, charted.note, 'sign')
            ..['deviceTime'] = device
            ..['correctedTime'] = corrected;
          expect(await send(alex, [sign]), [applied(sign, 'signed', 'signed', 'not_needed')]);
          final row = server.records[sign['recordId']]!;
          expect([row.attributes['signedAt'], row.attributes['signerCredential']], [corrected, 'attending']);
          expect(server.records[charted.note.noteId]!.completedAt, corrected);
        });

        test('a note whose create was held is believed from when the server received the create, not when an admin accepted it', () async {
          final visit = visitOf(patientId: patient);
          server.finishNote(noteHeld(visit, testRedFlags, const {'flags.any': 'no'}).noteId);
          // Alex's credential is lowered while the phone is offline; the Medical note's create is held.
          server.changeCredential(alex, 'none', at: now.subtract(const Duration(minutes: 40)));
          const answers = {'care.plan': 'Demo: rest'};
          final create = change(entityNote, 'create', noteValue(visit, testMedical, answers));
          expect((await send(alex, [create])).single['reason'], 'permission');
          // Received half an hour before the admin's accept, which this server's fixed clock dates now.
          server.heldAt[create['changeId']! as String] = now.subtract(const Duration(minutes: 30));
          // Signed offline while holding none; then an admin restores the credential.
          final held = (
            noteId: create['recordId']! as String,
            encounterId: visit,
            patientId: patient as String?,
            summary: null as String?,
            type: testMedical,
            answers: answers,
          );
          final sign = signoff(
            alex,
            held,
            'sign',
            claimed: 'attending',
            at: now.subtract(const Duration(minutes: 20)).toIso8601String(),
          );
          server.changeCredential(alex, 'attending', at: now.subtract(const Duration(minutes: 10)));
          // The sign-off waits with its note, and an admin accepts both.
          expect((await send(alex, [sign])).single['reason'], 'awaiting_review');
          expect(server.acceptHeld(create['changeId']! as String)['status'], 'accepted');
          expect(server.acceptHeld(sign['changeId']! as String)['status'], 'accepted');
          // Signed after the server had the note, so the time is believed: none signs nothing.
          final row = server.records[sign['recordId']]!;
          expect([row.status, row.attributes['signerCredential']], ['saved_unsigned', 'none']);
        });

        test(
          'signed Monday, promoted Tuesday, synced Wednesday: the signature keeps the credential it was signed under',
          () async {
            server.credentials[blair] = 'resident';
            final synced = chartedVisit(blair);
            final unverified = chartedVisit(blair);
            // Monday: the drafts reach the server, then Blair completes them offline.
            final monday = now.add(const Duration(hours: 1)).toIso8601String();
            final flags = signoff(blair, synced.flags, 'sign', at: monday);
            final note = signoff(blair, synced.note, 'sign', at: monday);
            // A phone that could not check its clock: its time is its own word, and not believed.
            final unchecked = [
              signoff(blair, unverified.flags, 'sign', at: monday, clockVerified: false),
              signoff(blair, unverified.note, 'sign', at: monday, clockVerified: false),
            ];
            // Tuesday: an admin makes Blair an attending.
            server.changeCredential(blair, 'attending', at: now.add(const Duration(days: 1)));
            // Wednesday: everything syncs, and a whole visit charted offline reaches the server.
            final wednesday = now.add(const Duration(days: 2));
            server.now = () => wednesday;
            Future<List<Map<String, Object?>>> sync(List<Map<String, Object?>> changes) async =>
                results(await push(blair, 'dev-$blair', changes, clock: wednesday));
            expect(await sync([flags, note]), [
              applied(flags, 'signed', 'signed', 'waiting'),
              applied(note, 'signed', 'signed', 'waiting'),
            ]);
            expect(
              server.records[note['recordId']]!.attributes,
              allOf(
                containsPair('signerCredential', 'resident'),
                containsPair('claimedCredential', 'resident'),
                containsPair('needsAttestation', true),
                containsPair('signedAt', monday),
              ),
            );
            expect(await sync(unchecked), [for (final c in unchecked) applied(c, 'signed', 'signed', 'waiting')]);
            expect(
              server.records[unchecked[1]['recordId']]!.attributes,
              allOf(containsPair('signerCredential', 'attending'), containsPair('clockVerified', false)),
            );
            // The note reached the server after the time the signature claims: that time is not
            // believed, so the credential is the one held now, and the claim keeps it waiting.
            final offline = chartedVisit(blair);
            final early = signoff(blair, offline.flags, 'sign', at: monday, claimed: 'resident');
            final late = signoff(blair, offline.note, 'sign', at: monday, claimed: 'resident');
            expect(await sync([early, late]), [
              applied(early, 'signed', 'signed', 'waiting'),
              applied(late, 'signed', 'signed', 'waiting'),
            ]);
            expect(server.records[late['recordId']]!.attributes, containsPair('signerCredential', 'attending'));
          },
        );

        test('a credential lowered while the phone was offline holds the sign-off; an admin’s accept records it as it was signed', () async {
          server.credentials[dana] = 'np';
          final charted = chartedVisit(dana);
          final signs = [signoff(dana, charted.flags, 'sign'), signoff(dana, charted.note, 'sign')];
          server.changeCredential(dana, 'chw', at: now.add(const Duration(minutes: 1)));
          expect(await send(dana, signs), [for (final c in signs) heldOnly(c)]);
          for (final c in signs) {
            expect(server.records[c['recordId']], isNull);
            expect(server.acceptHeld(c['changeId']! as String, by: admin)['status'], 'accepted');
          }
          final n = server.records[charted.note.noteId]!;
          expect([n.fields['status']!.value, n.attestation], ['signed', 'waiting']);
          expect(
            server.records[signs[1]['recordId']]!.attributes,
            allOf(containsPair('signerCredential', 'np'), containsPair('needsAttestation', true)),
          );
          expect(server.records[signs[1]['recordId']]!.author, dana);
        });

        test('a held sign-off that will not reach the chart tells its sender the note needs completing again: rejected, or refused on accept as the note changed', () async {
          // Review finding NOT-12: the phone let go of the sign-off when it was held.
          server.credentials[dana] = 'np';
          final changed = chartedVisit(dana);
          final other = chartedVisit(dana);
          final sent = [
            signoff(dana, other.flags, 'sign'),
            signoff(dana, changed.note, 'sign'),
            signoff(dana, other.note, 'sign'),
            // Not a sign-off: rejected, it tells nobody anything.
            setOn(entityNote, other.note.noteId, 'data.care.plan', 'Demo: fluids and rest', 1),
          ];
          server.changeCredential(dana, 'chw', at: now.add(const Duration(minutes: 1)));
          expect(await send(dana, sent), [for (final c in sent) heldOnly(c)]);
          // A teammate rewrites the visit's summary while every note is a draft: the note no longer
          // matches what Dana signed.
          final rewrite = setOn(entityEncounter, changed.visit, 'summary', 'Demo: seen by the bridge', 0);
          expect(
            [
              for (final r in await send(alex, [rewrite])) r['status'],
            ],
            ['accepted'],
          );
          // On the held sign-off, by a kind of its own: the phone words it with no state of its own (SRC-2).
          final told = ['$dana signoff_not_applied $entitySignoff'];
          String id(Map<String, Object?> c) => c['recordId']! as String;

          // Accepted: on the chart, and nobody is told anything.
          expect(server.acceptHeld(sent[0]['changeId']! as String, by: admin)['status'], 'accepted');
          expect(noticesOn(id(sent[0])), isEmpty);
          expect(noticesOn(other.flags.noteId), isEmpty);
          // Refused on accept, as the note changed: still held, and Dana is told the note needs completing.
          expect(server.acceptHeld(sent[1]['changeId']! as String, by: admin), refused('content_changed'));
          expect(server.held.keys, contains(sent[1]['changeId']));
          expect(server.records[changed.note.noteId]!.fields['status']!.value, 'draft');
          expect(noticesOn(id(sent[1])), told);
          expect(noticesOn(changed.note.noteId), isEmpty);
          // Rejected then: that sign-off was told already.
          server.rejectHeld(sent[1]['changeId']! as String);
          expect(noticesOn(id(sent[1])), told);
          // A held change that is not a sign-off, rejected, tells nobody; a held sign-off, rejected, its sender.
          server.rejectHeld(sent[3]['changeId']! as String);
          expect(noticesOn(id(sent[3])), isEmpty);
          server.rejectHeld(sent[2]['changeId']! as String);
          expect(noticesOn(id(sent[2])), told);
          expect(noticesOn(other.note.noteId), isEmpty);
          expect(server.records[other.note.noteId]!.fields['status']!.value, 'draft');
        });

        test('an addendum or a correction held behind a held sign-off a reviewer rejects is accepted as if it named none, and so is one sent later', () async {
          // Review finding PS-2.
          server.credentials[dana] = 'np';
          final v = chartedVisit(dana);
          final s1 = signoff(dana, v.flags, 'sign');
          final s2 = signoff(dana, v.note, 'sign');
          final add = change(entityAddendum, 'create', {
            'encounterId': v.visit,
            'noteId': null,
            'text': 'Demo: added to the assessment',
            'signoffId': s1['recordId'],
          });
          final fix = change(entityCorrection, 'create', {
            'noteId': v.note.noteId,
            'changes': [
              {'field': 'data.care.plan', 'newValue': 'Demo: rest, fluids and a recheck', 'baseVersion': 1},
            ],
            'reason': 'Demo: the recheck was left out',
            'requestedByPatient': false,
            'declined': false,
            'claimedCredential': null,
            'signoffId': s2['recordId'],
          });
          server.changeCredential(dana, 'chw', at: now.add(const Duration(minutes: 1)));
          expect(
            [
              for (final r in await send(dana, [s1, s2, add, fix])) [r['status'], r['reason'], r['quarantined']],
            ],
            [
              ['rejected', 'permission', true],
              ['rejected', 'permission', true],
              ['rejected', 'awaiting_review', true],
              ['rejected', 'awaiting_review', true],
            ],
          );
          server
            ..rejectHeld(s1['changeId']! as String)
            ..rejectHeld(s2['changeId']! as String);
          expect(server.acceptHeld(add['changeId']! as String, by: admin)['status'], 'accepted');
          expect(server.acceptHeld(fix['changeId']! as String, by: admin)['status'], 'accepted');
          final addendum = server.records[add['recordId']]!;
          expect([addendum.attributes['noteId'], addendum.attributes['text']], [null, 'Demo: added to the assessment']);
          expect(server.records[fix['recordId']]!.status, 'draft_edit');
          final note = server.records[v.note.noteId]!;
          expect(
            [note.fields['status']!.value, note.fields['data.care.plan']!.value],
            ['draft', 'Demo: rest, fluids and a recheck'],
          );
          // One sent later, naming a sign-off a reviewer rejected, is taken the same way.
          final later = change(entityAddendum, 'create', {
            'encounterId': v.visit,
            'noteId': v.note.noteId,
            'text': 'Demo: written later',
            'signoffId': s2['recordId'],
          });
          expect(
            [
              for (final r in await send(dana, [later])) r['status'],
            ],
            ['accepted'],
          );
          // A sign-off that is simply not on the chart, rejected by no reviewer, is still a missing parent.
          final unknown = change(entityAddendum, 'create', {
            'encounterId': v.visit,
            'noteId': v.note.noteId,
            'text': 'Demo: names nothing known',
            'signoffId': '00000000-0000-4000-8000-0000000000ff',
          });
          expect(await send(dana, [unknown]), [
            allOf(
              containsPair('status', 'rejected'),
              containsPair('reason', 'stale_reference'),
              containsPair('details', {'problem': 'note_signoff_missing'}),
            ),
          ]);
        });

        // services/api/test/sync-signoffs.test.ts, 'a held correction refused at accept, or rejected,
        // tells its sender, naming the note, with no text of it' (review finding VS-6).
        test('a held correction refused at accept, or rejected, tells its sender, naming the note', () async {
          server.credentials[dana] = 'np';
          final v = chartedVisit(dana);
          final s1 = signoff(dana, v.flags, 'sign');
          final s2 = signoff(dana, v.note, 'sign');
          Map<String, Object?> correction(String plan) => change(entityCorrection, 'create', {
            'noteId': v.note.noteId,
            'changes': [
              {'field': 'data.care.plan', 'newValue': plan, 'baseVersion': 1},
            ],
            'reason': 'Demo: the recheck was left out',
            'requestedByPatient': false,
            'declined': false,
            'claimedCredential': null,
            'signoffId': s2['recordId'],
          });
          String id(Map<String, Object?> c) => c['recordId']! as String;
          final fix = correction('Demo: rest, fluids and a recheck');
          server.changeCredential(dana, 'chw', at: now.add(const Duration(minutes: 1)));
          expect(
            [
              for (final r in await send(dana, [s1, s2, fix])) [r['status'], r['reason']],
            ],
            [
              ['rejected', 'permission'],
              ['rejected', 'permission'],
              ['rejected', 'awaiting_review'],
            ],
          );
          server
            ..rejectHeld(s1['changeId']! as String)
            ..rejectHeld(s2['changeId']! as String)
            // A teammate edits the draft's answer: the correction's version is gone.
            ..serverEdit(v.note.noteId, 'data.care.plan', 'Demo: teammate plan', by: alex);
          expect(
            server.acceptHeld(fix['changeId']! as String, by: admin)['details'],
            containsPair('problem', 'field_changed'),
          );
          final told = ['$dana correction_not_applied $entityCorrection'];
          expect(noticesOn(id(fix)), told);
          expect(server.notices.where((n) => n.recordId == id(fix)).map((n) => n.noteId), [v.note.noteId]);
          server.rejectHeld(fix['changeId']! as String);
          expect(noticesOn(id(fix)), told);
          // A held correction rejected outright tells its sender too.
          final again = correction('Demo: rest and a recheck');
          await send(dana, [again]);
          server.rejectHeld(again['changeId']! as String);
          expect(noticesOn(id(again)), ['$dana correction_not_applied $entityCorrection']);
        });

        test('each held sign-off is told once, whether or not an earlier notice was read', () async {
          // Review findings SRC-1 and SRC-5: told by note, a second held Complete rejected before the
          // phone's read of the first notice arrived told nobody, and a late reject of the first one was
          // taken by the phone for the second, still held.
          server.credentials[dana] = 'np';
          final charted = chartedVisit(dana);
          server.changeCredential(dana, 'chw', at: now.add(const Duration(minutes: 1)));
          List<(String, String, bool)> toldOf(Map<String, Object?> c) => [
            for (final n in server.notices)
              if (n.userId == dana && n.recordId == c['recordId']) (n.kind, n.entity, n.readAt != null),
          ];
          const once = ('signoff_not_applied', entitySignoff, false);
          Future<Map<String, Object?>> held() async {
            // Signed as the phone's saved profile still shows Dana: a nurse practitioner.
            final s = signoff(dana, charted.flags, 'sign', claimed: 'np');
            expect(await send(dana, [s]), [heldOnly(s)]);
            return s;
          }

          // Held, rejected: told. Completed again, held again, and rejected before the first notice is
          // read: told again, on the second sign-off.
          final first = await held();
          server.rejectHeld(first['changeId']! as String);
          final second = await held();
          server.rejectHeld(second['changeId']! as String);
          expect(toldOf(first), [once]);
          expect(toldOf(second), [once]);
          expect(noticesOn(charted.flags.noteId), isEmpty);

          // Held, its accept refused as the note changed: told, and the person reads it.
          final third = await held();
          final edit = setOn(entityEncounter, charted.visit, 'summary', 'Demo: seen at the bridge', 0);
          expect(
            [
              for (final r in await send(alex, [edit])) r['status'],
            ],
            ['accepted'],
          );
          expect(server.acceptHeld(third['changeId']! as String, by: admin), refused('content_changed'));
          server.notices.singleWhere((n) => n.recordId == third['recordId']).readAt = now;
          // Completed again and held: still pending, a later sign-off of the same note.
          final fourth = await held();
          // The reviewer rejects the third later, as the refused accept invites: that sign-off was told
          // already, read or not, and nothing names the fourth, which is still held.
          server.rejectHeld(third['changeId']! as String);
          expect(toldOf(third), [('signoff_not_applied', entitySignoff, true)]);
          expect(toldOf(fourth), isEmpty);
          expect(server.held.keys, contains(fourth['changeId']));
        });

        test(
          'a held sign-off’s notice names its note, rejected or refused on accept; no other notice names one',
          () async {
            // D104: the notice names the held sign-off, which waits in the review queue and is never in
            // the sync read, so a phone that never held it finds the note by the notice alone.
            server.credentials[dana] = 'np';
            final rejected = chartedVisit(dana);
            final changed = chartedVisit(dana);
            final sent = [signoff(dana, rejected.flags, 'sign'), signoff(dana, changed.flags, 'sign')];
            server.changeCredential(dana, 'chw', at: now.add(const Duration(minutes: 1)));
            expect(await send(dana, sent), [for (final c in sent) heldOnly(c)]);
            // A teammate rewrites one visit's summary, so its Red flags note no longer matches what Dana
            // signed, and signs Dana's other note of it, which tells Alex about that note.
            final rewrite = setOn(entityEncounter, changed.visit, 'summary', 'Demo: seen under the bridge', 0);
            final theirs = signoff(alex, changed.note, 'sign');
            expect(
              [
                for (final r in await send(alex, [rewrite, theirs])) r['status'],
              ],
              ['accepted', 'accepted'],
            );
            server.rejectHeld(sent[0]['changeId']! as String);
            expect(server.acceptHeld(sent[1]['changeId']! as String, by: admin), refused('content_changed'));

            Future<List<(String, String?, String?, String?)>> listed(String user) async => [
              for (final n in await as(user).listNotices()) (n.kind, n.entity, n.recordId, n.noteId),
            ];
            // Newest first: the refused accept's, then the reject's.
            expect(await listed(dana), [
              ('signoff_not_applied', entitySignoff, sent[1]['recordId'], changed.flags.noteId),
              ('signoff_not_applied', entitySignoff, sent[0]['recordId'], rejected.flags.noteId),
            ]);
            expect(await listed(alex), [('change_not_applied', entityNote, changed.note.noteId, null)]);
            // Of every notice written here, only a held sign-off's names a note.
            expect({for (final n in server.notices.where((n) => n.noteId != null)) n.kind}, {'signoff_not_applied'});
          },
        );

        test(
          'a held sign-off’s time is checked against when its push arrived, not when an admin accepted it',
          () async {
            server.credentials[dana] = 'np';
            final charted = chartedVisit(dana);
            expect(
              (await send(dana, [signoff(dana, charted.flags, 'sign')])).single['details'],
              containsPair('effect', 'signed'),
            );
            final sign = signoff(dana, charted.note, 'sign');
            server.changeCredential(dana, 'chw', at: now.add(const Duration(minutes: 1)));
            expect(await send(dana, [sign]), [heldOnly(sign)]);
            // As if the push had arrived ten minutes before the time its signature claims: a phone clock
            // running ahead. Accepted now, that time would be believed; it was not when it arrived.
            server.heldAt[sign['changeId']! as String] = now.subtract(const Duration(minutes: 10));
            expect(server.acceptHeld(sign['changeId']! as String, by: admin)['status'], 'accepted');
            // So the credential is the one held now, which cannot sign.
            expect(
              server.records[sign['recordId']]!.attributes,
              allOf(containsPair('effect', 'saved_unsigned'), containsPair('signerCredential', 'chw')),
            );
            expect(server.records[charted.note.noteId]!.signoffId, isNull);
          },
        );
      });
    });

    // Rule 9: services/api/test/sync-corrections.test.ts, 'addenda (lifecycle 4.7)'.
    group('addenda (lifecycle 4.7)', () {
      Map<String, Object?> addendum(
        String encounterId,
        String? noteId, {
        String text = 'Demo: called back',
        String? at,
      }) => change(
        entityAddendum,
        'create',
        {'encounterId': encounterId, 'noteId': noteId, 'text': text, 'signoffId': null},
        more: {
          if (at != null) ...{'deviceTime': at, 'correctedTime': at},
        },
      );

      test('is taken in every state of its note, and below the visit itself, from anyone who charts', () async {
        final patient = server.seedPatient();
        final visit = visitOf(patientId: patient);
        final draft = noteOn(visit, type: testMedical);
        final completed = noteOn(visit);
        server.finishNote(completed);
        final signed = noteOn(visit, type: testMedical);
        server.finishNote(signed, status: 'signed');
        // Dana charts, and may not chart Medical: an addendum changes no note, so it needs no Medical credential.
        server.credentials[dana] = 'none';
        final addenda = [
          addendum(visit, draft),
          addendum(visit, completed),
          addendum(visit, signed),
          addendum(visit, null, text: 'Demo: the van ran late'),
        ];
        final answered = await send(dana, addenda);
        expect(answered, [for (final c in addenda) taken(c, 1)]);
        final made = server.records[addenda[2]['recordId']]!;
        expect(
          [made.status, made.author, made.attributes['noteId'], made.attributes['text']],
          ['written', dana, signed, 'Demo: called back'],
        );
        expect(
          [
            for (final id in [draft, completed, signed]) server.records[id]!.fields['status']!.value,
          ],
          ['draft', 'completed', 'signed'],
        );
        // Sent twice, it answers the same.
        expect(await send(dana, addenda), answered);
      });

      test('believes the time it was written only once the server had its visit (lifecycle 3.5)', () async {
        server.credentials[blair] = 'resident';
        server.changeCredential(blair, 'attending', at: now.subtract(const Duration(minutes: 30)));
        // A visit dated two hours back on the phone reaches the server only now.
        String back(int hours) => now.subtract(Duration(hours: hours)).toIso8601String();
        final create = change(
          entityEncounter,
          'create',
          {'kind': 'medical', 'patientId': server.seedPatient()},
          more: {'deviceTime': back(2), 'correctedTime': back(2)},
        );
        expect(await send(blair, [create]), [taken(create, 1)]);
        // Written an hour back, before the server knew of the visit: not believed, so the credential now.
        final written = addendum(create['recordId']! as String, null, at: back(1));
        expect(await send(blair, [written]), [taken(written, 1)]);
        expect(server.records[written['recordId']]!.attributes['authorCredential'], 'attending');
      });

      test('records its author as they were when it was written, as a signature does (lifecycle 3.5)', () async {
        server.credentials[blair] = 'resident';
        final visit = visitOf(patientId: server.seedPatient());
        final written = addendum(visit, null);
        server.changeCredential(blair, 'attending', at: now.add(const Duration(minutes: 1)));
        expect(await send(blair, [written]), [taken(written, 1)]);
        expect(server.records[written['recordId']]!.attributes['authorCredential'], 'resident');
      });

      test('names a note of its visit: another visit’s note answers stale_reference before the insert, as a missing one does', () async {
        final patient = server.seedPatient();
        final visit = visitOf(patientId: patient);
        final elsewhere = noteOn(visitOf(patientId: patient));
        final wrongVisit = addendum(visit, elsewhere);
        final missing = addendum(visit, uuid());
        expect(await send(alex, [wrongVisit, missing]), [
          for (final _ in [wrongVisit, missing])
            allOf(
              containsPair('status', 'rejected'),
              containsPair('reason', 'stale_reference'),
              containsPair('details', {'problem': 'encounter_note_missing'}),
            ),
        ]);
        expect(server.records[wrongVisit['recordId']], isNull);
      });
    });

    group('what an addendum and a correction name (lifecycle 4.7)', () {
      Matcher stale(String problem) => allOf(
        containsPair('status', 'rejected'),
        containsPair('reason', 'stale_reference'),
        containsPair('details', {'problem': problem}),
      );

      test('names a sign-off of its own note, or with no note of a note of its visit: any other is refused as a missing one is', () async {
        final patient = server.seedPatient();
        final visit = visitOf(patientId: patient);
        final other = visitOf(patientId: patient);
        final draft = noteOn(visit);
        final done = noteOn(visit);
        final ours = server.cosign(done, by: alex);
        final theirs = server.cosign(noteOn(other), by: alex);
        Map<String, Object?> naming(String? noteId, String signoffId) => change(entityAddendum, 'create', {
          'encounterId': visit,
          'noteId': noteId,
          'text': 'Demo: called back',
          'signoffId': signoffId,
        });
        final changes = [naming(draft, ours), naming(null, theirs), naming(done, ours), naming(null, ours)];
        final answers = await send(alex, changes);
        expect(answers.sublist(0, 2), [stale('note_signoff_missing'), stale('note_signoff_missing')]);
        expect([for (final r in answers.sublist(2)) r['status']], ['accepted', 'accepted']);
        expect([server.records[changes[0]['recordId']], server.records[changes[1]['recordId']]], [null, null]);
      });

      test(
        'names a sign-off of its own note: another note’s is refused as a missing one is, and the draft is not edited',
        () async {
          final visit = visitOf(patientId: server.seedPatient());
          final draft = server.seed(
            entityNote,
            noteValue(visit, testNote, const {'care.plan': 'Demo: before'}),
            by: alex,
          );
          final done = server.seed(entityNote, noteValue(visit, testNote, const {'care.plan': 'Demo: done'}), by: alex);
          final signed = server.cosign(done, by: alex);
          Map<String, Object?> correcting(String noteId, String newValue) => change(entityCorrection, 'create', {
            'noteId': noteId,
            'changes': [
              {'field': 'data.care.plan', 'newValue': newValue, 'baseVersion': 1},
            ],
            'reason': 'Demo: the wrong field was picked',
            'requestedByPatient': false,
            'declined': false,
            'claimedCredential': 'attending',
            'signoffId': signed,
          });
          final wrong = correcting(draft, 'Demo: after');
          final right = correcting(done, 'Demo: done today');
          final answers = await send(alex, [wrong, right]);
          expect(answers.first, stale('note_signoff_missing'));
          expect(answers.last['details'], containsPair('outcome', 'corrected'));
          expect(server.records[wrong['recordId']], isNull);
          expect(server.records[draft]!.fields['data.care.plan']!.value, 'Demo: before');
        },
      );
    });

    // Rule 10: services/api/test/sync-corrections.test.ts, 'corrections (lifecycle 3.6, 4.7)'. Dana
    // holds no credential, Alex is an attending, Blair a resident, Casey a student; the co-signer and
    // attester is the admin, an attending.
    group('corrections (lifecycle 3.6, 4.7)', () {
      late String patient;
      setUp(() {
        server.noteTypes[(testRedFlags.key, testRedFlags.version)] = redFlagsNoteType;
        patient = server.seedPatient();
        server.credentials
          ..[dana] = 'none'
          ..[blair] = 'resident'
          ..[casey] = 'student';
      });

      Map<String, Object?> answer(String path, Object? newValue, [int baseVersion = 1]) => {
        'field': 'data.$path',
        'newValue': newValue,
        'baseVersion': baseVersion,
      };
      Map<String, Object?> correction(
        String user,
        String noteId,
        List<Map<String, Object?>> changes, {
        String reason = 'Demo: the wrong field was picked',
        bool requestedByPatient = false,
        bool declined = false,
        String? recordId,
        String? supersedes,
      }) => change(
        entityCorrection,
        'create',
        {
          'noteId': noteId,
          'changes': changes,
          'reason': reason,
          'requestedByPatient': requestedByPatient,
          'declined': declined,
          'claimedCredential': server.credentialOf(user),
          'signoffId': null,
        },
        recordId: recordId,
        more: {'supersedes': ?supersedes},
      );
      Map<String, Object?> corrected(Map<String, Object?> c, String outcome, String status, String attestation) => {
        ...taken(c, 1),
        'details': {'outcome': outcome, 'status': status, 'attestation': attestation},
      };

      /// A Medical note of [by]'s, finished as a sign-off would leave it, after its visit's Red flags note.
      String finishedMedical(
        String by,
        String status, [
        Map<String, Object?> answers = const {'care.plan': 'Demo: rest and fluids'},
      ]) {
        final visit = visitOf(patientId: patient, by: by);
        server.finishNote(server.seed(entityNote, noteValue(visit, testRedFlags, const {'flags.any': 'no'}), by: by));
        final note = server.seed(entityNote, noteValue(visit, testMedical, answers), by: by);
        server.finishNote(note, status: status);
        if (status == 'signed') {
          server.records[note]!
            ..signoffId = uuid()
            ..attestation = server.credentialOf(by) == 'attending' ? 'not_needed' : 'waiting';
        }
        return note;
      }

      test('a finished note’s answers are corrected together: each written as corrected, the row keeps old and new, and the note shows the new', () async {
        final note = server.seed(
          entityNote,
          noteValue(visitOf(patientId: patient, by: dana), testNote, const {
            'care.plan': 'Demo: rest',
            'vitals.pulse': 80,
          }),
          by: dana,
        );
        server.finishNote(note);
        const reason = 'Demo: pulse taken twice, second reading';
        final fix = correction(dana, note, [
          answer('care.plan', 'Demo: rest and fluids'),
          answer('vitals.pulse', 88),
          // An answer the note did not hold is corrected in as well.
          answer('care.followup', 'Demo: clinic on Tuesday', 0),
        ], reason: reason);
        final receipt = await send(dana, [fix]);
        expect(receipt, [corrected(fix, 'corrected', 'completed', 'not_needed')]);
        final fields = server.records[note]!.fields;
        expect(
          [
            for (final f in ['data.care.plan', 'data.vitals.pulse', 'data.care.followup'])
              [fields[f]!.value, fields[f]!.version],
          ],
          [
            ['Demo: rest and fluids', 2],
            [88, 2],
            ['Demo: clinic on Tuesday', 1],
          ],
        );
        final rows = [
          for (final h in server.history)
            if (h['changeId'] == fix['changeId']) h,
        ];
        expect(
          [
            for (final h in rows) [h['field'], h['version'], h['value'], h['previous'], h['kind'], h['by']],
          ],
          [
            ['data.care.plan', 2, 'Demo: rest and fluids', 'Demo: rest', 'corrected', dana],
            ['data.vitals.pulse', 2, 88, 80, 'corrected', dana],
            ['data.care.followup', 1, 'Demo: clinic on Tuesday', null, 'corrected', dana],
          ],
        );
        final row = server.records[fix['recordId']]!;
        expect(row.attributes, {
          'noteId': note,
          'changes': [
            {'field': 'data.care.plan', 'oldValue': 'Demo: rest', 'newValue': 'Demo: rest and fluids'},
            {'field': 'data.vitals.pulse', 'oldValue': 80, 'newValue': 88},
            {'field': 'data.care.followup', 'oldValue': null, 'newValue': 'Demo: clinic on Tuesday'},
          ],
          'outcome': 'corrected',
          'reason': reason,
          'requestedByPatient': false,
          'correctorName': FakeSyncServer.defaultName,
          'correctorCredential': 'none',
          'claimedCredential': 'none',
          'correctedAt': now.toIso8601String(),
          'clockVerified': true,
        });
        expect(server.correctionHistory[fix['recordId']], {for (final h in rows) h['field']: h['id']});
        // Sent again, it answers from its receipt and writes nothing more.
        expect(await send(dana, [fix]), receipt);
        expect(fields['data.care.plan']!.version, 2);
      });

      test('the corrector’s credential decides what is left of a signature: each row of the table in 3.6', () async {
        // An attending's own note: unchanged, signed, and the same signature.
        final own = finishedMedical(alex, 'signed');
        final ownSignature = server.records[own]!.signoffId;
        // A resident's note waits for attestation, and waits again after a correction.
        final waits = finishedMedical(blair, 'signed');
        // A resident's note an attending attested: it waits again, and the attester is told.
        final attested = finishedMedical(blair, 'signed');
        server.attest(attested, by: admin);
        // A student's note an attending co-signed: back to waiting for a co-signer, and the co-signer is told.
        final cosigned = finishedMedical(casey, 'completed');
        server.cosign(cosigned, by: admin);
        // A student's note waiting for a co-signer: unchanged.
        final pending = finishedMedical(casey, 'completed');
        // An attested note its attending corrects: still attested, since the attending signs it.
        final kept = finishedMedical(alex, 'signed');
        server.attest(kept, by: admin);
        server.notices.clear();

        List<Map<String, Object?>> fix(String user, List<String> notes) => [
          for (final n in notes) correction(user, n, [answer('care.plan', 'Demo: fluids and rest')]),
        ];
        final alexs = fix(alex, [own, kept]);
        final blairs = fix(blair, [waits, attested]);
        final caseys = fix(casey, [cosigned, pending]);
        expect(await send(alex, alexs), [
          corrected(alexs[0], 'corrected', 'signed', 'not_needed'),
          corrected(alexs[1], 'corrected', 'signed', 'attested'),
        ]);
        expect(await send(blair, blairs), [for (final c in blairs) corrected(c, 'corrected', 'signed', 'waiting')]);
        expect(await send(casey, caseys), [
          for (final c in caseys) corrected(c, 'corrected', 'completed', 'not_needed'),
        ]);
        expect(server.records[own]!.signoffId, ownSignature);
        expect(
          [
            for (final n in [own, waits, attested, cosigned, pending, kept]) server.records[n]!.attestation,
          ],
          ['not_needed', 'waiting', 'waiting', 'not_needed', 'not_needed', 'attested'],
        );
        final student = server.records[cosigned]!;
        expect([student.fields['status']!.value, student.signoffId, student.everSigned], ['completed', null, isTrue]);
        // The status moved only where the signature went, and its history says so.
        expect(
          [
            for (final h in server.history)
              if (h['changeId'] == caseys[0]['changeId']) [h['field'], h['kind'], h['value'], h['previous']],
          ],
          [
            ['data.care.plan', 'corrected', 'Demo: fluids and rest', 'Demo: rest and fluids'],
            ['status', 'set', 'completed', 'signed'],
          ],
        );
        // "A note you signed was corrected. It needs your review again."
        expect(noticesOn(attested), ['$admin note_corrected $entityNote']);
        expect(noticesOn(cosigned), ['$admin note_corrected $entityNote']);
        for (final n in [own, waits, pending, kept]) {
          expect(noticesOn(n), isEmpty);
        }
      });

      test('the corrector is never told of their own correction, even when it undoes their attestation', () async {
        // Dana attests Blair's note, which is then assigned to Dana (3.8). Dana, now a resident,
        // corrects it: the note waits for attestation again, and its attester is Dana (REC-8).
        server.credentials[dana] = 'attending';
        final note = finishedMedical(blair, 'signed');
        server.attest(note, by: dana);
        server.records[note]!.assignedTo = dana;
        server.credentials[dana] = 'resident';
        server.notices.clear();
        final fix = correction(dana, note, [answer('care.plan', 'Demo: fluids and rest')]);
        expect(await send(dana, [fix]), [corrected(fix, 'corrected', 'signed', 'waiting')]);
        expect(noticesOn(note), isEmpty);
      });

      test(
        'the corrector’s credential is found as a signature’s is: corrected Monday, promoted Tuesday, synced Wednesday',
        () async {
          final note = finishedMedical(blair, 'signed');
          server.attest(note, by: admin);
          final fix = correction(blair, note, [answer('care.plan', 'Demo: fluids')]);
          server.changeCredential(blair, 'attending', at: now.add(const Duration(minutes: 1)));
          expect(await send(blair, [fix]), [corrected(fix, 'corrected', 'signed', 'waiting')]);
          expect(
            server.records[fix['recordId']]!.attributes,
            allOf(containsPair('correctorCredential', 'resident'), containsPair('claimedCredential', 'resident')),
          );
        },
      );

      test('1. whoever does not act as the author is told, and nothing changes: before the Medical gate', () async {
        final note = finishedMedical(alex, 'signed');
        final before = server.records[note]!.fields['data.care.plan']!;
        final fromBlair = correction(blair, note, [answer('care.plan', 'Demo: other plan')]);
        // Dana may not chart a Medical note; not being its author answers first, and nothing is held.
        final fromDana = correction(dana, note, [answer('care.plan', 'Demo: other plan')]);
        expect(await send(blair, [fromBlair]), [corrected(fromBlair, 'not_author', 'signed', 'not_needed')]);
        expect(await send(dana, [fromDana]), [corrected(fromDana, 'not_author', 'signed', 'not_needed')]);
        expect(server.records[note]!.fields['data.care.plan'], same(before));
        expect(server.records[fromBlair['recordId']]!.attributes['changes'], [
          {'field': 'data.care.plan', 'oldValue': 'Demo: rest and fluids', 'newValue': 'Demo: other plan'},
        ]);
        expect(noticesOn(note), ['$blair change_not_applied $entityNote', '$dana change_not_applied $entityNote']);
      });

      test(
        '3. the Medical gate holds a correction from someone who may no longer chart one; an admin’s accept applies it',
        () async {
          server.credentials[blair] = 'np';
          final note = finishedMedical(blair, 'signed');
          server.changeCredential(blair, 'chw');
          final fix = correction(blair, note, [answer('care.plan', 'Demo: fluids')]);
          expect(await send(blair, [fix]), [heldOnly(fix)]);
          expect(server.records[fix['recordId']], isNull);
          expect(server.acceptHeld(fix['changeId']! as String, by: admin)['status'], 'accepted');
          // Recorded under the credential Blair holds now, which cannot sign: the note waits for a co-signer.
          expect(
            server.records[fix['recordId']]!.attributes,
            allOf(containsPair('outcome', 'corrected'), containsPair('correctorCredential', 'chw')),
          );
          expect([server.records[note]!.fields['status']!.value, server.records[note]!.signoffId], ['completed', null]);
          expect(
            [
              for (final h in server.history)
                if (h['changeId'] == fix['changeId']) [h['field'], h['kind'], h['by'], h['approvedBy']],
            ],
            [
              ['data.care.plan', 'corrected', blair, admin],
              ['status', 'set', blair, admin],
            ],
          );
        },
      );

      test('4. a declined amendment request is stored and the note is unchanged; only a request is declined', () async {
        final note = finishedMedical(alex, 'signed');
        final declined = correction(
          alex,
          note,
          [answer('care.plan', 'Demo: what the patient asked for')],
          requestedByPatient: true,
          declined: true,
          reason: 'Demo: the plan was recorded as given',
        );
        final notARequest = correction(alex, note, [answer('care.plan', 'Demo: other')], declined: true);
        final accepted = correction(alex, note, [
          answer('care.plan', 'Demo: as the patient asked'),
        ], requestedByPatient: true);
        final answers = await send(alex, [declined, notARequest, accepted]);
        expect(answers[0], corrected(declined, 'declined', 'signed', 'not_needed'));
        expect(answers[1], refusedAt('declined'));
        expect(answers[2], corrected(accepted, 'corrected', 'signed', 'not_needed'));
        expect(server.records[declined['recordId']]!.attributes, containsPair('requestedByPatient', true));
        expect([
          for (final h in server.history)
            if (h['changeId'] == declined['changeId']) h,
        ], isEmpty);
      });

      test('5. each new value is one the note type takes, named by its field; checked before the version', () async {
        final note = server.seed(
          entityNote,
          noteValue(visitOf(by: dana), testNote, const {'vitals.pulse': 80}),
          by: dana,
        );
        server.finishNote(note);
        final changes = [
          correction(dana, note, [answer('care.plan', 'Demo: fine', 0), answer('vitals.pulse', 400)]),
          correction(dana, note, [answer('nope.here', 'Demo: x', 0)]),
          // A version the person did not see, and a value the type refuses: the value answers.
          correction(dana, note, [answer('vitals.pulse', 'fast', 7)]),
        ];
        expect(await send(dana, changes), [
          refusedWith(const {'problem': 'out_of_range', 'field': 'data.vitals.pulse'}),
          refusedWith(const {'problem': 'unknown_path', 'field': 'data.nope.here'}),
          refusedWith(const {'problem': 'wrong_type', 'field': 'data.vitals.pulse'}),
        ]);
        for (final c in changes) {
          expect(server.records[c['recordId']], isNull);
        }
        expect(server.records[note]!.fields['data.vitals.pulse']!.value, 80);
      });

      test(
        '6 and 7. an answer that moved since is field_changed: Correct again is taken, Leave it is no change',
        () async {
          final note = server.seed(
            entityNote,
            noteValue(visitOf(by: dana), testNote, const {'vitals.pulse': 80, 'care.plan': 'Demo: rest'}),
            by: dana,
          );
          server.finishNote(note);
          // Two phones correct the same answer from what each saw: the first is taken.
          final first = correction(dana, note, [answer('vitals.pulse', 88)]);
          final second = correction(dana, note, [answer('vitals.pulse', 92), answer('care.plan', 'Demo: fluids')]);
          final third = correction(dana, note, [answer('vitals.pulse', 84)]);
          expect(await send(dana, [first, second, third]), [
            corrected(first, 'corrected', 'completed', 'not_needed'),
            refusedWith(const {'problem': 'field_changed', 'field': 'data.vitals.pulse'}),
            refusedWith(const {'problem': 'field_changed', 'field': 'data.vitals.pulse'}),
          ]);
          expect(server.records[second['recordId']], isNull);
          // Correct again: the same record, with the version now seen. Leave it: the value the note holds.
          final correctAgain = correction(
            dana,
            note,
            [answer('vitals.pulse', 92, 2), answer('care.plan', 'Demo: fluids')],
            recordId: second['recordId']! as String,
            supersedes: second['changeId']! as String,
          );
          final leaveIt = correction(
            dana,
            note,
            [answer('vitals.pulse', 92, 3)],
            recordId: third['recordId']! as String,
            supersedes: third['changeId']! as String,
          );
          expect(await send(dana, [correctAgain]), [corrected(correctAgain, 'corrected', 'completed', 'not_needed')]);
          expect(await send(dana, [leaveIt]), [corrected(leaveIt, 'no_change', 'completed', 'not_needed')]);
          expect([
            for (final h in server.history)
              if (h['changeId'] == leaveIt['changeId']) h,
          ], isEmpty);
          expect(server.records[leaveIt['recordId']]!.attributes['changes'], [
            {'field': 'data.vitals.pulse', 'oldValue': 92, 'newValue': 92},
          ]);
          expect(
            [server.receipts[second['changeId']]!.resolved, server.receipts[third['changeId']]!.resolved],
            [true, true],
          );
          // The same value at a version the person did not see is still field_changed: step 6 comes first.
          final stale = correction(dana, note, [answer('vitals.pulse', 92, 2)]);
          expect(await send(dana, [stale]), [
            refusedWith(const {'problem': 'field_changed', 'field': 'data.vitals.pulse'}),
          ]);
        },
      );

      test('6. an answer Complete dropped, blank now, is corrected from blank by someone who held no version of it; '
          'one who held one is still told field_changed (D109)', () async {
        // "Nothing more" hides the detail, so Complete drops it: blank at its next version, which the
        // note's read leaves out (D107). The phone holds no version of it, and sends 0.
        const answers = {'vitals.pulse': 80, 'more.detail': 'Demo: walks with a cane', 'more.none': true};
        final visit = visitOf(by: dana);
        Future<String> finished() async {
          final note = server.seed(entityNote, noteValue(visit, testNote, answers), by: dana);
          final signoff = change(entitySignoff, 'create', {
            'noteId': note,
            'act': 'complete',
            'contentHash': noteContentHash(
              noteId: note,
              encounterId: visit,
              patientId: null,
              summary: null,
              definition: NoteTypeDef.fromJson(server.noteTypes[(testNote.key, testNote.version)]!),
              answers: answers,
            ),
            'claimedCredential': null,
            'statementVersion': 'complete-2026-11',
          });
          expect((await send(dana, [signoff])).single['details'], containsPair('effect', 'completed'));
          return note;
        }

        final note = await finished();
        final left = await finished();
        final fields = server.records[note]!.fields;
        expect([fields['data.more.detail']!.value, fields['data.more.detail']!.version], [null, 2]);

        // The version the person held is older than the blank: someone else changed it since.
        final held = correction(dana, note, [answer('more.none', null), answer('more.detail', 'Demo: uses a walker')]);
        expect(await send(dana, [held]), [
          refusedWith(const {'problem': 'field_changed', 'field': 'data.more.detail'}),
        ]);
        // Correct again with the version now seen, none: the blank is filled, as a draft edit fills one.
        final correctAgain = correction(
          dana,
          note,
          [answer('more.none', null), answer('more.detail', 'Demo: uses a walker', 0)],
          recordId: held['recordId']! as String,
          supersedes: held['changeId']! as String,
        );
        expect(await send(dana, [correctAgain]), [corrected(correctAgain, 'corrected', 'completed', 'not_needed')]);
        expect(
          [
            for (final f in ['data.more.none', 'data.more.detail']) [fields[f]!.value, fields[f]!.version],
          ],
          [
            [null, 2],
            ['Demo: uses a walker', 3],
          ],
        );
        expect(
          [
            for (final h in server.history)
              if (h['changeId'] == correctAgain['changeId']) [h['field'], h['version'], h['previous'], h['kind']],
          ],
          [
            ['data.more.none', 2, true, 'corrected'],
            ['data.more.detail', 3, null, 'corrected'],
          ],
        );
        expect(server.records[correctAgain['recordId']]!.attributes['changes'], [
          {'field': 'data.more.none', 'oldValue': true, 'newValue': null},
          {'field': 'data.more.detail', 'oldValue': null, 'newValue': 'Demo: uses a walker'},
        ]);
        expect(server.receipts[held['changeId']]!.resolved, isTrue);

        // Leave it, on an answer still blank: stored as no change.
        final leaveIt = correction(dana, left, [answer('more.detail', null, 0)]);
        expect(await send(dana, [leaveIt]), [corrected(leaveIt, 'no_change', 'completed', 'not_needed')]);
        // Never held, and not blank now: someone's answer is never written over unseen.
        final unseen = correction(dana, note, [answer('more.detail', 'Demo: no aid', 0)]);
        expect(await send(dana, [unseen]), [
          refusedWith(const {'problem': 'field_changed', 'field': 'data.more.detail'}),
        ]);
        expect(fields['data.more.detail']!.value, 'Demo: uses a walker');
      });

      test('6. an answer a correction hid, kept at its version, is shown again by someone who held no version of it; '
          'one who held one that moved is still told field_changed (D109, review F2)', () async {
        const answers = {'vitals.pulse': 80, 'more.detail': 'Demo: walks with a cane'};
        final visit = visitOf(by: dana);
        final note = server.seed(entityNote, noteValue(visit, testNote, answers), by: dana);
        final moved = server.seed(entityNote, noteValue(visit, testNote, answers), by: dana);
        server
          ..finishNote(note)
          ..finishNote(moved);
        final fields = server.records[note]!.fields;

        // "Nothing more" hides the detail. The note keeps it at its version (4.7), and the note's read
        // leaves it out, since it does not count, so the phone holds no version of it (D107).
        final hide = correction(dana, note, [answer('more.none', true, 0)]);
        expect(await send(dana, [hide]), [corrected(hide, 'corrected', 'completed', 'not_needed')]);
        expect(
          [fields['data.more.detail']!.value, fields['data.more.detail']!.version],
          ['Demo: walks with a cane', 1],
        );
        expect((await read(entityNote, note)).fields.keys, isNot(contains('data.more.detail')));

        // Shown again, from no version: taken, and the old value goes to history, to be struck through.
        final back = correction(dana, note, [
          answer('more.none', null),
          answer('more.detail', 'Demo: uses a walker', 0),
        ]);
        expect(await send(dana, [back]), [corrected(back, 'corrected', 'completed', 'not_needed')]);
        expect(
          [
            for (final f in ['data.more.none', 'data.more.detail']) [fields[f]!.value, fields[f]!.version],
          ],
          [
            [null, 2],
            ['Demo: uses a walker', 2],
          ],
        );
        expect(
          [
            for (final h in server.history)
              if (h['changeId'] == back['changeId']) [h['field'], h['version'], h['previous'], h['kind']],
          ],
          [
            ['data.more.none', 2, true, 'corrected'],
            ['data.more.detail', 2, 'Demo: walks with a cane', 'corrected'],
          ],
        );
        expect(server.records[back['recordId']]!.attributes['changes'], [
          {'field': 'data.more.none', 'oldValue': true, 'newValue': null},
          {'field': 'data.more.detail', 'oldValue': 'Demo: walks with a cane', 'newValue': 'Demo: uses a walker'},
        ]);
        expect((await read(entityNote, note)).fields['data.more.detail']?.version, 2);

        // Someone who held a version of it, corrected since and then hidden, is still told it changed.
        final first = correction(dana, moved, [answer('more.detail', 'Demo: uses a stick')]);
        final hideMoved = correction(dana, moved, [answer('more.none', true, 0)]);
        expect(await send(dana, [first, hideMoved]), [
          corrected(first, 'corrected', 'completed', 'not_needed'),
          corrected(hideMoved, 'corrected', 'completed', 'not_needed'),
        ]);
        final stale = correction(dana, moved, [
          answer('more.none', null),
          answer('more.detail', 'Demo: uses a walker'),
        ]);
        expect(await send(dana, [stale]), [
          refusedWith(const {'problem': 'field_changed', 'field': 'data.more.detail'}),
        ]);
        expect(
          [
            server.records[moved]!.fields['data.more.detail']!.value,
            server.records[moved]!.fields['data.more.none']!.value,
          ],
          ['Demo: uses a stick', true],
        );
      });

      test('7. a correction whose changed answers stay hidden changes nothing the note shows: no change, the signature '
          'as it was, nobody told (review F4)', () async {
        // "Nothing more" hides the detail. A correction hides it, then the note is co-signed (a
        // student's) or attested (a resident's), as it now shows.
        const answers = {'care.plan': 'Demo: rest', 'more.detail': 'Demo: walks with a cane'};
        final cosigned = finishedMedical(casey, 'completed', answers);
        final attested = finishedMedical(blair, 'signed', answers);
        final hideCosigned = correction(casey, cosigned, [answer('more.none', true, 0)]);
        expect(await send(casey, [hideCosigned]), [corrected(hideCosigned, 'corrected', 'completed', 'not_needed')]);
        final hideAttested = correction(blair, attested, [answer('more.none', true, 0)]);
        expect(await send(blair, [hideAttested]), [corrected(hideAttested, 'corrected', 'signed', 'waiting')]);
        server
          ..cosign(cosigned, by: admin)
          ..attest(attested, by: admin);
        server.notices.clear();
        String state(String note) {
          final r = server.records[note]!;
          return [
            r.fields['status']!.value,
            r.attestation,
            r.signoffId,
            for (final f in r.fields.entries.where((e) => e.key.startsWith('data.')))
              '${f.key}=${f.value.value}@${f.value.version}',
          ].join(' ');
        }

        final before = [state(cosigned), state(attested)];
        final historyBefore = server.history.length;

        // The hidden detail, from no version or from the one held, and Leave it with the phone's blank:
        // each stays hidden, so the note shows the same.
        final fixes = [
          correction(casey, cosigned, [answer('more.detail', 'Demo: uses a walker', 0)]),
          correction(casey, cosigned, [answer('more.detail', 'Demo: uses a stick')]),
          correction(casey, cosigned, [answer('more.detail', null, 0)]),
        ];
        expect(await send(casey, fixes), [for (final f in fixes) corrected(f, 'no_change', 'signed', 'not_needed')]);
        final fromBlair = correction(blair, attested, [answer('more.detail', 'Demo: uses a walker', 0)]);
        expect(await send(blair, [fromBlair]), [corrected(fromBlair, 'no_change', 'signed', 'attested')]);

        // Nothing written: the co-signature and the attestation stand, and nobody is told.
        expect([state(cosigned), state(attested)], before);
        expect(server.history, hasLength(historyBefore));
        expect([...noticesOn(cosigned), ...noticesOn(attested)], isEmpty);
        expect(server.records[fixes[0]['recordId']]!.attributes['changes'], [
          {'field': 'data.more.detail', 'oldValue': 'Demo: walks with a cane', 'newValue': 'Demo: uses a walker'},
        ]);
        expect(server.correctionHistory[fixes[0]['recordId']], isEmpty);

        // An answer the correction that hides it changes is written: it showed before. Beside an answer
        // that shows, a hidden one is still not written: from no version, it is written only by a
        // correction that makes it count again.
        final note = server.seed(
          entityNote,
          noteValue(visitOf(by: dana), testNote, const {'vitals.pulse': 80, 'more.detail': 'Demo: walks with a cane'}),
          by: dana,
        );
        server.finishNote(note);
        final hide = correction(dana, note, [
          answer('more.none', true, 0),
          answer('more.detail', 'Demo: walks with a stick'),
        ]);
        final both = correction(dana, note, [
          answer('vitals.pulse', 84),
          answer('more.detail', 'Demo: uses a walker', 0),
        ]);
        expect(await send(dana, [hide, both]), [
          corrected(hide, 'corrected', 'completed', 'not_needed'),
          corrected(both, 'corrected', 'completed', 'not_needed'),
        ]);
        List<Object?> wrote(Map<String, Object?> c) => [
          for (final h in server.history)
            if (h['changeId'] == c['changeId']) h['field'],
        ];
        expect(
          [wrote(hide), wrote(both)],
          [
            ['data.more.none', 'data.more.detail'],
            ['data.vitals.pulse'],
          ],
        );
        final fields = server.records[note]!.fields;
        expect(
          [
            for (final f in ['data.vitals.pulse', 'data.more.detail', 'data.more.none'])
              [fields[f]!.value, fields[f]!.version],
          ],
          [
            [84, 2],
            ['Demo: walks with a stick', 2],
            [true, 1],
          ],
        );
        // The correction names only the answer it wrote (review R1).
        expect(server.records[both['recordId']]!.attributes['changes'], [
          {'field': 'data.vitals.pulse', 'oldValue': 80, 'newValue': 84},
        ]);
      });

      test('7. beside an answer that shows, a hidden answer the sender held at its version is written; one they '
          'never held is not, and the correction names only what it wrote (review R1)', () async {
        final note = server.seed(
          entityNote,
          noteValue(visitOf(by: dana), testNote, const {'vitals.pulse': 80, 'more.detail': 'Demo: walks with a cane'}),
          by: dana,
        );
        server.finishNote(note);
        // One phone, offline: "Nothing more" hides the detail; then, from the same copy, which still shows
        // the detail at the version the person saw, the pulse and the detail.
        final hide = correction(dana, note, [answer('more.none', true, 0)], reason: 'Demo: nothing more');
        final held = correction(dana, note, [
          answer('vitals.pulse', 84),
          answer('more.detail', 'Demo: uses a walker'),
        ], reason: 'Demo: pulse and aid');
        expect(await send(dana, [hide, held]), [
          corrected(hide, 'corrected', 'completed', 'not_needed'),
          corrected(held, 'corrected', 'completed', 'not_needed'),
        ]);
        final fields = server.records[note]!.fields;
        expect(
          [
            for (final f in ['data.vitals.pulse', 'data.more.detail', 'data.more.none'])
              [fields[f]!.value, fields[f]!.version],
          ],
          [
            [84, 2],
            ['Demo: uses a walker', 2],
            [true, 1],
          ],
        );
        expect(
          [
            for (final h in server.history)
              if (h['changeId'] == held['changeId']) [h['field'], h['previous']],
          ],
          [
            ['data.vitals.pulse', 80],
            ['data.more.detail', 'Demo: walks with a cane'],
          ],
        );
        expect(server.records[held['recordId']]!.attributes['changes'], [
          {'field': 'data.vitals.pulse', 'oldValue': 80, 'newValue': 84},
          {'field': 'data.more.detail', 'oldValue': 'Demo: walks with a cane', 'newValue': 'Demo: uses a walker'},
        ]);

        // A detail never held, beside the pulse, is not written while it stays hidden, and the correction
        // does not name it.
        final unheld = correction(dana, note, [
          answer('vitals.pulse', 86, 2),
          answer('more.detail', 'Demo: uses a frame', 0),
        ], reason: 'Demo: pulse again');
        expect(await send(dana, [unheld]), [corrected(unheld, 'corrected', 'completed', 'not_needed')]);
        expect(fields['data.more.detail']!.value, 'Demo: uses a walker');
        expect(server.records[unheld['recordId']]!.attributes['changes'], [
          {'field': 'data.vitals.pulse', 'oldValue': 84, 'newValue': 86},
        ]);
        expect(server.correctionHistory[unheld['recordId']]!.keys, ['data.vitals.pulse']);
      });

      test(
        '8. one answer opens another: corrected alone it fails the finish check, together with the other it is taken',
        () async {
          // "EMS activated" Yes makes the time required, as the API's test-only EMS type does.
          final ems = {
            ...testNoteTypes[1],
            'key': 'test_ems',
            'sections': [
              {
                'id': 'ems',
                'title': 'EMS',
                'fields': [
                  {
                    'id': 'activated',
                    'kind': 'choice',
                    'label': 'EMS activated?',
                    'many': false,
                    'options': [
                      {'code': 'no', 'label': 'No'},
                      {'code': 'yes', 'label': 'Yes'},
                    ],
                  },
                  {
                    'id': 'called',
                    'kind': 'text',
                    'label': 'Called at',
                    'lines': 'one',
                    'maxLength': 200,
                    'required': true,
                    'showWhen': {'field': 'ems.activated', 'is': 'yes'},
                  },
                ],
              },
            ],
          };
          server.noteTypes[('test_ems', 1)] = ems;
          final visit = visitOf(patientId: patient);
          server.finishNote(
            server.seed(entityNote, noteValue(visit, testRedFlags, const {'flags.any': 'no'}), by: alex),
          );
          final note = server.seed(
            entityNote,
            noteValue(visit, (key: 'test_ems', version: 1), const {'ems.activated': 'no'}),
            by: alex,
          );
          server.finishNote(note, status: 'signed');
          final alone = correction(alex, note, [answer('ems.activated', 'yes')]);
          final together = correction(alex, note, [
            answer('ems.activated', 'yes'),
            answer('ems.called', 'Demo: 14:20', 0),
          ]);
          expect(await send(alex, [alone, together]), [
            refusedWith(const {'problem': 'incomplete'}),
            corrected(together, 'corrected', 'signed', 'not_needed'),
          ]);
          expect(server.records[alone['recordId']], isNull);
          expect(server.records[note]!.fields['data.ems.called']!.value, 'Demo: 14:20');
        },
      );

      test(
        '2. a note reopened since is edited as a draft, by the draft rule; a declined request still changes nothing',
        () async {
          final note = finishedMedical(casey, 'completed', const {'care.plan': 'Demo: rest', 'vitals.pulse': 80});
          final reopen = setOn(entityNote, note, 'status', 'draft', 1);
          expect(await send(casey, [reopen]), [taken(reopen, 2)]);
          // Someone else's edit to the draft since the person looked.
          server.serverEdit(note, 'data.care.plan', 'Demo: rest and fluids', by: alex);
          final changes = [
            correction(casey, note, [answer('vitals.pulse', 84), answer('care.allergies', 'Demo: none known', 3)]),
            // The plan the person saw has changed since: never overwritten silently.
            correction(casey, note, [answer('care.plan', 'Demo: fluids')]),
            correction(casey, note, [answer('vitals.pulse', 90, 2)], requestedByPatient: true, declined: true),
            // A draft's answers are checked against its type, as any set of them is.
            correction(casey, note, [answer('vitals.pulse', 999, 2)]),
          ];
          expect(await send(casey, changes), [
            corrected(changes[0], 'draft_edit', 'draft', 'not_needed'),
            refusedWith(const {'problem': 'field_changed', 'field': 'data.care.plan'}),
            corrected(changes[2], 'declined', 'draft', 'not_needed'),
            refusedWith(const {'problem': 'out_of_range', 'field': 'data.vitals.pulse'}),
          ]);
          final fields = server.records[note]!.fields;
          expect(
            [
              for (final f in ['care.plan', 'vitals.pulse', 'care.allergies']) fields['data.$f']!.value,
            ],
            ['Demo: rest and fluids', 84, 'Demo: none known'],
          );
          // The person saw the pulse; the allergies were blank, so they fill.
          expect(
            [
              for (final h in server.history)
                if (h['changeId'] == changes[0]['changeId']) [h['field'], h['kind']],
            ],
            [
              ['data.vitals.pulse', 'set'],
              ['data.care.allergies', 'filled_blank'],
            ],
          );
        },
      );

      test('a draft edit to a Medical note is held by the gate as any set of it is', () async {
        server.credentials[blair] = 'pa';
        final note = server.seed(
          entityNote,
          noteValue(visitOf(patientId: patient, by: blair), testMedical, const {'care.plan': 'Demo: rest'}),
          by: blair,
        );
        server.changeCredential(blair, 'none');
        final fix = correction(blair, note, [answer('care.plan', 'Demo: fluids')]);
        expect(await send(blair, [fix]), [heldOnly(fix)]);
        expect(server.records[note]!.fields['data.care.plan']!.value, 'Demo: rest');
      });

      test('a correction that leaves a signed note completed moves its visit with it', () async {
        final visit = visitOf(patientId: patient);
        final flags = server.seed(entityNote, noteValue(visit, testRedFlags, const {'flags.any': 'no'}), by: alex);
        server.finishNote(flags, status: 'signed');
        final note = server.seed(
          entityNote,
          noteValue(visit, testMedical, const {'care.plan': 'Demo: rest'}),
          by: alex,
        );
        server.finishNote(note, status: 'signed');
        server.records[note]!
          ..signoffId = uuid()
          ..attestation = 'not_needed';
        expect(server.records[visit]!.status, 'signed');
        // Lowered to a student, whose correction leaves no signature (3.6).
        server.credentials[alex] = 'student';
        final fix = correction(alex, note, [answer('care.plan', 'Demo: rest, fluids and sleep')]);
        expect(await send(alex, [fix]), [corrected(fix, 'corrected', 'completed', 'not_needed')]);
        expect(server.records[visit]!.status, 'completed');
      });

      test('a draft edit leaves an answer it names unchanged as it is: no new version', () async {
        final note = server.seed(
          entityNote,
          noteValue(visitOf(patientId: patient), testNote, const {
            'care.plan': 'Demo: rest',
            'care.followup': 'Demo: Friday',
          }),
          by: alex,
        );
        final edit = correction(alex, note, [
          answer('care.plan', 'Demo: rest'),
          answer('care.followup', 'Demo: Monday'),
        ]);
        expect(await send(alex, [edit]), [corrected(edit, 'draft_edit', 'draft', 'not_needed')]);
        final fields = server.records[note]!.fields;
        expect([fields['data.care.plan']!.version, fields['data.care.followup']!.version], [1, 2]);
        expect(
          [
            for (final h in server.history)
              if (h['recordId'] == note && h['changeId'] == edit['changeId']) h['field'],
          ],
          ['data.care.followup'],
        );
      });

      test(
        'a sign-off or a correction sent under a record ID already taken is refused record_exists, and changes nothing',
        () async {
          final note = server.seed(
            entityNote,
            noteValue(visitOf(), testNote, const {'care.plan': 'Demo: rest'}),
            by: alex,
          );
          final signoff = change(entitySignoff, 'create', {
            'noteId': note,
            'act': 'complete',
            'contentHash': noteContentHash(
              noteId: note,
              encounterId: server.records[note]!.attributes['encounterId']! as String,
              patientId: null,
              summary: null,
              definition: NoteTypeDef.fromJson(server.noteTypes[(testNote.key, testNote.version)]!),
              answers: const {'care.plan': 'Demo: rest'},
            ),
            'claimedCredential': null,
            'statementVersion': 'complete-2026-11',
          });
          expect((await send(alex, [signoff])).single['details'], containsPair('effect', 'completed'));
          final good = correction(alex, note, [answer('care.plan', 'Demo: fluids')]);
          expect((await send(alex, [good])).single['details'], containsPair('outcome', 'corrected'));
          final reused = [
            change(entitySignoff, 'create', signoff['value'], recordId: signoff['recordId']! as String),
            correction(alex, note, [answer('care.plan', 'Demo: sleep', 2)], recordId: good['recordId']! as String),
          ];
          expect(await send(alex, reused), [for (final _ in reused) refused('record_exists')]);
          expect(server.records[note]!.fields['data.care.plan']!.value, 'Demo: fluids');
        },
      );

      test('a correction of a phase 2 note is read whole by a teammate', () async {
        // A phase 2 preview row: no version, so no definition to hide anything by.
        final note = server.seed(
          entityNote,
          noteValue(visitOf(patientId: patient), testNote, const {'care.plan': 'Demo: rest'}),
          by: alex,
        );
        server.records[note]!.attributes['noteTypeVersion'] = null;
        final edit = correction(alex, note, [answer('care.plan', 'Demo: fluids')]);
        expect((await send(alex, [edit])).single['details'], containsPair('outcome', 'draft_edit'));
        final read = await as(dana).fetchRecords(
          body: FetchRecords(
            records: [RecordRef(entity: RecordEntity.noteCorrection, id: edit['recordId']! as String)],
          ),
        );
        expect(read.records.map((r) => r.id), [edit['recordId']]);
      });

      test('needs encounters.chart, names a note the team holds, and waits behind its sign-off', () async {
        final note = server.seed(entityNote, noteValue(visitOf(patientId: patient), testNote, const {}), by: alex);
        // A community health worker charts nothing, so corrects nothing: held for review.
        server.permissions[dana] = FakeSyncServer.chw;
        final fromDana = correction(dana, note, [answer('care.plan', 'Demo: x', 0)]);
        expect(await send(dana, [fromDana]), [heldOnly(fromDana)]);
        expect(server.records[fromDana['recordId']], isNull);
        final missing = correction(alex, uuid(), [answer('care.plan', 'Demo: x', 0)]);
        final unknownSignoff = change(entityCorrection, 'create', {
          ...correction(alex, note, [answer('care.plan', 'Demo: x', 0)])['value']! as Map<String, Object?>,
          'signoffId': uuid(),
        });
        Matcher stale(String problem) => allOf(
          containsPair('status', 'rejected'),
          containsPair('reason', 'stale_reference'),
          containsPair('details', {'problem': problem}),
        );
        expect(await send(alex, [missing, unknownSignoff]), [
          stale('encounter_note_missing'),
          stale('note_signoff_missing'),
        ]);

        // A sign-off held by the gate holds the correction made behind it.
        final flags = server.seed(
          entityNote,
          noteValue(visitOf(patientId: patient, by: blair), testRedFlags, const {'flags.any': 'no'}),
          by: blair,
        );
        server.changeCredential(blair, 'chw');
        final signs = change(entitySignoff, 'create', {
          'noteId': flags,
          'act': 'sign',
          'contentHash': 'ab' * 32,
          'claimedCredential': 'resident',
          'statementVersion': 'sign-2026-11',
        });
        final behind = change(entityCorrection, 'create', {
          ...correction(blair, flags, [answer('flags.note', 'Demo: none', 0)])['value']! as Map<String, Object?>,
          'signoffId': signs['recordId'],
        });
        expect(await send(blair, [signs, behind]), [
          heldOnly(signs),
          {...heldOnly(behind), 'reason': 'awaiting_review', 'message': 'rejected: awaiting_review'},
        ]);
        expect(server.held[behind['changeId']]!.waitsOn, signs['changeId']);
      });

      test('adds no answer past the bound on a note’s answers; an answer it holds is corrected', () async {
        final note = server.seed(
          entityNote,
          noteValue(visitOf(by: dana), testNote, const {'care.plan': 'Demo: rest'}),
          by: dana,
        );
        server.finishNote(note);
        // As if the note held the most answers a note may: their versions are what the bound counts.
        server.records[note]!.fields.addAll({
          for (var i = 1; i <= maxNoteFields - 1; i++) 'data.extra.n$i': FakeField(null, 1, dana, null, null),
        });
        final adds = correction(dana, note, [answer('care.followup', 'Demo: clinic', 0)]);
        final fixes = correction(dana, note, [answer('care.plan', 'Demo: fluids')]);
        expect(await send(dana, [adds, fixes]), [
          refused('too_many_fields'),
          corrected(fixes, 'corrected', 'completed', 'not_needed'),
        ]);
      });

      test('a correction can hide an answer, which stays in the note and counts again once shown', () async {
        final note = server.seed(
          entityNote,
          noteValue(visitOf(by: dana), testNote, const {'more.detail': 'Demo: walks with a cane'}),
          by: dana,
        );
        server.finishNote(note);
        final hide = correction(dana, note, [answer('more.none', true, 0)]);
        expect(await send(dana, [hide]), [corrected(hide, 'corrected', 'completed', 'not_needed')]);
        Map<String, Object?> data() => {
          for (final MapEntry(:key, :value) in server.records[note]!.fields.entries)
            if (key.startsWith('data.')) key.substring(5): value.value,
        };
        final definition = NoteTypeDef.fromJson(testNoteTypes.first);
        expect(data(), {'more.detail': 'Demo: walks with a cane', 'more.none': true});
        expect(effectiveAnswers(definition, data()), {'more.none': true});
        final show = correction(dana, note, [answer('more.none', null)]);
        expect(await send(dana, [show]), [corrected(show, 'corrected', 'completed', 'not_needed')]);
        expect(effectiveAnswers(definition, data()), containsPair('more.detail', 'Demo: walks with a cane'));
      });

      test(
        'a phase 2 note with no version has no type to check a correction by: definition_error, and the queue goes on',
        () async {
          final note = server.seed(
            entityNote,
            noteValue(visitOf(by: dana), testNote, const {'care.plan': 'Demo: dress daily'}),
            by: dana,
          );
          server.finishNote(note);
          server.records[note]!.attributes['noteTypeVersion'] = null;
          final stuck = correction(dana, note, [answer('care.plan', 'Demo: soak first')]);
          final other = server.seed(
            entityNote,
            noteValue(visitOf(by: dana), testNote, const {'care.plan': 'Demo: rest'}),
            by: dana,
          );
          server.finishNote(other);
          final next = correction(dana, other, [answer('care.plan', 'Demo: fluids')]);
          expect(await send(dana, [stuck, next]), [
            refused('definition_error'),
            corrected(next, 'corrected', 'completed', 'not_needed'),
          ]);
        },
      );
    });

    // Rule 11: services/api/test/sync-referrals.test.ts. Casey and Dana are community health workers
    // (referrals.create, no encounters.chart); Blair is Billing/Data, who makes no referral.
    group('referrals (lifecycle 4.7)', () {
      late String patientA;
      late String patientB;
      // Merged into A: one person, two records.
      late String patientC;
      setUp(() {
        patientA = server.seedPatient(preferredName: 'Demo Ash');
        patientB = server.seedPatient(preferredName: 'Demo Birch');
        patientC = server.seedPatient(preferredName: 'Demo Ash two');
        server.merge(patientC, patientA);
        server.permissions
          ..[casey] = FakeSyncServer.chw
          ..[dana] = FakeSyncServer.chw
          ..[blair] = const {'patients.view', 'billing.view_codes', 'inventory.view'};
      });
      Map<String, Object?> referral(
        String patientId, {
        String referredOn = '2026-10-20',
        String details = 'Demo: dental clinic on Main St',
        String? encounterId,
      }) => change(entityReferral, 'create', {
        'patientId': patientId,
        'referredOn': referredOn,
        'details': details,
        'encounterId': encounterId,
      });
      Map<String, Object?> mark(String referralId, [String reason = 'Demo: made for the wrong person']) =>
          setOn(entityReferral, referralId, 'enteredInError', {'reason': reason}, 0);
      Matcher staleBecause(String problem) => allOf(
        containsPair('status', 'rejected'),
        containsPair('reason', 'stale_reference'),
        containsPair('details', {'problem': problem}),
      );

      test(
        'is made by anyone who may make one, a community health worker included, and logged without its details',
        () async {
          final made = referral(patientA);
          final answer = await send(casey, [made]);
          expect(answer, [taken(made, 1)]);
          final row = server.records[made['recordId']]!;
          expect([row.status, row.author, row.patientId], ['active', casey, patientA]);
          expect(row.attributes, {
            'patientId': patientA,
            'referredOn': '2026-10-20',
            'details': 'Demo: dental clinic on Main St',
            'encounterId': null,
            'recordedAt': now.toIso8601String(),
            'clockVerified': true,
          });
          // Sent again, it answers from its receipt.
          expect(await send(casey, [made]), answer);
          // Billing/Data holds no referrals.create: held for a Program Admin, nothing stored.
          final fromBlair = referral(patientA);
          expect(await send(blair, [fromBlair]), [heldOnly(fromBlair)]);
          expect(server.records[fromBlair['recordId']], isNull);
        },
      );

      test('its snapshot names who recorded it, by their name now, wherever it is read', () async {
        // A referral keeps no name of its own: the recorder's name now, as a note names who acts as
        // its author (D108; unit L6).
        server.names[casey] = 'Casey (demo)';
        final made = referral(patientA, details: 'Demo: food bank on 5th');
        expect(await send(casey, [made]), [taken(made, 1)]);
        Future<Object?> authorName() async => (await as(dana).fetchRecords(
          body: FetchRecords(
            records: [RecordRef(entity: RecordEntity.referral, id: made['recordId']! as String)],
          ),
        )).records.single.attributes['authorName'];
        expect(await authorName(), 'Casey (demo)');
        server.names[casey] = 'Casey Rowe (demo)';
        expect(await authorName(), 'Casey Rowe (demo)');
      });

      test('is dated no more than a day after the server’s date (referral_in_future)', () async {
        // The server's clock reads 2026-10-22.
        final changes = [
          referral(patientA, referredOn: '2026-10-23'),
          referral(patientA, referredOn: '2026-10-24'),
          referral(patientA, referredOn: '2025-01-31'),
          referral(patientA, referredOn: '2026-02-30'),
          referral(patientA, referredOn: '22 Oct 2026'),
        ];
        final answers = await send(casey, changes);
        expect(answers.sublist(0, 3), [taken(changes[0], 1), refused('referral_in_future'), taken(changes[2], 1)]);
        for (final a in answers.sublist(3)) {
          expect(a, refusedAt('referredOn'));
        }
        expect(server.records[changes[1]['recordId']], isNull);
      });

      test('names a visit of its patient’s merged group, or none; a visit of someone else is refused, and sent without it is taken', () async {
        final ofA = visitOf(patientId: patientA);
        final ofB = visitOf(patientId: patientB);
        final ofC = visitOf(patientId: patientC);
        final nobody = visitOf();
        final changes = [
          referral(patientA, encounterId: ofA),
          referral(patientA, encounterId: ofB),
          // One person, two records: either names the other's visit.
          referral(patientA, encounterId: ofC),
          referral(patientC, encounterId: ofA),
          // A visit with no patient names nobody else.
          referral(patientB, encounterId: nobody),
          referral(patientA, encounterId: uuid()),
          referral(uuid()),
        ];
        expect(
          [
            ...await send(alex, changes.sublist(0, 3)),
            ...await send(casey, changes.sublist(3, 5)),
            ...await send(alex, changes.sublist(5)),
          ],
          [
            taken(changes[0], 1),
            staleBecause('encounter_other_patient'),
            taken(changes[2], 1),
            taken(changes[3], 1),
            taken(changes[4], 1),
            staleBecause('encounter_missing'),
            staleBecause('patient_missing'),
          ],
        );
        expect(server.records[changes[1]['recordId']], isNull);
        // Send without the visit: the same record, with no visit, settles the refusal.
        final without = change(
          entityReferral,
          'create',
          {...changes[1]['value']! as Map<String, Object?>, 'encounterId': null},
          recordId: changes[1]['recordId']! as String,
          more: {'supersedes': changes[1]['changeId']},
        );
        expect(await send(alex, [without]), [taken(without, 1)]);
        expect(server.receipts[changes[1]['changeId']]!.resolved, isTrue);
      });

      test('is entered in error once, by its author or by anyone who charts; anyone else is held for review', () async {
        final caseys = referral(patientA);
        final danas = referral(patientA);
        final others = referral(patientA);
        await send(casey, [caseys]);
        await send(dana, [danas, others]);
        const reason = 'Demo: made for the wrong person';
        // Casey takes back her own; Alex charts, and takes back Dana's.
        final byAuthor = mark(caseys['recordId']! as String, reason);
        final byClinician = mark(danas['recordId']! as String);
        expect(await send(casey, [byAuthor]), [taken(byAuthor, 1)]);
        expect(await send(alex, [byClinician]), [taken(byClinician, 1)]);
        final row = server.records[caseys['recordId']]!;
        expect(
          [row.status, row.fields['enteredInError']!.value, row.fields['enteredInError']!.by],
          [
            'entered_in_error',
            {'reason': reason},
            casey,
          ],
        );
        expect(
          [
            for (final h in historyOf(caseys['recordId']! as String, 'enteredInError')) [h.$1, h.$2, h.$3],
          ],
          [
            [
              'entered_in_error',
              {'reason': reason},
              '1',
            ],
          ],
        );
        // Set once: a second mark is kept in history, and the first stands.
        final second = mark(caseys['recordId']! as String, 'Demo: second thoughts');
        expect(await send(alex, [second]), [
          {
            ...taken(second, 1),
            'server': {
              'value': {'reason': reason},
              'version': 1,
              'changedBy': casey,
              'changedAt': now.toIso8601String(),
            },
            'details': {'outcome': 'history_only'},
          },
        ]);
        // Casey did not make Dana's other referral and charts nothing: held for a Program Admin.
        final notHers = mark(others['recordId']! as String);
        expect(await send(casey, [notHers]), [heldOnly(notHers)]);
        expect(server.records[others['recordId']]!.status, 'active');
        expect(server.acceptHeld(notHers['changeId']! as String, by: admin)['status'], 'accepted');
        expect(server.records[others['recordId']]!.status, 'entered_in_error');
        // A mark never conflicts, so there is nothing to resolve.
        final resolved = setOn(
          entityReferral,
          caseys['recordId']! as String,
          'enteredInError',
          const {'reason': 'Demo: keep mine'},
          1,
          more: const {'resolution': 'replace'},
        );
        expect(await send(casey, [resolved]), [refused('nothing_to_resolve')]);
      });

      test('changes only by its mark, and its value is checked before anything is read', () async {
        final made = referral(patientA);
        await send(casey, [made]);
        final value = made['value']! as Map<String, Object?>;
        Map<String, Object?> bad(Map<String, Object?> v) => change(entityReferral, 'create', {...value, ...v});
        final changes = [
          setOn(entityReferral, made['recordId']! as String, 'details', 'Demo: another clinic', 0),
          bad({'details': 'Demo: trailing space '}),
          bad({'details': 'D' * 2001}),
          bad({'details': ''}),
          bad({'status': 'completed'}),
          change(entityReferral, 'create', {...value}..remove('encounterId')),
          mark(made['recordId']! as String, 'No'),
          setOn(entityReferral, made['recordId']! as String, 'enteredInError', null, 0),
        ];
        final answered = await send(casey, changes);
        expect(answered.first, refused('unknown_field'));
        expect(
          [
            for (final a in answered.sublist(1))
              ((a['details']! as Map)['problems']! as List).map((p) => (p as Map)['path']).toList(),
          ],
          [
            ['details'],
            ['details'],
            ['details'],
            [''],
            ['encounterId'],
            ['reason'],
            [''],
          ],
        );
        expect(server.records[made['recordId']]!.status, 'active');
        final longest = bad({'details': 'D' * 2000});
        expect(await send(casey, [longest]), [taken(longest, 1)]);
      });
    });

    // Rule 15: services/api/test/sync-encounters.test.ts, 'offline reads of a visit (lifecycle 4.8, 10.1)'.
    test(
      'the EMS handoff shown and the notes to finish are reads a phone logs offline, each naming its patients',
      () async {
        final p = server.seedPatient();
        final visit = visitOf(patientId: p);
        final others = [uuid(), uuid()];
        final shown = change(entityAudit, 'append', {
          'action': 'ems_handoff.shown',
          'entity': 'encounter',
          'entityId': visit,
          'patientId': p,
        });
        final listed = change(entityAudit, 'append', {
          'action': 'notes_to_finish.viewed',
          'patientIds': [p, ...others],
          'resultCount': 3,
        });
        // The export is the online route's (5.7): a phone never logs it.
        final exported = change(entityAudit, 'append', {
          'action': 'ems_handoff.exported',
          'entity': 'encounter',
          'entityId': visit,
          'patientId': p,
        });
        expect(await send(alex, [shown, listed, exported]), [taken(shown, 1), taken(listed, 1), refusedAt('action')]);
        expect(
          [
            for (final a in server.audit)
              [a['action'], a['entityId'], a['patientId'], a['patientIds'], a['resultCount'], a['userId']],
          ],
          [
            ['ems_handoff.shown', visit, p, null, null, alex],
            [
              'notes_to_finish.viewed',
              null,
              null,
              [p, ...others],
              3,
              alex,
            ],
          ],
        );
      },
    );

    // services/api/test/sync-encounters.test.ts, 'an allergy and a problem’s note made at a visit'.
    test('name a visit of their patient’s merged group or none, as a problem does', () async {
      final p = server.seedPatient(preferredName: 'Demo Robin');
      final other = server.seedPatient(preferredName: 'Demo Wren');
      final twin = server.seedPatient(preferredName: 'Demo Robin two');
      server.merge(twin, p);
      final [ofP, ofOther, ofTwin] = [visitOf(patientId: p), visitOf(patientId: other), visitOf(patientId: twin)];
      final problem = server.seed(entityProblem, {'patientId': p, 'title': 'Demo: cough', 'status': 'new'}, by: alex);
      Map<String, Object?> allergy(String? encounterId) =>
          change(entityAllergy, 'create', {'patientId': p, 'substance': 'Demo: latex', 'encounterId': encounterId});
      Map<String, Object?> note(String? encounterId) => change(entityProblemNote, 'create', {
        'problemId': problem,
        'text': 'Demo: better today',
        'encounterId': encounterId,
      });
      final changes = [
        allergy(ofP),
        allergy(ofOther),
        allergy(ofTwin),
        allergy(null),
        note(ofP),
        note(ofOther),
        note(ofTwin),
        note(null),
      ];
      const ok = ['accepted', null, null];
      const elsewhere = ['rejected', 'stale_reference', 'encounter_other_patient'];
      expect(
        [
          for (final r in await send(alex, changes))
            [r['status'], r['reason'], (r['details'] as Map<String, Object?>?)?['problem']],
        ],
        [ok, elsewhere, ok, ok, ok, elsewhere, ok, ok],
      );
      expect([server.records[changes[1]['recordId']], server.records[changes[5]['recordId']]], [null, null]);
    });

    // services/api/test/sync-encounters.test.ts, 'a problem made at a visit (lifecycle 8.3, 4.7)'.
    test('is marked as made at a visit, and names a visit of its patient’s merged group or none', () async {
      final p = server.seedPatient(preferredName: 'Demo Rowan');
      final other = server.seedPatient(preferredName: 'Demo Sage');
      // One person, two records: a visit of either is a visit of the person.
      final twin = server.seedPatient(preferredName: 'Demo Rowan two');
      server.merge(twin, p);
      final [ofP, ofOther, ofTwin] = [visitOf(patientId: p), visitOf(patientId: other), visitOf(patientId: twin)];
      final nobody = visitOf();
      Map<String, Object?> problem([Object? encounterId = #none]) => change(entityProblem, 'create', {
        'patientId': p,
        'title': 'Demo: cellulitis, left shin',
        'status': 'new',
        if (encounterId != #none) 'encounterId': encounterId,
      });
      final changes = [problem(ofP), problem(), problem(null), problem(ofOther), problem(ofTwin), problem(nobody)];
      final answers = await send(alex, changes);
      expect(
        [
          for (final r in answers)
            [r['status'], r['reason'], (r['details'] as Map<String, Object?>?)?['problem'], r['quarantined']],
        ],
        [
          ['accepted', null, null, null],
          ['accepted', null, null, null],
          ['accepted', null, null, null],
          ['rejected', 'stale_reference', 'encounter_other_patient', null],
          ['accepted', null, null, null],
          ['accepted', null, null, null],
        ],
      );
      expect(
        [
          for (final c in changes)
            [
              server.records[c['recordId']]?.attributes['source'],
              server.records[c['recordId']]?.attributes['createdEncounterId'],
            ],
        ],
        [
          ['encounter', ofP],
          ['manual', null],
          ['manual', null],
          [null, null],
          ['encounter', ofTwin],
          ['encounter', nobody],
        ],
      );
      // Send without the visit (8.4): the same record with no visit settles the refusal.
      final without = change(
        entityProblem,
        'create',
        {...changes[3]['value']! as Map<String, Object?>, 'encounterId': null},
        recordId: changes[3]['recordId']! as String,
        more: {'supersedes': changes[3]['changeId']},
      );
      expect(await send(alex, [without]), [taken(without, 1)]);
      expect(server.records[without['recordId']]!.attributes['source'], 'manual');
      // The sync read shows a problem as its chart does (problem.ts load).
      final synced = (await as(alex).fetchRecords(
        body: FetchRecords(
          records: [RecordRef(entity: RecordEntity.fromJson(entityProblem), id: changes[0]['recordId']! as String)],
        ),
      )).records.single;
      expect([synced.attributes['source'], synced.attributes['createdEncounterId']], ['encounter', ofP]);
      expect(synced.attributes.keys.toSet(), {
        'patientId',
        'title',
        'code',
        'sensitive',
        'source',
        'createdEncounterId',
        'onsetDate',
        'recurrenceOf',
        'resolvedInErrorOf',
        'reversalRequest',
        'mergedInto',
        'statusChangedAt',
        'statusCheckedAt',
        // Whether its status check is due, on the sync read as on the chart (phase 5 design 5.3).
        'statusCheckDue',
      });
      final chart = await as(alex).getPatient(patientId: p);
      expect(
        [
          for (final r in chart.problems!)
            if (r.id == changes[0]['recordId']) [r.attributes['source'], r.attributes['createdEncounterId']],
        ],
        [
          ['encounter', ofP],
        ],
      );
    });

    // Rule 17: the second table of lifecycle 4.1, row by row, on one visit. Each row's API test has its
    // own case above: 'a status of completed is kept in history...', 'kind goes to Medical from any
    // version...', 'a patient is never taken off a visit', 'a sign-off from someone who does not act as
    // the author...', 'keeps the rest in history: ... someone else’s reopen', '1. whoever does not act
    // as the author is told...', 'a Non-Medical note is completed: ...' and '2. a note reopened since
    // is edited as a draft...'. services/api/test/sync-corrections.test.ts walks the same rows under
    // this case's name (review finding FAK-7).
    test('what is accepted with no effect, in place of a refusal: each row of the second table of 4.1', () async {
      server.noteTypes[(testRedFlags.key, testRedFlags.version)] = redFlagsNoteType;
      final p = server.seedPatient();
      final visit = visitOf(patientId: p);
      final medical = noteOn(visit, type: testMedical);
      final social = noteOn(visit);
      final waiting = noteOn(visit, type: testMedical);
      server.finishNote(waiting);
      final finished = noteOn(visit, type: testMedical);
      server.finishNote(finished, status: 'signed');
      String hashOf(String note) => noteContentHash(
        noteId: note,
        encounterId: visit,
        patientId: p,
        summary: null,
        definition: NoteTypeDef.fromJson(server.noteTypes[(testMedical.key, 1)]!),
        answers: const {'care.plan': 'Demo: rest and fluids'},
      );
      Map<String, Object?> signoff(String note, String act, {String type = 'test_medical'}) =>
          change(entitySignoff, 'create', {
            'noteId': note,
            'act': act,
            'contentHash': type == 'test_medical'
                ? hashOf(note)
                : noteContentHash(
                    noteId: note,
                    encounterId: visit,
                    patientId: p,
                    summary: null,
                    definition: NoteTypeDef.fromJson(testNoteTypes.first),
                    answers: const {'care.plan': 'Demo: rest and fluids'},
                  ),
            'claimedCredential': null,
            'statementVersion': '$act-2026-11',
          });
      Map<String, Object?> correction(String note, {bool declined = false}) => change(entityCorrection, 'create', {
        'noteId': note,
        'changes': [
          {'field': 'data.care.plan', 'newValue': 'Demo: fluids', 'baseVersion': 1},
        ],
        'reason': 'Demo: the wrong field was picked',
        'requestedByPatient': declined,
        'declined': declined,
        'claimedCredential': null,
        'signoffId': null,
      });

      final rows = <(String, Map<String, Object?>, Object)>[
        // A set of a note's status to completed (an old build): kept in history.
        (
          'alex',
          setOn(entityNote, medical, 'status', 'completed', 1),
          containsPair('details', {'outcome': 'history_only', 'problem': 'use_signoff'}),
        ),
        // The kind back to Non-Medical, a patient taken off: kept in history.
        (
          'alex',
          setOn(entityEncounter, visit, 'kind', 'non_medical', 1),
          containsPair('details', {'outcome': 'history_only', 'problem': 'kind_cannot_go_back'}),
        ),
        (
          'alex',
          setOn(entityEncounter, visit, 'patientId', null, 1),
          containsPair('details', {'outcome': 'history_only', 'problem': 'patient_cannot_be_removed'}),
        ),
        // A sign-off, a reopen or a correction from someone who does not act as the author: stored
        // with no effect, and the sender told.
        ('blair', signoff(medical, 'sign'), containsPair('details', containsPair('reason', 'not_author'))),
        (
          'blair',
          setOn(entityNote, waiting, 'status', 'draft', 1),
          containsPair('details', {'outcome': 'history_only', 'problem': 'not_author'}),
        ),
        ('blair', correction(finished), containsPair('details', containsPair('outcome', 'not_author'))),
        // `sign` on a Non-Medical note is a `complete`.
        (
          'alex',
          signoff(social, 'sign', type: 'test_note'),
          containsPair('details', containsPair('effect', 'completed')),
        ),
        // A correction to a note that is a draft is an edit to the draft.
        ('alex', correction(medical), containsPair('details', containsPair('outcome', 'draft_edit'))),
      ];
      for (final (who, c, expected) in rows) {
        final answered = await send(who == 'alex' ? alex : blair, [c]);
        expect(answered, [
          allOf(containsPair('status', 'accepted'), expected),
        ], reason: '${c['entity']} ${c['field'] ?? c['op']}');
      }
      expect(
        [for (final n in server.notices) '${n.userId == blair ? 'blair' : 'alex'} ${n.kind}'],
        ['blair change_not_applied', 'blair change_not_applied', 'blair change_not_applied'],
      );
      expect(server.records[medical]!.fields['data.care.plan']!.value, 'Demo: fluids');
      expect(server.records[social]!.fields['status']!.value, 'completed');
    });

    test('the encounter’s status follows its notes', () async {
      final vectors = jsonDecode(
        File('../../packages/contract/test-vectors/note-lifecycle.json').readAsStringSync(),
      ) as Map<String, Object?>;
      final cases = ((vectors['cases']! as Map<String, Object?>)['encounterStatus']! as List<Object?>)
          .cast<Map<String, Object?>>();
      expect(cases.length, greaterThanOrEqualTo(19));
      final patient = server.seedPatient();
      for (final c in cases) {
        final id = visitOf(patientId: patient);
        for (final shape in (c['input']! as List<Object?>).cast<Map<String, Object?>>()) {
          final note = server.seed(
            entityNote,
            noteValue(
              id,
              shape['medical'] == true ? testMedical : testNote,
              shape['empty'] == true ? const {'care.plan': ''} : const {'care.plan': 'Demo: dressing changed'},
            ),
          );
          if (shape['status'] != 'draft') server.finishNote(note, status: shape['status']! as String);
        }
        expect((await read(entityEncounter, id)).status, c['expected'], reason: c['name']! as String);
      }

      // Its first real answer makes an empty draft count; blanked again, it is out of the way.
      final id = visitOf(patientId: patient);
      server.finishNote(noteOn(id));
      final picked = server.seed(entityNote, noteValue(id, testNote, const {'care.plan': ''}), by: alex);
      expect((await read(entityEncounter, id)).status, 'completed');
      expect(await send(alex, [setOn(entityNote, picked, 'data.care.plan', 'Demo: one answer', 1)]), hasLength(1));
      expect((await read(entityEncounter, id)).status, 'draft');
      await send(alex, [setOn(entityNote, picked, 'data.care.plan', '', 2)]);
      expect((await read(entityEncounter, id)).status, 'completed');
    });
  });

  test('notices are the newest 100, newest first', () async {
    for (var i = 0; i < 105; i++) {
      server.notices.add(
        FakeNotice(
          uuid(),
          alex,
          'conflict_resolved',
          entityEncounter,
          uuid(),
          now.add(Duration(minutes: i * 37 % 105)),
        ),
      );
    }
    server.notices.add(FakeNotice(uuid(), blair, 'conflict_resolved', entityEncounter, uuid(), now));
    final shown = await as(alex).listNotices();
    expect(shown, hasLength(FakeSyncServer.noticeLimit));
    final times = [for (final n in shown) n.createdAt];
    expect(times, [...times]..sort((a, b) => b.compareTo(a)));
    expect([times.first, times.last], [now.add(const Duration(minutes: 104)), now.add(const Duration(minutes: 5))]);
  });

  // Phase 5, design 6.3: the presets pull (services/api/src/routes/presets.ts). Each case has the
  // name of the API test that holds the same rule (services/api/test/presets-pull.test.ts; the last
  // one's is presets-store.test.ts) and expects what that test expects of the API. The installer
  // the API's pull runs first is not mirrored: each test writes its team's presets, as the API's
  // tests write rows.
  group('phase 5: the presets pull', () {
    const otherTeam = '6b2a1d3f-9c8e-4f7b-8d4c-2e3f4a5b6c7d';
    int revisionOf(String teamId) => server.presetsOf(teamId).revision;
    String epochOf(String teamId) => server.presetsOf(teamId).epoch!;

    Future<PresetsPull> pull(String user, {Object? since, String? epoch, String inTeam = team}) =>
        SineobexApi(server.transportFor(user, inTeam)).pullPresets(since: since?.toString(), epoch: epoch);

    int byIdOrder(Map<String, Object?> a, Map<String, Object?> b) => (a['id']! as String).compareTo(b['id']! as String);

    /// An answer's presets as JSON, by ID.
    List<Map<String, Object?>> byId(PresetsPull answer) =>
        [for (final p in answer.presets) p.toJson()]..sort(byIdOrder);

    /// What the pull must answer from the server's tables: each preset above [since], at its current
    /// version.
    List<Map<String, Object?>> heldAbove(String teamId, [int since = -1]) => [
      for (final p in server.presetsOf(teamId).heads.values)
        if (p.revision > since)
          {
            'body': p.versions[p.currentVersion],
            'id': p.id,
            'kind': p.kind,
            'originKey': p.originKey,
            'state': p.state,
            'version': p.currentVersion,
          },
    ]..sort(byIdOrder);

    int greatestRevision(String teamId) =>
        server.presetsOf(teamId).heads.values.fold(0, (m, p) => p.revision > m ? p.revision : m);

    /// A team's presets as an install and its admins leave them: each kind a phone reads, the
    /// platform's with their origin keys and the team's own without, a sensitive flag among them.
    /// Each write takes its own revision. Returns their IDs by name.
    Map<String, String> holdPresets(String teamId) {
      final ids = <String, String>{};
      void add(String ref, String kind, Map<String, Object?> body, {bool platform = true}) =>
          ids[ref] = server.addPreset(teamId, kind, body, originKey: platform ? '$kind.$ref' : null);
      Map<String, Object?> item(String name, String category, {Map<String, Object?>? result}) => {
        'name': name,
        'categoryId': ids[category],
        'unit': result == null ? 'each' : 'test',
        'medical': result != null,
        'captureLot': false,
        'result': result,
      };
      Map<String, Object?> flag(String name, String tier, String color, int rank, {bool sensitive = false}) => {
        'name': name,
        'tier': tier,
        'criteria': '',
        'color': color,
        'rank': rank,
        'sensitive': sensitive,
      };
      add('labs', 'order_category', {'name': 'Demo: Labs', 'behaviour': 'lab', 'sort': 30});
      add('supplies', 'order_category', {'name': 'Demo: Supplies', 'behaviour': 'supply', 'sort': 40});
      add('socks', 'item', item('Demo: Socks', 'supplies'));
      add('handwarmers', 'item', item('Demo: Handwarmers', 'supplies'));
      add(
        'glucose',
        'item',
        item('Demo: Glucose test', 'labs', result: {'type': 'number', 'unit': 'mg/dL'}),
        platform: false,
      );
      add('foot_check', 'bundle', {
        'name': 'Demo: Foot check',
        'medical': true,
        'prompt': '',
        'lines': [
          {'itemId': ids['glucose'], 'qty': 1, 'core': true},
        ],
      }, platform: false);
      add('high', 'flag', flag('Demo: High', 'primary', 'red', 10));
      add('dehydration_risk', 'flag', flag('Demo: Dehydration risk', 'secondary', 'blue', 20));
      add('pregnancy', 'flag', flag('Demo: Pregnancy', 'secondary', 'purple', 30, sensitive: true));
      add('warm_feet', 'field_supply_map', {
        'name': 'Demo: Warm feet',
        'noteTypeKey': 'test_note',
        'lines': [
          {'itemId': ids['socks'], 'qty': 2},
        ],
      });
      add('wet_feet', 'condition_supply_map', {
        'name': 'Demo: Wet feet',
        'codes': ['T69.0'],
        'lines': [
          {'itemId': ids['socks'], 'qtyPerPatient': 2},
        ],
      });
      add('day_bag', 'bag', {
        'name': 'Demo: Day bag',
        'minimums': [
          {'itemId': ids['socks'], 'min': 4},
        ],
      });
      add('team', 'settings', {
        'name': 'Team settings',
        'bagMinimumsOn': false,
        'newBagMinimums': <Object?>[],
        'problemCheckDays': 90,
      });
      return ids;
    }

    /// The fake's 422 for a request its route's schema refuses, naming each field.
    Matcher unreadable(List<String> paths) => throwsA(
      isA<ApiException>()
          .having((e) => e.status, 'status', 422)
          .having((e) => e.code, 'code', 'validation_failed')
          .having((e) => [for (final f in e.details!['fields']! as List<Object?>) (f! as Map)['path']], 'paths', paths),
    );

    test(
      'answers every preset of the team at its current version, archived ones included, when no revision is sent',
      () async {
        final ids = holdPresets(team);
        final others = holdPresets(otherTeam).values.toSet();
        server.archivePreset(team, ids['socks']!);
        final glucose = ids['glucose']!;
        server.editPreset(team, glucose, {...server.presetsOf(team).heads[glucose]!.versions[1]!, 'captureLot': true});

        final answer = await pull(blair);
        expect(answer.reset, isTrue);
        expect(answer.epoch, epochOf(team));
        expect(answer.revision, greatestRevision(team));
        expect(byId(answer), heldAbove(team));
        // Each preset carries exactly these keys, as JSON carries the answer.
        final raw = await server.handle(blair, team, 'GET', '/v1/presets', null, query: {}) as Map<String, Object?>;
        expect(raw.keys.toSet(), {'reset', 'revision', 'epoch', 'presets'});
        for (final p in (raw['presets']! as List<Object?>).cast<Map<String, Object?>>()) {
          expect(p.keys.toList()..sort(), ['body', 'id', 'kind', 'originKey', 'state', 'version']);
        }
        // The archived item is there, for its name, and the edited one at its new version.
        expect(answer.presets.singleWhere((p) => p.id == ids['socks']).state, PulledPresetState.archived);
        final edited = answer.presets.singleWhere((p) => p.id == glucose);
        expect([edited.version, edited.body['captureLot']], [2, true]);
        // Every preset is there, the platform's and the team's own, and nothing of the other team's.
        expect({for (final p in answer.presets) p.id}, ids.values.toSet());
        expect(answer.presets.where((p) => others.contains(p.id)), isEmpty);
      },
    );

    test('answers only what changed after the revision sent, with the greatest revision among it', () async {
      final ids = holdPresets(team);
      final epoch = epochOf(team);
      final r0 = revisionOf(team);
      final x = server.addPreset(team, 'flag', {
        'name': 'Demo: pulled flag',
        'tier': 'secondary',
        'criteria': '',
        'color': 'grey',
        'rank': 90,
        'sensitive': false,
      });
      final y = ids['handwarmers']!;
      server.archivePreset(team, y);
      final z = ids['dehydration_risk']!;
      server.editPreset(team, z, {
        ...server.presetsOf(team).heads[z]!.versions[1]!,
        'criteria': 'Demo: pulled criteria',
      });
      expect(revisionOf(team), r0 + 3);

      Future<PresetsPull> since(int n) => pull(blair, since: n, epoch: epoch);
      final all = await since(r0);
      expect([all.reset, all.revision, all.epoch], [false, r0 + 3, epoch]);
      expect([for (final p in all.presets) p.id]..sort(), [x, y, z]..sort());
      expect(byId(all), heldAbove(team, r0));
      final two = await since(r0 + 1);
      expect([two.reset, two.revision], [false, r0 + 3]);
      expect([for (final p in two.presets) p.id]..sort(), [y, z]..sort());
      final one = await since(r0 + 2);
      expect([for (final p in one.presets) (p.id, p.version, p.body['criteria'])], [(z, 2, 'Demo: pulled criteria')]);
      // Nothing since the newest: the revision it was sent, and no preset.
      expect((await since(r0 + 3)).toJson(), {
        'reset': false,
        'revision': r0 + 3,
        'epoch': epoch,
        'presets': <Object?>[],
      });
    });

    test('answers the greatest revision among the presets it holds, never one no preset carries', () async {
      holdPresets(team);
      final epoch = epochOf(team);
      final r0 = revisionOf(team);
      // A note type head takes the team's next revision too (design 4.3), and is no preset.
      server.takePresetRevision(team);
      expect(revisionOf(team), r0 + 1);
      expect((await pull(blair, since: r0, epoch: epoch)).toJson(), {
        'reset': false,
        'revision': r0,
        'epoch': epoch,
        'presets': <Object?>[],
      });
      // Not above the team's revision, so no reset.
      expect((await pull(blair, since: r0 + 1, epoch: epoch)).toJson(), {
        'reset': false,
        'revision': r0 + 1,
        'epoch': epoch,
        'presets': <Object?>[],
      });
    });

    test('answers everything as a reset when the revision sent is above the team’s', () async {
      holdPresets(team);
      final epoch = epochOf(team);
      final answer = await pull(blair, since: revisionOf(team) + 1, epoch: epoch);
      expect([answer.reset, answer.epoch, answer.revision], [true, epoch, greatestRevision(team)]);
      expect(byId(answer), heldAbove(team));
    });

    test(
      'answers everything as a reset when the epoch sent is not the team’s, or a revision comes without one',
      () async {
        holdPresets(team);
        final epoch = epochOf(team);
        final revision = revisionOf(team);
        final everything = heldAbove(team);
        final another = await pull(blair, since: revision, epoch: uuid());
        expect([another.reset, another.epoch], [true, epoch]);
        expect(byId(another), everything);
        final none = await pull(blair, since: revision);
        expect([none.reset, none.epoch], [true, epoch]);
        expect(byId(none), everything);
        // The API reads the epoch as a UUID, so one in capitals is the team's.
        expect((await pull(blair, since: revision, epoch: epoch.toUpperCase())).reset, isFalse);

        // A database restore renews the epoch (docs/setup.md): a phone holding the old one starts over.
        final renewed = server.renewPresetEpoch(team);
        expect(renewed, isNot(epoch));
        expect(epochOf(team), renewed);
        final old = await pull(blair, since: revision, epoch: epoch);
        expect([old.reset, old.epoch], [true, renewed]);
        expect(byId(old), everything);
        expect((await pull(blair, since: revision, epoch: renewed)).toJson(), {
          'reset': false,
          'revision': revision,
          'epoch': renewed,
          'presets': <Object?>[],
        });
      },
    );

    test('answers everything as a reset when no revision is sent, whatever the epoch', () async {
      // Everything is sent either way, so the phone puts it in place of its copy: a phone that lost
      // its revision but kept rows a restored server no longer has keeps none of them (design 6.1).
      holdPresets(team);
      final epoch = epochOf(team);
      final everything = heldAbove(team);
      for (final sent in [null, epoch, uuid()]) {
        final answer = await pull(blair, epoch: sent);
        expect([answer.reset, answer.epoch, answer.revision], [true, epoch, greatestRevision(team)], reason: sent);
        expect(byId(answer), everything, reason: sent);
      }
    });

    test('refuses a revision that is not a whole number from 0, and an epoch that is not a UUID', () async {
      holdPresets(team);
      final epoch = epochOf(team);
      for (final (since, sent, paths) in [
        ('-1', epoch, ['since']),
        ('1.5', epoch, ['since']),
        ('abc', epoch, ['since']),
        ('12345678901234567890', epoch, ['since']),
        ('1', 'not-an-epoch', ['epoch']),
        // zod's uuid() takes versions 1 to 8 only.
        ('1', '5a1f0c2e-8b7d-0e6a-9c3b-1d2e3f4a5b6c', ['epoch']),
        ('x', 'y', ['since', 'epoch']),
      ]) {
        await expectLater(
          pull(blair, since: since, epoch: sent),
          unreadable(paths),
          reason: '$since $sent',
        );
      }
      // The query is read before the team: one malformed is 422 to someone who is not a member too.
      server.removedFromTeam.add('$dana/$team');
      await expectLater(pull(dana, since: 'abc', epoch: epoch), unreadable(['since']));
      // A number no revision can be is refused or answered as a reset, never a 500. Up to 19 digits
      // it is read, and past what a JavaScript number holds exactly it is one never sent.
      for (final huge in ['9223372036854775808', '9999999999999999999', '9007199254740992']) {
        final answer = await pull(blair, since: huge, epoch: epoch);
        expect(answer.reset, isTrue, reason: huge);
        expect(byId(answer), heldAbove(team), reason: huge);
      }
      // A revision written with leading zeros is read as its number, and the nil UUID is a UUID:
      // here another epoch than the team's, so a reset.
      expect((await pull(blair, since: '0${revisionOf(team)}', epoch: epoch)).reset, isFalse);
      expect((await pull(blair, since: 0, epoch: FakeSyncServer.noPresetEpoch)).reset, isTrue);
    });

    test('gives every member every preset, sensitive flags included, whatever the role, and logs no refusal', () async {
      final ids = holdPresets(team);
      final everything = heldAbove(team);
      final cases = [
        for (final c in (vectors('access')['cases']! as List<Object?>).cast<Map<String, Object?>>())
          (c['name']! as String, (c['permissions']! as List<Object?>).cast<String>()),
        ('no permission', <String>[]),
      ];
      expect(cases.length, greaterThanOrEqualTo(13));
      for (final (name, permissions) in cases) {
        final member = uuid();
        server.permissions[member] = permissions.toSet();
        final audited = server.serverAudit.length;
        final answer = await pull(member);
        expect(byId(answer), everything, reason: name);
        expect(
          answer.presets.any((p) => p.id == ids['pregnancy'] && p.body['sensitive'] == true),
          isTrue,
          reason: name,
        );
        // Nothing is logged of a read that names no patient: no refusal, no read event.
        expect(server.serverAudit.length, audited, reason: name);
      }
    });

    test('refuses a member of another team, and logs it in the platform chain', () async {
      // The fake logs no refusal (its header): what it holds is the 403, with nothing of the team's.
      holdPresets(team);
      holdPresets(otherTeam);
      const outsider = 'e0000000-0000-4000-8000-00000000000e';
      final programAdmin = (vectors('access')['cases']! as List<Object?>).cast<Map<String, Object?>>().singleWhere(
        (c) => c['name'] == 'Program Admin',
      );
      // A Program Admin of the other team only: teamScope finds no active membership in this one.
      server
        ..permissions[outsider] = (programAdmin['permissions']! as List<Object?>).cast<String>().toSet()
        ..removedFromTeam.add('$outsider/$team');
      expect(byId(await pull(outsider, inTeam: otherTeam)), heldAbove(otherTeam));
      await expectLater(
        pull(outsider),
        throwsA(
          isA<ApiException>().having((e) => e.status, 'status', 403).having((e) => e.code, 'code', 'not_a_member'),
        ),
      );
    });

    test('takes no lock and no revision for a team that is up to date, and audits nothing', () async {
      // The fake has no lock to take: what it holds is that a pull takes no revision and audits nothing.
      holdPresets(team);
      final before = revisionOf(team);
      final audited = server.serverAudit.length;
      await pull(blair);
      await pull(blair, since: before, epoch: epochOf(team));
      expect(revisionOf(team), before);
      expect(server.serverAudit.length, audited);
    });

    test('never answers a kind outside the eight, in a pull, a pull since a revision or a reset', () async {
      // Phase 10 adds billing_code_map, a ninth kind no phone reads (phase 10 design 4.3).
      holdPresets(team);
      final epoch = epochOf(team);
      final r0 = revisionOf(team);
      final billing = server.addPreset(team, 'billing_code_map', {'name': 'Demo: billing codes', 'codes': <Object?>[]});
      expect(server.presetsOf(team).heads[billing]!.revision, r0 + 1);
      final raw = await server.handle(blair, team, 'GET', '/v1/presets', null, query: {}) as Map<String, Object?>;
      final kinds = {for (final p in (raw['presets']! as List<Object?>).cast<Map<String, Object?>>()) p['kind']};
      expect(kinds.difference(FakeSyncServer.pulledPresetKinds), isEmpty);
      final everything = await pull(blair);
      expect(everything.presets.any((p) => p.id == billing), isFalse);
      expect(everything.revision, r0);
      // A pull since the last preset the phone reads holds nothing, and says so with its own revision.
      expect((await pull(blair, since: r0, epoch: epoch)).toJson(), {
        'reset': false,
        'revision': r0,
        'epoch': epoch,
        'presets': <Object?>[],
      });
      final reset = await pull(blair, since: r0 + 5, epoch: epoch);
      expect(reset.reset, isTrue);
      expect(reset.presets.any((p) => p.id == billing), isFalse);

      // Such a kind is never read: a head of it whose current version is missing is no fault, in a
      // pull since a revision or a reset.
      final head = server.presetsOf(team).heads[billing]!;
      final taken = server.takePresetRevision(team);
      head
        ..currentVersion += 1
        ..revision = taken;
      expect((await pull(blair, since: r0, epoch: epoch)).toJson(), {
        'reset': false,
        'revision': r0,
        'epoch': epoch,
        'presets': <Object?>[],
      });
      final again = await pull(blair);
      expect([again.reset, again.revision], [true, r0]);
      expect(again.presets.any((p) => p.id == billing), isFalse);
    });

    test('answers a fault while one is missing, and the head with its version once it is there', () async {
      final ids = holdPresets(team);
      final epoch = epochOf(team);
      final r0 = revisionOf(team);
      // A writer that moves a head on and writes no version for it, then an ordinary write after it.
      final broken = ids['handwarmers']!;
      final head = server.presetsOf(team).heads[broken]!;
      final held = (version: head.currentVersion, body: head.versions[head.currentVersion]!);
      final taken = server.takePresetRevision(team);
      head
        ..currentVersion += 1
        ..revision = taken;
      final after = server.addPreset(team, 'flag', {
        'name': 'Demo: pulled after',
        'tier': 'secondary',
        'criteria': '',
        'color': 'grey',
        'rank': 90,
        'sensitive': false,
      });
      expect(revisionOf(team), r0 + 2);

      for (final (since, sent) in [(r0, epoch), (null, null)]) {
        final audited = server.serverAudit.length;
        await expectLater(
          pull(blair, since: since, epoch: sent),
          throwsA(isA<ApiException>().having((e) => e.status, 'status', 500).having((e) => e.code, 'code', 'internal')),
          reason: '$since',
        );
        expect(server.serverAudit.length, audited);
      }
      // Only a head the pull would answer is a fault: one at or below the revision sent is not.
      final past = await pull(blair, since: taken, epoch: epoch);
      expect([past.reset, past.revision, past.epoch], [false, r0 + 2, epoch]);
      expect([for (final p in past.presets) p.id], [after]);

      // Repaired: the version written. The next pull since what the phone holds brings the head.
      head.versions[held.version + 1] = held.body;
      final answer = await pull(blair, since: r0, epoch: epoch);
      expect([answer.reset, answer.revision], [false, r0 + 2]);
      expect([for (final p in answer.presets) p.id]..sort(), [broken, after]..sort());
      expect(answer.presets.singleWhere((p) => p.id == broken).version, held.version + 1);
    });

    // services/api/test/presets-store.test.ts, 'the pull of a team the platform has given nothing yet'.
    test('answers no preset at revision 0 under a fixed epoch, then a reset under the team’s own', () async {
      const unwritten = '7c3b2e4a-0d9f-4a8c-9e5d-3f4a5b6c7d8e';
      const nil = FakeSyncServer.noPresetEpoch;
      final first = await pull(blair, inTeam: unwritten);
      expect(first.toJson(), {'reset': true, 'revision': 0, 'epoch': nil, 'presets': <Object?>[]});
      expect((await pull(blair, since: 0, epoch: nil, inTeam: unwritten)).toJson(), {
        ...first.toJson(),
        'reset': false,
      });
      // A revision above the team's is a reset, answered with revision 0 when no preset comes with
      // it, never the one sent (presets.ts: `reset ? 0`).
      expect((await pull(blair, since: 3, epoch: nil, inTeam: unwritten)).toJson(), first.toJson());
      // The read writes no state row.
      expect(server.presetTeams.containsKey(unwritten), isFalse);

      // The team's first revision makes its row, and its epoch: the next pull is a reset.
      server.addPreset(unwritten, 'settings', {
        'name': 'Team settings',
        'bagMinimumsOn': false,
        'newBagMinimums': <Object?>[],
        'problemCheckDays': 90,
      });
      final second = await pull(blair, since: 0, epoch: nil, inTeam: unwritten);
      expect(second.reset, isTrue);
      expect(second.epoch, epochOf(unwritten));
      expect(second.epoch, isNot(nil));
      expect(second.presets, isNotEmpty);
    });
  });

  // Phase 5's flag changes (design 4.5, 6.2, 6.3): every row of 6.2, each case named as
  // services/api/test/sync-flag-change.test.ts names the API's own, so the two read side by side. Not
  // mirrored, as the fake's header says: the team lock, the audit events and the review queue itself;
  // a notice's shape is (6.3). Written ahead of P5-fake: each case fails until it lands. Alex and
  // Dana are Healthcare Staff, who see sensitive flags; Blair holds no patients.edit; Casey is the
  // CHW preset, who sees no sensitive flag; the admin manages the team's people (team.manage_users).
  group('phase 5: flag changes (design 6.2)', () {
    const otherTeam = '6b2a1d3f-9c8e-4f7b-8d4c-2e3f4a5b6c7d';
    const reason = 'Demo: missed two follow-ups this month';
    const markReason = 'Demo: set on the wrong patient';
    const ice = '\u{1F9CA}';
    late Map<String, String> flags;
    late String patientA;
    late String patientB;
    // Merged into A: one person, two records.
    late String patientC;

    Map<String, Object?> flagBody(String name, String tier, String color, int rank, {Object? sensitive = false}) => {
      'name': name,
      'tier': tier,
      'criteria': '',
      'color': color,
      'rank': rank,
      'sensitive': sensitive,
    };

    setUp(() async {
      for (final user in [alex, blair, casey, dana, admin]) {
        await register(user, 'dev-$user');
      }
      server.permissions
        ..[blair] = const {'patients.view', 'billing.view_codes', 'inventory.view'}
        ..[casey] = FakeSyncServer.chw
        ..[admin] = {...FakeSyncServer.healthcareStaff, 'team.manage_users'};
      flags = {
        for (final (key, body) in [
          ('flag.high', flagBody('High', 'primary', 'red', 10)),
          ('flag.medium', flagBody('Medium', 'primary', 'yellow', 20)),
          ('flag.low', flagBody('Low', 'primary', 'green', 30)),
          ('flag.frost_risk', flagBody('Frost risk', 'secondary', 'blue', 10)),
          ('flag.dehydration_risk', flagBody('Dehydration risk', 'secondary', 'orange', 20)),
          ('flag.pregnancy', flagBody('Pregnancy', 'secondary', 'purple', 30, sensitive: true)),
        ])
          key: server.addPreset(team, 'flag', body, originKey: key),
      };
      patientA = server.seedPatient(preferredName: 'Demo Ash');
      patientB = server.seedPatient(preferredName: 'Demo Birch');
      patientC = server.seedPatient(preferredName: 'Demo Ash two');
      server.merge(patientC, patientA);
    });

    Future<List<Map<String, Object?>>> send(String user, List<Map<String, Object?>> changes) async =>
        results(await push(user, 'dev-$user', changes));

    Map<String, Object?> flagChange(
      String patientId,
      String flagId, {
      String action = 'set',
      Object? why = reason,
      String? recordId,
      Map<String, Object?> more = const {},
    }) => change(
      entityFlagChange,
      'create',
      {'patientId': patientId, 'flagId': flagId, 'action': action, 'reason': why},
      recordId: recordId,
      more: more,
    );

    Map<String, Object?> markOf(String changeId, [String why = markReason, Map<String, Object?> more = const {}]) =>
        change(entityFlagChange, 'set', {'reason': why}, recordId: changeId, field: 'enteredInError', more: more);

    /// What a create's answer says of when the server stored it (6.1): when it was received, and once
    /// on the chart the time it is ordered by and the team index's counter after it. A mark taken says
    /// the counter only; a held change names no counter, since a hold moves no index.
    Map<String, Object?> timesOf(Map<String, Object?> c, {required bool held}) =>
        c['entity'] == entityFlagChange && c['op'] == 'create'
        ? {
            'details': {
              'receivedAt': isA<String>(),
              if (!held) ...{'effectiveAt': isA<String>(), 'indexVersion': isA<int>()},
            },
          }
        : c['entity'] == entityFlagChange && !held
        ? {
            'details': {'indexVersion': isA<int>()},
          }
        : const {};

    Map<String, Object?> taken(Map<String, Object?> c, [int serverVersion = 1]) => {
      'changeId': c['changeId'],
      'status': 'accepted',
      'serverVersion': serverVersion,
      'hash': c['valueHash'],
      ...timesOf(c, held: false),
    };

    Matcher refusedAs(String reason, Map<String, Object?> details) =>
        allOf(containsPair('status', 'rejected'), containsPair('reason', reason), containsPair('details', details));

    Map<String, Object?> heldFor(Map<String, Object?> c, [String why = 'permission']) => {
      'changeId': c['changeId'],
      'status': 'rejected',
      'reason': why,
      'message': 'rejected: $why',
      'quarantined': true,
      'hash': c['valueHash'],
      ...timesOf(c, held: true),
    };

    String idOf(Map<String, Object?> c) => c['recordId']! as String;

    /// The server's notices about [recordId], through its own route: kinds, entities and IDs only.
    Future<List<Map<String, Object?>>> noticesAbout(String user, String recordId) async => [
      for (final n
          in ((await server.handle(user, team, 'GET', '/v1/team/notices', null))! as List<Object?>)
              .cast<Map<String, Object?>>())
        if (n['recordId'] == recordId) n,
    ];

    /// Its sender reads their notices of a record, as a phone's "Got it" does.
    Future<void> readNotices(String user, String recordId) async {
      final unread = [
        for (final n in await noticesAbout(user, recordId))
          if (n['readAt'] == null) n['id']! as String,
      ];
      expect(unread, isNotEmpty);
      for (final id in unread) {
        await server.handle(user, team, 'POST', '/v1/team/notices/$id/read', null);
      }
    }

    test(
      'is taken from anyone who holds patients.edit, at its own time, and logged in its transaction without its reason',
      () async {
        final deviceTime = now.subtract(const Duration(hours: 1)).toIso8601String();
        final correctedTime = now.subtract(const Duration(minutes: 59, seconds: 56)).toIso8601String();
        final made = flagChange(
          patientA,
          flags['flag.high']!,
          more: {'deviceTime': deviceTime, 'correctedTime': correctedTime},
        );
        final answer = await send(alex, [made]);
        expect(answer, [taken(made)]);
        final row = server.records[idOf(made)]!;
        expect([row.entity, row.status, row.author, row.patientId], [entityFlagChange, 'active', alex, patientA]);
        expect(row.attributes, {
          'patientId': patientA,
          'flagId': flags['flag.high'],
          'action': 'set',
          'reason': reason,
          // The corrected time, earlier than the receipt (4.5).
          'effectiveAt': correctedTime,
          'clockVerified': true,
        });
        expect(row.fields['enteredInError']?.value, isNull);
        // Its one field is the mark: the create writes no history of its own.
        expect(server.history.where((h) => h['recordId'] == idOf(made)), isEmpty);
        // Sent again, it answers from its receipt.
        expect(await send(alex, [made]), answer);
      },
    );

    test(
      'a clear and a condition are taken as a set is, each event naming its tier; a merged patient is stored as sent',
      () async {
        final clear = flagChange(patientA, flags['flag.medium']!, action: 'clear');
        final frost = flagChange(patientC, flags['flag.frost_risk']!);
        expect(await send(alex, [clear]), [taken(clear)]);
        expect(await send(dana, [frost]), [taken(frost)]);
        expect(server.records[idOf(clear)]!.attributes['action'], 'clear');
        expect([server.records[idOf(frost)]!.patientId, server.records[idOf(frost)]!.author], [patientC, dana]);
      },
    );

    test('reads IDs in capitals as the database writes them, from a phone: stored and read in lowercase', () async {
      // A patient of its own, so no other case reads this change.
      final patient = server.seedPatient(preferredName: 'Demo Cedar');
      final low = flags['flag.low']!;
      final made = flagChange(patient.toUpperCase(), low.toUpperCase());
      expect(await send(alex, [made]), [taken(made)]);
      final row = server.records[idOf(made)]!;
      expect([row.patientId, row.attributes['patientId'], row.attributes['flagId']], [patient, patient, low]);
      final read =
          (await server.handle(alex, team, 'POST', '/v1/sync/records', {
                'records': [
                  {'entity': entityFlagChange, 'id': idOf(made)},
                ],
              }))!
              as Map<String, Object?>;
      final [shown] = (read['records']! as List<Object?>).cast<Map<String, Object?>>();
      expect(shown['attributes'], allOf(containsPair('patientId', patient), containsPair('flagId', low)));
      // On the chart under its flag.
      final chart = (await server.handle(alex, team, 'GET', '/v1/patients/$patient', null))! as Map<String, Object?>;
      expect(((chart['flags']! as Map<String, Object?>)['primary']! as Map<String, Object?>)['flagId'], low);
    });

    // Review finding S1. This server's clock moves, as the API's database's does between two requests.
    test('answers a create with the times it stored, taken or held, and a retry with the same times', () async {
      var clock = now;
      server = FakeSyncServer(now: () => clock);
      for (final user in [alex, blair]) {
        await register(user, 'dev-$user');
      }
      server.permissions[blair] = const {'patients.view', 'billing.view_codes', 'inventory.view'};
      final dehydration = server.addPreset(team, 'flag', flagBody('Dehydration risk', 'secondary', 'orange', 20));
      final patient = server.seedPatient(preferredName: 'Demo Pine');
      String ms(DateTime t) =>
          DateTime.fromMillisecondsSinceEpoch(t.millisecondsSinceEpoch, isUtc: true).toIso8601String();

      final madeAt = clock.subtract(const Duration(minutes: 3));
      final made = flagChange(patient, dehydration, more: {'deviceTime': madeAt.toIso8601String()});
      final [first] = await send(alex, [made]);
      expect(first, {
        ...taken(made),
        'details': {'receivedAt': ms(clock), 'effectiveAt': ms(madeAt), 'indexVersion': isA<int>()},
      });
      expect(server.records[idOf(made)]!.attributes['effectiveAt'], ms(madeAt));
      // Later, its first answer lost: the stored receipt, with the stored times.
      clock = clock.add(const Duration(minutes: 1));
      expect(await send(alex, [made]), [first]);

      // Held: when the hold received it, the same to a retry.
      final heldAt = clock;
      final held = flagChange(patient, dehydration, action: 'clear', more: {'deviceTime': heldAt.toIso8601String()});
      final [heldAnswer] = await send(blair, [held]);
      expect(heldAnswer, {
        ...heldFor(held),
        'details': {'receivedAt': ms(heldAt)},
      });
      clock = clock.add(const Duration(minutes: 1));
      expect(await send(blair, [held]), [heldAnswer]);
      // Accepted from review, the change is received when it was held, and a retry is answered so.
      server.acceptHeld(held['changeId']! as String);
      clock = clock.add(const Duration(minutes: 1));
      expect(await send(blair, [held]), [
        {
          ...taken(held),
          'details': {'receivedAt': ms(heldAt), 'effectiveAt': ms(heldAt), 'indexVersion': isA<int>()},
        },
      ]);
    });

    test('dates a receipt and the team index on one clock, the database’s, whatever the API’s says', () async {
      var clock = now;
      server = FakeSyncServer(now: () => clock);
      await register(alex, 'dev-$alex');
      final high = server.addPreset(team, 'flag', flagBody('High', 'primary', 'red', 10));
      final low = server.addPreset(team, 'flag', flagBody('Low', 'primary', 'green', 30));
      final patient = server.seedPatient(preferredName: 'Demo Spruce');
      Future<DateTime> receivedAt(Map<String, Object?> c) async {
        final [answer] = await send(alex, [c]);
        return DateTime.parse((answer['details']! as Map<String, Object?>)['receivedAt']! as String);
      }

      final before = await receivedAt(flagChange(patient, high));
      clock = clock.add(const Duration(seconds: 1));
      final index =
          (await server.handle(alex, team, 'POST', '/v1/patients/index', <String, Object?>{}))! as Map<String, Object?>;
      final generated = DateTime.parse(index['generatedAt']! as String);
      clock = clock.add(const Duration(seconds: 1));
      final after = await receivedAt(flagChange(patient, low));
      expect([before.isBefore(generated), generated.isBefore(after)], [true, true]);
    });

    /// The team index's counter its first page names (`<counter>.<projection>`), as [user] downloads it.
    Future<int> indexCounter([String user = alex, String inTeam = team]) async {
      final index =
          (await server.handle(user, inTeam, 'POST', '/v1/patients/index', <String, Object?>{}))!
              as Map<String, Object?>;
      return int.parse((index['version']! as String).split('.').first);
    }

    int counterOf(Map<String, Object?> answer) => (answer['details']! as Map<String, Object?>)['indexVersion']! as int;

    // Review finding VR1: only the server knows which index holds which change. A taken create and a
    // taken mark answer the team index's counter after them.
    test(
      'answers a taken create and a taken mark with the team index’s counter after it, and a retry with the same',
      () async {
        final patient = server.seedPatient(preferredName: 'Demo Larch');
        final before = await indexCounter();
        final made = flagChange(patient, flags['flag.high']!);
        final [first] = await send(alex, [made]);
        expect(first, taken(made));
        expect(counterOf(first), greaterThan(before));
        // An index read since is at or above it; a retry answers the counter it stored.
        expect(await indexCounter(), greaterThanOrEqualTo(counterOf(first)));
        expect(await send(alex, [made]), [first]);

        final mark = markOf(idOf(made));
        final [marked] = await send(alex, [mark]);
        expect(marked, taken(mark));
        expect(counterOf(marked), greaterThan(counterOf(first)));
        expect(await indexCounter(), greaterThanOrEqualTo(counterOf(marked)));
        expect(await send(alex, [mark]), [marked]);

        // A hold moves no index, so its answer names no counter; nor does a mark kept in history.
        final held = flagChange(patient, flags['flag.low']!);
        expect(await send(blair, [held]), [heldFor(held)]);
        final second = markOf(idOf(made), 'Demo: second thoughts');
        final [kept] = await send(admin, [second]);
        expect(kept['details'], {'outcome': 'history_only'});
      },
    );

    // The counter the triage first put off: the test server's version was worked out from the index's
    // content, so it went back to an older number when the content did, and a receipt's counter could
    // never be compared with it.
    test('the team index’s counter is the team’s and only goes up, whatever its content went back to', () async {
      final patient = server.seedPatient(preferredName: 'Demo Larch');
      final start = await indexCounter();
      final set = flagChange(patient, flags['flag.high']!);
      final [setAnswer] = await send(alex, [set]);
      // A clear of it: the index shows again what it showed before the set.
      final clear = flagChange(patient, flags['flag.high']!, action: 'clear');
      final [clearAnswer] = await send(alex, [clear]);
      final [setAt, clearAt] = [counterOf(setAnswer), counterOf(clearAnswer)];
      expect([setAt > start, clearAt > setAt], [true, true]);
      final now = await indexCounter();
      expect(now, greaterThanOrEqualTo(clearAt));
      expect(await indexCounter(), now, reason: 'nothing changed since');
      // Another team's index counts its own changes.
      expect(await indexCounter(alex, otherTeam), 1);
    });

    test('is never later than the server’s receipt: a phone clock ahead is taken at the receipt', () async {
      final ahead = flagChange(
        patientB,
        flags['flag.low']!,
        more: {'deviceTime': now.add(const Duration(days: 1)).toIso8601String(), 'clockVerified': false},
      );
      final correctedAhead = flagChange(
        patientB,
        flags['flag.medium']!,
        more: {'correctedTime': now.add(const Duration(hours: 1)).toIso8601String()},
      );
      final answers = await send(alex, [ahead, correctedAhead]);
      expect(answers, [taken(ahead), taken(correctedAhead)]);
      // Each at its own receipt: the push's moment, and the second change's a moment after it.
      for (final (c, answer) in [(ahead, answers[0]), (correctedAhead, answers[1])]) {
        final details = answer['details']! as Map<String, Object?>;
        expect(server.records[idOf(c)]!.attributes['effectiveAt'], details['receivedAt']);
        expect(details['effectiveAt'], details['receivedAt']);
      }
      expect((answers.first['details']! as Map<String, Object?>)['receivedAt'], now.toIso8601String());
      expect(server.records[idOf(ahead)]!.attributes['clockVerified'], isFalse);
    });

    // Review finding VS6: the API stores each change of a push in a transaction of its own, so two
    // changes capped at their receipt are dated apart, in the order they came. The test server dated
    // every change of a push at one instant, so the fold ordered such a pair by ID.
    test('two creates of one push, both capped at the receipt, are answered two times in the order sent', () async {
      final ahead = {'deviceTime': now.add(const Duration(minutes: 10)).toIso8601String()};
      final low = flagChange(patientB, flags['flag.low']!, more: ahead);
      final high = flagChange(patientB, flags['flag.high']!, more: ahead);
      final answers = await send(alex, [low, high]);
      expect(answers, [taken(low), taken(high)]);
      final times = [
        for (final a in answers) DateTime.parse((a['details']! as Map<String, Object?>)['effectiveAt']! as String),
      ];
      expect(times.first.isBefore(times.last), isTrue, reason: '$times');
      expect(
        [
          for (final c in [low, high]) server.records[idOf(c)]!.attributes['effectiveAt'],
        ],
        [for (final t in times) t.toIso8601String()],
      );
    });

    // Review finding VR4: the test server dated each push from its own clock reading again, so with the
    // clock held still, as most tests hold it, a later push's change was dated before or with an
    // earlier push's later ones. The API dates every change after those it stored before it.
    test('a second push at the same clock reading is dated after the first push’s changes, and its capped change '
        'is the current flag', () async {
      final ahead = {'deviceTime': now.add(const Duration(minutes: 10)).toIso8601String()};
      final low = flagChange(patientB, flags['flag.low']!, more: ahead);
      final high = flagChange(patientB, flags['flag.high']!, more: ahead);
      expect(await send(alex, [low, high]), [taken(low), taken(high)]);
      final medium = flagChange(patientB, flags['flag.medium']!, more: ahead);
      expect(await send(dana, [medium]), [taken(medium)]);
      DateTime at(Map<String, Object?> c) =>
          DateTime.parse(server.records[idOf(c)]!.attributes['effectiveAt']! as String);
      expect([at(low).isBefore(at(high)), at(high).isBefore(at(medium))], [true, true]);
      final index =
          (await server.handle(alex, team, 'POST', '/v1/patients/index', <String, Object?>{}))! as Map<String, Object?>;
      final entry = (index['entries']! as List<Object?>).cast<Map<String, Object?>>().singleWhere(
        (e) => e['patientId'] == patientB,
      );
      expect((entry['flags']! as Map<String, Object?>)['primary'], flags['flag.medium']);
    });

    test('held for review, it takes its time from when the server first received it, not from its accept', () async {
      final ahead = flagChange(
        patientA,
        flags['flag.low']!,
        more: {'deviceTime': now.add(const Duration(days: 1)).toIso8601String(), 'clockVerified': false},
      );
      final earlier = flagChange(
        patientA,
        flags['flag.dehydration_risk']!,
        more: {'deviceTime': now.subtract(const Duration(minutes: 30)).toIso8601String()},
      );
      expect(await send(blair, [ahead, earlier]), [heldFor(ahead), heldFor(earlier)]);
      server.now = () => now.add(const Duration(hours: 2));
      for (final c in [ahead, earlier]) {
        expect(server.acceptHeld(c['changeId']! as String, by: admin)['status'], 'accepted');
      }
      final row = server.records[idOf(ahead)]!;
      expect(row.author, blair);
      // The hold is the receipt.
      expect(row.attributes['effectiveAt'], now.toIso8601String());
      expect(server.records[idOf(earlier)]!.attributes['effectiveAt'], earlier['deviceTime']);
    });

    test('an archived flag, or one archived since, is taken and kept: it stays on the patient', () async {
      final winter = server.addPreset(team, 'flag', flagBody('Demo: Winter outreach', 'secondary', 'teal', 40));
      final setBefore = flagChange(
        patientB,
        winter,
        more: {'deviceTime': now.subtract(const Duration(hours: 2)).toIso8601String()},
      );
      server.archivePreset(team, winter);
      final setAfter = flagChange(patientA, winter);
      final clearAfter = flagChange(patientA, winter, action: 'clear');
      expect(await send(alex, [setBefore]), [taken(setBefore)]);
      expect(await send(dana, [setAfter, clearAfter]), [taken(setAfter), taken(clearAfter)]);
      expect(server.records[idOf(setBefore)]!.attributes['flagId'], winter);
    });

    test('a flag the team does not hold is refused unknown_flag before anything is written, the queue goes on, and Choose a flag settles it', () async {
      final theirs = server.addPreset(otherTeam, 'flag', flagBody('High', 'primary', 'red', 10));
      final item = server.addPreset(team, 'item', {
        'name': 'Demo: Gauze',
        'categoryId': uuid(),
        'unit': 'each',
        'medical': false,
        'captureLot': false,
        'result': null,
      });
      final changes = [
        flagChange(patientA, uuid()),
        flagChange(patientA, theirs),
        // A preset of another kind is no flag.
        flagChange(patientA, item),
        flagChange(patientA, flags['flag.low']!),
      ];
      final answers = await send(alex, changes);
      for (final a in answers.sublist(0, 3)) {
        expect(a, refusedAs('validation', {'problem': 'unknown_flag'}));
      }
      expect(answers[3], taken(changes[3]));
      for (final c in changes.sublist(0, 3)) {
        expect(server.records[idOf(c)], isNull);
      }
      // Choose a flag: the same record, sent again with a flag of the team, settles the refusal.
      final chosen = flagChange(
        patientA,
        flags['flag.medium']!,
        recordId: idOf(changes[0]),
        more: {'supersedes': changes[0]['changeId']},
      );
      expect(await send(alex, [chosen]), [taken(chosen)]);
      expect(server.receipts[changes[0]['changeId']]!.resolved, isTrue);
    });

    test(
      'reads whether a flag is sensitive from its stored body without a cast, so an odd body never stops the push',
      () async {
        final odd = server.addPreset(
          team,
          'flag',
          flagBody('Demo: Odd flag', 'secondary', 'grey', 80, sensitive: 'unknown'),
        );
        final changes = [flagChange(patientB, odd), flagChange(patientB, flags['flag.low']!)];
        expect(await send(casey, changes), [taken(changes[0]), taken(changes[1])]);
      },
    );

    test(
      'a reason empty, untrimmed or over 500 code points is refused reason_invalid, and Change the reason settles it',
      () async {
        final refused = [
          for (final why in ['', '   ', ' Demo: a space before', 'Demo: a line break after\n', 'D' * 501, ice * 501])
            flagChange(patientB, flags['flag.low']!, why: why),
        ];
        final fine = [
          for (final why in ['x', 'D' * 500, ice * 500, '${'D' * 499}$ice'])
            flagChange(patientB, flags['flag.low']!, why: why),
        ];
        // The value's own rule is answered before anything is read: an unknown flag with it too.
        final both = flagChange(patientB, uuid(), why: '');
        final answers = await send(alex, [...refused, ...fine, both]);
        for (final a in [...answers.sublist(0, refused.length), answers.last]) {
          expect(a, refusedAs('validation', {'problem': 'reason_invalid'}));
        }
        expect(answers.sublist(refused.length, refused.length + fine.length), [for (final c in fine) taken(c)]);
        final changed = flagChange(
          patientB,
          flags['flag.low']!,
          why: 'Demo: dehydrated twice this week',
          recordId: idOf(refused[0]),
          more: {'supersedes': refused[0]['changeId']},
        );
        expect(await send(alex, [changed]), [taken(changed)]);
        expect(server.receipts[refused[0]['changeId']]!.resolved, isTrue);
      },
    );

    test(
      'a patient the server lacks is a stale reference; one whose create waits for review holds the change with it',
      () async {
        final nobody = flagChange(uuid(), flags['flag.high']!);
        expect(await send(alex, [nobody]), [
          refusedAs('stale_reference', {'problem': 'patient_missing'}),
        ]);
        // Intake's risk level (8.2): the patient create is held (a role lowered offline), so the risk
        // level, sent once the role is back, waits behind it.
        final intake = change(entityPatient, 'create', consented({'preferredName': 'Demo Mo'}));
        server.permissions[dana] = const {'patients.view', 'billing.view_codes'};
        expect(await send(dana, [intake]), [heldFor(intake)]);
        server.permissions.remove(dana);
        final risk = flagChange(idOf(intake), flags['flag.high']!);
        expect(await send(dana, [risk]), [heldFor(risk, 'awaiting_review')]);
        expect(server.held[risk['changeId']]!.waitsOn, intake['changeId']);
      },
    );

    test('a member without patients.edit is held for a Program Admin, never refused, and the hold is logged', () async {
      final theirs = flagChange(patientB, flags['flag.medium']!);
      expect(await send(alex, [theirs]), [taken(theirs)]);
      final set = flagChange(patientB, flags['flag.high']!);
      final mark = markOf(idOf(theirs));
      expect(await send(blair, [set, mark]), [heldFor(set), heldFor(mark)]);
      expect(server.records[idOf(set)], isNull);
      expect(server.records[idOf(theirs)]!.status, 'active');
    });

    test('a flag hidden from its sender is held, a set or a clear, and so is its author’s mark once it is hidden from them', () async {
      final set = flagChange(patientA, flags['flag.pregnancy']!);
      final clear = flagChange(patientA, flags['flag.pregnancy']!, action: 'clear');
      expect(await send(casey, [set, clear]), [heldFor(set), heldFor(clear)]);
      expect(server.records[idOf(set)], isNull);
      final hers = flagChange(patientA, flags['flag.pregnancy']!);
      expect(await send(dana, [hers]), [taken(hers)]);
      server.permissions[dana] = FakeSyncServer.chw;
      final mark = markOf(idOf(hers));
      expect(await send(dana, [mark]), [heldFor(mark)]);
      expect(server.records[idOf(hers)]!.status, 'active');
    });

    test('is entered in error once, by its author or a Program Admin; anyone else is held for review', () async {
      final alexs = flagChange(patientB, flags['flag.medium']!);
      final danas = flagChange(patientB, flags['flag.frost_risk']!);
      final others = flagChange(patientB, flags['flag.dehydration_risk']!);
      expect(await send(alex, [alexs]), [taken(alexs)]);
      expect(await send(dana, [danas, others]), [taken(danas), taken(others)]);
      final byAuthor = markOf(idOf(alexs));
      expect(await send(alex, [byAuthor]), [taken(byAuthor)]);
      final row = server.records[idOf(alexs)]!;
      expect(
        [row.status, row.fields['enteredInError']!.value, row.fields['enteredInError']!.by],
        [
          'entered_in_error',
          {'reason': markReason},
          alex,
        ],
      );
      expect(row.attributes['reason'], reason);
      // Set once: a second mark, the Program Admin's, is kept in history, and the first stands.
      final second = markOf(idOf(alexs), 'Demo: second thoughts');
      expect(await send(admin, [second]), [
        {
          ...taken(second),
          'server': {
            'value': {'reason': markReason},
            'version': 1,
            'changedBy': alex,
            'changedAt': now.toIso8601String(),
          },
          'details': {'outcome': 'history_only'},
        },
      ]);
      // The Program Admin takes back someone else's change.
      final byAdmin = markOf(idOf(danas));
      expect(await send(admin, [byAdmin]), [taken(byAdmin)]);
      expect(server.records[idOf(danas)]!.fields['enteredInError']!.by, admin);
      // Alex neither made Dana's other change nor manages the team's people: held, then accepted.
      final notHis = markOf(idOf(others));
      expect(await send(alex, [notHis]), [heldFor(notHis)]);
      expect(server.records[idOf(others)]!.status, 'active');
      expect(server.acceptHeld(notHis['changeId']! as String, by: admin)['status'], 'accepted');
      expect(server.records[idOf(others)]!.status, 'entered_in_error');
      // A mark never conflicts, so there is nothing to resolve.
      final resolved = markOf(idOf(alexs), 'Demo: keep mine', {'baseVersion': 1, 'resolution': 'replace'});
      expect(await send(alex, [resolved]), [
        refusedAs('validation', {'problem': 'nothing_to_resolve'}),
      ]);
    });

    test('changes only by its mark, and a mark’s value is checked before anything is read', () async {
      final made = flagChange(patientA, flags['flag.low']!);
      expect(await send(alex, [made]), [taken(made)]);
      Map<String, Object?> setOf(String field, Object? value) =>
          change(entityFlagChange, 'set', value, recordId: idOf(made), field: field);
      final answers = await send(alex, [
        setOf('reason', 'Demo: another reason'),
        setOf('action', 'clear'),
        setOf('flagId', flags['flag.high']),
        markOf(idOf(made), 'No'),
        markOf(idOf(made), 'E' * 301),
        markOf(idOf(made), 'Demo: a space after '),
        setOf('enteredInError', null),
      ]);
      for (final a in answers.sublist(0, 3)) {
        expect(a, refusedAs('validation', {'problem': 'unknown_field'}));
      }
      expect(
        [
          for (final a in answers.sublist(3))
            [
              for (final p in ((a['details']! as Map<String, Object?>)['problems']! as List<Object?>))
                (p! as Map)['path'],
            ],
        ],
        [
          ['reason'],
          ['reason'],
          ['reason'],
          [''],
        ],
      );
      expect(server.records[idOf(made)]!.status, 'active');
    });

    group('a held change that will not reach the chart tells its sender', () {
      test('rejected: one notice, naming the change and its patient, with no text of it', () async {
        final held = flagChange(patientA, flags['flag.high']!);
        expect(await send(blair, [held]), [heldFor(held)]);
        server.rejectHeld(held['changeId']! as String);
        final told = await noticesAbout(blair, idOf(held));
        expect(told, [
          allOf(
            containsPair('kind', 'flag_change_not_applied'),
            containsPair('entity', entityFlagChange),
            containsPair('patientId', patientA),
            containsPair('noteId', null),
          ),
        ]);
        expect(jsonEncode(told), isNot(contains('follow-ups')));
      });

      test('a held mark rejected names the change it was about and that change’s patient', () async {
        final theirs = flagChange(patientC, flags['flag.frost_risk']!);
        expect(await send(alex, [theirs]), [taken(theirs)]);
        final mark = markOf(idOf(theirs));
        expect(await send(blair, [mark]), [heldFor(mark)]);
        server.rejectHeld(mark['changeId']! as String);
        expect(await noticesAbout(blair, idOf(theirs)), [
          allOf(containsPair('kind', 'flag_change_not_applied'), containsPair('patientId', patientC)),
        ]);
      });

      test('refused at its accept: told once, logged on the patient, and the reject after it tells nobody again, read or not', () async {
        final held = flagChange(patientB, flags['flag.medium']!, why: '');
        expect(await send(blair, [held]), [heldFor(held)]);
        expect(
          server.acceptHeld(held['changeId']! as String, by: admin),
          refusedAs('validation', {'problem': 'reason_invalid'}),
        );
        expect(await noticesAbout(blair, idOf(held)), hasLength(1));
        // Blair reads it before the reject: that change was told of already.
        await readNotices(blair, idOf(held));
        server.rejectHeld(held['changeId']! as String);
        expect(await noticesAbout(blair, idOf(held)), hasLength(1));
      });

      test('a change held after its sender read the notice of the same record is told of again; nothing more while one is unread', () async {
        final theirs = flagChange(patientB, flags['flag.frost_risk']!);
        expect(await send(alex, [theirs]), [taken(theirs)]);
        Future<void> marks() async {
          final mark = markOf(idOf(theirs));
          expect(await send(blair, [mark]), [heldFor(mark)]);
          server.rejectHeld(mark['changeId']! as String);
        }

        await marks();
        await marks();
        expect(await noticesAbout(blair, idOf(theirs)), hasLength(1));
        // Blair reads it, finds the change still on the chart and marks it again: told of again.
        await readNotices(blair, idOf(theirs));
        await marks();
        final told = allOf(containsPair('kind', 'flag_change_not_applied'), containsPair('patientId', patientB));
        expect(await noticesAbout(blair, idOf(theirs)), [told, told]);
      });

      test('each held change is told of on its own', () async {
        final first = flagChange(patientA, flags['flag.low']!);
        final second = flagChange(patientA, flags['flag.low']!);
        expect(await send(blair, [first, second]), [heldFor(first), heldFor(second)]);
        for (final c in [first, second]) {
          server.rejectHeld(c['changeId']! as String);
        }
        for (final c in [first, second]) {
          expect(await noticesAbout(blair, idOf(c)), hasLength(1));
        }
      });

      test('a held patient create and its held risk level, both rejected, in either order: both rejects succeed, and the risk level’s sender is told, naming no patient', () async {
        for (final riskFirst in [true, false]) {
          final intake = change(entityPatient, 'create', consented({'preferredName': 'Demo Pip'}));
          final risk = flagChange(idOf(intake), flags['flag.high']!);
          expect(await send(blair, [intake, risk]), [heldFor(intake), heldFor(risk)]);
          final ids = [risk['changeId']! as String, intake['changeId']! as String];
          for (final id in riskFirst ? ids : ids.reversed) {
            server.rejectHeld(id);
          }
          // The patient is on no chart to open; the phone let go of the risk level all the same.
          expect(await noticesAbout(blair, idOf(risk)), [
            allOf(
              containsPair('kind', 'flag_change_not_applied'),
              containsPair('entity', entityFlagChange),
              containsPair('patientId', null),
              containsPair('noteId', null),
            ),
          ], reason: '$riskFirst');
          expect(await noticesAbout(blair, idOf(intake)), isEmpty);
        }
      });

      test('a held risk level whose patient’s create was rejected: its accept is refused and tells nobody, and its reject tells its sender, naming no patient', () async {
        final intake = change(entityPatient, 'create', consented({'preferredName': 'Demo Pip'}));
        final risk = flagChange(idOf(intake), flags['flag.high']!);
        expect(await send(blair, [intake, risk]), [heldFor(intake), heldFor(risk)]);
        server.rejectHeld(intake['changeId']! as String);
        expect(
          server.acceptHeld(risk['changeId']! as String, by: admin),
          refusedAs('stale_reference', {'problem': 'patient_missing'}),
        );
        // Nothing to log it on and no chart to open: the API's refused accept rolls back.
        expect(await noticesAbout(blair, idOf(risk)), isEmpty);
        server.rejectHeld(risk['changeId']! as String);
        expect(await noticesAbout(blair, idOf(risk)), [
          allOf(containsPair('kind', 'flag_change_not_applied'), containsPair('patientId', null)),
        ]);
      });

      test('a held change naming another team’s patient, rejected, tells its sender, naming no patient', () async {
        final theirs = server.seedPatient(preferredName: 'Demo Fir', team: otherTeam);
        final held = flagChange(theirs, flags['flag.high']!);
        expect(await send(blair, [held]), [heldFor(held)]);
        server.rejectHeld(held['changeId']! as String);
        expect(await noticesAbout(blair, idOf(held)), [
          allOf(containsPair('kind', 'flag_change_not_applied'), containsPair('patientId', null)),
        ]);
      });
    });

    // The flag rule where sync reads a flag change (read-rules.ts flagHidden, flagChangeShown and
    // readsRecord's flag branch), each case named as services/api/test/patients-flags-sensitive.test.ts
    // names the API's own. The review queue's cases there are the API's alone (the fake's header).
    group('the flag rule where sync reads a flag change', () {
      const sensitiveOnly = 'e1000000-0000-4000-8000-0000000000e1';
      const coder = 'e2000000-0000-4000-8000-0000000000e2';

      Future<({List<Map<String, Object?>> records, List<Object?> missing})> syncRead(
        String user,
        List<String> ids,
      ) async {
        final body =
            (await server.handle(user, team, 'POST', '/v1/sync/records', {
                  'records': [
                    for (final id in ids) {'entity': entityFlagChange, 'id': id},
                  ],
                }))!
                as Map<String, Object?>;
        return (
          records: (body['records']! as List<Object?>).cast<Map<String, Object?>>(),
          missing: [for (final m in (body['missing']! as List<Object?>)) (m! as Map<String, Object?>)['id']],
        );
      }

      test(
        'leaves out a hidden flag’s change, as a record the team does not have, and logs only what it shows',
        () async {
          // Risk 6 of 12.1: patients.view_sensitive without the problem list sees no sensitive flag.
          server.permissions
            ..[sensitiveOnly] = const {'patients.view', 'patients.edit', 'patients.view_sensitive'}
            ..[coder] = const {'patients.view', 'billing.view_codes', 'patients.view_sensitive'};
          final pregnancy = flagChange(patientA, flags['flag.pregnancy']!);
          final frost = flagChange(patientA, flags['flag.frost_risk']!);
          expect(await send(dana, [pregnancy, frost]), [taken(pregnancy), taken(frost)]);
          final sees = {admin: true, dana: true, casey: false, blair: false, sensitiveOnly: false, coder: true};
          for (final MapEntry(key: user, value: seen) in sees.entries) {
            final before = server.serverAudit.length;
            final read = await syncRead(user, [idOf(pregnancy), idOf(frost)]);
            expect(read.missing, seen ? isEmpty : [idOf(pregnancy)], reason: user);
            expect(
              [for (final r in read.records) r['id']],
              seen ? [idOf(pregnancy), idOf(frost)] : [idOf(frost)],
              reason: user,
            );
            expect(
              [for (final a in server.serverAudit.sublist(before)) (a['action'], a['entityId'], a['patientId'])],
              [if (seen) ('patient.viewed', idOf(pregnancy), patientA), ('patient.viewed', idOf(frost), patientA)],
              reason: user,
            );
            // `missing` names back the id the reader asked for; the records hold nothing of it.
            if (!seen) {
              expect(jsonEncode(read.records), isNot(contains(flags['flag.pregnancy']!)), reason: user);
              expect(jsonEncode(read.records), isNot(contains(idOf(pregnancy))), reason: user);
            }
          }
        },
      );

      test('shows a change whole to one who may see it, and an entered-in-error one’s reasons only to its author and Program Admins', () async {
        final frost = flagChange(patientA, flags['flag.frost_risk']!);
        final mistaken = flagChange(patientA, flags['flag.dehydration_risk']!, why: 'Demo: drank nothing all day');
        expect(await send(dana, [frost, mistaken]), [taken(frost), taken(mistaken)]);
        final mark = markOf(idOf(mistaken));
        expect(await send(dana, [mark]), [taken(mark)]);
        final [shown] = (await syncRead(alex, [idOf(frost)])).records;
        expect(shown, {
          'entity': entityFlagChange,
          'id': idOf(frost),
          'version': 1,
          'status': 'active',
          'authorUserId': dana,
          'createdAt': isA<String>(),
          'updatedAt': isA<String>(),
          'attributes': {
            'patientId': patientA,
            'flagId': flags['flag.frost_risk'],
            'action': 'set',
            'reason': reason,
            'effectiveAt': isA<String>(),
            'clockVerified': true,
          },
          'fields': {
            'enteredInError': {'value': null, 'version': 0, 'changedBy': null, 'changedAt': null},
          },
        });
        for (final user in [dana, admin]) {
          final [own] = (await syncRead(user, [idOf(mistaken)])).records;
          expect([own['status'], own['version']], ['entered_in_error', 2], reason: user);
          expect((own['attributes']! as Map<String, Object?>)['reason'], 'Demo: drank nothing all day', reason: user);
          expect(
            (own['fields']! as Map<String, Object?>)['enteredInError'],
            allOf(
              containsPair('value', {'reason': markReason}),
              containsPair('version', 1),
              containsPair('changedBy', dana),
            ),
            reason: user,
          );
        }
        for (final user in [alex, casey]) {
          final [other] = (await syncRead(user, [idOf(mistaken)])).records;
          expect(other['status'], 'entered_in_error', reason: user);
          expect((other['attributes']! as Map<String, Object?>).keys.toSet(), {
            'action',
            'clockVerified',
            'effectiveAt',
            'flagId',
            'patientId',
          }, reason: user);
          expect(other['fields'], {
            'enteredInError': {
              'value': <String, Object?>{},
              'version': 1,
              'changedBy': dana,
              'changedAt': isA<String>(),
            },
          }, reason: user);
          expect(jsonEncode(other), isNot(contains('drank nothing')), reason: user);
          expect(jsonEncode(other), isNot(contains(markReason)), reason: user);
        }
      });

      test(
        'a member of another team reads none of the team’s flag changes, as records their team does not have',
        () async {
          const neighbour = 'e4000000-0000-4000-8000-0000000000e4';
          server.permissions[neighbour] = FakeSyncServer.healthcareStaff;
          // The other team holds flags of its own, so nothing here turns on its having none.
          server.addPreset(otherTeam, 'flag', flagBody('High', 'primary', 'red', 10));
          final frost = flagChange(patientA, flags['flag.frost_risk']!);
          final high = flagChange(patientA, flags['flag.high']!);
          final mistaken = flagChange(patientA, flags['flag.dehydration_risk']!, why: 'Demo: drank nothing all day');
          expect(await send(dana, [frost, high, mistaken]), [taken(frost), taken(high), taken(mistaken)]);
          final mark = markOf(idOf(mistaken));
          expect(await send(dana, [mark]), [taken(mark)]);
          final asked = [idOf(frost), idOf(high), idOf(mistaken)];
          final before = server.serverAudit.length;
          final body =
              (await server.handle(neighbour, otherTeam, 'POST', '/v1/sync/records', {
                    'records': [
                      for (final id in asked) {'entity': entityFlagChange, 'id': id},
                    ],
                  }))!
                  as Map<String, Object?>;
          expect(body['records'], isEmpty);
          expect([for (final m in (body['missing']! as List<Object?>)) (m! as Map<String, Object?>)['id']], asked);
          expect(server.serverAudit.sublist(before), isEmpty);
          // Their own team reads them.
          expect((await syncRead(alex, asked)).missing, isEmpty);
        },
      );

      test('a retry of a mark kept in history gives the change’s reasons only to its author and Program Admins, as they are now', () async {
        // A patient of its own, so the other cases read only theirs.
        final elsewhere = server.seedPatient(preferredName: 'Demo Cedar');
        final made = flagChange(elsewhere, flags['flag.frost_risk']!, why: 'Demo: Alex’s own');
        // A Program Admin marks Alex's change.
        final first = markOf(idOf(made));
        expect(await send(alex, [made]), [taken(made)]);
        expect(await send(admin, [first]), [taken(first)]);
        const kept = {'outcome': 'history_only'};
        final why = {
          'value': {'reason': markReason},
          'version': 1,
          'changedBy': admin,
          'changedAt': now.toIso8601String(),
        };
        // Marked, by whom and when, and nothing of why: as their sync read shows the field.
        final withheld = {...why, 'value': const <String, Object?>{}};

        // Its author's own second mark is kept in history and answered with the mark that stands.
        final byAlex = markOf(idOf(made), 'Demo: Alex looks again');
        final [alexs] = await send(alex, [byAlex]);
        expect([alexs['details'], alexs['server']], [kept, why]);

        // Dana neither made it nor manages the team's people: her mark is held, a Program Admin
        // accepts it into history, and the same change sent again tells her nothing of why.
        final byDana = markOf(idOf(made), 'Demo: Dana thinks so too');
        expect(await send(dana, [byDana]), [heldFor(byDana)]);
        expect(server.acceptHeld(byDana['changeId']! as String, by: admin)['status'], 'accepted');
        final [danasRetry] = await send(dana, [byDana]);
        expect([danasRetry['status'], danasRetry['details'], danasRetry['server']], ['accepted', kept, withheld]);
        final [read] = (await syncRead(dana, [idOf(made)])).records;
        expect((read['fields']! as Map<String, Object?>)['enteredInError'], withheld);

        // A lead who manages the team's people is answered with why; moved to Healthcare Staff, the
        // same change sent again is answered as they may see it now.
        const lead = 'e3000000-0000-4000-8000-0000000000e3';
        server.permissions[lead] = const {'patients.view', 'patients.edit', 'team.manage_users'};
        await register(lead, 'dev-$lead');
        final byLead = markOf(idOf(made), 'Demo: the lead marks it again');
        final [leads] = await send(lead, [byLead]);
        expect([leads['details'], leads['server']], [kept, why]);
        server.permissions[lead] = FakeSyncServer.healthcareStaff;
        final [leadsRetry] = await send(lead, [byLead]);
        expect([leadsRetry['status'], leadsRetry['details'], leadsRetry['server']], ['accepted', kept, withheld]);
        expect(jsonEncode([danasRetry, leadsRetry]), isNot(contains(markReason)));
      });

      test('a retry is answered with nothing of a flag hidden from its sender since, and logs no read', () async {
        final made = flagChange(patientA, flags['flag.pregnancy']!, why: 'Demo: Dana’s own');
        final first = markOf(idOf(made), 'Demo: on the wrong patient');
        final second = markOf(idOf(made), 'Demo: second thoughts');
        expect(await send(dana, [made, first]), [taken(made), taken(first)]);
        final [kept] = await send(dana, [second]);
        expect(kept, allOf(containsPair('status', 'accepted'), containsPair('details', {'outcome': 'history_only'})));
        expect(
          kept['server'],
          allOf(containsPair('value', {'reason': 'Demo: on the wrong patient'}), containsPair('version', 1)),
        );
        // Dana's role loses sight of sensitive flags; the same change sent again shows nothing of it.
        server.permissions[dana] = FakeSyncServer.chw;
        final before = server.serverAudit.length;
        final [again] = await send(dana, [second]);
        expect(again, allOf(containsPair('status', 'accepted'), containsPair('details', {'outcome': 'history_only'})));
        expect(again['server'], {'value': null, 'version': 0, 'changedBy': null, 'changedAt': null});
        expect(server.serverAudit.sublist(before), isEmpty);
      });
    });
  });

  // Phase 6's orders (design 6.1, 6.3), as fake_server.dart's header lists what it mirrors, each case
  // named after the API test that holds the same rule: services/api/test/sync-orders.test.ts, and for
  // who reads one, sync-orders-read.test.ts. Alex attends, Blair is a student and Casey holds no
  // credential (the API's Ana, Stu and Kim); Dana's role is lowered while their phone is offline
  // (Rae). The team holds the platform's presets, as an install leaves them.
  group('phase 6: orders (design 6.1)', () {
    const otherTeam = '6b2a1d3f-9c8e-4f7b-8d4c-2e3f4a5b6c7d';
    const voidReason = 'Demo: given from the wrong bag';
    const otherVoid = 'Demo: a second look';
    const overrideReason = 'Demo: took it last month with no reaction';
    const result = '95.5';
    late Map<String, String> presets;
    late String plain;
    // Allergic to acetaminophen and latex.
    late String allergic;
    late String acetAllergy;
    late String latexAllergy;
    // One person, two records: the allergy is on the record merged into this one.
    late String survivor;
    late String twinAllergy;
    late String visitPlain;
    late String visitAllergic;
    late String visitSurvivor;

    String gauze() => presets['item.gauze']!;
    String acetaminophen() => presets['item.acetaminophen']!;
    String visitOf(String? patientId) =>
        server.seed(entityEncounter, {'kind': 'medical', 'patientId': ?patientId}, by: alex);
    String noteOn(String encounterId, {TestNoteType type = testNote, Map<String, Object?>? data}) =>
        server.seed(entityNote, {
          'encounterId': encounterId,
          'noteTypeKey': type.key,
          'noteTypeVersion': type.version,
          'data': data ?? const {'care.plan': 'Demo: dressing changed'},
        }, by: alex);

    setUp(() async {
      for (final user in [alex, blair, casey, dana, admin]) {
        await register(user, 'dev-$user');
      }
      server.credentials
        ..[blair] = 'student'
        ..[casey] = 'none'
        ..[admin] = 'none';
      server.permissions[admin] = {...FakeSyncServer.healthcareStaff, 'team.manage_users'};
      presets = givePlatformPresets(server, team);
      plain = server.seedPatient(preferredName: 'Demo Ash');
      allergic = server.seedPatient(preferredName: 'Demo Birch');
      acetAllergy = server.seed(entityAllergy, {'patientId': allergic, 'substance': 'Acetaminophen'});
      latexAllergy = server.seed(entityAllergy, {'patientId': allergic, 'substance': 'Latex'});
      survivor = server.seedPatient(preferredName: 'Demo Cedar');
      final twin = server.seedPatient(preferredName: 'Demo Cedar two');
      twinAllergy = server.seed(entityAllergy, {'patientId': twin, 'substance': 'Acetaminophen'});
      server.merge(twin, survivor);
      visitPlain = visitOf(plain);
      visitAllergic = visitOf(allergic);
      visitSurvivor = visitOf(survivor);
    });

    Future<List<Map<String, Object?>>> send(String user, List<Map<String, Object?>> changes) async =>
        results(await push(user, 'dev-$user', changes));

    Map<String, Object?> valueOf(String encounterId, String itemId, [Map<String, Object?> more = const {}]) => {
      'encounterId': encounterId,
      'itemId': itemId,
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
      ...more,
    };

    Map<String, Object?> order(
      Map<String, Object?> value, {
      String? recordId,
      DateTime? at,
      Map<String, Object?> more = const {},
    }) =>
        change(entityOrder, 'create', value, recordId: recordId, more: {'deviceTime': ?at?.toIso8601String(), ...more});

    Map<String, Object?> voiding(
      String orderId, {
      String reason = voidReason,
      DateTime? at,
      Map<String, Object?> more = const {},
    }) => change(
      entityOrder,
      'set',
      {'reason': reason},
      recordId: orderId,
      field: 'voided',
      more: {'deviceTime': ?at?.toIso8601String(), ...more},
    );

    String idOf(Map<String, Object?> c) => c['recordId']! as String;

    /// Taken, its flags in the answer's details when it has any, and nothing of stock.
    Map<String, Object?> taken(Map<String, Object?> c, [List<String> flags = const []]) => {
      'changeId': c['changeId'],
      'status': 'accepted',
      'serverVersion': 1,
      'hash': c['valueHash'],
      if (flags.isNotEmpty) 'details': {'flags': flags},
    };

    Matcher refusedAs(String reason, Map<String, Object?> details) =>
        allOf(containsPair('status', 'rejected'), containsPair('reason', reason), containsPair('details', details));

    /// Held for a Program Admin (lifecycle 4.2): the phone may let go of it.
    Map<String, Object?> heldFor(Map<String, Object?> c, [String reason = 'permission']) => {
      'changeId': c['changeId'],
      'status': 'rejected',
      'reason': reason,
      'message': 'rejected: $reason',
      'quarantined': true,
      'hash': c['valueHash'],
    };

    String held(Map<String, Object?> c) => c['changeId']! as String;

    /// An order's movements, in the order they were written: its dispense, then its void.
    List<FakeMovement> movementsOf(String orderId) => [
      for (final m in server.movements)
        if (m.orderId == orderId) m,
    ];
    List<(String, int)> moves(String orderId) => [for (final m in movementsOf(orderId)) (m.reason, m.quantity)];

    /// What a count already held of an order's movements: the rows that followed them.
    List<int> absorbedOf(String orderId) => [
      for (final m in movementsOf(orderId))
        for (final a in server.movements)
          if (a.absorbs == m.id) a.quantity,
    ];
    int? balanceOf(String bag, String itemId) => server.balanceOf(team, bag, itemId)?.quantity;
    List<String> openAlerts(String bag, String itemId) => [
      for (final a in server.stockAlerts)
        if (a.isOn(team, bag, itemId) && a.closedAt == null) a.kind,
    ]..sort();
    List<(String, String, String?)> noticesAbout(String recordId) => [
      for (final n in server.notices)
        if (n.recordId == recordId) (n.userId, n.kind, n.patientId),
    ];
    String newBag(String name, [List<Map<String, Object?>> minimums = const []]) =>
        server.addPreset(team, 'bag', {'name': name, 'minimums': minimums});
    Map<String, Object?> itemBody(String name, [Map<String, Object?> more = const {}]) => {
      'name': name,
      'categoryId': presets['order_category.supplies'],
      'unit': 'each',
      'medical': false,
      'captureLot': false,
      'result': null,
      ...more,
    };

    test('takes a valid order at its own time: its row, one dispense and its event in the change’s transaction, and '
        'nothing of stock in the answer', () async {
      final bag = newBag('Demo: first bag');
      final deviceTime = now.subtract(const Duration(minutes: 30));
      final correctedTime = deviceTime.add(const Duration(seconds: 4));
      final made = order(
        valueOf(visitPlain, gauze(), {'quantity': 2, 'locationId': bag}),
        at: deviceTime,
        more: {'correctedTime': correctedTime.toIso8601String()},
      );
      expect(await send(alex, [made]), [taken(made)]);
      final stored = server.records[idOf(made)]!;
      expect(stored.attributes, {
        'encounterId': visitPlain,
        'itemId': gauze(),
        'itemVersion': 1,
        'quantity': 2,
        'locationId': bag,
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
        'flags': <String>[],
        // The corrected time, earlier than the receipt.
        'orderedAt': correctedTime.toIso8601String(),
        'clockVerified': true,
      });
      expect([stored.teamId, stored.author, stored.status], [team, alex, 'active']);
      expect(stored.storedAt!.isAfter(correctedTime), isTrue);
      final [dispense] = movementsOf(idOf(made));
      expect(
        [
          dispense.reason,
          dispense.quantity,
          dispense.bagId,
          dispense.itemId,
          dispense.effectiveAt,
          dispense.receivedAt,
          dispense.recordedBy,
          dispense.clockVerified,
          dispense.deviceId,
          dispense.changeId,
        ],
        ['dispense', -2, bag, gauze(), correctedTime, stored.storedAt, alex, true, 'dev-$alex', made['changeId']],
      );
      // Never counted, the bag owes what it gave: alertEffect opened the line's alert with it.
      expect(balanceOf(bag, gauze()), -2);
      expect(openAlerts(bag, gauze()), ['negative']);
      expect(noticesAbout(idOf(made)), isEmpty);
    });

    test('flags, never refuses, an item the credential may not give: the flags in its row and its answer, a notice '
        'to its author, and an event in its transaction', () async {
      final bag = newBag('Demo: credential bag');
      for (final (by, itemId, labResult, flags) in [
        (blair, acetaminophen(), null, ['needs_ordering_credential']),
        (casey, acetaminophen(), null, ['needs_medical_credential', 'needs_ordering_credential']),
        (casey, presets['item.pregnancy_test']!, 'Positive', ['needs_medical_credential']),
        (casey, gauze(), null, <String>[]),
        // A test is no medication: a student may give it.
        (blair, presets['item.glucose_test']!, result, <String>[]),
        (alex, acetaminophen(), null, <String>[]),
      ]) {
        final made = order(valueOf(visitPlain, itemId, {'locationId': bag, 'labResult': labResult}));
        expect(await send(by, [made]), [taken(made, flags)], reason: '$by orders $itemId');
        expect(server.records[idOf(made)]!.attributes['flags'], flags);
        expect(noticesAbout(idOf(made)), [if (flags.isNotEmpty) (by, 'order_flagged', null)]);
        // The item has left the bag, flagged or not.
        expect(moves(idOf(made)), [('dispense', -1)]);
      }
    });

    test('re-checks allergies over the patient’s merged group: a match the override leaves out flags the order, and '
        'an override is logged whatever the check finds, without its reason', () async {
      final bag = newBag('Demo: allergy bag');
      Map<String, Object?> override(List<String> allergyIds) => {'allergyIds': allergyIds, 'reason': overrideReason};
      for (final (visit, itemId, allergyOverride, flags, logged) in [
        // No stop on the phone, an allergy on the server: unchecked.
        (visitAllergic, acetaminophen(), null, ['allergy_unchecked'], null),
        // Overridden, the IDs in capitals as a phone may send them.
        (visitAllergic, acetaminophen(), override([acetAllergy.toUpperCase()]), <String>[], [acetAllergy]),
        // An override naming another of the patient's allergies leaves the match unchecked.
        (visitAllergic, acetaminophen(), override([latexAllergy]), ['allergy_unchecked'], [latexAllergy]),
        // Clear: nothing matches now, and the override is kept all the same.
        (visitAllergic, gauze(), override([acetAllergy]), <String>[], [acetAllergy]),
        // The allergy is on the record merged into this one.
        (visitSurvivor, acetaminophen(), null, ['allergy_unchecked'], null),
        (visitSurvivor, acetaminophen(), override([twinAllergy]), <String>[], [twinAllergy]),
      ]) {
        final made = order(valueOf(visit, itemId, {'locationId': bag, 'allergyOverride': allergyOverride}));
        expect(await send(alex, [made]), [taken(made, flags)], reason: '$allergyOverride');
        expect(
          server.records[idOf(made)]!.attributes,
          allOf(
            containsPair('flags', flags),
            containsPair('allergyOverride', logged == null ? null : {'allergyIds': logged, 'reason': overrideReason}),
          ),
        );
      }
    });

    test(
      'passes over an allergy entered in error, and reads a word added to the item since the phone’s copy',
      () async {
        final bag = newBag('Demo: words bag');
        final dale = server.seedPatient(preferredName: 'Demo Dale');
        final daleAllergy = server.seed(entityAllergy, {'patientId': dale, 'substance': 'Acetaminophen'});
        final mark = change(
          entityAllergy,
          'set',
          {'reason': 'Demo: recorded on the wrong patient'},
          recordId: daleAllergy,
          field: 'enteredInError',
        );
        expect(
          [
            for (final r in await send(admin, [mark])) r['status'],
          ],
          ['accepted'],
        );
        final erred = order(valueOf(visitOf(dale), acetaminophen(), {'locationId': bag}));
        expect(await send(alex, [erred]), [taken(erred)]);

        final body = itemBody('Demo: fever tablets', {
          'categoryId': presets['order_category.otc'],
          'unit': 'tablet',
          'medical': true,
        });
        final fever = server.addPreset(team, 'item', body);
        final elm = server.seedPatient(preferredName: 'Demo Elm');
        server.seed(entityAllergy, {'patientId': elm, 'substance': 'Paracetamol'});
        final visit = visitOf(elm);
        final first = order(valueOf(visit, fever, {'locationId': bag}));
        expect(await send(alex, [first]), [taken(first)]);
        // The team adds the allergy word; a phone still holding version 1 found no match and sent no override.
        server.editPreset(team, fever, {
          ...body,
          'allergenTerms': ['Paracetamol'],
        });
        final later = order(valueOf(visit, fever, {'locationId': bag}));
        expect(await send(alex, [later]), [
          taken(later, ['allergy_unchecked']),
        ]);
        expect(
          server.records[idOf(later)]!.attributes,
          allOf(containsPair('itemVersion', 1), containsPair('flags', ['allergy_unchecked'])),
        );
      },
    );

    test('takes an archived item, bundle, map or bag, an older version and a finished visit, and stores a bundle, map '
        'or outing the team does not hold as none', () async {
      final v1 = itemBody('Demo: wound wash');
      final wash = server.addPreset(team, 'item', v1);
      server.editPreset(team, wash, {...v1, 'unit': 'bottle'});
      server.archivePreset(team, wash);
      final kit = server.addPreset(team, 'bundle', {
        'name': 'Demo: wash kit',
        'medical': false,
        'prompt': '',
        'lines': [
          {'itemId': wash, 'qty': 1, 'core': true},
        ],
      });
      server.archivePreset(team, kit);
      final map = presets['field_supply_map.wound_care_dressing_applied']!;
      final retired = newBag('Demo: retired bag');
      server.archivePreset(team, retired);
      // A visit finished before its orders reached the server.
      final done = visitOf(plain);
      final note = noteOn(done);
      server.finishNote(note);

      final archived = order(
        valueOf(done, wash, {
          'locationId': retired,
          'source': 'bundle',
          'bundleId': kit,
          'bundleVersion': 1,
          'lot': 'DEMO-LOT-7',
          'expiry': '2027-05-31',
        }),
      );
      final mapped = order(
        valueOf(done, gauze(), {'locationId': retired, 'source': 'mapping', 'mapId': map, 'noteId': note}),
      );
      final unknown = order(
        valueOf(done, gauze(), {
          'locationId': retired,
          'source': 'bundle',
          'bundleId': uuid(),
          'bundleVersion': 1,
          'outingId': uuid(),
        }),
      );
      // A version of the bundle the team never held, a map that is no map, and one it never held.
      final notHeld = order(
        valueOf(done, gauze(), {
          'locationId': retired,
          'source': 'bundle',
          'bundleId': presets['bundle.basic_wound_care'],
          'bundleVersion': 99,
        }),
      );
      final noMap = order(
        valueOf(done, gauze(), {'locationId': retired, 'source': 'mapping', 'mapId': kit, 'noteId': note}),
      );
      final unknownMap = order(
        valueOf(done, gauze(), {'locationId': retired, 'source': 'mapping', 'mapId': uuid(), 'noteId': note}),
      );
      final all = [archived, mapped, unknown, notHeld, noMap, unknownMap];
      expect(await send(alex, all), [for (final c in all) taken(c)]);
      expect(
        server.records[idOf(archived)]!.attributes,
        allOf([
          containsPair('itemId', wash),
          containsPair('itemVersion', 1),
          containsPair('locationId', retired),
          containsPair('bundleId', kit),
          containsPair('bundleVersion', 1),
          containsPair('lot', 'DEMO-LOT-7'),
          containsPair('expiry', '2027-05-31'),
        ]),
      );
      expect(
        server.records[idOf(mapped)]!.attributes,
        allOf(containsPair('source', 'mapping'), containsPair('mapId', map), containsPair('noteId', note)),
      );
      expect(
        server.records[idOf(unknown)]!.attributes,
        allOf([
          containsPair('source', 'bundle'),
          containsPair('bundleId', null),
          containsPair('bundleVersion', null),
          containsPair('outingId', null),
        ]),
      );
      expect(
        server.records[idOf(notHeld)]!.attributes,
        allOf(containsPair('bundleId', null), containsPair('bundleVersion', null)),
      );
      // The note outlives a map that is none: the line stays the note's.
      for (final c in [noMap, unknownMap]) {
        expect(
          server.records[idOf(c)]!.attributes,
          allOf(containsPair('source', 'mapping'), containsPair('mapId', null), containsPair('noteId', note)),
        );
      }
      for (final c in all) {
        expect(moves(idOf(c)), [('dispense', -1)]);
      }
    });

    test('refuses an item or a bag the team does not hold, a result the item does not take and a note of another '
        'visit, writing nothing, and the same record chosen again settles each', () async {
      final bag = newBag('Demo: refusal bag');
      final glucose = presets['item.glucose_test']!;
      final pregnancy = presets['item.pregnancy_test']!;
      final other = noteOn(visitPlain, data: const {'care.plan': 'Demo: socks given'});
      final map = presets['field_supply_map.wound_care_dressing_applied']!;
      final refused = [
        (order(valueOf(visitAllergic, uuid(), {'locationId': bag})), 'unknown_item'),
        // A preset of another kind is no item.
        (order(valueOf(visitAllergic, bag, {'locationId': bag})), 'unknown_item'),
        (order(valueOf(visitAllergic, presets['order_category.otc']!, {'locationId': bag})), 'unknown_item'),
        (order(valueOf(visitAllergic, gauze(), {'locationId': uuid()})), 'unknown_bag'),
        (order(valueOf(visitAllergic, gauze(), {'locationId': gauze()})), 'unknown_bag'),
        (order(valueOf(visitAllergic, glucose, {'locationId': bag, 'labResult': 'high'})), 'result_invalid'),
        (order(valueOf(visitAllergic, glucose, {'locationId': bag, 'labResult': '1e3'})), 'result_invalid'),
        // A choice as written: another case is another answer.
        (order(valueOf(visitAllergic, pregnancy, {'locationId': bag, 'labResult': 'positive'})), 'result_invalid'),
        (order(valueOf(visitAllergic, gauze(), {'locationId': bag, 'labResult': 'Positive'})), 'result_invalid'),
        (order(valueOf(visitAllergic, glucose, {'locationId': bag})), 'result_missing'),
        (order(valueOf(visitAllergic, glucose, {'locationId': bag, 'labResult': ''})), 'result_missing'),
        (
          order(
            valueOf(visitAllergic, gauze(), {'locationId': bag, 'source': 'mapping', 'mapId': map, 'noteId': other}),
          ),
          'note_other_visit',
        ),
      ];
      final answers = await send(alex, [for (final (c, _) in refused) c]);
      for (final (i, (c, problem)) in refused.indexed) {
        expect(answers[i], refusedAs('validation', {'problem': problem}), reason: '${c['value']}');
        expect(server.records[idOf(c)], isNull);
        expect(movementsOf(idOf(c)), isEmpty);
      }

      // Choose the item again, Choose the bag again, Enter the result, Send without the note: the same
      // record, sent again with what was chosen, settles the refusal.
      final fixes = <Map<String, Object?>>[
        {'itemId': gauze()},
        {'itemId': gauze()},
        {'itemId': gauze()},
        {'itemId': gauze(), 'locationId': bag},
        {'itemId': gauze(), 'locationId': bag},
        {'itemId': glucose, 'labResult': result},
        {'itemId': glucose, 'labResult': '187'},
        {'itemId': pregnancy, 'labResult': 'Positive'},
        {'itemId': gauze(), 'labResult': null},
        {'itemId': glucose, 'labResult': result},
        {'itemId': glucose, 'labResult': result},
        {'itemId': gauze(), 'source': 'manual', 'mapId': null, 'noteId': null},
      ];
      final fixed = [
        for (final (i, (c, _)) in refused.indexed)
          order(
            {...c['value']! as Map<String, Object?>, ...fixes[i]},
            recordId: idOf(c),
            more: {'supersedes': c['changeId']},
          ),
      ];
      expect(await send(alex, fixed), [for (final c in fixed) taken(c)]);
      for (final (c, _) in refused) {
        expect(server.receipts[c['changeId']]!.resolved, isTrue);
      }
      expect(
        server.records[idOf(fixed[5])]!.attributes,
        allOf(containsPair('itemId', glucose), containsPair('labResult', result)),
      );
      expect(
        server.records[idOf(fixed[11])]!.attributes,
        allOf(containsPair('source', 'manual'), containsPair('mapId', null), containsPair('noteId', null)),
      );
    });

    test('a visit or a note the server lacks is a stale reference, and one whose create waits for review holds the '
        'order with it until it is decided', () async {
      final bag = newBag('Demo: parents bag');
      final map = presets['field_supply_map.wound_care_dressing_applied']!;
      final noVisit = order(valueOf(uuid(), gauze(), {'locationId': bag}));
      final noNote = order(
        valueOf(visitPlain, gauze(), {'locationId': bag, 'source': 'mapping', 'mapId': map, 'noteId': uuid()}),
      );
      final [noVisitAnswer, noNoteAnswer] = await send(alex, [noVisit, noNote]);
      expect(noVisitAnswer, refusedAs('stale_reference', {'problem': 'encounter_missing'}));
      expect(noNoteAnswer, refusedAs('stale_reference', {'problem': 'encounter_note_missing'}));

      // Dana's role was lowered while their phone was offline: the visit waits for a Program Admin, and
      // the order made at it, sent once the role is back, waits with it.
      server.permissions[dana] = FakeSyncServer.chw;
      final visit = change(entityEncounter, 'create', {'kind': 'medical', 'patientId': plain});
      expect(await send(dana, [visit]), [heldFor(visit)]);
      server.permissions.remove(dana);
      final deviceTime = now.subtract(const Duration(minutes: 20));
      final waiting = order(valueOf(idOf(visit), gauze(), {'locationId': bag}), at: deviceTime);
      expect(await send(dana, [waiting]), [heldFor(waiting, 'awaiting_review')]);
      expect(movementsOf(idOf(waiting)), isEmpty);
      // Decided after its visit: before it, it waits.
      expect(
        server.acceptHeld(held(waiting), by: admin),
        refusedAs('stale_reference', {'problem': 'encounter_missing'}),
      );
      expect(server.acceptHeld(held(visit), by: admin)['status'], 'accepted');
      expect(server.acceptHeld(held(waiting), by: admin)['status'], 'accepted');
      // Applied as a push applies it, dated by its own time and received when it was held.
      final heldAt = server.heldAt[held(waiting)]!;
      final stored = server.records[idOf(waiting)]!;
      expect(
        [stored.author, stored.attributes['orderedAt'], stored.storedAt],
        [dana, deviceTime.toIso8601String(), heldAt],
      );
      final [dispense] = movementsOf(idOf(waiting));
      expect(
        [
          dispense.reason,
          dispense.quantity,
          dispense.effectiveAt,
          dispense.receivedAt,
          dispense.recordedBy,
          dispense.changeId,
        ],
        ['dispense', -1, deviceTime, heldAt, dana, waiting['changeId']],
      );
    });

    test('a change naming its sender’s own create a reviewer rejected is refused stale_reference, not held', () async {
      final bag = newBag('Demo: rejected parents bag');
      final map = presets['field_supply_map.wound_care_dressing_applied']!;
      Map<String, Object?> mapped(String noteId) =>
          valueOf(visitPlain, gauze(), {'locationId': bag, 'source': 'mapping', 'mapId': map, 'noteId': noteId});
      server.permissions[dana] = FakeSyncServer.chw;
      final note = change(entityNote, 'create', {
        'encounterId': visitPlain,
        'noteTypeKey': testNote.key,
        'noteTypeVersion': testNote.version,
        'data': const {'care.plan': 'Demo: dressing changed'},
      });
      final made = order(valueOf(visitPlain, gauze(), {'locationId': bag}));
      expect(await send(dana, [note, made]), [heldFor(note), heldFor(made)]);
      server.permissions.remove(dana);
      // While each waits, what names it waits with it, named in capitals too.
      final waiting = [order(mapped(idOf(note).toUpperCase())), voiding(idOf(made).toUpperCase())];
      expect(await send(dana, waiting), [for (final c in waiting) heldFor(c, 'awaiting_review')]);
      for (final c in [note, made]) {
        server.rejectHeld(held(c));
      }
      final line = order(mapped(idOf(note)));
      final voided = voiding(idOf(made));
      final [lineAnswer, voidAnswer] = await send(dana, [line, voided]);
      expect(lineAnswer, refusedAs('stale_reference', {'problem': 'encounter_note_missing'}));
      expect(voidAnswer, refusedAs('stale_reference', {'problem': 'record_missing'}));
      for (final c in [line, voided]) {
        expect(server.quarantine.containsKey(held(c)), isFalse);
      }
      for (final c in [line, made]) {
        expect(server.records[idOf(c)], isNull);
        expect(movementsOf(idOf(c)), isEmpty);
      }
    });

    test('a version the team does not hold, a body that does not parse or a category it does not hold is a '
        'definition error, written nowhere, and the queue goes on', () async {
      final bag = newBag('Demo: definitions bag');
      final odd = server.addPreset(
        team,
        'item',
        itemBody('Demo: odd item', {
          'result': {'type': 'scale'},
        }),
      );
      final orphan = server.addPreset(team, 'item', itemBody('Demo: orphan item', {'categoryId': uuid()}));
      final potion = server.addPreset(team, 'order_category', {
        'name': 'Demo: potions',
        'behaviour': 'potion',
        'sort': 0,
      });
      final brewed = server.addPreset(team, 'item', itemBody('Demo: brewed item', {'categoryId': potion}));
      final stuck = [
        order(valueOf(visitPlain, gauze(), {'locationId': bag, 'itemVersion': 99})),
        order(valueOf(visitPlain, odd, {'locationId': bag})),
        order(valueOf(visitPlain, orphan, {'locationId': bag})),
        order(valueOf(visitPlain, brewed, {'locationId': bag})),
      ];
      final after = order(valueOf(visitPlain, gauze(), {'locationId': bag}));
      final answers = await send(alex, [...stuck, after]);
      expect(answers, [
        for (final _ in stuck) refusedAs('validation', {'problem': 'definition_error'}),
        taken(after),
      ]);
      for (final c in stuck) {
        expect(server.records[idOf(c)], isNull);
        expect(movementsOf(idOf(c)), isEmpty);
      }
      expect(balanceOf(bag, gauze()), -1);
    });

    test('holds an order from a role lowered while offline, with no movement until a Program Admin accepts it; a '
        'rejected one moves nothing', () async {
      final bag = newBag('Demo: held bag');
      server.permissions[dana] = FakeSyncServer.chw;
      final deviceTime = now.subtract(const Duration(minutes: 15));
      final accepted = order(valueOf(visitPlain, gauze(), {'locationId': bag, 'quantity': 2}), at: deviceTime);
      final rejected = order(valueOf(visitPlain, gauze(), {'locationId': bag}));
      expect(await send(dana, [accepted, rejected]), [heldFor(accepted), heldFor(rejected)]);
      server.permissions.remove(dana);
      for (final c in [accepted, rejected]) {
        expect(server.records[idOf(c)], isNull);
        expect(movementsOf(idOf(c)), isEmpty);
      }
      expect(server.balanceOf(team, bag, gauze()), isNull);
      expect(server.acceptHeld(held(accepted), by: admin)['status'], 'accepted');
      final stored = server.records[idOf(accepted)]!;
      expect(
        [stored.attributes['orderedAt'], stored.storedAt],
        [deviceTime.toIso8601String(), server.heldAt[held(accepted)]],
      );
      expect(moves(idOf(accepted)), [('dispense', -2)]);
      server.rejectHeld(held(rejected));
      expect(server.records[idOf(rejected)], isNull);
      expect(movementsOf(idOf(rejected)), isEmpty);
      expect(balanceOf(bag, gauze()), -2);
    });

    test('a void by its author gives the stock back once, logged with what its create named; a second void is kept '
        'in history', () async {
      final bag = newBag('Demo: void bag');
      final made = order(
        valueOf(visitPlain, gauze(), {'locationId': bag, 'quantity': 3}),
        at: now.subtract(const Duration(minutes: 40)),
      );
      expect(await send(alex, [made]), [taken(made)]);
      final voidTime = now.subtract(const Duration(minutes: 35));
      final voided = voiding(idOf(made), at: voidTime);
      expect(await send(alex, [voided]), [taken(voided)]);
      final stored = server.records[idOf(made)]!;
      expect(stored.status, 'voided');
      expect(stored.state('voided'), {
        'value': {'reason': voidReason},
        'version': 1,
        'changedBy': alex,
        'changedAt': voidTime.toIso8601String(),
      });
      expect(moves(idOf(made)), [('dispense', -3), ('void', 3)]);
      final back = movementsOf(idOf(made)).last;
      expect(
        [
          back.reason,
          back.quantity,
          back.bagId,
          back.itemId,
          back.effectiveAt,
          back.recordedBy,
          back.clockVerified,
          back.deviceId,
          back.changeId,
        ],
        ['void', 3, bag, gauze(), voidTime, alex, true, 'dev-$alex', voided['changeId']],
      );
      expect(balanceOf(bag, gauze()), 0);
      expect(openAlerts(bag, gauze()), isEmpty);

      final again = voiding(idOf(made), reason: 'Demo: a second thought');
      final [answer] = await send(alex, [again]);
      expect(
        answer,
        allOf(
          containsPair('changeId', again['changeId']),
          containsPair('status', 'accepted'),
          containsPair('serverVersion', 1),
        ),
      );
      expect(moves(idOf(made)), [('dispense', -3), ('void', 3)]);
      expect(server.records[idOf(made)]!.fields['voided']!.value, {'reason': voidReason});
    });

    test('a void by anyone else waits for a Program Admin, with no movement until it is accepted', () async {
      final bag = newBag('Demo: someone else’s bag');
      final made = order(valueOf(visitPlain, gauze(), {'locationId': bag}));
      expect(await send(alex, [made]), [taken(made)]);
      final theirs = voiding(idOf(made), at: now.subtract(const Duration(minutes: 5)));
      expect(await send(casey, [theirs]), [heldFor(theirs)]);
      expect(moves(idOf(made)), [('dispense', -1)]);
      expect(server.records[idOf(made)]!.status, 'active');
      expect(server.acceptHeld(held(theirs), by: admin)['status'], 'accepted');
      expect(
        server.records[idOf(made)]!.state('voided'),
        allOf(containsPair('value', {'reason': voidReason}), containsPair('changedBy', casey)),
      );
      final [_, back] = movementsOf(idOf(made));
      expect(
        [back.reason, back.quantity, back.recordedBy, back.receivedAt],
        ['void', 1, casey, server.heldAt[held(theirs)]],
      );
      expect(balanceOf(bag, gauze()), 0);
    });

    test('the same change again is answered from its receipt and moves nothing twice', () async {
      final bag = newBag('Demo: replay bag');
      final made = order(valueOf(visitPlain, acetaminophen(), {'locationId': bag}));
      final first = await send(blair, [made]);
      expect(first, [
        taken(made, ['needs_ordering_credential']),
      ]);
      expect(await send(blair, [made]), first);
      final voided = voiding(idOf(made));
      final voidAnswer = await send(blair, [voided]);
      expect(await send(blair, [voided]), voidAnswer);
      expect(moves(idOf(made)), [('dispense', -1), ('void', 1)]);
      expect(noticesAbout(idOf(made)), hasLength(1));
    });

    test('two phones’ orders of one line leave the same balance and one reminder, in either order', () async {
      server.editPreset(team, presets['settings.team']!, {
        'name': 'Team settings',
        'bagMinimumsOn': true,
        'newBagMinimums': <Object?>[],
        'problemCheckDays': 90,
      });
      for (final (name, first, second) in [('Demo: east bag', alex, blair), ('Demo: west bag', blair, alex)]) {
        final bag = newBag(name, [
          {'itemId': gauze(), 'min': 4},
        ]);
        server.countLine(team, bag, gauze(), 5, at: now.subtract(const Duration(hours: 1)));
        final a = order(
          valueOf(visitPlain, gauze(), {'locationId': bag}),
          at: now.subtract(const Duration(minutes: 10)),
        );
        final b = order(
          valueOf(visitPlain, gauze(), {'locationId': bag}),
          at: now.subtract(const Duration(minutes: 12)),
        );
        expect(await send(first, [a]), [taken(a)]);
        expect(await send(second, [b]), [taken(b)]);
        expect(balanceOf(bag, gauze()), 3);
        expect(openAlerts(bag, gauze()), ['below_minimum']);
      }
    });

    // services/api/test/inventory-movements.test.ts holds the same case for the movement writer.
    test('reads an item the bag never held as not carried, and opens only its negative alert', () async {
      server.editPreset(team, presets['settings.team']!, {
        'name': 'Team settings',
        'bagMinimumsOn': true,
        'newBagMinimums': <Object?>[],
        'problemCheckDays': 90,
      });
      // The bag's minimums name the item, but it was never restocked or counted into the bag: given
      // from it, it is an item that isn't recorded in the bag (PRD main 126), and no minimum counts.
      final bag = newBag('Demo: unlisted bag', [
        {'itemId': gauze(), 'min': 4},
      ]);
      final made = order(valueOf(visitPlain, gauze(), {'quantity': 2, 'locationId': bag}));
      expect(await send(alex, [made]), [taken(made)]);
      expect(server.balanceOf(team, bag, gauze()), (quantity: -2, carried: false));
      expect(openAlerts(bag, gauze()), ['negative']);
    });

    // services/api/test/inventory-movements.test.ts holds the same case for the movement writer.
    test('opens the restock reminder only while the team’s minimums are on, and closes it when they go off', () async {
      void minimumsOn(bool on) => server.editPreset(team, presets['settings.team']!, {
        'name': 'Team settings',
        'bagMinimumsOn': on,
        'newBagMinimums': <Object?>[],
        'problemCheckDays': 90,
      });
      Future<void> give(String bag, int quantity) async {
        final made = order(valueOf(visitPlain, gauze(), {'quantity': quantity, 'locationId': bag}));
        expect(await send(alex, [made]), [taken(made)]);
      }

      minimumsOn(true);
      final bag = newBag('Demo: socks bag', [
        {'itemId': gauze(), 'min': 3},
      ]);
      server.countLine(team, bag, gauze(), 5, at: now.subtract(const Duration(hours: 1)));
      await give(bag, 3);
      expect(openAlerts(bag, gauze()), ['below_minimum']);
      minimumsOn(false);
      await give(bag, 1);
      expect(openAlerts(bag, gauze()), isEmpty);
      minimumsOn(true);
      await give(bag, 1);
      expect(openAlerts(bag, gauze()), ['below_minimum']);
      // The first reminder stays as history; the second is its own row.
      expect(
        [
          for (final a in server.stockAlerts)
            if (a.isOn(team, bag, gauze())) (a.kind, a.closedAt != null),
        ],
        [('below_minimum', true), ('below_minimum', false)],
      );
    });

    // services/api/test/inventory-movements.test.ts holds the same case for the movement writer.
    test('follows a dispense dated before a count with the count that already held it', () async {
      DateTime at(int minutes) => now.add(Duration(minutes: minutes));
      server.editPreset(team, presets['settings.team']!, {
        'name': 'Team settings',
        'bagMinimumsOn': true,
        'newBagMinimums': <Object?>[],
        'problemCheckDays': 90,
      });
      final bag = newBag('Demo: late bag', [
        {'itemId': gauze(), 'min': 2},
      ]);
      server.countLine(team, bag, gauze(), 5, at: at(2));
      server.now = () => at(3);
      final late = order(valueOf(visitPlain, gauze(), {'locationId': bag, 'quantity': 2}), at: at(1));
      expect(await send(alex, [late]), [taken(late)]);
      final dispense = movementsOf(idOf(late)).single;
      final absorbed = server.movements.singleWhere((m) => m.absorbs == dispense.id);
      expect([absorbed.quantity, absorbed.reason, absorbed.effectiveAt], [2, 'count_absorbed', at(3)]);
      expect(server.balanceOf(team, bag, gauze()), (quantity: 5, carried: true));
      expect(openAlerts(bag, gauze()), isEmpty);

      // A dispense dated after the count is no part of it, and moves the sum.
      server.now = () => at(4);
      final after = order(valueOf(visitPlain, gauze(), {'locationId': bag}), at: at(4));
      expect(await send(alex, [after]), [taken(after)]);
      expect(absorbedOf(idOf(after)), isEmpty);
      expect(server.balanceOf(team, bag, gauze()), (quantity: 4, carried: true));
    });

    // services/api/test/inventory-movements.test.ts holds the same case for the movement writer.
    test(
      'absorbs a late void by a count line of 0, and the pair opens only what a changed minimum calls for',
      () async {
        DateTime at(int minutes) => now.add(Duration(minutes: minutes));
        server.editPreset(team, presets['settings.team']!, {
          'name': 'Team settings',
          'bagMinimumsOn': true,
          'newBagMinimums': <Object?>[],
          'problemCheckDays': 90,
        });
        const name = 'Demo: wipes bag';
        final bag = newBag(name, [
          {'itemId': gauze(), 'min': 2},
        ]);
        server.countLine(team, bag, gauze(), 6, at: at(0));
        server.now = () => at(1);
        final made = order(valueOf(visitPlain, gauze(), {'locationId': bag}), at: at(1));
        expect(await send(alex, [made]), [taken(made)]);
        // A count that matches the balance is a row of 0, and still holds what came before it.
        server.countLine(team, bag, gauze(), 5, at: at(3));
        server.editPreset(team, bag, {
          'name': name,
          'minimums': [
            {'itemId': gauze(), 'min': 9},
          ],
        });
        server.now = () => at(4);
        final voided = voiding(idOf(made), at: at(2));
        expect(await send(alex, [voided]), [taken(voided)]);
        expect(moves(idOf(made)), [('dispense', -1), ('void', 1)]);
        expect(absorbedOf(idOf(made)), [-1]);
        expect(server.balanceOf(team, bag, gauze()), (quantity: 5, carried: true));
        // The minimum raised since the last movement opens its reminder, by the pair's last row.
        final back = movementsOf(idOf(made)).last;
        final [alert] = [
          for (final a in server.stockAlerts)
            if (a.isOn(team, bag, gauze())) a,
        ];
        expect([alert.kind, alert.closedAt], ['below_minimum', null]);
        expect(alert.openedByMovement, server.movements.singleWhere((m) => m.absorbs == back.id).id);
      },
    );

    // db/test/stock-movements.test.ts holds the same case for 0028's balance trigger: each row written
    // straight in, past the movement writer, and the line read after it.
    test('lists an item again at a restock, a receipt or a count, and stops at an item no longer carried', () {
      final bag = newBag('Demo: listing bag');
      final steps = <(String, int, int?, ({int quantity, bool carried}))>[
        ('dispense', -1, null, (quantity: -1, carried: false)),
        ('restock_in', 5, null, (quantity: 4, carried: true)),
        ('dispense', -1, null, (quantity: 3, carried: true)),
        ('not_carried', -3, 0, (quantity: 0, carried: false)),
        ('void', 1, null, (quantity: 1, carried: false)),
        ('received', 2, null, (quantity: 3, carried: true)),
        ('not_carried', -3, 0, (quantity: 0, carried: false)),
        ('setup_count', 2, 2, (quantity: 2, carried: true)),
        ('not_carried', -2, 0, (quantity: 0, carried: false)),
        ('recount', 0, 0, (quantity: 0, carried: true)),
        ('restock_out', -1, null, (quantity: -1, carried: true)),
      ];
      for (final (reason, quantity, counted, line) in steps) {
        server.movements.add(
          FakeMovement(
            id: uuid(),
            teamId: team,
            bagId: bag,
            itemId: gauze(),
            quantity: quantity,
            reason: reason,
            orderId: null,
            absorbs: null,
            counted: counted,
            effectiveAt: now,
            receivedAt: now,
            recordedBy: admin,
            clockVerified: true,
            deviceId: null,
            changeId: null,
          ),
        );
        expect(server.balanceOf(team, bag, gauze()), line, reason: reason);
      }
    });

    test('a void sent behind its refused create is applied with the create’s fix: one dispense, one void', () async {
      final bag = newBag('Demo: fix bag');
      final made = order(valueOf(visitPlain, gauze(), {'locationId': uuid()}));
      expect(await send(alex, [made]), [
        refusedAs('validation', {'problem': 'unknown_bag'}),
      ]);
      // The phone held the void behind the refused create, and sends both once the bag is chosen again.
      final fix = order(
        {...made['value']! as Map<String, Object?>, 'locationId': bag},
        recordId: idOf(made),
        more: {'supersedes': made['changeId']},
      );
      final voided = voiding(idOf(made));
      expect(await send(alex, [fix, voided]), [taken(fix), taken(voided)]);
      expect(moves(idOf(made)), [('dispense', -1), ('void', 1)]);
      expect(balanceOf(bag, gauze()), 0);
    });

    test('a void held behind its held order is decided after it, and each moves stock when it is accepted', () async {
      final bag = newBag('Demo: follows bag');
      server.permissions[dana] = FakeSyncServer.chw;
      final made = order(
        valueOf(visitPlain, gauze(), {'locationId': bag}),
        at: now.subtract(const Duration(minutes: 25)),
      );
      expect(await send(dana, [made]), [heldFor(made)]);
      server.permissions.remove(dana);
      final voidTime = now.subtract(const Duration(minutes: 24));
      final voided = voiding(idOf(made), at: voidTime);
      expect(await send(dana, [voided]), [heldFor(voided, 'awaiting_review')]);
      expect(server.acceptHeld(held(voided), by: admin)['status'], isNot('accepted'));
      expect(server.acceptHeld(held(made), by: admin)['status'], 'accepted');
      expect(moves(idOf(made)), [('dispense', -1)]);
      expect(server.acceptHeld(held(voided), by: admin)['status'], 'accepted');
      expect(moves(idOf(made)), [('dispense', -1), ('void', 1)]);
      expect(
        server.records[idOf(made)]!.state('voided'),
        allOf(containsPair('changedBy', dana), containsPair('changedAt', voidTime.toIso8601String())),
      );
      expect(movementsOf(idOf(made)).last.effectiveAt, voidTime);
    });

    test('dates an order by its own time, never after its receipt, and its dispense with it', () async {
      final bag = newBag('Demo: order time bag');
      // A phone whose clock is ahead of the server's.
      final ahead = order(valueOf(visitPlain, gauze(), {'locationId': bag}), at: now.add(const Duration(hours: 1)));
      expect(await send(alex, [ahead]), [taken(ahead)]);
      final stored = server.records[idOf(ahead)]!;
      expect(stored.attributes['orderedAt'], stored.storedAt!.toIso8601String());
      expect(movementsOf(idOf(ahead)).single.effectiveAt, stored.storedAt);
    });

    test('dates a void by its own time, never before its order’s nor after its receipt', () async {
      final bag = newBag('Demo: void time bag');
      final orderedAt = now.subtract(const Duration(minutes: 10));
      final behind = order(valueOf(visitPlain, gauze(), {'locationId': bag}), at: orderedAt);
      final ahead = order(valueOf(visitPlain, gauze(), {'locationId': bag}), at: orderedAt);
      expect(await send(alex, [behind, ahead]), [taken(behind), taken(ahead)]);
      // A phone whose clock is behind the one that placed it, and one that is ahead of the server.
      final early = voiding(idOf(behind), at: now.subtract(const Duration(minutes: 20)));
      final late = voiding(idOf(ahead), at: now.add(const Duration(minutes: 60)));
      expect(await send(alex, [early, late]), [taken(early), taken(late)]);
      expect(movementsOf(idOf(behind)).last.effectiveAt, orderedAt);
      final lateBack = movementsOf(idOf(ahead)).last;
      expect([lateBack.reason, lateBack.effectiveAt], ['void', lateBack.receivedAt]);
    });

    test('stores an order’s clock mark as sent, and an empty result of an item that takes none as none', () async {
      final bag = newBag('Demo: clock mark bag');
      // From a phone whose clock was not verified, with the result left empty on an item that takes none.
      final made = order(
        valueOf(visitPlain, gauze(), {'locationId': bag, 'labResult': ''}),
        more: {'clockVerified': false},
      );
      expect(await send(alex, [made]), [taken(made)]);
      expect(
        server.records[idOf(made)]!.attributes,
        allOf(containsPair('clockVerified', false), containsPair('labResult', null)),
      );
    });

    test('a held order a count came after is absorbed when it is accepted: the balance stays the count', () async {
      final bag = newBag('Demo: absorbed bag');
      server.permissions[dana] = FakeSyncServer.chw;
      final made = order(
        valueOf(visitPlain, gauze(), {'locationId': bag, 'quantity': 2}),
        at: now.subtract(const Duration(minutes: 50)),
      );
      expect(await send(dana, [made]), [heldFor(made)]);
      server.permissions.remove(dana);
      // The bag counted while the order waited: the count already holds what it gave.
      server.countLine(team, bag, gauze(), 6, at: now.subtract(const Duration(minutes: 40)));
      expect(server.acceptHeld(held(made), by: admin)['status'], 'accepted');
      expect(moves(idOf(made)), [('dispense', -2)]);
      expect(absorbedOf(idOf(made)), [2]);
      expect(balanceOf(bag, gauze()), 6);
    });

    test('PL-30: reads the credential held at the order’s time when that time is believed, and the credential now '
        'when it is not', () async {
      final bag = newBag('Demo: credential time bag');
      final received = now.subtract(const Duration(hours: 1));
      server.now = () => received;
      final visit = visitOf(plain);
      server.now = () => now;
      // After the server knew the visit, and before the credential was lowered.
      final orderedAt = received.add(const Duration(milliseconds: 1));
      server.changeCredential(alex, 'student', at: now.subtract(const Duration(minutes: 30)));
      final believed = order(valueOf(visit, acetaminophen(), {'locationId': bag}), at: orderedAt);
      final unverified = order(
        valueOf(visit, acetaminophen(), {'locationId': bag}),
        at: orderedAt,
        more: {'clockVerified': false},
      );
      final beforeVisit = order(
        valueOf(visit, acetaminophen(), {'locationId': bag}),
        at: received.subtract(const Duration(minutes: 1)),
      );
      expect(await send(alex, [believed, unverified, beforeVisit]), [
        taken(believed),
        taken(unverified, ['needs_ordering_credential']),
        taken(beforeVisit, ['needs_ordering_credential']),
      ]);
      // Each movement records whether the clock of the phone that sent its change was verified
      // (review finding A-9): a dispense its order's, a void its own.
      final voids = [
        voiding(idOf(believed), more: {'clockVerified': false}),
        voiding(idOf(unverified)),
      ];
      expect(await send(alex, voids), [for (final v in voids) taken(v)]);
      for (final (made, clocks) in [(believed, (true, false)), (unverified, (false, true))]) {
        expect(
          [for (final m in movementsOf(idOf(made))) (m.reason, m.clockVerified)],
          [('dispense', clocks.$1), ('void', clocks.$2)],
        );
      }
    });

    test('reads IDs sent in capitals as the database writes them', () async {
      final bag = newBag('Demo: capitals bag');
      final note = noteOn(visitAllergic);
      final map = presets['field_supply_map.wound_care_dressing_applied']!;
      final recordId = uuid();
      final made = order(
        valueOf(visitAllergic.toUpperCase(), gauze().toUpperCase(), {
          'locationId': bag.toUpperCase(),
          'source': 'mapping',
          'mapId': map.toUpperCase(),
          'noteId': note.toUpperCase(),
          'allergyOverride': {
            'allergyIds': [acetAllergy.toUpperCase()],
            'reason': overrideReason,
          },
        }),
        recordId: recordId.toUpperCase(),
      );
      expect(await send(alex, [made]), [taken(made)]);
      expect(
        server.records[recordId]!.attributes,
        allOf([
          containsPair('encounterId', visitAllergic),
          containsPair('itemId', gauze()),
          containsPair('locationId', bag),
          containsPair('mapId', map),
          containsPair('noteId', note),
          containsPair('allergyOverride', {
            'allergyIds': [acetAllergy],
            'reason': overrideReason,
          }),
        ]),
      );
      expect([for (final m in movementsOf(recordId)) (m.itemId, m.bagId)], [(gauze(), bag)]);
      final voided = voiding(recordId.toUpperCase());
      expect(await send(alex, [voided]), [taken(voided)]);
      expect(moves(recordId), [('dispense', -1), ('void', 1)]);
    });

    // services/api/test/sync-orders.test.ts holds the same case: the API receives each change of a push
    // in a transaction of its own (push.ts processOne), and the test server each at its own receipt
    // instant (review finding VS6).
    test('receives each order of a push at its own instant, its dispense with it', () async {
      final bag = newBag('Demo: instants bag');
      final first = order(valueOf(visitPlain, gauze(), {'locationId': bag}));
      final second = order(valueOf(visitPlain, gauze(), {'locationId': bag}));
      expect(await send(alex, [first, second]), [taken(first), taken(second)]);
      final at = [
        for (final c in [first, second]) server.records[idOf(c)]!.storedAt!,
      ];
      expect(at.last.isAfter(at.first), isTrue);
      expect([
        for (final c in [first, second]) movementsOf(idOf(c)).single.receivedAt,
      ], at);
    });

    // services/api/test/inventory-rules.test.ts reads the same cases, which the movement writer's
    // alerts and absorbed rows follow.
    test('opens and closes a line’s alerts, and takes a count to hold a movement, as stock-rules.json holds', () {
      final cases = vectors('stock-rules')['cases']! as Map<String, Object?>;
      for (final k in (cases['alertEffect']! as List<Object?>).cast<Map<String, Object?>>()) {
        final i = k['input']! as Map<String, Object?>;
        final effect = FakeSyncServer.alertEffect(
          openKinds: (i['openKinds']! as List<Object?>).cast<String>(),
          after: i['after']! as int,
          minimum: i['minimum'] as int?,
        );
        expect({'open': effect.open, 'close': effect.close}, k['expected'], reason: k['name'] as String?);
      }
      for (final k in (cases['absorbs']! as List<Object?>).cast<Map<String, Object?>>()) {
        final i = k['input']! as Map<String, Object?>;
        expect(
          FakeSyncServer.absorbs(
            movementAt: DateTime.parse(i['movementAt']! as String),
            countsAt: [for (final t in i['countsAt']! as List<Object?>) DateTime.parse(t! as String)],
          ),
          k['expected'],
          reason: k['name'] as String?,
        );
      }
    });

    // services/api/test/sync.test.ts holds the same case over every kind of record the read fetches, an
    // order among them; here another team's member asks for the team's order.
    test('the records read fetches none of another team’s records: each is missing, and nothing is logged', () async {
      const neighbour = 'e4000000-0000-4000-8000-0000000000e4';
      server.permissions[neighbour] = FakeSyncServer.healthcareStaff;
      final made = order(valueOf(visitPlain, gauze()));
      expect(await send(alex, [made]), [taken(made)]);
      final logged = server.serverAudit.length;
      final ref = {'entity': entityOrder, 'id': idOf(made)};
      final theirs =
          (await server.handle(neighbour, otherTeam, 'POST', '/v1/sync/records', {
                'records': [ref],
              }))!
              as Map<String, Object?>;
      expect(
        [theirs['records'], theirs['missing']],
        [
          isEmpty,
          [ref],
        ],
      );
      expect(server.serverAudit, hasLength(logged));
    });

    // services/api/test/sync-orders.test.ts holds the same case on a connection that bypasses
    // row-level security, where only the API's own SQL keeps to the team (review finding B-1 for the
    // visit and the note). Its outing is another team's; here it is an ID no team holds, which the
    // order stores as none all the same, since the test server finds an order's outing in its own team
    // alone (`_outing`).
    test(
      'finds nothing of another team’s by its ID: their item, bag, category, bundle, map, outing, visit or note',
      () async {
        final theirs = givePlatformPresets(server, otherTeam);
        final theirBag = server.addPreset(otherTeam, 'bag', {'name': 'Demo: their bag', 'minimums': <Object?>[]});
        final theirVisit = server.seed(entityEncounter, {'kind': 'medical'}, team: otherTeam);
        final theirNote = server.seed(entityNote, {
          'encounterId': theirVisit,
          'noteTypeKey': testNote.key,
          'noteTypeVersion': testNote.version,
          'data': const {'care.plan': 'Demo: water and socks'},
        }, team: otherTeam);
        final bag = newBag('Demo: bypass bag');
        final note = noteOn(visitPlain, data: const {'care.plan': 'Demo: socks given'});
        final borrowed = server.addPreset(
          team,
          'item',
          itemBody('Demo: borrowed item', {'categoryId': theirs['order_category.otc']}),
        );
        final changes = [
          order(valueOf(visitPlain, theirs['item.gauze']!, {'locationId': bag})),
          order(valueOf(visitPlain, gauze(), {'locationId': theirBag})),
          order(valueOf(visitPlain, borrowed, {'locationId': bag})),
          order(
            valueOf(visitPlain, gauze(), {
              'locationId': bag,
              'source': 'bundle',
              'bundleId': theirs['bundle.basic_wound_care'],
              'bundleVersion': 1,
            }),
          ),
          order(
            valueOf(visitPlain, gauze(), {
              'locationId': bag,
              'source': 'mapping',
              'mapId': theirs['field_supply_map.wound_care_dressing_applied'],
              'noteId': note,
            }),
          ),
          order(valueOf(visitPlain, gauze(), {'locationId': bag, 'outingId': uuid()})),
          order(valueOf(theirVisit, gauze(), {'locationId': bag})),
          // Our visit and our map, with their note.
          order(
            valueOf(visitPlain, gauze(), {
              'locationId': bag,
              'source': 'mapping',
              'mapId': presets['field_supply_map.wound_care_dressing_applied'],
              'noteId': theirNote,
            }),
          ),
        ];
        expect(await send(alex, changes), [
          refusedAs('validation', {'problem': 'unknown_item'}),
          refusedAs('validation', {'problem': 'unknown_bag'}),
          refusedAs('validation', {'problem': 'definition_error'}),
          taken(changes[3]),
          taken(changes[4]),
          taken(changes[5]),
          refusedAs('stale_reference', {'problem': 'encounter_missing'}),
          refusedAs('stale_reference', {'problem': 'encounter_note_missing'}),
        ]);
        expect(
          server.records[idOf(changes[3])]!.attributes,
          allOf(containsPair('bundleId', null), containsPair('bundleVersion', null)),
        );
        expect(
          server.records[idOf(changes[4])]!.attributes,
          allOf(containsPair('mapId', null), containsPair('noteId', note)),
        );
        expect(server.records[idOf(changes[5])]!.attributes, containsPair('outingId', null));
        // Nothing is written for an order naming their visit or their note: no row, no dispense.
        for (final c in changes.sublist(6)) {
          expect(server.records[idOf(c)], isNull);
          expect(movementsOf(idOf(c)), isEmpty);
        }
        // Their bag and their stock moved nothing.
        expect([
          for (final m in server.movements)
            if (m.teamId == otherTeam) m.reason,
        ], isEmpty);
      },
    );

    // services/api/test/sync-orders.test.ts holds the same case on a connection that bypasses
    // row-level security, where only heldCreate's SQL keeps to the team.
    test('a change naming its sender’s own create held in another team is refused stale_reference, not held', () async {
      await server.handle(casey, otherTeam, 'POST', '/v1/devices', {
        'deviceId': 'dev-casey-there',
        'platform': 'android',
        'appVersion': 'test',
        'publicKey': 'key-dev-casey-there',
      });
      final theirPatient = server.seedPatient(preferredName: 'Demo Fir', team: otherTeam);
      final theirVisit = server.seed(entityEncounter, {'kind': 'medical', 'patientId': theirPatient}, team: otherTeam);
      // Casey charts under no credential: their Medical note there is held at the gate.
      final note = change(entityNote, 'create', {
        'encounterId': theirVisit,
        'noteTypeKey': testMedical.key,
        'noteTypeVersion': testMedical.version,
        'data': const {'vitals.pulse': 88},
      });
      final there = await server.handle(casey, otherTeam, 'POST', '/v1/sync/push', {
        'deviceId': 'dev-casey-there',
        'clock': {'deviceTime': now.toIso8601String()},
        'unsynced': {'counts': <String, Object?>{}},
        'changes': [note],
      }) as Map<String, Object?>;
      expect(results(there), [heldFor(note)]);

      final bag = newBag('Demo: their note bag');
      final line = order(
        valueOf(visitPlain, gauze(), {
          'locationId': bag,
          'source': 'mapping',
          'mapId': presets['field_supply_map.wound_care_dressing_applied'],
          'noteId': idOf(note),
        }),
      );
      final [answer] = await send(casey, [line]);
      expect(answer, refusedAs('stale_reference', {'problem': 'encounter_note_missing'}));
      expect(server.quarantine.containsKey(held(line)), isFalse);
      expect(server.records[idOf(line)], isNull);
    });

    group('who reads one (design 5.1, D99)', () {
      // Charts, attending, and sees no patient.
      const eli = 'e1000000-0000-4000-8000-0000000000e1';
      // Manages the team's people (PL-19), charts and views patients; no sensitive key.
      const mgr = 'e2000000-0000-4000-8000-0000000000e2';
      // Billing/Data: views patients and codes, charts nothing.
      const bo = 'e3000000-0000-4000-8000-0000000000e3';
      late Map<String, String> made;

      Future<Map<String, Object?>> readAs(String user, List<String> orderIds) async =>
          (await server.handle(user, team, 'POST', '/v1/sync/records', {
                'records': [
                  for (final id in orderIds) {'entity': entityOrder, 'id': id},
                ],
              }))!
              as Map<String, Object?>;

      setUp(() async {
        for (final d in restrictedNoteTypes) {
          server.noteTypes[(d['key']! as String, d['version']! as int)] = d;
        }
        // Blair attends with every key (the API's Ty); Casey is Healthcare Staff with a CHW
        // credential (Cal); Dana charts and views patients with no sensitive key (Dee).
        server.credentials
          ..[blair] = 'attending'
          ..[casey] = 'chw';
        server.permissions
          ..[dana] = const {'patients.view', 'encounters.chart'}
          ..[eli] = const {'encounters.chart'}
          ..[mgr] = const {'team.manage_users', 'patients.view', 'encounters.chart'}
          ..[bo] = const {'patients.view', 'billing.view_codes', 'inventory.view'};
        final treatment = server.addPreset(
          team,
          'item',
          itemBody('Demo: treatment item', {'medical': true, 'sensitivity': 'treatment'}),
        );
        // A team's own bundle that lists an unmarked item beside a sensitive one.
        final mixedKit = server.addPreset(team, 'bundle', {
          'name': 'Demo: mixed kit',
          'medical': false,
          'prompt': '',
          'lines': [
            {'itemId': gauze(), 'qty': 1, 'core': true},
            {'itemId': presets['item.injection_kit'], 'qty': 1, 'core': true},
          ],
        });
        final raised = server.addPreset(team, 'item', itemBody('Demo: raised item'));
        final lowered = server.addPreset(team, 'item', itemBody('Demo: lowered item', {'sensitivity': 'sensitive'}));
        final broken = server.addPreset(team, 'item', itemBody('Demo: broken item'));
        final note = noteOn(visitPlain, type: testSensitive, data: const {'talk.notes': 'Demo: talked about home'});
        final changes = {
          'plain': order(valueOf(visitPlain, gauze())),
          'medical': order(valueOf(visitPlain, acetaminophen())),
          'sensitive': order(valueOf(visitPlain, presets['item.injection_kit']!)),
          'treatment': order(valueOf(visitPlain, treatment)),
          'bundled': order(
            valueOf(visitPlain, gauze(), {'source': 'bundle', 'bundleId': mixedKit, 'bundleVersion': 1}),
          ),
          'mapped': order(
            valueOf(visitPlain, gauze(), {
              'source': 'mapping',
              'mapId': presets['field_supply_map.wound_care_dressing_applied'],
              'noteId': note,
            }),
          ),
          'raised': order(valueOf(visitPlain, raised)),
          'lowered': order(valueOf(visitPlain, lowered)),
          'broken': order(valueOf(visitPlain, broken)),
        };
        expect(await send(alex, [...changes.values]), [for (final c in changes.values) taken(c)]);
        made = {for (final MapEntry(:key, value: c) in changes.entries) key: idOf(c)};
        // Raised to sensitive after its order; lowered to none after its order, and ordered again at the
        // lowered version.
        server.editPreset(team, raised, itemBody('Demo: raised item', {'sensitivity': 'sensitive'}));
        server.editPreset(team, lowered, itemBody('Demo: lowered item'));
        // A version whose body does not parse: what it marks cannot be told.
        server.editPreset(team, broken, {'name': 'Demo: broken item'});
        final again = order(valueOf(visitPlain, lowered, {'itemVersion': 2}));
        expect(await send(alex, [again]), [taken(again)]);
        made['loweredSince'] = idOf(again);
      });

      const all = [
        'plain',
        'medical',
        'sensitive',
        'treatment',
        'bundled',
        'mapped',
        'raised',
        'lowered',
        'loweredSince',
      ];
      List<String> without(String hidden) => [
        for (final n in all)
          if (n != hidden) n,
      ];
      for (final (who, user, expected) in [
        // Its author reads their own order whatever its marks, even marks that cannot be read.
        ('its author', alex, [...all, 'broken']),
        ('an attending with the sensitive key', blair, all),
        // A CHW credential charts no Medical, which a treatment item's order asks (CO-1, CO-19).
        ('a CHW credential with the sensitive key', casey, without('treatment')),
        // A Program Admin with no credential is read as one.
        ('a Program Admin with no credential', admin, without('treatment')),
        // No sensitive key: not the sensitive item's, the treatment item's, the line its bundle's sensitive
        // item gives away, the line of a note they may not read, nor either marked version.
        ('a member who charts with no sensitive key', dana, ['plain', 'medical', 'loweredSince']),
        // No patients.view: no order at all, though the read itself is theirs.
        ('a member who charts and sees no patient', eli, <String>[]),
      ]) {
        test('gives $who the orders the rule shows them, and reports the rest missing', () async {
          final names = [...made.keys];
          String nameOf(Object? id) => names.firstWhere((n) => made[n] == id);
          final before = server.serverAudit.length;
          final read = await readAs(user, [for (final n in names) made[n]!]);
          expect(
            [for (final r in read['records']! as List<Object?>) nameOf((r! as Map)['id'])]..sort(),
            [...expected]..sort(),
          );
          expect(
            [for (final r in read['missing']! as List<Object?>) nameOf((r! as Map)['id'])]..sort(),
            [
              for (final n in names)
                if (!expected.contains(n)) n,
            ]..sort(),
          );
          // Each order shown is logged as a view of its patient; one reported missing is not.
          final viewed = server.serverAudit.sublist(before);
          expect([for (final e in viewed) nameOf(e['entityId'])]..sort(), [...expected]..sort());
          for (final e in viewed) {
            expect([e['action'], e['patientId']], ['patient.viewed', plain]);
          }
        });
      }

      test('refuses the order read to the CHW and Billing/Data presets, which chart nothing (readNeed)', () async {
        server.permissions[casey] = FakeSyncServer.chw;
        for (final user in [casey, bo]) {
          await expectLater(
            readAs(user, [made['plain']!]),
            throwsA(
              isA<ApiException>().having((e) => e.status, 'status', 403).having((e) => e.code, 'code', 'forbidden'),
            ),
            reason: user,
          );
        }
      });

      test('carries its reason only to its author and to holders of team.manage_users; anyone else reads it voided, '
          'the key left out', () async {
        final voided = voiding(made['plain']!);
        expect(await send(alex, [voided]), [taken(voided)]);
        Future<Object?> voidedFor(String user) async {
          final [record] = (await readAs(user, [made['plain']!]))['records']! as List<Object?>;
          return ((record! as Map)['fields']! as Map)['voided'];
        }

        for (final user in [alex, admin, mgr]) {
          expect(
            await voidedFor(user),
            allOf(
              containsPair('value', {'reason': voidReason}),
              containsPair('version', 1),
              containsPair('changedBy', alex),
            ),
            reason: user,
          );
        }
        for (final user in [blair, casey, dana]) {
          expect(await voidedFor(user), {
            'value': <String, Object?>{},
            'version': 1,
            'changedBy': alex,
            'changedAt': isA<String>(),
          }, reason: user);
        }
      });

      test('reads an order at its row’s version, made when the server received it, with its void', () async {
        final made = order(valueOf(visitPlain, gauze()));
        expect(await send(alex, [made]), [taken(made)]);
        final madeAt = server.records[idOf(made)]!.storedAt!.toIso8601String();
        Future<Map<String, Object?>> readBack() async =>
            ((await readAs(alex, [idOf(made)]))['records']! as List<Object?>).single! as Map<String, Object?>;
        // Each read a minute after the write before it, so no time it sends is the read's own.
        server.now = () => now.add(const Duration(minutes: 1));
        final fresh = await readBack();
        // One transaction made the row and dated its receipt.
        expect(
          [fresh['version'], fresh['status'], fresh['createdAt'], fresh['updatedAt']],
          [1, 'active', madeAt, madeAt],
        );
        expect(fresh['fields'], {
          'voided': {'value': null, 'version': 0, 'changedBy': null, 'changedAt': null},
        });
        final voided = voiding(idOf(made));
        expect(await send(alex, [voided]), [taken(voided)]);
        // Its last write is the void's, received with the stock the void gives back.
        final back = movementsOf(idOf(made)).singleWhere((m) => m.reason == 'void');
        server.now = () => now.add(const Duration(minutes: 2));
        final read = await readBack();
        expect(
          [read['version'], read['status'], read['createdAt'], read['updatedAt']],
          [2, 'voided', madeAt, back.receivedAt.toIso8601String()],
        );
        expect(read['fields'], {
          'voided': {
            'value': {'reason': voidReason},
            'version': 1,
            'changedBy': alex,
            'changedAt': isA<String>(),
          },
        });
      });

      test(
        'sends a void kept in history back with the reason only as the sender may read the order, as they are now',
        () async {
          final shown = made['plain']!;
          final hidden = made['sensitive']!;
          for (final id in [shown, hidden]) {
            final voided = voiding(id);
            expect(await send(alex, [voided]), [taken(voided)]);
          }
          // Its author's own second void is kept in history, answered with the void that stands.
          final [own] = await send(alex, [voiding(shown, reason: otherVoid)]);
          expect(
            own,
            allOf([
              containsPair('status', 'accepted'),
              containsPair('details', {'outcome': 'history_only'}),
              containsPair(
                'server',
                allOf(
                  containsPair('value', {'reason': voidReason}),
                  containsPair('version', 1),
                  containsPair('changedBy', alex),
                ),
              ),
            ]),
          );
          // Anyone else's void is held, a Program Admin accepts it into history, and the same change sent
          // again tells its sender what their read shows: voided, and nothing of why; nothing at all of an
          // order hidden from them.
          for (final (who, orderId, sentBack) in [
            (blair, shown, {'value': <String, Object?>{}, 'version': 1, 'changedBy': alex, 'changedAt': isA<String>()}),
            (dana, hidden, {'value': null, 'version': 0, 'changedBy': null, 'changedAt': null}),
          ]) {
            final theirs = voiding(orderId, reason: otherVoid);
            expect(await send(who, [theirs]), [heldFor(theirs)]);
            expect(server.acceptHeld(held(theirs), by: admin)['status'], 'accepted');
            final [retry] = await send(who, [theirs]);
            expect(
              retry,
              allOf(containsPair('status', 'accepted'), containsPair('details', {'outcome': 'history_only'})),
            );
            expect(retry['server'], sentBack, reason: who);
            expect(jsonEncode(retry), isNot(contains(voidReason)));
          }
        },
      );

      test('tells the sender of a rejected order or alert, naming its patient, and none for a visit with no '
          'patient', () async {
        final note = noteOn(visitPlain, type: testSensitive, data: const {'talk.notes': 'Demo: talked about home'});
        final nobody = visitOf(null);
        Map<String, Object?> alertOn(String patientId, {required bool sensitive}) => change(
          entityPatientAlert,
          'create',
          {'patientId': patientId, 'kind': 'safety', 'text': 'Demo: ask before any exam', 'sensitive': sensitive},
        );
        server.permissions[dana] = FakeSyncServer.chw;
        final holds = {
          'mapped': order(
            valueOf(visitPlain, gauze(), {
              'source': 'mapping',
              'mapId': presets['field_supply_map.wound_care_dressing_applied'],
              'noteId': note,
            }),
          ),
          'sensitive': order(valueOf(visitPlain, presets['item.injection_kit']!)),
          'noPatient': order(valueOf(nobody, gauze())),
          'alertOpen': alertOn(plain, sensitive: false),
          'alertMarked': alertOn(plain, sensitive: true),
        };
        expect(await send(dana, [...holds.values]), [for (final c in holds.values) heldFor(c)]);
        for (final c in holds.values) {
          server.rejectHeld(held(c));
        }
        for (final name in ['mapped', 'sensitive']) {
          expect(noticesAbout(idOf(holds[name]!)), [(dana, 'order_not_applied', plain)], reason: name);
        }
        expect(noticesAbout(idOf(holds['noPatient']!)), [(dana, 'order_not_applied', null)]);
        for (final name in ['alertOpen', 'alertMarked']) {
          expect(noticesAbout(idOf(holds[name]!)), [(dana, 'patient_alert_not_applied', plain)], reason: name);
        }
        // Rejected again, it is decided already (the decide route's 409) and tells them nothing more.
        expect(
          () => server.rejectHeld(held(holds['mapped']!)),
          throwsA(isA<ApiException>().having((e) => e.code, 'code', 'already_decided')),
        );
        expect(noticesAbout(idOf(holds['mapped']!)), hasLength(1));
        // The notice holds no text of what was held, and Dana's own list names it so.
        final listed = await as(dana).listNotices();
        expect(
          [
            for (final n in listed)
              if (holds.values.any((c) => idOf(c) == n.recordId)) (n.kind, n.entity, n.patientId),
          ],
          unorderedEquals([
            ('order_not_applied', entityOrder, plain),
            ('order_not_applied', entityOrder, plain),
            ('order_not_applied', entityOrder, null),
            ('patient_alert_not_applied', entityPatientAlert, plain),
            ('patient_alert_not_applied', entityPatientAlert, plain),
          ]),
        );
        // A held void rejected tells its sender the same, naming the order's patient: the order stands, on
        // the chart, and their phone let go of the void when it was held.
        final theirs = voiding(made['plain']!, reason: otherVoid);
        expect(await send(blair, [theirs]), [heldFor(theirs)]);
        server.rejectHeld(held(theirs));
        expect(noticesAbout(made['plain']!), [(blair, 'order_not_applied', plain)]);
      });

      test('names the patient of a rejected order on a held visit, and of a rejected void of a held order, through '
          'the held creates', () async {
        // Held together for want of a key: a visit and an order made at it, and an order and its void.
        server.permissions[dana] = FakeSyncServer.chw;
        final waitingVisit = change(entityEncounter, 'create', {'kind': 'medical', 'patientId': plain});
        final onIt = order(valueOf(idOf(waitingVisit), gauze()));
        final waitingOrder = order(valueOf(visitPlain, gauze()));
        final undone = voiding(idOf(waitingOrder));
        final sent = [waitingVisit, onIt, waitingOrder, undone];
        expect(await send(dana, sent), [for (final c in sent) heldFor(c)]);
        // Each rejected while what it names still waits: the visit's held create names the order's
        // patient, and the order's held create names the void's visit.
        server.rejectHeld(held(onIt));
        server.rejectHeld(held(undone));
        final told = (dana, 'order_not_applied', plain);
        expect(noticesAbout(idOf(onIt)), [told]);
        expect(noticesAbout(idOf(waitingOrder)), [told]);
        // Rejected after its void, the order tells its sender nothing more of the same record.
        server.rejectHeld(held(waitingOrder));
        expect(noticesAbout(idOf(waitingOrder)), [told]);
      });

      test('tells the sender of a void or an end held after they read the notice of the same record, and nothing more '
          'while one is unread or of a change held before it', () async {
        Future<void> readAll(String user, String recordId) async {
          final unread = [
            for (final n in server.notices)
              if (n.userId == user && n.recordId == recordId && n.readAt == null) n.id,
          ];
          expect(unread, isNotEmpty);
          for (final id in unread) {
            await server.handle(user, team, 'POST', '/v1/team/notices/$id/read', null);
          }
        }

        Future<void> rejected(String user, List<Map<String, Object?>> changes) async {
          expect(await send(user, changes), [for (final c in changes) heldFor(c)]);
          for (final c in changes) {
            server.rejectHeld(held(c));
          }
        }

        final stored = order(valueOf(visitPlain, gauze()));
        final storedAlert = change(entityPatientAlert, 'create', {
          'patientId': plain,
          'kind': 'clinical',
          'text': 'Demo: ask before any exam',
          'sensitive': false,
        });
        expect(await send(alex, [stored, storedAlert]), [taken(stored), taken(storedAlert)]);
        Map<String, Object?> endOf(String alertId) => change(
          entityPatientAlert,
          'set',
          {'reason': 'Demo: no longer a concern'},
          recordId: alertId,
          field: 'ended',
        );
        // Blair may not void Alex's order, nor Dana end an alert: each is held, and rejected.
        server.permissions[dana] = FakeSyncServer.chw;
        for (final (who, recordId, again) in [
          (blair, idOf(stored), () => voiding(idOf(stored), reason: otherVoid)),
          (dana, idOf(storedAlert), () => endOf(idOf(storedAlert))),
        ]) {
          List<(String, String, String?)> mine() => [
            for (final n in noticesAbout(recordId))
              if (n.$1 == who) n,
          ];
          await rejected(who, [again()]);
          await rejected(who, [again()]);
          expect(mine(), hasLength(1), reason: who);
          // Read, and the record still as it was: the next one held is told of.
          await readAll(who, recordId);
          await rejected(who, [again()]);
          expect(mine(), hasLength(2), reason: who);
        }
        // An order and its void held together, rejected one after the other with the first notice read
        // between: the sender was told of the order after both were sent, and the void tells nothing more.
        final made = order(valueOf(visitPlain, gauze()));
        final undone = voiding(idOf(made));
        expect(await send(dana, [made, undone]), [heldFor(made), heldFor(undone)]);
        server.rejectHeld(held(made));
        await readAll(dana, idOf(made));
        server.rejectHeld(held(undone));
        expect(noticesAbout(idOf(made)), [(dana, 'order_not_applied', plain)]);
      });
    });
  });

  // services/api/test/sync-patient-alerts.test.ts and sync-orders-read.test.ts hold the same cases,
  // named alike.
  group('phase 6: patient alerts (design 6.2)', () {
    const otherTeam = '6b2a1d3f-9c8e-4f7b-8d4c-2e3f4a5b6c7d';
    const text = 'Demo: ask before any exam';
    const markedText = 'Demo: talk about the shelter first';
    const endReason = 'Demo: no longer holds';
    late String plain;
    // One person, two records: the twin is merged into the survivor.
    late String survivor;
    late String twin;

    setUp(() async {
      for (final user in [alex, blair, casey, dana, admin]) {
        await register(user, 'dev-$user');
      }
      server.permissions[admin] = {...FakeSyncServer.healthcareStaff, 'team.manage_users'};
      plain = server.seedPatient(preferredName: 'Demo Ash');
      survivor = server.seedPatient(preferredName: 'Demo Cedar');
      twin = server.seedPatient(preferredName: 'Demo Cedar two');
      server.merge(twin, survivor);
    });

    Future<List<Map<String, Object?>>> send(String user, List<Map<String, Object?>> changes) async =>
        results(await push(user, 'dev-$user', changes));

    Map<String, Object?> valueOf(String patientId, [Map<String, Object?> more = const {}]) => {
      'patientId': patientId,
      'kind': 'safety',
      'text': text,
      'sensitive': false,
      ...more,
    };

    Map<String, Object?> alert(
      Map<String, Object?> value, {
      String? recordId,
      DateTime? at,
      Map<String, Object?> more = const {},
    }) => change(
      entityPatientAlert,
      'create',
      value,
      recordId: recordId,
      more: {'deviceTime': ?at?.toIso8601String(), ...more},
    );

    Map<String, Object?> ending(String alertId, {String reason = endReason, DateTime? at}) => change(
      entityPatientAlert,
      'set',
      {'reason': reason},
      recordId: alertId,
      field: 'ended',
      more: {'deviceTime': ?at?.toIso8601String()},
    );

    String idOf(Map<String, Object?> c) => c['recordId']! as String;

    Map<String, Object?> taken(Map<String, Object?> c) => {
      'changeId': c['changeId'],
      'status': 'accepted',
      'serverVersion': 1,
      'hash': c['valueHash'],
    };

    Matcher refusedAs(String reason, Map<String, Object?> details) =>
        allOf(containsPair('status', 'rejected'), containsPair('reason', reason), containsPair('details', details));

    /// Held for a Program Admin (lifecycle 4.2): the phone may let go of it.
    Map<String, Object?> heldFor(Map<String, Object?> c, [String reason = 'permission']) => {
      'changeId': c['changeId'],
      'status': 'rejected',
      'reason': reason,
      'message': 'rejected: $reason',
      'quarantined': true,
      'hash': c['valueHash'],
    };

    String held(Map<String, Object?> c) => c['changeId']! as String;

    List<(String, String?)> historyOf(String alertId) => [
      for (final h in server.history)
        if (h['recordId'] == alertId) (h['kind']! as String, h['by'] as String?),
    ];

    test(
      'is taken from anyone who charts, at its own time, and logged in its transaction with its kind alone',
      () async {
        final deviceTime = now.subtract(const Duration(minutes: 30));
        final correctedTime = deviceTime.add(const Duration(seconds: 4));
        final made = alert(valueOf(plain), at: deviceTime, more: {'correctedTime': correctedTime.toIso8601String()});
        final [answer] = await send(alex, [made]);
        expect(answer, taken(made));
        final stored = server.records[idOf(made)]!;
        expect(stored.attributes, {
          'patientId': plain,
          'kind': 'safety',
          'text': text,
          'sensitive': false,
          // The corrected time, as an allergy's (D35).
          'recordedAt': correctedTime.toIso8601String(),
          'clockVerified': true,
        });
        expect([stored.teamId, stored.author, stored.status, stored.patientId], [team, alex, 'active', plain]);
        expect(stored.storedAt!.isAfter(correctedTime), isTrue);
        // Its one field is the end: the create writes no history of its own.
        expect(stored.fields, isEmpty);
        expect(historyOf(idOf(made)), isEmpty);

        // Sent again, it answers from its receipt and writes nothing more.
        expect(await send(alex, [made]), [answer]);
        expect(historyOf(idOf(made)), isEmpty);
      },
    );

    test(
      'a sensitive alert is stored marked and logged as any alert is: its kind, never its text or its mark',
      () async {
        final made = alert(valueOf(plain, {'kind': 'clinical', 'text': markedText, 'sensitive': true}));
        expect(await send(alex, [made]), [taken(made)]);
        expect(
          server.records[idOf(made)]!.attributes,
          allOf(containsPair('kind', 'clinical'), containsPair('text', markedText), containsPair('sensitive', true)),
        );
      },
    );

    test('a late create naming a merged patient is stored as sent, and logged on the record it names (D27)', () async {
      final made = alert(valueOf(twin, {'kind': 'other'}), more: {'clockVerified': false});
      expect(await send(blair, [made]), [taken(made)]);
      // Reads group by canonical_id (D27): the row keeps the record it named.
      final stored = server.records[idOf(made)]!;
      expect([stored.patientId, stored.author], [twin, blair]);
      expect(stored.attributes, allOf(containsPair('patientId', twin), containsPair('clockVerified', false)));
    });

    test(
      'is ended once, with a reason, by anyone who charts, logged with its kind; a second end is kept in history',
      () async {
        final made = alert(valueOf(plain, {'kind': 'other'}), at: now.subtract(const Duration(minutes: 20)));
        expect(await send(alex, [made]), [taken(made)]);
        final endTime = now.subtract(const Duration(minutes: 10));
        final ended = ending(idOf(made), at: endTime);
        expect(await send(blair, [ended]), [taken(ended)]);
        final stored = server.records[idOf(made)]!;
        expect([stored.status, stored.author, stored.attributes['text']], ['ended', alex, text]);
        expect(stored.state('ended'), {
          'value': {'reason': endReason},
          'version': 1,
          'changedBy': blair,
          'changedAt': endTime.toIso8601String(),
        });
        expect(historyOf(idOf(made)), [('set', blair)]);

        // Its author ends it too, offline: the first end stands, and the second is history.
        final again = ending(idOf(made), reason: 'Demo: no longer needed');
        final [answer] = await send(alex, [again]);
        expect(
          answer,
          allOf(
            containsPair('changeId', again['changeId']),
            containsPair('status', 'accepted'),
            containsPair('serverVersion', 1),
          ),
        );
        expect(server.records[idOf(made)]!.state('ended'), containsPair('value', {'reason': endReason}));
        expect(server.records[idOf(made)]!.state('ended'), containsPair('changedBy', blair));
        expect(historyOf(idOf(made)), [('set', blair), ('kept_both', alex)]);
      },
    );

    test('a patient the server lacks is a stale reference; one whose create waits for review holds the alert, and its '
        'end waits behind the alert', () async {
      final nobody = alert(valueOf(uuid()));
      expect(await send(alex, [nobody]), [
        refusedAs('stale_reference', {'problem': 'patient_missing'}),
      ]);
      expect(server.records[idOf(nobody)], isNull);

      // Dana registers someone while her role is lowered, then adds an alert and ends it once it is back.
      server.permissions[dana] = const {'patients.view', 'billing.view_codes'};
      final intake = change(entityPatient, 'create', consented({'preferredName': 'Demo Mo'}));
      expect(await send(dana, [intake]), [heldFor(intake)]);
      server.permissions.remove(dana);
      final alertTime = now.subtract(const Duration(minutes: 8));
      final made = alert(valueOf(idOf(intake)), at: alertTime);
      final endTime = now.subtract(const Duration(minutes: 6));
      final ended = ending(idOf(made), at: endTime);
      expect(await send(dana, [made, ended]), [heldFor(made, 'awaiting_review'), heldFor(ended, 'awaiting_review')]);
      expect(server.records[idOf(made)], isNull);

      // Each is decided after what it waits on: the end after its alert, the alert after its patient.
      expect(server.acceptHeld(held(ended), by: admin)['status'], isNot('accepted'));
      expect(server.acceptHeld(held(made), by: admin)['status'], isNot('accepted'));
      expect(server.acceptHeld(held(intake), by: admin)['status'], 'accepted');
      final heldAt = server.heldAt[held(made)];
      expect(server.acceptHeld(held(made), by: admin)['status'], 'accepted');
      final stored = server.records[idOf(made)]!;
      expect([stored.patientId, stored.status, stored.author], [idOf(intake), 'active', dana]);
      expect(stored.attributes['recordedAt'], alertTime.toIso8601String());
      // When the server first received it: the hold's time, not the accept's.
      expect(stored.storedAt, heldAt);
      expect(server.acceptHeld(held(ended), by: admin)['status'], 'accepted');
      expect(server.records[idOf(made)]!.status, 'ended');
      expect(server.records[idOf(made)]!.state('ended'), {
        'value': {'reason': endReason},
        'version': 1,
        'changedBy': dana,
        'changedAt': endTime.toIso8601String(),
      });
      expect(historyOf(idOf(made)), [('set', dana)]);
    });

    test('a held alert rejected while its patient’s create still waits tells its sender, naming no patient, and the '
        'patient accepted after adds nothing', () async {
      server.permissions[dana] = const {'patients.view', 'billing.view_codes'};
      final intake = change(entityPatient, 'create', consented({'preferredName': 'Demo Wren'}));
      expect(await send(dana, [intake]), [heldFor(intake)]);
      server.permissions.remove(dana);
      final made = alert(valueOf(idOf(intake)));
      expect(await send(dana, [made]), [heldFor(made, 'awaiting_review')]);
      // The reviewer rejects the alert first: its phone let go of it when it was held, and its patient is
      // on no chart yet to name.
      server.rejectHeld(held(made));
      List<(String, String, String?)> noticesAbout(String recordId) => [
        for (final n in server.notices)
          if (n.recordId == recordId) (n.userId, n.kind, n.patientId),
      ];
      final told = [(dana, 'patient_alert_not_applied', null)];
      expect(noticesAbout(idOf(made)), told);
      // The patient reaches the chart after; the alert never does, and nothing more is told.
      expect(server.acceptHeld(held(intake), by: admin)['status'], 'accepted');
      expect(server.records[idOf(made)], isNull);
      expect(noticesAbout(idOf(made)), told);
    });

    test('a change naming its sender’s own create a reviewer rejected is refused stale_reference, not held', () async {
      server.permissions[dana] = const {'patients.view', 'billing.view_codes'};
      final intake = change(entityPatient, 'create', consented({'preferredName': 'Demo Nell'}));
      final made = alert(valueOf(plain));
      expect(await send(dana, [intake, made]), [heldFor(intake), heldFor(made)]);
      server.permissions.remove(dana);
      // While each waits, what names it waits with it, named in capitals too.
      final waiting = [alert(valueOf(idOf(intake).toUpperCase())), ending(idOf(made).toUpperCase())];
      expect(await send(dana, waiting), [for (final c in waiting) heldFor(c, 'awaiting_review')]);
      for (final c in [intake, made]) {
        server.rejectHeld(held(c));
      }
      final named = alert(valueOf(idOf(intake)));
      final ended = ending(idOf(made));
      final [namedAnswer, endedAnswer] = await send(dana, [named, ended]);
      expect(namedAnswer, refusedAs('stale_reference', {'problem': 'patient_missing'}));
      expect(endedAnswer, refusedAs('stale_reference', {'problem': 'record_missing'}));
      for (final c in [named, ended]) {
        expect(server.quarantine.containsKey(held(c)), isFalse);
      }
      for (final c in [named, made]) {
        expect(server.records[idOf(c)], isNull);
      }
    });

    test('a member without encounters.chart is held for a Program Admin, an alert or an end, never refused: an accept '
        'applies it, a reject writes nothing', () async {
      final alexs = alert(valueOf(plain));
      expect(await send(alex, [alexs]), [taken(alexs)]);
      server.permissions[casey] = FakeSyncServer.chw;
      final made = alert(valueOf(plain, {'kind': 'clinical'}), at: now.subtract(const Duration(minutes: 5)));
      final ended = ending(idOf(alexs));
      expect(await send(casey, [made, ended]), [heldFor(made), heldFor(ended)]);
      expect(server.records[idOf(made)], isNull);
      expect(server.records[idOf(alexs)]!.status, 'active');

      final heldAt = server.heldAt[held(made)];
      expect(server.acceptHeld(held(made), by: admin)['status'], 'accepted');
      final stored = server.records[idOf(made)]!;
      expect([stored.attributes['kind'], stored.author, stored.storedAt], ['clinical', casey, heldAt]);

      server.rejectHeld(held(ended));
      expect(server.records[idOf(alexs)]!.status, 'active');
      expect(server.records[idOf(alexs)]!.fields, isEmpty);
      expect(historyOf(idOf(alexs)), isEmpty);
    });

    // services/api/test/sync-patient-alerts.test.ts holds the same case (I1b's open question 1, H1), with
    // the review queue's listing, which the test server does not keep (6.3).
    test('an end from a sender a sensitive alert is hidden from is held, and applied on a reviewer’s accept', () async {
      // Dana charts with no sensitive key, so a sensitive alert Alex wrote is hidden from her.
      const charting = {'patients.view', 'patients.edit', 'encounters.chart'};
      server.permissions[dana] = charting;
      final marked = alert(valueOf(plain, {'kind': 'clinical', 'text': markedText, 'sensitive': true}));
      final open = alert(valueOf(plain));
      expect(await send(alex, [marked, open]), [taken(marked), taken(open)]);

      final ended = ending(idOf(marked));
      expect(await send(dana, [ended]), [heldFor(ended)]);
      expect([server.records[idOf(marked)]!.status, server.records[idOf(marked)]!.fields], ['active', isEmpty]);
      expect(historyOf(idOf(marked)), isEmpty);

      // A Program Admin's accept ends it as Dana sent it: the accept holds the whole catalog.
      expect(server.acceptHeld(held(ended), by: admin), containsPair('status', 'accepted'));
      final stored = server.records[idOf(marked)]!;
      expect(
        [stored.status, stored.fields['ended']!.value, stored.fields['ended']!.by],
        [
          'ended',
          {'reason': endReason},
          dana,
        ],
      );
      expect(historyOf(idOf(marked)), [('set', dana)]);

      // An alert not marked sensitive is hers to end at once.
      final openEnd = ending(idOf(open));
      expect(await send(dana, [openEnd]), [taken(openEnd)]);
      expect(server.records[idOf(open)]!.status, 'ended');

      // So is its author's own end of a sensitive alert after his role lost the key: an author always
      // reads his alert (CO-18).
      final his = alert(valueOf(plain, {'text': markedText, 'sensitive': true}));
      expect(await send(blair, [his]), [taken(his)]);
      server.permissions[blair] = charting;
      final own = ending(idOf(his));
      expect(await send(blair, [own]), [taken(own)]);
      expect(server.records[idOf(his)]!.status, 'ended');
    });

    test('reads IDs sent in capitals as the database writes them', () async {
      final made = alert(valueOf(plain.toUpperCase()));
      expect(await send(alex, [made]), [taken(made)]);
      final stored = server.records[idOf(made)]!;
      expect([stored.patientId, stored.attributes['patientId']], [plain, plain]);
      final ended = ending(idOf(made).toUpperCase());
      expect(await send(alex, [ended]), [taken(ended)]);
      expect(server.records[idOf(made)]!.status, 'ended');
    });

    // services/api/test/sync-patient-alerts.test.ts holds the same case, on a connection that bypasses
    // row-level security. Of its three, this holds two, their patient and their alert: an alert under
    // their alert's ID the API refuses by the key (server_constraint), which the test server answers
    // record_exists, is not mirrored.
    test(
      'finds nothing of another team’s by its ID: their patient, their alert, or an alert under their alert’s ID',
      () async {
        const neighbour = 'e4000000-0000-4000-8000-0000000000e4';
        server.permissions[neighbour] = FakeSyncServer.healthcareStaff;
        await server.handle(neighbour, otherTeam, 'POST', '/v1/devices', {
          'deviceId': 'dev-$neighbour',
          'platform': 'android',
          'appVersion': 'test',
          'publicKey': 'key-dev-$neighbour',
        });
        final theirPatient = server.seedPatient(preferredName: 'Demo Wren', team: otherTeam);
        final theirs = alert(valueOf(theirPatient));
        expect(
          results(
            (await server.handle(neighbour, otherTeam, 'POST', '/v1/sync/push', {
                  'deviceId': 'dev-$neighbour',
                  'clock': {'deviceTime': now.toIso8601String()},
                  'unsynced': {'counts': <String, Object?>{}},
                  'changes': [theirs],
                }))!
                as Map<String, Object?>,
          ),
          [taken(theirs)],
        );
        final changes = [alert(valueOf(theirPatient)), ending(idOf(theirs))];
        expect(await send(alex, changes), [
          refusedAs('stale_reference', {'problem': 'patient_missing'}),
          refusedAs('stale_reference', {'problem': 'record_missing'}),
        ]);
        final stored = server.records[idOf(theirs)]!;
        expect([stored.teamId, stored.status, stored.fields], [otherTeam, 'active', isEmpty]);
      },
    );

    // services/api/test/sync.test.ts holds the same case over every kind of record the read fetches, an
    // alert among them; here another team's member asks for the team's alert.
    test('the records read fetches none of another team’s records: each is missing, and nothing is logged', () async {
      const neighbour = 'e4000000-0000-4000-8000-0000000000e4';
      server.permissions[neighbour] = FakeSyncServer.healthcareStaff;
      final made = alert(valueOf(plain));
      expect(await send(alex, [made]), [taken(made)]);
      final logged = server.serverAudit.length;
      final ref = {'entity': entityPatientAlert, 'id': idOf(made)};
      final theirs =
          (await server.handle(neighbour, otherTeam, 'POST', '/v1/sync/records', {
                'records': [ref],
              }))!
              as Map<String, Object?>;
      expect(
        [theirs['records'], theirs['missing']],
        [
          isEmpty,
          [ref],
        ],
      );
      expect(server.serverAudit, hasLength(logged));
    });

    // The same case in sync-orders-read.test.ts holds a void's half too, which is the review queue's, and
    // the test server keeps no review queue: this holds the alert's.
    test('reads a held void’s order, and a rejected alert’s patient, in the team only', () async {
      final theirPatient = server.seedPatient(preferredName: 'Demo Elm', team: otherTeam);
      server.permissions[dana] = const {'patients.view'};
      final theirAlert = alert(valueOf(theirPatient));
      expect(await send(dana, [theirAlert]), [heldFor(theirAlert)]);
      server.rejectHeld(held(theirAlert));
      // Naming the other team's patient would fail the reject on the notice's key: told with none named.
      expect(
        [
          for (final n in server.notices)
            if (n.recordId == idOf(theirAlert)) (n.userId, n.kind, n.patientId),
        ],
        [(dana, 'patient_alert_not_applied', null)],
      );
    });

    test('tells the sender of a rejected end, naming its alert’s patient, stored or held, and no patient for an end '
        'of no alert', () async {
      final stored = alert(valueOf(plain));
      expect(await send(alex, [stored]), [taken(stored)]);
      server.permissions[dana] = FakeSyncServer.chw;
      final waiting = alert(valueOf(plain));
      final ends = {'ofStored': ending(idOf(stored)), 'ofHeld': ending(idOf(waiting)), 'ofNone': ending(uuid())};
      // Held for want of the key, the end of a held alert too.
      expect(await send(dana, [waiting, ...ends.values]), [heldFor(waiting), for (final c in ends.values) heldFor(c)]);
      // Each end rejected while its alert is still held.
      for (final c in ends.values) {
        server.rejectHeld(held(c));
      }
      List<(String, String, String?)> noticesAbout(String recordId) => [
        for (final n in server.notices)
          if (n.recordId == recordId) (n.userId, n.kind, n.patientId),
      ];
      final told = (dana, 'patient_alert_not_applied', plain);
      expect(noticesAbout(idOf(stored)), [told]);
      // The held alert's patient, as the queue holds it.
      expect(noticesAbout(idOf(waiting)), [told]);
      // What it was for cannot be told, and the phone let go of it all the same.
      expect(noticesAbout(idOf(ends['ofNone']!)), [(dana, 'patient_alert_not_applied', null)]);
      // Rejected after its end, the alert tells its sender nothing more of the same record.
      server.rejectHeld(held(waiting));
      expect(noticesAbout(idOf(waiting)), [told]);
    });

    group('who reads one (design 5.5)', () {
      // The CHW preset: views patients and charts nothing.
      const cy = 'e5000000-0000-4000-8000-0000000000e5';
      // Billing/Data: views patients and codes, charts nothing.
      const bo = 'e3000000-0000-4000-8000-0000000000e3';
      // Views patients with the sensitive key, and reads no problems: no sensitive projection.
      const vi = 'e6000000-0000-4000-8000-0000000000e6';
      late String open;
      late String marked;
      late String danasOwn;

      Future<Map<String, Object?>> readAs(String user, List<String> alertIds) async =>
          (await server.handle(user, team, 'POST', '/v1/sync/records', {
                'records': [
                  for (final id in alertIds) {'entity': entityPatientAlert, 'id': id},
                ],
              }))!
              as Map<String, Object?>;

      setUp(() async {
        // Casey is Healthcare Staff with a CHW credential (the API's Cal); Dana charts and views
        // patients with no sensitive key (Dee).
        server.credentials[casey] = 'chw';
        server.permissions
          ..[dana] = const {'patients.view', 'encounters.chart'}
          ..[cy] = FakeSyncServer.chw
          ..[bo] = const {'patients.view', 'billing.view_codes', 'inventory.view'}
          ..[vi] = const {'patients.view', 'patients.view_sensitive'};
        final shown = alert(valueOf(plain));
        final hidden = alert(valueOf(plain, {'text': markedText, 'sensitive': true}));
        final own = alert(valueOf(plain, {'sensitive': true}));
        expect(await send(alex, [shown, hidden]), [taken(shown), taken(hidden)]);
        expect(await send(dana, [own]), [taken(own)]);
        [open, marked, danasOwn] = [idOf(shown), idOf(hidden), idOf(own)];
      });

      for (final (who, user, expected) in [
        ('their author, and the sensitive projection', alex, ['open', 'marked', 'danasOwn']),
        ('a Program Admin', admin, ['open', 'marked', 'danasOwn']),
        ('a CHW credential with the sensitive key', casey, ['open', 'marked', 'danasOwn']),
        // The sensitive projection asks patients.view_sensitive: only their own marked alert.
        ('a member who charts with no sensitive key', dana, ['open', 'danasOwn']),
        // The projection asks for the problems too: the sensitive key alone reads no marked alert.
        ('a member with the sensitive key who reads no problems', vi, ['open']),
        ('the CHW preset', cy, ['open']),
        ('the Billing/Data preset', bo, ['open']),
      ]) {
        test('gives $who the alerts the rule shows them, and reports the rest missing', () async {
          final names = {'open': open, 'marked': marked, 'danasOwn': danasOwn};
          String nameOf(Object? id) => names.entries.firstWhere((e) => e.value == id).key;
          final read = await readAs(user, names.values.toList());
          expect(
            [for (final r in (read['records']! as List<Object?>).cast<Map<String, Object?>>()) nameOf(r['id'])]..sort(),
            [...expected]..sort(),
          );
          expect(
            [for (final r in (read['missing']! as List<Object?>).cast<Map<String, Object?>>()) nameOf(r['id'])]..sort(),
            [
              for (final n in names.keys)
                if (!expected.contains(n)) n,
            ]..sort(),
          );
          // Each read is logged as a view of the patient.
          final viewed = [
            for (final e in server.serverAudit)
              if (e['action'] == 'patient.viewed' && e['userId'] == user && names.containsValue(e['entityId']))
                (nameOf(e['entityId']), e['patientId']),
          ];
          expect(viewed..sort((a, b) => a.$1.compareTo(b.$1)), [
            for (final n in [...expected]..sort()) (n, plain),
          ]);
        });
      }

      test('reads an alert at its row’s version, made when the server received it, with its end', () async {
        final made = alert(valueOf(plain), at: now.subtract(const Duration(minutes: 3)));
        expect(await send(alex, [made]), [taken(made)]);
        final madeAt = server.records[idOf(made)]!.storedAt!.toIso8601String();
        Future<Map<String, Object?>> readBack() async =>
            ((await readAs(alex, [idOf(made)]))['records']! as List<Object?>).single! as Map<String, Object?>;
        // The end received a minute on, and each read a minute after the write before it, so no time
        // it sends is the read's own.
        final endedAt = now.add(const Duration(minutes: 2));
        server.now = () => now.add(const Duration(minutes: 1));
        final fresh = await readBack();
        // One transaction made the row and dated its receipt.
        expect(
          [fresh['version'], fresh['status'], fresh['createdAt'], fresh['updatedAt']],
          [1, 'active', madeAt, madeAt],
        );
        expect(fresh['fields'], {
          'ended': {'value': null, 'version': 0, 'changedBy': null, 'changedAt': null},
        });
        final endTime = now.subtract(const Duration(minutes: 2));
        final ended = ending(idOf(made), at: endTime);
        server.now = () => endedAt;
        expect(await send(alex, [ended]), [taken(ended)]);
        server.now = () => now.add(const Duration(minutes: 3));
        final read = await readBack();
        // Its last write is the end's.
        expect(
          [read['version'], read['status'], read['createdAt'], read['updatedAt']],
          [2, 'ended', madeAt, endedAt.toIso8601String()],
        );
        expect(read['fields'], {
          'ended': {
            'value': {'reason': endReason},
            'version': 1,
            'changedBy': alex,
            'changedAt': endTime.toIso8601String(),
          },
        });
      });

      test('sends an end kept in history back only as the sender may read the alert', () async {
        final ended = ending(marked);
        expect(await send(alex, [ended]), [taken(ended)]);
        // Anyone who charts and may read an alert may end it; a second end is kept in history.
        final byCasey = ending(marked, reason: 'Demo: Casey looked again');
        final [caseys] = await send(casey, [byCasey]);
        expect(
          caseys,
          allOf(
            containsPair('status', 'accepted'),
            containsPair('details', containsPair('outcome', 'history_only')),
            containsPair(
              'server',
              allOf(
                containsPair('value', {'reason': endReason}),
                containsPair('version', 1),
                containsPair('changedBy', alex),
              ),
            ),
          ),
        );
        // An end from a sender the alert is hidden from is held (H1). A Program Admin accepts it into
        // history, and the same change sent again tells its sender nothing of the alert.
        final byDana = ending(marked, reason: 'Demo: Dana looked again');
        expect(await send(dana, [byDana]), [heldFor(byDana)]);
        final kept = allOf(
          containsPair('status', 'accepted'),
          containsPair('details', containsPair('outcome', 'history_only')),
        );
        expect(server.acceptHeld(held(byDana), by: admin), kept);
        final [danas] = await send(dana, [byDana]);
        expect(danas, kept);
        expect(danas['server'], {'value': null, 'version': 0, 'changedBy': null, 'changedAt': null});
      });
    });
  });
}

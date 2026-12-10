import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/alerts/banners.dart' show newResultHours;
import 'package:sineobex_field/api/generated/api.dart';
import 'package:sineobex_field/api/transport.dart';
import 'package:sineobex_field/encounters/content_hash.dart';
import 'package:sineobex_field/forms/definition.dart';
import 'package:sineobex_field/patients/id_link_token.dart';
import 'package:sineobex_field/sync/canonical_json.dart';
import 'package:sineobex_field/sync/entities.dart';

import '../presets/platform_presets.dart';
import 'fake_server.dart';
import 'test_note_types.dart';

/// The fake's patient read routes (design 3.1, 6, 7: services/api/src/patients/{team-index,
/// charts,search,match}.ts), decoded by the generated client as the phone will read them; and the
/// sync read of a note and what hangs off it (phase 4 lifecycle 4.9 rule 16), each case named after
/// the test in services/api/test/sync-reads.test.ts that holds the same rule.
void main() {
  const team = '5a1f0c2e-8b7d-4e6a-9c3b-1d2e3f4a5b6c';
  const alex = 'a0000000-0000-4000-8000-00000000000a';
  late FakeSyncServer server;
  late SineobexApi api;
  final now = DateTime.utc(2026, 10, 22, 15);

  setUp(() {
    server = FakeSyncServer(now: () => now);
    api = SineobexApi(server.transportFor(alex, team));
  });

  const legal = {'given': 'Ysolde', 'family': 'Varrowick'};

  /// A patient with a street name, an allergy, a problem and a card.
  String chart() {
    final p = server.seedPatient(
      preferredName: 'Smitty',
      legalName: legal,
      visualDescriptor: 'Demo: red scarf',
      birth: const {'precision': 'day', 'date': '1970-05-06'},
    );
    server.seed(entityAlias, {'patientId': p, 'alias': 'Smitts'});
    server.seed(entityAllergy, {'patientId': p, 'substance': 'penicillin', 'severity': 'severe'});
    server.seed(entityProblem, {'patientId': p, 'title': 'Cough', 'status': 'new'});
    server.seed(entityProblem, {
      'patientId': p,
      'title': 'Low mood',
      'status': 'ongoing',
      'code': {'system': 'icd10cm', 'code': 'F32.9'},
    });
    server.seed(entityIdLink, {
      'patientId': p,
      'token': 'EEEEEEEEEEEEEEEEEEEEEE',
      'replacesLinkId': null,
      'reason': 'first_card',
    });
    return p;
  }

  group('the team index', () {
    test('holds the PRD’s list and bookkeeping, never a legal name, and pages by patient ID', () async {
      final p = chart();
      final merged = server.seedPatient(preferredName: 'Smit');
      server.merge(merged, p);
      for (var i = 0; i < 149; i++) {
        server.seedPatient(preferredName: 'Demo $i');
      }
      final raw = await server.handle(alex, team, 'POST', '/v1/patients/index', {'limit': 100});
      expect(jsonEncode(raw), isNot(matches(RegExp('Ysolde|Varrowick|ysolde|varrowick'))));
      final first = await api.downloadTeamIndex(body: const TeamIndexRequest(limit: 100));
      // Healthcare Staff see sensitive flags (phase 5 design 6.1): idx1+sens.
      expect([first.status, first.entries.length, first.projection], [TeamIndexPageStatus.page, 100, 'idx1+sens']);
      expect(first.version, matches(RegExp(r'^\d+\.idx1\+sens$')));
      expect(first.redirects.single.mergedId, merged);
      final second = await api.downloadTeamIndex(body: TeamIndexRequest(after: first.next, limit: 100));
      expect([second.entries.length, second.next, second.redirects], [50, null, isEmpty]);
      final entry = [...first.entries, ...second.entries].firstWhere((e) => e.patientId == p);
      expect(entry.aliases.map((a) => (a.alias, a.kind, a.id == null)), [
        ('Smitts', IndexEntryAliasesItemKind.alias, false),
        ('Smit', IndexEntryAliasesItemKind.mergedName, true),
      ]);
      expect(entry.allergies.single.severity, AllergySeverity.severe);
      expect(entry.idLinks, hasLength(1));
      expect([entry.flags?.primary, entry.flags?.secondary], [null, isEmpty]);
      expect(entry.versions.preferredName, 1);
    });

    test('a Not sure pair shows in the index without its note; the chart keeps the note', () async {
      // Review finding P7: the note is free text, which can hold a legal name (D40).
      final p = chart();
      final other = server.seedPatient(preferredName: 'Demo Wren');
      server.pairs.add(
        FakePair('f1000000-0000-4000-8000-000000000001', p, other, 0.9, ['staff'])
          ..status = 'not_sure'
          ..note = 'Demo: Ysolde, check the card',
      );
      final raw = await server.handle(alex, team, 'POST', '/v1/patients/index', const <String, Object?>{});
      expect(jsonEncode(raw), isNot(contains('check the card')));
      // IndexDuplicateHint: the status, and nothing else.
      final entries = ((raw! as Map<String, Object?>)['entries']! as List<Object?>).cast<Map<String, Object?>>();
      expect(entries.firstWhere((e) => e['patientId'] == p)['duplicate'], {'status': 'not_sure'});
      final index = await api.downloadTeamIndex(body: const TeamIndexRequest());
      expect(index.entries.firstWhere((e) => e.patientId == p).duplicate?.status, DuplicateHintStatus.notSure);
      final open = await api.getPatient(patientId: p);
      expect(open.duplicate?.note, 'Demo: Ysolde, check the card');
    });

    test('`have` the current version answers unchanged; any change moves it', () async {
      final p = chart();
      final v1 = (await api.downloadTeamIndex(body: const TeamIndexRequest())).version;
      final same = await api.downloadTeamIndex(body: TeamIndexRequest(have: v1));
      expect([same.status, same.entries], [TeamIndexPageStatus.unchanged, isEmpty]);
      server.serverEdit(p, 'usualArea', 'Demo: pier', by: alex);
      final moved = await api.downloadTeamIndex(body: TeamIndexRequest(have: v1));
      expect(moved.status, TeamIndexPageStatus.page);
      expect(moved.version, isNot(v1));
    });

    test('a role without a field permission gets 403 index_not_permitted', () async {
      server.permissions[alex] = {'patients.view', 'billing.view_codes'};
      expect(
        () => api.downloadTeamIndex(body: const TeamIndexRequest()),
        throwsA(isA<ApiException>().having((e) => e.code, 'code', 'index_not_permitted')),
      );
    });
  });

  group('charts', () {
    test('a merged ID answers its survivor’s chart with the redirects into it; unknown IDs are missing', () async {
      final p = chart();
      final merged = server.seedPatient(preferredName: 'Smit');
      server.merge(merged, p);
      const unknown = 'f0000000-0000-4000-8000-00000000000f';
      final bundle = await api.fetchCharts(
        body: const FetchCharts(patientIds: [unknown], reason: FetchChartsReason.opened).copyWithIds([merged, unknown]),
      );
      final c = bundle.charts.single;
      expect(
        [c.canonicalId, c.mergedFrom.single.patientId, bundle.missing],
        [
          p,
          merged,
          [unknown],
        ],
      );
      expect(bundle.redirects.single.survivorId, p);
      expect(c.patient.fields['legalName']!.value, legal);
      expect(c.aliases.single.attributes['alias'], 'Smitts');
      expect(c.problems!.map((r) => r.attributes['title']), unorderedEquals(['Cough', 'Low mood']));
      expect(c.idLinks.single.url, endsWith('/c#EEEEEEEEEEEEEEEEEEEEEE'));
      // The chart, and the card link it carries (design 10.6).
      expect(server.serverAudit.map((a) => (a['action'], (a['details']! as Map)['source'])), [
        ('patient.viewed', 'cache'),
        ('id_link.viewed', 'cache'),
      ]);
      expect((server.serverAudit.last['details']! as Map)['tokenRef'], idLinkTokenRef('EEEEEEEEEEEEEEEEEEEEEE'));
    });

    test('the projection: no problem list without its permissions, sensitive ones only with view_sensitive', () async {
      final p = chart();
      server.permissions[alex] = FakeSyncServer.chw;
      var c = (await api.fetchCharts(
        body: FetchCharts(patientIds: [p], reason: FetchChartsReason.refresh),
      )).charts.single;
      expect([c.problems, c.problemNotes], [null, null]);
      expect(c.idLinks.single.url, isNotNull);
      server.permissions[alex] = {'patients.view', 'encounters.chart'};
      c = (await api.fetchCharts(
        body: FetchCharts(patientIds: [p], reason: FetchChartsReason.refresh),
      )).charts.single;
      expect(c.problems!.map((r) => r.attributes['title']), ['Cough']);
      expect(c.idLinks.single.url, isNull);
      // Without a link to show, no link was read.
      expect(server.serverAudit.where((a) => a['action'] == 'id_link.viewed'), hasLength(1));
      await api.getPatient(patientId: p);
      expect(server.serverAudit.last['action'], 'patient.viewed');
    });
  });

  test('search finds a misspelled street name and shows no legal name on the phone', () async {
    final p = chart();
    server.seedPatient(preferredName: 'Bartholomew');
    final res = await api.searchPatients(
      body: const PatientSearch(name: 'Smity', surface: Surface.phone),
    );
    expect(res.hits.first.patientId, p);
    expect(res.hits.first.summary.legalName, isNull);
    expect(res.hits.first.summary.aliases, ['Smitts']);
    final portal = await api.searchPatients(
      body: const PatientSearch(name: 'Varrowick', surface: Surface.portal),
    );
    expect(portal.hits.single.summary.legalName?.family, 'Varrowick');
    expect(server.serverAudit.map((a) => a['action']), ['patient.searched', 'patient.searched']);
  });

  test('the match check finds the likely same person and leaves out the patient’s own group', () async {
    final p = chart();
    final res = await api.matchPatients(
      body: const PatientMatchRequest(
        legalName: LegalNameInput(given: 'Ysolde', family: 'Varrowick'),
        birth: BirthInput(precision: BirthPrecision.day, date: '1970-05-06'),
        surface: Surface.phone,
      ),
    );
    expect(res.candidates.single.patientId, p);
    expect(res.candidates.single.band, MatchBand.likely);
    final own = await api.matchPatients(
      body: PatientMatchRequest(preferredName: 'Smitty', excludePatientId: p, surface: Surface.phone),
    );
    expect(own.candidates, isEmpty);
  });

  test('card notices go to their issuers and are marked read', () async {
    final p = server.seedPatient();
    server.seed(entityIdLink, {
      'patientId': p,
      'token': 'FFFFFFFFFFFFFFFFFFFFFF',
      'replacesLinkId': null,
      'reason': 'first_card',
    }, by: 'b0000000-0000-4000-8000-00000000000b');
    // Made later on alex's phone without seeing that card: the newer wins.
    server.seed(
      entityIdLink,
      {'patientId': p, 'token': 'GGGGGGGGGGGGGGGGGGGGGG', 'replacesLinkId': null, 'reason': 'first_card'},
      by: alex,
      at: now.add(const Duration(minutes: 1)),
    );
    final mine = await api.listNotices();
    expect(mine.single.kind, 'id_link_kept');
    await api.markNoticeRead(noticeId: mine.single.id);
    expect((await api.listNotices()).single.readAt, isNotNull);
  });

  // Rule 16: services/api/test/sync-reads.test.ts. Alex (Ana there) is an attending and the author;
  // Ben holds no credential; Sky is a student; Dee has a custom role with patients.view and
  // encounters.chart only; Eli encounters.chart alone; the admin holds every key and no credential.
  group('phase 4: who may read what in a note (lifecycle 4.4, 6.4)', () {
    const ben = 'b0000000-0000-4000-8000-0000000000be';
    const sky = 'c0000000-0000-4000-8000-0000000000c5';
    const dee = 'd0000000-0000-4000-8000-0000000000de';
    const eli = 'e0000000-0000-4000-8000-0000000000e1';
    const admin = 'ad000000-0000-4000-8000-0000000000ad';
    const chw = 'c0000000-0000-4000-8000-0000000000c0';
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
    final all = [for (final path in answers.keys) 'data.$path']..sort();
    List<String> without(List<String> gone) => [
      for (final field in all)
        if (!gone.any((g) => field == 'data.$g' || field.startsWith('data.$g.'))) field,
    ];
    late String patient;

    setUp(() {
      for (final d in [...restrictedNoteTypes, redFlagsNoteType]) {
        server.noteTypes[(d['key']! as String, d['version']! as int)] = d;
      }
      patient = server.seedPatient();
      server.credentials
        ..[ben] = 'none'
        ..[sky] = 'student'
        ..[dee] = 'none'
        ..[eli] = 'none'
        ..[admin] = 'none'
        ..[chw] = 'chw';
      server.permissions
        ..[dee] = {'patients.view', 'encounters.chart'}
        ..[eli] = {'encounters.chart'}
        ..[admin] = {
          ...FakeSyncServer.healthcareStaff,
          'patients.view_sensitive_exams',
          'patients.correct_identity',
          'billing.view_codes',
        }
        ..[chw] = FakeSyncServer.chw;
    });

    String visit({String by = alex}) => server.seed(entityEncounter, {'kind': 'medical', 'patientId': patient}, by: by);
    String noteOn(String encounterId, TestNoteType type, Map<String, Object?> data, {String by = alex}) => server.seed(
      entityNote,
      {'encounterId': encounterId, 'noteTypeKey': type.key, 'noteTypeVersion': type.version, 'data': data},
      by: by,
    );
    Future<FetchRecordsResult> read(String user, List<(String, String)> refs) =>
        SineobexApi(server.transportFor(user, team)).fetchRecords(
          body: FetchRecords(
            records: [for (final (entity, id) in refs) RecordRef(entity: RecordEntity.fromJson(entity), id: id)],
          ),
        );
    Future<RecordSnapshot> noteAs(String user, String note) async =>
        (await read(user, [(entityNote, note)])).records.single;
    List<String> answerFields(RecordSnapshot s) => [
      for (final f in s.fields.keys)
        if (f.startsWith('data.')) f,
    ]..sort();

    /// A sign-off made by [by] on the note as they hold it, seeded as their phone would send it.
    String finish(String note, String act, {String by = alex, Map<String, Object?>? held}) {
      final n = server.records[note]!;
      final visit = server.records[n.attributes['encounterId']]!;
      return server.seed(entitySignoff, {
        'noteId': note,
        'act': act,
        'contentHash': noteContentHash(
          noteId: note,
          encounterId: visit.id,
          patientId: visit.fields['patientId']?.value as String?,
          summary: visit.fields['summary']?.value as String?,
          definition: NoteTypeDef.fromJson(
            server.noteTypes[(n.attributes['noteTypeKey'], n.attributes['noteTypeVersion'])]!,
          ),
          answers:
              held ??
              {
                for (final MapEntry(:key, :value) in n.fields.entries)
                  if (key.startsWith('data.')) key.substring(5): value.value,
              },
        ),
        'claimedCredential': act == 'sign' ? server.credentialOf(by) : null,
        'statementVersion': act == 'sign' ? 'sign-2026-11' : 'complete-2026-11',
      }, by: by);
    }

    test(
      'a teammate’s copy lists only the answers they may see: one they may not leaves no value, version or mark',
      () async {
        final n = noteOn(visit(), testRestricted, answers);
        // Whoever acts as the author reads all of it.
        expect(answerFields(await noteAs(alex, n)), all);
        // No key for sensitive exams, and no treatment record without a credential that charts
        // Medical. The picker keeps what it may show, at the answer's version.
        final bens = await noteAs(ben, n);
        expect(answerFields(bens), without(['exam', 'moud']));
        final seen = bens.fields['data.systems.seen']!;
        expect(
          [seen.value, seen.version, seen.changedBy, seen.changedAt],
          [
            ['heart'],
            1,
            alex,
            isNotNull,
          ],
        );
        // A section an ordering credential changes is read by everyone (6.4, rule 5).
        expect(bens.fields['data.meds.given']!.value, answers['meds.given']);
        expect(bens.status, 'draft');
        // A student charts Medical: the treatment record, not the exam.
        expect(answerFields(await noteAs(sky, n)), without(['exam']));
        // The Program Admin holds every key and no clinical credential: the exam, not the treatment record.
        final admins = await noteAs(admin, n);
        expect(answerFields(admins), without(['moud']));
        expect(admins.fields['data.systems.seen']!.value, ['heart', 'gu']);
        // Without patients.view_sensitive a sensitive diagnosis takes its whole entry with it.
        expect(answerFields(await noteAs(dee, n)), without(['exam', 'moud', 'dx.$e1']));
      },
    );

    test(
      'a teammate’s copy is versioned and dated by what it shows: a change only to a hidden answer moves neither',
      () async {
        final n = noteOn(visit(), testRestricted, answers);
        Future<(int, String)> stamp(String user) async {
          final s = await noteAs(user, n);
          return (s.version, s.updatedAt.toUtc().toIso8601String());
        }

        // As a set by the author writes them: the answer at its next version, by Alex, at its time.
        void write(String path, Object? value, String at) =>
            server.records[n]!.fields['data.$path'] = FakeField(value, 2, alex, at, 'c-$path');
        final before = await stamp(ben);
        // Alex edits only the exam, which Ben may not see (RD-6): his copy has no mark that it changed.
        final later = now.add(const Duration(minutes: 5));
        write('exam.findings', 'Demo: a small rash', later.toIso8601String());
        expect(await stamp(ben), before);
        // A change Ben is shown moves both: to that field's version and time, which his copy shows.
        final shown = now.add(const Duration(minutes: 10)).toIso8601String();
        write('general.notes', 'Demo: came by bus', shown);
        expect(await stamp(ben), (2, shown));
      },
    );

    test('the author’s own draft is sent whole, hidden answers included; everyone else, and a finished note, gets what counts', () async {
      final held = <String, Object?>{
        'care.plan': 'Demo: rest and fluids',
        'care.followup': '',
        'more.none': true,
        // Hidden while more.none is ticked: kept, and shown again once it is not.
        'more.detail': 'Demo: kept for later',
      };
      final n = noteOn(visit(), testNote, held);
      final own = await noteAs(alex, n);
      expect(answerFields(own), ['data.care.followup', 'data.care.plan', 'data.more.detail', 'data.more.none']);
      expect(
        [own.fields['data.more.detail']!.value, own.fields['data.more.detail']!.version],
        ['Demo: kept for later', 1],
      );
      // A blank is no answer, and a hidden one does not count.
      expect(answerFields(await noteAs(ben, n)), ['data.care.plan', 'data.more.none']);
      finish(n, 'complete', held: held);
      expect(answerFields(await noteAs(alex, n)), ['data.care.plan', 'data.more.none']);
    });

    test('whoever acts as the author once a note is assigned reads and sets its hidden answers; the first author no longer does', () async {
      // The set is held in fake_parity_test.dart; here, the read (review finding RD-9).
      server.credentials[alex] = 'attending';
      server.permissions[alex] = FakeSyncServer.healthcareStaff;
      final n = noteOn(visit(), testRestricted, answers);
      expect(answerFields(await noteAs(alex, n)), all);
      expect(answerFields(await noteAs(ben, n)), without(['exam', 'moud']));
      server.records[n]!.assignedTo = ben;
      expect(answerFields(await noteAs(ben, n)), all);
      expect(answerFields(await noteAs(alex, n)), without(['exam']));
    });

    test('a note the reader may not read is missing, like one the team does not have', () async {
      final v = visit();
      final talk = noteOn(v, testSensitive, const {'talk.notes': 'Demo: talked about sleep'});
      final medical = noteOn(v, testMedical, const {'care.plan': 'Demo: fluids'});
      final both = [(entityNote, talk), (entityNote, medical)];
      expect((await read(ben, both)).records.map((r) => r.id), [talk, medical]);
      // A sensitive note type needs patients.view_sensitive.
      final dees = await read(dee, both);
      expect(
        [dees.records.map((r) => r.id), dees.missing.map((r) => r.id)],
        [
          [medical],
          [talk],
        ],
      );
      // A Medical note needs patients.view, as the problem list does (D37).
      final elis = await read(eli, both);
      expect(
        [elis.records, elis.missing.map((r) => r.id)],
        [
          isEmpty,
          [talk, medical],
        ],
      );
      // The community health worker preset charts nothing, so reads no note at all.
      await expectLater(read(chw, both), throwsA(isA<ApiException>().having((e) => e.status, 'status', 403)));
    });

    test('a note whose definition the server cannot read is missing: what it would hide cannot be told', () async {
      final v = visit();
      // A note naming a version the team does not hold, from before any check: none can be made now.
      final stray = noteOn(v, testNote, const {});
      server.records[stray]!.attributes['noteTypeVersion'] = 9;
      // A definition the interpreter throws on: two fields that each show only while the other is filled.
      server.noteTypes[('test_looped_read', 1)] = {
        ...testNoteTypes.first,
        'key': 'test_looped_read',
        'sections': [
          {
            'id': 'loop',
            'title': 'Loop',
            'fields': [
              for (final (field, other) in [('a', 'b'), ('b', 'a')])
                {
                  'id': field,
                  'kind': 'text',
                  'label': field.toUpperCase(),
                  'lines': 'one',
                  'maxLength': 200,
                  'showWhen': {'field': 'loop.$other', 'filled': true},
                },
            ],
          },
        ],
      };
      final loop = server.seed(entityNote, {
        'encounterId': v,
        'noteTypeKey': 'test_looped_read',
        'noteTypeVersion': 1,
      }, by: alex);
      server.serverEdit(loop, 'data.loop.a', 'Demo: round and round', by: alex);
      final refs = [(entityNote, stray), (entityNote, loop)];
      final bens = await read(ben, refs);
      expect(
        [bens.records, bens.missing.map((r) => r.id)],
        [
          isEmpty,
          [stray, loop],
        ],
      );
      // Its author's draft is sent as stored, which reads no definition; one the team lacks is missing.
      final alexs = await read(alex, refs);
      expect(
        [alexs.records.map((r) => r.id), alexs.missing.map((r) => r.id)],
        [
          [loop],
          [stray],
        ],
      );
    });

    test('a note’s snapshot shows its state: attestation, who acts as its author, when it was finished and the signature it names', () async {
      const res = 'f0000000-0000-4000-8000-0000000000f5';
      server.credentials[res] = 'resident';
      server.names[res] = 'Res (demo)';
      final v = visit(by: res);
      final flags = noteOn(v, testRedFlags, const {'flags.any': 'no'}, by: res);
      expect((await noteAs(res, flags)).attributes, {
        'encounterId': v,
        'noteTypeKey': 'test_red_flags',
        'noteTypeVersion': 1,
        'createdAt': FakeSyncServer.isoMicros(now),
        'attestation': 'not_needed',
        'actingAuthorId': res,
        'actingAuthorName': 'Res (demo)',
        'everSigned': false,
        'completedAt': null,
        'signoffId': null,
      });
      // Signed later; when it was made stays (review finding N2-R2).
      server.now = () => now.add(const Duration(minutes: 5));
      final signoff = finish(flags, 'sign', by: res);
      final signed = await noteAs(res, flags);
      expect(signed.status, 'signed');
      expect(signed.attributes, {
        'encounterId': v,
        'noteTypeKey': 'test_red_flags',
        'noteTypeVersion': 1,
        'createdAt': FakeSyncServer.isoMicros(now),
        'attestation': 'waiting',
        'actingAuthorId': res,
        'actingAuthorName': 'Res (demo)',
        'everSigned': true,
        'completedAt': server.records[flags]!.completedAt,
        'signoffId': signoff,
      });
      expect(server.records[flags]!.completedAt, isNotNull);
      // Signed once and no longer (a student's correction of a co-signed note, 3.6): the phone must
      // not offer the reopen the server keeps in history.
      server.records[flags]!
        ..signoffId = null
        ..attestation = 'not_needed';
      server.finishNote(flags, status: 'completed');
      expect(
        (await noteAs(res, flags)).attributes,
        allOf(containsPair('everSigned', true), containsPair('signoffId', null)),
      );
      // Assigned by an admin once the author has left (3.8): the assignee acts as the author.
      server.records[flags]!.assignedTo = alex;
      server.names[alex] = 'Alex (demo)';
      expect(
        (await noteAs(alex, flags)).attributes,
        allOf(containsPair('actingAuthorId', alex), containsPair('actingAuthorName', 'Alex (demo)')),
      );
    });

    test('a note’s snapshot says when the server made it, the order the visit read gives a visit’s notes in', () async {
      // The phone keeps a record's attributes and not the snapshot's own times, so a visit's notes
      // read offline are put in the server's order by this (D108). The fake serves no visit read:
      // the API's test holds that read's order to the same time.
      final v = visit();
      // Written on the phone an hour before it reached the server: the server's time, not the phone's.
      final first = server.seed(
        entityNote,
        {
          'encounterId': v,
          'noteTypeKey': testNote.key,
          'noteTypeVersion': testNote.version,
          'data': const {'care.plan': 'Demo: socks'},
        },
        by: ben,
        at: now.subtract(const Duration(hours: 1)),
      );
      final later = now.add(const Duration(minutes: 1));
      server.now = () => later;
      final second = noteOn(v, testNote, const {'care.plan': 'Demo: water'});
      final snapshots = (await read(alex, [(entityNote, second), (entityNote, first)])).records;
      expect(
        [for (final s in snapshots) (s.id, s.attributes['createdAt'])],
        [(second, FakeSyncServer.isoMicros(later)), (first, FakeSyncServer.isoMicros(now))],
      );
      // Dated the same for a reader shown less of it.
      expect((await noteAs(dee, first)).attributes['createdAt'], FakeSyncServer.isoMicros(now));

      // A later change does not move it: the create's time, never the last change's (review finding
      // N2-R2), as the visit read's order does not move.
      server.now = () => later.add(const Duration(minutes: 5));
      server.serverEdit(second, 'data.care.plan', 'Demo: water and socks', by: alex);
      expect((await noteAs(alex, second)).attributes['createdAt'], FakeSyncServer.isoMicros(later));
    });

    test(
      'a note whose create was held says it was made when an admin accepted it, not when its push was held',
      () async {
        // Review finding N2-R2: an admin's accept makes the row, and the visit read orders the note by
        // that (lifecycle 4.4), not by when the server received the create, which a signature is
        // believed from (storedAt, 3.5).
        final v = visit();
        const held = 'f0000000-0000-4000-8000-0000000001c1';
        const changeId = 'f0000000-0000-4000-8000-0000000001c2';
        // Ben holds no credential that charts Medical: his Medical note's create is held for review.
        await server.handle(ben, team, 'POST', '/v1/devices', {
          'deviceId': 'dev-ben',
          'platform': 'android',
          'appVersion': 'test',
          'publicKey': 'key-ben',
        });
        final value = {
          'encounterId': v,
          'noteTypeKey': testMedical.key,
          'noteTypeVersion': testMedical.version,
          'data': const {'care.plan': 'Demo: rest'},
        };
        final pushed = await server.handle(ben, team, 'POST', '/v1/sync/push', {
          'deviceId': 'dev-ben',
          'clock': {'deviceTime': now.toIso8601String()},
          'unsynced': {'counts': <String, Object?>{}},
          'changes': [
            {
              'changeId': changeId,
              'seq': 1,
              'entity': entityNote,
              'recordId': held,
              'op': 'create',
              'value': value,
              'valueHash': valueHash(value),
              'baseVersion': 0,
              'deviceTime': now.toIso8601String(),
              'clockVerified': true,
            },
          ],
        }) as Map<String, Object?>;
        expect(((pushed['results']! as List<Object?>).single! as Map<String, Object?>)['reason'], 'permission');
        // A teammate's note, made while it waits.
        final meanwhile = now.add(const Duration(minutes: 1));
        server.now = () => meanwhile;
        final made = noteOn(v, testNote, const {'care.plan': 'Demo: water'});
        final accepted = now.add(const Duration(minutes: 2));
        server.now = () => accepted;
        expect(server.acceptHeld(changeId)['status'], 'accepted');

        final snapshots = (await read(alex, [(entityNote, held), (entityNote, made)])).records;
        expect(
          [for (final s in snapshots) (s.id, s.attributes['createdAt'])],
          [(held, FakeSyncServer.isoMicros(accepted)), (made, FakeSyncServer.isoMicros(meanwhile))],
        );
      },
    );

    test(
      'notes made within one millisecond keep the visit read’s order: a note’s createdAt is given to the microsecond',
      () async {
        // Review finding N2-R1: the visit read orders a visit's notes by the time Postgres keeps, to the
        // microsecond, then by ID; the snapshot gives that time with all six places, as text that sorts
        // as the time does.
        final v = visit();
        const lo = 'f0000000-0000-4000-8000-0000000001b1';
        const hi = 'f0000000-0000-4000-8000-0000000001b2';
        String made(String id, DateTime at) {
          server.now = () => at;
          return server.seed(entityNote, {
            'encounterId': v,
            'noteTypeKey': testNote.key,
            'noteTypeVersion': testNote.version,
            'data': const {'care.plan': 'Demo: socks'},
          }, id: id);
        }

        // The smaller ID made later, in the same millisecond.
        made(hi, DateTime.utc(2026, 11, 18, 10, 0, 0, 0, 100));
        made(lo, DateTime.utc(2026, 11, 18, 10, 0, 0, 0, 900));
        final snapshots = (await read(alex, [(entityNote, lo), (entityNote, hi)])).records;
        expect(
          [for (final s in snapshots) (s.id, s.attributes['createdAt'])],
          [(lo, '2026-11-18T10:00:00.000900Z'), (hi, '2026-11-18T10:00:00.000100Z')],
        );
        // As the phone orders them: by the time, then by ID.
        final byPhone = [...snapshots]
          ..sort((a, b) {
            final at = (a.attributes['createdAt']! as String).compareTo(b.attributes['createdAt']! as String);
            return at != 0 ? at : a.id.compareTo(b.id);
          });
        expect(byPhone.map((s) => s.id), [hi, lo]);
        // Every place is kept, a time on the whole second too.
        made('f0000000-0000-4000-8000-0000000001b3', DateTime.utc(2026, 11, 18, 10, 0, 1));
        expect(
          (await noteAs(alex, 'f0000000-0000-4000-8000-0000000001b3')).attributes['createdAt'],
          '2026-11-18T10:00:01.000000Z',
        );
      },
    );

    test(
      'a visit’s snapshot says whether a note the reader is shown is finished, as the envelope lock reads it',
      () async {
        // Review finding SLK-1, worked out over the notes the reader is shown (LRD-2).
        final v = visit();
        Future<RecordSnapshot> visitAs(String user) async => (await read(user, [(entityEncounter, v)])).records.single;
        final talk = noteOn(v, testSensitive, const {'talk.notes': 'Demo: talked about sleep'});
        expect((await visitAs(alex)).attributes, containsPair('hasFinishedNote', false));
        finish(talk, 'complete');
        expect(
          [(await visitAs(alex)).status, (await visitAs(alex)).attributes['hasFinishedNote']],
          ['completed', true],
        );
        // A teammate's draft beside it: the visit is a draft, its envelope locked all the same.
        noteOn(v, testNote, const {'care.plan': 'Demo: housing list'}, by: ben);
        expect([(await visitAs(alex)).status, (await visitAs(alex)).attributes['hasFinishedNote']], ['draft', true]);
        // Dee may not read the sensitive note: nothing says it is there.
        expect([(await visitAs(dee)).status, (await visitAs(dee)).attributes['hasFinishedNote']], ['draft', false]);
      },
    );

    group('what hangs off a note, and referrals (6.4 rule 7)', () {
      String correctionOf(String note, String path, Object? newValue, [int baseVersion = 1, String by = alex]) =>
          server.seed(entityCorrection, {
            'noteId': note,
            'changes': [
              {'field': 'data.$path', 'newValue': newValue, 'baseVersion': baseVersion},
            ],
            'reason': 'Demo: the wrong field was picked',
            'requestedByPatient': false,
            'declined': false,
            'claimedCredential': null,
            'signoffId': null,
          }, by: by);

      test('a note names who acts as its author by their name now; a sign-off its signer and a correction its corrector by theirs then; none goes to a reader the record is not shown', () async {
        // The phone shows who wrote, signed and corrected a note (lifecycle 9.4, 9.6, 9.7), and the
        // sync read gave only their IDs (D108). Kept as they were then where the record keeps it,
        // as an addendum's author is; staff names, not patient details.
        const lou = 'f0000000-0000-4000-8000-0000000001a0';
        server.names[lou] = 'Lou (demo)';
        final v = visit(by: lou);
        final n = noteOn(v, testNote, const {'care.plan': 'Demo: socks and water'}, by: lou);
        final signoff = finish(n, 'complete', by: lou);
        final correction = correctionOf(n, 'care.plan', 'Demo: socks, water and a blanket', 1, lou);
        expect(server.records[correction]!.status, 'corrected');
        final refs = [(entityNote, n), (entitySignoff, signoff), (entityCorrection, correction)];
        Future<List<List<Object?>>> named(String user) async => [
          for (final r in (await read(user, refs)).records)
            [
              r.entity.toJson(),
              r.entity == RecordEntity.encounterNote ? r.attributes['actingAuthorId'] : r.authorUserId,
              r.attributes['actingAuthorName'] ?? r.attributes['signerName'] ?? r.attributes['correctorName'],
            ],
        ];
        expect(await named(ben), [
          [entityNote, lou, 'Lou (demo)'],
          [entitySignoff, lou, 'Lou (demo)'],
          [entityCorrection, lou, 'Lou (demo)'],
        ]);

        // Renamed since: the note follows who acts as its author now; what they signed and corrected
        // keeps the name they did it under.
        server.names[lou] = 'Lou Rowe (demo)';
        expect(await named(ben), [
          [entityNote, lou, 'Lou Rowe (demo)'],
          [entitySignoff, lou, 'Lou (demo)'],
          [entityCorrection, lou, 'Lou (demo)'],
        ]);
        // Assigned once the author has left (3.8): the assignee is named.
        server.records[n]!.assignedTo = alex;
        server.names[alex] = 'Alex (demo)';
        expect((await named(ben)).first, [entityNote, alex, 'Alex (demo)']);

        // A note the reader may not read is missing with what hangs off it, and so are their names.
        final talk = noteOn(v, testSensitive, const {'talk.notes': 'Demo: talked about sleep'}, by: lou);
        final talkSignoff = finish(talk, 'complete', by: lou);
        final talkFix = correctionOf(talk, 'talk.notes', 'Demo: talked about sleep and food', 1, lou);
        expect(server.records[talkFix]!.status, 'corrected');
        final hidden = await server.handle(dee, team, 'POST', '/v1/sync/records', {
          'records': [
            {'entity': entityNote, 'id': talk},
            {'entity': entitySignoff, 'id': talkSignoff},
            {'entity': entityCorrection, 'id': talkFix},
          ],
        });
        expect((hidden! as Map<String, Object?>)['records'], isEmpty);
        expect(jsonEncode(hidden), isNot(contains('Lou')));
      });

      test(
        'a Medical visit’s summary and its own addenda are Medical content: read with patients.view, as its notes are',
        () async {
          // Eli charts but has no patients.view, so every Medical note is missing for him (RD-7).
          ({String visit, String addendum}) visitWith(String kind, String summary) {
            final v = server.seed(entityEncounter, {'kind': kind, 'patientId': patient}, by: alex);
            server.records[v]!.fields['summary'] = FakeField(summary, 1, alex, at, 'c-summary-$kind');
            final addendum = server.seed(entityAddendum, {
              'encounterId': v,
              'noteId': null,
              'text': 'Demo: called back',
              'signoffId': null,
            }, by: alex);
            return (visit: v, addendum: addendum);
          }

          final medical = visitWith('medical', 'Demo: likely pneumonia; started antibiotics');
          final outreach = visitWith('non_medical', 'Demo: dropped off socks');
          // Eli: the visit without its summary, and no addendum to it.
          final elis = await read(eli, [(entityEncounter, medical.visit), (entityAddendum, medical.addendum)]);
          expect([for (final r in elis.records) r.id], [medical.visit]);
          expect([for (final m in elis.missing) m.id], [medical.addendum]);
          expect(elis.records.single.fields.keys.toList()..sort(), ['kind', 'location', 'locationText', 'patientId']);
          // A Non-Medical visit is his to read whole.
          final plain = await read(eli, [(entityEncounter, outreach.visit), (entityAddendum, outreach.addendum)]);
          expect([for (final r in plain.records) r.id], [outreach.visit, outreach.addendum]);
          expect(plain.records.first.fields['summary']!.value, 'Demo: dropped off socks');
          // Ben reads Medical notes, and so the Medical visit whole.
          final bens = await read(ben, [(entityEncounter, medical.visit), (entityAddendum, medical.addendum)]);
          expect([for (final r in bens.records) r.id], [medical.visit, medical.addendum]);
          expect(bens.records.first.fields['summary']!.value, 'Demo: likely pneumonia; started antibiotics');
        },
      );

      test('a sign-off, an addendum and a correction are read by whoever may read their note; a referral with patients.view', () async {
        final v = visit();
        final talk = noteOn(v, testSensitive, const {'talk.notes': 'Demo: talked about sleep'});
        final signoff = finish(talk, 'complete');
        final addendum = server.seed(entityAddendum, {
          'encounterId': v,
          'noteId': talk,
          'text': 'Demo: called back',
          'signoffId': null,
        }, by: alex);
        final onVisit = server.seed(entityAddendum, {
          'encounterId': v,
          'noteId': null,
          'text': 'Demo: the van ran late',
          'signoffId': null,
        }, by: alex);
        final correction = correctionOf(talk, 'talk.notes', 'Demo: talked about sleep and food');
        expect(server.records[correction]!.status, 'corrected');
        final referral = server.seed(entityReferral, {
          'patientId': patient,
          'referredOn': '2026-10-20',
          'details': 'Demo: dental clinic on Main St',
          'encounterId': v,
        }, by: alex);
        final offNote = [(entitySignoff, signoff), (entityAddendum, addendum), (entityCorrection, correction)];
        final refs = [...offNote, (entityAddendum, onVisit)];
        server.serverAudit.clear();
        expect((await read(ben, refs)).records.map((r) => r.id), [for (final (_, id) in refs) id]);
        expect(
          [
            for (final a in server.serverAudit) [a['action'], a['patientId']],
          ],
          [
            for (final _ in refs) ['note.viewed', patient],
          ],
        );
        // Without patients.view_sensitive the note is not read, and nothing that hangs off it; an
        // addendum to the visit itself is read with the visit.
        final dees = await read(dee, refs);
        expect(
          [dees.records.map((r) => r.id), dees.missing.map((r) => r.id)],
          [
            [onVisit],
            [for (final (_, id) in offNote) id],
          ],
        );
        // A sign-off, an addendum and a correction need encounters.chart, as their note does.
        for (final ref in refs) {
          await expectLater(read(chw, [ref]), throwsA(isA<ApiException>().having((e) => e.status, 'status', 403)));
        }
        // A referral is a patient's record: read with patients.view, logged as a view of the patient.
        server.serverAudit.clear();
        expect((await read(chw, [(entityReferral, referral)])).records.map((r) => r.id), [referral]);
        expect(
          [
            for (final a in server.serverAudit) [a['action'], a['patientId']],
          ],
          [
            ['patient.viewed', patient],
          ],
        );
        await expectLater(
          read(eli, [(entityReferral, referral)]),
          throwsA(isA<ApiException>().having((e) => e.status, 'status', 403)),
        );
      });

      test('a sign-off’s content hash goes only to whoever acts as the author, its signer, and a reader who sees every answer of any note', () async {
        const wes = 'f0000000-0000-4000-8000-0000000000e5';
        server.credentials[wes] = 'attending';
        server.permissions[wes] = {
          'patients.view',
          'encounters.chart',
          'patients.view_sensitive',
          'patients.view_sensitive_exams',
        };
        final v = visit();
        // One note with a GU exam, one with none: whether a reader gets the hash says nothing of which.
        final gu = noteOn(v, testRestricted, const {
          'general.notes': 'Demo: walked over',
          'systems.seen': ['heart', 'gu'],
        });
        final plain = noteOn(v, testRestricted, const {
          'general.notes': 'Demo: walked over',
          'systems.seen': ['heart'],
        });
        final signoffs = [finish(gu, 'complete'), finish(plain, 'complete')];
        final refs = [for (final s in signoffs) (entitySignoff, s)];
        Future<List<Object?>> hashes(String user) async => [
          for (final r in (await read(user, refs)).records) r.attributes['contentHash'],
        ];
        final signed = [for (final s in signoffs) server.records[s]!.attributes['contentHash']];
        expect(signed, everyElement(isNotNull));
        expect(await hashes(alex), signed);
        expect(await hashes(wes), signed);
        // Shown [heart] on both, Ben could hash each guess of what is hidden against it.
        expect(await hashes(ben), [null, null]);
        expect(await hashes(dee), [null, null]);
        // The admin holds every key and no credential that charts Medical: a treatment record is hidden.
        expect(await hashes(admin), [null, null]);
        // The rest of the sign-off is read as it was.
        expect(
          [
            for (final r in (await read(ben, refs)).records) [r.id, r.attributes['effect'], r.attributes['act']],
          ],
          [
            for (final s in signoffs) [s, 'completed', 'complete'],
          ],
        );
        // Its signer reads it whole, whoever acts as the author now (3.8).
        server.records[gu]!.assignedTo = sky;
        expect((await hashes(alex)).first, signed.first);
        expect((await hashes(sky)).first, signed.first);
      });

      // encounters-read.test.ts, 'nor in the sync read, for an author whose role charts but no longer
      // reads Medical notes' (review finding LRD-5): the hash covers the summary withheld from them.
      test('no sign-off’s hash over a visit’s summary the reader may not read, their own included', () async {
        final n = noteOn(visit(), testRestricted, const {'general.notes': 'Demo: walked over'});
        final refs = [(entitySignoff, finish(n, 'complete'))];
        Future<List<Object?>> hashes() async => [
          for (final r in (await read(alex, refs)).records) r.attributes['contentHash'],
        ];
        expect(await hashes(), [isNotNull]);
        server.permissions[alex] = {'encounters.chart'};
        expect(await hashes(), [null]);
      });

      test(
        'a correction is missing for a reader who may not see an answer it changes, in its old value or its new',
        () async {
          final n = noteOn(visit(), testRestricted, answers);
          finish(n, 'complete');
          final plain = correctionOf(n, 'general.notes', 'Demo: walked over from the park');
          final exam = correctionOf(n, 'exam.findings', 'Demo: a small rash');
          // Takes GU away: the new value shows nothing sensitive, the old one does.
          final picker = correctionOf(n, 'systems.seen', ['heart']);
          final dx = correctionOf(n, 'dx.$e1.note', 'Demo: talk again in two weeks');
          // Puts it back: now the old value shows nothing sensitive, the new one does.
          final back = correctionOf(n, 'systems.seen', ['heart', 'gu'], 2);
          final made = [plain, exam, picker, dx, back];
          expect([for (final c in made) server.records[c]!.status], List.filled(5, 'corrected'));
          Future<List<String>> seen(String user) async => [
            for (final r in (await read(user, [for (final c in made) (entityCorrection, c)])).records) r.id,
          ];
          expect(await seen(alex), made);
          expect(await seen(admin), made);
          expect(await seen(ben), [plain, dx]);
          expect(await seen(dee), [plain]);
        },
      );
    });
  });

  group('field reviews and history (review finding P10: the routes the phone calls)', () {
    const blair = 'b0000000-0000-4000-8000-00000000000b';
    const admin = 'ad000000-0000-4000-8000-0000000000ad';
    var seq = 0;
    var ids = 0;
    String id() => 'e0e00000-0000-4000-8000-${(++ids).toString().padLeft(12, '0')}';

    setUp(() {
      seq = 0;
      server.permissions[admin] = {...FakeSyncServer.healthcareStaff, 'patients.correct_identity'};
    });

    /// A set pushed by [user] that never saw the chart's value (baseVersion 0).
    Future<Map<String, Object?>> unseen(
      String user,
      String recordId,
      String field,
      Object? value, {
      String entity = entityPatient,
    }) async {
      final device = 'dev-$user';
      await server.handle(user, team, 'POST', '/v1/devices', {
        'deviceId': device,
        'platform': 'android',
        'appVersion': 'test',
        'publicKey': 'key-$user',
      });
      final at = now.toIso8601String();
      final res = await server.handle(user, team, 'POST', '/v1/sync/push', {
        'deviceId': device,
        'clock': {'deviceTime': at},
        'unsynced': {'counts': <String, Object?>{}},
        'changes': [
          {
            'changeId': id(),
            'seq': ++seq,
            'entity': entity,
            'recordId': recordId,
            'op': 'set',
            'field': field,
            'value': value,
            'valueHash': valueHash(value),
            'baseVersion': 0,
            'deviceTime': at,
            'clockVerified': true,
          },
        ],
      }) as Map<String, Object?>;
      return (res['results']! as List<Object?>).single! as Map<String, Object?>;
    }

    Future<ApiException> refused(Future<Object?> call) async {
      try {
        await call;
      } on ApiException catch (e) {
        return e;
      }
      fail('expected a refusal');
    }

    SineobexApi as(String user) => SineobexApi(server.transportFor(user, team));

    test('a decision keeps an alternate as its author’s, approved by the reviewer, once', () async {
      final p = server.seedPatient(usualArea: 'Demo: Elm Street underpass');
      final kept = await unseen(blair, p, 'usualArea', 'Demo: Oak Street lot');
      final reviewId = (kept['details']! as Map<String, Object?>)['reviewId']! as String;
      final chart = await api.getPatient(patientId: p);
      final open = chart.reviews.single;
      expect([open.id, open.patientId, open.current.version], [reviewId, p, 1]);
      final alternate = open.alternates.single;

      final stale = await refused(
        api.decideFieldReview(
          reviewId: reviewId,
          body: DecideFieldReview(
            keep: DecideFieldReviewKeep.alternate,
            historyId: alternate.historyId,
            baseVersion: 0,
          ),
        ),
      );
      expect(
        [stale.status, stale.code, stale.details],
        [
          409,
          'field_changed',
          {'field': 'usualArea', 'version': 1},
        ],
      );
      final unreadable = await refused(
        server.handle(alex, team, 'POST', '/v1/team/field-reviews/$reviewId/decision', {
          'keep': 'alternate',
          'baseVersion': 1,
        }),
      );
      expect(
        [unreadable.status, (unreadable.details!['fields']! as List).single],
        [
          422,
          {'path': 'historyId', 'problem': 'custom'},
        ],
      );
      final notOne = await refused(
        api.decideFieldReview(
          reviewId: reviewId,
          body: const DecideFieldReview(keep: DecideFieldReviewKeep.alternate, historyId: '1', baseVersion: 1),
        ),
      );
      expect([notOne.status, notOne.code], [422, 'not_an_alternate']);

      final decided = await api.decideFieldReview(
        reviewId: reviewId,
        body: DecideFieldReview(keep: DecideFieldReviewKeep.alternate, historyId: alternate.historyId, baseVersion: 1),
      );
      expect(
        [decided.status, decided.patientId, decided.current.value, decided.current.version],
        [FieldReviewViewStatus.decided, p, 'Demo: Oak Street lot', 2],
      );
      expect([decided.current.changedBy, decided.currentBy?.userId, decided.patient], [blair, blair, null]);
      expect((await api.getPatient(patientId: p)).reviews, isEmpty);
      final again = await refused(
        api.decideFieldReview(
          reviewId: reviewId,
          body: const DecideFieldReview(keep: DecideFieldReviewKeep.current, baseVersion: 2),
        ),
      );
      expect([again.status, again.code], [409, 'already_decided']);
      final logged = server.serverAudit.where((a) => a['action'] == 'field_review.decided').single;
      expect(logged['patientId'], p);
      expect(logged['details'], {
        'reviewId': reviewId,
        'field': 'usualArea',
        'kept': 'alternate',
        'historyId': alternate.historyId,
        'version': 2,
      });

      final history = await api.getPatientHistory(patientId: p, field: 'usualArea');
      expect(history.entries.map((e) => (e.kind, e.version, e.changedBy.userId, e.approvedBy?.userId)), [
        (HistoryKind.reviewDecided, 2, blair, alex),
        (HistoryKind.keptBoth, 1, blair, null),
        (HistoryKind.created, 1, 'seed-user', null),
      ]);
      expect(history.entries.first.reviewId, reviewId);
    });

    test('a decision and the match check need patients.view too; a decision names who recorded the value', () async {
      // Review findings S5 (R2, 03b38d8) and W1 (R2, b99733e), mirrored.
      const editOnly = 'c0000000-0000-4000-8000-00000000000c';
      server.permissions[editOnly] = const {'patients.edit'};
      final p = server.seedPatient(usualArea: 'Demo: Elm Street underpass');
      final kept = await unseen(blair, p, 'usualArea', 'Demo: Oak Street lot');
      final reviewId = (kept['details']! as Map<String, Object?>)['reviewId']! as String;
      const body = {'keep': 'current', 'baseVersion': 1};
      final path = '/v1/team/field-reviews/$reviewId/decision';
      for (final call in [
        server.handle(editOnly, team, 'POST', path, body),
        server.handle(editOnly, team, 'POST', '/v1/patients/match', const {
          'preferredName': 'Demo',
          'surface': 'phone',
        }),
      ]) {
        final e = await refused(call);
        expect([e.status, e.code], [403, 'forbidden']);
      }
      expect(server.reviews[reviewId]!.status, 'open');

      // A chart's reviews are the chart's: no recorder there.
      final chart = await server.handle(alex, team, 'GET', '/v1/patients/$p', null) as Map<String, Object?>;
      expect((chart['reviews']! as List<Object?>).single, isNot(contains('currentBy')));
      final decided = await server.handle(alex, team, 'POST', path, body) as Map<String, Object?>;
      expect(decided['currentBy'], {'userId': 'seed-user', 'displayName': 'Demo user'});
      expect(FieldReviewView.fromJson(decided).status, FieldReviewViewStatus.decided);
    });

    test('a merge undo takes the merged record’s values out of the kept chart’s reviews and reopens its own', () async {
      // Review finding S1 (R2, 0ca21e5), mirrored for the merge and undo hooks.
      const casey = 'c0000000-0000-4000-8000-00000000000c';
      String reviewOf(Map<String, Object?> r) => (r['details']! as Map<String, Object?>)['reviewId']! as String;
      final kept = server.seedPatient(usualArea: 'Demo: Elm Street underpass');
      final merged = server.seedPatient(preferredName: 'Smit', usualArea: 'Demo: river path');
      final own = reviewOf(await unseen(blair, merged, 'usualArea', 'Demo: bus shelter'));
      final mergeId = server.merge(merged, kept);
      expect(server.reviews[own]!.status, 'obsolete');

      final area = reviewOf(await unseen(casey, kept, 'usualArea', 'Demo: Oak Street lot'));
      // Sent to the merged record, kept beside the kept chart's values.
      expect(reviewOf(await unseen(blair, merged, 'usualArea', 'Demo: south lot')), area);
      final name = reviewOf(await unseen(blair, merged, 'preferredName', 'Smitty'));
      final fromMerged = server.history.lastWhere((h) => h['value'] == 'Demo: south lot')['id']! as String;

      server.undoMerge(mergeId);
      final chart = await api.getPatient(patientId: kept);
      expect(chart.reviews.single.id, area);
      expect(chart.reviews.single.alternates.map((a) => a.value), ['Demo: Oak Street lot']);
      expect([server.reviews[name]!.status, server.reviews[own]!.status], ['obsolete', 'open']);
      final withdrawn = await refused(
        api.decideFieldReview(
          reviewId: area,
          body: DecideFieldReview(keep: DecideFieldReviewKeep.alternate, historyId: fromMerged, baseVersion: 1),
        ),
      );
      expect([withdrawn.status, withdrawn.code], [422, 'not_an_alternate']);
      expect((await api.getPatient(patientId: merged)).reviews.single.id, own);
    });

    test('legal name and birth: the review’s own permission, a recent sign-in and a comment', () async {
      final p = server.seedPatient(legalName: const {'given': 'Ysolde', 'family': null});
      final kept = await unseen(blair, p, 'legalName', const {'given': 'Ysolda', 'family': 'Varrowick'});
      final reviewId = (kept['details']! as Map<String, Object?>)['reviewId']! as String;
      final historyId = server.history.last['id']! as String;
      final body = DecideFieldReview(keep: DecideFieldReviewKeep.alternate, historyId: historyId, baseVersion: 1);

      final staff = await refused(api.decideFieldReview(reviewId: reviewId, body: body));
      expect([staff.status, staff.code], [403, 'forbidden']);
      server.staleSignIn.add(admin);
      final stale = await refused(as(admin).decideFieldReview(reviewId: reviewId, body: body));
      expect([stale.status, stale.code], [403, 'reauth_required']);
      server.staleSignIn.clear();
      final bare = await refused(as(admin).decideFieldReview(reviewId: reviewId, body: body));
      expect([bare.status, bare.code], [422, 'comment_required']);
      final missing = await refused(
        as(admin).decideFieldReview(reviewId: 'f0000000-0000-4000-8000-00000000000f', body: body),
      );
      expect([missing.status, missing.code], [404, 'not_found']);

      final decided = await as(admin).decideFieldReview(
        reviewId: reviewId,
        body: DecideFieldReview(
          keep: DecideFieldReviewKeep.alternate,
          historyId: historyId,
          baseVersion: 1,
          comment: '  Patient showed a card  ',
        ),
      );
      expect(decided.current.value, {'given': 'Ysolda', 'family': 'Varrowick'});
      final entry = (await as(admin).getPatientHistory(patientId: p, field: 'legalName')).entries.first;
      expect(
        [entry.kind, entry.approvedBy?.userId, entry.correctionId, entry.deviceTime],
        [HistoryKind.reviewDecided, admin, isNotNull, null],
      );
      final details =
          server.serverAudit.lastWhere((a) => a['action'] == 'field_review.decided')['details']!
              as Map<String, Object?>;
      expect(details['commentSha256'], hasLength(64));
      expect(details['correctionId'], entry.correctionId);
    });

    test(
      'history: the group’s records, problems with their permissions, never a card, newest first in pages',
      () async {
        final p = chart();
        final merged = server.seedPatient(preferredName: 'Smit');
        server.merge(merged, p);
        final allergy = server.records.values.singleWhere((r) => r.entity == entityAllergy).id;
        await unseen(blair, allergy, 'enteredInError', const {
          'reason': 'Demo: another patient',
        }, entity: entityAllergy);
        // Each is kept both on the survivor: 60 history rows of the group.
        for (var i = 0; i < 60; i++) {
          await unseen(blair, merged, 'preferredName', 'Smit $i');
        }
        final first = await api.getPatientHistory(patientId: merged);
        expect(first.entries, hasLength(FakeSyncServer.historyPage));
        final ids = [for (final e in first.entries) int.parse(e.id)];
        expect(ids, [...ids]..sort((a, b) => b.compareTo(a)));
        final rest = await api.getPatientHistory(patientId: p, afterId: first.nextAfterId);
        expect(rest.nextAfterId, isNull);
        final all = [...first.entries, ...rest.entries];
        // Both records' created fields, two problems, the allergy's retraction and the 60 kept.
        expect(all, hasLength(9 + 9 + 2 + 1 + 60));
        expect(all.map((e) => e.entity).toSet(), {entityPatient, entityAllergy, entityProblem});
        expect(all.where((e) => e.kind == HistoryKind.keptBoth).map((e) => e.recordId).toSet(), {p});
        expect(
          jsonEncode(await server.handle(alex, team, 'GET', '/v1/patients/$p/history', null)),
          isNot(contains('EEEE')),
        );
        final audited = server.serverAudit.where((a) => a['action'] == 'patient.history_viewed').toList();
        expect(audited.map((a) => a['patientId']).toSet(), {p});
        expect((audited.first['details']! as Map<String, Object?>)['count'], FakeSyncServer.historyPage);

        // A role without view_sensitive gets no sensitive problem; one without the problem list none.
        expect((await api.getPatientHistory(patientId: p, field: 'status')).entries, hasLength(2));
        server.permissions[alex] = FakeSyncServer.healthcareStaff.difference({'patients.view_sensitive'});
        var page = await api.getPatientHistory(patientId: p, field: 'status');
        expect(page.entries.map((e) => e.recordId).toSet(), hasLength(1));
        server.permissions[alex] = FakeSyncServer.chw;
        page = await api.getPatientHistory(patientId: p, field: 'status');
        expect(page.entries, isEmpty);
        server.permissions[alex] = const {'checkins.create'};
        expect((await refused(api.getPatientHistory(patientId: p))).status, 403);
        server.permissions.remove(alex);
        expect((await refused(api.getPatientHistory(patientId: 'f0000000-0000-4000-8000-00000000000f'))).status, 404);
      },
    );
  });

  // Phase 5's flags (design 6.1, 6.3, 7): the chart's flagChanges and flags, each problem's status
  // check, the index's flags and search's flagIds, read through the fake's routes as JSON, each case
  // named after the API test that holds the same rule (patients-charts.test.ts,
  // patients-flags-sensitive.test.ts, patients-index.test.ts, patients-search.test.ts). Alex is
  // Healthcare Staff, who sees sensitive flags; Casey the CHW preset, who does not; Dana another
  // member of staff; the admin manages the team's people.
  group('phase 5: flags on the chart, in the index and in search', () {
    const casey = 'c0000000-0000-4000-8000-00000000000c';
    const dana = 'd0000000-0000-4000-8000-00000000000d';
    const admin = 'ad000000-0000-4000-8000-0000000000ad';
    late Map<String, String> flags;
    late String winter;
    late String survivor;
    late String merged;
    late Map<String, String> changes;

    Map<String, Object?> flagBody(String name, String tier, String color, int rank, {bool sensitive = false}) => {
      'name': name,
      'tier': tier,
      'criteria': '',
      'color': color,
      'rank': rank,
      'sensitive': sensitive,
    };
    DateTime ago(int minutes) => now.subtract(Duration(minutes: minutes));
    String flagChange(String patientId, String flagId, int minutesAgo, {String by = alex, String action = 'set'}) =>
        server.seed(
          entityFlagChange,
          {'patientId': patientId, 'flagId': flagId, 'action': action, 'reason': 'Demo: seen at the van'},
          by: by,
          at: ago(minutesAgo),
        );

    Future<Map<String, Object?>> json(String user, String method, String path, [Object? body]) async =>
        (await server.handle(user, team, method, path, body))! as Map<String, Object?>;
    Future<Map<String, Object?>> chartOf(String user, String patientId) => json(user, 'GET', '/v1/patients/$patientId');
    Map<String, Object?> flagsOf(Map<String, Object?> chart) => chart['flags']! as Map<String, Object?>;
    List<Map<String, Object?>> listOf(Object? v) => (v! as List<Object?>).cast<Map<String, Object?>>();
    Future<List<String>> hitsOf(String user, List<String> flagIds) async => [
      for (final h in listOf(
        (await json(user, 'POST', '/v1/patients/search', {
          'name': 'Demo Wren',
          'surface': 'portal',
          'flagIds': flagIds,
        }))['hits'],
      ))
        h['patientId']! as String,
    ]..sort();
    Map<String, Object?> entryOf(Map<String, Object?> page, String patientId) =>
        listOf(page['entries']).firstWhere((e) => e['patientId'] == patientId);
    DateTime days(int n) => now.subtract(Duration(days: n));
    String problem(String patientId, String status, int daysAgo) => server.seed(entityProblem, {
      'patientId': patientId,
      'title': 'Demo: cough',
      'status': status,
    }, at: days(daysAgo));
    // A status set online at that time, as the API's tests write one: a confirmation of the same status
    // moves only when it was last checked.
    void setStatus(String problemId, String status, int daysAgo) {
      server.now = () => days(daysAgo);
      server.serverEdit(problemId, 'status', {'status': status, 'encounterId': null}, by: alex);
      server.now = () => now;
    }

    Map<String, Object?> settings(int problemCheckDays) => {
      'name': 'Team settings',
      'bagMinimumsOn': false,
      'newBagMinimums': <Object?>[],
      'problemCheckDays': problemCheckDays,
    };

    Map<String, Object?> view(String key, {bool archived = false}) {
      const shown = {
        'flag.high': ('High', 'primary', 'red', 'Red', 10),
        'flag.medium': ('Medium', 'primary', 'yellow', 'Yellow', 20),
        'flag.frost_risk': ('Frost risk', 'secondary', 'blue', 'Blue', 10),
        'flag.pregnancy': ('Pregnancy', 'secondary', 'purple', 'Purple', 30),
      };
      final (name, tier, color, colorName, rank) = shown[key]!;
      return {
        'flagId': flags[key],
        'name': name,
        'tier': tier,
        'color': color,
        'colorName': colorName,
        'rank': rank,
        'archived': archived,
      };
    }

    setUp(() {
      server.permissions
        ..[casey] = FakeSyncServer.chw
        ..[admin] = {...FakeSyncServer.healthcareStaff, 'team.manage_users'};
      server.names
        ..[alex] = 'Alex (demo)'
        ..[dana] = 'Dana (demo)';
      flags = {
        for (final (key, body) in [
          ('flag.high', flagBody('High', 'primary', 'red', 10)),
          ('flag.medium', flagBody('Medium', 'primary', 'yellow', 20)),
          ('flag.frost_risk', flagBody('Frost risk', 'secondary', 'blue', 10)),
          ('flag.dehydration_risk', flagBody('Dehydration risk', 'secondary', 'orange', 20)),
          ('flag.pregnancy', flagBody('Pregnancy', 'secondary', 'purple', 30, sensitive: true)),
        ])
          key: server.addPreset(team, 'flag', body, originKey: key),
      };
      winter = server.addPreset(team, 'flag', flagBody('Demo: Winter outreach', 'secondary', 'teal', 40));
      survivor = server.seedPatient(preferredName: 'Demo Wren');
      merged = server.seedPatient(preferredName: 'Demo Wren two');
      server.merge(merged, survivor);
      changes = {
        'medium': flagChange(survivor, flags['flag.medium']!, 60),
        'high': flagChange(merged, flags['flag.high']!, 50, by: dana),
        'frost': flagChange(merged, flags['flag.frost_risk']!, 40),
        'pregnancy': flagChange(survivor, flags['flag.pregnancy']!, 35),
        'dehydration': flagChange(survivor, flags['flag.dehydration_risk']!, 30),
        'cleared': flagChange(survivor, flags['flag.dehydration_risk']!, 20, action: 'clear'),
        'winter': flagChange(survivor, winter, 10),
      };
      server.archivePreset(team, winter);
    });

    test('works out the group’s flags on the server, both records of a merged chart, an archived flag kept', () async {
      final chart = await chartOf(alex, survivor);
      expect(flagsOf(chart)['primary'], view('flag.high'));
      expect(listOf(flagsOf(chart)['secondary']), [
        view('flag.frost_risk'),
        view('flag.pregnancy'),
        {
          'flagId': winter,
          'name': 'Demo: Winter outreach',
          'tier': 'secondary',
          'color': 'teal',
          'colorName': 'Teal',
          'rank': 40,
          'archived': true,
        },
      ]);
      expect(flagsOf(await chartOf(alex, merged)), flagsOf(chart));
    });

    test(
      'lists every change in the history, oldest first, as the flag is now, with who made it by their name now',
      () async {
        final chart = await chartOf(alex, survivor);
        final history = listOf(flagsOf(chart)['history']);
        expect([for (final r in history) r['changeId']], changes.values.toList());
        expect(history[1], {
          'changeId': changes['high'],
          'flagId': flags['flag.high'],
          'name': 'High',
          'tier': 'primary',
          'action': 'set',
          'effectiveAt': ago(50).toIso8601String(),
          'authorName': 'Dana (demo)',
          'reason': 'Demo: seen at the van',
          'enteredInError': null,
        });
        // Each change is there as the record snapshot the phone imports.
        final snapshots = listOf(chart['flagChanges']);
        expect(
          [for (final c in snapshots) (c['entity'], c['id'])],
          [for (final id in changes.values) (entityFlagChange, id)],
        );
        expect((snapshots.first['attributes']! as Map<String, Object?>).keys.toSet(), {
          'patientId',
          'flagId',
          'action',
          'reason',
          'effectiveAt',
          'clockVerified',
        });
      },
    );

    // No API read case holds this yet: every one writes a change's time and its phone's time alike.
    test('folds and lists a change at the time the server took for it, so a phone clock ahead wins nothing', () async {
      final patient = server.seedPatient(preferredName: 'Demo Lark');
      // High and Frost risk from phones whose clocks ran ahead, an hour and half an hour: both taken at
      // the receipt, now, so the two are ordered by ID.
      final ahead = flagChange(patient, flags['flag.high']!, -60);
      final alsoAhead = flagChange(patient, flags['flag.frost_risk']!, -30);
      // Medium ten minutes later from a phone whose clock was right.
      server.now = () => now.add(const Duration(minutes: 10));
      final later = flagChange(patient, flags['flag.medium']!, -5);
      final chart = await chartOf(alex, patient);
      expect(flagsOf(chart)['primary'], view('flag.medium'));
      expect(
        [for (final r in listOf(flagsOf(chart)['history'])) (r['changeId'], r['effectiveAt'])],
        [
          for (final id in [ahead, alsoAhead]..sort()) (id, now.toIso8601String()),
          (later, now.add(const Duration(minutes: 5)).toIso8601String()),
        ],
      );
    });

    test('shows a flag as it is now: an edit renames it everywhere on the chart', () async {
      server.editPreset(team, winter, flagBody('Demo: Winter list', 'secondary', 'purple', 5));
      final chart = await chartOf(alex, survivor);
      final secondary = listOf(flagsOf(chart)['secondary']);
      expect(secondary.firstWhere((f) => f['flagId'] == winter), {
        'flagId': winter,
        'name': 'Demo: Winter list',
        'tier': 'secondary',
        'color': 'purple',
        'colorName': 'Purple',
        'rank': 5,
        'archived': true,
      });
      // Now ranked first among the conditions.
      expect([for (final f in secondary) f['flagId']], [winter, flags['flag.frost_risk'], flags['flag.pregnancy']]);
      expect(
        listOf(flagsOf(chart)['history']).firstWhere((r) => r['changeId'] == changes['winter'])['name'],
        'Demo: Winter list',
      );
    });

    test('drops a change entered in error out of the flags, and its history row says who marked it and when', () async {
      final patient = server.seedPatient(preferredName: 'Demo Lark');
      flagChange(patient, flags['flag.medium']!, 30);
      // Dana's, marked by a Program Admin: the row names each of them.
      final wrong = flagChange(patient, flags['flag.high']!, 20, by: dana);
      server.names[admin] = 'Ari (demo)';
      server.now = () => ago(15);
      server.serverEdit(wrong, 'enteredInError', const {'reason': 'Demo: set on the wrong patient'}, by: admin);
      server.now = () => now;
      final chart = await chartOf(admin, patient);
      expect(flagsOf(chart)['primary'], view('flag.medium'));
      expect(listOf(flagsOf(chart)['history']).firstWhere((r) => r['changeId'] == wrong), {
        'changeId': wrong,
        'flagId': flags['flag.high'],
        'name': 'High',
        'tier': 'primary',
        'action': 'set',
        'effectiveAt': ago(20).toIso8601String(),
        'authorName': 'Dana (demo)',
        'reason': 'Demo: seen at the van',
        'enteredInError': {
          'byName': 'Ari (demo)',
          'at': ago(15).toIso8601String(),
          'reason': 'Demo: set on the wrong patient',
        },
      });
      expect(listOf(chart['flagChanges']).firstWhere((s) => s['id'] == wrong)['status'], 'entered_in_error');
    });

    test('gives a reader without the problem list the flags too, and the phone’s chart bundle the same view', () async {
      final forChw = await chartOf(casey, survivor);
      expect([forChw['problems'], flagsOf(forChw)['primary']], [null, view('flag.high')]);
      expect([for (final f in listOf(flagsOf(forChw)['secondary'])) f['flagId']], contains(flags['flag.frost_risk']));
      final bundle = await json(alex, 'POST', '/v1/patients/charts', {
        'patientIds': [survivor],
        'reason': 'opened',
      });
      final bundled = listOf(bundle['charts']).single;
      expect(bundled['flags'], flagsOf(await chartOf(alex, survivor)));
      expect([for (final s in listOf(bundled['flagChanges'])) s['id']], changes.values.toList());
    });

    test('leaves out a hidden flag and every history row of it, its reason included, never blanked', () async {
      final chart = await chartOf(casey, survivor);
      expect([for (final f in listOf(flagsOf(chart)['secondary'])) f['flagId']], [flags['flag.frost_risk'], winter]);
      expect(
        [for (final r in listOf(flagsOf(chart)['history'])) r['changeId']],
        [
          for (final MapEntry(:key, :value) in changes.entries)
            if (key != 'pregnancy') value,
        ],
      );
      expect(jsonEncode(chart), isNot(contains(flags['flag.pregnancy']!)));
      expect(jsonEncode(chart), isNot(contains(changes['pregnancy']!)));
    });

    test('gives an entered-in-error change’s reasons only to its author and Program Admins', () async {
      server.serverEdit(changes['frost']!, 'enteredInError', const {
        'reason': 'Demo: set on the wrong patient',
      }, by: alex);
      Map<String, Object?> rowOf(Map<String, Object?> chart) =>
          listOf(flagsOf(chart)['history']).firstWhere((r) => r['changeId'] == changes['frost']);
      for (final user in [alex, admin]) {
        expect(rowOf(await chartOf(user, survivor)), containsPair('reason', 'Demo: seen at the van'));
        expect(
          rowOf(await chartOf(user, survivor))['enteredInError'],
          allOf(containsPair('byName', 'Alex (demo)'), containsPair('reason', 'Demo: set on the wrong patient')),
        );
      }
      for (final user in [dana, casey]) {
        final chart = await chartOf(user, survivor);
        expect(rowOf(chart).containsKey('reason'), isFalse);
        expect((rowOf(chart)['enteredInError']! as Map<String, Object?>).containsKey('reason'), isFalse);
        final snapshot = listOf(chart['flagChanges']).firstWhere((s) => s['id'] == changes['frost']);
        expect((snapshot['attributes']! as Map<String, Object?>).containsKey('reason'), isFalse);
        expect(jsonEncode(chart), isNot(contains('wrong patient')));
      }
      // Out of the flags for everyone.
      expect(
        listOf(flagsOf(await chartOf(alex, survivor))['secondary']).map((f) => f['flagId']),
        isNot(contains(flags['flag.frost_risk'])),
      );
    });

    test('the phone’s chart bundle follows the same rule', () async {
      final bundle = await json(casey, 'POST', '/v1/patients/charts', {
        'patientIds': [survivor],
        'reason': 'opened',
      });
      final chart = listOf(bundle['charts']).single;
      expect([for (final f in listOf(flagsOf(chart)['secondary'])) f['flagId']], [flags['flag.frost_risk'], winter]);
      expect(
        [for (final s in listOf(chart['flagChanges'])) s['id']],
        [
          for (final MapEntry(:key, :value) in changes.entries)
            if (key != 'pregnancy') value,
        ],
      );
      expect(jsonEncode(bundle), isNot(contains(flags['flag.pregnancy']!)));
      expect(jsonEncode(bundle), isNot(contains(changes['pregnancy']!)));
    });

    test('who sees a sensitive flag is who sees a sensitive problem (section 11, row 29)', () async {
      const billing = 'b0000000-0000-4000-8000-0000000000b0';
      const sensitiveOnly = 'b1000000-0000-4000-8000-0000000000b1';
      const codes = 'b2000000-0000-4000-8000-0000000000b2';
      server.permissions
        ..[billing] = {'patients.view', 'billing.view_codes', 'inventory.view', 'exports.billing', 'exports.grant'}
        ..[sensitiveOnly] = {'patients.view', 'patients.edit', 'patients.view_sensitive'}
        ..[codes] = {'patients.view', 'billing.view_codes', 'patients.view_sensitive'};
      const readers = {
        'Program Admin': (admin, true),
        'Healthcare Staff': (alex, true),
        'the CHW preset': (casey, false),
        'Billing/Data': (billing, false),
        // Risk 6 of 12.1: patients.view_sensitive without the problem list sees no sensitive flag.
        'patients.view_sensitive without the problem list': (sensitiveOnly, false),
        'billing.view_codes with patients.view_sensitive': (codes, true),
      };
      for (final MapEntry(key: who, value: (user, sees)) in readers.entries) {
        final chart = await chartOf(user, survivor);
        expect(
          listOf(flagsOf(chart)['secondary']).any((f) => f['flagId'] == flags['flag.pregnancy']),
          sees,
          reason: who,
        );
        expect(listOf(chart['flagChanges']).any((s) => s['id'] == changes['pregnancy']), sees, reason: who);
        if (!sees) expect(jsonEncode(chart), isNot(contains(flags['flag.pregnancy']!)), reason: who);
      }
    });

    test('marks each problem whose status check is due, by the team’s window, on both reads', () async {
      final patient = server.seedPatient(preferredName: 'Demo Finch');
      final problems = {
        'newOld': problem(patient, 'new', 91),
        'ongoingOld': problem(patient, 'ongoing', 91),
        'newRecent': problem(patient, 'new', 10),
        'resolvedOld': problem(patient, 'new', 200),
        'confirmedRecently': problem(patient, 'new', 200),
      };
      setStatus(problems['resolvedOld']!, 'resolved', 199);
      setStatus(problems['confirmedRecently']!, 'new', 5);
      Future<Map<String, Object?>> due() async {
        final chart = await chartOf(alex, patient);
        return {
          for (final MapEntry(:key, :value) in problems.entries)
            key:
                (listOf(chart['problems']).firstWhere((p) => p['id'] == value)['attributes']!
                    as Map<String, Object?>)['statusCheckDue'],
        };
      }

      // The platform's window: 90 days.
      expect(await due(), {
        'newOld': true,
        'ongoingOld': true,
        'newRecent': false,
        'resolvedOld': false,
        'confirmedRecently': false,
      });
      // The team's own window: 7 days.
      server.addPreset(team, 'settings', settings(7), originKey: 'settings.team');
      expect(await due(), {
        'newOld': true,
        'ongoingOld': true,
        'newRecent': true,
        'resolvedOld': false,
        'confirmedRecently': false,
      });
      final bundle = await json(alex, 'POST', '/v1/patients/charts', {
        'patientIds': [patient],
        'reason': 'refresh',
      });
      final bundled = listOf(listOf(bundle['charts']).single['problems']);
      expect(
        (bundled.firstWhere((p) => p['id'] == problems['newRecent'])['attributes']! as Map)['statusCheckDue'],
        isTrue,
      );
    });

    test(
      'marks a problem the same way read through sync, so the phone holds one record whichever way it came',
      () async {
        server.addPreset(team, 'settings', settings(30), originKey: 'settings.team');
        final patient = server.seedPatient(preferredName: 'Demo Plover');
        final problems = {
          'due': problem(patient, 'new', 40),
          'notDue': problem(patient, 'ongoing', 20),
          'enteredInError': problem(patient, 'new', 40),
          'resolved': problem(patient, 'new', 40),
        };
        setStatus(problems['resolved']!, 'resolved', 39);
        server.serverEdit(problems['enteredInError']!, 'enteredInError', const {
          'reason': 'Demo: on the wrong chart',
        }, by: alex);
        final chart = await chartOf(alex, patient);
        final read = await json(alex, 'POST', '/v1/sync/records', {
          'records': [
            for (final id in problems.values) {'entity': entityProblem, 'id': id},
          ],
        });
        final records = listOf(read['records']);
        Map<String, Object?> dueBy(List<Map<String, Object?>> snapshots) => {
          for (final MapEntry(:key, :value) in problems.entries)
            key:
                (snapshots.firstWhere((p) => p['id'] == value)['attributes']!
                    as Map<String, Object?>)['statusCheckDue'],
        };
        // The team's window, 30 days, on both reads; never for one entered in error or Resolved.
        const expected = {'due': true, 'notDue': false, 'enteredInError': false, 'resolved': false};
        expect(dueBy(listOf(chart['problems'])), expected);
        expect(dueBy(records), expected);
        expect(records, [for (final id in problems.values) listOf(chart['problems']).firstWhere((p) => p['id'] == id)]);
      },
    );

    test('gives each entry its group’s current flags, ids only, both records of a merged patient', () async {
      final page = await json(alex, 'POST', '/v1/patients/index', const <String, Object?>{});
      final entry = listOf(page['entries']).firstWhere((e) => e['patientId'] == survivor);
      expect(entry['flags'], {
        'primary': flags['flag.high'],
        'secondary': [flags['flag.frost_risk'], flags['flag.pregnancy'], winter],
      });
    });

    test('holds a sensitive flag only for a reader who sees it, under idx1+sens; anyone else gets idx1', () async {
      final staff = await json(alex, 'POST', '/v1/patients/index', const <String, Object?>{});
      final forChw = await json(casey, 'POST', '/v1/patients/index', const <String, Object?>{});
      expect([staff['projection'], forChw['projection']], ['idx1+sens', 'idx1']);
      expect(staff['version'], matches(RegExp(r'^\d+\.idx1\+sens$')));
      final entry = listOf(forChw['entries']).firstWhere((e) => e['patientId'] == survivor);
      expect((entry['flags']! as Map<String, Object?>)['secondary'], [flags['flag.frost_risk'], winter]);
      expect(jsonEncode(forChw), isNot(contains(flags['flag.pregnancy']!)));
    });

    test('a flag set on another phone appears after one refresh, and one entered in error leaves', () async {
      final plain = server.seedPatient(preferredName: 'Demo Lark');
      final before = await json(alex, 'POST', '/v1/patients/index', const <String, Object?>{});
      final medium = flagChange(plain, flags['flag.medium']!, 5);
      final after = await json(alex, 'POST', '/v1/patients/index', {'have': before['version']});
      expect([after['status'], after['version'] == before['version']], ['page', isFalse]);
      expect((entryOf(after, plain)['flags']! as Map<String, Object?>)['primary'], flags['flag.medium']);
      server.serverEdit(medium, 'enteredInError', const {'reason': 'Demo: wrong patient'}, by: alex);
      final marked = await json(alex, 'POST', '/v1/patients/index', {'have': after['version']});
      expect(marked['status'], 'page');
      expect((entryOf(marked, plain)['flags']! as Map<String, Object?>)['primary'], isNull);
    });

    test('keeps an archived flag on the patients who carry it', () async {
      server.archivePreset(team, flags['flag.frost_risk']!);
      final page = await json(alex, 'POST', '/v1/patients/index', const <String, Object?>{});
      expect(
        (entryOf(page, survivor)['flags']! as Map<String, Object?>)['secondary'],
        contains(flags['flag.frost_risk']),
      );
    });

    test('the team index leaves a hidden flag out of each entry, and a reader who sees them holds idx1+sens', () async {
      for (final (user, sees) in [(alex, true), (casey, false)]) {
        final page = await json(user, 'POST', '/v1/patients/index', const <String, Object?>{});
        expect(page['projection'], sees ? 'idx1+sens' : 'idx1');
        expect(page['version'], matches(sees ? RegExp(r'^\d+\.idx1\+sens$') : RegExp(r'^\d+\.idx1$')));
        expect(entryOf(page, survivor)['flags'], {
          'primary': flags['flag.high'],
          'secondary': [flags['flag.frost_risk'], if (sees) flags['flag.pregnancy'], winter],
        });
        if (!sees) expect(jsonEncode(page), isNot(contains(flags['flag.pregnancy']!)));
      }
      // The two copies are two versions: a phone holding one is sent the other whole.
      final staff = await json(alex, 'POST', '/v1/patients/index', const <String, Object?>{});
      final forChw = await json(casey, 'POST', '/v1/patients/index', {'have': staff['version']});
      expect(forChw['status'], 'page');
    });

    test('narrows a name search to the patients carrying every flag named, a risk level or a condition', () async {
      final other = server.seedPatient(preferredName: 'Demo Wren Birch');
      flagChange(other, flags['flag.frost_risk']!, 5);
      Future<List<String>> hits(List<String> flagIds) async => [
        for (final h in listOf(
          (await json(alex, 'POST', '/v1/patients/search', {
            'name': 'Demo Wren',
            'surface': 'portal',
            'flagIds': flagIds,
          }))['hits'],
        ))
          h['patientId']! as String,
      ]..sort();
      expect(await hits([flags['flag.high']!]), [survivor]);
      expect(await hits([flags['flag.frost_risk']!]), ([survivor, other]..sort()));
      expect(await hits([flags['flag.high']!, flags['flag.frost_risk']!]), [survivor]);
      expect(await hits([flags['flag.high']!, flags['flag.medium']!]), isEmpty);
      expect(await hits([winter]), [survivor]);
    });

    // One the team does not hold is 422 now, below (review finding A2).
    test(
      'refuses a flag hidden from the caller with 403, logged as a record they may not read, naming no flag',
      () async {
        await expectLater(
          server.handle(casey, team, 'POST', '/v1/patients/search', {
            'name': 'Demo Wren',
            'surface': 'portal',
            'flagIds': [flags['flag.pregnancy']!],
          }),
          throwsA(isA<ApiException>().having((e) => e.status, 'status', 403)),
        );
      },
    );

    test('narrows before the cut, so a search by flags fills its limit and says when more matched', () async {
      // Two who carry the flag, and Demo Wren, who ranks above them and does not: a search cut before
      // it narrowed would keep only Demo Wren, and then nobody.
      final birch = server.seedPatient(preferredName: 'Demo Wren Birch');
      final cedar = server.seedPatient(preferredName: 'Demo Wren Cedar');
      for (final p in [birch, cedar]) {
        flagChange(p, flags['flag.medium']!, 5);
      }
      Future<Map<String, Object?>> search(int limit, String flagId) => json(alex, 'POST', '/v1/patients/search', {
        'name': 'Demo Wren',
        'surface': 'portal',
        'limit': limit,
        'flagIds': [flagId],
      });
      final one = await search(1, flags['flag.medium']!);
      expect(listOf(one['hits']), hasLength(1));
      expect([birch, cedar], contains(listOf(one['hits']).single['patientId']));
      expect(one['truncated'], isTrue);
      final two = await search(2, flags['flag.medium']!);
      expect(
        [(listOf(two['hits']).map((h) => h['patientId']).toList()..sort()), two['truncated']],
        [
          [birch, cedar]..sort(),
          isFalse,
        ],
      );
      // A flag's ID in capitals names the same flag.
      expect(await hitsOf(alex, [flags['flag.medium']!.toUpperCase()]), [birch, cedar]..sort());
    });

    test('reads current flags only: a cleared flag and one entered in error match nothing', () async {
      final cleared = server.seedPatient(preferredName: 'Demo Wren Cedar');
      flagChange(cleared, flags['flag.high']!, 30);
      flagChange(cleared, flags['flag.high']!, 20, action: 'clear');
      final mistaken = server.seedPatient(preferredName: 'Demo Wren Dogwood');
      final wrong = flagChange(mistaken, flags['flag.high']!, 30);
      server.serverEdit(wrong, 'enteredInError', const {'reason': 'Demo: wrong patient'}, by: alex);
      expect(await hitsOf(alex, [flags['flag.high']!]), [survivor]);
      // Demo Wren's dehydration risk was cleared.
      expect(await hitsOf(alex, [flags['flag.dehydration_risk']!]), isEmpty);
    });

    test('counts the flags in the search’s event and names none', () async {
      final high = flags['flag.high']!;
      await hitsOf(alex, [high, flags['flag.frost_risk']!, high.toUpperCase()]);
      final event = server.serverAudit.last;
      expect(
        [event['action'], event['details']],
        [
          'patient.searched',
          {
            'resultCount': 1,
            'patientIds': [survivor],
            'criteria': ['name'],
            'surface': 'portal',
            'flagCount': 2,
          },
        ],
      );
      expect(jsonEncode(event).toLowerCase(), isNot(contains(high)));
      // A search by no flag counts none.
      await json(alex, 'POST', '/v1/patients/search', const {'name': 'Demo Wren', 'surface': 'portal'});
      expect(server.serverAudit.last['details'], isNot(contains('flagCount')));
    });

    test(
      'search refuses a hidden flag id with 403, logged and never naming it, and narrows by one the reader sees',
      () async {
        final audited = server.serverAudit.length;
        await expectLater(
          server.handle(casey, team, 'POST', '/v1/patients/search', {
            'name': 'Demo Wren',
            'surface': 'portal',
            'flagIds': [flags['flag.pregnancy']],
          }),
          throwsA(
            isA<ApiException>().having((e) => e.status, 'status', 403).having((e) => e.code, 'code', 'flag_hidden'),
          ),
        );
        // Nothing was searched, so no search is logged.
        expect(server.serverAudit, hasLength(audited));
        for (final (user, flagId) in [(casey, flags['flag.frost_risk']!), (alex, flags['flag.pregnancy']!)]) {
          expect(await hitsOf(user, [flagId]), [survivor]);
        }
      },
    );

    // Review finding A2, as patients-search.test.ts holds it: unknown first, before the flag rule.
    test('refuses an id that is no flag of the team with 422 unknown_flag, logging nothing, even to one who sees every flag', () async {
      const otherTeam = '6b2a1d3f-9c8e-4f7b-8d4c-2e3f4a5b6c7d';
      final theirs = server.addPreset(otherTeam, 'flag', flagBody('Frost risk', 'secondary', 'blue', 10));
      for (final (user, flagIds) in [
        (alex, ['f0f0f0f0-0000-4000-8000-000000000999']),
        (alex, [flags['flag.high']!, theirs]),
        (casey, [flags['flag.pregnancy']!, theirs]),
      ]) {
        final audited = server.serverAudit.length;
        await expectLater(
          server.handle(user, team, 'POST', '/v1/patients/search', {
            'name': 'Demo Wren',
            'surface': 'portal',
            'flagIds': flagIds,
          }),
          throwsA(
            isA<ApiException>().having((e) => e.status, 'status', 422).having((e) => e.code, 'code', 'unknown_flag'),
          ),
        );
        expect(server.serverAudit, hasLength(audited), reason: 'nothing logged, no search event');
      }
    });
  });

  // ---- phase 6 (design 5.2, 5.5, 5.6, 6.4, 7): an order's movements on their outings, the field
  // bundle, a phone's stock alerts, and a chart's alerts and lab orders ----

  const theirTeam = '6b2a1d3f-9c8e-4f7b-8d4c-2e3f4a5b6c7d';
  var made = 0;
  var sent = 0;
  String newId() => 'f6f60000-0000-4000-8000-${(++made).toString().padLeft(12, '0')}';

  /// [now]'s UTC midnight, plus [hours].
  DateTime atHour(num hours) => DateTime.utc(now.year, now.month, now.day).add(Duration(minutes: (hours * 60).round()));

  /// [now]'s UTC date, plus [days].
  String dayOf(int days) => atHour(24 * days).toIso8601String().substring(0, 10);

  Future<void> register(String user) => server.handle(user, team, 'POST', '/v1/devices', {
    'deviceId': 'dev-$user',
    'platform': 'android',
    'appVersion': 'test',
    'publicKey': 'key-dev-$user',
  });

  /// A change as a phone sends it, made at [at], else at the server's now.
  Map<String, Object?> change(
    String entity,
    String op,
    Object? value, {
    String? recordId,
    String? field,
    DateTime? at,
  }) => {
    'changeId': newId(),
    'seq': ++sent,
    'entity': entity,
    'recordId': recordId ?? newId(),
    'op': op,
    'field': ?field,
    'value': value,
    'valueHash': valueHash(value),
    'baseVersion': 0,
    'deviceTime': (at ?? server.now()).toUtc().toIso8601String(),
    'clockVerified': true,
  };

  /// What [user]'s phone is answered for [changes], sent at the server's now.
  Future<List<Map<String, Object?>>> push(String user, List<Map<String, Object?>> changes) async {
    final body = await server.handle(user, team, 'POST', '/v1/sync/push', {
      'deviceId': 'dev-$user',
      'clock': {'deviceTime': server.now().toUtc().toIso8601String()},
      'unsynced': {'counts': <String, Object?>{}},
      'changes': changes,
    }) as Map<String, Object?>;
    return (body['results']! as List<Object?>).cast<Map<String, Object?>>();
  }

  List<Object?> statusesOf(List<Map<String, Object?>> answers) => [for (final a in answers) a['status']];
  String idOf(Map<String, Object?> c) => c['recordId']! as String;

  /// Held for a Program Admin (lifecycle 4.2).
  final heldForReview = allOf(
    containsPair('status', 'rejected'),
    containsPair('reason', 'permission'),
    containsPair('quarantined', true),
  );

  /// An order's value as a phone sends it: one of [itemId] given at [encounterId].
  Map<String, Object?> orderOf(String encounterId, String itemId, [Map<String, Object?> more = const {}]) => {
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

  Map<String, Object?> voiding(String orderId, String reason, {DateTime? at}) =>
      change(entityOrder, 'set', {'reason': reason}, recordId: orderId, field: 'voided', at: at);

  /// A visit of [patientId] the team holds, made by [by] at [at].
  String visitOf(String patientId, {String by = alex, DateTime? at}) =>
      server.seed(entityEncounter, {'kind': 'medical', 'patientId': patientId}, by: by, at: at, team: team);

  /// An item's body: a supply, given by the each, recording nothing, unless [more] says otherwise.
  Map<String, Object?> itemBody(Map<String, String> presets, String name, [Map<String, Object?> more = const {}]) => {
    'name': name,
    'categoryId': presets['order_category.supplies'],
    'unit': 'each',
    'medical': false,
    'captureLot': false,
    'result': null,
    ...more,
  };

  /// Every number in [value], however deep: what a phone may not be sent of stock.
  List<Object?> numbersIn(Object? value) => switch (value) {
    num() => [value],
    List<Object?>() => [for (final v in value) ...numbersIn(v)],
    Map<String, Object?>() => [for (final v in value.values) ...numbersIn(v)],
    _ => const [],
  };

  group('phase 6: the outing an order’s movements are on, and what a voided order sends back (design 5.2, 6.1)', () {
    // Each case is named after its twin in services/api/test/sync-orders.test.ts, but the two before
    // the vectors' case, whose twins are in inventory-movements.test.ts, and the last, whose twin is in
    // sync-orders-read.test.ts. Every time is built from the test's clock.
    const voidReason = 'Demo: given from the wrong bag';
    const otherVoid = 'Demo: a second look';
    const kim = 'b0000000-0000-4000-8000-00000000000b';
    const lou = 'c0000000-0000-4000-8000-00000000000c';
    const admin = 'ad000000-0000-4000-8000-0000000000ad';
    late Map<String, String> presets;
    late String visit;
    String gauze() => presets['item.gauze']!;

    setUp(() async {
      // Receipts later than every time a case sends, as the database clock that dates the API's runs
      // past its harness's.
      server.now = () => atHour(45);
      for (final user in [alex, kim, lou, admin]) {
        await register(user);
      }
      server.permissions[admin] = {...FakeSyncServer.healthcareStaff, 'team.manage_users', 'quarantine.review'};
      presets = givePlatformPresets(server, team);
      visit = visitOf(
        server.seedPatient(preferredName: 'Demo Ash', team: team),
        at: atHour(-48),
      );
    });

    /// A bag with its line of gauze, made by a count two days before any order here.
    String bagOut(String name) {
      final bag = server.addPreset(team, 'bag', {'name': name, 'minimums': <Object?>[]});
      server.countLine(team, bag, gauze(), 20, at: atHour(-48));
      return bag;
    }

    /// An order's movements as written: each one's reason, outing and who recorded it.
    List<(String, String?, String)> outingsOf(String orderId) => [
      for (final m in server.movements)
        if (m.orderId == orderId) (m.reason, m.outingId, m.recordedBy),
    ];

    test(
      'puts a dispense on the outing its order names when two take its bag at its time, and its void with it',
      () async {
        final bag = bagOut('Demo: two runs bag');
        final today = server.addOuting(team, serviceDate: dayOf(0), members: [admin], bags: [bag]);
        final tomorrow = server.addOuting(team, serviceDate: dayOf(1), members: [admin], bags: [bag]);
        // 30 hours past today's UTC midnight, both windows hold the order's time: unnamed, it is on the
        // earlier run's, today's.
        final unnamed = change(entityOrder, 'create', orderOf(visit, gauze(), {'locationId': bag}), at: atHour(30));
        final named = change(
          entityOrder,
          'create',
          orderOf(visit, gauze(), {'locationId': bag, 'outingId': tomorrow}),
          at: atHour(30),
        );
        expect(statusesOf(await push(alex, [unnamed, named])), ['accepted', 'accepted']);
        expect(statusesOf(await push(alex, [voiding(idOf(named), voidReason, at: atHour(31))])), ['accepted']);
        expect(server.records[idOf(named)]!.attributes['outingId'], tomorrow);
        expect(outingsOf(idOf(unnamed)), [('dispense', today, alex)]);
        expect(outingsOf(idOf(named)), [('dispense', tomorrow, alex), ('void', tomorrow, alex)]);
      },
    );

    test('puts a void sent when another outing’s window holds its time on its dispense’s outing', () async {
      final bag = bagOut('Demo: next day bag');
      final today = server.addOuting(team, serviceDate: dayOf(0), members: [admin], bags: [bag]);
      server.addOuting(team, serviceDate: dayOf(1), members: [admin], bags: [bag]);
      // Given at 15:00, which only today's window holds; removed the next afternoon, when today's run
      // is over and tomorrow's is under way with the same bag.
      final given = change(entityOrder, 'create', orderOf(visit, gauze(), {'locationId': bag}), at: atHour(15));
      expect(statusesOf(await push(alex, [given])), ['accepted']);
      expect(statusesOf(await push(alex, [voiding(idOf(given), voidReason, at: atHour(40))])), ['accepted']);
      expect(
        [
          for (final m in server.movements)
            if (m.orderId == idOf(given)) m.effectiveAt,
        ],
        [atHour(15), atHour(40)],
      );
      expect(outingsOf(idOf(given)), [('dispense', today, alex), ('void', today, alex)]);
    });

    test('puts a void by another member, held and accepted, on its dispense’s outing at team stock, recorded by the voider', () async {
      // Lou alone is on today's run: team stock's dispense is found on its author's. Kim is on none.
      final today = server.addOuting(team, serviceDate: dayOf(0), members: [lou]);
      final given = change(entityOrder, 'create', orderOf(visit, gauze()), at: atHour(15));
      expect(statusesOf(await push(lou, [given])), ['accepted']);
      final theirs = voiding(idOf(given), voidReason, at: atHour(16));
      expect((await push(kim, [theirs])).single, heldForReview);
      server.acceptHeld(theirs['changeId']! as String, by: admin);
      expect(outingsOf(idOf(given)), [('dispense', today, lou), ('void', today, kim)]);
    });

    test(
      'finds a late void’s count_absorbed at its receipt, on the outing its order names when two hold that time',
      () async {
        final bag = bagOut('Demo: late void bag');
        // Today's run, the one outingOf picks among the two when the order names none.
        server.addOuting(team, serviceDate: dayOf(0), members: [admin], bags: [bag]);
        final tomorrow = server.addOuting(team, serviceDate: dayOf(1), members: [admin], bags: [bag]);
        final given = change(
          entityOrder,
          'create',
          orderOf(visit, gauze(), {'locationId': bag, 'outingId': tomorrow}),
          at: atHour(30),
        );
        expect(statusesOf(await push(alex, [given])), ['accepted']);
        final theirs = voiding(idOf(given), voidReason, at: atHour(31));
        expect((await push(kim, [theirs])).single, heldForReview);
        // A count after the void's time already held the item back. The void's push arrived 33 hours
        // past today's midnight, inside both runs' windows: accepted, its count_absorbed is the server's
        // own act, dated by that receipt and found on an outing there, as the order names.
        server.countLine(team, bag, gauze(), 20, at: atHour(32));
        server.heldAt[theirs['changeId']! as String] = atHour(33);
        server.acceptHeld(theirs['changeId']! as String, by: admin);
        final back = server.movements.singleWhere((m) => m.orderId == idOf(given) && m.reason == 'void');
        expect(
          [
            for (final a in server.movements)
              if (a.absorbs == back.id) (a.outingId, a.effectiveAt, a.recordedBy),
          ],
          [(tomorrow, atHour(33), kim)],
        );
        expect(outingsOf(idOf(given)), [('dispense', tomorrow, alex), ('void', tomorrow, kim)]);
      },
    );

    // Sent through a push, where their twins call the movement writer itself. As in the twin, yesterday's
    // run, which does not take the bag, holds the order's time too and would come first by its date, so
    // the bag is what finds today's. The twin's takes another bag, since its read joins an outing's bags.
    test('finds a bag’s outing by the bag', () async {
      final bag = bagOut('Demo: route bag');
      server.addOuting(team, serviceDate: dayOf(-1), members: [alex]);
      final today = server.addOuting(team, serviceDate: dayOf(0), members: [admin], bags: [bag]);
      final given = change(entityOrder, 'create', orderOf(visit, gauze(), {'locationId': bag}), at: atHour(5));
      expect(statusesOf(await push(alex, [given])), ['accepted']);
      expect(outingsOf(idOf(given)), [('dispense', today, alex)]);
    });

    // Its twin holds it on a connection that bypasses row-level security.
    test('finds no other team’s bag or outing', () async {
      // Kim is on both teams, out with the other team's bag on its run today.
      givePlatformPresets(server, theirTeam);
      final theirBag = server.addPreset(theirTeam, 'bag', {'name': 'Demo: other bag', 'minimums': <Object?>[]});
      final theirRun = server.addOuting(theirTeam, serviceDate: dayOf(0), members: [kim], bags: [theirBag]);
      // Their bag is none of this team's: refused, and nothing is written anywhere.
      final fromTheirBag = change(
        entityOrder,
        'create',
        orderOf(visit, gauze(), {'locationId': theirBag}),
        at: atHour(15),
      );
      expect(
        (await push(kim, [fromTheirBag])).single,
        allOf(containsPair('status', 'rejected'), containsPair('details', {'problem': 'unknown_bag'})),
      );
      // Team stock given by someone out on the other team's run, naming it: the order keeps no outing,
      // and its movement is on no run of this team's.
      final given = change(entityOrder, 'create', orderOf(visit, gauze(), {'outingId': theirRun}), at: atHour(15));
      expect(statusesOf(await push(kim, [given])), ['accepted']);
      expect(server.records[idOf(given)]!.attributes['outingId'], isNull);
      expect(outingsOf(idOf(given)), [('dispense', null, kim)]);
      expect([for (final m in server.movements) m.teamId], isNot(contains(theirTeam)));
    });

    // The test server answers three of stock-rules.json's functions by its own code: outingOf, read
    // below, and alertEffect and absorbs, read by fake_parity_test.dart.
    test('answers exactly the functions stock-rules.json gives the test server', () {
      final vectors = jsonDecode(
        File('../../packages/contract/test-vectors/stock-rules.json').readAsStringSync(),
      ) as Map<String, Object?>;
      expect([
        for (final MapEntry(:key, :value) in (vectors['answeredBy']! as Map<String, Object?>).entries)
          if ((value! as List<Object?>).contains('apps/mobile/test/sync/fake_server.dart')) key,
      ], unorderedEquals(['outingOf', 'alertEffect', 'absorbs']));
    });

    test('finds the outing a movement is on as stock-rules.json holds', () {
      final cases =
          ((jsonDecode(File('../../packages/contract/test-vectors/stock-rules.json').readAsStringSync())
                      as Map<String, Object?>)['cases']!
                  as Map<String, Object?>)['outingOf']!
              as List<Object?>;
      expect(cases, isNotEmpty);
      for (final c in cases.cast<Map<String, Object?>>()) {
        final input = c['input']! as Map<String, Object?>;
        final found = FakeSyncServer.outingOf(
          at: DateTime.parse(input['at']! as String),
          named: input['named'] as String?,
          outings: [
            for (final o in (input['outings']! as List<Object?>).cast<Map<String, Object?>>())
              (
                id: o['id']! as String,
                serviceDate: o['serviceDate']! as String,
                endedAt: o['endedAt'] == null ? null : DateTime.parse(o['endedAt']! as String),
              ),
          ],
        );
        expect(found, c['expected'], reason: c['name'] as String?);
      }
    });

    // What the server sends back reads its sender's own credential (review finding A-7).
    test(
      'sends a CHW credential nothing of a treatment item’s voided order when its held void is taken into history',
      () async {
        const cal = 'ca100000-0000-4000-8000-0000000000ca';
        const boss = 'b0550000-0000-4000-8000-0000000000b0';
        await register(cal);
        server.credentials[cal] = 'chw';
        // Reads the treatment item's order and its void's reason, so may accept a held void of it.
        server.permissions[boss] = {
          'quarantine.review',
          'team.manage_users',
          'patients.view',
          'patients.view_sensitive',
          'encounters.chart',
        };
        final treatment = server.addPreset(
          team,
          'item',
          itemBody(presets, 'Demo: treatment item', {'medical': true, 'sensitivity': 'treatment'}),
        );
        final given = change(entityOrder, 'create', orderOf(visit, treatment));
        expect(statusesOf(await push(alex, [given])), ['accepted']);
        expect(statusesOf(await push(alex, [voiding(idOf(given), voidReason)])), ['accepted']);
        // Cal's credential charts no Medical: the records read hides a treatment item's order from her,
        // and what the server sends her back reads her own credential.
        final read = await SineobexApi(server.transportFor(cal, team)).fetchRecords(
          body: FetchRecords(
            records: [RecordRef(entity: RecordEntity.encounterOrder, id: idOf(given))],
          ),
        );
        expect(read.records, isEmpty);
        final theirs = voiding(idOf(given), otherVoid);
        expect((await push(cal, [theirs])).single, heldForReview);
        server.acceptHeld(theirs['changeId']! as String, by: boss);
        final before = server.serverAudit.length;
        final retry = (await push(cal, [theirs])).single;
        expect(retry, allOf(containsPair('status', 'accepted'), containsPair('details', {'outcome': 'history_only'})));
        expect(retry['server'], {'value': null, 'version': 0, 'changedBy': null, 'changedAt': null});
        expect([
          for (final e in server.serverAudit.skip(before))
            if (e['action'] == 'patient.viewed' && e['userId'] == cal) e,
        ], isEmpty);
      },
    );
  });

  group('phase 6: the field bundle (design 6.4)', () {
    // Each case is named after its twin in services/api/test/inventory-field-bundle.test.ts.
    const lead = 'e1000000-0000-4000-8000-0000000000e1';
    const rider = 'e2000000-0000-4000-8000-0000000000e2';
    const admin = 'ad000000-0000-4000-8000-0000000000ad';
    late Map<String, String> presets;

    setUp(() {
      presets = givePlatformPresets(server, team);
      server.names
        ..[lead] = 'Demo Bundle Lead'
        ..[rider] = 'Demo Bundle Rider'
        ..[admin] = 'Demo Bundle Admin';
    });

    Future<Map<String, Object?>> rawBundleOf(String user) async =>
        await server.handle(user, team, 'GET', '/v1/inventory/field-bundle', null) as Map<String, Object?>;
    Future<FieldBundle> bundleOf(String user) => SineobexApi(server.transportFor(user, team)).getFieldBundle();
    String newBag(String teamId, String name) =>
        server.addPreset(teamId, 'bag', {'name': name, 'minimums': <Object?>[]});
    String newItem(String name) => server.addPreset(team, 'item', itemBody(presets, name));
    Map<String, Object?> ref(String userId) => {'userId': userId, 'displayName': server.nameOf(userId)};

    test('holds the team’s outings of the server’s date and the day either side, as the outings list answers them, and '
        'no other day’s or team’s', () async {
      const theirLead = 'e3000000-0000-4000-8000-0000000000e3';
      final bag = newBag(team, 'Demo: bundle run bag');
      String make(
        String teamId,
        int days, {
        String leadId = lead,
        List<String> members = const [lead, rider],
        List<String> bags = const [],
      }) => server.addOuting(
        teamId,
        serviceDate: dayOf(days),
        lead: leadId,
        members: members,
        bags: bags,
        name: 'Demo: run $days',
      );
      make(team, -2);
      // Made out of date order, so their dates order them, and tomorrow's people out of name order.
      final tomorrow = make(team, 1, members: const [rider, lead]);
      final yesterday = make(team, -1);
      final today = make(team, 0, bags: [bag]);
      final alsoToday = make(team, 0, leadId: rider, members: [rider]);
      make(team, 2);
      make(theirTeam, 0, leadId: theirLead, members: [theirLead]);
      // Yesterday's run is back: the bundle shows it ended.
      server.endOuting(yesterday, by: admin);
      Map<String, Object?> outing(
        String id,
        int days, {
        String leadId = lead,
        List<String> members = const [lead, rider],
        List<Map<String, Object?>> bags = const [],
        bool ended = false,
      }) => {
        'id': id,
        'serviceDate': dayOf(days),
        'name': 'Demo: run $days',
        'lead': ref(leadId),
        'members': [for (final m in members) ref(m)],
        'bags': bags,
        'endedAt': ended ? now.toIso8601String() : null,
        'endedBy': ended ? ref(admin) : null,
      };

      final audited = server.serverAudit.length;
      expect(await rawBundleOf(rider), {
        'serverDate': dayOf(0),
        'outings': [
          outing(yesterday, -1, ended: true),
          outing(
            today,
            0,
            bags: [
              {'bagId': bag, 'name': 'Demo: bundle run bag', 'state': 'active'},
            ],
          ),
          outing(alsoToday, 0, leadId: rider, members: [rider]),
          outing(tomorrow, 1),
        ],
        'ownBagIds': <Object?>[],
        'bags': [
          {'bagId': bag, 'name': 'Demo: bundle run bag', 'state': 'active', 'items': <Object?>[]},
        ],
      });
      // The phone reads it whole: an outing not yet ended has no end, nor anyone who ended it.
      expect(
        [for (final o in (await bundleOf(rider)).outings) (o.id, o.endedAt, o.endedBy?.userId)],
        [(yesterday, now, admin), (today, null, null), (alsoToday, null, null), (tomorrow, null, null)],
      );
      // Names no patient, so it logs nothing.
      expect(server.serverAudit, hasLength(audited));
    });

    test('lists each bag’s carried items by item ID, each with whether it holds any, and no number anywhere', () async {
      await register(lead);
      final bag = newBag(team, 'Demo: items bag');
      final elsewhere = newBag(team, 'Demo: bag at home');
      final [socks, gloves, wipes, blankets, soap] = [
        for (final name in ['Demo: socks', 'Demo: gloves', 'Demo: wipes', 'Demo: blankets', 'Demo: soap'])
          newItem(name),
      ];
      final earlier = now.subtract(const Duration(hours: 1));
      server
        ..countLine(team, bag, socks, 3, at: earlier)
        ..countLine(team, bag, gloves, 0, at: earlier)
        ..countLine(team, bag, wipes, 2, at: earlier);
      final visit = visitOf(
        server.seedPatient(preferredName: 'Demo Ash', team: team),
        by: lead,
        at: earlier,
      );
      expect(
        statusesOf(
          await push(lead, [
            change(entityOrder, 'create', orderOf(visit, wipes, {'quantity': 2, 'locationId': bag})),
            // Given from the bag though it lists none: a balance below 0, not carried, so not listed.
            change(entityOrder, 'create', orderOf(visit, blankets, {'quantity': 2, 'locationId': bag})),
          ]),
        ),
        ['accepted', 'accepted'],
      );
      // Taken off the bag: not carried.
      server
        ..countLine(team, elsewhere, soap, 4, at: earlier)
        ..countLine(team, bag, soap, 5, at: earlier)
        ..notCarried(team, bag, soap)
        ..countLine(team, null, socks, 40, at: earlier)
        ..addOuting(team, serviceDate: dayOf(0), members: [lead], bags: [bag]);

      final raw = await rawBundleOf(lead);
      final listed = [(socks, true), (gloves, false), (wipes, false)]..sort((a, b) => a.$1.compareTo(b.$1));
      expect(raw['bags'], [
        {
          'bagId': bag,
          'name': 'Demo: items bag',
          'state': 'active',
          'items': [
            for (final (itemId, inStock) in listed) {'itemId': itemId, 'inStock': inStock},
          ],
        },
      ]);
      expect(numbersIn(raw), isEmpty);
      expect([for (final i in (await bundleOf(lead)).bags.single.items) (i.itemId, i.inStock)], listed);
    });

    test(
      'names the active bags the caller owns A–Z, with their items, and not another’s or an archived one (BM-101)',
      () async {
        const carrier = 'e4000000-0000-4000-8000-0000000000e4';
        const neighbour = 'e5000000-0000-4000-8000-0000000000e5';
        final zed = newBag(team, 'Demo: zed pack');
        final alpha = newBag(team, 'Demo: alpha pack');
        final theirs = newBag(team, 'Demo: neighbour pack');
        final shelved = newBag(team, 'Demo: shelved pack');
        final item = newItem('Demo: owner socks');
        server.countLine(team, alpha, item, 2);
        for (final (bag, who) in [(zed, carrier), (alpha, carrier), (theirs, neighbour), (shelved, carrier)]) {
          server.setBagOwner(team, bag, who);
        }
        server.archivePreset(team, shelved);
        // Out on today's run too: listed once.
        server.addOuting(team, serviceDate: dayOf(0), members: [neighbour], bags: [zed]);

        final bundle = await bundleOf(carrier);
        expect(bundle.ownBagIds, [alpha, zed]);
        expect(
          [for (final b in bundle.bags) b.toJson()],
          [
            {
              'bagId': alpha,
              'name': 'Demo: alpha pack',
              'state': 'active',
              'items': [
                {'itemId': item, 'inStock': true},
              ],
            },
            {'bagId': zed, 'name': 'Demo: zed pack', 'state': 'active', 'items': <Object?>[]},
          ],
        );
        // Given away, it is the neighbour's.
        server.setBagOwner(team, alpha, neighbour);
        expect((await bundleOf(carrier)).ownBagIds, [zed]);
        expect((await bundleOf(neighbour)).ownBagIds, [alpha, theirs]);
      },
    );

    // The API's twin also reads the refusal's `access.denied`, which the test server does not log.
    test('answers encounters.chart or inventory.view, and refuses anyone with neither', () async {
      const charting = 'e6000000-0000-4000-8000-0000000000e6';
      const viewing = 'e7000000-0000-4000-8000-0000000000e7';
      const routing = 'e8000000-0000-4000-8000-0000000000e8';
      server.permissions
        ..[charting] = {'encounters.chart'}
        ..[viewing] = {'inventory.view'}
        ..[routing] = {'routes.view', 'routes.manage'};
      // The bundle, or the refusal's status and code.
      Future<Object?> answerOf(String user) async {
        try {
          return await rawBundleOf(user);
        } on ApiException catch (e) {
          return (e.status, e.code);
        }
      }

      for (final m in [charting, viewing]) {
        expect(await answerOf(m), {
          'serverDate': dayOf(0),
          'outings': <Object?>[],
          'ownBagIds': <Object?>[],
          'bags': <Object?>[],
        });
      }
      await expectLater(
        bundleOf(routing),
        throwsA(isA<ApiException>().having((e) => e.status, 'status', 403).having((e) => e.code, 'code', 'forbidden')),
      );
    });

    // The API's twin holds it on a connection that bypasses row-level security.
    test('holds only the team’s own outings and the bags its caller owns there', () async {
      const me = 'e9000000-0000-4000-8000-0000000000e9';
      // The same person on another team, owning a bag there and on its run today.
      final theirPresets = givePlatformPresets(server, theirTeam);
      final theirBag = newBag(theirTeam, 'Demo: their owned bag');
      final theirItem = server.addPreset(theirTeam, 'item', itemBody(theirPresets, 'Demo: their socks'));
      server
        ..countLine(theirTeam, theirBag, theirItem, 4)
        ..setBagOwner(theirTeam, theirBag, me)
        ..addOuting(theirTeam, serviceDate: dayOf(0), members: [me], bags: [theirBag]);
      final myBag = newBag(team, 'Demo: my own bag');
      server.setBagOwner(team, myBag, me);

      expect(await rawBundleOf(me), {
        'serverDate': dayOf(0),
        'outings': <Object?>[],
        'ownBagIds': [myBag],
        'bags': [
          {'bagId': myBag, 'name': 'Demo: my own bag', 'state': 'active', 'items': <Object?>[]},
        ],
      });
    });
  });

  group('phase 6: a phone’s stock alerts (design 5.6, 7)', () {
    // Each case is named after its twin in services/api/test/inventory-alerts.test.ts, its portal part
    // left out: the test server does not serve the portal's surface.
    const lead = 'e1000000-0000-4000-8000-0000000000e1';
    const rider = 'e2000000-0000-4000-8000-0000000000e2';
    const desk = 'e3000000-0000-4000-8000-0000000000e3';
    const logistics = 'e4000000-0000-4000-8000-0000000000e4';
    const runner = 'e5000000-0000-4000-8000-0000000000e5';
    late Map<String, String> presets;
    late String bag;
    late String socks;
    late String gloves;
    late String outingId;
    late String visit;
    // Opened by the rider's dispense from the bag, on today's run.
    late FakeStockAlert bagAlert;
    // Opened after it by a dispense from team stock, by someone on no outing.
    late FakeStockAlert stockAlert;
    final earlier = now.subtract(const Duration(hours: 1));

    FakeStockAlert openAlert(String itemId, [String kind = 'negative']) =>
        server.stockAlerts.singleWhere((a) => a.itemId == itemId && a.kind == kind && a.closedAt == null);

    setUp(() async {
      for (final user in [alex, rider]) {
        await register(user);
      }
      // Logistics and the runner read patients too, so each may read the orders that opened these
      // alerts and reads each alert's minute; one they may not read is CO-19's case, below.
      server.permissions
        ..[desk] = {'inventory.view'}
        ..[logistics] = {'inventory.view', 'inventory.manage', 'patients.view'}
        ..[runner] = {'routes.view', 'inventory.view', 'inventory.manage', 'patients.view'};
      presets = givePlatformPresets(server, team);
      bag = server.addPreset(team, 'bag', {'name': 'Demo: alert bag', 'minimums': <Object?>[]});
      socks = server.addPreset(team, 'item', itemBody(presets, 'Demo: alert socks', {'unit': 'pair'}));
      gloves = server.addPreset(team, 'item', itemBody(presets, 'Demo: alert gloves'));
      outingId = server.addOuting(
        team,
        serviceDate: dayOf(0),
        lead: lead,
        members: [rider, lead, runner],
        bags: [bag],
        name: 'Demo: alert run',
      );
      visit = visitOf(
        server.seedPatient(preferredName: 'Demo Ash', team: team),
        at: earlier,
      );
      server.countLine(team, bag, socks, 1, at: earlier);
      expect(
        statusesOf(
          await push(rider, [
            change(entityOrder, 'create', orderOf(visit, socks, {'quantity': 3, 'locationId': bag})),
          ]),
        ),
        ['accepted'],
      );
      expect(statusesOf(await push(alex, [change(entityOrder, 'create', orderOf(visit, gloves))])), ['accepted']);
      bagAlert = openAlert(socks);
      stockAlert = openAlert(gloves);
      expect(stockAlert.openedAt.isAfter(bagAlert.openedAt), isTrue);
    });

    Future<StockAlerts> alertsOf(String user, [String teamId = team]) =>
        SineobexApi(server.transportFor(user, teamId)).listStockAlerts(surface: ListStockAlertsSurface.phone);

    /// Everything a phone decodes of an alert, a balance and an outing (the portal's) included.
    List<Object?> rowOf(StockAlert a) => [
      a.id,
      a.kind,
      a.since,
      a.day,
      a.hidden,
      a.location.id,
      a.location.kind,
      a.location.bagId,
      a.location.name,
      a.item.id,
      a.item.name,
      a.item.unit,
      a.balance,
      a.outing,
    ];
    List<Object?> shown(StockAlerts s) => [
      s.onRun,
      [for (final a in s.alerts) rowOf(a)],
    ];

    /// The UTC date an alert opened.
    String openedOn(FakeStockAlert a) => a.openedAt.toUtc().toIso8601String().substring(0, 10);

    /// Each alert as a phone is sent it: its bag, item, kind and since when, nothing more. Team stock's
    /// location is made when it is first read ([stockLocation]).
    List<Object?> onPhone(String which, [String? stockLocation]) => which == 'bag'
        ? [
            bagAlert.id,
            StockAlertKind.negative,
            bagAlert.openedAt,
            openedOn(bagAlert),
            false,
            bag,
            StockAlertLocationKind.bag,
            bag,
            'Demo: alert bag',
            socks,
            'Demo: alert socks',
            'pair',
            null,
            null,
          ]
        : [
            stockAlert.id,
            StockAlertKind.negative,
            stockAlert.openedAt,
            openedOn(stockAlert),
            false,
            stockLocation,
            StockAlertLocationKind.teamStock,
            null,
            null,
            gloves,
            'Demo: alert gloves',
            'each',
            null,
            null,
          ];

    Future<String> stockLocation() async =>
        (await alertsOf(logistics)).alerts.singleWhere((a) => a.id == stockAlert.id).location.id;

    /// Turns the team's bag minimums on or off, as a settings edit does.
    void minimumsOn(bool on) {
      final id = presets['settings.team']!;
      final head = server.presetsOf(team).heads[id]!;
      server.editPreset(team, id, {...head.versions[head.currentVersion]!, 'bagMinimumsOn': on});
    }

    test('lists them for inventory.manage with no balance or outing, the lead their run’s once it is over, and nobody else', () async {
      // Each is on the outing of the movement that opened it: the rider's on today's run, team
      // stock's on none.
      expect([bagAlert.outingId, stockAlert.outingId], [outingId, null]);
      final first = await alertsOf(logistics);
      expect([for (final a in first.alerts) a.id], [stockAlert.id, bagAlert.id]);
      final location = first.alerts.first.location.id;
      expect(location, isNot(bag));
      expect(shown(first), [
        false,
        [onPhone('stock', location), onPhone('bag')],
      ]);
      expect(await stockLocation(), location, reason: 'one location for team stock');
      final raw = await server.handle(
        logistics,
        team,
        'GET',
        '/v1/inventory/alerts',
        null,
        query: const {'surface': 'phone'},
      ) as Map<String, Object?>;
      expect([
        for (final a in (raw['alerts']! as List<Object?>).cast<Map<String, Object?>>()) a.keys.toList()..sort(),
      ], List.filled(2, ['day', 'hidden', 'id', 'item', 'kind', 'location', 'since']));
      // inventory.view alone tells the portal, not a phone.
      expect(shown(await alertsOf(desk)), [false, isEmpty]);
      // On the run, the lead and the rider are told nothing, and know only that they are on it.
      for (final m in [lead, rider]) {
        expect(shown(await alertsOf(m)), [true, isEmpty]);
      }
      server.endOuting(outingId, by: lead);
      // The lead is told their own run's alert, not team stock's; the rider nothing.
      expect(shown(await alertsOf(lead)), [
        false,
        [onPhone('bag')],
      ]);
      expect(shown(await alertsOf(rider)), [false, isEmpty]);
    });

    // The API's twin holds the portal's surface to the same rule.
    test('holds every alert from anyone on an outing under way, with the same answer whether or not one waits (BM-86, BM-87)', () async {
      const quietTeam = '7c3b2e4f-0d9f-4a8c-9e5d-3f4a5b6c7d8e';
      const out = 'e6000000-0000-4000-8000-0000000000e6';
      final held = [true, isEmpty];
      expect(shown(await alertsOf(runner)), held);
      // A rider who would be told nothing anyway gets the same answer, as does someone on a run of a
      // team with no alert open at all.
      expect(shown(await alertsOf(rider)), held);
      server
        ..permissions[out] = {'routes.view', 'inventory.view', 'inventory.manage'}
        ..addOuting(quietTeam, serviceDate: dayOf(0), members: [out]);
      expect(shown(await alertsOf(out, quietTeam)), held);
      server.endOuting(outingId, by: lead);
      expect(shown(await alertsOf(runner)), [
        false,
        [onPhone('stock', await stockLocation()), onPhone('bag')],
      ]);
    });

    test(
      'holds them through the outing’s window, 36 hours from its date’s UTC midnight, though no one ends it (TM-37)',
      () async {
        final next = dayOf(1);
        // The next morning the run is still under way.
        server.now = () => DateTime.parse('${next}T11:59:00.000Z');
        expect(shown(await alertsOf(lead)), [true, isEmpty]);
        // Past noon it is over, and its lead is told.
        server.now = () => DateTime.parse('${next}T12:01:00.000Z');
        expect(shown(await alertsOf(lead)), [
          false,
          [onPhone('bag')],
        ]);
      },
    );

    // The API's twin also reads the portal's surface, three kits given in either order, a count's and a
    // restock's alerts and a Program Admin; here the phone's: Logistics, who may not read the kit's
    // orders, reads both kits by their day after that day's alerts with a minute, team stock's first
    // though it opened first; the run's lead without patients.view_sensitive reads the bag's once the
    // run is over; and an inventory.manage holder who may read the orders reads every minute.
    test('an alert opened by a dispense the reader may not read is shown by its day only', () async {
      const keeper = 'e8000000-0000-4000-8000-0000000000e8';
      server.permissions
        ..[lead] = FakeSyncServer.healthcareStaff.difference({'patients.view_sensitive'})
        ..[keeper] = {'patients.view', 'patients.view_sensitive', 'encounters.chart', 'inventory.manage'};
      final kit = server.addPreset(
        team,
        'item',
        itemBody(presets, 'Demo: co19 safer use kit', {'sensitivity': 'sensitive'}),
      );
      server.countLine(team, bag, kit, 1, at: earlier);
      // Given from team stock by someone on no outing, then from the bag on the run.
      expect(statusesOf(await push(alex, [change(entityOrder, 'create', orderOf(visit, kit))])), ['accepted']);
      expect(
        statusesOf(
          await push(rider, [
            change(entityOrder, 'create', orderOf(visit, kit, {'quantity': 2, 'locationId': bag})),
          ]),
        ),
        ['accepted'],
      );
      FakeStockAlert kitAt(String? bagId) =>
          server.stockAlerts.singleWhere((a) => a.itemId == kit && a.bagId == bagId && a.closedAt == null);
      final stockKit = kitAt(null);
      final bagKit = kitAt(bag);
      expect([stockKit.kind, bagKit.kind], ['negative', 'negative']);
      expect([stockKit.outingId, bagKit.outingId], [null, outingId]);
      expect(stockKit.openedAt.isAfter(stockAlert.openedAt), isTrue);
      expect(bagKit.openedAt.isAfter(stockKit.openedAt), isTrue);
      final location = await stockLocation();
      List<Object?> kitRow(FakeStockAlert a, {required bool byDay}) => [
        a.id,
        StockAlertKind.negative,
        byDay ? null : a.openedAt,
        openedOn(a),
        byDay,
        a.bagId ?? location,
        a.bagId == null ? StockAlertLocationKind.teamStock : StockAlertLocationKind.bag,
        a.bagId,
        a.bagId == null ? null : 'Demo: alert bag',
        kit,
        'Demo: co19 safer use kit',
        'each',
        null,
        null,
      ];
      expect([openedOn(stockKit), openedOn(bagKit)], [openedOn(bagAlert), openedOn(bagAlert)]);
      expect(shown(await alertsOf(logistics)), [
        false,
        [onPhone('stock', location), onPhone('bag'), kitRow(stockKit, byDay: true), kitRow(bagKit, byDay: true)],
      ]);
      final raw = await server.handle(
        logistics,
        team,
        'GET',
        '/v1/inventory/alerts',
        null,
        query: const {'surface': 'phone'},
      ) as Map<String, Object?>;
      expect((raw['alerts']! as List<Object?>).last, containsPair('since', null));
      // Held from the lead while the run is under way, as every alert is.
      expect(shown(await alertsOf(lead)), [true, isEmpty]);
      server.endOuting(outingId, by: lead);
      // Then the run's alerts: the socks' with its minute, then the kit's by its day.
      expect(shown(await alertsOf(lead)), [
        false,
        [onPhone('bag'), kitRow(bagKit, byDay: true)],
      ]);
      // An inventory.manage holder who may read the orders reads every minute, newest first.
      expect(shown(await alertsOf(keeper)), [
        false,
        [kitRow(bagKit, byDay: false), kitRow(stockKit, byDay: false), onPhone('stock', location), onPhone('bag')],
      ]);
    });

    // The API's twin's one act is a restock from team stock, a portal route; here it is one dispense
    // that takes a kit's line below 0 and below its minimum at once.
    test('lists the alerts one act opened by ID, and not one whose line has come back', () async {
      minimumsOn(true);
      final wipes = server.addPreset(team, 'item', itemBody(presets, 'Demo: alert wipes'));
      final kit = server.addPreset(team, 'bag', {
        'name': 'Demo: minimum kit',
        'minimums': [
          {'itemId': wipes, 'min': 5},
        ],
      });
      server.countLine(team, kit, wipes, 6, at: earlier);
      expect(
        statusesOf(
          await push(alex, [
            change(entityOrder, 'create', orderOf(visit, wipes, {'quantity': 7, 'locationId': kit})),
          ]),
        ),
        ['accepted'],
      );
      final below = openAlert(wipes, 'below_minimum');
      final negative = openAlert(wipes);
      expect(below.openedAt, negative.openedAt);
      // The bag's socks come back above 0.
      server.countLine(team, bag, socks, 4);
      expect(
        [for (final a in (await alertsOf(logistics)).alerts) a.id],
        [
          ...[below.id, negative.id]..sort(),
          stockAlert.id,
        ],
      );
    });

    test(
      'hides a below-minimum alert while its minimum does not hold: minimums off, or the bag’s minimum lowered',
      () async {
        minimumsOn(true);
        final wipes = server.addPreset(team, 'item', itemBody(presets, 'Demo: alert wipes'));
        Map<String, Object?> kitAt(int min) => {
          'name': 'Demo: minimum kit',
          'minimums': [
            {'itemId': wipes, 'min': min},
          ],
        };
        final kit = server.addPreset(team, 'bag', kitAt(5));
        server.countLine(team, kit, wipes, 6, at: earlier);
        expect(
          statusesOf(
            await push(alex, [
              change(entityOrder, 'create', orderOf(visit, wipes, {'quantity': 2, 'locationId': kit})),
            ]),
          ),
          ['accepted'],
        );
        final low = openAlert(wipes, 'below_minimum');
        Future<List<String>> shownIds() async => [for (final a in (await alertsOf(logistics)).alerts) a.id];
        expect(await shownIds(), contains(low.id));
        minimumsOn(false);
        expect(await shownIds(), isNot(contains(low.id)));
        minimumsOn(true);
        expect(await shownIds(), contains(low.id));
        server.editPreset(team, kit, kitAt(4));
        expect(await shownIds(), isNot(contains(low.id)));
        server.editPreset(team, kit, kitAt(5));
        expect(await shownIds(), contains(low.id));
      },
    );

    // The API's twin also reads the portal's key, whose refusal it logs; the test server serves no
    // portal surface.
    test('a phone’s list is any member’s, and another surface, or none, is 422 whoever asks', () async {
      const nobody = 'e7000000-0000-4000-8000-0000000000e7';
      server.permissions[nobody] = {};
      final audited = server.serverAudit.length;
      expect(shown(await alertsOf(nobody)), [false, isEmpty]);
      // The surface is read before the team is: refused even to someone the team no longer has.
      server.removedFromTeam.add('$nobody/$team');
      for (final query in [
        {'surface': 'desk'},
        <String, String>{},
      ]) {
        for (final user in [logistics, nobody]) {
          await expectLater(
            server.handle(user, team, 'GET', '/v1/inventory/alerts', null, query: query),
            throwsA(
              isA<ApiException>().having((e) => e.status, 'status', 422).having((e) => e.details?['fields'], 'fields', [
                {'path': 'surface', 'problem': 'invalid_value'},
              ]),
            ),
          );
        }
      }
      await expectLater(
        server.handle(logistics, team, 'GET', '/v1/inventory/alerts', null, query: const {'surface': 'portal'}),
        throwsA(isA<ApiException>().having((e) => e.status, 'status', 404)),
      );
      // Names no patient, so it logs nothing.
      expect(server.serverAudit, hasLength(audited));
    });

    // The API's twin holds it on a connection that bypasses row-level security.
    test('lists only the team’s own alerts, and onRun only for the team’s own outings', () async {
      const me = 'e8000000-0000-4000-8000-0000000000e8';
      // patients.view too, so they read the orders that opened their own team's alerts, and each one's
      // minute.
      server.permissions[me] = {'routes.view', 'inventory.view', 'inventory.manage', 'patients.view'};
      // The same person on another team, out on its run today, which an alert of its bag opened on.
      final theirPresets = givePlatformPresets(server, theirTeam);
      final theirBag = server.addPreset(theirTeam, 'bag', {'name': 'Demo: their alert bag', 'minimums': <Object?>[]});
      final theirItem = server.addPreset(theirTeam, 'item', itemBody(theirPresets, 'Demo: their alert socks'));
      final theirRun = server.addOuting(theirTeam, serviceDate: dayOf(0), members: [me], bags: [theirBag]);
      server.stockAlerts.add(
        FakeStockAlert(
          id: newId(),
          teamId: theirTeam,
          bagId: theirBag,
          itemId: theirItem,
          kind: 'negative',
          openedAt: earlier,
          openedByMovement: newId(),
          openedBy: me,
          outingId: theirRun,
        ),
      );
      // There, they are on its run.
      expect(shown(await alertsOf(me, theirTeam)), [true, isEmpty]);
      expect(shown(await alertsOf(me)), [
        false,
        [onPhone('stock', await stockLocation()), onPhone('bag')],
      ]);
    });
  });

  group('phase 6: the chart’s alerts and lab orders (design 5.5, 6.4, 7)', () {
    // Each case is named after its twin in services/api/test/chart-alerts.test.ts. Not here: its New
    // test result case, which reads the cached chart's recentVisits, scripted for the phone's tests;
    // and its refusal when a lab order's view cannot be logged, as the test server's log never refuses.
    const endReason = 'Demo: moved indoors';
    const voidReason = 'Demo: given from the wrong bag';
    const bo = 'b0000000-0000-4000-8000-00000000000b';
    const rae = 'aae00000-0000-4000-8000-000000000aae';
    const dee = 'dee00000-0000-4000-8000-000000000dee';
    const billing = 'b1110000-0000-4000-8000-000000000b11';
    const billingKeys = {'patients.view', 'billing.view_codes', 'inventory.view', 'exports.billing', 'exports.grant'};
    late Map<String, String> presets;
    late String ash;
    late String twin;
    late String cy;
    late String eve;
    late String gauzeLine;
    final alerts = <String, String>{};
    final labs = <String, String>{};

    DateTime at(num hoursAgo) =>
        now.subtract(Duration(microseconds: (hoursAgo * Duration.microsecondsPerHour).round()));
    String lab(String by, String visit, String item, String? result, DateTime when) =>
        server.seed(entityOrder, orderOf(visit, presets[item]!, {'labResult': result}), by: by, at: when, team: team);
    String alert(String by, String patientId, String kind, num hoursAgo, {bool sensitive = false}) => server.seed(
      entityPatientAlert,
      {'patientId': patientId, 'kind': kind, 'text': 'Demo: a $kind alert', 'sensitive': sensitive},
      by: by,
      at: at(hoursAgo),
      team: team,
    );

    setUp(() async {
      await register(alex);
      presets = givePlatformPresets(server, team);
      server.permissions
        ..[dee] = {'patients.view', 'encounters.chart'}
        ..[billing] = billingKeys;
      server.credentials[billing] = 'none';
      alerts.clear();
      labs.clear();
      String patient(String name) => server.seedPatient(preferredName: name, team: team);
      ash = patient('Demo Ash');
      twin = patient('Demo Ash Twin');
      cy = patient('Demo Cy');
      eve = patient('Demo Eve');

      // The twin's record, made before the merge, is on ash's chart after it.
      final twinVisit = visitOf(twin, by: bo, at: at(30));
      labs['twin'] = lab(bo, twinVisit, 'item.glucose_test', '98', at(29));
      alerts['twin'] = alert(bo, twin, 'safety', 7);
      server.merge(twin, ash);

      // Ash's alerts: active, ended and one marked sensitive.
      alerts['safety'] = alert(alex, ash, 'safety', 10);
      alerts['clinical'] = alert(alex, ash, 'clinical', 9);
      alerts['marked'] = alert(alex, ash, 'other', 8, sensitive: true);
      final ending = change(
        entityPatientAlert,
        'set',
        {'reason': endReason},
        recordId: alerts['clinical'],
        field: 'ended',
      );
      expect(statusesOf(await push(alex, [ending])), ['accepted']);

      // Ash's orders, about the 7 days' edges: one 168 hours old, one a millisecond younger.
      final old = visitOf(ash, at: at(200));
      labs['tooOld'] = lab(alex, old, 'item.glucose_test', '120', at(199.5));
      final edge = visitOf(ash, at: at(169));
      labs['edgeOut'] = lab(alex, edge, 'item.glucose_test', '121', at(newResultHours));
      labs['edgeIn'] = lab(
        alex,
        edge,
        'item.glucose_test',
        '122',
        at(newResultHours).add(const Duration(milliseconds: 1)),
      );
      final v3 = visitOf(ash, at: at(72));
      gauzeLine = lab(alex, v3, 'item.gauze', null, at(71.5));
      labs['voided'] = lab(alex, v3, 'item.glucose_test', '123', at(71));
      final v2 = visitOf(ash, at: at(48));
      labs['sensitive'] = lab(alex, v2, 'item.pregnancy_test', 'Negative', at(47));
      final v1 = visitOf(ash, at: at(24));
      // A phone whose clock ran two hours ahead, received later still, as the database clock that
      // dates the API's receipts runs past its harness's: its time stands, after now.
      server.now = () => at(-3);
      labs['ahead'] = lab(alex, v1, 'item.glucose_test', '124', at(-2));
      server.now = () => now;
      expect(DateTime.parse(server.records[labs['ahead']]!.attributes['orderedAt']! as String), at(-2));
      expect(statusesOf(await push(alex, [voiding(labs['voided']!, voidReason)])), ['accepted']);

      // Cy: a sensitive item's result alone, and Rae's sensitive alert.
      final cyVisit = visitOf(cy, at: at(20));
      labs['cy'] = lab(alex, cyVisit, 'item.pregnancy_test', 'Positive', at(19));
      alerts['rae'] = alert(rae, cy, 'clinical', 6, sensitive: true);
    });

    SineobexApi as(String user) => SineobexApi(server.transportFor(user, team));
    Future<PatientChart> chartAs(String user, String patientId) => as(user).getPatient(patientId: patientId);
    Future<PatientChart> cachedAs(String user, String patientId) async => (await as(user).fetchCharts(
      body: FetchCharts(patientIds: [patientId], reason: FetchChartsReason.opened),
    )).charts.single;
    Future<List<RecordSnapshot>> syncedAs(String user, RecordEntity entity, List<String> ids) async =>
        (await as(user).fetchRecords(
          body: FetchRecords(
            records: [for (final id in ids) RecordRef(entity: entity, id: id)],
          ),
        )).records;
    List<String> idsOf(List<RecordSnapshot>? records) => [for (final r in records ?? const <RecordSnapshot>[]) r.id];
    List<Object?> jsonOf(List<RecordSnapshot>? records) => [
      for (final r in records ?? const <RecordSnapshot>[]) r.toJson(),
    ];

    test(
      'carries the group’s alerts, active and ended, oldest first, as records with their versions, alike on the chart '
      'and in the phone’s cache',
      () async {
        final chart = await chartAs(alex, ash);
        final expected = [alerts['safety']!, alerts['clinical']!, alerts['marked']!, alerts['twin']!];
        expect(idsOf(chart.alerts), expected);
        // Whole, as the records read sends each, so the phone imports it as a record and can end it.
        final synced = await syncedAs(alex, RecordEntity.patientAlert, expected);
        expect(jsonOf(chart.alerts), [for (final id in expected) synced.singleWhere((s) => s.id == id).toJson()]);
        final ended = chart.alerts!.singleWhere((a) => a.id == alerts['clinical']);
        expect(
          [ended.status, ended.fields['ended']!.value],
          [
            'ended',
            {'reason': endReason},
          ],
        );
        // The phone's cache, and the twin's ID, answer the group's alerts alike.
        expect(jsonOf((await cachedAs(alex, ash)).alerts), jsonOf(chart.alerts));
        expect(jsonOf((await chartAs(alex, twin)).alerts), jsonOf(chart.alerts));
        expect(jsonOf((await cachedAs(alex, twin)).alerts), jsonOf(chart.alerts));
        // A chart with none sends an empty list, so a phone lets go of the alerts it held.
        expect((await chartAs(alex, eve)).alerts, isEmpty);
        expect((await cachedAs(alex, eve)).alerts, isEmpty);
      },
    );

    test(
      'leaves out an alert marked sensitive for a reader without the sensitive projection, and keeps it for its author',
      () async {
        final unmarked = [alerts['safety'], alerts['clinical'], alerts['twin']];
        expect(idsOf((await chartAs(dee, ash)).alerts), unmarked);
        expect(idsOf((await cachedAs(dee, ash)).alerts), unmarked);
        expect(idsOf((await chartAs(billing, ash)).alerts), unmarked);
        // The sensitive projection reads it, whoever wrote it.
        expect(idsOf((await chartAs(bo, ash)).alerts), contains(alerts['marked']));
        // Rae wrote one, then lost the projection: theirs stays theirs to read, and no one else's shows.
        server.permissions[rae] = billingKeys;
        expect(idsOf((await chartAs(rae, cy)).alerts), [alerts['rae']]);
        expect(idsOf((await chartAs(rae, ash)).alerts), unmarked);
        expect(idsOf((await chartAs(billing, cy)).alerts), isEmpty);
        expect(idsOf((await chartAs(bo, cy)).alerts), [alerts['rae']]);
      },
    );

    test('carries the group’s lab orders of the last 7 days the reader may read, voided ones too, oldest first, and no '
        'other order', () async {
      final chart = await chartAs(alex, ash);
      final expected = [labs['edgeIn']!, labs['voided']!, labs['sensitive']!, labs['twin']!, labs['ahead']!];
      expect(idsOf(chart.labOrders), expected);
      expect(idsOf(chart.labOrders), isNot(contains(gauzeLine)));
      // Whole, as the records read sends each.
      final synced = await syncedAs(alex, RecordEntity.encounterOrder, expected);
      expect(jsonOf(chart.labOrders), [for (final id in expected) synced.singleWhere((s) => s.id == id).toJson()]);
      expect(chart.labOrders!.singleWhere((o) => o.id == labs['voided']).fields['voided']!.value, {
        'reason': voidReason,
      });
      expect(jsonOf((await cachedAs(alex, ash)).labOrders), jsonOf(chart.labOrders));
      expect(jsonOf((await chartAs(alex, twin)).labOrders), jsonOf(chart.labOrders));

      // Without the sensitive key, the pregnancy test is left out, and a void's reason with it.
      final unmarked = [
        for (final id in expected)
          if (id != labs['sensitive']) id,
      ];
      for (final reader in [dee, billing]) {
        final theirs = await chartAs(reader, ash);
        expect(idsOf(theirs.labOrders), unmarked);
        expect(
          theirs.labOrders!.singleWhere((o) => o.id == labs['voided']).fields['voided']!.value,
          <String, Object?>{},
        );
        expect(jsonEncode(theirs.toJson()), isNot(contains(voidReason)));
        expect(jsonOf((await cachedAs(reader, ash)).labOrders), jsonOf(theirs.labOrders));
      }
      final dees = await syncedAs(dee, RecordEntity.encounterOrder, unmarked);
      expect(jsonOf((await chartAs(dee, ash)).labOrders), [
        for (final id in unmarked) dees.singleWhere((s) => s.id == id).toJson(),
      ]);
      expect((await chartAs(alex, eve)).labOrders, isEmpty);
    });

    test('logs each lab order sent as a view of its own patient, and none it leaves out', () async {
      List<Map<String, Object?>> orderViewsAfter(int mark) => [
        for (final e in server.serverAudit.skip(mark))
          if (e['action'] == 'patient.viewed' && e['entity'] == entityOrder) e,
      ];
      final phone = server.serverAudit.length;
      final chart = await chartAs(dee, ash);
      final views = orderViewsAfter(phone);
      expect(idsOf(chart.labOrders), [labs['edgeIn'], labs['voided'], labs['twin'], labs['ahead']]);
      expect([for (final v in views) v['entityId']], idsOf(chart.labOrders));
      for (final v in views) {
        expect(v['userId'], dee);
        expect(v['patientId'], v['entityId'] == labs['twin'] ? twin : ash);
        // The phone reads a chart, so its source is the phone (the API's twin reads it on the portal).
        expect(v['details'], {'source': 'phone'});
      }
      final cache = server.serverAudit.length;
      final cached = await cachedAs(dee, ash);
      final cacheViews = orderViewsAfter(cache);
      // The test server's cached chart carries no recent visits, so these are its lab orders' alone.
      expect([for (final v in cacheViews) v['entityId']], idsOf(cached.labOrders));
      for (final v in cacheViews) {
        expect(
          [v['userId'], v['details']],
          [
            dee,
            {'source': 'cache'},
          ],
        );
      }
      // Nothing of what dee may not read: the pregnancy test, the old results and the gauze line.
      final named = [
        for (final v in [...views, ...cacheViews]) v['entityId'],
      ];
      for (final id in [labs['sensitive'], labs['tooOld'], labs['edgeOut'], gauzeLine]) {
        expect(named, isNot(contains(id)));
      }
    });

    // The API's twin holds it on a connection that bypasses row-level security; here the rows another
    // team holds of the group's patients stand for theirs, as the server never reads them.
    test('reads only the team’s own alerts and lab orders', () async {
      server.records[alerts['safety']]!.teamId = theirTeam;
      server.records[labs['edgeIn']]!.teamId = theirTeam;
      for (final chart in [await chartAs(alex, ash), await cachedAs(alex, ash)]) {
        expect(idsOf(chart.alerts), [alerts['clinical'], alerts['marked'], alerts['twin']]);
        expect(idsOf(chart.labOrders), [labs['voided'], labs['sensitive'], labs['twin'], labs['ahead']]);
      }
    });
  });
}

extension on FetchCharts {
  FetchCharts copyWithIds(List<String> ids) => FetchCharts(patientIds: ids, reason: reason);
}

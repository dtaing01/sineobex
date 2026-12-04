// Review probe (not for commit): from a phone, an order and its void, and a patient alert and its end,
// against the real API; then each read back through the API by its author, by another clinician and
// by a Program Admin. Run by a copy of tools/live-sync.sh under the lock. Demo data only.
import 'dart:io';
import 'dart:math';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:sineobex_field/api/generated/api.dart';
import 'package:sineobex_field/api/transport.dart';
import 'package:sineobex_field/auth/auth_provider.dart';
import 'package:sineobex_field/patients/consent_script.dart';
import 'package:sineobex_field/patients/patient_providers.dart';
import 'package:sineobex_field/patients/patient_repository.dart';
import 'package:sineobex_field/sync/entities.dart';
import 'package:sineobex_field/sync/sync_controller.dart';
import 'package:sineobex_field/sync/sync_engine.dart';

import '../test/sync/phone_harness.dart';

// ignore: avoid_print
void say(Object o) => print('PROBE $o');

void main() {
  final apiUrl = Platform.environment['SINEOBEX_LIVE_API'];
  final idpUrl = Platform.environment['SINEOBEX_LIVE_IDP'];
  if (apiUrl == null || idpUrl == null) {
    test('the live API is configured', () => fail('set SINEOBEX_LIVE_API and SINEOBEX_LIVE_IDP'));
    return;
  }
  const team = '0d3e6f00-0000-4000-8000-000000000001';
  final client = http.Client();
  final run = Random().nextInt(1 << 30).toRadixString(36);
  final phones = <TestPhone>[];
  tearDownAll(() {
    for (final p in phones) {
      p.close();
    }
    client.close();
  });

  Future<(TestPhone, PatientServices, SineobexApi)> phone(String email) async {
    final auth = DevAuthProvider(url: Uri.parse(idpUrl), client: client);
    final challenge = await auth.signIn(email, 'sineobex-demo') as MfaChallenge;
    final tokens = await auth.verifyMfa(challenge.tokens, challenge.factorId, '000000');
    final transport = HttpTransport(
      baseUrl: Uri.parse(apiUrl),
      client: client,
      accessToken: () => tokens.accessToken,
      teamId: () => team,
    );
    final api = SineobexApi(transport);
    final me = await api.getMe();
    final p = TestPhone(userId: me.user.id, teamId: team, transport: () => transport, realTime: DateTime.now);
    phones.add(p);
    final permissions = [
      for (final t in me.teams)
        if (t.teamId == team) ...t.permissions.map((x) => x.wire),
    ];
    final services = PatientServices(
      OpenTeam(
        userId: p.userId,
        teamId: team,
        store: p.store,
        api: p.engine.api,
        clock: p.clock,
        permissions: permissions,
      ),
      idLinkBaseUrl: me.idLinkBaseUrl,
      copy: (_) async => true,
    );
    p.engine.refreshers.addAll(services.refreshers);
    return (p, services, api);
  }

  test('an order and its void, an alert and its end: confirmed by hash, read back through the API', () async {
    final (p, services, api) = await phone('clinician@example.com');
    final (_, _, residentApi) = await phone('resident@example.com');
    final (_, _, adminApi) = await phone('admin@example.com');
    await p.engine.syncAll(force: true);
    final patient = services.patients
        .createPatient(Intake(consent: const ConsentAnswer.given(), preferredName: 'Demo Probe$run'))
        .patientId;
    await p.engine.syncAll(force: true);
    expect(p.store.outbox(), isEmpty);

    final pulled = await api.pullPresets();
    final item = pulled.presets.firstWhere((x) => x.kind.wire == 'item' && x.body['name'] == 'Demo: Rain poncho');
    final bag = pulled.presets.firstWhere((x) => x.kind.wire == 'bag' && x.body['name'] == 'Demo: Outreach backpack');
    say('item version ${item.version}, bag version ${bag.version}');

    final visit = p.store.createEncounter(kind: 'non_medical', patientId: patient, location: {'lat': 42.33, 'lng': -83.05});
    Map<String, Object?> line(int qty) => {
      'encounterId': visit,
      'itemId': item.id,
      'itemVersion': item.version,
      'quantity': qty,
      'locationId': bag.id,
      'outingId': null,
      'source': 'manual',
      'bundleId': null,
      'bundleVersion': null,
      'mapId': null,
      'noteId': null,
      'labResult': '',
      'lot': null,
      'expiry': null,
      'allergyOverride': null,
    };
    // One push: a visit, an order and its void, an order kept, an alert and its end, a marked alert.
    final voided = p.store.createRecord(entityOrder, line(2));
    p.store.setField(voided, 'voided', const {'reason': 'Demo: given to the wrong person'});
    final kept = p.store.createRecord(entityOrder, line(1));
    final ended = p.store.createRecord(entityPatientAlert, {
      'patientId': patient,
      'kind': 'safety',
      'text': 'Demo: dog on site',
      'sensitive': false,
    });
    p.store.setField(ended, 'ended', const {'reason': 'Demo: no longer true'});
    final marked = p.store.createRecord(entityPatientAlert, {
      'patientId': patient,
      'kind': 'clinical',
      'text': 'Demo: a marked alert',
      'sensitive': true,
    });
    final queued = p.store.outbox();
    say('queued ${queued.map((e) => '${e.entity}/${e.op}${e.field == null ? '' : '.${e.field}'}').toList()}');
    say('statusAfter on the phone: voided=${p.store.record(voided)?.status} ended=${p.store.record(ended)?.status}');
    final done = await p.engine.syncAll(force: true);
    say('sync: $done ${done is SyncDone ? 'confirmed=${done.confirmed}' : ''}');
    final left = p.store.outbox();
    say('outbox after: ${left.map((e) => '${e.entity}/${e.op} ${e.state} ${e.reason} ${e.details}').toList()}');
    expect(left, isEmpty);

    // A second push: void the kept order now, on its own.
    p.store.setField(kept, 'voided', const {'reason': 'Demo: returned to the bag'});
    final done2 = await p.engine.syncAll(force: true);
    say('second sync: $done2 ${done2 is SyncDone ? 'confirmed=${done2.confirmed}' : ''}');
    expect(p.store.outbox(), isEmpty);

    final refs = [
      RecordRef(entity: RecordEntity.fromJson(entityOrder), id: voided),
      RecordRef(entity: RecordEntity.fromJson(entityOrder), id: kept),
      RecordRef(entity: RecordEntity.fromJson(entityPatientAlert), id: ended),
      RecordRef(entity: RecordEntity.fromJson(entityPatientAlert), id: marked),
    ];
    String name(String id) => id == voided
        ? 'order1'
        : id == kept
        ? 'order2'
        : id == ended
        ? 'alert1'
        : id == marked
        ? 'alert2(marked)'
        : '?';
    for (final (who, reader) in [('author', api), ('resident', residentApi), ('admin', adminApi)]) {
      final res = await reader.fetchRecords(body: FetchRecords(records: refs));
      for (final r in res.records) {
        final f = {for (final MapEntry(:key, :value) in r.fields.entries) key: '${value.value}@v${value.version}'};
        final a = r.attributes;
        say(
          '$who reads ${name(r.id)}: status=${r.status} version=${r.version} fields=$f '
          'created<=updated=${!r.createdAt.isAfter(r.updatedAt)} '
          '${r.entity.wire == entityOrder ? 'flags=${a['flags']} labResult=${a['labResult']} quantity=${a['quantity']} clockVerified=${a['clockVerified']} orderedAt<=createdAt=${!DateTime.parse(a['orderedAt']! as String).isAfter(r.createdAt)}' : 'kind=${a['kind']} sensitive=${a['sensitive']} clockVerified=${a['clockVerified']}'}',
        );
      }
      say('$who missing: ${res.missing.map((m) => name(m.id)).toList()}');
    }

    // The phone's own copy, opened from the server.
    for (final (entity, id) in [(entityOrder, voided), (entityOrder, kept), (entityPatientAlert, ended)]) {
      final opened = await p.engine.openServerRecord(entity, id);
      final rec = p.store.record(id);
      say('phone opens ${name(id)}: $opened status=${rec?.status} fields=${rec?.fields.map((k, v) => MapEntry(k, '${v.value}@sv${v.serverVersion}'))}');
    }
    say('ids: order1=$voided order2=$kept alert1=$ended alert2=$marked visit=$visit');
  });
}

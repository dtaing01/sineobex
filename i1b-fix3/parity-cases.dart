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
          })
          as Map<String, Object?>,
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
  Map<String, Object?> under(Map<String, Object?> c, Object? value) => {...c, 'value': value, 'valueHash': valueHash(value)};

  // services/api/test/sync.test.ts holds the same case (review finding F1). A change taken at push,
  // whose answer never reached the phone before its person was removed, was held again by the
  // hand-over: its accept answers already_applied (review finding N-1), so the one decision left was a
  // reject, which told its sender a change the chart holds wasn't applied. The hand-over answers it
  // recorded now, under its receipt's hash, and holds nothing; another value under its ID, and a
  // change whose push was refused, are held as before. Not mirrored: the cap and the
  // `sync.quarantined` event, which the test server keeps none of.
  test('a hand-over of a change the chart already holds as sent is answered recorded and holds nothing', () async {
    final keys = await registerSigned(alex, 'dev-alex');
    final second = await registerSigned(alex, 'dev-alex-2');
    final presets = givePlatformPresets(server, team);
    Future<void> taken(Map<String, Object?> c) async =>
        expect([for (final r in results(await push(alex, 'dev-alex', [c]))) r['status']], ['accepted'], reason: '$c');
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
          under(completed, {...complete, 'contentHash': hashOf({'care.plan': 'Demo: another plan'})}),
        ]);
      }
    }
    // Refused at push, its answer lost as well: held as before.
    final refused = change(entityNote, 'create', {
      'encounterId': uuid(),
      'noteTypeKey': testNote.key,
      'noteTypeVersion': testNote.version,
    });
    expect([for (final r in results(await push(alex, 'dev-alex', [refused]))) r['status']], ['rejected']);
    held.add(refused);
    server.removedUsers.add(alex);
    final [reviews, notices] = [server.reviews.length, server.notices.length];

    expect(await handOver(alex, 'dev-alex', keys, [...asSent, ...held]), [
      for (final c in asSent) {'changeId': c['changeId'], 'status': 'recorded', 'hash': c['valueHash']},
      for (final c in held) {'changeId': c['changeId'], 'status': 'quarantined', 'hash': c['valueHash']},
    ]);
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
  // value than it was taken with (PL-36's fault; under that value the hand-over answers it recorded,
  // review finding F1): the decide route answers its accept 409 already_applied, writes nothing and
  // leaves it held (review.ts decideQuarantine, PL-36's marker). acceptHeld opened a review against
  // the change's own write and put that value's hash on its receipt. Its reject tells its sender what
  // a reject tells of the value they sent, which wasn't applied.
  test(
    'a change handed over under another value than the chart holds: an accept answers already_applied and '
    'writes nothing, and an order’s reject tells its sender it wasn’t applied',
    () async {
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
        [for (final r in results(await push(alex, 'dev-alex', [area, ordered]))) r['status']],
        ['accepted', 'accepted'],
      );
      List<Object?> charted() {
        final f = server.records[patient]!.fields['usualArea']!;
        return [f.value, f.version, f.changeId, jsonEncode(server.records[ordered['recordId']]!.attributes)];
      }

      final before = charted();
      server.removedUsers.add(alex);

      // The phone never heard, and hands each over under another value, as a fault would.
      final others = [under(area, 'Demo: south lot'), under(ordered, {...order, 'quantity': 2})];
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
      for (final c in others) {
        final id = c['changeId']! as String;
        expect(() => server.acceptHeld(id, by: admin), applied);
        // Still held, and not decided; its receipt is the push's.
        expect([server.quarantine.containsKey(id), server.rejectedHeld.contains(id)], [true, false], reason: id);
        expect(server.receipts[id]!.hash, isNot(c['valueHash']), reason: id);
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
    },
  );


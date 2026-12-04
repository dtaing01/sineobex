import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/alerts/banners.dart';

/// The server's services/api/src/alerts/banners.ts answers the same vectors: the phone draws a
/// chart's banners, and leaves out the alerts a reader may not see, as the portal does. This reader
/// holds no answer of its own: it calls each function with a case's input and writes the answer back
/// in the vector's own shape.
void main() {
  const implementation = 'apps/mobile/lib/alerts/banners.dart';
  final vectors = jsonDecode(
    File('../../packages/contract/test-vectors/chart-banners.json').readAsStringSync(),
  ) as Map<String, Object?>;
  final answeredBy = (vectors['answeredBy']! as Map<String, Object?>).map(
    (rule, files) => MapEntry(rule, (files! as List<Object?>).cast<String>()),
  );
  final cases = (vectors['cases']! as Map<String, Object?>).map(
    (rule, list) => MapEntry(rule, (list! as List<Object?>).cast<Map<String, Object?>>()),
  );

  Map<String, Object?> fields(Object? input) => input! as Map<String, Object?>;
  List<Map<String, Object?>> rows(Object? wire) => (wire! as List<Object?>).map(fields).toList();
  DateTime instant(Object? wire) => DateTime.parse(wire! as String);
  // The phone holds an alert's status as whether it is active.
  bool active(Object? status) => switch (status) {
    'active' => true,
    'ended' => false,
    _ => throw ArgumentError.value(status, 'status'),
  };

  final rules = <String, Object? Function(Object? input)>{
    'chartBanners': (input) {
      final i = fields(input);
      final banners = chartBanners(
        alerts: [
          for (final a in rows(i['alerts']))
            (
              id: a['id']! as String,
              kind: PatientAlertKind.values.byName(a['kind']! as String),
              active: active(a['status']),
              recordedAt: instant(a['recordedAt']),
            ),
        ],
        labOrders: [
          for (final o in rows(i['labOrders'])) (orderedAt: instant(o['orderedAt']), voided: o['voided']! as bool),
        ],
        now: instant(i['now']),
      );
      return [
        for (final b in banners) {'key': b.key.code, 'tone': b.key.tone.name, 'alertId': ?b.alertId},
      ];
    },
    'patientAlertShown': (input) {
      final i = fields(input);
      return patientAlertShown(
        isAuthor: i['isAuthor']! as bool,
        sensitiveProjection: i['sensitiveProjection']! as bool,
        sensitive: i['sensitive']! as bool,
      );
    },
  };

  test('answers exactly the functions the vectors give this file', () {
    expect(answeredBy.keys, unorderedEquals(cases.keys));
    expect(
      rules.keys,
      unorderedEquals([
        for (final MapEntry(:key, :value) in answeredBy.entries)
          if (value.contains(implementation)) key,
      ]),
    );
  });

  test('shows every banner', () {
    expect(
      {
        for (final c in cases['chartBanners']!)
          for (final b in c['expected']! as List<Object?>) fields(b)['key'],
      },
      {for (final k in BannerKey.values) k.code},
    );
  });

  for (final MapEntry(key: rule, value: call) in rules.entries) {
    test('$rule gives every answer the shared vectors give', () {
      final list = cases[rule]!;
      expect(list, hasLength(greaterThan(5)));
      for (final c in list) {
        expect(call(c['input']), c['expected'], reason: '$rule: ${c['name']}');
      }
    });
  }
}

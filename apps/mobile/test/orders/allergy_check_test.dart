import 'dart:convert';
import 'dart:io';

import 'package:crypto/crypto.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/orders/allergy_check.dart';

/// The server's services/api/src/orders/allergy-check.ts answers the same vectors: an order this
/// phone places with no stop is one the server's re-check finds clear. This reader holds no answer of
/// its own: it calls each function with a case's input and writes the answer back in the vector's own
/// shape.
void main() {
  const implementation = 'apps/mobile/lib/orders/allergy_check.dart';
  final vectors = jsonDecode(
    File('../../packages/contract/test-vectors/allergy-check.json').readAsStringSync(),
  ) as Map<String, Object?>;
  final answeredBy = (vectors['answeredBy']! as Map<String, Object?>).map(
    (rule, files) => MapEntry(rule, (files! as List<Object?>).cast<String>()),
  );
  final cases = (vectors['cases']! as Map<String, Object?>).map(
    (rule, list) => MapEntry(rule, (list! as List<Object?>).cast<Map<String, Object?>>()),
  );

  Map<String, Object?> fields(Object? input) => input! as Map<String, Object?>;
  List<String> strings(Object? wire) => (wire! as List<Object?>).cast<String>();
  // The phone holds an allergy's status as whether it is active (AllergyView.active).
  bool active(Object? status) => switch (status) {
    'active' => true,
    'entered_in_error' => false,
    _ => throw ArgumentError.value(status, 'status'),
  };

  final rules = <String, Object? Function(Object? input)>{
    'allergyMatches': (input) {
      final i = fields(input);
      return allergyMatches(
        itemName: i['itemName']! as String,
        allergenTerms: strings(i['allergenTerms']),
        allergies: [
          for (final a in (i['allergies']! as List<Object?>).map(fields))
            (id: a['id']! as String, substance: a['substance']! as String, active: active(a['status'])),
        ],
      );
    },
    'allergyOutcome': (input) {
      final i = fields(input);
      return allergyOutcome(matches: strings(i['matches']), overrideIds: strings(i['overrideIds'])).name;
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

  test('gives each outcome allergyOutcome can give', () {
    expect({for (final c in cases['allergyOutcome']!) c['expected']}, {for (final o in AllergyOutcome.values) o.name});
  });

  // The server's reader computes the same lines and compares them with the same digest, so a Dart
  // whose Unicode tables read a code point otherwise than Node's fails here or there (I1a's
  // verification, question 3).
  test('reads every code point as the vectors\' digest says, as the server does', () {
    final digest = (vectors['readings']! as Map<String, Object?>)['digest']! as String;
    final lines = StringBuffer();
    for (var point = 0; point <= 0x10ffff; point++) {
      final text = 'a${String.fromCharCode(point)}b';
      lines.write('${point.toRadixString(16)}\t${asWritten(text) ?? ''}\t${asWrittenJoined(text) ?? ''}\n');
    }
    final all = lines.toString();
    final out = Platform.environment['ALLERGY_READINGS_OUT'];
    if (out != null) File(out).writeAsStringSync(all);
    expect(
      sha256.convert(utf8.encode(all)).toString(),
      digest,
      reason:
          'This Dart reads a code point otherwise than the digest in the vectors, as a new Unicode version '
          'does. Write each side\'s lines (ALLERGY_READINGS_OUT=<file> here and for the server\'s '
          'allergy-check.test.ts) and compare them: pin each code point the two read differently in both '
          'pinned tables, with the server\'s answer, then commit the new digest.',
    );
  }, timeout: const Timeout(Duration(minutes: 2)));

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

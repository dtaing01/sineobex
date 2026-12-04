// Review B of I1a: the phone's answer to each allergy word body of PROBE_IN, written to PROBE_OUT.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/presets/models.dart';

void main() {
  test('answers', () {
    final bodies = jsonDecode(File(Platform.environment['PROBE_IN']!).readAsStringSync()) as List<Object?>;
    bool reads(Object? b) {
      try {
        return parsePreset('item', b) != null;
      } on Object {
        return false;
      }
    }

    final out = [for (final b in bodies) reads(b)];
    File(Platform.environment['PROBE_OUT']!).writeAsStringSync(jsonEncode(out));
    expect(out, hasLength(bodies.length));
  });
}

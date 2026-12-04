// Review B of I1a: write preset-bodies.json as models_test.dart encodes it, to check the pin by hand.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('encodes', () {
    final vectors = jsonDecode(File(Platform.environment['PROBE_IN']!).readAsStringSync()) as Map<String, Object?>;
    final cases = {...vectors}..remove('note');
    File(Platform.environment['PROBE_OUT']!).writeAsStringSync(jsonEncode(cases, toEncodable: (number) => '$number'));
  });
}

import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/inventory/rules.dart';

/// The server's services/api/src/inventory/rules.ts answers the same vectors: the phone reads who is
/// on a run and who is shown a stock alert as the server does, and picks the bag an order comes
/// from. This reader holds no answer of its own: it calls each rule with a case's input and writes
/// the answer back in the vector's own shape, or checks that it refuses a case that expects a
/// throw. The functions only the server runs are left to its reader, by the file's `answeredBy`.
void main() {
  const implementation = 'apps/mobile/lib/inventory/rules.dart';
  final vectors = jsonDecode(
    File('../../packages/contract/test-vectors/stock-rules.json').readAsStringSync(),
  ) as Map<String, Object?>;
  final answeredBy = (vectors['answeredBy']! as Map<String, Object?>).map(
    (rule, files) => MapEntry(rule, (files! as List<Object?>).cast<String>()),
  );
  final cases = (vectors['cases']! as Map<String, Object?>).map(
    (rule, list) => MapEntry(rule, (list! as List<Object?>).cast<Map<String, Object?>>()),
  );

  Map<String, Object?> fields(Object? input) => input! as Map<String, Object?>;
  DateTime time(Object? wire) => DateTime.parse(wire! as String);
  List<Map<String, Object?>> list(Object? wire) => (wire! as List<Object?>).cast<Map<String, Object?>>();

  final rules = <String, Object? Function(Object? input)>{
    'outingOver': (input) {
      final i = fields(input);
      return outingOver(
        serviceDate: i['serviceDate']! as String,
        endedAt: i['endedAt'] == null ? null : time(i['endedAt']),
        at: time(i['at']),
      );
    },
    'outingUnderway': (input) {
      final i = fields(input);
      return outingUnderway(
        serviceDate: i['serviceDate']! as String,
        endedAt: i['endedAt'] == null ? null : time(i['endedAt']),
        at: time(i['at']),
      );
    },
    'alertVisibleTo': (input) {
      final i = fields(input);
      return alertVisibleTo(
        surface: AlertSurface.values.byName(i['surface']! as String),
        hasInventoryView: i['hasInventoryView']! as bool,
        hasInventoryManage: i['hasInventoryManage']! as bool,
        leadsAlertOuting: i['leadsAlertOuting']! as bool,
        onOutingUnderway: i['onOutingUnderway']! as bool,
        kind: StockAlertKind.values.firstWhere((k) => k.code == i['kind']),
        minimumHolds: i['minimumHolds']! as bool,
      ).name;
    },
    'pickLocation': (input) {
      final i = fields(input);
      return pickLocation(
        itemId: i['itemId']! as String,
        bags: [
          for (final bag in list(i['bags']))
            (
              id: bag['id']! as String,
              items: [
                for (final line in list(bag['items']))
                  (itemId: line['itemId']! as String, inStock: line['inStock']! as bool),
              ],
            ),
        ],
        teamStockId: i['teamStockId']! as String,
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

  for (final MapEntry(key: rule, value: call) in rules.entries) {
    test('$rule gives every answer the shared vectors give', () {
      final list = cases[rule]!;
      expect(list, hasLength(greaterThan(4)));
      for (final c in list) {
        if (c['expected'] case {'throws': final String message}) {
          expect(
            () => call(c['input']),
            throwsA(isA<ArgumentError>().having((e) => e.message, 'message', message)),
            reason: '$rule: ${c['name']}',
          );
          continue;
        }
        expect(call(c['input']), c['expected'], reason: '$rule: ${c['name']}');
      }
    });
  }
}

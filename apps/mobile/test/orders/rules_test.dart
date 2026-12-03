import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/encounters/encounter_models.dart';
import 'package:sineobex_field/orders/rules.dart';
import 'package:sineobex_field/presets/models.dart';

/// The server's services/api/src/orders/rules.ts answers the same vectors: the phone flags an
/// order's credential, checks its result and reads who may see it as the server does, and offers
/// the items the Orders screen lists. This reader holds no answer of its own: it calls each rule
/// with a case's input and writes the answer back in the vector's own shape.
void main() {
  const implementation = 'apps/mobile/lib/orders/rules.dart';
  final vectors = jsonDecode(
    File('../../packages/contract/test-vectors/order-rules.json').readAsStringSync(),
  ) as Map<String, Object?>;
  final answeredBy = (vectors['answeredBy']! as Map<String, Object?>).map(
    (rule, files) => MapEntry(rule, (files! as List<Object?>).cast<String>()),
  );
  final cases = (vectors['cases']! as Map<String, Object?>).map(
    (rule, list) => MapEntry(rule, (list! as List<Object?>).cast<Map<String, Object?>>()),
  );

  Map<String, Object?> fields(Object? input) => input! as Map<String, Object?>;
  CategoryBehaviour behaviour(Object? wire) => CategoryBehaviour.values.byName(wire! as String);
  LabResult? result(Object? wire) => switch (wire) {
    null => null,
    {'type': 'choice', 'options': final List<Object?> options} => ChoiceResult(options.cast<String>()),
    {'type': 'number', 'unit': final String unit} => NumberResult(unit),
    _ => throw ArgumentError.value(wire, 'result'),
  };

  final rules = <String, Object? Function(Object? input)>{
    'mayOrderItem': (input) {
      final i = fields(input);
      return [
        for (final flag in mayOrderItem(
          itemMedical: i['itemMedical']! as bool,
          behaviour: behaviour(i['behaviour']),
          chartMedical: i['chartMedical']! as bool,
          orderMedications: i['orderMedications']! as bool,
        ))
          flag.code,
      ];
    },
    'itemOffered': (input) {
      final i = fields(input);
      return itemOffered(
        visitKind: VisitKind.values.singleWhere((k) => k.code == i['visitKind']),
        hasPatient: i['hasPatient']! as bool,
        itemMedical: i['itemMedical']! as bool,
        behaviour: behaviour(i['behaviour']),
        chartMedical: i['chartMedical']! as bool,
        orderMedications: i['orderMedications']! as bool,
      ).name;
    },
    'orderProblem': (input) {
      final i = fields(input);
      return orderProblem(i['value'] as String?, result(fields(i['item'])['result']))?.code;
    },
    'orderVisibleTo': (input) {
      final i = fields(input);
      final note = i['fromNote'] as Map<String, Object?>?;
      final shown = orderVisibleTo(
        isAuthor: i['isAuthor']! as bool,
        isProgramAdmin: i['isProgramAdmin']! as bool,
        canViewPatients: i['canViewPatients']! as bool,
        readsMedical: i['readsMedical']! as bool,
        viewSensitive: i['viewSensitive']! as bool,
        chartsMedical: i['chartsMedical']! as bool,
        itemMedical: i['itemMedical']! as bool,
        sensitivity: ItemSensitivity.values.byName(i['sensitivity']! as String),
        fromNote: note == null ? null : (readable: note['readable']! as bool),
        voided: i['voided']! as bool,
      );
      return {'visible': shown.visible, 'voidReasonShown': shown.voidReasonShown};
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

  test('offers each answer itemOffered can give', () {
    expect({for (final c in cases['itemOffered']!) c['expected']}, {for (final o in ItemOffer.values) o.name});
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

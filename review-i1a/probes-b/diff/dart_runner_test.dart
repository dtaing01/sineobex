// Review B of I1a: the phone's answers to the differential's inputs (PROBE_IN), written to PROBE_OUT.
import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/alerts/banners.dart';
import 'package:sineobex_field/encounters/encounter_models.dart';
import 'package:sineobex_field/inventory/rules.dart';
import 'package:sineobex_field/orders/allergy_check.dart';
import 'package:sineobex_field/orders/rules.dart';
import 'package:sineobex_field/presets/models.dart';

void main() {
  test('answers every input', () {
    final inputs = jsonDecode(File(Platform.environment['PROBE_IN']!).readAsStringSync()) as Map<String, Object?>;
    Map<String, Object?> f(Object? o) => o! as Map<String, Object?>;
    DateTime t(Object? o) => DateTime.parse(o! as String);
    LabResult? result(Object? wire) => switch (wire) {
      null => null,
      {'type': 'choice', 'options': final List<Object?> options} => ChoiceResult(options.cast<String>()),
      {'type': 'number', 'unit': final String unit} => NumberResult(unit),
      _ => throw ArgumentError.value(wire, 'result'),
    };
    final calls = <String, Object? Function(Map<String, Object?>)>{
      'outingOver': (i) => outingOver(
        serviceDate: i['serviceDate']! as String,
        endedAt: i['endedAt'] == null ? null : t(i['endedAt']),
        at: t(i['at']),
      ),
      'outingUnderway': (i) => outingUnderway(
        serviceDate: i['serviceDate']! as String,
        endedAt: i['endedAt'] == null ? null : t(i['endedAt']),
        at: t(i['at']),
      ),
      'alertVisibleTo': (i) => alertVisibleTo(
        surface: AlertSurface.values.byName(i['surface']! as String),
        hasInventoryView: i['hasInventoryView']! as bool,
        hasInventoryManage: i['hasInventoryManage']! as bool,
        leadsAlertOuting: i['leadsAlertOuting']! as bool,
        onOutingUnderway: i['onOutingUnderway']! as bool,
        kind: StockAlertKind.values.firstWhere((k) => k.code == i['kind']),
        minimumHolds: i['minimumHolds']! as bool,
      ).name,
      'pickLocation': (i) => pickLocation(
        itemId: i['itemId']! as String,
        bags: [
          for (final b in (i['bags']! as List<Object?>).cast<Map<String, Object?>>())
            (
              id: b['id']! as String,
              items: [
                for (final l in (b['items']! as List<Object?>).cast<Map<String, Object?>>())
                  (itemId: l['itemId']! as String, inStock: l['inStock']! as bool),
              ],
            ),
        ],
        teamStockId: i['teamStockId']! as String,
      ),
      'mayOrderItem': (i) => [
        for (final flag in mayOrderItem(
          itemMedical: i['itemMedical']! as bool,
          behaviour: CategoryBehaviour.values.byName(i['behaviour']! as String),
          chartMedical: i['chartMedical']! as bool,
          orderMedications: i['orderMedications']! as bool,
        ))
          flag.code,
      ],
      'itemOffered': (i) => itemOffered(
        visitKind: VisitKind.values.singleWhere((k) => k.code == i['visitKind']),
        hasPatient: i['hasPatient']! as bool,
        itemMedical: i['itemMedical']! as bool,
        behaviour: CategoryBehaviour.values.byName(i['behaviour']! as String),
        chartMedical: i['chartMedical']! as bool,
        orderMedications: i['orderMedications']! as bool,
      ).name,
      'orderProblem': (i) => orderProblem(i['value'] as String?, result(f(i['item'])['result']))?.code,
      'orderVisibleTo': (i) {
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
      'allergyMatches': (i) => allergyMatches(
        itemName: i['itemName']! as String,
        allergenTerms: (i['allergenTerms']! as List<Object?>).cast<String>(),
        allergies: [
          for (final a in (i['allergies']! as List<Object?>).cast<Map<String, Object?>>())
            (id: a['id']! as String, substance: a['substance']! as String, active: a['status'] == 'active'),
        ],
      ),
      'allergyOutcome': (i) => allergyOutcome(
        matches: (i['matches']! as List<Object?>).cast<String>(),
        overrideIds: (i['overrideIds']! as List<Object?>).cast<String>(),
      ).name,
      'chartBanners': (i) => [
        for (final b in chartBanners(
          alerts: [
            for (final a in (i['alerts']! as List<Object?>).cast<Map<String, Object?>>())
              (
                id: a['id']! as String,
                kind: PatientAlertKind.values.byName(a['kind']! as String),
                active: a['status'] == 'active',
                recordedAt: t(a['recordedAt']),
              ),
          ],
          labOrders: [
            for (final o in (i['labOrders']! as List<Object?>).cast<Map<String, Object?>>())
              (orderedAt: t(o['orderedAt']), voided: o['voided']! as bool),
          ],
          now: t(i['now']),
        ))
          {'key': b.key.code, 'tone': b.key.tone.name, 'alertId': ?b.alertId},
      ],
      'patientAlertShown': (i) => patientAlertShown(
        isAuthor: i['isAuthor']! as bool,
        sensitiveProjection: i['sensitiveProjection']! as bool,
        sensitive: i['sensitive']! as bool,
      ),
    };
    final out = <String, Object?>{};
    for (final MapEntry(key: fn, value: cases) in inputs.entries) {
      final call = calls[fn];
      if (call == null) continue;
      out[fn] = [
        for (final c in (cases! as List<Object?>).cast<Map<String, Object?>>())
          () {
            try {
              return {'answer': call(f(c['input']))};
            } on Object catch (e) {
              return {'throws': e.runtimeType.toString()};
            }
          }(),
      ];
    }
    File(Platform.environment['PROBE_OUT']!).writeAsStringSync(jsonEncode(out));
    expect(out.length, greaterThan(5));
  });
}

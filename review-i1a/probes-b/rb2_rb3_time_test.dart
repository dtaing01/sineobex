// Probe (review B of I1a, RB-2 and RB-3): the phone's twin of services/api/test/zz-probe-b-time.test.ts.
import 'package:flutter_test/flutter_test.dart';
import 'package:sineobex_field/alerts/banners.dart';
import 'package:sineobex_field/inventory/rules.dart';

void main() {
  test('RB-2: an outing ended 26 microseconds after the time asked about was not over then', () {
    final endedAt = DateTime.parse('2025-01-01T00:00:00.000026Z');
    final at = DateTime.parse('2025-01-01T00:00:00Z');
    expect(
      (
        over: outingOver(serviceDate: '2025-01-01', endedAt: endedAt, at: at),
        underway: outingUnderway(serviceDate: '2025-01-01', endedAt: endedAt, at: at),
      ),
      (over: false, underway: true),
    );
  });

  test('RB-2: a result recorded 922 microseconds inside the 7 days is new', () {
    final banners = chartBanners(
      alerts: const [],
      labOrders: [(orderedAt: DateTime.parse('2025-01-03T12:00:01.000922Z'), voided: false)],
      now: DateTime.parse('2025-01-10T12:00:01Z'),
    );
    expect([for (final b in banners) b.key.code], ['new_test_result']);
  });

  test('RB-2: of two alerts recorded in one millisecond, the one recorded last comes first', () {
    final banners = chartBanners(
      alerts: [
        (id: '00000000-0000-4000-8000-0000000001a1', kind: PatientAlertKind.clinical, active: true, recordedAt: DateTime.parse('2025-01-09T19:00:04.000241Z')),
        (id: '00000000-0000-4000-8000-0000000001a2', kind: PatientAlertKind.clinical, active: true, recordedAt: DateTime.parse('2025-01-09T19:00:04.000298Z')),
      ],
      labOrders: const [],
      now: DateTime.parse('2025-01-10T12:00:00Z'),
    );
    expect([for (final b in banners) b.alertId], ['00000000-0000-4000-8000-0000000001a2', '00000000-0000-4000-8000-0000000001a1']);
  });

  for (final serviceDate in ['2025-02-30', '2025-04-31', '2025-13-01', '2025-01-00']) {
    test('RB-3: a service date that is no day ($serviceDate) is refused, never guessed at', () {
      expect(
        () => outingUnderway(serviceDate: serviceDate, endedAt: null, at: DateTime.utc(2025, 3, 1, 12)),
        throwsArgumentError,
      );
    });
  }
}

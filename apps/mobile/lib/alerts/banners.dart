/// The banners at the top of a chart, and who reads a patient alert (phase 6 design 5.5; BM-95,
/// CO-18). Pure: no database, no clock, no network.
///
/// The server's services/api/src/alerts/banners.ts holds the same [chartBanners] and
/// [patientAlertShown], and packages/contract/test-vectors/chart-banners.json pins both, so the phone
/// and the portal draw the same strip.
library;

/// A patient alert's kind, in the order the strip shows them. The names are the wire values.
enum PatientAlertKind { safety, clinical, other }

/// How loud a banner is drawn. The names are the wire values; a screen draws [danger] in its
/// critical colours.
enum BannerTone { danger, warning, info, neutral }

/// What a banner is about: an alert's kind, or the one banner new test results make. [code] is the
/// wire value.
enum BannerKey {
  safety('safety', BannerTone.danger),
  clinical('clinical', BannerTone.warning),
  newTestResult('new_test_result', BannerTone.info),
  other('other', BannerTone.neutral);

  const BannerKey(this.code, this.tone);
  final String code;
  final BannerTone tone;
}

/// A banner. An alert's names it by [alertId], and the screen shows that alert's own text; New test
/// result's words are fixed.
typedef ChartBanner = ({BannerKey key, String? alertId});

/// How long a point-of-care result is new (5.5).
const newResultHours = 7 * 24;

/// A patient alert as the strip reads it: [active] is false once it is ended.
typedef BannerAlert = ({String id, PatientAlertKind kind, bool active, DateTime recordedAt});

/// [time] floored to its millisecond. The server reads an instant with `Date.parse`, which keeps three
/// digits of a second, so both sides compare to the millisecond and an instant the database kept to
/// the microsecond gets one answer: two alerts recorded within one millisecond tie.
DateTime _toMillisecond(DateTime time) {
  final us = time.microsecondsSinceEpoch;
  // `%` never goes below 0, so an instant before 1970 is floored too, as Date.parse reads it.
  return DateTime.fromMicrosecondsSinceEpoch(us - us % 1000, isUtc: true);
}

int _recordedLastFirst(BannerAlert a, BannerAlert b) {
  final byTime = _toMillisecond(b.recordedAt).compareTo(_toMillisecond(a.recordedAt));
  return byTime != 0 ? byTime : a.id.compareTo(b.id);
}

/// A chart's banners (5.5), over the alerts and lab orders the reader may already see: each active
/// safety alert, each active clinical alert, one New test result while a lab order not voided was
/// recorded in the last 7 days (or after [now], by a phone whose clock ran ahead), then each active
/// other alert. Within a kind the alert recorded last comes first, and of two recorded at the same
/// instant the lower ID, so the order never rests on how the rows were read.
List<ChartBanner> chartBanners({
  required Iterable<BannerAlert> alerts,
  required Iterable<({DateTime orderedAt, bool voided})> labOrders,
  required DateTime now,
}) {
  final active = alerts.where((alert) => alert.active).toList()..sort(_recordedLastFirst);
  List<ChartBanner> of(PatientAlertKind kind, BannerKey key) => [
    for (final alert in active)
      if (alert.kind == kind) (key: key, alertId: alert.id),
  ];
  final since = _toMillisecond(now).subtract(const Duration(hours: newResultHours));
  final newResult = labOrders.any((order) => !order.voided && _toMillisecond(order.orderedAt).isAfter(since));
  return [
    ...of(PatientAlertKind.safety, BannerKey.safety),
    ...of(PatientAlertKind.clinical, BannerKey.clinical),
    if (newResult) (key: BannerKey.newTestResult, alertId: null),
    ...of(PatientAlertKind.other, BannerKey.other),
  ];
}

/// Who reads a patient alert (5.5; CO-18), once the chart itself is read (patients.view): one not
/// marked [sensitive], everyone; one marked sensitive, its author or a reader with the sensitive
/// projection (patients.view_sensitive with the problem list's keys, PL-23). One the reader may not
/// see is left out, never blanked.
bool patientAlertShown({required bool isAuthor, required bool sensitiveProjection, required bool sensitive}) =>
    !sensitive || isAuthor || sensitiveProjection;

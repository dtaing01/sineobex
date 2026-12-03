/**
 * The banners at the top of a chart, and who reads a patient alert (phase 6 design 5.5; BM-95,
 * CO-18). Pure: no database, no clock, no network. packages/contract/test-vectors/chart-banners.json
 * holds every answer; the phone's apps/mobile/lib/alerts/banners.dart gives the same ones, so the
 * phone and the portal draw the same strip.
 */

/** A patient alert's kinds, in the order the strip shows them (0030's check). */
export const PATIENT_ALERT_KINDS = ['safety', 'clinical', 'other'] as const;
export type PatientAlertKind = (typeof PATIENT_ALERT_KINDS)[number];

/** What a banner is about: an alert's kind, or the one banner new test results make. */
export type BannerKey = PatientAlertKind | 'new_test_result';
export type BannerTone = 'danger' | 'warning' | 'info' | 'neutral';

/** A banner. An alert's names it, and the screens show that alert's own text. */
export interface ChartBanner {
  key: BannerKey;
  tone: BannerTone;
  alertId?: string;
}

/** How long a point-of-care result is new (5.5). */
export const NEW_RESULT_HOURS = 7 * 24;

const TONES: Record<BannerKey, BannerTone> = {
  safety: 'danger',
  clinical: 'warning',
  new_test_result: 'info',
  other: 'neutral',
};

// An instant to the millisecond: Date.parse keeps three digits of a second, and the phone floors to
// the same, so an instant the database kept to the microsecond gets one answer on both sides.
const msOf = (t: string | Date): number => {
  const ms = typeof t === 'string' ? Date.parse(t) : t.getTime();
  // A time read wrong would bury an alert under others or keep a result new for good: refused.
  if (Number.isNaN(ms)) throw new RangeError('not an instant');
  return ms;
};

/**
 * A chart's banners (5.5), over the alerts and lab orders the reader may already see: each active
 * safety alert, each active clinical alert, one New test result while a lab order not voided was
 * recorded in the last 7 days (or after now, by a phone whose clock ran ahead), then each active
 * other alert. Within a kind the alert recorded last comes first, and of two recorded at the same
 * instant the lower ID, so the order never rests on how the rows were read.
 */
export function chartBanners(i: {
  alerts: readonly {
    id: string;
    kind: PatientAlertKind;
    status: 'active' | 'ended';
    recordedAt: string | Date;
  }[];
  labOrders: readonly { orderedAt: string | Date; voided: boolean }[];
  now: string | Date;
}): ChartBanner[] {
  const active = i.alerts
    .filter((a) => a.status === 'active')
    .map((a) => ({ id: a.id, kind: a.kind, at: msOf(a.recordedAt) }))
    .sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const of = (kind: PatientAlertKind): ChartBanner[] =>
    active.filter((a) => a.kind === kind).map((a) => ({ key: kind, tone: TONES[kind], alertId: a.id }));
  const since = msOf(i.now) - NEW_RESULT_HOURS * 3_600_000;
  const newResult = i.labOrders.some((o) => !o.voided && msOf(o.orderedAt) > since);
  return [
    ...of('safety'),
    ...of('clinical'),
    ...(newResult ? [{ key: 'new_test_result' as const, tone: TONES.new_test_result }] : []),
    ...of('other'),
  ];
}

/**
 * Who reads a patient alert (5.5; CO-18), once the chart itself is read (patients.view): one not
 * marked sensitive, everyone; one marked sensitive, its author or a reader with the sensitive
 * projection (patients.view_sensitive with the problem list's keys, PL-23). One the reader may not
 * see is left out, never blanked.
 */
export function patientAlertShown(i: {
  isAuthor: boolean;
  sensitiveProjection: boolean;
  sensitive: boolean;
}): boolean {
  return !i.sensitive || i.isAuthor || i.sensitiveProjection;
}

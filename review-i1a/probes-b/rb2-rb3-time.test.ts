// Probe (review B of I1a, RB-2 and RB-3): instants below the millisecond, and service dates that are
// no day. Each case is the design's own answer (5.3, 5.5), worked exactly; the phone's twin is
// apps/mobile/test/zz_probe_b_time_test.dart.
import { expect, it } from 'vitest';
import { chartBanners } from '../src/alerts/banners.ts';
import { outingOver, outingUnderway } from '../src/inventory/rules.ts';

it('RB-2: an outing ended 26 microseconds after the time asked about was not over then', () => {
  const i = { serviceDate: '2025-01-01', endedAt: '2025-01-01T00:00:00.000026Z', at: '2025-01-01T00:00:00Z' };
  expect({ over: outingOver(i), underway: outingUnderway(i) }).toEqual({ over: false, underway: true });
});

it('RB-2: a result recorded 922 microseconds inside the 7 days is new', () => {
  const banners = chartBanners({
    alerts: [],
    labOrders: [{ orderedAt: '2025-01-03T12:00:01.000922Z', voided: false }],
    now: '2025-01-10T12:00:01Z',
  });
  expect(banners).toEqual([{ key: 'new_test_result', tone: 'info' }]);
});

it('RB-2: of two alerts recorded in one millisecond, the one recorded last comes first', () => {
  const banners = chartBanners({
    alerts: [
      { id: '00000000-0000-4000-8000-0000000001a1', kind: 'clinical', status: 'active', recordedAt: '2025-01-09T19:00:04.000241Z' },
      { id: '00000000-0000-4000-8000-0000000001a2', kind: 'clinical', status: 'active', recordedAt: '2025-01-09T19:00:04.000298Z' },
    ],
    labOrders: [],
    now: '2025-01-10T12:00:00Z',
  });
  expect(banners.map((b) => b.alertId)).toEqual(['00000000-0000-4000-8000-0000000001a2', '00000000-0000-4000-8000-0000000001a1']);
});

for (const serviceDate of ['2025-02-30', '2025-04-31', '2025-13-01', '2025-01-00']) {
  it(`RB-3: a service date that is no day (${serviceDate}) is refused, never guessed at`, () => {
    expect(() => outingUnderway({ serviceDate, endedAt: null, at: '2025-03-01T12:00:00Z' })).toThrow(RangeError);
  });
}

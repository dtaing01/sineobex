import json, sys
S, W = sys.argv[1], sys.argv[2]
path = f'{S}/bites.json'
bites = json.load(open(path, encoding='utf-8'))
have = {b['id'] for b in bites}
ts = 'services/api/src/alerts/banners.ts'
dart = 'apps/mobile/lib/alerts/banners.dart'
t = [{'runner': 'vitest', 'file': 'test/chart-banners.test.ts'}]
p = [{'runner': 'flutter', 'file': 'test/alerts/banners_test.dart'}]
TS_KINDS = "    ...of('safety'),\n    ...of('clinical'),\n"
TS_TAIL = "    ...(newResult ? [{ key: 'new_test_result' as const, tone: TONES.new_test_result }] : []),\n    ...of('other'),\n"
TS_SORT = "    .map((a) => ({ id: a.id, kind: a.kind, at: msOf(a.recordedAt) }))\n    .sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));"
TS_SHOWN = 'return !i.sensitive || i.isAuthor || i.sensitiveProjection;'
D_KINDS = "    ...of(PatientAlertKind.safety, BannerKey.safety),\n    ...of(PatientAlertKind.clinical, BannerKey.clinical),\n"
D_TAIL = "    if (newResult) (key: BannerKey.newTestResult, alertId: null),\n    ...of(PatientAlertKind.other, BannerKey.other),\n"
D_SHOWN = '    !sensitive || isAuthor || sensitiveProjection;'
new = [
  ('banner-active-only', ts, ".filter((a) => a.status === 'active')", '.filter(() => true)', t),
  ('banner-kind-order', ts, TS_KINDS, "    ...of('clinical'),\n    ...of('safety'),\n", t),
  ('banner-result-before-other', ts, TS_TAIL, "    ...of('other'),\n    ...(newResult ? [{ key: 'new_test_result' as const, tone: TONES.new_test_result }] : []),\n", t),
  ('banner-last-first', ts, 'b.at - a.at ||', 'a.at - b.at ||', t),
  ('banner-tie-lower-id', ts, '(a.id < b.id ? -1 : a.id > b.id ? 1 : 0)', '(a.id < b.id ? 1 : a.id > b.id ? -1 : 0)', t),
  ('banner-instant-not-text', ts, TS_SORT, "    .map((a) => ({ id: a.id, kind: a.kind, at: String(a.recordedAt) }))\n    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));", t),
  ('banner-new-edge', ts, 'msOf(o.orderedAt) > since', 'msOf(o.orderedAt) >= since', t),
  ('banner-new-seven-days', ts, 'export const NEW_RESULT_HOURS = 7 * 24;', 'export const NEW_RESULT_HOURS = 6 * 24;', t),
  ('banner-voided', ts, '!o.voided && ', '', t),
  ('banner-after-now', ts, 'msOf(o.orderedAt) > since', 'msOf(o.orderedAt) > since && msOf(o.orderedAt) <= msOf(i.now)', t),
  ('banner-tone', ts, "  safety: 'danger',", "  safety: 'warning',", t),
  ('alert-shown-not-sensitive', ts, TS_SHOWN, 'return i.isAuthor || i.sensitiveProjection;', t),
  ('alert-shown-author', ts, TS_SHOWN, 'return !i.sensitive || i.sensitiveProjection;', t),
  ('alert-shown-projection', ts, TS_SHOWN, 'return !i.sensitive || i.isAuthor;', t),
  ('alert-shown-hidden', ts, TS_SHOWN, 'return true;', t),
  ('phone-banner-active-only', dart, 'alerts.where((alert) => alert.active).toList()', 'alerts.toList()', p),
  ('phone-banner-kind-order', dart, D_KINDS, "    ...of(PatientAlertKind.clinical, BannerKey.clinical),\n    ...of(PatientAlertKind.safety, BannerKey.safety),\n", p),
  ('phone-banner-result-before-other', dart, D_TAIL, "    ...of(PatientAlertKind.other, BannerKey.other),\n    if (newResult) (key: BannerKey.newTestResult, alertId: null),\n", p),
  ('phone-banner-last-first', dart, 'final byTime = b.recordedAt.compareTo(a.recordedAt);', 'final byTime = a.recordedAt.compareTo(b.recordedAt);', p),
  ('phone-banner-tie-lower-id', dart, 'a.id.compareTo(b.id)', 'b.id.compareTo(a.id)', p),
  ('phone-banner-new-edge', dart, 'order.orderedAt.isAfter(since)', '!order.orderedAt.isBefore(since)', p),
  ('phone-banner-new-seven-days', dart, 'const newResultHours = 7 * 24;', 'const newResultHours = 6 * 24;', p),
  ('phone-banner-voided', dart, '!order.voided && ', '', p),
  ('phone-banner-after-now', dart, 'order.orderedAt.isAfter(since)', 'order.orderedAt.isAfter(since) && !order.orderedAt.isAfter(now)', p),
  ('phone-banner-tone', dart, "  safety('safety', BannerTone.danger),", "  safety('safety', BannerTone.warning),", p),
  ('phone-alert-shown-not-sensitive', dart, D_SHOWN, '    isAuthor || sensitiveProjection;', p),
  ('phone-alert-shown-author', dart, D_SHOWN, '    !sensitive || sensitiveProjection;', p),
  ('phone-alert-shown-projection', dart, D_SHOWN, '    !sensitive || isAuthor;', p),
  ('phone-alert-shown-hidden', dart, D_SHOWN, '    true;', p),
]
added = 0
for bid, f, old, newtext, tests in new:
    if bid in have: continue
    src = open(f'{W}/{f}', encoding='utf-8').read()
    assert src.count(old) == 1, (bid, src.count(old))
    bites.append({'id': bid, 'file': f, 'old': old, 'new': newtext, 'tests': tests})
    added += 1
json.dump(bites, open(path, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print('added', added, 'total', len(bites))
print(' '.join(b[0] for b in new if not b[0].startswith('phone-')))
print(' '.join(b[0] for b in new if b[0].startswith('phone-')))

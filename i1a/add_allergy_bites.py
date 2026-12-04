import json, sys
S, W = sys.argv[1], sys.argv[2]
path = f'{S}/bites.json'
bites = json.load(open(path, encoding='utf-8'))
have = {b['id'] for b in bites}
ts = 'services/api/src/orders/allergy-check.ts'
dart = 'apps/mobile/lib/orders/allergy_check.dart'
t = [{'runner': 'vitest', 'file': 'test/allergy-check.test.ts'}]
p = [{'runner': 'flutter', 'file': 'test/orders/allergy_check_test.dart'}]
TS_RUN = 'const runOf = (inner: string, outer: string): boolean => ` ${outer} `.includes(` ${inner} `);'
DART_RUN = "bool _runOf(String inner, String outer) => ' $outer '.contains(' $inner ');"
new = [
  ('allergy-entered-in-error', ts, "      if (allergy.status === 'entered_in_error') return false;\n", '', t),
  ('allergy-short-substance', ts, 'a.length >= SHORTEST_RUN && b.length >= SHORTEST_RUN && ', 'a.length >= SHORTEST_RUN && ', t),
  ('allergy-short-side', ts, 'a.length >= SHORTEST_RUN && b.length >= SHORTEST_RUN && ', 'b.length >= SHORTEST_RUN && ', t),
  ('allergy-whole-words', ts, TS_RUN, 'const runOf = (inner: string, outer: string): boolean => outer.includes(inner);', t),
  ('allergy-in-order', ts, TS_RUN, "const runOf = (inner: string, outer: string): boolean => inner.split(' ').every((w) => outer.split(' ').includes(w));", t),
  ('allergy-a-run', ts, TS_RUN, "const runOf = (inner: string, outer: string): boolean => { let k = 0; const o = outer.split(' '); for (const w of inner.split(' ')) { k = o.indexOf(w, k) + 1; if (k === 0) return false; } return true; };", t),
  ('allergy-substance-inside-side', ts, '(runOf(a, b) || runOf(b, a))', 'runOf(a, b)', t),
  ('allergy-side-inside-substance', ts, '(runOf(a, b) || runOf(b, a))', 'runOf(b, a)', t),
  ('allergy-terms', ts, '[i.itemName, ...i.allergenTerms]', '[i.itemName]', t),
  ('allergy-name', ts, '[i.itemName, ...i.allergenTerms]', '[...i.allergenTerms]', t),
  ('allergy-normalize', ts, 'const substance = normalizeName(allergy.substance);', 'const substance = allergy.substance.toLowerCase();', t),
  ('allergy-nothing-matches-nothing', ts, "import { normalizeName } from '../patients/normalize.ts';", "import { normalizeName as normalized } from '../patients/normalize.ts';\nconst normalizeName = (s: string): string => normalized(s) ?? s;", t),
  ('allergy-sorted', ts, '    .map((allergy) => allergy.id)\n    .sort();', '    .map((allergy) => allergy.id);', t),
  ('allergy-outcome-clear', ts, "  if (i.matches.length === 0) return 'clear';\n", '', t),
  ('allergy-outcome-every', ts, 'i.matches.every((id) => i.overrideIds.includes(id))', 'i.matches.some((id) => i.overrideIds.includes(id))', t),
  ('allergy-outcome-names', ts, 'i.matches.every((id) => i.overrideIds.includes(id))', 'i.overrideIds.length > 0', t),
  ('phone-allergy-entered-in-error', dart, '      if (allergy.active)\n', '', p),
  ('phone-allergy-short-substance', dart, 'a.length >= _shortestRun && b.length >= _shortestRun && ', 'a.length >= _shortestRun && ', p),
  ('phone-allergy-short-side', dart, 'a.length >= _shortestRun && b.length >= _shortestRun && ', 'b.length >= _shortestRun && ', p),
  ('phone-allergy-whole-words', dart, DART_RUN, 'bool _runOf(String inner, String outer) => outer.contains(inner);', p),
  ('phone-allergy-in-order', dart, DART_RUN, "bool _runOf(String inner, String outer) => inner.split(' ').every(outer.split(' ').contains);", p),
  ('phone-allergy-a-run', dart, DART_RUN, "bool _runOf(String inner, String outer) { var k = 0; final o = outer.split(' '); for (final w in inner.split(' ')) { k = o.indexOf(w, k) + 1; if (k == 0) return false; } return true; }", p),
  ('phone-allergy-substance-inside-side', dart, '(_runOf(a, b) || _runOf(b, a))', '_runOf(a, b)', p),
  ('phone-allergy-side-inside-substance', dart, '(_runOf(a, b) || _runOf(b, a))', '_runOf(b, a)', p),
  ('phone-allergy-terms', dart, '[itemName, ...allergenTerms]', '[itemName]', p),
  ('phone-allergy-name', dart, '[itemName, ...allergenTerms]', '[...allergenTerms]', p),
  ('phone-allergy-normalize', dart, 'if (normalizeName(allergy.substance) case final substance?)', 'if (allergy.substance.toLowerCase() case final String substance)', p),
  ('phone-allergy-nothing-matches-nothing', dart, "import '../patients/normalize.dart' show normalizeName;", "import '../patients/normalize.dart' as n show normalizeName;\n\nString? normalizeName(String s) => n.normalizeName(s) ?? s;", p),
  ('phone-allergy-sorted', dart, '  ]..sort();', '  ];', p),
  ('phone-allergy-outcome-clear', dart, '  if (matches.isEmpty) return AllergyOutcome.clear;\n', '', p),
  ('phone-allergy-outcome-every', dart, 'matches.every(overridden.contains)', 'matches.any(overridden.contains)', p),
  ('phone-allergy-outcome-names', dart, 'matches.every(overridden.contains)', 'overridden.isNotEmpty', p),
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
print(' '.join(b[0] for b in new))

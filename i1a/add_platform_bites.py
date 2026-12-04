import json, sys
S, W = sys.argv[1], sys.argv[2]
path = f'{S}/bites.json'
bites = json.load(open(path, encoding='utf-8'))
have = {b['id'] for b in bites}
data = 'packages/presets/data/platform.json'
rules = 'packages/presets/src/rules.ts'
def t(name):
    return [{'runner': 'vitest', 'cwd': 'packages/presets', 'file': 'test/platform-data.test.ts', 'name': name}]
NALOXONE_V2 = '''      "name": "Naloxone kit",
      "categoryId": "order_category.otc",
      "unit": "kit",
      "medical": true,
      "captureLot": false,
      "result": null,
      "sensitivity": "sensitive"
'''
MENSTRUAL = '''      "name": "Menstrual care kit",
      "categoryId": "order_category.supplies",
      "unit": "kit",
      "medical": false,
      "captureLot": false,
      "result": null
'''
new = [
  ('platform-mark-naloxone', data, NALOXONE_V2, NALOXONE_V2.replace(',\n      "sensitivity": "sensitive"\n', '\n'), t('marks the six items sensitive')),
  ('platform-mark-not-menstrual', data, MENSTRUAL, MENSTRUAL.replace('"result": null\n', '"result": null,\n      "sensitivity": "sensitive"\n'), t('marks the six items sensitive')),
  ('platform-mark-taken-in-place', rules, 'levelOf(levels, valueAt(after, field)) < levelOf(levels, valueAt(before, field))', 'levelOf(levels, valueAt(after, field)) !== levelOf(levels, valueAt(before, field))', t('gives the marks in place')),
  ('platform-no-allergy-words', data, NALOXONE_V2, NALOXONE_V2.replace('"sensitivity": "sensitive"\n', '"sensitivity": "sensitive",\n      "allergenTerms": ["naloxone"]\n'), t('gives no item allergy words')),
]
added = 0
for bid, f, old, newtext, tests in new:
    if bid in have: continue
    src = open(f'{W}/{f}', encoding='utf-8').read()
    assert src.count(old) == 1, (bid, src.count(old))
    assert old != newtext
    bites.append({'id': bid, 'file': f, 'old': old, 'new': newtext, 'tests': tests})
    added += 1
json.dump(bites, open(path, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print('added', added, 'total', len(bites))
print(' '.join(b[0] for b in new))

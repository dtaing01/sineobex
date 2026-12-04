import json, sys
S, W = sys.argv[1], sys.argv[2]
path = f'{S}/bites.json'
bites = json.load(open(path, encoding='utf-8'))
have = {b['id'] for b in bites}
schemas = 'packages/presets/src/schemas.ts'
rules = 'packages/presets/src/rules.ts'
models = 'apps/mobile/lib/presets/models.dart'
ts_bodies = [{'runner': 'vitest', 'file': 'test/schemas.test.ts', 'cwd': 'packages/presets'}]
ts_rules = [{'runner': 'vitest', 'file': 'test/rules.test.ts', 'cwd': 'packages/presets'}]
phone = [{'runner': 'flutter', 'file': 'test/presets/models_test.dart'}]
new = [
  ('preset-terms-count', schemas, 'allergenTerms: z.array(text(2, 60)).max(20).optional()', 'allergenTerms: z.array(text(2, 60)).max(21).optional()', ts_bodies),
  ('preset-terms-shortest', schemas, 'allergenTerms: z.array(text(2, 60)).max(20).optional()', 'allergenTerms: z.array(text(1, 60)).max(20).optional()', ts_bodies),
  ('preset-terms-longest', schemas, 'allergenTerms: z.array(text(2, 60)).max(20).optional()', 'allergenTerms: z.array(text(2, 61)).max(20).optional()', ts_bodies),
  ('preset-terms-not-filled', schemas, 'allergenTerms: z.array(text(2, 60)).max(20).optional()', 'allergenTerms: z.array(text(2, 60)).max(20).default([])', ts_bodies),
  ('preset-sensitivity-levels', schemas, 'sensitivity: z.enum(ITEM_SENSITIVITIES).optional()', 'sensitivity: z.string().optional()', ts_bodies),
  ('preset-sensitivity-not-filled', schemas, 'sensitivity: z.enum(ITEM_SENSITIVITIES).optional()', "sensitivity: z.enum(ITEM_SENSITIVITIES).default('none')", ts_bodies),
  ('preset-sensitivity-optional', schemas, 'sensitivity: z.enum(ITEM_SENSITIVITIES).optional()', 'sensitivity: z.enum(ITEM_SENSITIVITIES)', ts_bodies),
  ('preset-recount-shortest', schemas, 'recountDays: z.int().min(7).max(365).nullable().optional()', 'recountDays: z.int().min(0).max(365).nullable().optional()', ts_bodies),
  ('preset-recount-longest', schemas, 'recountDays: z.int().min(7).max(365).nullable().optional()', 'recountDays: z.int().min(7).max(366).nullable().optional()', ts_bodies),
  ('preset-recount-null-off', schemas, 'recountDays: z.int().min(7).max(365).nullable().optional()', 'recountDays: z.int().min(7).max(365).optional()', ts_bodies),
  ('preset-recount-not-filled', schemas, 'recountDays: z.int().min(7).max(365).nullable().optional()', 'recountDays: z.int().min(7).max(365).nullable().default(null)', ts_bodies),
  ('preset-rise-only-lowering', rules, '.filter(\n      ([field, levels]) => levelOf(levels, valueAt(after, field)) < levelOf(levels, valueAt(before, field)),\n    )', '.filter(\n      ([field, levels]) => levelOf(levels, valueAt(after, field)) > levelOf(levels, valueAt(before, field)),\n    )', ts_rules),
  ('preset-rise-left-out-lowest', rules, 'value === null ? 0 : levels.indexOf(value as string)', 'value === null ? -1 : levels.indexOf(value as string)', ts_rules),
  ('preset-rise-reported', rules, '    ...lowered,\n  ];', '  ];', ts_rules),
  ('preset-rise-item-sensitivity', rules, '  item: { sensitivity: ITEM_SENSITIVITIES },\n};', '  item: {},\n};', ts_rules),
  ('phone-terms-count', models, "body.list('allergenTerms', 0, 20)", "body.list('allergenTerms', 0, 21)", phone),
  ('phone-terms-length', models, "_text(term, '${body.at('allergenTerms')}.$i', 2, 60)", "_text(term, '${body.at('allergenTerms')}.$i', 1, 60)", phone),
  ('phone-terms-written-back', models, "if (_allergenTerms case final terms?) 'allergenTerms': [...terms],", "'allergenTerms': [...allergenTerms],", phone),
  ('phone-sensitivity-written-back', models, "'sensitivity': ?_sensitivity?.name,", "'sensitivity': sensitivity.name,", phone),
  ('phone-sensitivity-default', models, 'ItemSensitivity get sensitivity => _sensitivity ?? ItemSensitivity.none;', 'ItemSensitivity get sensitivity => _sensitivity ?? ItemSensitivity.sensitive;', phone),
  ('phone-terms-default', models, 'List<String> get allergenTerms => _allergenTerms ?? const [];', "List<String> get allergenTerms => _allergenTerms ?? const ['Demo: none'];", phone),
  ('phone-sensitivity-levels', models, "body.oneOf('sensitivity', ItemSensitivity.values)", "body.oneOf('sensitivity', ItemSensitivity.values.take(2).toList())", phone),
  ('phone-recount-written-back', models, "if (holdsRecountDays) 'recountDays': recountDays,", "'recountDays': recountDays,", phone),
  ('phone-recount-null-off', models, "recountDays: body.has('recountDays') && body.value('recountDays') != null", "recountDays: body.has('recountDays')", phone),
  ('phone-recount-bounds', models, "body.whole('recountDays', 7, 365)", "body.whole('recountDays', 0, 365)", phone),
  ('phone-reader-sensitivity', models, '    [for (final s in ItemSensitivity.values) s.name],\n', '', phone),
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

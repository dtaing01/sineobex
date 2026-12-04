import json, sys
S, W = sys.argv[1], sys.argv[2]
path = f'{S}/bites.json'
bites = json.load(open(path, encoding='utf-8'))
have = {b['id'] for b in bites}
ts = 'services/api/src/orders/rules.ts'
dart = 'apps/mobile/lib/orders/rules.dart'
t = [{'runner': 'vitest', 'file': 'test/order-rules.test.ts'}]
p = [{'runner': 'flutter', 'file': 'test/orders/rules_test.dart'}]
new = [
  ('order-flag-medical', ts, "  if (i.itemMedical && !i.chartMedical) flags.push('needs_medical_credential');\n", '', t),
  ('order-flag-ordering', ts, "if (i.behaviour === 'medication' && !i.orderMedications)", "if (i.behaviour !== 'supply' && !i.orderMedications)", t),
  ('order-problem-none', ts, "if (result === null) return value === null ? null : 'result_invalid';", 'if (result === null) return null;', t),
  ('order-problem-missing', ts, "if (value === null) return 'result_missing';", 'if (value === null) return null;', t),
  ('order-problem-exact', ts, 'result.options.includes(value)', 'result.options.some((o) => o.toLowerCase() === value.trim().toLowerCase())', t),
  ('order-problem-number', ts, 'const NUMBER = /^-?[0-9]+(\\.[0-9]+)?$/;', 'const NUMBER = /^-?[0-9]+(\\.[0-9]+)?/;', t),
  ('order-visible-author', ts, '    i.isAuthor ||\n    (i.canViewPatients &&', '    (i.canViewPatients &&', t),
  ('order-visible-patients', ts, '    (i.canViewPatients &&\n', '    (true &&\n', t),
  ('order-visible-note', ts, '      (i.fromNote === null || i.fromNote.readable) &&\n', '', t),
  ('order-visible-medical', ts, '      (!i.itemMedical || i.readsMedical) &&\n', '', t),
  ('order-visible-sensitive', ts, "      (i.sensitivity === 'none' || i.viewSensitive) &&\n", '', t),
  ('order-visible-treatment', ts, "(i.sensitivity !== 'treatment' || i.chartsMedical)", 'true', t),
  ('order-void-reason-who', ts, 'voidReasonShown: visible && i.voided && (i.isAuthor || i.isProgramAdmin)', 'voidReasonShown: visible && i.voided', t),
  ('order-void-reason-voided', ts, 'voidReasonShown: visible && i.voided && (i.isAuthor || i.isProgramAdmin)', 'voidReasonShown: visible && (i.isAuthor || i.isProgramAdmin)', t),
  ('phone-order-flag-medical', dart, '  if (itemMedical && !chartMedical) ReviewFlag.needsMedicalCredential,\n', '', p),
  ('phone-order-flag-ordering', dart, 'if (behaviour == CategoryBehaviour.medication && !orderMedications) ReviewFlag.needsOrderingCredential,', 'if (behaviour != CategoryBehaviour.supply && !orderMedications) ReviewFlag.needsOrderingCredential,', p),
  ('phone-offer-patient', dart, '(visitKind != VisitKind.medical || !hasPatient || !chartMedical)', '(visitKind != VisitKind.medical || !chartMedical)', p),
  ('phone-offer-visit-kind', dart, '(visitKind != VisitKind.medical || !hasPatient || !chartMedical)', '(!hasPatient || !chartMedical)', p),
  ('phone-offer-credential', dart, '(visitKind != VisitKind.medical || !hasPatient || !chartMedical)', '(visitKind != VisitKind.medical || !hasPatient)', p),
  ('phone-offer-disabled', dart, '  if (behaviour == CategoryBehaviour.medication && !orderMedications) return ItemOffer.disabled;\n', '', p),
  ('phone-order-problem-none', dart, 'if (result == null) return value == null ? null : OrderProblem.resultInvalid;', 'if (result == null) return null;', p),
  ('phone-order-problem-missing', dart, 'if (value == null) return OrderProblem.resultMissing;', 'if (value == null) return null;', p),
  ('phone-order-problem-exact', dart, 'ChoiceResult(:final options) => options.contains(value),', 'ChoiceResult(:final options) => options.any((o) => o.toLowerCase() == value.trim().toLowerCase()),', p),
  ('phone-order-problem-number', dart, "final _number = RegExp(r'^-?[0-9]+(\\.[0-9]+)?$');", "final _number = RegExp(r'^-?[0-9]+(\\.[0-9]+)?');", p),
  ('phone-visible-author', dart, '      isAuthor ||\n      (canViewPatients &&', '      (canViewPatients &&', p),
  ('phone-visible-patients', dart, '      (canViewPatients &&\n', '      (true &&\n', p),
  ('phone-visible-note', dart, '          (fromNote == null || fromNote.readable) &&\n', '', p),
  ('phone-visible-medical', dart, '          (!itemMedical || readsMedical) &&\n', '', p),
  ('phone-visible-sensitive', dart, '          (sensitivity == ItemSensitivity.none || viewSensitive) &&\n', '', p),
  ('phone-visible-treatment', dart, '(sensitivity != ItemSensitivity.treatment || chartsMedical)', 'true', p),
  ('phone-void-reason-who', dart, 'voidReasonShown: visible && voided && (isAuthor || isProgramAdmin)', 'voidReasonShown: visible && voided', p),
  ('phone-void-reason-voided', dart, 'voidReasonShown: visible && voided && (isAuthor || isProgramAdmin)', 'voidReasonShown: visible && (isAuthor || isProgramAdmin)', p),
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

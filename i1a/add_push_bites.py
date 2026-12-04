import json, sys
S, W = sys.argv[1], sys.argv[2]
path = f'{S}/bites.json'
bites = json.load(open(path, encoding='utf-8'))
have = {b['id'] for b in bites}
ts = 'services/api/src/push/messages.ts'
t = [{'runner': 'vitest', 'file': 'test/push-messages.test.ts'}]
new = [
  ('push-key-listed', ts, "  if (!(PUSH_MESSAGE_KEYS as readonly string[]).includes(key)) throw new RangeError('key');\n", '', t),
  ('push-list-fixed', ts, "export const PUSH_MESSAGE_KEYS = ['stock_alert', 'note_incomplete', 'tasks_due'] as const;", "export const PUSH_MESSAGE_KEYS = ['stock_alert', 'note_incomplete', 'tasks_due', 'patient_seen'] as const;", t),
  ('push-count-whole', ts, 'if (!Number.isSafeInteger(count) || count < 1)', 'if (count < 1)', t),
  ('push-count-positive', ts, 'if (!Number.isSafeInteger(count) || count < 1)', 'if (!Number.isSafeInteger(count))', t),
  ('push-singular-stock', ts, "n === 1 ? '1 supply item needs a restock.' : ", '', t),
  ('push-singular-note', ts, "n === 1 ? 'A note is waiting to be finished.' : ", '', t),
  ('push-singular-tasks', ts, "n === 1 ? '1 task due today' : ", '', t),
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

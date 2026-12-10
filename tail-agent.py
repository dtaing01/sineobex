import json, sys
path, n = sys.argv[1], int(sys.argv[2])
rows = []
with open(path) as f:
    for line in f:
        try:
            d = json.loads(line)
        except Exception:
            continue
        m = d.get('message') or {}
        role = m.get('role') or d.get('type')
        c = m.get('content')
        if isinstance(c, str):
            rows.append((role, 'text', c[:700]))
            continue
        for b in c or []:
            t = b.get('type')
            if t == 'text':
                rows.append((role, 'text', b['text'][:900]))
            elif t == 'tool_use':
                inp = b.get('input', {})
                s = inp.get('command') or inp.get('file_path') or json.dumps(inp)[:300]
                rows.append((role, 'tool_use', (inp.get('description','') + ' :: ' + str(s))[:600]))
            elif t == 'tool_result':
                cc = b.get('content')
                if isinstance(cc, list):
                    cc = ' '.join(x.get('text','') for x in cc if isinstance(x, dict))
                rows.append((role, 'result', str(cc)[:500]))
for r in rows[-n:]:
    print(f"--- [{r[0]}/{r[1]}] {r[2]}")

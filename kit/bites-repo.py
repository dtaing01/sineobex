#!/usr/bin/env python3
"""Phase 6's landed bites, in the form tools/bites.mjs reads, for docs/plan/phase-6-*/bites/.

  python3 -I bites-repo.py <scratchpad> <outdir>

Wave 1's (I0-sweep's) were written for an earlier runner: one vitest file and a -t pattern each, some
with two edits; the runner takes one edit, so a two-edit bite is kept, retired, with its edits in a
note. Wave 2's are its landing's file with the four that read FAIL by the strict runner narrowed
(x-no-v5-step to the narrowed bite; h-b9 to h-b11 without the fault card test, which threw a
StateError). Scratch provenance ('from', 'was') is dropped; notes are kept."""
import json, re, sys, pathlib
S, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
KEEP = ('id', 'file', 'old', 'new', 'tests', 'retired', 'note', 'repointed', 'retested')

def clean(b):
    return {k: b[k] for k in KEEP if k in b}

def dump(name, bites):
    ids = [b['id'] for b in bites]
    assert len(ids) == len(set(ids)), name
    for b in bites:
        assert b['file'] and isinstance(b['old'], str) and b['old'] and isinstance(b['new'], str), b['id']
        assert b['tests'] and all(t['runner'] in ('vitest', 'flutter') and t['file'] for t in b['tests']), b['id']
    (OUT / name).write_text(json.dumps(bites, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    print(name, len(bites), 'bites,', sum('retired' in b for b in bites), 'retired')

# Wave 1: I0-sweep.
w1, seen = [], set()
for f in sorted((S / 'p6/i0-sweep').glob('bites-*.json')):
    for x in json.load(open(f, encoding='utf-8')):
        slug = 'w1-' + re.sub(r'[^a-z0-9]+', '-', x['name'].lower()).strip('-')[:56].rstrip('-')
        n, i = slug, 2
        while n in seen:
            n, i = f'{slug}-{i}', i + 1
        seen.add(n)
        b = {'id': n, 'file': x['file']}
        if 'edits' in x and len(x['edits']) > 1:
            b['old'], b['new'] = x['edits'][0]
            b['tests'] = [{'runner': 'vitest', 'file': x['test'], 'name': x['pattern']}]
            b['retired'] = (f'Takes {len(x["edits"])} edits at once, and the runner takes one; it bit, '
                            'with its edits together, under the earlier runner when wave 1 landed.')
            b['note'] = x['name'] + '. Its other edits: ' + json.dumps(x['edits'][1:], ensure_ascii=False)
        else:
            old, new = x['edits'][0] if 'edits' in x else (x['old'], x['new'])
            b.update(old=old, new=new, tests=[{'runner': 'vitest', 'file': x['test'], 'name': x['pattern']}],
                     note=x['name'])
        w1.append(b)
dump('i0-sweep.json', w1)

# Wave 2: I0-held and IF-ring with their fix rounds.
w2 = json.load(open(S / 'p6/coord-w2/final/bites.json', encoding='utf-8'))
narrow = json.load(open(S / 'p6/coord-w2/final/bites-v5-narrow.json', encoding='utf-8'))
out = []
for b in w2:
    if b['id'] == 'x-no-v5-step':
        nb = dict(narrow[0])
        nb['note'] = ('Narrowed from x-no-v5-step, whose whole-file run threw a SqliteException '
                      'rather than failing an assertion.')
        out.append(clean(nb))
        continue
    if b['id'] in ('h-b9-threshold-4', 'h-b10-snapshot-without-faults', 'h-b11-no-fault-state'):
        b = dict(b)
        kept = [t for t in b['tests'] if t['file'] != 'test/features/encounters/needs_attention_fault_test.dart']
        assert kept and len(kept) < len(b['tests']), b['id']
        b['tests'] = kept
        b['note'] = ('Narrowed: the fault card test threw a StateError with this rule out rather than '
                     'failing an assertion; the sync test that bites is kept.')
    out.append(clean(b))
dump('i0-held-and-if-ring.json', out)

# Wave 3's I1a.
dump('i1a.json', [clean(b) for b in json.load(open(S / 'p6/coord-w3/i1a-bites.json', encoding='utf-8'))])

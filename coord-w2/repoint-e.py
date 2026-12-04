#!/usr/bin/env python3
"""Writes the bites to re-run on the merged head: the e set's ring bites (r-*, x-*) with r-above
re-pointed to the root's new build, and the s and h bites whose file or tests changed since 0386cf7.

usage: repoint-e.py <e bites.json> <s bites.json> <anchors.out> <out-ring.json> <out-sync.json>
"""
import json, sys

e_path, s_path, anchors_path, out_ring, out_sync = sys.argv[1:]

OLD_ABOVE = (
    "          Actions(\n"
    "            actions: _keys,\n"
    "            child: FocusTraversalGroup(\n"
    "              policy: _traversal,\n"
    "              onFocusNodeCreated: (node) => _group = node,\n"
    "              child: ScrollConfiguration(behavior: _scrolling!, child: widget.child),\n"
    "            ),\n"
    "          ),\n"
    "          Positioned.fill(\n"
    "            child: _Ring(key: FocusRing.ringKey, moved: _moved, colors: c, screen: screen),\n"
    "          ),\n"
)
NEW_ABOVE = (
    "          Positioned.fill(\n"
    "            child: _Ring(key: FocusRing.ringKey, moved: _moved, colors: c, screen: screen),\n"
    "          ),\n"
    "          Actions(\n"
    "            actions: _keys,\n"
    "            child: FocusTraversalGroup(\n"
    "              policy: _traversal,\n"
    "              onFocusNodeCreated: (node) => _group = node,\n"
    "              child: ScrollConfiguration(behavior: _scrolling!, child: widget.child),\n"
    "            ),\n"
    "          ),\n"
)

touching = set()
for line in open(anchors_path, encoding='utf-8'):
    parts = line.rstrip('\n').split('\t')
    if len(parts) == 4 and parts[3] == 'touches=yes':
        touching.add((parts[0], parts[1]))

ring, sync = [], []
for b in json.load(open(e_path, encoding='utf-8')):
    if b['id'].startswith(('r-', 'x-')):
        if b['id'] == 'r-above':
            b = dict(b, old=OLD_ABOVE, new=NEW_ABOVE)
        ring.append(b)
    elif ('w2-bites3/bites.json', b['id']) in touching:
        sync.append(b)
for b in json.load(open(s_path, encoding='utf-8')):
    if ('w2-bites3/bites-s-landed.json', b['id']) in touching:
        sync.append(b)

json.dump(ring, open(out_ring, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
json.dump(sync, open(out_sync, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
print(f'ring {len(ring)}: {" ".join(b["id"] for b in ring)}')
print(f'sync {len(sync)}: {" ".join(b["id"] for b in sync)}')

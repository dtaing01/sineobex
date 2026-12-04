#!/usr/bin/env python3
"""Adds or replaces bites (by id) in a bites file. usage: addbite.py <bites.json> < items.json
The items are a JSON list; each must name a file and an old text found exactly once in it."""
import json, os, sys
path = sys.argv[1]
root = '/home/user/sineobex/.claude/worktrees/p6-i1a'
bites = json.load(open(path)) if os.path.exists(path) else []
for item in json.load(sys.stdin):
    text = open(os.path.join(root, item['file']), encoding='utf-8').read()
    n = text.count(item['old'])
    if n != 1:
        sys.exit(f"{item['id']}: old text found {n} times in {item['file']}")
    if item['old'] == item['new']:
        sys.exit(f"{item['id']}: new is old")
    bites = [b for b in bites if b['id'] != item['id']] + [item]
json.dump(bites, open(path, 'w'), indent=2, ensure_ascii=False)
open(path, 'a').write('\n')
print(len(bites), 'bites')

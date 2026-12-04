#!/usr/bin/env python3
"""Re-points the three bites whose anchors later commits rewrote: S1's two in devices.ts (S2 and S3
then returned the stored hash) and IF-ring's r-above (R1 wrapped the child in the root's traversal
group). Writes w2fix-s's list as bites-landed.json beside this script and updates bites.json here.
Each new anchor takes out the same rule its bite took out."""
import json, os

HERE = os.path.dirname(os.path.abspath(__file__))
S = '<scratch>'

FIX_S = {
    's1-api-heldFor': ('  return held !== undefined && sameChange(held, change) ? held.valueHash : null;',
                       '  return held !== undefined ? held.valueHash : null;'),
    's1-api-recordAudit': ("    return mine && existing.status === 'accepted' && sameChange(existing, change)\n",
                           "    return mine && existing.status === 'accepted'\n"),
}
RING_CHILD = ('          Actions(\n            actions: _keys,\n'
              '            child: FocusTraversalGroup(policy: _traversal, child: widget.child),\n          ),\n')
RING_PAINTER = ('          Positioned.fill(\n'
                '            child: _Ring(key: FocusRing.ringKey, moved: _moved, colors: c, screen: screen),\n'
                '          ),\n')
EARLIER = {'r-above': (RING_CHILD + RING_PAINTER, RING_PAINTER + RING_CHILD)}


def repoint(src, dst, table):
    bites = json.load(open(src, encoding='utf-8'))
    for b in bites:
        if b['id'] in table:
            b['old'], b['new'] = table[b['id']]
    json.dump(bites, open(dst, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


repoint(f'{S}/p6/w2fix-s/bites.json', f'{HERE}/bites-s-landed.json', FIX_S)
repoint(f'{HERE}/bites.json', f'{HERE}/bites.json', EARLIER)
print('ok')

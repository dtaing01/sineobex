"""Adds phase 6's three preset fields to preset-bodies.json and preset-rules.json, by text.

preset-bodies.json holds numbers written as they are (1e2, 3.0, 1e400) that a JSON rewrite would
change, so every edit here is to its lines, never a dump.
"""
import json
import re
import sys

root = sys.argv[1]
bodies_path = f'{root}/packages/contract/test-vectors/preset-bodies.json'
rules_path = f'{root}/packages/contract/test-vectors/preset-rules.json'

FILLED = {
    'item': '{"allergenTerms": [], "sensitivity": "none"}',
    'settings': '{"recountDays": null}',
}
CAT = '00000000-0000-4000-8000-00000000c001'


def item(name, extra, unit='each', medical='false', capture='false', result='null'):
    return (
        f'{{"name": "{name}", "categoryId": "{CAT}", "unit": "{unit}", "medical": {medical}, '
        f'"captureLot": {capture}, "result": {result}{extra}}}'
    )


def settings(extra, on='false', days='90'):
    return f'{{"name": "Team settings", "bagMinimumsOn": {on}, "newBagMinimums": [], "problemCheckDays": {days}{extra}}}'


def case(name, kind, body, tail=None):
    lines = ['    {', f'      "name": "{name}",', f'      "kind": "{kind}",']
    if tail is None:
        lines.append(f'      "body": {body}')
    else:
        lines.append(f'      "body": {body},')
        lines.append(f'      {tail}')
    lines.append('    },')
    return lines


def words(n, prefix='w'):
    return '[' + ', '.join(f'"{prefix}{i:02d}"' for i in range(1, n + 1)) + ']'


LONG60 = 'Demo: ' + 'a' * 54
LONG61 = 'Demo: ' + 'a' * 55
assert len(LONG60) == 60 and len(LONG61) == 61
TWENTY = '["Fe", "' + LONG60 + '", ' + ', '.join(f'"w{i:02d}"' for i in range(3, 21)) + ']'
assert len(json.loads(TWENTY)) == 20

VALID_ITEMS = [
    *case(
        'an item with allergy words, its sensitivity left out',
        'item',
        item('Demo: Doxycycline 100 mg', ', "allergenTerms": ["tetracycline", "Demo: doxy"]', unit='tablet', medical='true'),
        '"filled": {"sensitivity": "none"}',
    ),
    *case(
        'an item marked sensitive, its allergy words left out',
        'item',
        item(
            'Demo: Pregnancy test',
            ', "sensitivity": "sensitive"',
            unit='test',
            medical='true',
            result='{"type": "choice", "options": ["Positive", "Negative"]}',
        ),
        '"filled": {"allergenTerms": []}',
    ),
    *case(
        'an item marked treatment, with no allergy words',
        'item',
        item('Demo: Treatment tablet', ', "allergenTerms": [], "sensitivity": "treatment"', unit='tablet', medical='true', capture='true'),
    ),
    *case(
        'twenty allergy words, the shortest of 2 characters and the longest of 60',
        'item',
        item('Demo: Many words', f', "allergenTerms": {TWENTY}, "sensitivity": "none"'),
    ),
    *case(
        'an allergy word of several words, and one word twice',
        'item',
        item('Demo: Gloves', ', "allergenTerms": ["sulfa drugs", "latex", "latex"], "sensitivity": "none"'),
    ),
]

VALID_SETTINGS = [
    *case('recounts due after 7 days, the shortest window', 'settings', settings(', "recountDays": 7', on='true')),
    *case('recounts due after 365 days, the longest window', 'settings', settings(', "recountDays": 365')),
    *case('recounts off, written as null', 'settings', settings(', "recountDays": null')),
]

VALID_NUMBERS = [
    *case('a recount window of 3.0e1', 'settings', settings(', "recountDays": 3.0e1')),
]

INVALID_ITEMS = [
    *case('an allergy word of one character', 'item', item('Demo: Gloves', ', "allergenTerms": ["Demo: latex", "D"]'), '"paths": ["allergenTerms.1"]'),
    *case('an empty allergy word', 'item', item('Demo: Gloves', ', "allergenTerms": [""]'), '"paths": ["allergenTerms.0"]'),
    *case('an allergy word of 61 characters', 'item', item('Demo: Gloves', f', "allergenTerms": ["{LONG61}"]'), '"paths": ["allergenTerms.0"]'),
    *case('an allergy word with a space after it', 'item', item('Demo: Gloves', ', "allergenTerms": ["Demo: latex "]'), '"paths": ["allergenTerms.0"]'),
    *case('an allergy word that is a number', 'item', item('Demo: Gloves', ', "allergenTerms": ["Demo: latex", 12]'), '"paths": ["allergenTerms.1"]'),
    *case('twenty-one allergy words', 'item', item('Demo: Gloves', f', "allergenTerms": {words(21)}'), '"paths": ["allergenTerms"]'),
    *case('allergy words written as one text', 'item', item('Demo: Gloves', ', "allergenTerms": "Demo: latex"'), '"paths": ["allergenTerms"]'),
    *case('allergy words of null: none is an empty list', 'item', item('Demo: Gloves', ', "allergenTerms": null'), '"paths": ["allergenTerms"]'),
    *case('a sensitivity that is none of the three', 'item', item('Demo: Gloves', ', "sensitivity": "secret"'), '"paths": ["sensitivity"]'),
    *case('a sensitivity in capitals', 'item', item('Demo: Gloves', ', "sensitivity": "Sensitive"'), '"paths": ["sensitivity"]'),
    *case('a sensitivity written as true, as a flag’s sensitive is', 'item', item('Demo: Gloves', ', "sensitivity": true'), '"paths": ["sensitivity"]'),
    *case('a sensitivity of null: none is a level of its own', 'item', item('Demo: Gloves', ', "sensitivity": null'), '"paths": ["sensitivity"]'),
]

INVALID_SETTINGS = [
    *case('a recount window of 6 days', 'settings', settings(', "recountDays": 6'), '"paths": ["recountDays"]'),
    *case('a recount window of 366 days', 'settings', settings(', "recountDays": 366'), '"paths": ["recountDays"]'),
    *case('a recount window of 0: off is null', 'settings', settings(', "recountDays": 0'), '"paths": ["recountDays"]'),
    *case('a recount window written as false: off is null', 'settings', settings(', "recountDays": false'), '"paths": ["recountDays"]'),
    *case('a recount window that is not whole', 'settings', settings(', "recountDays": 30.5'), '"paths": ["recountDays"]'),
    *case('a recount window written as text', 'settings', settings(', "recountDays": "30"'), '"paths": ["recountDays"]'),
]


def insert_after_case(lines, name, new):
    """Inserts `new` (whole cases, each ending '    },') after the case named `name`."""
    at = next(i for i, l in enumerate(lines) if l == f'      "name": "{name}",')
    end = next(i for i in range(at, len(lines)) if lines[i] in ('    },', '    }'))
    if lines[end] == '    }':
        # The array's last case: the new ones follow it, the last of them closing the array.
        lines[end] = '    },'
        new = new[:-1] + ['    }']
    lines[end + 1:end + 1] = new


with open(bodies_path, encoding='utf-8') as f:
    text = f.read()
lines = text.split('\n')

# 1. Every valid and unknown-field case of an item or the settings reads with the new defaults.
section = None
i = 0
starts = {'  "valid": [': 'valid', '  "invalid": [': 'invalid', '  "unknownFields": [': 'unknownFields', '  "unknownKinds": [': 'unknownKinds'}
while i < len(lines):
    line = lines[i]
    if line in starts:
        section = starts[line]
    if section in ('valid', 'unknownFields') and line == '    {':
        end = next(j for j in range(i, len(lines)) if lines[j] in ('    },', '    }'))
        block = lines[i:end]
        kind = next(re.match(r'      "kind": "([a-z_]+)",', l).group(1) for l in block if l.startswith('      "kind"'))
        if kind in FILLED:
            assert not any(l.startswith('      "filled"') for l in block), block
            lines[end - 1] += ','
            lines.insert(end, f'      "filled": {FILLED[kind]}')
            end += 1
        i = end
    i += 1

# 2. The new cases.
insert_after_case(lines, 'result options that differ only past their first letters', VALID_ITEMS)
insert_after_case(lines, 'the longest window and a template of 200 lines', VALID_SETTINGS)
insert_after_case(lines, 'a window of 3.65e2', VALID_NUMBERS)
insert_after_case(lines, 'a number result with a unit of 21 characters', INVALID_ITEMS)
insert_after_case(lines, 'a window written as text', INVALID_SETTINGS)

# 3. The note says what the fields are.
note = lines[1]
edits = [
    (
        "a bundle's prompt and a flag's criteria default to the empty string, which means none.",
        "a bundle's prompt and a flag's criteria default to the empty string, which means none; an item's "
        "allergenTerms to none, the empty list, and its sensitivity to none; the settings' recountDays to "
        "null, which means off. Those three phase 6 added (its design 4.3), so every body written before "
        "them reads as one written since, with the defaults its version reads them with.",
    ),
    (
        "or {type: number, unit: 1 to 20}. bundle:",
        "or {type: number, unit: 1 to 20}; allergenTerms 0 to 20 texts of 2 to 60, the words the allergy "
        "check matches besides the item's name (a text of several words is one run of them; the same text "
        "twice is kept); sensitivity none, sensitive or treatment, how the item's orders are read. bundle:",
    ),
    (
        "problemCheckDays a whole number from 7 to 365. Ids are made up;",
        "problemCheckDays a whole number from 7 to 365; recountDays null (off) or a whole number from 7 to "
        "365, the days a location may go uncounted before it is due a recount (0 is not off). Ids are made up;",
    ),
]
for old, new in edits:
    assert note.count(old) == 1, old
    note = note.replace(old, new)
lines[1] = note

out = '\n'.join(lines)
json.loads(out)
with open(bodies_path, 'w', encoding='utf-8') as f:
    f.write(out)

# preset-rules.json: changedFixedFields reads a lowered sensitivity, and nothing else new.
with open(rules_path, encoding='utf-8') as f:
    rules = f.read().split('\n')


def body(sensitivity=None, terms=None, unit='tablet'):
    extra = ''
    if terms is not None:
        extra += f', "allergenTerms": {terms}'
    if sensitivity is not None:
        extra += f', "sensitivity": "{sensitivity}"'
    return (
        f'{{"name": "Demo: Pregnancy test", "categoryId": "{CAT}", "unit": "{unit}", "medical": true, '
        f'"captureLot": false, "result": null{extra}}}'
    )


def rule_case(name, kind, before, after, expected):
    return [
        '      {',
        f'        "name": "{name}",',
        f'        "input": {{"kind": "{kind}", "before": {before}, "after": {after}}},',
        f'        "expected": {expected}',
        '      },',
    ]


def settings_body(recount):
    return f'{{"name": "Team settings", "bagMinimumsOn": false, "newBagMinimums": [], "problemCheckDays": 90, "recountDays": {recount}}}'


RULE_CASES = [
    *rule_case('an item made sensitive: a mark may be raised', 'item', body('none', '[]'), body('sensitive', '[]'), '[]'),
    *rule_case('an item raised from sensitive to treatment', 'item', body('sensitive', '[]'), body('treatment', '[]'), '[]'),
    *rule_case('an item raised from none to treatment', 'item', body('none', '[]'), body('treatment', '[]'), '[]'),
    *rule_case('a sensitive item lowered to none', 'item', body('sensitive', '[]'), body('none', '[]'), '["sensitivity"]'),
    *rule_case('a treatment item lowered to sensitive', 'item', body('treatment', '[]'), body('sensitive', '[]'), '["sensitivity"]'),
    *rule_case('a treatment item lowered to none', 'item', body('treatment', '[]'), body('none', '[]'), '["sensitivity"]'),
    *rule_case(
        'an item written before sensitivity joined its body reads as none, so it may be made sensitive',
        'item', body(), body('sensitive', '[]'), '[]',
    ),
    *rule_case(
        'an item written before sensitivity joined its body, given none: nothing fixed',
        'item', body(), body('none', '[]'), '[]',
    ),
    *rule_case(
        'a sensitive item whose new body leaves its sensitivity out reads as none: lowered',
        'item', body('sensitive', '[]'), body(), '["sensitivity"]',
    ),
    *rule_case(
        'an item whose unit changes and whose mark is lowered: the unit, then the sensitivity',
        'item', body('treatment', '[]'), body('sensitive', '[]', unit='strip'), '["unit", "sensitivity"]',
    ),
    *rule_case(
        'an item whose allergy words change: nothing fixed',
        'item', body('sensitive', '[]'), body('sensitive', '["tetracycline"]'), '[]',
    ),
    *rule_case('settings whose recount window is set: nothing fixed', 'settings', settings_body('null'), settings_body('30'), '[]'),
]

at = next(i for i, l in enumerate(rules) if l == '        "name": "an item whose unit and result both change, in that order",')
end = next(i for i in range(at, len(rules)) if rules[i] == '      },')
rules[end + 1:end + 1] = RULE_CASES

note = rules[1]
old = 'none for bundle, condition_supply_map, bag and settings.'
new = (
    'none for bundle, condition_supply_map, bag and settings. Then the fields that may be raised but never '
    'lowered, when `after` holds a lower level than `before`: item sensitivity, whose levels are none, '
    'sensitive and treatment (phase 6 design 4.3; D155), lowering it would show past orders to readers they '
    'were hidden from. A body written before the field joined its kind holds none of it and reads as its '
    'default, the lowest level, as the schema reads it; so does an `after` that leaves it out. Raising it is '
    'no fixed change: a platform version that raises it is taken in place by a copy the team never edited.'
)
assert note.count(old) == 1
rules[1] = note.replace(old, new)

out = '\n'.join(rules)
json.loads(out)
with open(rules_path, 'w', encoding='utf-8') as f:
    f.write(out)
print('ok')

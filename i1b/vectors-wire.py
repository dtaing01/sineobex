import json, copy, sys
p = sys.argv[1]
raw = open(p, encoding='utf-8').read()
d = json.loads(raw)
P = '5eed0000-0000-4000-8000-000000000001'
E = '0e0e0000-0000-4000-8000-000000000001'
N = 'a0a00000-0000-4000-8000-000000000001'
ITEM = '17e00000-0000-4000-8000-000000000001'
BAG = 'ba900000-0000-4000-8000-000000000001'
OUT = '0a700000-0000-4000-8000-000000000001'
BUNDLE = 'b0d1e000-0000-4000-8000-000000000001'
MAP = '3a900000-0000-4000-8000-000000000001'
AL1 = 'a11e0000-0000-4000-8000-000000000001'
AL2 = 'a11e0000-0000-4000-8000-000000000002'
ICE = '\U0001F9CA'

def order(**kw):
    v = {
        'encounterId': E, 'itemId': ITEM, 'itemVersion': 1, 'quantity': 2, 'locationId': BAG,
        'outingId': OUT, 'source': 'manual', 'bundleId': None, 'bundleVersion': None, 'mapId': None,
        'noteId': None, 'labResult': None, 'lot': None, 'expiry': None, 'allergyOverride': None,
    }
    v.update(kw)
    return v

def alert(**kw):
    v = {'patientId': P, 'kind': 'safety', 'text': 'Demo: dog at the camp, approach from the road', 'sensitive': False}
    v.update(kw)
    return v

enc = [{'entity': 'encounter', 'id': E}]
enc_note = enc + [{'entity': 'encounter_note', 'id': N}]
pat = [{'entity': 'patient', 'id': P}]

valid = [
    ('an item given from a bag on today’s outing', 'encounter_order', 'create', None, order(), enc),
    ('an item given from team stock with no outing', 'encounter_order', 'create', None, order(locationId=None, outingId=None), enc),
    ('a line a bundle suggested', 'encounter_order', 'create', None, order(source='bundle', bundleId=BUNDLE, bundleVersion=3), enc),
    ('a line a field supply map suggested, with the note it fired on', 'encounter_order', 'create', None, order(source='mapping', mapId=MAP, noteId=N), enc_note),
    ('a test with its result', 'encounter_order', 'create', None, order(quantity=1, labResult='Positive'), enc),
    ('a test whose result was left empty, which is none given', 'encounter_order', 'create', None, order(quantity=1, labResult=''), enc),
    ('a test with a result of 120 astral characters, 240 UTF-16 units', 'encounter_order', 'create', None, order(quantity=1, labResult=ICE * 120), enc),
    ('an item with its lot and expiry', 'encounter_order', 'create', None, order(lot='Demo-LOT-7', expiry='2027-03-31'), enc),
    ('an item given at the most an order takes', 'encounter_order', 'create', None, order(quantity=999), enc),
    ('an item given past an allergy, with the reason', 'encounter_order', 'create', None,
     order(allergyOverride={'allergyIds': [AL1, AL2], 'reason': 'Demo: reaction was a rash years ago, patient asked'}), enc),
    ('an override whose reason is three astral characters', 'encounter_order', 'create', None,
     order(allergyOverride={'allergyIds': [AL1], 'reason': ICE * 3}), enc),
    ('an override whose reason has a next-line character (U+0085) inside it', 'encounter_order', 'create', None,
     order(allergyOverride={'allergyIds': [AL1], 'reason': 'Demo: one\u0085two'}), enc),
    ('an override naming 30 allergies', 'encounter_order', 'create', None,
     order(allergyOverride={'allergyIds': ['a11e0000-0000-4000-8000-%012d' % i for i in range(1, 31)], 'reason': 'Demo: asked twice'}), enc),
    ('an order voided', 'encounter_order', 'set', 'voided', {'reason': 'Wrong bag'}, []),
    ('an order voided with a reason of 300 astral characters', 'encounter_order', 'set', 'voided', {'reason': ICE * 300}, []),
    ('a safety alert', 'patient_alert', 'create', None, alert(), pat),
    ('a sensitive clinical alert', 'patient_alert', 'create', None, alert(kind='clinical', text='Demo: on a taper, check before giving anything', sensitive=True), pat),
    ('an alert of one character', 'patient_alert', 'create', None, alert(kind='other', text='x'), pat),
    ('an alert of 200 astral characters, 400 UTF-16 units', 'patient_alert', 'create', None, alert(text=ICE * 200), pat),
    ('an alert with a next-line character (U+0085) inside it', 'patient_alert', 'create', None, alert(text='Demo: one\u0085two'), pat),
    ('an alert ended', 'patient_alert', 'set', 'ended', {'reason': 'Demo: moved indoors'}, []),
    ('an alert ended with a reason of two letters and an astral character', 'patient_alert', 'set', 'ended', {'reason': 'ab' + ICE}, []),
]

def without(v, key):
    v = copy.deepcopy(v)
    del v[key]
    return v

invalid = [
    ('an order of none', 'encounter_order', 'create', None, order(quantity=0), {'paths': ['quantity']}),
    ('an order of a thousand', 'encounter_order', 'create', None, order(quantity=1000), {'paths': ['quantity']}),
    ('an order of half an item', 'encounter_order', 'create', None, order(quantity=1.5), {'paths': ['quantity']}),
    ('an order of an item at version 0', 'encounter_order', 'create', None, order(itemVersion=0), {'paths': ['itemVersion']}),
    ('an order without its bag key', 'encounter_order', 'create', None, without(order(), 'locationId'), {'paths': ['locationId']}),
    ('an order naming no visit', 'encounter_order', 'create', None, order(encounterId='V1'), {'paths': ['encounterId']}),
    ('an order from nowhere it can come from', 'encounter_order', 'create', None, order(source='suggested'), {'paths': ['source']}),
    ('a bundle line without its version', 'encounter_order', 'create', None, order(source='bundle', bundleId=BUNDLE), {'paths': ['bundleVersion']}),
    ('a bundle version with no bundle', 'encounter_order', 'create', None, order(bundleVersion=2), {'paths': ['bundleVersion']}),
    ('a mapped line without its note', 'encounter_order', 'create', None, order(source='mapping', mapId=MAP), {'paths': ['noteId']}),
    ('a note with no map', 'encounter_order', 'create', None, order(noteId=N), {'paths': ['noteId']}),
    ('a result with a space after it', 'encounter_order', 'create', None, order(labResult='Positive '), {'paths': ['labResult']}),
    ('a result ending in a next-line character (U+0085)', 'encounter_order', 'create', None, order(labResult='Positive\u0085'), {'paths': ['labResult']}),
    ('a result of 121 characters', 'encounter_order', 'create', None, order(labResult='R' * 121), {'paths': ['labResult']}),
    ('a result of 121 astral characters', 'encounter_order', 'create', None, order(labResult=ICE * 121), {'paths': ['labResult']}),
    ('an empty lot', 'encounter_order', 'create', None, order(lot=''), {'paths': ['lot']}),
    ('a lot of 41 characters', 'encounter_order', 'create', None, order(lot='L' * 41), {'paths': ['lot']}),
    ('an expiry on a day that does not exist', 'encounter_order', 'create', None, order(expiry='2027-02-30'), {'paths': ['expiry']}),
    ('an expiry with a time', 'encounter_order', 'create', None, order(expiry='2027-03-31T00:00:00Z'), {'paths': ['expiry']}),
    ('an override naming no allergy', 'encounter_order', 'create', None, order(allergyOverride={'allergyIds': [], 'reason': 'Demo: asked twice'}), {'paths': ['allergyOverride.allergyIds']}),
    ('an override naming 31 allergies', 'encounter_order', 'create', None,
     order(allergyOverride={'allergyIds': ['a11e0000-0000-4000-8000-%012d' % i for i in range(1, 32)], 'reason': 'Demo: asked twice'}), {'paths': ['allergyOverride.allergyIds']}),
    ('an override naming one allergy twice', 'encounter_order', 'create', None, order(allergyOverride={'allergyIds': [AL1, AL1], 'reason': 'Demo: asked twice'}), {'paths': ['allergyOverride.allergyIds']}),
    ('an override naming one allergy twice in two cases', 'encounter_order', 'create', None, order(allergyOverride={'allergyIds': [AL1, AL1.upper()], 'reason': 'Demo: asked twice'}), {'paths': ['allergyOverride.allergyIds']}),
    ('an override with a reason too short', 'encounter_order', 'create', None, order(allergyOverride={'allergyIds': [AL1], 'reason': 'No'}), {'paths': ['allergyOverride.reason']}),
    ('an override whose reason is two astral characters, 4 UTF-16 units', 'encounter_order', 'create', None, order(allergyOverride={'allergyIds': [AL1], 'reason': ICE * 2}), {'paths': ['allergyOverride.reason']}),
    ('an override whose reason ends in a next-line character (U+0085)', 'encounter_order', 'create', None, order(allergyOverride={'allergyIds': [AL1], 'reason': 'Demo: asked twice\u0085'}), {'paths': ['allergyOverride.reason']}),
    ('an override with a key it does not know', 'encounter_order', 'create', None, order(allergyOverride={'allergyIds': [AL1], 'reason': 'Demo: asked twice', 'by': 'nurse'}), {'paths': ['allergyOverride']}),
    ('an order with a key it does not know', 'encounter_order', 'create', None, dict(order(), price=3), {'paths': ['']}),
    ('an order voided without a reason', 'encounter_order', 'set', 'voided', {}, {'paths': ['reason']}),
    ('an order voided with a reason too short', 'encounter_order', 'set', 'voided', {'reason': 'No'}, {'paths': ['reason']}),
    ('an order voided with a reason of 301 astral characters', 'encounter_order', 'set', 'voided', {'reason': ICE * 301}, {'paths': ['reason']}),
    ('an order voided with a reason ending in a next-line character (U+0085)', 'encounter_order', 'set', 'voided', {'reason': 'Wrong bag\u0085'}, {'paths': ['reason']}),
    ('an alert of no kind it can be', 'patient_alert', 'create', None, alert(kind='urgent'), {'paths': ['kind']}),
    ('an alert with no text', 'patient_alert', 'create', None, alert(text=''), {'paths': ['text']}),
    ('an alert with a space before it', 'patient_alert', 'create', None, alert(text=' Demo: dog at the camp'), {'paths': ['text']}),
    ('an alert ending in a next-line character (U+0085)', 'patient_alert', 'create', None, alert(text='Demo: dog at the camp\u0085'), {'paths': ['text']}),
    ('an alert that is only a next-line character (U+0085)', 'patient_alert', 'create', None, alert(text='\u0085'), {'paths': ['text']}),
    ('an alert of 201 characters', 'patient_alert', 'create', None, alert(text='A' * 201), {'paths': ['text']}),
    ('an alert of 201 astral characters', 'patient_alert', 'create', None, alert(text=ICE * 201), {'paths': ['text']}),
    ('an alert that does not say whether it is sensitive', 'patient_alert', 'create', None, without(alert(), 'sensitive'), {'paths': ['sensitive']}),
    ('an alert for no patient', 'patient_alert', 'create', None, alert(patientId='P1'), {'paths': ['patientId']}),
    ('an alert with a key it does not know', 'patient_alert', 'create', None, dict(alert(), colour='red'), {'paths': ['']}),
    ('an alert ended without a reason', 'patient_alert', 'set', 'ended', {}, {'paths': ['reason']}),
    ('an alert ended with a reason of a letter and an astral character', 'patient_alert', 'set', 'ended', {'reason': 'a' + ICE}, {'paths': ['reason']}),
    ('an alert ended with a reason of 301 characters', 'patient_alert', 'set', 'ended', {'reason': 'E' * 301}, {'paths': ['reason']}),
]

have = {c['name'] for c in d['valid'] + d['invalid']}
for name, entity, op, field, value, parents in valid:
    assert name not in have, name
    c = {'name': name, 'entity': entity, 'op': op}
    if field: c['field'] = field
    c['value'] = value
    c['parents'] = parents
    d['valid'].append(c)
for name, entity, op, field, value, expect in invalid:
    assert name not in have, name
    c = {'name': name, 'entity': entity, 'op': op}
    if field: c['field'] = field
    c['value'] = value
    c['expect'] = expect
    d['invalid'].append(c)
d['note'] += (" Phase 6 (design 6.1, 6.2) adds the order and the patient alert. An order names its visit, its"
  " item and the version the phone held, a quantity of 1 to 999, the bag (null is team stock) and the"
  " outing, where a suggested line came from (a bundle with its version and a map with the note it fired"
  " on, each both or neither), its result (an empty one is none given), lot, expiry (a real day) and an"
  " override of 1 to 30 allergies, each once whatever its case, with a reason of 3 to 300; every key is"
  " sent, null where it says nothing. Its parents are its visit and, for a mapped line, its note. Its one"
  " field, voided, and an alert's, ended, take a retraction, as a referral's. An alert names its patient,"
  " a kind (safety, clinical or other), a text of 1 to 200 and whether it is sensitive, which is never"
  " left out. Which item, bag and result a team holds, and a note of another visit, are the order rule's"
  " (unknown_item, unknown_bag, result_invalid, result_missing, note_other_visit), not these schemas'.")
out = json.dumps(d, ensure_ascii=False, indent=2) + '\n'
out = out.replace('\u0085', '\\u0085')
open(p, 'w', encoding='utf-8').write(out)
print(len(d['valid']), len(d['invalid']))

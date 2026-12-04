# Review B of I1a: models_test.dart's pin of preset-bodies.json, worked out without Dart: the file
# read as Dart's jsonDecode reads it (an integer literal an int, any other number a double, one too
# big a double at infinity), less its note, written back as Dart's jsonEncode writes it (a double
# with ".0" when whole, a lone surrogate escaped, Infinity through toEncodable as the text
# "Infinity"), then sha256. Usage: python3 pin-by-hand.py <preset-bodies.json>
import hashlib, json, math, re, sys


class D(float):
    pass


def parse_float(s):
    return D(float(s))


def parse_int(s):
    v = int(s)
    return v if -(2**63) <= v < 2**63 else D(float(s))


def dart_double(x):
    if math.isinf(x):
        return None  # toEncodable: '$number'
    if x == 0:
        return '-0.0' if math.copysign(1, x) < 0 else '0.0'
    if x == int(x) and abs(x) < 1e21:
        return str(int(x)) + '.0'
    r = repr(float(x))
    return re.sub(r'e([+-])0*(\d)', lambda m: 'e' + ('-' if m.group(1) == '-' else '+') + m.group(2), r)


LONE = re.compile('[\ud800-\udfff]')


def enc_str(s):
    return LONE.sub(lambda m: '\\u%04x' % ord(m.group(0)), json.dumps(s, ensure_ascii=False))


def enc(v):
    if v is None:
        return 'null'
    if v is True:
        return 'true'
    if v is False:
        return 'false'
    if isinstance(v, D):
        s = dart_double(v)
        return enc_str('Infinity' if v > 0 else '-Infinity') if s is None else s
    if isinstance(v, int):
        return str(v)
    if isinstance(v, str):
        return enc_str(v)
    if isinstance(v, list):
        return '[' + ','.join(enc(x) for x in v) + ']'
    if isinstance(v, dict):
        return '{' + ','.join(enc_str(k) + ':' + enc(x) for k, x in v.items()) + '}'
    raise TypeError(type(v))


src = open(sys.argv[1], encoding='utf-8').read()
data = json.loads(src, parse_float=parse_float, parse_int=parse_int, parse_constant=lambda c: D(float(c)))
data.pop('note', None)
out = enc(data)
print(hashlib.sha256(out.encode('utf-8', 'surrogatepass')).hexdigest())

# Builds the controller probe: a copy of apps/mobile/test/sync/sync_controller_test.dart with the
# probe's case, a push that carries another value for the changes in zzFault, and a log of the
# hand-over's answers. Usage: make-controller-probe.py <worktree> <probe dir>
import sys, os
wt, probes = sys.argv[1], sys.argv[2]
src = open(os.path.join(wt, 'apps/mobile/test/sync/sync_controller_test.dart')).read()
case = open(os.path.join(probes, 'zz_ver3_controller_case.dart.part')).read()
src = src.replace("import '../auth/fakes.dart';", "import 'package:sineobex_field/sync/entities.dart';\n\nimport '../auth/fakes.dart';\nimport '../presets/platform_presets.dart';", 1)
old_team = "SineobexApi(_OtherHash(_Held(Uplink(server.transportFor(userId, teamId), log: requests), holds), otherHash)),"
assert old_team in src
src = src.replace(old_team, "SineobexApi(_ZzFault(_OtherHash(_Held(Uplink(server.transportFor(userId, teamId), log: requests), holds), otherHash))),", 1)
old_dev = "deviceApi: SineobexApi(Uplink(server.transportFor('', ''), log: requests)),"
assert old_dev in src
src = src.replace(old_dev, "deviceApi: SineobexApi(_ZzAnswers(Uplink(server.transportFor('', ''), log: requests))),", 1)
lines = src.split('\n')
# main's closing brace: the first line that is exactly "}" before the first top-level class.
first_class = next(i for i, l in enumerate(lines) if l.startswith('class '))
close = max(i for i in range(first_class) if lines[i] == '}')
lines.insert(close, case)
extra = '''
final zzFault = <String, Object?>{};
final zzAnswers = <Object?>[];

/// The push carries another value, under its hash, for each change in [zzFault].
class _ZzFault implements ApiTransport {
  _ZzFault(this.inner);
  final ApiTransport inner;

  @override
  Future<Object?> send(String method, String path, {Map<String, String>? query, Object? body}) {
    if (path != '/v1/sync/push' || zzFault.isEmpty) return inner.send(method, path, query: query, body: body);
    final copy = jsonDecode(jsonEncode(body)) as Map<String, Object?>;
    for (final c in (copy['changes']! as List<Object?>).cast<Map<String, Object?>>()) {
      final v = zzFault[c['changeId']];
      if (v != null) {
        c['value'] = v;
        c['valueHash'] = valueHash(v);
      }
    }
    return inner.send(method, path, query: query, body: copy);
  }
}

/// Keeps each hand-over's answer.
class _ZzAnswers implements ApiTransport {
  _ZzAnswers(this.inner);
  final ApiTransport inner;

  @override
  Future<Object?> send(String method, String path, {Map<String, String>? query, Object? body}) async {
    final a = await inner.send(method, path, query: query, body: body);
    if (path.endsWith('/quarantine')) zzAnswers.add(jsonDecode(jsonEncode(a)));
    return a;
  }
}
'''
out = '\n'.join(lines) + extra
open(os.path.join(wt, 'apps/mobile/test/sync/zz_ver3_controller_test.dart'), 'w').write(out)
print('written')

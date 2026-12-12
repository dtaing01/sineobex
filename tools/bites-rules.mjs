// Rules for tools/bites.mjs: what a bites file must hold, how a rule is taken out of a file, and
// how what vitest and flutter reported is read as a verdict. Nothing here runs a test or touches a
// file (bites.mjs does), so every rule is tested with reporter output recorded from real runs.
import { posix } from 'node:path';

/**
 * The runners a test may name: the program each starts, the folder it runs in (from the repository
 * root) unless the test gives a cwd, and the minutes a run may take before it is stopped and
 * counted a FAIL.
 */
export const RUNNERS = {
  vitest: { program: 'pnpm', cwd: 'services/api', minutes: 15 },
  flutter: { program: 'flutter', cwd: 'apps/mobile', minutes: 20 },
};

const TEST_FIELDS = ['runner', 'file', 'name', 'cwd'];

const isText = (value) => typeof value === 'string' && value.length > 0;
// A path that stays inside the checkout: not absolute, and never up and out of it.
const isInside = (path) => isText(path) && !/^[\\/]/.test(path) && !path.split(/[\\/]/).includes('..');
/** An error or a message on one line, cut to its first `max` characters. */
const oneLine = (text, max = 300) =>
  String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
// Built, not written as a literal: lint refuses a control character in a pattern.
const COLOUR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

/** The first line of a run's output that reads as an error, or null: for a FAIL that has nothing better to say. */
export function firstError(output) {
  const line = String(output ?? '')
    .replace(COLOUR, '')
    .split('\n')
    .find((l) => /\w*Error\b:|ECONNREFUSED/.test(l));
  return line === undefined ? null : oneLine(line);
}
const andError = (output) => {
  const line = firstError(output);
  return line === null ? '' : `: ${line}`;
};

/**
 * The bites a bites file holds, or what is wrong with it. Each entry is {id, file, old, new,
 * tests: [{runner, file, name?, cwd?}], retired?}; any other field of an entry (from, was, a note)
 * is kept and not read. A test may carry nothing else: a misspelt name would run its whole file.
 */
export function readBites(source) {
  let list;
  try {
    list = JSON.parse(source);
  } catch (e) {
    return { bites: [], problems: [`not JSON: ${e.message}`] };
  }
  if (!Array.isArray(list)) return { bites: [], problems: ['the file must hold a list of bites'] };
  const problems = [];
  const ids = new Map();
  list.forEach((bite, i) => {
    const at = `bite ${i + 1}${isText(bite?.id) ? ` (${bite.id})` : ''}`;
    const say = (what) => problems.push(`${at}: ${what}`);
    if (bite === null || typeof bite !== 'object' || Array.isArray(bite)) return say('is not an object');
    if (!isText(bite.id)) say('has no id');
    else if (ids.has(bite.id)) say(`has the id of bite ${ids.get(bite.id) + 1}`);
    else ids.set(bite.id, i);
    if (!isInside(bite.file)) say('needs a file: its path from the repository root');
    if (!isText(bite.old)) say('needs old: the exact text of the rule');
    if (typeof bite.new !== 'string') say('needs new: what replaces the rule (it may be empty)');
    else if (isText(bite.old) && bite.new === bite.old)
      say('has new the same as old, so it takes nothing out');
    if ('retired' in bite && !isText(bite.retired)) say('retired must say why');
    if (!Array.isArray(bite.tests) || bite.tests.length === 0) return say('needs tests: at least one');
    bite.tests.forEach((test, j) => {
      const sayTest = (what) => say(`test ${j + 1} ${what}`);
      if (test === null || typeof test !== 'object' || Array.isArray(test))
        return sayTest('is not an object');
      if (!Object.hasOwn(RUNNERS, test.runner)) sayTest('needs a runner: "vitest" or "flutter"');
      if (!isInside(test.file)) sayTest("needs a file: its path from its runner's folder");
      if ('name' in test && !isText(test.name)) sayTest('has a name that is not text');
      if ('cwd' in test && !isInside(test.cwd)) sayTest('has a cwd that is not a folder in the repository');
      for (const field of Object.keys(test).filter((k) => !TEST_FIELDS.includes(k)))
        sayTest(`has a field a test does not take: ${field}`);
    });
  });
  return problems.length > 0 ? { bites: [], problems } : { bites: list, problems };
}

/** The file's text with the bite's rule taken out, or why it can't be: its old text must be there exactly once. */
export function takeOut(bite, source) {
  const count = source.split(bite.old).length - 1;
  if (count !== 1) return { why: `old text found ${count} times in ${bite.file}` };
  // A function, so a $ in the new text is never read as a replacement pattern.
  return { text: source.replace(bite.old, () => bite.new) };
}

/**
 * The files a bite rests on, from the repository root: its rule's file and each of its tests' files,
 * each once. --changed-since runs a bite when one of them changed.
 */
export const biteFiles = (bite) => [
  ...new Set([
    posix.normalize(bite.file),
    ...bite.tests.map((t) => posix.join(t.cwd ?? RUNNERS[t.runner].cwd, t.file)),
  ]),
];

/** How a test is run: the program, its arguments, and its folder from the repository root. */
export function testCommand(test, report) {
  const { program, cwd } = RUNNERS[test.runner];
  const args =
    test.runner === 'flutter'
      ? ['test', test.file, '--reporter', 'json']
      : [
          '-s',
          'vitest',
          'run',
          test.file,
          '--reporter=json',
          '--reporter=default',
          `--outputFile.json=${report}`,
        ];
  if (test.name) args.push(test.runner === 'flutter' ? '--plain-name' : '-t', test.name);
  return { program, args, cwd: test.cwd ?? cwd };
}

const bit = (why) => ({ ok: true, why });
const fail = (why) => ({ ok: false, why });

// An error as vitest records it starts with its name and message. An expect's is an AssertionError;
// a matcher of another library throws an Error that says what it expected. A TypeError that
// mentions "expected", or a schema error that quotes it on a later line, is not an assertion.
const ASSERTION = /^\w*AssertionError\b|^Error: .*\bexpected\b/;
const isAssertion = (message) => ASSERTION.test(String(message).split('\n')[0]);

/**
 * Whether a vitest run bit: every test of the named file that ran and failed failed on an
 * assertion, and at least one did. `report` is vitest's JSON report (null when it wrote none),
 * `output` what it printed, and `file` the absolute path of the test file the bite names. vitest
 * reads a file argument as part of a path, so it may run other files too: they are not counted.
 */
export function vitestVerdict(report, output, file) {
  if (!Array.isArray(report?.testResults)) return fail(`no report${andError(output)}`);
  const result = report.testResults.find((f) => f.name === file);
  if (!result) return fail(`the file did not run${andError(output)}`);
  const tests = result.assertionResults ?? [];
  // A file that did not load has no tests. A hook that failed (a database that refused the
  // connection) leaves its tests skipped; one in a describe block leaves no message in the report.
  if (result.status === 'failed' && tests.every((a) => a.status !== 'failed')) {
    const said = oneLine(result.message) || firstError(output) || '(no error line)';
    return fail(`${tests.length === 0 ? 'load error' : 'suite error'}: ${said}`);
  }
  const done = tests.filter((a) => a.status === 'passed' || a.status === 'failed');
  const failed = done.filter((a) => a.status === 'failed');
  if (failed.length === 0) return fail(`nothing failed (${done.length} ran)`);
  for (const a of failed) {
    const messages = a.failureMessages ?? [];
    const odd = messages.length === 0 ? '(no message)' : messages.find((m) => !isAssertion(m));
    if (odd !== undefined)
      return fail(`not an assertion: ${a.fullName}: ${oneLine(String(odd).split('\n')[0])}`);
  }
  return bit(`${failed.length}/${done.length} failed on an assertion`);
}

/** The events of flutter's --reporter json stream. A line that is not an event is passed over. */
export function flutterEvents(stream) {
  return String(stream ?? '')
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
}

// A widget test's failure reaches the JSON reporter as flutter_test's own words, registered as a
// String by test_exception_reporter.dart, never as the TestFailure: its error event's isFailure is
// false even when an expect failed. What was thrown is in what flutter_test printed for the test.
const WIDGET_FAILED = 'Test failed. See exception logs above.';

/** Why a flutter error event is not an assertion, or null when it is one. */
function notAssertion(events, error) {
  if (error.isFailure) return null;
  if (!String(error.error).startsWith(WIDGET_FAILED)) return oneLine(error.error);
  const printed = events
    .filter((e) => e.type === 'print' && e.testID === error.testID)
    .map((e) => e.message)
    .join('\n');
  // An expect's failure is 'The following TestFailure was thrown'; a pumpAndSettle time-out is a
  // FlutterError, which flutter calls an assertion; more than one exception adds 'Multiple
  // exceptions', thrown as a message. The line after each says what it was, and is only read for
  // that: every 'The following' line counts, the last one printed and one straight after another too.
  const lines = printed.split('\n');
  const thrown = lines.flatMap((line, i) =>
    [...line.matchAll(/The following (.+?) was thrown/g)].map((m) => ({ kind: m[1], next: lines[i + 1] })),
  );
  const other = /Another exception was thrown|The number .* was thrown/.test(printed);
  if (thrown.length > 0 && thrown.every((t) => t.kind === 'TestFailure') && !other) return null;
  const said = thrown
    .filter((t) => t.kind !== 'TestFailure')
    .map((t) => (t.next?.trim() ? `${t.kind} (${oneLine(t.next, 100)})` : t.kind));
  if (other) said.push('another exception');
  return said.join(', ') || 'no exception printed';
}

/** What a failed load says: the compiler's first error, when it has one. */
const loadError = (error) => /\S+:\d+:\d+: Error: .*/.exec(String(error))?.[0] ?? oneLine(error);

/**
 * Whether a flutter run bit: every test that ran and failed failed on an assertion, and at least
 * one did. `stream` is what `flutter test --reporter json` wrote to its standard output, which
 * carries what each test printed; `output` is what it wrote to its standard error.
 */
export function flutterVerdict(stream, output) {
  const events = flutterEvents(stream);
  if (events.length === 0) return fail(`no report${andError(`${stream}\n${output}`)}`);
  const names = new Map(events.filter((e) => e.type === 'testStart').map((e) => [e.test.id, e.test.name]));
  const errors = events.filter((e) => e.type === 'error');
  // A file that does not compile, or is not there, fails the test flutter names "loading <path>".
  const load = errors.find((e) => names.get(e.testID)?.startsWith('loading '));
  if (load) return fail(`load error: ${loadError(load.error)}`);
  const hook = errors.find((e) => /(^| )\((setUpAll|tearDownAll)\)$/.test(names.get(e.testID) ?? ''));
  if (hook) return fail(`hook error: ${names.get(hook.testID)}: ${oneLine(hook.error)}`);
  if (!events.some((e) => e.type === 'done')) return fail('the run ended before flutter said it was done');
  const done = events.filter((e) => e.type === 'testDone' && !e.hidden && !e.skipped);
  const failed = done.filter((e) => e.result !== 'success');
  if (failed.length === 0) {
    if (/Compilation failed/.test(`${stream}\n${output}`)) return fail(`load error${andError(output)}`);
    return fail(`nothing failed (${done.length} ran)`);
  }
  const why = errors.map((e) => notAssertion(events, e)).find((w) => w !== null);
  if (why !== undefined) return fail(`not an assertion: ${why}`);
  return bit(`${failed.length}/${done.length} failed on an assertion`);
}

/** A test's line under its bite: what ran, and its verdict. */
export const testLine = (test, verdict) =>
  `  ${test.runner} ${test.file}${test.name ? ` -t "${test.name}"` : ''}: ${verdict.ok ? 'bites' : 'FAIL'} (${verdict.why})`;

/** The line that ends a run; with --changed-since, how many it left out. */
export const summary = ({ ran, failed, retired, left, since }) =>
  `${ran} bites run, ${ran - failed} bite, ${failed} failed; ${retired} retired` +
  (since === undefined ? '' : `; ${left} left out, no file of theirs changed since ${since}`);

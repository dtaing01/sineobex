// The bite runner (tools/bites.mjs). Its rules are fed reporter output recorded from real runs of
// vitest 4.1.12 and flutter 3.47.6, each of a small test written to fail one way: paths shortened
// to /w, stack traces cut, and the fields no verdict reads left out (one flutter stream is kept
// whole, to show the rest is passed over). The command is then run on a scratch repository, with
// stand-ins for pnpm and flutter that print those recordings, so nothing here needs a runner, a
// database or a phone.
import { execFileSync, spawn } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  biteFiles,
  flutterVerdict,
  readBites,
  summary,
  takeOut,
  testCommand,
  testLine,
  vitestVerdict,
} from '../bites-rules.mjs';

vi.setConfig({ testTimeout: 30_000 });

const CLI = fileURLToPath(new URL('../bites.mjs', import.meta.url));

// ---- vitest: its JSON report (--reporter=json), and what it printed beside it.

/** An expect that failed, beside a test that passed. */
const ASSERTION = {
  success: false,
  testResults: [
    {
      assertionResults: [
        {
          fullName: 'a receipt answers only its own change',
          status: 'failed',
          failureMessages: [
            "AssertionError: expected { entity: 'note', op: 'create' } to deeply equal { entity: 'note', op: 'update' }\n    at /w/assert.test.mjs:3:46",
          ],
        },
        { fullName: 'a receipt keeps its hash', status: 'passed', failureMessages: [] },
      ],
      status: 'failed',
      message: '',
      name: '/w/assert.test.mjs',
    },
  ],
};

/** A file that imports one that does not parse: it never loads, so it has no tests. */
const LOAD_ERROR = {
  success: false,
  testResults: [
    {
      assertionResults: [],
      status: 'failed',
      message:
        'Parse failure: Parse failed with 1 error:\nUnexpected token\n1: export const held = ;\n                       ^\nAt file: /broken.mjs:1:20',
      name: '/w/load.test.mjs',
    },
  ],
};

/**
 * `vitest run hook.test.mjs`: a beforeAll in a describe block that could not connect. vitest read
 * the argument as part of a path and ran two more files: one whose file-level beforeAll could not
 * connect, one whose beforeEach could not. The describe block's error is only in what it printed.
 */
const HOOK_ERROR = {
  success: false,
  testResults: [
    {
      assertionResults: [
        {
          fullName: 'holds the change',
          status: 'failed',
          failureMessages: [
            'Error: connect ECONNREFUSED 127.0.0.1:1\n    at TCPConnectWrap.afterConnect [as oncomplete] (node:net:1638:16)',
          ],
        },
      ],
      status: 'failed',
      message: '',
      name: '/w/eachhook.test.mjs',
    },
    {
      assertionResults: [{ fullName: 'holds the change', status: 'skipped', failureMessages: [] }],
      status: 'failed',
      message: 'connect ECONNREFUSED 127.0.0.1:1',
      name: '/w/filehook.test.mjs',
    },
    {
      assertionResults: [
        { fullName: 'the database holds the change', status: 'skipped', failureMessages: [] },
      ],
      status: 'failed',
      message: '',
      name: '/w/hook.test.mjs',
    },
  ],
};
const HOOK_OUTPUT = [
  '',
  ' RUN  v4.1.12 /w',
  '',
  ' ❯ eachhook.test.mjs (1 test | 1 failed) 4ms',
  '   × holds the change 3ms',
  ' ❯ filehook.test.mjs (1 test | 1 skipped) 4ms',
  '   ↓ holds the change',
  ' ❯ hook.test.mjs (1 test | 1 skipped) 6ms',
  '     ↓ holds the change',
  '',
  '⎯⎯⎯⎯⎯⎯ Failed Suites 2 ⎯⎯⎯⎯⎯⎯⎯',
  '',
  ' FAIL  filehook.test.mjs [ filehook.test.mjs ]',
  ' FAIL  hook.test.mjs > the database',
  'Error: connect ECONNREFUSED 127.0.0.1:1',
  `${'⎯'.repeat(24)}[1/3]⎯`,
  '',
  '',
  '⎯⎯⎯⎯⎯⎯⎯ Failed Tests 1 ⎯⎯⎯⎯⎯⎯⎯',
  '',
  ' FAIL  eachhook.test.mjs > holds the change',
  'Error: connect ECONNREFUSED 127.0.0.1:1',
  `${'⎯'.repeat(24)}[2/3]⎯`,
  '',
  '',
  ' Test Files  3 failed (3)',
  '      Tests  1 failed | 2 skipped (3)',
  '   Start at  00:58:11',
  '   Duration  229ms (transform 53ms, setup 0ms, import 99ms, tests 13ms, environment 0ms)',
  '',
  'JSON report written to /w/hook.json',
  '',
].join('\n');

const PASSED = {
  success: true,
  testResults: [
    {
      assertionResults: [
        { fullName: 'a receipt answers only its own change', status: 'passed', failureMessages: [] },
        { fullName: 'keeps its hash', status: 'passed', failureMessages: [] },
      ],
      status: 'passed',
      message: '',
      name: '/w/pass.test.mjs',
    },
  ],
};

/** A test that failed on a throw of its own, not an expect. */
const THROWN = {
  success: false,
  testResults: [
    {
      assertionResults: [
        {
          fullName: 'a receipt answers only its own change',
          status: 'failed',
          failureMessages: [
            "TypeError: Cannot read properties of undefined (reading 'entity')\n    at /w/throw.test.mjs:3:17",
          ],
        },
      ],
      status: 'failed',
      message: '',
      name: '/w/throw.test.mjs',
    },
  ],
};

/** `vitest run nope.test.mjs`, a file that is not there. */
const NO_FILE = { success: false, testResults: [] };
const NO_FILE_OUTPUT = [
  '',
  ' RUN  v4.1.12 /w',
  '',
  'No test files found, exiting with code 1',
  '',
  'filter: nope.test.mjs',
  'include: **/*.{test,spec}.?(c|m)[jt]s?(x)',
  'exclude:  **/node_modules/**, **/.git/**',
  '',
  'JSON report written to /w/missing.json',
  '',
].join('\n');

/** The recorded report with its one test's failure messages replaced: for the first-line rule. */
const failingWith = (...failureMessages) => ({
  success: false,
  testResults: [
    {
      assertionResults: [{ fullName: 'a receipt', status: 'failed', failureMessages }],
      status: 'failed',
      message: '',
      name: '/w/assert.test.mjs',
    },
  ],
});

// ---- flutter: what `flutter test --reporter json` writes to its standard output, one event a line.

const stream = (...events) => `${events.map((e) => JSON.stringify(e)).join('\n')}\n`;
/** The start of every run: flutter's own loading test for the file, which passes and is hidden. */
const loaded = (file) => [
  { test: { id: 1, name: `loading /w/test/${file}` }, type: 'testStart', time: 1 },
  { testID: 1, result: 'success', skipped: false, hidden: true, type: 'testDone', time: 1757 },
];
/** A widget test, its id 3, that printed each of `printed` and ended as flutter_test ends a failed one. */
const widgetTest = (file, ...printed) =>
  stream(
    ...loaded(file),
    { test: { id: 3, name: 'a sync fault says what happened' }, type: 'testStart', time: 1759 },
    ...printed.map((message) => ({ testID: 3, messageType: 'print', message, type: 'print', time: 2190 })),
    {
      testID: 3,
      error:
        'Test failed. See exception logs above.\nThe test description was: a sync fault says what happened',
      stackTrace: '',
      isFailure: false,
      type: 'error',
      time: 2193,
    },
    { testID: 3, result: 'error', skipped: false, hidden: false, type: 'testDone', time: 2193 },
    { success: false, type: 'done', time: 2207 },
  );
/** One exception as flutter_test prints it: a banner naming what caught it, its lines, a rule. */
const caught = (by, ...lines) =>
  [`══╡ EXCEPTION CAUGHT BY ${by} ╞`.padEnd(100, '═'), ...lines, '═'.repeat(100)].join('\n');

/** A unit test's expect, as recorded whole: every event flutter wrote but `allSuites`. */
const UNIT_EXPECT = stream(
  { protocolVersion: '0.1.1', runnerVersion: null, pid: 12221, type: 'start', time: 0 },
  { suite: { id: 0, platform: 'vm', path: '/w/test/unit_expect_test.dart' }, type: 'suite', time: 0 },
  {
    test: {
      id: 1,
      name: 'loading /w/test/unit_expect_test.dart',
      suiteID: 0,
      groupIDs: [],
      metadata: { skip: false, skipReason: null },
      line: null,
      column: null,
      url: null,
    },
    type: 'testStart',
    time: 1,
  },
  { testID: 1, result: 'success', skipped: false, hidden: true, type: 'testDone', time: 8631 },
  {
    group: {
      id: 2,
      suiteID: 0,
      parentID: null,
      name: '',
      metadata: { skip: false, skipReason: null },
      testCount: 2,
      line: null,
      column: null,
      url: null,
    },
    type: 'group',
    time: 8633,
  },
  {
    group: {
      id: 3,
      suiteID: 0,
      parentID: 2,
      name: 'a stuck change',
      metadata: { skip: false, skipReason: null },
      testCount: 2,
      line: 4,
      column: 3,
      url: 'file:///w/test/unit_expect_test.dart',
    },
    type: 'group',
    time: 8634,
  },
  {
    test: {
      id: 4,
      name: 'a stuck change three refusals make it a sync fault',
      suiteID: 0,
      groupIDs: [2, 3],
      metadata: { skip: false, skipReason: null },
      line: 5,
      column: 5,
      url: 'file:///w/test/unit_expect_test.dart',
    },
    type: 'testStart',
    time: 8634,
  },
  {
    testID: 4,
    error: 'Expected: <3>\n  Actual: <2>\n',
    stackTrace:
      'package:matcher                                     expect\npackage:flutter_test/src/widget_tester.dart 473:18  expect\n',
    isFailure: true,
    type: 'error',
    time: 8664,
  },
  { testID: 4, result: 'failure', skipped: false, hidden: false, type: 'testDone', time: 8664 },
  {
    test: {
      id: 5,
      name: 'a stuck change its count is kept',
      suiteID: 0,
      groupIDs: [2, 3],
      metadata: { skip: false, skipReason: null },
      line: 8,
      column: 5,
      url: 'file:///w/test/unit_expect_test.dart',
    },
    type: 'testStart',
    time: 8665,
  },
  { testID: 5, result: 'success', skipped: false, hidden: false, type: 'testDone', time: 8668 },
  { success: false, type: 'done', time: 8680 },
);

/** A unit test that threw (`throw StateError('no such column: stuck')`): not an expect. */
const UNIT_THROW = stream(
  ...loaded('unit_throw_test.dart'),
  { test: { id: 3, name: 'a change keeps its own backoff' }, type: 'testStart', time: 1491 },
  {
    testID: 3,
    error: 'Bad state: no such column: stuck',
    stackTrace: 'test/unit_throw_test.dart 5:5  main.<fn>\n',
    isFailure: false,
    type: 'error',
    time: 1523,
  },
  { testID: 3, result: 'error', skipped: false, hidden: false, type: 'testDone', time: 1523 },
  { success: false, type: 'done', time: 1539 },
);

/** `expect(find.text('Demo: sent'), findsOneWidget)` in a widget test. */
const WIDGET_EXPECT = widgetTest(
  'widget_expect_test.dart',
  caught(
    'FLUTTER TEST FRAMEWORK',
    'The following TestFailure was thrown running a test:',
    'Expected: exactly one matching candidate',
    '  Actual: _TextWidgetFinder:<Found 0 widgets with text "Demo: sent": []>',
    '   Which: means none were found but one was expected',
    '',
    'When the exception was thrown, this was the stack:',
    '#4      main.<anonymous closure> (file:///w/test/widget_expect_test.dart:7:5)',
    '(stack cut)',
    '  file:///w/test/widget_expect_test.dart line 7',
    'The test description was:',
    '  a sync fault says what happened',
  ),
);

/** `<String>[].single` in a widget test. */
const WIDGET_STATE_ERROR = widgetTest(
  'widget_state_test.dart',
  caught(
    'FLUTTER TEST FRAMEWORK',
    'The following StateError was thrown running a test:',
    'Bad state: No element',
    '',
    'When the exception was thrown, this was the stack:',
    '#0      List.single (dart:core-patch/growable_array.dart:362:22)',
    '(stack cut)',
    '',
    'The test description was:',
    '  a sync fault says what happened',
  ),
);

/** A widget that throws as it is built, then the expect after it: flutter_test adds 'Multiple exceptions'. */
const WIDGET_MULTIPLE = widgetTest(
  'widget_multiple_test.dart',
  caught(
    'WIDGETS LIBRARY',
    'The following StateError was thrown building _Row(dirty):',
    'Bad state: no row for this change',
    '',
    'The relevant error-causing widget was:',
    '  _Row',
    '  _Row:file:///w/test/widget_multiple_test.dart:12:53',
    '',
    'When the exception was thrown, this was the stack:',
    '#0      _Row.build (file:///w/test/widget_multiple_test.dart:7:41)',
    '(stack cut)',
    '<asynchronous suspension>',
    '(elided 5 frames from dart:async and package:stack_trace)',
    '',
  ),
  caught(
    'FLUTTER TEST FRAMEWORK',
    'The following TestFailure was thrown running a test:',
    'Expected: exactly one matching candidate',
    '  Actual: _TextWidgetFinder:<Found 0 widgets with text "Demo: sent": []>',
    '   Which: means none were found but one was expected',
    '',
    'When the exception was thrown, this was the stack:',
    '#4      main.<anonymous closure> (file:///w/test/widget_multiple_test.dart:13:5)',
    '(stack cut)',
    '  file:///w/test/widget_multiple_test.dart line 13',
    'The test description was:',
    '  a sync fault says what happened',
  ),
  caught(
    'FLUTTER TEST FRAMEWORK',
    'The following message was thrown:',
    'Multiple exceptions (2) were detected during the running of the current test, and at least one was',
    'unexpected.',
  ),
);

/** A spinner that never stops, then `await tester.pumpAndSettle()`. */
const WIDGET_SETTLE = widgetTest(
  'widget_settle_test.dart',
  caught(
    'FLUTTER TEST FRAMEWORK',
    'The following assertion was thrown running a test:',
    'pumpAndSettle timed out',
    '',
    'When the exception was thrown, this was the stack:',
    '#0      WidgetTester.pumpAndSettle.<anonymous closure> (package:flutter_test/src/widget_tester.dart:717:11)',
    '(stack cut)',
    '',
    'The test description was:',
    '  a sync fault says what happened',
  ),
);

/** `expect(stuckCount, 1)` where nothing is called stuckCount: the file does not compile. */
const COMPILE_ERROR = stream(
  { test: { id: 1, name: 'loading /w/test/compile_error_test.dart' }, type: 'testStart', time: 1 },
  {
    testID: 1,
    error:
      'Failed to load "/w/test/compile_error_test.dart":\nCompilation failed for testPath=/w/test/compile_error_test.dart: test/compile_error_test.dart:5:12: Error: Undefined name \'stuckCount\'.\n    expect(stuckCount, 1);\n           ^^^^^^^^^^\n.',
    stackTrace: '',
    isFailure: false,
    type: 'error',
    time: 1350,
  },
  { testID: 1, result: 'error', skipped: false, hidden: false, type: 'testDone', time: 1353 },
  { success: false, type: 'done', time: 1355 },
);

/** `flutter test test/nope_test.dart`, a file that is not there. */
const MISSING_FILE = stream(
  { test: { id: 1, name: 'loading /w/test/nope_test.dart' }, type: 'testStart', time: 2 },
  {
    testID: 1,
    error: 'Failed to load "/w/test/nope_test.dart": Does not exist.',
    stackTrace: 'package:test_core/src/runner/load_suite.dart 139:26  new LoadSuite.forLoadException\n',
    isFailure: false,
    type: 'error',
    time: 25,
  },
  { testID: 1, result: 'error', skipped: false, hidden: false, type: 'testDone', time: 28 },
  { success: false, type: 'done', time: 32 },
);

/** A setUpAll that threw: flutter reports it as a test of its own, and runs none of the others. */
const SETUP_ALL = stream(
  ...loaded('setup_all_test.dart'),
  { test: { id: 3, name: '(setUpAll)' }, type: 'testStart', time: 1690 },
  {
    testID: 3,
    error: 'Bad state: the local database would not open',
    stackTrace: 'test/setup_all_test.dart 5:5  main.<fn>\n',
    isFailure: false,
    type: 'error',
    time: 1728,
  },
  { testID: 3, result: 'error', skipped: false, hidden: false, type: 'testDone', time: 1729 },
  { test: { id: 4, name: '(tearDownAll)' }, type: 'testStart', time: 1729 },
  { testID: 4, result: 'success', skipped: false, hidden: true, type: 'testDone', time: 1733 },
  { success: false, type: 'done', time: 1749 },
);

/** `--plain-name 'nothing like this'`: no test of the file has that name; flutter said so on its standard error. */
const NO_MATCH = stream(...loaded('unit_expect_test.dart'), { success: true, type: 'done', time: 1674 });

describe('a bites file', () => {
  const bite = (over = {}) => ({
    id: 's1-api-op',
    file: 'services/api/src/sync/apply.ts',
    old: '  stored.op === c.op &&\n',
    new: '',
    tests: [{ runner: 'vitest', file: 'test/sync.test.ts', name: 'a receipt answers only its own change' }],
    ...over,
  });
  const problems = (...bites) => readBites(JSON.stringify(bites)).problems;

  it('holds a list of bites, each with its notes kept', () => {
    const noted = bite({ from: 'coord-w2/bites-e-ring.json', was: 'an older rule' });
    const flutter = bite({
      id: 'x-no-v5-step',
      tests: [{ runner: 'flutter', file: 'test/sync/local_db_test.dart', cwd: 'apps/mobile' }],
      retired: 'the step it took out is gone',
    });
    expect(readBites(JSON.stringify([noted, flutter]))).toEqual({ bites: [noted, flutter], problems: [] });
  });

  it('refuses what is not a list of bites', () => {
    expect(readBites('{"id": "x"}').problems).toEqual(['the file must hold a list of bites']);
    expect(readBites('[{"id": "x",]').problems[0]).toMatch(/^not JSON: /);
    expect(readBites('[{"id": "x",]').bites).toEqual([]);
  });

  it('refuses an entry with a field missing or wrong, naming the entry', () => {
    expect(problems(bite({ id: '' }))).toEqual(['bite 1: has no id']);
    expect(problems(bite({ file: undefined }))).toEqual([
      'bite 1 (s1-api-op): needs a file: its path from the repository root',
    ]);
    expect(problems(bite({ old: '' }))).toEqual([
      'bite 1 (s1-api-op): needs old: the exact text of the rule',
    ]);
    expect(problems(bite({ new: null }))).toEqual([
      'bite 1 (s1-api-op): needs new: what replaces the rule (it may be empty)',
    ]);
    expect(problems(bite({ new: '  stored.op === c.op &&\n' }))).toEqual([
      'bite 1 (s1-api-op): has new the same as old, so it takes nothing out',
    ]);
    expect(problems(bite({ tests: [] }))).toEqual(['bite 1 (s1-api-op): needs tests: at least one']);
    expect(problems(bite({ retired: true }))).toEqual(['bite 1 (s1-api-op): retired must say why']);
    expect(problems('s1-api-op')).toEqual(['bite 1: is not an object']);
  });

  it('refuses a path that leaves the checkout', () => {
    for (const file of ['/etc/hosts', '../other/src/a.ts', 'services/../../a.ts'])
      expect(problems(bite({ file }))).toEqual([
        'bite 1 (s1-api-op): needs a file: its path from the repository root',
      ]);
    expect(problems(bite({ tests: [{ runner: 'vitest', file: 'test/a.test.ts', cwd: '../db' }] }))).toEqual([
      'bite 1 (s1-api-op): test 1 has a cwd that is not a folder in the repository',
    ]);
  });

  it('refuses a second bite with the same id', () => {
    expect(problems(bite(), bite({ old: 'stored.entity' }))).toEqual([
      'bite 2 (s1-api-op): has the id of bite 1',
    ]);
  });

  it('refuses a test with no runner, or a field a test does not take', () => {
    // As thirteen tests of one review's bites file were: the scratch runner before this one ran them
    // under vitest.
    expect(
      problems(bite({ tests: [{ file: 'test/stock-locations.test.ts', name: 'hides each team' }] })),
    ).toEqual(['bite 1 (s1-api-op): test 1 needs a runner: "vitest" or "flutter"']);
    // A misspelt name would run the whole file.
    expect(problems(bite({ tests: [{ runner: 'flutter', file: 'test/a_test.dart', nmae: 'x' }] }))).toEqual([
      'bite 1 (s1-api-op): test 1 has a field a test does not take: nmae',
    ]);
    expect(problems(bite({ tests: [{ runner: 'jest', file: '', name: '' }] }))).toEqual([
      'bite 1 (s1-api-op): test 1 needs a runner: "vitest" or "flutter"',
      "bite 1 (s1-api-op): test 1 needs a file: its path from its runner's folder",
      'bite 1 (s1-api-op): test 1 has a name that is not text',
    ]);
  });
});

describe('the files a bite rests on', () => {
  it("are its rule's file and each test's file, from the repository root, each once", () => {
    const bite = {
      file: './services/api/src/sync/apply.ts',
      tests: [
        { runner: 'vitest', file: 'test/sync.test.ts', name: 'a' },
        { runner: 'vitest', file: './test/sync.test.ts', name: 'b' },
        { runner: 'flutter', file: 'test/sync/fake_parity_test.dart' },
        { runner: 'vitest', file: 'test/rls.test.ts', cwd: 'db' },
      ],
    };
    expect(biteFiles(bite)).toEqual([
      'services/api/src/sync/apply.ts',
      'services/api/test/sync.test.ts',
      'apps/mobile/test/sync/fake_parity_test.dart',
      'db/test/rls.test.ts',
    ]);
  });
});

describe('taking a rule out', () => {
  const bite = { id: 'b', file: 'src/rule.ts', old: 'a && b', new: 'a' };

  it('replaces the old text where it is found once', () => {
    expect(takeOut(bite, 'const ok = a && b;\n')).toEqual({ text: 'const ok = a;\n' });
  });

  it('refuses old text found twice, or not at all', () => {
    expect(takeOut(bite, 'x = a && b;\ny = a && b;\n')).toEqual({
      why: 'old text found 2 times in src/rule.ts',
    });
    expect(takeOut(bite, 'x = a || b;\n')).toEqual({ why: 'old text found 0 times in src/rule.ts' });
  });

  it('reads a $ in the new text as itself', () => {
    expect(takeOut({ ...bite, new: "'$&'" }, 'ok = a && b;')).toEqual({ text: "ok = '$&';" });
  });
});

describe('how a test is run', () => {
  it('runs vitest in services/api, writing its report where asked', () => {
    expect(
      testCommand({ runner: 'vitest', file: 'test/sync.test.ts', name: 'a receipt' }, '/tmp/b/1.json'),
    ).toEqual({
      program: 'pnpm',
      args: [
        '-s',
        'vitest',
        'run',
        'test/sync.test.ts',
        '--reporter=json',
        '--reporter=default',
        '--outputFile.json=/tmp/b/1.json',
        '-t',
        'a receipt',
      ],
      cwd: 'services/api',
    });
  });

  it('runs flutter in apps/mobile, a name as plain text, or in the folder a test gives', () => {
    expect(testCommand({ runner: 'flutter', file: 'test/a_test.dart', name: 'a (v5)' }, 'unused')).toEqual({
      program: 'flutter',
      args: ['test', 'test/a_test.dart', '--reporter', 'json', '--plain-name', 'a (v5)'],
      cwd: 'apps/mobile',
    });
    expect(testCommand({ runner: 'vitest', file: 'test/a.test.ts', cwd: 'db' }, 'r.json').cwd).toBe('db');
  });
});

describe('a vitest run', () => {
  it('bites when every test that failed failed on an expect', () => {
    expect(vitestVerdict(ASSERTION, '', '/w/assert.test.mjs')).toEqual({
      ok: true,
      why: '1/2 failed on an assertion',
    });
  });

  it('is a FAIL when the file did not load', () => {
    expect(vitestVerdict(LOAD_ERROR, '', '/w/load.test.mjs')).toEqual({
      ok: false,
      why: 'load error: Parse failure: Parse failed with 1 error: Unexpected token 1: export const held = ; ^ At file: /broken.mjs:1:20',
    });
  });

  it('is a FAIL when a hook could not reach the database, naming the error it printed', () => {
    expect(vitestVerdict(HOOK_ERROR, HOOK_OUTPUT, '/w/hook.test.mjs')).toEqual({
      ok: false,
      why: 'suite error: Error: connect ECONNREFUSED 127.0.0.1:1',
    });
    expect(vitestVerdict(HOOK_ERROR, HOOK_OUTPUT, '/w/filehook.test.mjs')).toEqual({
      ok: false,
      why: 'suite error: connect ECONNREFUSED 127.0.0.1:1',
    });
    expect(vitestVerdict(HOOK_ERROR, HOOK_OUTPUT, '/w/eachhook.test.mjs')).toEqual({
      ok: false,
      why: 'not an assertion: holds the change: Error: connect ECONNREFUSED 127.0.0.1:1',
    });
  });

  it('reads the error line through colours, when vitest is made to print them', () => {
    const coloured = HOOK_OUTPUT.replace('Error:', '\u001b[31m\u001b[1mError\u001b[22m:\u001b[39m');
    expect(vitestVerdict(HOOK_ERROR, coloured, '/w/hook.test.mjs').why).toBe(
      'suite error: Error: connect ECONNREFUSED 127.0.0.1:1',
    );
  });

  it('counts only the file the bite names', () => {
    const others = { ...ASSERTION, testResults: [...ASSERTION.testResults, ...HOOK_ERROR.testResults] };
    expect(vitestVerdict(others, HOOK_OUTPUT, '/w/assert.test.mjs').ok).toBe(true);
    // Another file's failed assertion is no bite when the bite's own file did not run.
    expect(vitestVerdict(others, '', '/w/pass.test.mjs')).toEqual({ ok: false, why: 'the file did not run' });
  });

  it('is a FAIL when nothing failed', () => {
    expect(vitestVerdict(PASSED, '', '/w/pass.test.mjs')).toEqual({
      ok: false,
      why: 'nothing failed (2 ran)',
    });
  });

  it('is a FAIL when a test failed on a throw of its own', () => {
    expect(vitestVerdict(THROWN, '', '/w/throw.test.mjs')).toEqual({
      ok: false,
      why: "not an assertion: a receipt answers only its own change: TypeError: Cannot read properties of undefined (reading 'entity')",
    });
  });

  it('reads only the first line of an error, and every error of a test', () => {
    const verdict = (...messages) => vitestVerdict(failingWith(...messages), '', '/w/assert.test.mjs');
    expect(verdict("TypeError: Cannot read properties of undefined (reading 'expected')").ok).toBe(false);
    expect(
      verdict('ZodError: [\n  {\n    "expected": "string",\n    "code": "invalid_type"\n  }\n]').ok,
    ).toBe(false);
    expect(verdict('Error: expected the spy to be called once\n    at /w/a.test.mjs:1:1').ok).toBe(true);
    expect(verdict('AssertionError [ERR_ASSERTION]: Expected values to be strictly equal').ok).toBe(true);
    expect(verdict('AssertionError: expected 1 to be 2', 'Error: connect ECONNREFUSED 127.0.0.1:1').why).toBe(
      'not an assertion: a receipt: Error: connect ECONNREFUSED 127.0.0.1:1',
    );
    expect(verdict().why).toBe('not an assertion: a receipt: (no message)');
  });

  it('is a FAIL when the file did not run, or vitest wrote no report', () => {
    expect(vitestVerdict(NO_FILE, NO_FILE_OUTPUT, '/w/nope.test.mjs')).toEqual({
      ok: false,
      why: 'the file did not run',
    });
    expect(
      vitestVerdict(null, ' ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL  Command "vitest" not found', 'x'),
    ).toEqual({
      ok: false,
      why: 'no report',
    });
    expect(vitestVerdict(null, 'SyntaxError: Unexpected end of JSON input', 'x').why).toBe(
      'no report: SyntaxError: Unexpected end of JSON input',
    );
  });
});

describe('a flutter run', () => {
  it("bites on a unit test's expect, whatever else the stream carries", () => {
    expect(flutterVerdict(UNIT_EXPECT, '')).toEqual({ ok: true, why: '1/2 failed on an assertion' });
  });

  it('is a FAIL when a unit test threw', () => {
    expect(flutterVerdict(UNIT_THROW, '')).toEqual({
      ok: false,
      why: 'not an assertion: Bad state: no such column: stuck',
    });
  });

  it('bites on a widget test when every exception it printed is a TestFailure', () => {
    expect(flutterVerdict(WIDGET_EXPECT, '')).toEqual({ ok: true, why: '1/1 failed on an assertion' });
  });

  it('is a FAIL when a widget test printed a StateError', () => {
    expect(flutterVerdict(WIDGET_STATE_ERROR, '')).toEqual({
      ok: false,
      why: 'not an assertion: StateError (Bad state: No element)',
    });
  });

  it('is a FAIL on Multiple exceptions, though one was a TestFailure', () => {
    expect(flutterVerdict(WIDGET_MULTIPLE, '')).toEqual({
      ok: false,
      why: 'not an assertion: StateError (Bad state: no row for this change), message (Multiple exceptions (2) were detected during the running of the current test, and at least one was)',
    });
  });

  it('is a FAIL when pumpAndSettle timed out: flutter calls that FlutterError an assertion', () => {
    expect(flutterVerdict(WIDGET_SETTLE, '')).toEqual({
      ok: false,
      why: 'not an assertion: assertion (pumpAndSettle timed out)',
    });
  });

  it('is a FAIL when a widget test printed another exception, or none', () => {
    // Not recorded: an expect's print, then the one line flutter prints for each exception after it.
    const another = widgetTest(
      'a_test.dart',
      caught(
        'FLUTTER TEST FRAMEWORK',
        'The following TestFailure was thrown running a test:',
        'Expected: <1>',
      ),
      'Another exception was thrown: Bad state: No element',
    );
    expect(flutterVerdict(another, '').why).toBe('not an assertion: another exception');
    expect(flutterVerdict(widgetTest('a_test.dart'), '').why).toBe('not an assertion: no exception printed');
  });

  it('is a FAIL on an exception printed last, or straight after a TestFailure', () => {
    // Not recorded: flutter prints what was thrown on the line after each 'The following' line.
    // Without that line, or with the next exception's in its place, the exception still counts.
    const last = widgetTest(
      'a_test.dart',
      caught(
        'FLUTTER TEST FRAMEWORK',
        'The following TestFailure was thrown running a test:',
        'Expected: <1>',
      ),
      'The following StateError was thrown running a test:',
    );
    expect(flutterVerdict(last, '').why).toBe('not an assertion: StateError');
    const together = widgetTest(
      'a_test.dart',
      [
        'The following TestFailure was thrown running a test:',
        'The following StateError was thrown running a test:',
        'Bad state: No element',
      ].join('\n'),
    );
    expect(flutterVerdict(together, '').why).toBe('not an assertion: StateError (Bad state: No element)');
  });

  it('is a FAIL when the file does not compile, naming the error', () => {
    expect(
      flutterVerdict(COMPILE_ERROR, "test/compile_error_test.dart:5:12: Error: Undefined name 'stuckCount'."),
    ).toEqual({
      ok: false,
      why: "load error: test/compile_error_test.dart:5:12: Error: Undefined name 'stuckCount'.",
    });
  });

  it('is a FAIL when the file is not there', () => {
    expect(flutterVerdict(MISSING_FILE, '')).toEqual({
      ok: false,
      why: 'load error: Failed to load "/w/test/nope_test.dart": Does not exist.',
    });
  });

  it('is a FAIL when setUpAll threw', () => {
    expect(flutterVerdict(SETUP_ALL, '')).toEqual({
      ok: false,
      why: 'hook error: (setUpAll): Bad state: the local database would not open',
    });
  });

  it('is a FAIL when nothing failed, or no test had the name', () => {
    expect(flutterVerdict(NO_MATCH, 'No tests match "nothing like this".')).toEqual({
      ok: false,
      why: 'nothing failed (0 ran)',
    });
    const passed = UNIT_EXPECT.replace('"result":"failure"', '"result":"success"');
    expect(flutterVerdict(passed, '')).toEqual({ ok: false, why: 'nothing failed (2 ran)' });
  });

  it('is a FAIL when the stream stops before flutter said it was done, or never started', () => {
    const cut = UNIT_EXPECT.slice(0, UNIT_EXPECT.indexOf('{"success":false,"type":"done"'));
    expect(flutterVerdict(cut, '')).toEqual({
      ok: false,
      why: 'the run ended before flutter said it was done',
    });
    expect(flutterVerdict('', 'Error: No pubspec.yaml file found.')).toEqual({
      ok: false,
      why: 'no report: Error: No pubspec.yaml file found.',
    });
  });
});

describe('the lines it prints', () => {
  it("names each test as the scratch runner did, the -t standing for flutter's --plain-name too", () => {
    const test = {
      runner: 'flutter',
      file: 'test/sync/local_db_test.dart',
      name: 'a change’s own backoff (v5)',
    };
    expect(testLine(test, { ok: false, why: 'not an assertion: x' })).toBe(
      '  flutter test/sync/local_db_test.dart -t "a change’s own backoff (v5)": FAIL (not an assertion: x)',
    );
    expect(
      testLine({ runner: 'vitest', file: 'test/a.test.ts' }, { ok: true, why: '1/1 failed on an assertion' }),
    ).toBe('  vitest test/a.test.ts: bites (1/1 failed on an assertion)');
  });

  it('ends with the count, and what --changed-since left out', () => {
    expect(summary({ ran: 192, failed: 4, retired: 0 })).toBe('192 bites run, 188 bite, 4 failed; 0 retired');
    expect(summary({ ran: 3, failed: 0, retired: 2, left: 376, since: 'e4b9c56' })).toBe(
      '3 bites run, 3 bite, 0 failed; 2 retired; 376 left out, no file of theirs changed since e4b9c56',
    );
  });
});

// ---- The command, on a scratch repository with stand-in runners.

// A stand-in notes where it ran, with what, and what the rule files held then, and acts on marker
// files beside its recording: .wait (it says so and waits), .litter (it leaves a file behind).
const STAND_IN_FLUTTER = `#!/usr/bin/env bash
{ echo "flutter $(pwd -P) $*"; cat $BITES_TEST_WATCH; } >> "$BITES_TEST_RUNS"
name=$(basename "$2")
[ -e "$BITES_TEST_RECORDED/$name.litter" ] && touch litter.txt
[ -e "$BITES_TEST_RECORDED/$name.wait" ] && { touch "$BITES_TEST_RECORDED/started"; sleep 30; }
cat "$BITES_TEST_RECORDED/$name.jsonl"
`;
// vitest names each file of its report by its full path: the recording says @FILE@ in its place.
const STAND_IN_PNPM = `#!/usr/bin/env bash
{ echo "pnpm $(pwd -P) $*"; cat $BITES_TEST_WATCH; } >> "$BITES_TEST_RUNS"
for arg in "$@"; do case $arg in --outputFile.json=*) report=\${arg#--outputFile.json=} ;; esac; done
sed "s#@FILE@#$(pwd -P)/$4#" "$BITES_TEST_RECORDED/$(basename "$4").json" > "$report"
echo " FAIL  $4"
`;

describe('the command', () => {
  const API_RULE = 'export const answers = (a, b) => a.entity === b.entity && a.op === b.op;\n';
  const PHONE_RULE = 'bool answers(a, b) => a.entity == b.entity;\n';
  let home;
  let repo;
  let recorded;
  let env;
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' }).trimEnd();
  const put = (path, text) => {
    mkdirSync(dirname(join(repo, path)), { recursive: true });
    writeFileSync(join(repo, path), text);
  };
  const runs = () => (existsSync(join(home, 'runs.log')) ? readFileSync(join(home, 'runs.log'), 'utf8') : '');
  /** Gives a test file the recording its stand-in prints, and any marker files. */
  const record = (name, text, ...markers) => {
    writeFileSync(join(recorded, name), text);
    const base = name.replace(/\.(json|jsonl)$/, '');
    for (const marker of markers) writeFileSync(join(recorded, `${base}.${marker}`), '');
  };
  const writeBites = (...bites) => {
    writeFileSync(join(home, 'bites.json'), JSON.stringify(bites));
    return join(home, 'bites.json');
  };
  const vitestBite = {
    id: 'api-op',
    file: 'services/api/src/rule.ts',
    old: ' && a.op === b.op',
    new: '',
    tests: [
      { runner: 'vitest', file: 'test/receipt.test.ts', name: 'a receipt answers only its own change' },
    ],
  };
  const flutterBite = {
    id: 'phone-entity',
    file: 'apps/mobile/lib/rule.dart',
    old: 'a.entity == b.entity',
    new: 'true',
    tests: [{ runner: 'flutter', file: 'test/sync_test.dart' }],
  };

  /** Starts the command; `done` is its exit code and everything it printed. */
  function start(args, path = env.PATH) {
    const child = spawn(process.execPath, [CLI, ...args], { cwd: home, env: { ...env, PATH: path } });
    let out = '';
    child.stdout.on('data', (c) => (out += c));
    child.stderr.on('data', (c) => (out += c));
    return { child, done: new Promise((done) => child.on('close', (code) => done({ code, out }))) };
  }
  const bites = (...args) => start(args).done;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'bites-'));
    repo = join(home, 'repo');
    recorded = join(home, 'recorded');
    const bin = join(home, 'bin');
    for (const dir of [repo, recorded, bin, join(home, 'tmp')]) mkdirSync(dir);
    writeFileSync(join(bin, 'flutter'), STAND_IN_FLUTTER);
    writeFileSync(join(bin, 'pnpm'), STAND_IN_PNPM);
    chmodSync(join(bin, 'flutter'), 0o755);
    chmodSync(join(bin, 'pnpm'), 0o755);
    writeFileSync(join(home, 'gitconfig'), '');
    env = {
      ...process.env,
      PATH: `${bin}${delimiter}${process.env.PATH}`,
      TMPDIR: join(home, 'tmp'), // where the command puts each run's report and output
      GIT_CONFIG_GLOBAL: join(home, 'gitconfig'),
      GIT_CONFIG_NOSYSTEM: '1',
      BITES_TEST_RUNS: join(home, 'runs.log'),
      BITES_TEST_RECORDED: recorded,
      BITES_TEST_WATCH: `${join(repo, 'services/api/src/rule.ts')} ${join(repo, 'apps/mobile/lib/rule.dart')}`,
    };
    for (const who of ['AUTHOR', 'COMMITTER']) {
      env[`GIT_${who}_NAME`] = 'Test';
      env[`GIT_${who}_EMAIL`] = 'test@example.com';
    }
    git('init', '-q', '-b', 'main');
    put('services/api/src/rule.ts', API_RULE);
    put('services/api/test/receipt.test.ts', '// the stand-in runs nothing\n');
    put('apps/mobile/lib/rule.dart', PHONE_RULE);
    put('apps/mobile/test/sync_test.dart', '// the stand-in runs nothing\n');
    put('apps/mobile/test/screen_test.dart', '// the stand-in runs nothing\n');
    git('add', '-A');
    git('commit', '-q', '-m', 'start');
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  it('takes each rule out while its tests run, puts it back, and passes when each bit', async () => {
    const [file] = ASSERTION.testResults;
    record(
      'receipt.test.ts.json',
      JSON.stringify({ ...ASSERTION, testResults: [{ ...file, name: '@FILE@' }] }),
    );
    record('sync_test.dart.jsonl', UNIT_EXPECT);
    const { code, out } = await bites(writeBites(vitestBite, flutterBite), repo);
    expect(out).toContain('api-op: ok\n');
    expect(out).toContain(
      '  vitest test/receipt.test.ts -t "a receipt answers only its own change": bites (1/2 failed on an assertion) [run 1]\n',
    );
    expect(out).toContain(
      'phone-entity: ok\n  flutter test/sync_test.dart: bites (1/2 failed on an assertion) [run 2]\n',
    );
    expect(out).toMatch(/\n2 bites run, 2 bite, 0 failed; 0 retired\n$/);
    expect(code).toBe(0);
    // Each runner ran in its folder, with the bite's test, while its rule (and only its rule) was out.
    const [vitestRun, flutterRun] = runs().split(/(?=^flutter )/m);
    expect(vitestRun).toMatch(
      /^pnpm \S+\/services\/api -s vitest run test\/receipt\.test\.ts --reporter=json --reporter=default --outputFile\.json=\S+\/1\.json -t a receipt answers only its own change\n/,
    );
    expect(vitestRun).toContain('export const answers = (a, b) => a.entity === b.entity;\n');
    expect(vitestRun).toContain(PHONE_RULE);
    expect(flutterRun).toMatch(/^flutter \S+\/apps\/mobile test test\/sync_test\.dart --reporter json\n/);
    expect(flutterRun).toContain(`${API_RULE}bool answers(a, b) => true;\n`);
    // Both rules are back, and the report and output of each run are where it said.
    expect(git('status', '--porcelain')).toBe('');
    const work = /^Each test run's report and output: (\S+)\/<run>\.json and <run>\.log$/m.exec(out)[1];
    expect(dirname(work)).toBe(join(home, 'tmp'));
    expect(readFileSync(join(work, '1.log'), 'utf8')).toBe(' FAIL  test/receipt.test.ts\n');
    expect(readFileSync(join(work, '2.json'), 'utf8')).toBe(UNIT_EXPECT);
  });

  it('never writes the index of the checkout, so it takes no lock from another git there', async () => {
    record('sync_test.dart.jsonl', UNIT_EXPECT);
    // The rule put back is as committed, but its file's time is not: git would note that in the
    // index. git may compare times to the second, and a rule put back in the second it was committed
    // would look untouched, so a write of the index would change none of its bytes. Dated back, with
    // the index told, the rule put back always looks touched, and any write of the index shows.
    utimesSync(join(repo, 'apps/mobile/lib/rule.dart'), new Date(2001, 0, 1), new Date(2001, 0, 1));
    git('update-index', '--refresh');
    const index = readFileSync(join(repo, '.git/index'));
    const { code } = await bites(writeBites(flutterBite), repo);
    expect(code).toBe(0);
    expect(readFileSync(join(repo, '.git/index')).equals(index)).toBe(true);
  });

  it('fails a bite when one of its tests failed on something else, and runs the next', async () => {
    record('sync_test.dart.jsonl', UNIT_EXPECT);
    record('screen_test.dart.jsonl', WIDGET_STATE_ERROR);
    const both = {
      ...flutterBite,
      tests: [...flutterBite.tests, { runner: 'flutter', file: 'test/screen_test.dart' }],
    };
    const next = { ...flutterBite, id: 'phone-entity-again' };
    const { code, out } = await bites(writeBites(both, next), repo);
    expect(out).toContain(
      'phone-entity: FAIL\n  flutter test/sync_test.dart: bites (1/2 failed on an assertion) [run 1]\n' +
        '  flutter test/screen_test.dart: FAIL (not an assertion: StateError (Bad state: No element)) [run 2]\n',
    );
    expect(out).toContain('phone-entity-again: ok\n');
    expect(out).toMatch(/\n2 bites run, 1 bite, 1 failed; 0 retired\n$/);
    expect(code).toBe(1);
    expect(git('status', '--porcelain')).toBe('');
  });

  it('lists a retired bite without running it, and refuses old text found twice', async () => {
    const retired = { ...vitestBite, id: 'api-old', retired: 'the rule moved to apply.ts' };
    const twice = { ...vitestBite, id: 'api-twice', old: '=== b.' };
    const { code, out } = await bites(writeBites(retired, twice), repo);
    expect(out).toContain('api-old: retired (the rule moved to apply.ts)\n');
    expect(out).toContain('api-twice: FAIL old text found 2 times in services/api/src/rule.ts\n');
    expect(out).toMatch(/\n1 bites run, 0 bite, 1 failed; 1 retired\n$/);
    expect(code).toBe(1);
    expect(runs()).toBe('');
    expect(git('status', '--porcelain')).toBe('');
  });

  it('runs only the bites named, and refuses an id no bite has', async () => {
    record('sync_test.dart.jsonl', UNIT_EXPECT);
    const path = writeBites(vitestBite, flutterBite);
    const { code, out } = await bites(path, repo, 'phone-entity');
    expect(out).not.toContain('api-op');
    expect(out).toMatch(/\n1 bites run, 1 bite, 0 failed; 0 retired\n$/);
    expect(code).toBe(0);
    expect(await bites(path, repo, 'phone-entity', 'phone-entiy')).toEqual({
      code: 2,
      out: `No bite in ${path} has the id phone-entiy\n`,
    });
  });

  it("with --changed-since, runs only the bites whose rule's or tests' files changed since then", async () => {
    const [file] = ASSERTION.testResults;
    record(
      'receipt.test.ts.json',
      JSON.stringify({ ...ASSERTION, testResults: [{ ...file, name: '@FILE@' }] }),
    );
    record('sync_test.dart.jsonl', UNIT_EXPECT);
    const path = writeBites(vitestBite, flutterBite, { ...vitestBite, id: 'api-old', retired: 'moved' });
    const first = git('rev-parse', 'HEAD');
    put('apps/mobile/lib/rule.dart', `// the rule\n${PHONE_RULE}`);
    git('commit', '-qam', 'the phone rule');
    let { code, out } = await bites(path, repo, '--changed-since', first);
    expect(out).not.toContain('api-op');
    expect(out).toContain('phone-entity: ok\n');
    expect(out).toContain('api-old: retired (moved)\n');
    expect(out).toMatch(
      new RegExp(
        `\\n1 bites run, 1 bite, 0 failed; 1 retired; 1 left out, no file of theirs changed since ${first}\\n$`,
      ),
    );
    expect(code).toBe(0);
    expect(runs().match(/^(pnpm|flutter) /gm)).toEqual(['flutter ']);

    // A test's file counts as much as the rule's, and the option may come after the ids.
    const second = git('rev-parse', 'HEAD');
    put('services/api/test/receipt.test.ts', '// still runs nothing\n');
    git('commit', '-qam', 'the api test');
    ({ code, out } = await bites(path, repo, 'api-op', 'phone-entity', '--changed-since', second));
    expect(out).toContain('api-op: ok\n');
    expect(out).not.toContain('phone-entity');
    expect(out).toMatch(
      /\n1 bites run, 1 bite, 0 failed; 0 retired; 1 left out, no file of theirs changed since \w+\n$/,
    );
    expect(code).toBe(0);

    // Nothing changed: nothing runs, and that passes.
    ({ code, out } = await bites(path, repo, '--changed-since', 'HEAD'));
    expect(out).toMatch(
      /\n0 bites run, 0 bite, 0 failed; 1 retired; 2 left out, no file of theirs changed since HEAD\n$/,
    );
    expect(code).toBe(0);

    // A rule's file renamed away: its bite runs, and says the file is gone.
    const third = git('rev-parse', 'HEAD');
    git('mv', 'apps/mobile/lib/rule.dart', 'apps/mobile/lib/rules.dart');
    git('commit', '-qm', 'renamed');
    ({ code, out } = await bites(path, repo, '--changed-since', third));
    expect(out).toContain('phone-entity: FAIL apps/mobile/lib/rule.dart is not in the checkout\n');
    expect(code).toBe(1);
    expect(git('status', '--porcelain')).toBe('');
  });

  it('refuses --changed-since without a commit, twice, or naming one the checkout lacks, and an option it does not know', async () => {
    const path = writeBites(vitestBite);
    const usage = 'Usage: node tools/bites.mjs <bites.json> <checkout> [--changed-since <rev>] [id...]\n';
    expect(await bites(path, repo, '--changed-since')).toEqual({ code: 2, out: usage });
    expect(await bites(path, repo, '--changed-since', 'HEAD', '--changed-since', 'HEAD')).toEqual({
      code: 2,
      out: usage,
    });
    expect(await bites(path, repo, '--changed-since', 'nowhere')).toEqual({
      code: 2,
      out: `nowhere is not a commit in ${repo}\n`,
    });
    expect(await bites(path, repo, '--since', 'HEAD')).toEqual({ code: 2, out: usage });
    expect(runs()).toBe('');
  });

  it('runs nothing from a malformed bites file', async () => {
    const path = writeBites(vitestBite, { ...flutterBite, id: 'api-op', tests: [{ runner: 'flutter' }] });
    expect(await bites(path, repo)).toEqual({
      code: 2,
      out:
        `${path} has 2 problem(s):\n` +
        '  bite 2 (api-op): has the id of bite 1\n' +
        "  bite 2 (api-op): test 1 needs a file: its path from its runner's folder\n",
    });
    expect(runs()).toBe('');
  });

  it('runs nothing on a checkout that is not clean, or not the top of one', async () => {
    record('sync_test.dart.jsonl', UNIT_EXPECT);
    const path = writeBites(flutterBite);
    put('notes.txt', 'mine\n');
    git('config', 'status.showUntrackedFiles', 'no'); // as a person may have it: still counted
    expect(await bites(path, repo)).toEqual({
      code: 2,
      out: `${repo} is not clean; a bite runs only on a clean checkout:\n  ?? notes.txt\n`,
    });
    rmSync(join(repo, 'notes.txt'));
    expect(await bites(path, join(repo, 'apps'))).toEqual({
      code: 2,
      out: `${join(repo, 'apps')} is not the top of a git worktree\n`,
    });
    expect(runs()).toBe('');
  });

  it('runs nothing when a runner the bites need is not on PATH', async () => {
    const path = process.env.PATH.split(delimiter)
      .filter((dir) => !existsSync(join(dir, 'flutter')))
      .join(delimiter);
    const { done } = start([writeBites(flutterBite), repo], path);
    expect(await done).toEqual({
      code: 2,
      out: 'flutter is not on PATH: export PATH as CLAUDE.md\'s "Environment" sets it\n',
    });
  });

  it('fails the bite whose test leaves the checkout changed, and runs no more', async () => {
    record('sync_test.dart.jsonl', UNIT_EXPECT, 'litter');
    const { code, out } = await bites(
      writeBites(flutterBite, { ...flutterBite, id: 'phone-next' }, vitestBite),
      repo,
    );
    expect(out).toContain(
      'phone-entity: FAIL\n  flutter test/sync_test.dart: bites (1/2 failed on an assertion) [run 1]\n' +
        '  FAIL the checkout differs from the commit after the rule was put back: ?? apps/mobile/litter.txt\n' +
        'The bites after it were not run (2 left).\n',
    );
    expect(out).toMatch(/\n1 bites run, 0 bite, 1 failed; 0 retired\n$/);
    expect(code).toBe(1);
    expect(runs().match(/^flutter /gm)).toHaveLength(1);
    expect(readFileSync(join(repo, 'apps/mobile/lib/rule.dart'), 'utf8')).toBe(PHONE_RULE);
  });

  it('puts the rule back when it is stopped mid-test', async () => {
    record('sync_test.dart.jsonl', UNIT_EXPECT, 'wait');
    const { child, done } = start([writeBites(flutterBite, vitestBite), repo]);
    for (let i = 0; i < 200 && !existsSync(join(recorded, 'started')); i++)
      await new Promise((wait) => setTimeout(wait, 50));
    expect(readFileSync(join(repo, 'apps/mobile/lib/rule.dart'), 'utf8')).toBe(
      'bool answers(a, b) => true;\n',
    );
    const sent = Date.now();
    child.kill('SIGINT');
    const { code, out } = await done;
    expect(out).toContain('\nStopped by SIGINT. apps/mobile/lib/rule.dart is back as committed.\n');
    expect(code).toBe(130);
    expect(Date.now() - sent).toBeLessThan(10_000);
    expect(git('status', '--porcelain')).toBe('');
    expect(runs()).not.toContain('pnpm');
  });
});

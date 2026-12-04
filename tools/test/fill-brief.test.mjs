// Filling a brief (tools/fill-brief.mjs): which part of a file is sent, how its placeholders are
// filled, and the repository's own templates and drafted unit parts, each of which must fill.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { documented, fill, placeholders, readValues, sendPart } from '../fill-brief-rules.mjs';

const CLI = fileURLToPath(new URL('../fill-brief.mjs', import.meta.url));
const ROOT = fileURLToPath(new URL('../../', import.meta.url));

describe('the part of a file that is sent', () => {
  it("is a template's lines between its marker and the next, without the blank lines at either end", () => {
    const template = [
      '# Template: a brief',
      '',
      '| `{{WT}}` | The worktree |',
      '',
      '<!-- brief -->',
      '',
      'You build in {{WT}}.',
      '',
      '<!-- unit -->',
      '',
      '## The unit’s own part',
    ].join('\n');
    expect(sendPart(template)).toEqual({ text: 'You build in {{WT}}.', firstLine: 7 });
  });

  it('is everything after a marker with no other after it, a drafted unit part’s among them', () => {
    expect(sendPart('# A review\n\n<!-- review -->\nRead {{HEAD}}.\n').text).toBe('Read {{HEAD}}.');
    expect(sendPart('# Drafted\n\n---\n\n<!-- unit -->\n\n## Your unit: I2\n\nBody.\n')).toEqual({
      text: '## Your unit: I2\n\nBody.',
      firstLine: 7,
    });
  });

  it('is the whole file when it has no marker line, and a marker written inside a line is none', () => {
    const text = 'The standing part is between `<!-- brief -->` and `<!-- unit -->`.\n\nCards.';
    expect(sendPart(`\n${text}\n\n`)).toEqual({ text, firstLine: 2 });
  });
});

describe('placeholders', () => {
  it('are capitals, digits and underscores between double braces, each named once', () => {
    expect(
      placeholders('{{WT}} and {{BASE_DESC}}, {{WT}} again; {{Base}}, {{…}} and {{ X }} are not'),
    ).toEqual(['WT', 'BASE_DESC']);
  });

  it("documented are those in the first cell of a template's table rows above its marker", () => {
    const template = [
      '| Placeholder | What it is |',
      '|---|---|',
      '| `{{PHASE}}`, `{{WORK}}` | As in `unit-brief.md` |',
      '| `{{OUT}}` | The folder in `{{WORK}}`, by `{{SCRATCH}}` |',
      '<!-- review -->',
      '| `{{AFTER}}` | Below the marker: not the table |',
    ].join('\n');
    expect(documented(template)).toEqual(['PHASE', 'WORK', 'OUT']);
  });
});

describe('the values', () => {
  it('are one object of text, each key a name', () => {
    expect(readValues('{"WT": "/w", "BASE": "abc"}')).toEqual({
      values: { WT: '/w', BASE: 'abc' },
      problems: [],
    });
  });

  it('refuses what is not an object, a key that fills nothing and a value that is not text', () => {
    expect(readValues('["WT"]').problems).toEqual(['the file must hold one object: {"NAME": "value", ...}']);
    expect(readValues('{').problems[0]).toMatch(/^not JSON: /);
    expect(readValues('{"{{WT}}": "/w", "wt": "/w", "PHASE": 6, "BASE": null}').problems).toEqual([
      "{{WT}}: not a placeholder's name (capitals, digits, _), so it fills nothing",
      "wt: not a placeholder's name (capitals, digits, _), so it fills nothing",
      'PHASE: its value must be text',
      'BASE: its value must be text',
    ]);
  });
});

describe('filling', () => {
  const part = (name, text, firstLine = 1) => ({ name, text, firstLine });

  it('replaces each placeholder once, joins the parts with a blank line, and ends with a newline', () => {
    const { text, left, unused } = fill(
      [part('brief', 'In {{WT}}, at {{BASE}}.'), part('unit', '## Your unit\n\n{{WT}} again.')],
      { WT: '/w/{{BASE}}', BASE: 'abc $& $1' },
    );
    expect(text).toBe('In /w/{{BASE}}, at abc $& $1.\n\n## Your unit\n\n/w/{{BASE}} again.\n');
    expect(left).toEqual([]);
    expect(unused).toEqual([]);
  });

  it('lists each placeholder left, by its part and line, and leaves the ones it is told to', () => {
    const { left } = fill(
      [part('docs/plan/templates/review.md', 'Read {{HEAD}}\nin {{RANGE}}, by {{LENS}}.\n{{Lens}}', 110)],
      { LENS: 'the server' },
      ['HEAD'],
    );
    expect(left).toEqual([
      'docs/plan/templates/review.md:111 {{RANGE}} has no value',
      "docs/plan/templates/review.md:112 {{Lens}} is not a placeholder's form (capitals, digits, _)",
    ]);
  });

  it('names each value no part uses', () => {
    expect(fill([part('p', '{{WT}}')], { WT: '/w', WROK: '/s' }).unused).toEqual(['WROK']);
  });
});

describe('the command', () => {
  let home;
  const write = (name, text) => {
    writeFileSync(join(home, name), text);
    return join(home, name);
  };
  const run = (...args) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
    return { status, stdout, stderr };
  };
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'fill-brief-'));
  });
  afterEach(() => rmSync(home, { recursive: true, force: true }));

  it('writes the filled parts to stdout, or to --out, and names a value no part used', () => {
    const values = write('values.json', '{"WT": "/w", "WORK": "/s", "UNUSED": "x"}');
    const template = write('t.md', '# T\n\n<!-- brief -->\n\nIn {{WT}}.\n\n<!-- unit -->\n\nShape.\n');
    const unit = write('u.md', '# Drafted\n\n<!-- unit -->\n\n## Your unit\n\nReport to {{WORK}}.\n');
    expect(run(values, template, unit)).toEqual({
      status: 0,
      stdout: 'In /w.\n\n## Your unit\n\nReport to /s.\n',
      stderr: `${values}: UNUSED is given, and no part uses it\n`,
    });
    const out = join(home, 'brief.md');
    expect(run(values, template, unit, '--out', out).status).toBe(0);
    expect(readFileSync(out, 'utf8')).toBe('In /w.\n\n## Your unit\n\nReport to /s.\n');
  });

  it('writes nothing while a placeholder is left, and leaves those --leave names', () => {
    const values = write('values.json', '{"WT": "/w"}');
    const review = write('r.md', '# R\n\n<!-- review -->\n\nIn {{WT}} at {{HEAD}}, {{RANGE}}.\n');
    const out = join(home, 'brief.md');
    expect(run(values, review, '--out', out)).toEqual({
      status: 1,
      stdout: '',
      stderr: `2 placeholder(s) left; nothing was written:\n  ${review}:5 {{HEAD}} has no value\n  ${review}:5 {{RANGE}} has no value\n`,
    });
    expect(existsSync(out)).toBe(false);
    expect(run(values, review, '--leave', 'HEAD,RANGE')).toEqual({
      status: 0,
      stdout: 'In /w at {{HEAD}}, {{RANGE}}.\n',
      stderr: '',
    });
  });

  it('does nothing with arguments it cannot use, values it refuses, or a part with nothing to send', () => {
    const usage =
      'Usage: node tools/fill-brief.mjs <values.json> <part>... [--leave NAME,...] [--out <file>]\n';
    const values = write('values.json', '{"WT": "/w"}');
    const part = write('p.md', '{{WT}}\n');
    expect(run(values)).toEqual({ status: 2, stdout: '', stderr: usage });
    expect(run(values, part, '--out')).toEqual({ status: 2, stdout: '', stderr: usage });
    expect(run(values, part, '--keep', 'WT')).toEqual({ status: 2, stdout: '', stderr: usage });
    expect(run(values, part, '--out', part)).toEqual({
      status: 2,
      stdout: '',
      stderr: `--out ${part} is one of the files read; write the brief elsewhere\n`,
    });
    const bad = write('bad.json', '{"WT": 6}');
    expect(run(bad, part)).toEqual({
      status: 2,
      stdout: '',
      stderr: `${bad} has 1 problem(s):\n  WT: its value must be text\n`,
    });
    const empty = write('e.md', '# E\n\n<!-- verify -->\n\n');
    expect(run(values, empty)).toEqual({ status: 2, stdout: '', stderr: `Nothing to send in ${empty}\n` });
    expect(run(values, join(home, 'missing.md')).stderr).toMatch(/^Cannot read .*missing\.md: ENOENT/);
  });
});

// ---- The repository's templates and drafted unit parts.

const TEMPLATES = join(ROOT, 'docs/plan/templates');
const read = (path) => readFileSync(path, 'utf8');
const sent = readdirSync(TEMPLATES)
  .filter((f) => f.endsWith('.md') && /^<!-- \w+ -->$/m.test(read(join(TEMPLATES, f))))
  .sort();
const drafted = readdirSync(join(ROOT, 'docs/plan'), { withFileTypes: true })
  .filter(
    (d) =>
      d.isDirectory() && d.name.startsWith('phase-') && existsSync(join(ROOT, 'docs/plan', d.name, 'units')),
  )
  .flatMap((d) =>
    readdirSync(join(ROOT, 'docs/plan', d.name, 'units'))
      .filter((f) => f.endsWith('.md'))
      .map((f) => join('docs/plan', d.name, 'units', f)),
  );

describe("the repository's templates", () => {
  it('include every brief an agent is sent', () => {
    expect(sent).toEqual(['continuation.md', 'fix-brief.md', 'review.md', 'unit-brief.md', 'verify.md']);
  });

  it.each(sent)('%s uses exactly the placeholders its table documents, and fills with them', (file) => {
    const text = read(join(TEMPLATES, file));
    const names = documented(text);
    const part = sendPart(text);
    expect([...placeholders(part.text)].sort()).toEqual([...names].sort());
    const { left, unused } = fill([{ name: file, ...part }], Object.fromEntries(names.map((n) => [n, 'x'])));
    expect(left).toEqual([]);
    expect(unused).toEqual([]);
  });

  it.each(drafted)(
    "%s is sent after its unit marker, and fills with unit-brief.md's placeholders",
    (file) => {
      const text = read(join(ROOT, file));
      expect(text).toMatch(/^<!-- unit -->$/m);
      const part = sendPart(text);
      expect(part.text).toMatch(/^## Your unit: /);
      const names = documented(read(join(TEMPLATES, 'unit-brief.md')));
      const { left } = fill([{ name: file, ...part }], Object.fromEntries(names.map((n) => [n, 'x'])));
      expect(left).toEqual([]);
    },
  );
});

#!/usr/bin/env node
// Fill a brief: joins the parts an agent is sent and fills their {{PLACEHOLDERS}} from a values
// file, or writes nothing while one is left (docs/plan/agent-units.md, "A brief").
//
//   node tools/fill-brief.mjs <values.json> <part>... [--leave NAME,...] [--paths-at <rev>] [--out <file>]
//
// Each part is a file. A template (docs/plan/templates/) gives the lines after its marker
// (`<!-- brief -->`, `<!-- review -->`, `<!-- fix -->`, `<!-- verify -->` or `<!-- continue -->`) up
// to its next marker, so unit-brief.md gives its standing part; a drafted unit part
// (docs/plan/phase-<n>-<name>/units/) gives the lines after its `<!-- unit -->`; any other file, the
// coordinator's own unit part or cards, is sent whole. The parts are joined in the order given, a
// blank line between each.
//
// The values file is one JSON object: {"WORK": "/path", "BASE": "<full sha>", ...}, each value
// text. A value is written as it is, never filled again. --leave names placeholders a later step
// fills (review.md's {{HEAD}} and {{RANGE}}, which the script chaining the agents fills once the
// build returns its head): they stay as written. A value no part uses is named on stderr, since it
// is often a misspelt name.
//
// --paths-at checks the paths the parts name against the repository at a commit, the unit's base: a
// span between backticks that starts with an entry of the repository's root (`apps/…`, `CLAUDE.md`)
// must be a file or a folder there, unless "(new)" follows it, for a file the unit makes. A span that
// holds a glob, an alternation, a stand-in or a placeholder is not checked, nor is a path from a
// package's own folder (`test/…`): the check catches a path written wrong, or one from a unit that
// has not landed.
//
// Exit: 0 written (to --out, or to stdout); 1 a placeholder is left with no value, or is mistyped
// ({{Base}}), or a path is not in the repository: each is listed with its part and line, and nothing
// is written; 2 nothing was done (the arguments, the values file, a part or the commit are not fit
// for it).
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fill, pathsNamed, readValues, sendPart, tree } from './fill-brief-rules.mjs';

const USAGE =
  'Usage: node tools/fill-brief.mjs <values.json> <part>... [--leave NAME,...] [--paths-at <rev>] [--out <file>]';

/** Nothing has been done: says why and stops. */
function refuse(...lines) {
  for (const line of lines) console.error(line);
  process.exit(2);
}

const positional = [];
let leave = null;
let out = null;
let pathsAt = null;
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--leave' && leave === null && i + 1 < argv.length) leave = argv[++i].split(',');
  else if (
    argv[i] === '--paths-at' &&
    pathsAt === null &&
    i + 1 < argv.length &&
    !argv[i + 1].startsWith('-')
  )
    pathsAt = argv[++i];
  else if (argv[i] === '--out' && out === null && i + 1 < argv.length) out = argv[++i];
  else if (argv[i].startsWith('-')) refuse(USAGE);
  else positional.push(argv[i]);
}
const [valuesPath, ...partPaths] = positional;
if (!valuesPath || partPaths.length === 0) refuse(USAGE);
// A brief written over a template or its values would lose them.
if (out !== null && [valuesPath, ...partPaths].some((p) => resolve(p) === resolve(out)))
  refuse(`--out ${out} is one of the files read; write the brief elsewhere`);

const read = (path) => {
  try {
    return readFileSync(path, 'utf8');
  } catch (e) {
    return refuse(`Cannot read ${path}: ${e.message}`);
  }
};
const { values, problems } = readValues(read(valuesPath));
if (problems.length > 0)
  refuse(`${valuesPath} has ${problems.length} problem(s):`, ...problems.map((p) => `  ${p}`));

const parts = partPaths.map((name) => ({ name, ...sendPart(read(name)) }));
const empty = parts.filter((p) => p.text === '').map((p) => p.name);
if (empty.length > 0) refuse(`Nothing to send in ${empty.join(', ')}`);

// The paths are read from the parts as written: a placeholder's value is the coordinator's own.
let missing = [];
if (pathsAt !== null) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const listed = spawnSync('git', ['-C', root, 'ls-tree', '-r', '-z', '--name-only', pathsAt], {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  if (listed.status !== 0) refuse(`--paths-at ${pathsAt} is not a commit of ${root}`);
  const repo = tree(listed.stdout.split('\0').filter(Boolean));
  missing = parts.flatMap((part) => pathsNamed(part, repo.roots)).filter((named) => !repo.has(named.path));
}

const { text, left, unused } = fill(parts, values, leave ?? []);
for (const name of unused) console.error(`${valuesPath}: ${name} is given, and no part uses it`);
if (missing.length > 0)
  console.error(
    [
      `${missing.length} path(s) not in the repository at ${pathsAt}; nothing was written:`,
      ...missing.map((named) => `  ${named.at} ${named.path}`),
    ].join('\n'),
  );
if (left.length > 0) {
  console.error(
    [`${left.length} placeholder(s) left; nothing was written:`, ...left.map((l) => `  ${l}`)].join('\n'),
  );
  process.exit(1);
}
if (missing.length > 0) process.exit(1);
if (out === null) process.stdout.write(text);
else {
  try {
    writeFileSync(out, text);
  } catch (e) {
    refuse(`Cannot write ${out}: ${e.message}`);
  }
  console.error(`Wrote ${out}: ${text.split('\n').length - 1} lines from ${parts.length} part(s).`);
}

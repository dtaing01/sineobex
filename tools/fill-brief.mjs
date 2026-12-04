#!/usr/bin/env node
// Fill a brief: joins the parts an agent is sent and fills their {{PLACEHOLDERS}} from a values
// file, or writes nothing while one is left (docs/plan/agent-units.md, "A brief").
//
//   node tools/fill-brief.mjs <values.json> <part>... [--leave NAME,...] [--out <file>]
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
// Exit: 0 written (to --out, or to stdout); 1 a placeholder is left with no value, or is mistyped
// ({{Base}}): each is listed with its part and line, and nothing is written; 2 nothing was done (the
// arguments, the values file or a part are not fit for it).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fill, readValues, sendPart } from './fill-brief-rules.mjs';

const USAGE = 'Usage: node tools/fill-brief.mjs <values.json> <part>... [--leave NAME,...] [--out <file>]';

/** Nothing has been done: says why and stops. */
function refuse(...lines) {
  for (const line of lines) console.error(line);
  process.exit(2);
}

const positional = [];
let leave = null;
let out = null;
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (argv[i] === '--leave' && leave === null && i + 1 < argv.length) leave = argv[++i].split(',');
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

const { text, left, unused } = fill(parts, values, leave ?? []);
for (const name of unused) console.error(`${valuesPath}: ${name} is given, and no part uses it`);
if (left.length > 0) {
  console.error(
    [`${left.length} placeholder(s) left; nothing was written:`, ...left.map((l) => `  ${l}`)].join('\n'),
  );
  process.exit(1);
}
if (out === null) process.stdout.write(text);
else {
  try {
    writeFileSync(out, text);
  } catch (e) {
    refuse(`Cannot write ${out}: ${e.message}`);
  }
  console.error(`Wrote ${out}: ${text.split('\n').length - 1} lines from ${parts.length} part(s).`);
}

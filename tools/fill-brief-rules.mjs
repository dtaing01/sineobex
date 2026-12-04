// Rules for tools/fill-brief.mjs: which part of a file is sent, which placeholders it holds, and how
// they are filled. Nothing here reads or writes a file (fill-brief.mjs does).

/**
 * A line that starts the part of a file an agent is sent: a template's (`brief`, `review`, `fix`,
 * `verify`, `continue`) or a drafted unit part's (`unit`). The next such line ends it, so
 * unit-brief.md's standing part stops where its description of the unit's own part starts.
 */
const MARKER = /^<!-- (brief|review|fix|verify|continue|unit) -->[ \t]*$/;
/** A placeholder: capitals, digits and underscores between double braces. */
const PLACEHOLDER = /\{\{([A-Z][A-Z0-9_]*)\}\}/g;
const NAME = /^[A-Z][A-Z0-9_]*$/;
/** Double braces around anything else on one line: a placeholder mistyped, never filled. */
const LOOKALIKE = /\{\{[^{}\n]*\}\}/g;

/**
 * The part of a file an agent is sent, with the line it starts on (from 1): the lines after its
 * first marker line, up to its next or its end; a file with no marker line is sent whole. Blank
 * lines at either end are dropped.
 */
export function sendPart(text) {
  const lines = text.split('\n');
  const marks = lines.flatMap((line, i) => (MARKER.test(line) ? [i] : []));
  let start = marks.length > 0 ? marks[0] + 1 : 0;
  let end = marks.length > 1 ? marks[1] : lines.length;
  while (start < end && lines[start].trim() === '') start++;
  while (end > start && lines[end - 1].trim() === '') end--;
  return { text: lines.slice(start, end).join('\n'), firstLine: start + 1 };
}

/** The names of the placeholders a text holds, each once, in the order they first stand. */
export const placeholders = (text) => [...new Set([...text.matchAll(PLACEHOLDER)].map((m) => m[1]))];

/**
 * The placeholders a template's table documents: each name in the first cell of a row that starts
 * with one, above its marker line. The rows' other cells may name others: they are not counted.
 */
export function documented(text) {
  const lines = text.split('\n');
  const mark = lines.findIndex((line) => MARKER.test(line));
  const head = mark < 0 ? lines : lines.slice(0, mark);
  return [
    ...new Set(
      head.filter((line) => line.startsWith('| `{{')).flatMap((line) => placeholders(line.split('|')[1])),
    ),
  ];
}

/**
 * The values a values file gives: a JSON object, each key a placeholder's name and each value text.
 * A value that is not text would be written as "[object Object]" or a number's digits, so it is
 * refused, as is a key that could fill nothing.
 */
export function readValues(source) {
  let values;
  try {
    values = JSON.parse(source);
  } catch (e) {
    return { values: {}, problems: [`not JSON: ${e.message}`] };
  }
  if (values === null || typeof values !== 'object' || Array.isArray(values))
    return { values: {}, problems: ['the file must hold one object: {"NAME": "value", ...}'] };
  const problems = [];
  for (const [key, value] of Object.entries(values)) {
    if (!NAME.test(key))
      problems.push(`${key}: not a placeholder's name (capitals, digits, _), so it fills nothing`);
    else if (typeof value !== 'string') problems.push(`${key}: its value must be text`);
  }
  return { values, problems };
}

/**
 * Fills the parts, each {name, text, firstLine}, joined by a blank line. Each placeholder is
 * replaced once, so a value that holds double braces is written as it is. What is left unfilled
 * (but for the names in `leave`), each with its part and line, and what was given and not used.
 */
export function fill(parts, values, leave = []) {
  const left = [];
  const used = new Set();
  for (const part of parts) {
    part.text.split('\n').forEach((line, i) => {
      const at = `${part.name}:${part.firstLine + i}`;
      for (const [whole] of line.matchAll(LOOKALIKE)) {
        const name = whole.slice(2, -2);
        if (!NAME.test(name)) left.push(`${at} ${whole} is not a placeholder's form (capitals, digits, _)`);
        else if (Object.hasOwn(values, name)) used.add(name);
        else if (!leave.includes(name)) left.push(`${at} ${whole} has no value`);
      }
    });
  }
  const text = `${parts
    .map((p) =>
      p.text.replace(PLACEHOLDER, (whole, name) => (Object.hasOwn(values, name) ? values[name] : whole)),
    )
    .join('\n\n')}\n`;
  const unused = Object.keys(values).filter((name) => !used.has(name));
  return { text, left, unused };
}

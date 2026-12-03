/**
 * The allergy hard stop (phase 6 design 5.4; BM-91, CO-17). Pure: no database, no clock, no network.
 * packages/contract/test-vectors/allergy-check.json holds every answer; the phone's
 * apps/mobile/lib/orders/allergy_check.dart gives the same ones, so an order the phone placed with no
 * stop is one this re-check finds clear, unless the server holds an allergy or a word the phone did
 * not.
 */
import { normalizeName } from '../patients/normalize.ts';

/** An allergy on record, as the check reads it. */
export interface AllergyOnRecord {
  id: string;
  substance: string;
  status: 'active' | 'entered_in_error';
}

// A side this short is too likely to sit inside a name it does not stand for ("IV" in "IV start
// kit"), so it matches only a side that is the same. Counted in code points, as the phone counts
// them: a letter beyond the first plane is two UTF-16 units here and one rune there.
const SHORTEST_RUN = 3;

const KEPT = /^[\p{L}\p{Nd}]$/u;
const MARK = /^\p{M}$/u;
const FINAL_SIGMA = '\u03c2';
const SIGMA = '\u03c3';

// Where the two sides' platforms read a code point differently, both read it from this table first,
// with the server's answer (Unicode 17's): the phone's case mapping and categories are older (no
// lower case for Cherokee, Georgian or Adlam capitals; none of the letters Unicode 17 added). Each
// row is [first, last, read as]: the code points from first to last are letters read as the run
// that starts at "read as" (themselves when it is first), or marks, dropped, when it is null. Made
// by reading every code point from 0 to 0x10FFFF, between two letters, on both sides and comparing;
// a new Unicode version on either side is a reason to compare again.
const PINNED_RUNS: readonly (readonly [number, number, number | null])[] = [
  [0x0130, 0x0130, 0x0130],
  [0x037f, 0x037f, 0x03f3],
  [0x0524, 0x0524, 0x0525],
  [0x0526, 0x0526, 0x0527],
  [0x0528, 0x0528, 0x0529],
  [0x052a, 0x052a, 0x052b],
  [0x052c, 0x052c, 0x052d],
  [0x052e, 0x052e, 0x052f],
  [0x088f, 0x088f, 0x088f],
  [0x0c5c, 0x0c5c, 0x0c5c],
  [0x0cdc, 0x0cdc, 0x0cdc],
  [0x10c7, 0x10c7, 0x2d27],
  [0x10cd, 0x10cd, 0x2d2d],
  [0x13a0, 0x13ef, 0xab70],
  [0x13f0, 0x13f5, 0x13f8],
  [0x1acf, 0x1add, null],
  [0x1ae0, 0x1aeb, null],
  [0x1c89, 0x1c89, 0x1c8a],
  [0x1c90, 0x1cba, 0x10d0],
  [0x1cbd, 0x1cbf, 0x10fd],
  [0x2c2f, 0x2c2f, 0x2c5f],
  [0x2c70, 0x2c70, 0x0252],
  [0x2c7e, 0x2c7f, 0x023f],
  [0x2ceb, 0x2ceb, 0x2cec],
  [0x2ced, 0x2ced, 0x2cee],
  [0x2cf2, 0x2cf2, 0x2cf3],
  [0xa660, 0xa660, 0xa661],
  [0xa698, 0xa698, 0xa699],
  [0xa69a, 0xa69a, 0xa69b],
  [0xa78d, 0xa78d, 0x0265],
  [0xa790, 0xa790, 0xa791],
  [0xa792, 0xa792, 0xa793],
  [0xa796, 0xa796, 0xa797],
  [0xa798, 0xa798, 0xa799],
  [0xa79a, 0xa79a, 0xa79b],
  [0xa79c, 0xa79c, 0xa79d],
  [0xa79e, 0xa79e, 0xa79f],
  [0xa7a0, 0xa7a0, 0xa7a1],
  [0xa7a2, 0xa7a2, 0xa7a3],
  [0xa7a4, 0xa7a4, 0xa7a5],
  [0xa7a6, 0xa7a6, 0xa7a7],
  [0xa7a8, 0xa7a8, 0xa7a9],
  [0xa7aa, 0xa7aa, 0x0266],
  [0xa7ab, 0xa7ab, 0x025c],
  [0xa7ac, 0xa7ac, 0x0261],
  [0xa7ad, 0xa7ad, 0x026c],
  [0xa7ae, 0xa7ae, 0x026a],
  [0xa7b0, 0xa7b0, 0x029e],
  [0xa7b1, 0xa7b1, 0x0287],
  [0xa7b2, 0xa7b2, 0x029d],
  [0xa7b3, 0xa7b3, 0xab53],
  [0xa7b4, 0xa7b4, 0xa7b5],
  [0xa7b6, 0xa7b6, 0xa7b7],
  [0xa7b8, 0xa7b8, 0xa7b9],
  [0xa7ba, 0xa7ba, 0xa7bb],
  [0xa7bc, 0xa7bc, 0xa7bd],
  [0xa7be, 0xa7be, 0xa7bf],
  [0xa7c0, 0xa7c0, 0xa7c1],
  [0xa7c2, 0xa7c2, 0xa7c3],
  [0xa7c4, 0xa7c4, 0xa794],
  [0xa7c5, 0xa7c5, 0x0282],
  [0xa7c6, 0xa7c6, 0x1d8e],
  [0xa7c7, 0xa7c7, 0xa7c8],
  [0xa7c9, 0xa7c9, 0xa7ca],
  [0xa7cb, 0xa7cb, 0x0264],
  [0xa7cc, 0xa7cc, 0xa7cd],
  [0xa7ce, 0xa7ce, 0xa7cf],
  [0xa7cf, 0xa7cf, 0xa7cf],
  [0xa7d0, 0xa7d0, 0xa7d1],
  [0xa7d2, 0xa7d2, 0xa7d3],
  [0xa7d4, 0xa7d4, 0xa7d5],
  [0xa7d6, 0xa7d6, 0xa7d7],
  [0xa7d8, 0xa7d8, 0xa7d9],
  [0xa7da, 0xa7da, 0xa7db],
  [0xa7dc, 0xa7dc, 0x019b],
  [0xa7f1, 0xa7f1, 0xa7f1],
  [0xa7f5, 0xa7f5, 0xa7f6],
  [0x104b0, 0x104d3, 0x104d8],
  [0x10570, 0x1057a, 0x10597],
  [0x1057c, 0x1058a, 0x105a3],
  [0x1058c, 0x10592, 0x105b3],
  [0x10594, 0x10595, 0x105bb],
  [0x10940, 0x10959, 0x10940],
  [0x10c80, 0x10cb2, 0x10cc0],
  [0x10d50, 0x10d65, 0x10d70],
  [0x10ec5, 0x10ec7, 0x10ec5],
  [0x10efa, 0x10efb, null],
  [0x118a0, 0x118bf, 0x118c0],
  [0x11b60, 0x11b67, null],
  [0x11db0, 0x11ddb, 0x11db0],
  [0x11de0, 0x11de9, 0x11de0],
  [0x16e40, 0x16e5f, 0x16e60],
  [0x16ea0, 0x16eb8, 0x16ebb],
  [0x16ebb, 0x16ed3, 0x16ebb],
  [0x16ff2, 0x16ff3, 0x16ff2],
  [0x187f8, 0x187ff, 0x187f8],
  [0x18d09, 0x18d1e, 0x18d09],
  [0x18d80, 0x18df2, 0x18d80],
  [0x1e6c0, 0x1e6de, 0x1e6c0],
  [0x1e6e0, 0x1e6e2, 0x1e6e0],
  [0x1e6e3, 0x1e6e3, null],
  [0x1e6e4, 0x1e6e5, 0x1e6e4],
  [0x1e6e6, 0x1e6e6, null],
  [0x1e6e7, 0x1e6ed, 0x1e6e7],
  [0x1e6ee, 0x1e6ef, null],
  [0x1e6f0, 0x1e6f4, 0x1e6f0],
  [0x1e6f5, 0x1e6f5, null],
  [0x1e6fe, 0x1e6ff, 0x1e6fe],
  [0x1e900, 0x1e921, 0x1e922],
  [0x2b73a, 0x2b73f, 0x2b73a],
  [0x2cea2, 0x2cead, 0x2cea2],
  [0x323b0, 0x33479, 0x323b0],
];

const PINNED = new Map<number, number | null>(
  PINNED_RUNS.flatMap(([first, last, readAs]) =>
    Array.from(
      { length: last - first + 1 },
      (_, k) => [first + k, readAs === null ? null : readAs + k] as const,
    ),
  ),
);

// The format characters (Unicode Cf, as Unicode 17 has them), which the joined reading drops: a
// soft hyphen, a zero width space, a joiner, a direction mark. A list both sides hold, rather than
// each platform's own table, so the two can't read one differently. None is in the pinned table.
const FORMAT_RUNS: readonly (readonly [number, number])[] = [
  [0x00ad, 0x00ad],
  [0x0600, 0x0605],
  [0x061c, 0x061c],
  [0x06dd, 0x06dd],
  [0x070f, 0x070f],
  [0x0890, 0x0891],
  [0x08e2, 0x08e2],
  [0x180e, 0x180e],
  [0x200b, 0x200f],
  [0x202a, 0x202e],
  [0x2060, 0x2064],
  [0x2066, 0x206f],
  [0xfeff, 0xfeff],
  [0xfff9, 0xfffb],
  [0x110bd, 0x110bd],
  [0x110cd, 0x110cd],
  [0x13430, 0x1343f],
  [0x1bca0, 0x1bca3],
  [0x1d173, 0x1d17a],
  [0xe0001, 0xe0001],
  [0xe0020, 0xe007f],
];

const FORMAT = new Set<number>(
  FORMAT_RUNS.flatMap(([first, last]) => Array.from({ length: last - first + 1 }, (_, k) => first + k)),
);

/**
 * One letter in lower case, read on its own: the one code point its lower case gives, else the
 * letter as it is (a lower case of two code points, as İ's, would put a mark into the word). Final
 * sigma is sigma, so a word typed in capitals matches it written small.
 */
function lowerOne(letter: string): string {
  const lower = letter.toLowerCase();
  const one = [...lower].length === 1 ? lower : letter;
  return one === FINAL_SIGMA ? SIGMA : one;
}

/**
 * A side as written (5.4), which reads every script where the name normalization (D43) reads Latin
 * alone: every letter (Unicode L) and decimal digit (Nd) kept, each lower-cased on its own; a mark
 * (M) dropped, as the normalization drops a combining accent; every other code point a space; runs
 * of spaces one, the ends trimmed; null when nothing is left.
 */
export function asWritten(text: string): string | null {
  return written(text, false);
}

/**
 * A side as written with each format character dropped too (`FORMAT_RUNS`), so a soft hyphen or a
 * zero width space inside a word joins it here and parts it in `asWritten`: a name pasted with one,
 * "Peni\u00ADcillin", still meets a penicillin allergy, and a Persian word written with a zero width
 * non-joiner still meets its spelling written joined.
 */
export function asWrittenJoined(text: string): string | null {
  return written(text, true);
}

function written(text: string, joined: boolean): string | null {
  let out = '';
  for (const point of text) {
    const code = point.codePointAt(0)!;
    const pinned = PINNED.get(code);
    if (pinned !== undefined) {
      if (pinned !== null) out += String.fromCodePoint(pinned);
    } else if (KEPT.test(point)) out += lowerOne(point);
    else if (!MARK.test(point) && !(joined && FORMAT.has(code))) out += ' ';
  }
  const words = out
    .split(' ')
    .filter((word) => word !== '')
    .join(' ');
  return words === '' ? null : words;
}

/** Whether `inner`'s words come, whole and in order, inside `outer`'s (both read the same way). */
const runOf = (inner: string, outer: string): boolean => ` ${outer} `.includes(` ${inner} `);

const pointsIn = (side: string): number => [...side].length;

const sidesMatch = (a: string, b: string): boolean =>
  a === b || (pointsIn(a) >= SHORTEST_RUN && pointsIn(b) >= SHORTEST_RUN && (runOf(a, b) || runOf(b, a)));

/** The three readings of a side, each compared only with the same reading of another. */
const READINGS: readonly ((text: string) => string | null)[] = [normalizeName, asWritten, asWrittenJoined];

/**
 * Which of a patient's allergies an order of an item matches (5.4). The item's name, each of its
 * allergy words and each allergy's substance are read three ways: normalized as names are (D43),
 * which folds Latin accents and reads no other script; as written (`asWritten`), which reads every
 * script, case aside; and as written with each format character dropped (`asWrittenJoined`). Two
 * readings match when they are equal, or one is a run of whole words, in order, inside the other;
 * an allergy matches when any reading of its substance matches the same reading of the item's name
 * or of one of its words. A missed match is a missed stop, and a false one only asks for an
 * override with a reason, so the check errs towards matching. A side that reads as nothing matches
 * nothing, and an allergy entered in error never matches. The IDs come back sorted.
 *
 * PLAN-OPEN (BM-91): the check reads words, never meaning. A plural and an abbreviation are other
 * words; "latex-free" stops a latex allergy; a word written with and without an accent its script
 * writes only sometimes (Greek's tonos, Russian's ё for е) is two words; a letter typed as a letter
 * and a mark is another letter; words that differ only in their vowel signs (Devanagari and the
 * other scripts that write vowels as marks) are one word; a number or symbol the normalization reads
 * as letters (Ⅷ, ½, ℞) is a space as written, so "Factor Ⅷ" stops a "Factor Ⅸ" allergy; and in a
 * script written without spaces (Chinese, Japanese, Thai) a word inside a longer run matches only
 * when it is given on its own, as an allergy word.
 */
export function allergyMatches(i: {
  itemName: string;
  allergenTerms: readonly string[];
  allergies: readonly AllergyOnRecord[];
}): string[] {
  const texts = [i.itemName, ...i.allergenTerms];
  const sides = READINGS.map((read) => texts.map(read).filter((side) => side !== null));
  return i.allergies
    .filter((allergy) => {
      if (allergy.status === 'entered_in_error') return false;
      return READINGS.some((read, k) => {
        const substance = read(allergy.substance);
        return substance !== null && sides[k]!.some((side) => sidesMatch(side, substance));
      });
    })
    .map((allergy) => allergy.id)
    .sort();
}

/** What the check finds once an order's override is counted. */
export type AllergyOutcome = 'clear' | 'overridden' | 'unchecked';

/**
 * What the check finds once an order's override is counted (5.4): clear when nothing matches,
 * whatever the override names (its allergy may have been entered in error since); overridden when
 * the override names every match; unchecked when it leaves one out, as when the phone did not hold
 * that allergy.
 */
export function allergyOutcome(i: {
  matches: readonly string[];
  overrideIds: readonly string[];
}): AllergyOutcome {
  if (i.matches.length === 0) return 'clear';
  return i.matches.every((id) => i.overrideIds.includes(id)) ? 'overridden' : 'unchecked';
}

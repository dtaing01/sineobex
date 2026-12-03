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
// kit"), so it matches only a side that is the same.
const SHORTEST_RUN = 3;

/** Whether `inner`'s words come, whole and in order, inside `outer`'s (both normalized). */
const runOf = (inner: string, outer: string): boolean => ` ${outer} `.includes(` ${inner} `);

const sidesMatch = (a: string, b: string): boolean =>
  a === b || (a.length >= SHORTEST_RUN && b.length >= SHORTEST_RUN && (runOf(a, b) || runOf(b, a)));

/**
 * Which of a patient's allergies an order of an item matches (5.4): the item's name or one of its
 * allergy words and the allergy's substance, each normalized as names are (D43), are equal, or one
 * is a run of whole words, in order, inside the other. It reads words, not meaning: a plural is
 * another word, and a latex allergy stops latex-free gloves. A side that normalizes to nothing (a
 * script the normalization does not read) matches nothing, and an allergy entered in error never
 * matches. The IDs come back sorted.
 */
export function allergyMatches(i: {
  itemName: string;
  allergenTerms: readonly string[];
  allergies: readonly AllergyOnRecord[];
}): string[] {
  const sides = [i.itemName, ...i.allergenTerms].map(normalizeName).filter((side) => side !== null);
  return i.allergies
    .filter((allergy) => {
      if (allergy.status === 'entered_in_error') return false;
      const substance = normalizeName(allergy.substance);
      return substance !== null && sides.some((side) => sidesMatch(side, substance));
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

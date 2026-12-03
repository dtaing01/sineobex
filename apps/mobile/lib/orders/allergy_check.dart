/// The allergy hard stop (phase 6 design 5.4; BM-91, CO-17). Pure: no database, no clock, no
/// network.
///
/// The server's services/api/src/orders/allergy-check.ts holds the same [allergyMatches] and
/// [allergyOutcome], and packages/contract/test-vectors/allergy-check.json pins both: an order this
/// phone places with no stop is one the server's re-check finds clear, unless the server holds an
/// allergy or a word this phone did not.
library;

import '../patients/normalize.dart' show normalizeName;

// A side this short is too likely to sit inside a name it does not stand for ("IV" in "IV start
// kit"), so it matches only a side that is the same.
const _shortestRun = 3;

/// Whether [inner]'s words come, whole and in order, inside [outer]'s (both normalized).
bool _runOf(String inner, String outer) => ' $outer '.contains(' $inner ');

bool _sidesMatch(String a, String b) =>
    a == b || (a.length >= _shortestRun && b.length >= _shortestRun && (_runOf(a, b) || _runOf(b, a)));

/// Which of a patient's [allergies] an order of an item matches (5.4): the item's [itemName] or one
/// of its [allergenTerms] and the allergy's substance, each normalized as names are (D43), are equal,
/// or one is a run of whole words, in order, inside the other. It reads words, not meaning: a plural
/// is another word, and a latex allergy stops latex-free gloves. A side that normalizes to nothing (a
/// script the normalization does not read) matches nothing, and an allergy that is not active
/// (entered in error, here or on the server: `AllergyView.active`) never matches. The IDs come back
/// sorted.
List<String> allergyMatches({
  required String itemName,
  required List<String> allergenTerms,
  required Iterable<({String id, String substance, bool active})> allergies,
}) {
  final sides = [
    for (final side in [itemName, ...allergenTerms]) ?normalizeName(side),
  ];
  return [
    for (final allergy in allergies)
      if (allergy.active)
        if (normalizeName(allergy.substance) case final substance?)
          if (sides.any((side) => _sidesMatch(side, substance))) allergy.id,
  ]..sort();
}

/// What the check finds once an order's override is counted. The names are the wire values.
enum AllergyOutcome { clear, overridden, unchecked }

/// What the check finds once an order's override is counted (5.4): clear when nothing matches,
/// whatever the override names (its allergy may have been entered in error since); overridden when
/// the override names every match; unchecked when it leaves one out. Anything but clear is the hard
/// stop on this phone.
AllergyOutcome allergyOutcome({required List<String> matches, required Iterable<String> overrideIds}) {
  if (matches.isEmpty) return AllergyOutcome.clear;
  final overridden = overrideIds.toSet();
  return matches.every(overridden.contains) ? AllergyOutcome.overridden : AllergyOutcome.unchecked;
}

/// What an order needs, what the phone offers, what an order's result must be and who reads an
/// order (phase 6 design 5.1, 5.3). Pure: no database, no clock, no network.
///
/// The server's services/api/src/orders/rules.ts holds the same [mayOrderItem], [orderProblem] and
/// [orderVisibleTo], and packages/contract/test-vectors/order-rules.json pins both. [itemOffered] is
/// the phone's alone, and the same file pins it.
library;

import '../encounters/encounter_models.dart' show VisitKind;
import '../presets/models.dart' show CategoryBehaviour, ChoiceResult, ItemSensitivity, LabResult, NumberResult;

/// A flag a stored order can carry, each a reason a Program Admin looks at it (4.3, 5.4). [code] is
/// the wire value.
enum ReviewFlag {
  allergyUnchecked('allergy_unchecked'),
  needsMedicalCredential('needs_medical_credential'),
  needsOrderingCredential('needs_ordering_credential');

  const ReviewFlag(this.code);
  final String code;
}

/// Whether the credential an order is given under may give its item: flags, never a refusal, since
/// the server judges the credential only and a person charts what they did. A Medical item needs a
/// credential that charts Medical; a medication, one that orders too.
List<ReviewFlag> mayOrderItem({
  required bool itemMedical,
  required CategoryBehaviour behaviour,
  required bool chartMedical,
  required bool orderMedications,
}) => [
  if (itemMedical && !chartMedical) ReviewFlag.needsMedicalCredential,
  if (behaviour == CategoryBehaviour.medication && !orderMedications) ReviewFlag.needsOrderingCredential,
];

/// How the Orders screen offers an item. The names are the wire values.
enum ItemOffer { listed, disabled, hidden }

/// What the phone offers (5.1): a Medical item only in a Medical visit that has a patient, to a
/// credential that charts Medical; a medication listed but disabled for one that may not order. The
/// visit's kind decides only this: the server judges the credential alone ([mayOrderItem]).
ItemOffer itemOffered({
  required VisitKind visitKind,
  required bool hasPatient,
  required bool itemMedical,
  required CategoryBehaviour behaviour,
  required bool chartMedical,
  required bool orderMedications,
}) {
  if (itemMedical && (visitKind != VisitKind.medical || !hasPatient || !chartMedical)) return ItemOffer.hidden;
  if (behaviour == CategoryBehaviour.medication && !orderMedications) return ItemOffer.disabled;
  return ItemOffer.listed;
}

/// Why an order's result is refused. [code] is the wire value.
enum OrderProblem {
  resultInvalid('result_invalid'),
  resultMissing('result_missing');

  const OrderProblem(this.code);
  final String code;
}

// Digits with an optional decimal part and an optional leading minus: what the number field sends,
// and nothing a person could read two ways (no exponent, comma, sign or space).
final _number = RegExp(r'^-?[0-9]+(\.[0-9]+)?$');

/// Whether an order's [value] (its lab result, or null) fits [result], what its item records at the
/// order's version (5.1): an item that records nothing takes none; a choice takes one of its options
/// exactly, as written; a number takes digits. An item that records something and is given nothing
/// is missing its result, and an empty value is nothing given: it says no more than a blank field.
OrderProblem? orderProblem(String? value, LabResult? result) {
  final given = value == '' ? null : value;
  if (result == null) return given == null ? null : OrderProblem.resultInvalid;
  if (given == null) return OrderProblem.resultMissing;
  final fits = switch (result) {
    ChoiceResult(:final options) => options.contains(given),
    NumberResult() => _number.hasMatch(given),
  };
  return fits ? null : OrderProblem.resultInvalid;
}

/// Who reads an order (5.1; D156): its author always; anyone else only with patients.view, the item
/// read as a note of its marks is read, and a line a mapping suggested only by a reader of its note
/// ([fromNote] null for a line no mapping suggested). A Medical item asks what a Medical note does
/// ([readsMedical]). A sensitive one, whatever its Medical mark, is read as a sensitive note type,
/// which is Medical: it asks patients.view_sensitive ([viewSensitive]) and [readsMedical] both, the
/// sensitive projection (PL-23), so the answer is the same whether a caller passes the key or the
/// projection. A treatment one asks besides a credential that charts Medical (CO-1, CO-19).
/// [itemMedical] and [sensitivity] are the strictest marks the caller read. A voided order's reason
/// goes to its author and a Program Admin only (PL-35).
({bool visible, bool voidReasonShown}) orderVisibleTo({
  required bool isAuthor,
  required bool isProgramAdmin,
  required bool canViewPatients,
  required bool readsMedical,
  required bool viewSensitive,
  required bool chartsMedical,
  required bool itemMedical,
  required ItemSensitivity sensitivity,
  required ({bool readable})? fromNote,
  required bool voided,
}) {
  final visible =
      isAuthor ||
      (canViewPatients &&
          (fromNote == null || fromNote.readable) &&
          (!itemMedical || readsMedical) &&
          (sensitivity == ItemSensitivity.none || (viewSensitive && readsMedical)) &&
          (sensitivity != ItemSensitivity.treatment || chartsMedical));
  return (visible: visible, voidReasonShown: visible && voided && (isAuthor || isProgramAdmin));
}

/**
 * What an order needs, what its result must be and who reads it (phase 6 design 5.1, 5.3). Pure: no
 * database, no clock, no network. packages/contract/test-vectors/order-rules.json holds every
 * answer; the phone's apps/mobile/lib/orders/rules.dart gives the same ones, with itemOffered, which
 * only the phone asks.
 */
import type { ItemBody, ItemSensitivity, OrderCategoryBody } from '@sineobex/presets';

/** The flags a stored order can carry, each a reason a Program Admin looks at it (4.3, 5.4). */
export const REVIEW_FLAGS = [
  'allergy_unchecked',
  'needs_medical_credential',
  'needs_ordering_credential',
] as const;
export type ReviewFlag = (typeof REVIEW_FLAGS)[number];

/** The flags of the credential an order was given under: mayOrderItem's, never the allergy check's. */
export type CredentialFlag = Exclude<ReviewFlag, 'allergy_unchecked'>;

/** What an item's category makes it: a supply, a medication or a lab test (phase 5 4.4). */
export type CategoryBehaviour = OrderCategoryBody['behaviour'];

/**
 * Whether the credential an order was given under may give its item (5.1): flags, never a refusal,
 * since the server judges the credential only and a person charts what they did. A Medical item
 * needs a credential that charts Medical; a medication, one that orders too. Read at the order's
 * item version, with the credential signedUnder finds for the order's time (PL-30).
 */
export function mayOrderItem(i: {
  itemMedical: boolean;
  behaviour: CategoryBehaviour;
  chartMedical: boolean;
  orderMedications: boolean;
}): CredentialFlag[] {
  const flags: CredentialFlag[] = [];
  if (i.itemMedical && !i.chartMedical) flags.push('needs_medical_credential');
  if (i.behaviour === 'medication' && !i.orderMedications) flags.push('needs_ordering_credential');
  return flags;
}

/** An item as an order's result is read: its body at the order's version. */
export type OrderedItem = Pick<ItemBody, 'result'>;

/** Why an order's result is refused: one given where none fits, or none where one is asked for. */
export type OrderProblem = 'result_invalid' | 'result_missing';

// Digits with an optional decimal part and an optional leading minus: what the phone's number field
// sends, and nothing a person could read two ways (no exponent, comma, sign or space).
const NUMBER = /^-?[0-9]+(\.[0-9]+)?$/;

/**
 * Whether an order's `value` (its lab result, or null) fits its item at the order's version (5.1): an
 * item that records nothing takes none; a choice takes one of its options exactly, as written; a
 * number takes digits. An item that records something and is given nothing is missing its result,
 * and an empty value is nothing given: it says no more than a blank field.
 */
export function orderProblem(value: string | null, item: OrderedItem): OrderProblem | null {
  const result = item.result;
  const given = value === '' ? null : value;
  if (result === null) return given === null ? null : 'result_invalid';
  if (given === null) return 'result_missing';
  const fits = result.type === 'choice' ? result.options.includes(given) : NUMBER.test(given);
  return fits ? null : 'result_invalid';
}

/** Who reads an order, and whether its void reason with it. */
export interface OrderShown {
  visible: boolean;
  voidReasonShown: boolean;
}

/**
 * Who reads an order (5.1; D156): its author always; anyone else only with patients.view, the item
 * read as a note of its marks is read, and a line a mapping suggested only by a reader of its note.
 * A Medical item asks what a Medical note does (`readsMedical`: mayViewProblems). A sensitive one,
 * whatever its Medical mark, is read as a sensitive note type, which is Medical: it asks
 * patients.view_sensitive (`viewSensitive`) and `readsMedical` both, the sensitive projection
 * (PL-23), so the answer is the same whether a caller passes the key or the projection; else a
 * custom role holding patients.view and patients.view_sensitive alone would read who was given a
 * Non-Medical sensitive kit. A treatment one asks besides a credential that charts Medical, as a
 * treatment record section (CO-1, CO-19). `itemMedical` and `sensitivity` are the strictest marks
 * the caller read (the item's at the order's version and now, and for a bundled line those of its
 * bundle's items). A voided order's reason goes to its author and a Program Admin only (PL-35); an
 * order not voided has none to show.
 */
export function orderVisibleTo(i: {
  isAuthor: boolean;
  isProgramAdmin: boolean;
  canViewPatients: boolean;
  readsMedical: boolean;
  viewSensitive: boolean;
  chartsMedical: boolean;
  itemMedical: boolean;
  sensitivity: ItemSensitivity;
  /** Null for a line no mapping suggested; else whether the reader may read the note it fired on. */
  fromNote: { readable: boolean } | null;
  voided: boolean;
}): OrderShown {
  const visible =
    i.isAuthor ||
    (i.canViewPatients &&
      (i.fromNote === null || i.fromNote.readable) &&
      (!i.itemMedical || i.readsMedical) &&
      (i.sensitivity === 'none' || (i.viewSensitive && i.readsMedical)) &&
      (i.sensitivity !== 'treatment' || i.chartsMedical));
  return { visible, voidReasonShown: visible && i.voided && (i.isAuthor || i.isProgramAdmin) };
}

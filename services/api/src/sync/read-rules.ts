import { visibleAnswers } from '@sineobex/forms';
import { BODY_SCHEMAS, type FlagTier, type ItemSensitivity, type PresetBodyOf } from '@sineobex/presets';
import { patientAlertShown } from '../alerts/banners.ts';
import type { TeamScope } from '../auth/context.ts';
import {
  ACCESS_RULES,
  CAPABILITIES,
  type AccessRule,
  type Credential,
  type Permission,
} from '../auth/permissions.ts';
import type { Tx } from '../db/database.ts';
import { loadSigner } from '../encounters/signer.ts';
import { orderVisibleTo, type OrderShown } from '../orders/rules.ts';
import { projectionFor } from '../patients/projection.ts';
import { RULES } from './entities/index.ts';
import { actingAuthor, answersOf, noteRules, noteTypeOf } from './entities/note.ts';
import { byDefinition, DefinitionError, noteReader, type StoredRecord } from './records.ts';

/**
 * Who may read a record of each kind through sync at all (phase 3 design 3.6, 4.1; phase 4
 * lifecycle 6.1, 6.4 rule 7). The one copy (D99; the coordinator's decision on review findings
 * VA-1 and VS-1): the sync read refuses a request by it (routes/sync.ts requireRead), the review
 * queue hides a held change by it (review.ts shownChange), and a value sent back to a phone holds
 * nothing by it (apply.ts fieldForAnswer), so the three cannot drift. The sync read feeds editing,
 * so a visit's records need encounters.chart, its orders among them (phase 6 design 5.1); a problem
 * and its notes the problem list's rule; every other record, a referral, a flag change and a patient
 * alert among them, patients.view. The note rule, a sensitive problem's, a flag's (phase 5 design
 * 6.2), a Medical visit's summary's, an order's and an alert's (phase 6 design 5.1, 5.5) come after
 * this.
 */
export type ReadNeed = { permission: Permission } | { rule: AccessRule };

export function readNeed(entity: string): ReadNeed {
  switch (entity) {
    case 'encounter':
    case 'encounter_note':
    case 'note_signoff':
    case 'note_addendum':
    case 'note_correction':
    case 'encounter_order':
      return { permission: 'encounters.chart' };
    case 'problem':
    case 'problem_note':
      return { rule: 'mayViewProblems' };
    default:
      return { permission: 'patients.view' };
  }
}

/** Whether [permissions] read a record of [entity] through sync at all (readNeed). */
export function readsEntity(permissions: ReadonlySet<Permission>, entity: string): boolean {
  const need = readNeed(entity);
  return 'rule' in need ? ACCESS_RULES[need.rule](permissions) : permissions.has(need.permission);
}

/** A sensitive problem, and a note on one, is read with patients.view_sensitive (Oct 19). */
export const sensitiveHidden = (
  permissions: ReadonlySet<Permission>,
  problem: Pick<StoredRecord, 'attributes'> | null,
): boolean => problem?.attributes.sensitive === true && !permissions.has('patients.view_sensitive');

/** What the flag rule, and a flag change's own rules, read of one of the team's flags. */
export interface FlagHead {
  /** The body's tier, as text: `primary` or `secondary` in every body the API writes. */
  tier: string | null;
  sensitive: boolean;
  state: 'active' | 'archived';
}

/** One of the team's flags with what the chart, the team index, search and the flag list show of it. */
export interface TeamFlag extends FlagHead {
  id: string;
  tier: FlagTier;
  name: string;
  /** One of the named colours (FLAG_COLORS). */
  color: string;
  rank: number;
}

/**
 * The team's flags as they are now, each its head and its current version's body; only [flagId]'s
 * when one is named. Sensitive is read without a cast: a cast of a body no writer leaves would fail
 * with class 22, which stops a push at every retry (lifecycle 4.1), so such a body reads as not
 * sensitive. The one read of a flag every reader of the flag rule asks.
 */
const flagRows = (tx: Tx, teamId: string, flagId: string | null) => tx<TeamFlag[]>`
    select p.id, v.body ->> 'tier' as tier, coalesce(v.body -> 'sensitive' = 'true'::jsonb, false) as sensitive,
           p.state, v.body ->> 'name' as name, v.body ->> 'color' as color, v.body -> 'rank' as rank
    from sineobex.team_presets p
    join sineobex.team_preset_versions v
      on v.team_id = p.team_id and v.preset_id = p.id and v.version = p.current_version
    where p.team_id = ${teamId} and p.kind = 'flag' ${flagId === null ? tx`` : tx`and p.id = ${flagId}`}`;

/**
 * One of the team's flags as it is now; null when the id names no flag of the team (another kind of
 * preset, another team's, nothing).
 */
export async function flagHead(tx: Tx, teamId: string, flagId: string): Promise<FlagHead | null> {
  const [flag] = await flagRows(tx, teamId, flagId);
  return flag ?? null;
}

/** Every flag of the team as it is now, archived ones included, by ID. */
export async function teamFlags(tx: Tx, teamId: string): Promise<ReadonlyMap<string, TeamFlag>> {
  return new Map((await flagRows(tx, teamId, null)).map((f) => [f.id, f]));
}

/**
 * The flag rule, the one copy (design 6.2, D99, D136): whether [permissions] may not see [flag], a
 * flag the team does not hold or a sensitive one. The sync read, the review queue, a value sent
 * back, the chart, the team index, search and the flag routes all ask it.
 *
 * PLAN-OPEN (PL-23): who sees a sensitive flag? Whoever sees a sensitive problem: patients.view_sensitive
 * with the problem list (Projection.sensitive, the same on either surface), so a flag tells no
 * reader what the problem list would not.
 */
export const flagHidden = (
  permissions: ReadonlySet<Permission>,
  flag: Pick<FlagHead, 'sensitive'> | null,
): boolean => flag === null || (flag.sensitive && !projectionFor(permissions, 'portal').sensitive);

/**
 * A flag change as [readerId] may see it (design 6.2): nothing of it when [flag], its flag as the
 * team holds it now, is hidden from them; else the change, without its reason or its mark's when it
 * is entered in error and they neither made it nor are a Program Admin. A reason left out leaves no
 * key, and the mark's field holds `{}`: marked, and nothing of why.
 *
 * PLAN-OPEN (PL-18): what happens to a flag change made on the wrong patient? It is marked entered in
 * error, and its reasons are then shown only to its author and Program Admins: a reason written
 * about one patient is kept from the readers of another's chart.
 * PLAN-OPEN (PL-19): who counts as a Program Admin here, with no new keys? A holder of
 * team.manage_users, as phase 4's assign reads it.
 */
export function flagChangeShown(
  permissions: ReadonlySet<Permission>,
  readerId: string,
  change: StoredRecord,
  flag: Pick<FlagHead, 'sensitive'> | null,
): StoredRecord | null {
  if (flagHidden(permissions, flag)) return null;
  if (
    change.status !== 'entered_in_error' ||
    change.authorUserId === readerId ||
    permissions.has('team.manage_users')
  )
    return change;
  const { reason: _, ...attributes } = change.attributes;
  return { ...change, attributes, values: { ...change.values, enteredInError: {} } };
}

/**
 * Whether [permissions] read this stored record through sync at all: its kind's rule (readNeed),
 * then a sensitive problem's, for the problem and for a note on it, and the flag rule for a flag
 * change. What a note shows of its answers, a visit of its summary and a flag change of its reasons,
 * the caller asks next, and so whether an order or an alert is read, whose rules ask who the reader
 * is (orderShown, alertShown).
 */
export async function readsRecord(
  tx: Tx,
  permissions: ReadonlySet<Permission>,
  record: StoredRecord,
): Promise<boolean> {
  if (!readsEntity(permissions, record.entity)) return false;
  if (record.entity === 'problem') return !sensitiveHidden(permissions, record);
  if (record.entity === 'problem_note') {
    const problem = await RULES.problem.load(tx, record.teamId, record.attributes.problemId as string, false);
    return !sensitiveHidden(permissions, problem);
  }
  if (record.entity === 'patient_flag_change')
    return !flagHidden(permissions, await flagHead(tx, record.teamId, record.attributes.flagId as string));
  return true;
}

/** Who reads a record: their user ID, their role's keys and their credential now. */
export interface Reader {
  userId: string;
  permissions: ReadonlySet<Permission>;
  credential: Credential;
}

/** The signed-in person, as the records read, the review queue and the online reads ask of them. */
export const scopeReader = (scope: Pick<TeamScope, 'principal' | 'team'>): Reader => ({
  userId: scope.principal.userId,
  permissions: scope.team.permissions,
  credential: scope.team.credential,
});

/**
 * A change's sender, as a value sent back to their phone is read (apply.ts fieldForAnswer): the keys
 * the push holds for them and their credential now, as visibleAnswers reads them (note.ts); none
 * when they never were a member.
 */
export async function senderReader(
  tx: Tx,
  sender: { teamId: string; authorId: string; permissions: ReadonlySet<Permission> },
): Promise<Reader> {
  const member = await loadSigner(tx, sender.teamId, sender.authorId);
  return {
    userId: sender.authorId,
    permissions: sender.permissions,
    credential: member?.credential ?? 'none',
  };
}

/** What an order is read by of its items (design 5.1): whether one is Medical, and how sensitive. */
export interface ItemMarks {
  medical: boolean;
  sensitivity: ItemSensitivity;
}

const SENSITIVITY_RANK: Record<ItemSensitivity, number> = { none: 0, sensitive: 1, treatment: 2 };

/** The stricter of two marks: Medical if either is, and the higher sensitivity. */
const stricter = (a: ItemMarks, b: ItemMarks): ItemMarks => ({
  medical: a.medical || b.medical,
  sensitivity:
    SENSITIVITY_RANK[b.sensitivity] > SENSITIVITY_RANK[a.sensitivity] ? b.sensitivity : a.sensitivity,
});

/** A preset body parsed as its kind's schema; one that does not parse marks nothing a rule can tell. */
function bodyOf<K extends 'item' | 'bundle'>(kind: K, body: unknown): PresetBodyOf<K> {
  const parsed = BODY_SCHEMAS[kind].safeParse(body);
  if (!parsed.success) throw new DefinitionError();
  return parsed.data as PresetBodyOf<K>;
}

/** An item body's marks: one stored before sensitivity was a mark is read as marked none. */
const marksOf = (body: PresetBodyOf<'item'>): ItemMarks => ({
  medical: body.medical,
  sensitivity: body.sensitivity ?? 'none',
});

/** What an order names that the read rule reads: a stored order's attributes, or a held create's value. */
export interface OrderNames {
  itemId: string;
  itemVersion: number;
  bundleId: string | null;
  bundleVersion: number | null;
  noteId: string | null;
}

/**
 * The marks an order is read by (design 5.1; CO-19): its item's at the version the order names and as
 * the team holds it now, and, for a line a bundle suggested, those of every item the bundle's version
 * lists, as the team holds them now; the strictest of them all. So raising a mark hides past orders at
 * once, and nothing lowered later shows one to a reader it was hidden from. A bundle the team does not
 * hold at that version is none, as the order stores it (order.ts). An item the team does not hold, a
 * version it does not hold, and a body that does not parse are a DefinitionError: what they would mark
 * cannot be told. Every read names the team (D146).
 */
export async function orderMarks(tx: Tx, teamId: string, order: OrderNames): Promise<ItemMarks> {
  const [item] = await tx<{ ordered: unknown; head: unknown }[]>`
    select o.body as ordered, h.body as head
    from sineobex.team_presets p
    join sineobex.team_preset_versions o
      on o.team_id = p.team_id and o.preset_id = p.id and o.version = ${order.itemVersion}
    join sineobex.team_preset_versions h
      on h.team_id = p.team_id and h.preset_id = p.id and h.version = p.current_version
    where p.team_id = ${teamId} and p.id = ${order.itemId} and p.kind = 'item'`;
  if (!item) throw new DefinitionError();
  let marks = stricter(marksOf(bodyOf('item', item.ordered)), marksOf(bodyOf('item', item.head)));
  if (order.bundleId === null || order.bundleVersion === null) return marks;
  const [bundle] = await tx<{ body: unknown }[]>`
    select v.body from sineobex.team_presets p
    join sineobex.team_preset_versions v
      on v.team_id = p.team_id and v.preset_id = p.id and v.version = ${order.bundleVersion}
    where p.team_id = ${teamId} and p.id = ${order.bundleId} and p.kind = 'bundle'`;
  if (!bundle) return marks;
  const listed = [...new Set(bodyOf('bundle', bundle.body).lines.map((l) => l.itemId.toLowerCase()))];
  const heads = await tx<{ body: unknown }[]>`
    select v.body from sineobex.team_presets p
    join sineobex.team_preset_versions v
      on v.team_id = p.team_id and v.preset_id = p.id and v.version = p.current_version
    where p.team_id = ${teamId} and p.id = any(${listed}::uuid[]) and p.kind = 'item'`;
  if (heads.length !== listed.length) throw new DefinitionError();
  for (const head of heads) marks = stricter(marks, marksOf(bodyOf('item', head.body)));
  return marks;
}

/**
 * Whether [reader] may read a note: visibleAnswers gives them it, as whoever acts as its author or
 * anyone else, as the visit read asks (encounters/read.ts noteAsRead). A note the team does not
 * hold, and one whose definition the server cannot read, is not: what it would hide cannot be told.
 * A phase 2 note, with no definition, is read whole.
 */
async function noteReadable(tx: Tx, reader: Reader, teamId: string, noteId: string): Promise<boolean> {
  const note = await noteRules.load(tx, teamId, noteId, false);
  if (!note) return false;
  try {
    const type = await noteTypeOf(tx, note);
    if (type === undefined) return true;
    const asReader = noteReader(reader.permissions, reader.credential, reader.userId === actingAuthor(note));
    return byDefinition(() => visibleAnswers(type, answersOf(note), asReader)) !== null;
  } catch (err) {
    if (err instanceof DefinitionError) return false;
    throw err;
  }
}

/** Who reads an order, and the marks they were read by: none for its author, or when they cannot be read. */
export type OrderRead = OrderShown & { marks: ItemMarks | null };

/**
 * Who reads an order, and its void reason with it (design 5.1, D99; orders/rules.ts orderVisibleTo):
 * the one copy the records read, the review queue, a value sent back and every online read of an
 * order ask, once the reader holds the read's own key. Its author always. Anyone else by its strictest
 * marks (orderMarks) and, for a line a mapping suggested, by the note it fired on (noteReadable). An
 * order whose marks cannot be read is hidden from all but its author, as a note the server cannot
 * read is. [order] is an order as stored, or as a held create or void would leave it.
 *
 * PLAN-OPEN (CO-19): which items' orders are sensitive details, and who reads them? By the item's
 * sensitivity: a `sensitive` item's orders as a sensitive note is read (patients.view_sensitive with
 * the problem list's keys), a `treatment` item's also with a credential that charts Medical, as a
 * treatment record section (CO-1); the marks read at the order's version and now, the stricter
 * counting, and a bundled line also by its bundle's items, since the bundle's name tells what it was
 * for.
 * PLAN-OPEN (PL-35): who reads why an order was removed? Its author and a Program Admin (PL-19's
 * team.manage_users), as a flag change's reasons (PL-18); everyone else reads it removed, the reason's
 * key left out, since the commonest removal is a line charted on the wrong patient.
 */
export async function orderRead(
  tx: Tx,
  reader: Reader,
  teamId: string,
  order: OrderNames & { authorUserId: string; voided: boolean },
): Promise<OrderRead> {
  const isAuthor = order.authorUserId === reader.userId;
  if (isAuthor) return { visible: true, voidReasonShown: order.voided, marks: null };
  let marks: ItemMarks;
  try {
    marks = await orderMarks(tx, teamId, order);
  } catch (err) {
    if (err instanceof DefinitionError) return { visible: false, voidReasonShown: false, marks: null };
    throw err;
  }
  const { permissions } = reader;
  const shown = orderVisibleTo({
    isAuthor,
    isProgramAdmin: permissions.has('team.manage_users'),
    canViewPatients: permissions.has('patients.view'),
    readsMedical: ACCESS_RULES.mayViewProblems(permissions),
    viewSensitive: permissions.has('patients.view_sensitive'),
    chartsMedical: CAPABILITIES[reader.credential].chartMedical,
    itemMedical: marks.medical,
    sensitivity: marks.sensitivity,
    fromNote:
      order.noteId === null ? null : { readable: await noteReadable(tx, reader, teamId, order.noteId) },
    voided: order.voided,
  });
  return { ...shown, marks };
}

/** What a stored order names and is, as the read rule reads it. */
export const storedOrder = (order: StoredRecord): OrderNames & { authorUserId: string; voided: boolean } => ({
  itemId: order.attributes.itemId as string,
  itemVersion: order.attributes.itemVersion as number,
  bundleId: order.attributes.bundleId as string | null,
  bundleVersion: order.attributes.bundleVersion as number | null,
  noteId: order.attributes.noteId as string | null,
  authorUserId: order.authorUserId,
  voided: order.values.voided !== null,
});

/**
 * A stored order as [reader] may see it (orderRead): null when it is hidden from them, and voided
 * with its reason left out when that is not theirs to read: the field's value `{}`, voided and nothing
 * of why, as flagChangeShown leaves a mark's.
 */
export async function orderShown(tx: Tx, reader: Reader, order: StoredRecord): Promise<StoredRecord | null> {
  const read = await orderRead(tx, reader, order.teamId, storedOrder(order));
  if (!read.visible) return null;
  if (order.values.voided === null || read.voidReasonShown) return order;
  return { ...order, values: { ...order.values, voided: {} } };
}

/** What the alert rule reads of a patient alert: who added it, and whether they marked it sensitive. */
export interface AlertMark {
  authorUserId: string;
  sensitive: boolean;
}

/** A stored alert's mark; anything but a mark of not sensitive is read as sensitive. */
export const storedAlert = (alert: StoredRecord): AlertMark => ({
  authorUserId: alert.authorUserId,
  sensitive: alert.attributes.sensitive !== false,
});

/**
 * Who reads a patient alert, once the chart is read (design 5.5; alerts/banners.ts
 * patientAlertShown): one not marked sensitive, everyone; one marked, its author and a reader with the
 * sensitive projection (PL-23). The one copy the records read, the review queue, a value sent back and
 * the chart answer ask. One the reader may not see is absent, never blanked.
 *
 * PLAN-OPEN (CO-18): is TB or HIV status in a patient alert a sensitive detail? Its author marks it,
 * and a marked alert is read as a sensitive flag is, by the sensitive projection, or by its author.
 */
export const alertShown = (reader: Pick<Reader, 'userId' | 'permissions'>, alert: AlertMark): boolean =>
  patientAlertShown({
    isAuthor: alert.authorUserId === reader.userId,
    sensitiveProjection: projectionFor(reader.permissions, 'portal').sensitive,
    sensitive: alert.sensitive,
  });

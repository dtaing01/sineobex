import type { z } from '@hono/zod-openapi';
import { BODY_SCHEMAS, type PresetBodyOf } from '@sineobex/presets';
import { CAPABILITIES } from '../../auth/permissions.ts';
import type { Tx } from '../../db/database.ts';
import { signedUnder } from '../../encounters/signed-under.ts';
import { credentialChangesAfter, loadSigner } from '../../encounters/signer.ts';
import { writeMovement } from '../../inventory/movements.ts';
import { allergyMatches, allergyOutcome, type AllergyOnRecord } from '../../orders/allergy-check.ts';
import { mayOrderItem, orderProblem, REVIEW_FLAGS, type ReviewFlag } from '../../orders/rules.ts';
import {
  bookkeeping,
  byDefinition,
  DefinitionError,
  invalid,
  notify,
  storeCreate,
  when,
  type EntityRules,
  type FieldMeta,
  type StoredRecord,
} from '../records.ts';
import { loadEncounter } from './encounter.ts';
import { noteRules } from './note.ts';
import { OrderCreate, Retraction, valueParents } from './values.ts';

/**
 * An encounter's orders (phase 6 design 4.3, 5.1, 6.1): an item given or a test done at a visit,
 * placed on the phone and synced. There is no edit: a wrong quantity is a void and a new order, so its
 * one field is `voided`, set once with a reason. An order is taken in every state of its visit and is
 * outside every note's content hash (D57), and it moves stock through its dispense and its void, the
 * movement writer's (inventory/movements.ts), in the change's own transaction.
 *
 * The server checks the credential only, never the visit's kind, which a teammate's switch may not
 * have synced yet (D56), and it flags, never refuses: an item has left the bag whatever the chart
 * says. What it refuses is what the phone can fix by choosing again: an item or a bag the team does
 * not hold, a result the item's version does not take, a note of another visit. Each is checked
 * before the insert, as is every id the value names, so a foreign key never answers first; a
 * bundle, a field map or an outing the team does not hold is provenance only, stored as none.
 *
 * Every read names its team in its own SQL (D5, D146): another team's item, bag, note, allergy or
 * order is found nowhere. Every preset body is read whole and parsed with the presets package's
 * schemas; one that does not parse, an item version the team does not hold, or a rule that throws is
 * a DefinitionError, stored as definition_error, and the queue goes on (design 6).
 */

type Value = z.infer<typeof OrderCreate>;
type ItemBody = PresetBodyOf<'item'>;

/** A preset body parsed as its kind's schema; one that does not parse is no rule's to guess at. */
function bodyOf<K extends 'item' | 'order_category'>(kind: K, body: unknown): PresetBodyOf<K> {
  const parsed = BODY_SCHEMAS[kind].safeParse(body);
  if (!parsed.success) throw new DefinitionError();
  return parsed.data as PresetBodyOf<K>;
}

/**
 * The order's item: its body at the version the order names, which its credential and its result are
 * judged by, and as the team holds it now, whose name and allergy words the allergy re-check reads
 * (5.4: a word added since the phone's copy is what the re-check is for). Null when the team holds no
 * item under this id, in any state; a version it does not hold is a DefinitionError.
 */
async function itemOf(
  tx: Tx,
  teamId: string,
  itemId: string,
  version: number,
): Promise<{ ordered: ItemBody; head: ItemBody } | null> {
  const [row] = await tx<{ kind: string; ordered: unknown; head: unknown }[]>`
    select p.kind, o.body as ordered, h.body as head
    from sineobex.team_presets p
    left join sineobex.team_preset_versions o
      on o.team_id = p.team_id and o.preset_id = p.id and o.version = ${version}
    left join sineobex.team_preset_versions h
      on h.team_id = p.team_id and h.preset_id = p.id and h.version = p.current_version
    where p.team_id = ${teamId} and p.id = ${itemId}`;
  if (!row || row.kind !== 'item') return null;
  if (row.ordered === null || row.head === null) throw new DefinitionError();
  return { ordered: bodyOf('item', row.ordered), head: bodyOf('item', row.head) };
}

/**
 * What the item's category makes it (a supply, a medication or a test), fixed when the category was
 * made (phase 5 rules.ts), so its newest version answers for every order. An item naming a category
 * the team does not hold is a definition fault.
 */
async function behaviourOf(tx: Tx, teamId: string, categoryId: string) {
  const [row] = await tx<{ body: unknown }[]>`
    select v.body from sineobex.team_presets p
    join sineobex.team_preset_versions v
      on v.team_id = p.team_id and v.preset_id = p.id and v.version = p.current_version
    where p.team_id = ${teamId} and p.id = ${categoryId} and p.kind = 'order_category'`;
  if (!row) throw new DefinitionError();
  return bodyOf('order_category', row.body).behaviour;
}

/** Whether the team holds a preset of this kind under this id, in any state (and at this version). */
async function holds(tx: Tx, teamId: string, kind: string, id: string, version?: number): Promise<boolean> {
  const rows =
    version === undefined
      ? await tx`select 1 from sineobex.team_presets where team_id = ${teamId} and id = ${id} and kind = ${kind}`
      : await tx`
          select 1 from sineobex.team_presets p
          join sineobex.team_preset_versions v on v.team_id = p.team_id and v.preset_id = p.id
          where p.team_id = ${teamId} and p.id = ${id} and p.kind = ${kind} and v.version = ${version}`;
  return rows.length > 0;
}

/**
 * When the server first received this change, on the database's clock: when its push held it for
 * review, if it was held (an admin's accept applies it later), else now. As receivedAtOf in
 * records.ts, with the team named: 0029 holds an order's time to it, and so does a movement's, and a
 * patient alert is stored with it (patient-alert.ts).
 */
export async function receiptOf(tx: Tx, teamId: string, changeId: string | null): Promise<Date> {
  const [row] = await tx<{ at: Date }[]>`
    select coalesce((select received_at from sineobex.quarantine_items
                     where team_id = ${teamId} and change_id = ${changeId}::uuid), now()) as at`;
  return row!.at;
}

/**
 * When the server received the visit's create: when its push held it, if an admin's accept made the
 * row later, else when the row was made. As createReceivedAt in records.ts, with the team named. A
 * time a phone gives from before it is not believed (signedUnder's notBefore), as an addendum's.
 */
async function visitReceivedAt(tx: Tx, teamId: string, visit: StoredRecord): Promise<Date> {
  const [row] = await tx<{ at: Date | null }[]>`
    select min(received_at) as at from sineobex.quarantine_items
    where team_id = ${teamId} and entity = 'encounter' and record_id = ${visit.id} and op = 'create'
      and status = 'accepted'`;
  return row?.at ?? visit.createdAt;
}

/**
 * The allergies of the visit's patient, as the allergy check reads them: every record of the
 * patient's merged group (5.4), entered in error among them, which the check passes over.
 */
async function groupAllergies(tx: Tx, teamId: string, patientId: string): Promise<AllergyOnRecord[]> {
  return tx<AllergyOnRecord[]>`
    select a.id, a.substance, a.status from sineobex.patient_allergies a
    join sineobex.patients p on p.team_id = a.team_id and p.id = a.patient_id
    join sineobex.patients me on me.team_id = p.team_id and me.canonical_id = p.canonical_id
    where a.team_id = ${teamId} and me.id = ${patientId}
    order by a.id`;
}

/** The review flags in their one order, so an order's row, its answer and its events read alike. */
const inFlagOrder = (flags: ReadonlySet<ReviewFlag>): ReviewFlag[] =>
  REVIEW_FLAGS.filter((f) => flags.has(f));

/** An order as its row holds it (load's columns). */
interface OrderRow {
  id: string;
  teamId: string;
  encounterId: string;
  itemId: string;
  itemVersion: number;
  quantity: number;
  locationId: string | null;
  outingId: string | null;
  source: Value['source'];
  bundleId: string | null;
  bundleVersion: number | null;
  mapId: string | null;
  noteId: string | null;
  labResult: string | null;
  lot: string | null;
  expiry: string | null;
  overrideAllergyIds: string[] | null;
  overrideReason: string | null;
  reviewFlags: ReviewFlag[];
  voidReason: string | null;
  voidedAt: Date | null;
  orderedAt: Date;
  authorUserId: string;
  clockVerified: boolean;
  version: number;
  fieldVersions: Record<string, number>;
  fieldMeta: Record<string, FieldMeta>;
  receivedAt: Date;
  updatedAt: Date;
  patientId: string | null;
}

/** The parts of a stored order its void reads: what it moves back, and where. */
const voidOf = (rec: StoredRecord) =>
  rec.internal as { itemId: string; locationId: string | null; quantity: number; outingId: string | null };

export const orderRules: EntityRules<Value> = {
  entity: 'encounter_order',
  auditPrefix: 'order',
  // BM-88: whoever charts orders; the credential is judged by its flags, not by the key.
  permission: () => 'encounters.chart',
  // PLAN-OPEN (BM-94): who may remove (void) an order? Its author. A void by anyone else is held for a
  // Program Admin (decide holds a refused permission), whose accept applies it as its sender made it.
  // PLAN-OPEN (BM-107): who decides a Program Admin's void of another member's order in a team whose
  // only reviewer is that admin? Nobody: no one decides their own change, so it waits for a second.
  mayChange: (actor, rec) => rec.authorUserId === actor.authorId || actor.approvedBy !== null,
  // Every change of a visit's records applies one after the other, and a movement takes the team's
  // lock first (D32).
  takesTeamLock: () => true,
  create: OrderCreate,
  parents: (v) => valueParents('encounter_order', 'create', undefined, v),
  parentsOfSet: () => [],

  async applyCreate(ctx, v) {
    const { tx, actor, change: c } = ctx;
    const team = actor.teamId;
    // IDs as the database writes them, so the row, the movement and the events name one form.
    const itemId = v.itemId.toLowerCase();
    const locationId = v.locationId?.toLowerCase() ?? null;
    const noteId = v.noteId?.toLowerCase() ?? null;
    // Its visit, and its note when it names one, exist: apply.ts checked them as its parents.
    const visit = (await loadEncounter(tx, team, v.encounterId, false))!;
    const item = await itemOf(tx, team, itemId, v.itemVersion);
    if (!item) return invalid('unknown_item');
    if (locationId !== null && !(await holds(tx, team, 'bag', locationId))) return invalid('unknown_bag');
    const problem = byDefinition(() => orderProblem(v.labResult, item.ordered));
    if (problem) return invalid(problem);
    if (noteId !== null) {
      const note = (await noteRules.load(tx, team, noteId, false))!;
      if (note.attributes.encounterId !== visit.id) return invalid('note_other_visit');
    }
    // Where a suggested line came from: a bundle or a field map the team does not hold, at the
    // version named, is stored as none and the line kept, as an outing it does not hold is.
    const bundle =
      v.bundleId !== null && (await holds(tx, team, 'bundle', v.bundleId, v.bundleVersion!))
        ? { id: v.bundleId.toLowerCase(), version: v.bundleVersion }
        : { id: null, version: null };
    const mapId =
      v.mapId !== null && (await holds(tx, team, 'field_supply_map', v.mapId)) ? v.mapId.toLowerCase() : null;
    const [outing] =
      v.outingId === null
        ? []
        : await tx<{ id: string }[]>`
            select id from sineobex.bag_outings where team_id = ${team} and id = ${v.outingId}`;

    // PLAN-OPEN (PL-30): what happens to a Medical item ordered under a credential lowered while the
    // phone was offline? Stored and flagged for review, never held: the item has left the bag. The
    // credential is the one signedUnder finds for the order's time, not before the visit reached the
    // server, so a time it does not believe reads the credential now (5.1).
    const author = await loadSigner(tx, team, actor.authorId);
    // A push and an admin's accept both come from a member of the team, removed or not.
    if (!author) throw new Error('an order from someone who was never a member of the team');
    const at = when(c);
    const receipt = await receiptOf(tx, team, c.changeId);
    const under = signedUnder({
      current: { credential: author.credential, fields: author.fields },
      laterChanges: await credentialChangesAfter(tx, team, actor.authorId, at),
      signedAt: at.toISOString(),
      receivedAt: receipt.toISOString(),
      clockVerified: c.clockVerified,
      notBefore: (await visitReceivedAt(tx, team, visit)).toISOString(),
      claimed: null,
    });
    const behaviour = await behaviourOf(tx, team, item.ordered.categoryId);
    const flags = new Set<ReviewFlag>(
      byDefinition(() =>
        mayOrderItem({
          itemMedical: item.ordered.medical,
          behaviour,
          chartMedical: CAPABILITIES[under.credential].chartMedical,
          orderMedications: CAPABILITIES[under.credential].orderMedications,
        }),
      ),
    );
    // The allergy re-check (5.4) over the server's allergies of the patient's group: one the phone
    // did not hold, or a word added to the item since, leaves a match the override does not name.
    // Flagged, never refused (CO-17). An override's IDs are compared as the database writes them.
    const overrideIds = v.allergyOverride?.allergyIds.map((id) => id.toLowerCase()) ?? [];
    const allergies = visit.patientId === null ? [] : await groupAllergies(tx, team, visit.patientId);
    const outcome = byDefinition(() =>
      allergyOutcome({
        matches: allergyMatches({
          itemName: item.head.name,
          allergenTerms: item.head.allergenTerms ?? [],
          allergies,
        }),
        overrideIds,
      }),
    );
    if (outcome === 'unchecked') flags.add('allergy_unchecked');
    const reviewFlags = inFlagOrder(flags);

    let stored: { orderedAt: Date; receivedAt: Date } | null = null;
    return storeCreate(ctx, 'encounter_order', {
      insert: async (input) => {
        // One row a statement, never `on conflict`: an ID the team already holds is answered
        // record_exists. The flags go in with the row, since the guard lets only the void change
        // after it (0029).
        const [taken] = await tx`
          select 1 from sineobex.encounter_orders where team_id = ${input.teamId} and id = ${input.id}`;
        if (taken) return null;
        const [row] = await tx<{ orderedAt: Date; receivedAt: Date }[]>`
          insert into sineobex.encounter_orders (id, team_id, encounter_id, item_id, item_version, quantity,
            location_id, outing_id, source, bundle_id, bundle_version, map_id, note_id, lab_result, lot, expiry,
            override_allergy_ids, override_reason, review_flags, ordered_at, author_user_id, clock_verified,
            created_device_id, change_id, approved_by, received_at)
          values (${input.id}, ${input.teamId}, ${visit.id}, ${itemId}, ${v.itemVersion}, ${v.quantity},
            ${locationId}::uuid, ${outing?.id ?? null}::uuid, ${v.source}, ${bundle.id}::uuid,
            ${bundle.version}::integer, ${mapId}::uuid, ${noteId}::uuid,
            ${v.labResult === '' ? null : v.labResult}, ${v.lot}, ${v.expiry}::date,
            ${v.allergyOverride ? overrideIds : null}::uuid[], ${v.allergyOverride?.reason ?? null},
            ${reviewFlags}::text[], ${at > receipt ? receipt : at}, ${input.authorUserId}, ${input.clockVerified},
            ${input.deviceId}, ${input.changeId}, ${actor.approvedBy}::uuid, ${receipt})
          returning ordered_at, received_at`;
        stored = row!;
        // Its one field is the void, so the create writes no history of its own, as a flag change's.
        return {};
      },
      patientId: visit.patientId,
      action: 'order.created',
      auditDetails: { quantity: v.quantity, source: v.source, flags: reviewFlags },
      after: async () => {
        const id = c.recordId.toLowerCase();
        const event = {
          entity: 'encounter_order',
          entityId: id,
          patientId: visit.patientId,
          deviceTime: new Date(c.deviceTime),
        };
        const about = { ...actor.auditDetails, changeId: c.changeId };
        if (reviewFlags.length > 0) {
          await notify(ctx, actor.authorId, 'order_flagged', 'encounter_order', id);
          await ctx.audit({ ...event, action: 'order.flagged', details: { ...about, flags: reviewFlags } });
        }
        // A person overrode a stop with a reason: logged whatever the re-check finds now (5.4), and
        // never the reason, which is the patient's.
        if (v.allergyOverride) {
          await ctx.audit({
            ...event,
            action: 'order.allergy_override',
            details: {
              ...about,
              allergyIds: overrideIds,
              reasonLength: [...v.allergyOverride.reason].length,
            },
          });
        }
        const { orderedAt, receivedAt } = stored!;
        await writeMovement(tx, ctx.audit, {
          teamId: team,
          bagId: locationId,
          itemId,
          quantity: -v.quantity,
          reason: 'dispense',
          orderId: id,
          at: orderedAt,
          receivedAt,
          recordedBy: actor.authorId,
          clockVerified: c.clockVerified,
          deviceId: actor.deviceId,
          changeId: c.changeId,
          namedOuting: outing?.id ?? null,
        });
        // The flags it was stored with, so the phone holds them before the record reaches it (6.4).
        // Nothing of stock, ever.
        return reviewFlags.length > 0 ? { flags: reviewFlags } : undefined;
      },
    });
  },

  fieldClass: (field) => (field === 'voided' ? 'set_once' : null),
  fieldSchema: (field) => (field === 'voided' ? Retraction : null),

  async load(tx, teamId, id, lock) {
    const rows = await tx<OrderRow[]>`
      select o.id, o.team_id, o.encounter_id, o.item_id, o.item_version, o.quantity, o.location_id, o.outing_id,
             o.source, o.bundle_id, o.bundle_version, o.map_id, o.note_id, o.lab_result, o.lot,
             to_char(o.expiry, 'YYYY-MM-DD') as expiry, o.override_allergy_ids::text[] as override_allergy_ids,
             o.override_reason, o.review_flags, o.void_reason, o.voided_at, o.ordered_at, o.author_user_id,
             o.clock_verified, o.version, o.field_versions, o.field_meta, o.received_at, o.updated_at,
             e.patient_id
      from sineobex.encounter_orders o
      join sineobex.encounters e on e.team_id = o.team_id and e.id = o.encounter_id
      where o.team_id = ${teamId} and o.id = ${id}
      ${lock ? tx`for no key update of o` : tx``}`;
    const r = rows[0];
    if (!r) return null;
    return {
      entity: 'encounter_order',
      id: r.id,
      teamId: r.teamId,
      status: r.voidedAt === null ? 'active' : 'voided',
      authorUserId: r.authorUserId,
      version: r.version,
      // Its visit's patient, as stored (a visit may have none).
      patientId: r.patientId,
      fieldVersions: r.fieldVersions,
      fieldMeta: r.fieldMeta,
      values: { voided: r.voidedAt === null ? null : { reason: r.voidReason } },
      attributes: {
        encounterId: r.encounterId,
        itemId: r.itemId,
        itemVersion: r.itemVersion,
        quantity: r.quantity,
        locationId: r.locationId,
        outingId: r.outingId,
        source: r.source,
        bundleId: r.bundleId,
        bundleVersion: r.bundleVersion,
        mapId: r.mapId,
        noteId: r.noteId,
        labResult: r.labResult,
        lot: r.lot,
        expiry: r.expiry,
        allergyOverride:
          r.overrideAllergyIds === null
            ? null
            : { allergyIds: r.overrideAllergyIds, reason: r.overrideReason },
        flags: r.reviewFlags,
        orderedAt: r.orderedAt.toISOString(),
        clockVerified: r.clockVerified,
      },
      internal: { itemId: r.itemId, locationId: r.locationId, quantity: r.quantity, outingId: r.outingId },
      // Made when the server received it: a held order's hold time.
      createdAt: r.receivedAt,
      updatedAt: r.updatedAt,
    };
  },

  async write(tx, rec, field, value, version, meta) {
    const { reason } = value as { reason: string };
    // Dated by the void's own time, held to its receipt and never before its order's, so a phone
    // clock behind the one that placed it never dates the stock it gives back before the stock left.
    // PLAN-OPEN (BM-106): does a void after a count of its bag give the item back? Yes: a count
    // between the order and its void does not absorb the void, which is right for a line charted on
    // the wrong patient and charted again, and one too many for an order never given.
    const receipt = await receiptOf(tx, rec.teamId, meta.changeId);
    const rows = await tx<{ version: number }[]>`
      update sineobex.encounter_orders
      set void_reason = ${reason}, voided_by = ${meta.by},
          voided_at = greatest(ordered_at, least(${meta.at}::timestamptz, ${receipt}::timestamptz)),
          ${bookkeeping(tx, field, version, meta)}
      where team_id = ${rec.teamId} and id = ${rec.id}
      returning version`;
    return rows[0]!.version;
  },

  writeAction: () => 'order.voided',
  // What its create's event named: never the item or the bag, for any order (design 9).
  writeDetails: (s) => ({
    quantity: s.rec.attributes.quantity,
    source: s.rec.attributes.source,
    flags: s.rec.attributes.flags,
  }),
  // The void gives the stock back where it was taken, dated by the void's time, in its transaction,
  // on the outing its dispense is on (the movement writer finds it); its order's outing only names
  // the outing of the count_absorbed that may follow it.
  async afterWrite(s) {
    const order = voidOf(s.rec);
    const [voided] = await s.tx<{ voidedAt: Date }[]>`
      select voided_at from sineobex.encounter_orders where team_id = ${s.rec.teamId} and id = ${s.rec.id}`;
    await writeMovement(s.tx, s.audit, {
      teamId: s.rec.teamId,
      bagId: order.locationId,
      itemId: order.itemId,
      quantity: order.quantity,
      reason: 'void',
      orderId: s.rec.id,
      at: voided!.voidedAt,
      receivedAt: await receiptOf(s.tx, s.rec.teamId, s.change.changeId),
      recordedBy: s.actor.authorId,
      clockVerified: s.change.clockVerified,
      deviceId: s.actor.deviceId,
      changeId: s.change.changeId,
      namedOuting: order.outingId,
    });
  },
};

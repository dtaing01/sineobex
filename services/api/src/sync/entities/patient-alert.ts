import type { z } from '@hono/zod-openapi';
import type { PatientAlertKind } from '../../alerts/banners.ts';
import type { Tx } from '../../db/database.ts';
import { alertShown, storedAlert } from '../read-rules.ts';
import { bookkeeping, storeCreate, type EntityRules, type FieldMeta, type StoredRecord } from '../records.ts';
import { receiptOf } from './order.ts';
import { PatientAlertCreate, Retraction, valueParents } from './values.ts';

/**
 * A patient's alerts (phase 6 design 4.4, 5.5, 6.2): a short line a team keeps on a chart, a safety,
 * clinical or other concern, added on a phone and ended once, with a reason, when it no longer
 * holds. It copies a flag change's shape (patient-flag-change.ts): never overwritten, and its one
 * change set once, with who and when written beside the reason (patient_alerts_end_with_status,
 * 0030). Unlike a flag change's mark, an end is not only its author's: an alert is the team's word on
 * the patient, and whoever meets them next may be the one who finds it no longer holds.
 *
 * Nothing refuses one but the wire (values.ts): its patient is its only parent, held behind the
 * sender's own held create as any parent is, and a late create naming a merged patient is stored as
 * sent, the chart reading its group's (D27). Who reads one is the read rule's (patientAlertShown,
 * design 5.5): a sensitive one only its author or a reader with the sensitive projection.
 */

type Value = z.infer<typeof PatientAlertCreate>;

/** A patient alert as its row holds it (alertColumns). */
interface AlertRow {
  id: string;
  teamId: string;
  patientId: string;
  kind: PatientAlertKind;
  text: string;
  sensitive: boolean;
  status: 'active' | 'ended';
  endReason: string | null;
  recordedAt: Date;
  clockVerified: boolean;
  authorUserId: string;
  version: number;
  fieldVersions: Record<string, number>;
  fieldMeta: Record<string, FieldMeta>;
  receivedAt: Date;
  updatedAt: Date;
}

// PLAN-OPEN (CO-18): is TB or HIV status in a patient alert a sensitive detail? Its author marks it,
// and its events never say so: they name its kind alone, never its text or its mark, for every alert
// (design 9), since the audit chain is never redacted (D41) and an event that named the mark of some
// alerts would mark the ones it left out.
/** What an alert's two events name of it, its create's and its end's. */
const alertDetails = (kind: unknown) => ({ alertKind: kind });

/**
 * The alert as sync reads it: the one shape the records read, a value sent back and the chart's
 * alerts snapshot, so the phone imports the same record whichever way it came.
 */
function alertRecord(r: AlertRow): StoredRecord {
  return {
    entity: 'patient_alert',
    id: r.id,
    teamId: r.teamId,
    status: r.status,
    authorUserId: r.authorUserId,
    version: r.version,
    patientId: r.patientId,
    fieldVersions: r.fieldVersions,
    fieldMeta: r.fieldMeta,
    values: { ended: r.status === 'ended' ? { reason: r.endReason } : null },
    attributes: {
      patientId: r.patientId,
      kind: r.kind,
      text: r.text,
      sensitive: r.sensitive,
      recordedAt: r.recordedAt.toISOString(),
      clockVerified: r.clockVerified,
    },
    internal: {},
    // Made when the server received it: a held alert's hold time.
    createdAt: r.receivedAt,
    updatedAt: r.updatedAt,
  };
}

async function loadAlert(tx: Tx, teamId: string, id: string, lock: boolean): Promise<StoredRecord | null> {
  const rows = await tx<AlertRow[]>`
    select a.id, a.team_id, a.patient_id, a.kind, a.text, a.sensitive, a.status, a.end_reason, a.recorded_at,
           a.clock_verified, a.author_user_id, a.version, a.field_versions, a.field_meta, a.received_at,
           a.updated_at
    from sineobex.patient_alerts a
    where a.team_id = ${teamId} and a.id = ${id}
    ${lock ? tx`for no key update` : tx``}`;
  const r = rows[0];
  return r ? alertRecord(r) : null;
}

export const patientAlertRules: EntityRules<Value> = {
  entity: 'patient_alert',
  auditPrefix: 'patient_alert',
  // PLAN-OPEN (BM-96): who adds and ends a patient alert? Whoever charts (encounters.chart), online
  // or offline, ending one with a reason, whoever added it. A sender without the key is held for a
  // Program Admin, as any change is. An end from a sender the alert is hidden from is held for a
  // reviewer who may read it, as a hidden flag's change is (D137).
  permission: () => 'encounters.chart',
  // Only from a sender who may read the alert (alertShown): its author always may (CO-18), and an
  // accept carries the whole catalog, so it passes.
  mayChange: (actor, rec) =>
    alertShown({ userId: actor.authorId, permissions: actor.permissions }, storedAlert(rec)),
  // A patient-side record (D32).
  takesTeamLock: () => true,
  create: PatientAlertCreate,
  parents: (v) => valueParents('patient_alert', 'create', undefined, v),
  parentsOfSet: () => [],

  applyCreate(ctx, v) {
    const { tx, actor, change: c } = ctx;
    return storeCreate(ctx, 'patient_alert', {
      insert: async (input) => {
        // One row a statement, never `on conflict`: an ID the team already holds is answered
        // record_exists, and one another team holds meets the key, as it does under row-level security.
        const [taken] = await tx`
          select 1 from sineobex.patient_alerts where team_id = ${input.teamId} and id = ${input.id}`;
        if (taken) return null;
        // Recorded at the change's own time, as an allergy is (D35), and received when the server first
        // had it: a held alert's hold time, not its accept's.
        await tx`
          insert into sineobex.patient_alerts (id, team_id, patient_id, kind, text, sensitive, author_user_id,
            recorded_at, clock_verified, created_device_id, change_id, approved_by, received_at)
          values (${input.id}, ${input.teamId}, ${v.patientId}, ${v.kind}, ${v.text}, ${v.sensitive},
            ${input.authorUserId}, ${input.at}, ${input.clockVerified}, ${input.deviceId}, ${input.changeId},
            ${actor.approvedBy}::uuid, ${await receiptOf(tx, input.teamId, c.changeId)})`;
        // Its one field is the end, so the create writes no history of its own, as a flag change's.
        return {};
      },
      patientId: v.patientId,
      action: 'patient_alert.created',
      auditDetails: alertDetails(v.kind),
    });
  },

  // An alert that no longer holds is ended, once, and stays in the chart's history: a second end is
  // kept in history (set_once), and 0030's guard holds it for every writer.
  fieldClass: (field) => (field === 'ended' ? 'set_once' : null),
  fieldSchema: (field) => (field === 'ended' ? Retraction : null),

  load: loadAlert,

  async write(tx, rec, field, value, version, meta) {
    const { reason } = value as { reason: string };
    const rows = await tx<{ version: number }[]>`
      update sineobex.patient_alerts
      set status = 'ended', end_reason = ${reason}, ended_by = ${meta.by}, ended_at = ${meta.at},
          ${bookkeeping(tx, field, version, meta)}
      where team_id = ${rec.teamId} and id = ${rec.id}
      returning version`;
    return rows[0]!.version;
  },

  writeAction: () => 'patient_alert.ended',
  // What its create's event named: its kind, never its text, its end reason or its mark.
  writeDetails: (s) => alertDetails(s.rec.attributes.kind),
};

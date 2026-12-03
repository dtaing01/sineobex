import type { Tx } from '../../db/database.ts';
import type { EntityRules } from '../records.ts';
import type { AnyRecordEntityName, SyncChangeInput } from '../schemas.ts';
import { aliasRules } from './alias.ts';
import { allergyRules } from './allergy.ts';
import { consentRules } from './consent.ts';
import { encounterRules } from './encounter.ts';
import { idLinkRules } from './id-link.ts';
import { noteAddendumRules } from './note-addendum.ts';
import { noteCorrectionRules } from './note-correction.ts';
import { noteSignoffRules } from './note-signoff.ts';
import { noteRules } from './note.ts';
import { orderRules } from './order.ts';
import { patientAlertRules } from './patient-alert.ts';
import { flagChangeRules } from './patient-flag-change.ts';
import { patientRules } from './patient.ts';
import { problemNoteRules } from './problem-note.ts';
import { problemRules } from './problem.ts';
import { referralRules } from './referral.ts';
import type { ParentRef } from './values.ts';

/**
 * The entity registry (phase 3 design 2.2): one module per kind of synced record, each with its
 * permission, parents, create, field classes, storage and redirect. The phone mirrors it in
 * lib/sync/entities.dart, and its fake server in test/sync/fake_server.dart.
 *
 * Each entry is read when it is asked for, not when this module loads: a module that imports the
 * registry can be imported by one of its own entities (sync/entities/patient.ts reaches it through
 * patients/charts.ts), and imported first, that entity's module would still be loading when this one
 * read it, leaving its entry undefined (the first wave's review B, question 3).
 */
export const RULES: Readonly<Record<AnyRecordEntityName, EntityRules>> = {
  get encounter() {
    return encounterRules as EntityRules;
  },
  get encounter_note() {
    return noteRules as EntityRules;
  },
  get patient() {
    return patientRules as EntityRules;
  },
  get patient_alias() {
    return aliasRules as EntityRules;
  },
  get patient_allergy() {
    return allergyRules as EntityRules;
  },
  get patient_consent() {
    return consentRules as EntityRules;
  },
  get problem() {
    return problemRules as EntityRules;
  },
  get problem_note() {
    return problemNoteRules as EntityRules;
  },
  get id_link() {
    return idLinkRules as EntityRules;
  },
  get note_signoff() {
    return noteSignoffRules as EntityRules;
  },
  get note_addendum() {
    return noteAddendumRules as EntityRules;
  },
  get note_correction() {
    return noteCorrectionRules as EntityRules;
  },
  get referral() {
    return referralRules as EntityRules;
  },
  get patient_flag_change() {
    return flagChangeRules as EntityRules;
  },
  get encounter_order() {
    return orderRules as EntityRules;
  },
  get patient_alert() {
    return patientAlertRules as EntityRules;
  },
};

/** The rules of a change's entity; null for an activity log entry, which is no record. */
export function rulesFor(entity: string): EntityRules | null {
  return Object.hasOwn(RULES, entity) ? RULES[entity as AnyRecordEntityName] : null;
}

/** Whether applying this change takes the team's write lock first (D32). */
export const takesTeamLock = (c: SyncChangeInput): boolean => rulesFor(c.entity)?.takesTeamLock(c) ?? false;

/**
 * The first of [parents] the team doesn't have, in any status (merged included). Every read names
 * the team, a load included, so a parent in another team is missing here too, row-level security
 * the second line (D5, D146).
 */
export async function missingParent(tx: Tx, teamId: string, parents: ParentRef[]): Promise<ParentRef | null> {
  for (const p of parents) {
    const rows =
      p.entity === 'patient'
        ? await tx`select 1 from sineobex.patients where team_id = ${teamId} and id = ${p.id}`
        : p.entity === 'encounter'
          ? await tx`select 1 from sineobex.encounters where team_id = ${teamId} and id = ${p.id}`
          : p.entity === 'problem'
            ? await tx`select 1 from sineobex.problems where team_id = ${teamId} and id = ${p.id}`
            : (await RULES[p.entity].load(tx, teamId, p.id, false))
              ? [1]
              : [];
    if (rows.length === 0) return p;
  }
  return null;
}

/** `details.problem` of a stale reference to a missing parent: patient_missing, encounter_missing… */
export const missingProblem = (p: ParentRef) => `${p.entity}_missing`;

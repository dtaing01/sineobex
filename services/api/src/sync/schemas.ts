import { z } from '@hono/zod-openapi';
import { Reason, Uuid } from '../routes/schemas.ts';

/** Wire format for module 9's change log, receipts, devices and quarantine. */

export const DateTime = z.string().datetime({ offset: true });

/** The column type of every version a change names: Postgres `integer`. */
export const MAX_VERSION = 2_147_483_647;
const EARLIEST_PHONE_TIME = Date.UTC(1970, 0, 1);
const LATEST_PHONE_TIME = Date.UTC(9999, 11, 31, 23, 59, 59, 999);

/**
 * A time a phone stamped that the server stores. A phone's clock counts from the Unix epoch (a
 * reset one reads 1970), and Postgres holds no year 0000 nor, from an offset, a time past 9999
 * (review finding S6). Outside these, the schema refuses the change by name: the phone keeps it as
 * one it can't send, and the rest of its queue goes on, where the insert would fail every retry.
 */
export const isPhoneTime = (text: string) => {
  const t = Date.parse(text);
  return t >= EARLIEST_PHONE_TIME && t <= LATEST_PHONE_TIME;
};
const PhoneTime = DateTime.refine(isPhoneTime, { message: 'outside_1970_to_9999' });
const Hash = z
  .string()
  .regex(/^[0-9a-f]{64}$/)
  .openapi({ description: 'SHA-256 of the canonical JSON of the value, lowercase hex' });
const Base64Url = (bytes: number) =>
  z.string().regex(new RegExp(`^[A-Za-z0-9_-]{${Math.ceil((bytes * 4) / 3)}}$`));

/** Phase 2's records: encounters and their notes. */
export const ENCOUNTER_ENTITIES = ['encounter', 'encounter_note'] as const;
/**
 * Patient-side records (phase 3 design 2.1). Their values are checked by the schemas in
 * entities/values.ts, which travel as `value: unknown` and are not OpenAPI components.
 */
export const PATIENT_ENTITIES = [
  'patient',
  'patient_alias',
  'patient_allergy',
  'patient_consent',
  'problem',
  'problem_note',
  'id_link',
] as const;

/**
 * Phase 4's records of a note's life (lifecycle 4.1): each a create that never changes. Their values
 * are checked by the schemas in entities/values.ts, as the patient-side records' are.
 */
export const NOTE_LIFE_ENTITIES = ['note_signoff', 'note_addendum', 'note_correction'] as const;

/** Phase 4's referrals (lifecycle 4.7, 7): a patient's record, made and retracted as an allergy is. */
export const REFERRAL_ENTITIES = ['referral'] as const;

/**
 * Phase 5's flag changes (design 4.5, 6.2): a patient's flag set or cleared, made once and marked
 * entered in error once, as a referral is. Their values are checked in entities/values.ts.
 */
export const FLAG_ENTITIES = ['patient_flag_change'] as const;

/**
 * Phase 6's records (design 6.1, 6.2): an item given or a test done at a visit, voided once, and a
 * patient's alert, ended once. Each is made once and changed by one mark, as a flag change is. Their
 * values are checked in entities/values.ts.
 */
export const ORDER_ENTITIES = ['encounter_order'] as const;
export const PATIENT_ALERT_ENTITIES = ['patient_alert'] as const;

export const ChangeEntity = z
  .enum([
    ...ENCOUNTER_ENTITIES,
    'audit',
    ...PATIENT_ENTITIES,
    ...NOTE_LIFE_ENTITIES,
    ...REFERRAL_ENTITIES,
    ...FLAG_ENTITIES,
    ...ORDER_ENTITIES,
    ...PATIENT_ALERT_ENTITIES,
  ])
  .openapi('ChangeEntity');
export const RecordEntity = z
  .enum([
    ...ENCOUNTER_ENTITIES,
    ...PATIENT_ENTITIES,
    ...NOTE_LIFE_ENTITIES,
    ...REFERRAL_ENTITIES,
    ...FLAG_ENTITIES,
    ...ORDER_ENTITIES,
    ...PATIENT_ALERT_ENTITIES,
  ])
  .openapi('RecordEntity');
/** Every kind of record a change, a receipt or a snapshot can name. */
export type AnyRecordEntityName = z.infer<typeof RecordEntity>;
export type PatientEntityName = (typeof PATIENT_ENTITIES)[number];
/**
 * The records the phase 2 apply path stores and loads (records.ts). The entity registry (phase 3
 * design 2.2) widens this to every RecordEntity; until then a change naming a patient-side entity
 * fails validation there like any other value it can't read, and a fetch reports it missing.
 */
export type RecordEntityName = (typeof ENCOUNTER_ENTITIES)[number];

export const isEncounterEntity = (entity: string): entity is RecordEntityName =>
  (ENCOUNTER_ENTITIES as readonly string[]).includes(entity);

export const SyncChange = z
  .object({
    changeId: Uuid,
    seq: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).openapi({ description: 'Per-device sequence' }),
    entity: ChangeEntity,
    recordId: Uuid,
    op: z.enum(['create', 'set', 'append']),
    field: z.string().min(1).max(200).optional(),
    value: z.unknown().openapi({ description: 'Required; null is a value' }),
    valueHash: Hash,
    baseVersion: z
      .number()
      .int()
      .min(0)
      .max(MAX_VERSION)
      .default(0)
      .openapi({ description: 'The field version the user saw' }),
    follows: Uuid.optional().openapi({
      description: 'An earlier change from this device to the same field that this one builds on',
    }),
    supersedes: Uuid.optional().openapi({ description: 'A rejected change this one fixes' }),
    conflictOf: Uuid.optional().openapi({ description: 'The conflicted change this one resolves' }),
    resolution: z.enum(['replace', 'keep_server']).optional(),
    deviceTime: PhoneTime.openapi({ description: 'From 1970 through 9999 (UTC)' }),
    correctedTime: PhoneTime.optional().openapi({
      description: 'Device time corrected by the last measured offset; from 1970 through 9999 (UTC)',
    }),
    clockVerified: z.boolean().default(false),
  })
  .openapi('SyncChange');
export type SyncChangeInput = z.infer<typeof SyncChange>;

export const RejectReason = z
  .enum([
    'validation',
    'signing_rule',
    'stale_reference',
    'permission',
    'record_locked',
    'hash_mismatch',
    'awaiting_review',
  ])
  .openapi('RejectReason');
export type RejectReasonName = z.infer<typeof RejectReason>;

/** Why a change waits for a Program Admin. */
export const QuarantineReason = z.enum(['access_removed', 'permission', 'awaiting_review']);
export type QuarantineReasonName = z.infer<typeof QuarantineReason>;

export const FieldState = z
  .object({
    value: z.unknown(),
    version: z.number().int(),
    changedBy: Uuid.nullable(),
    changedAt: DateTime.nullable(),
  })
  .openapi('FieldState');
export type FieldStateValue = z.infer<typeof FieldState>;

export const SyncResult = z
  .object({
    changeId: Uuid,
    status: z.enum(['accepted', 'rejected', 'conflict']),
    serverVersion: z.number().int().optional(),
    hash: Hash.optional().openapi({
      description: 'The server’s hash of what it stored; purge only on a match',
    }),
    reason: RejectReason.optional(),
    message: z.string().optional(),
    details: z.record(z.string(), z.unknown()).optional().openapi({
      description:
        'What the server did beyond storing the value. A sign-off’s (lifecycle 4.6): effect, status, attestation, hashMatches, and for effect none its reason: already_finished, not_author or empty (an empty draft, which does not count). A patient flag change’s create (phase 5 design 6.1): receivedAt, when the server received it (a held one’s hold time), and once on the chart effectiveAt, the time it is ordered by. A flag change’s create taken onto the chart, and its Entered in error mark taken, also carry indexVersion: the team index’s counter just after the change (the number before the dot of the index’s version), so an index whose counter is below it was worked out without the change. An order’s create (phase 6 design 6.1): flags, the review flags it was stored with (allergy_unchecked, needs_medical_credential, needs_ordering_credential), when it has any; never anything of stock. All as stored, so a retry answers the same',
    }),
    server: FieldState.optional().openapi({
      description: 'On conflict, or when the value was kept but not applied: the value the server holds',
    }),
    quarantined: z.boolean().optional(),
  })
  .openapi('SyncResult');
export type SyncResultValue = z.infer<typeof SyncResult>;

export const DeviceStatus = z.enum(['active', 'wipe_requested', 'wiped']).openapi('DeviceStatus');

export const SyncPush = z
  .object({
    deviceId: Uuid,
    clock: z.object({ deviceTime: DateTime }),
    unsynced: z.object({
      counts: z.record(z.string().regex(/^[a-z_]{1,30}$/), z.number().int().min(0)),
      oldest: DateTime.optional(),
    }),
    changes: z.array(SyncChange).max(100),
  })
  .openapi('SyncPush');

export const SyncPushResult = z
  .object({
    serverTime: DateTime,
    results: z.array(SyncResult).openapi({
      description: 'In the order processed. Changes without a result were not processed; send them again.',
    }),
    device: z.object({ status: DeviceStatus }),
    clock: z.object({ offsetMs: z.number().int(), flagged: z.boolean() }),
  })
  .openapi('SyncPushResult');

export const RecordRef = z.object({ entity: RecordEntity, id: Uuid }).openapi('RecordRef');

export const RecordSnapshot = z
  .object({
    entity: RecordEntity,
    id: Uuid,
    version: z.number().int(),
    status: z.string(),
    authorUserId: Uuid,
    createdAt: DateTime,
    updatedAt: DateTime,
    attributes: z.record(z.string(), z.unknown()).openapi({
      description:
        'What the server holds of the record beyond its fields; no change sets them. Most are set at creation. Some follow what the server records later: a patient’s lastSeenAt, a problem’s status times, merge and reversal request, and a note’s attestation, actingAuthorId and actingAuthorName (who acts as its author, by their display name now), everSigned (signed once, signed now or not), completedAt and signoffId (lifecycle 4.4), and a visit’s hasFinishedNote (a note of it the reader is shown is finished, so its patient, place and summary are locked, lifecycle 3.1). A problem note’s patientId is its problem’s patient, which nothing else of it names (lifecycle 8.4). A note’s createdAt is when the server made it (an admin’s accept, for a create held for review), the order the visit read gives a visit’s notes in, then by ID: to the microsecond, with all six places, so the text sorts as the time does. A sign-off’s signerName, a correction’s correctorName and an addendum’s authorName are as they were then; a referral’s authorName, who recorded it, is their name now. A problem’s statusCheckDue says whether its status check is due, by the team’s window at the server’s time',
    }),
    fields: z.record(z.string(), FieldState),
  })
  .openapi('RecordSnapshot');
export type RecordSnapshotValue = z.infer<typeof RecordSnapshot>;

export const FetchRecords = z.object({ records: z.array(RecordRef).min(1).max(50) }).openapi('FetchRecords');
export const FetchRecordsResult = z
  .object({ records: z.array(RecordSnapshot), missing: z.array(RecordRef) })
  .openapi('FetchRecordsResult');

export const RegisterDevice = z
  .object({
    deviceId: Uuid,
    platform: z.enum(['ios', 'android', 'other']),
    appVersion: z.string().trim().min(1).max(40),
    publicKey: Base64Url(32).openapi({ description: 'Ed25519 public key, raw bytes, unpadded base64url' }),
  })
  .openapi('RegisterDevice');

export const Device = z.object({ id: Uuid, status: DeviceStatus, registeredAt: DateTime }).openapi('Device');

const Signature = Base64Url(64).openapi({
  description: 'Ed25519 signature of the canonical JSON of `payload`, unpadded base64url',
});

export const SignedStatus = z
  .object({
    payload: z.object({ purpose: z.literal('status'), deviceId: Uuid, sentAt: DateTime }),
    signature: Signature,
  })
  .openapi('SignedStatus');

export const SignedQuarantine = z
  .object({
    payload: z.object({
      purpose: z.literal('quarantine'),
      deviceId: Uuid,
      changes: z.array(SyncChange).min(1).max(100),
    }),
    signature: Signature,
  })
  .openapi('SignedQuarantine');

export const SignedWiped = z
  .object({
    payload: z.object({ purpose: z.literal('wiped'), deviceId: Uuid, wipedAt: DateTime }),
    signature: Signature,
  })
  .openapi('SignedWiped');

export const DeviceStatusResult = z
  .object({
    status: DeviceStatus,
    access: z.enum(['active', 'removed']).openapi({
      description: 'removed: the user lost access to the team; upload unsynced work to quarantine, then wipe',
    }),
    serverTime: DateTime,
  })
  .openapi('DeviceStatusResult');

export const QuarantineReceipt = z
  .object({
    results: z.array(
      z.object({
        changeId: Uuid,
        status: z.enum(['quarantined', 'recorded', 'rejected']).openapi({
          description:
            'quarantined: held for a Program Admin; recorded: an activity log entry, now in the audit chain, or a change the chart already holds as the phone sent it',
        }),
        hash: Hash.optional(),
        reason: RejectReason.optional(),
      }),
    ),
  })
  .openapi('QuarantineReceipt');

export const UserRef = z.object({ userId: Uuid, displayName: z.string() }).openapi('UserRef');

export const TeamDevice = z
  .object({
    id: Uuid,
    user: UserRef,
    platform: z.string(),
    appVersion: z.string(),
    status: DeviceStatus,
    registeredAt: DateTime,
    lastSeenAt: DateTime.nullable(),
    lastSyncAt: DateTime.nullable(),
    clockOffsetMs: z.number().int().nullable(),
    clockFlagged: z.boolean(),
    unsyncedCounts: z.record(z.string(), z.number().int()),
    oldestUnsyncedAt: DateTime.nullable(),
    unsyncedStale: z.boolean().openapi({
      description:
        'Something on the phone has waited more than 24 hours (module 9: an admin alert at 24 hours)',
    }),
    openRejections: z.number().int(),
    wipeRequestedAt: DateTime.nullable(),
    wipedAt: DateTime.nullable(),
  })
  .openapi('TeamDevice');

export const WipeDevice = z.object({ reason: Reason }).openapi('WipeDevice');

export const QuarantineItem = z
  .object({
    id: Uuid,
    user: UserRef,
    deviceId: Uuid,
    changeId: Uuid,
    entity: z.string(),
    recordId: Uuid,
    op: z.string(),
    field: z.string().nullable(),
    value: z.unknown(),
    hidden: z.literal(true).optional().openapi({
      description:
        'The reviewer may not read this change (lifecycle 6.4): field and value are null, and nothing names what it holds. Their accept answers 403 change_hidden; they may reject it',
    }),
    deviceTime: DateTime,
    reason: QuarantineReason.openapi({
      description:
        'awaiting_review: it belongs to a record whose create is also waiting here, so that is decided first',
    }),
    status: z.enum(['pending', 'accepted', 'rejected']),
    receivedAt: DateTime,
    decidedAt: DateTime.nullable(),
    // Not UserRef.nullable(): for a registered schema that emits allOf [UserRef, object|null],
    // which null can never satisfy. A union emits anyOf [UserRef, null].
    decidedBy: z.union([UserRef, z.null()]),
    decisionReason: z.string().nullable(),
  })
  .openapi('QuarantineItem');

export const QuarantineQuery = z.object({
  status: z.enum(['pending', 'accepted', 'rejected']).default('pending'),
  userId: Uuid.optional().openapi({ description: 'Only this person’s items' }),
  afterId: Uuid.optional().openapi({ description: 'The previous page’s nextAfterId' }),
});
export type QuarantineQueryValue = z.infer<typeof QuarantineQuery>;

export const QuarantinePage = z
  .object({
    items: z.array(QuarantineItem).openapi({
      description:
        'Oldest first. A held change of a flag the flag rule hides from the reviewer is left out, as if it were not held (D136)',
    }),
    nextAfterId: Uuid.nullable().openapi({
      description: 'Pass as afterId for the next page; null on the last',
    }),
    people: z.array(UserRef).openapi({
      description:
        'Everyone with items in this status, and the person filtered to, for a filter: each only for an item listed to the reviewer',
    }),
  })
  .openapi('QuarantinePage');

export const DecideQuarantine = z
  .object({ decision: z.enum(['accept', 'reject']), reason: Reason })
  .openapi('DecideQuarantine');

export const Notice = z
  .object({
    id: Uuid,
    kind: z.string(),
    entity: z.string().nullable(),
    recordId: Uuid.nullable(),
    noteId: Uuid.nullable().openapi({
      description:
        'The note a `signoff_not_applied` or `correction_not_applied` notice is about: its record is the held ' +
        'sign-off or correction, which no sync read gives, so a phone that never held it opens the note by ' +
        'this. Null for every other notice',
    }),
    patientId: Uuid.nullable().openapi({
      description:
        'The patient a `flag_change_not_applied`, `order_not_applied` or `patient_alert_not_applied` notice ' +
        'is about: its record is the flag change, order or patient alert a held create or mark (Entered in ' +
        'error, a void, an end) was for, which the phone let go of when it was held, so a phone opens the ' +
        'chart by this. An order’s patient is its visit’s, an alert’s and a flag change’s their own. A ' +
        'patient the team’s chart does not hold is named as none, though the notice is still sent: an ' +
        'order at a visit with no patient, a patient whose own create was held and rejected or still waits ' +
        'for review, a void or an end of a record the server never had. Null for every other notice',
    }),
    createdAt: DateTime,
    readAt: DateTime.nullable(),
  })
  .openapi('Notice');

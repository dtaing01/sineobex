import { createHash, randomUUID } from 'node:crypto';
import { copyFile, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { takeRevision } from '@sineobex/forms';
import type { Sql, TransactionSql } from 'postgres';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrate, MIGRATIONS_DIR } from '../src/migrate.ts';
import { createScratchDatabase, type ScratchDatabase } from '../src/testing.ts';
import { asApp, makeTeam, makeUser } from './helpers.ts';

// 0026: the patient of a held change names the transaction's team (phase 6 design 2.3, review finding
// RA-1). Row-level security is the second line, not the first (D5, D146): on a connection no policy
// binds, the review queue still names no patient of another team's, and under the policies every
// answer is the one it was. Made-up people only.

type Probe = [entity: string, record: string, value: unknown];

/** One team's chart: a record behind every branch of the function, and a held create behind each fallback. */
interface Chart {
  team: string;
  by: { team: string; device: string; user: string };
  /** The chart's patient, and the one every held create names. */
  patient: string;
  other: string;
  alias: string;
  allergy: string;
  heldAllergy: string;
  consent: string;
  problem: string;
  heldProblem: string;
  problemNote: string;
  link: string;
  visit: string;
  heldVisit: string;
  note: string;
  heldNote: string;
  referral: string;
  heldReferral: string;
  flagChange: string;
  heldFlagChange: string;
}

async function insertPatient(owner: Sql, team: string, author: string): Promise<string> {
  const id = randomUUID();
  await owner`
    insert into sineobex.patients (id, team_id, canonical_id, preferred_name, registered_at, author_user_id)
    values (${id}, ${team}, ${id}, 'Demo person', now(), ${author})`;
  return id;
}

/** A change held for review: the record is not on the chart, and the queue must still name its patient. */
async function hold(
  owner: Sql,
  by: Chart['by'],
  entity: string,
  record: string,
  value: unknown,
  op = 'create',
) {
  await owner`
    insert into sineobex.quarantine_items (team_id, device_id, user_id, change_id, entity, record_id, op,
      value, value_hash, device_time, reason)
    values (${by.team}, ${by.device}, ${by.user}, ${randomUUID()}, ${entity}, ${record}, ${op},
      ${owner.json(value as never)}, ${'0'.repeat(64)}, now(), 'permission')`;
}

async function chartOf(o: Sql, name: string): Promise<Chart> {
  const team = await makeTeam(o, `${name} (demo)`);
  const author = await makeUser(o, `${name.toLowerCase()}@example.com`);
  const device = randomUUID();
  await o`insert into sineobex.devices (id, team_id, user_id, platform, app_version, public_key)
          values (${device}, ${team}, ${author}, 'other', 'test', ${'A'.repeat(43)})`;
  const by = { team, device, user: author };
  const patient = await insertPatient(o, team, author);
  const other = await insertPatient(o, team, author);
  const c = { team, by, patient, other } as Chart;

  c.alias = randomUUID();
  await o`insert into sineobex.patient_aliases (id, team_id, patient_id, alias, author_user_id)
          values (${c.alias}, ${team}, ${patient}, 'Demo alias', ${author})`;
  c.allergy = randomUUID();
  await o`insert into sineobex.patient_allergies (id, team_id, patient_id, substance, recorded_at, author_user_id)
          values (${c.allergy}, ${team}, ${patient}, 'Demo: latex', now(), ${author})`;
  c.heldAllergy = randomUUID();
  await hold(o, by, 'patient_allergy', c.heldAllergy, { patientId: other, substance: 'Demo: dust' });
  c.consent = randomUUID();
  await o`insert into sineobex.patient_consents (id, team_id, patient_id, kind, decision, method, script_version,
            language, recorded_by, recorded_at, clock_verified)
          values (${c.consent}, ${team}, ${patient}, 'care_and_record', 'given', 'verbal', 'demo-1', 'en', ${author},
            now(), true)`;
  c.problem = randomUUID();
  await o`insert into sineobex.problems (id, team_id, patient_id, title, sensitive, status, status_changed_at,
            status_changed_by, status_checked_at, author_user_id)
          values (${c.problem}, ${team}, ${patient}, 'Demo: cough', false, 'new', now(), ${author}, now(), ${author})`;
  c.heldProblem = randomUUID();
  await hold(o, by, 'problem', c.heldProblem, { patientId: other, title: 'Demo: rash', status: 'new' });
  c.problemNote = randomUUID();
  await o`insert into sineobex.problem_notes (id, team_id, problem_id, text, written_at, author_user_id)
          values (${c.problemNote}, ${team}, ${c.problem}, 'Demo: better today', now(), ${author})`;
  c.link = randomUUID();
  const token = randomUUID().replaceAll('-', '').slice(0, 22);
  await o`insert into sineobex.patient_id_links (id, team_id, patient_id, token, token_hash, status, reason,
            effective_at, clock_verified, made_offline, issued_by)
          values (${c.link}, ${team}, ${patient}, ${token}, ${createHash('sha256').update(token).digest('hex')},
            'active', 'first_card', now(), true, false, ${author})`;
  c.visit = randomUUID();
  await o`insert into sineobex.encounters (id, team_id, patient_id, kind, author_user_id, started_at)
          values (${c.visit}, ${team}, ${patient}, 'medical', ${author}, now())`;
  c.heldVisit = randomUUID();
  await hold(o, by, 'encounter', c.heldVisit, { patientId: other, kind: 'medical' });
  c.note = randomUUID();
  await o`insert into sineobex.encounter_notes (id, team_id, encounter_id, note_type_key, author_user_id, data)
          values (${c.note}, ${team}, ${c.visit}, 'demo_note', ${author}, '{"plan": "Demo: rest"}')`;
  c.heldNote = randomUUID();
  await hold(o, by, 'encounter_note', c.heldNote, { encounterId: c.heldVisit });
  c.referral = randomUUID();
  await o`insert into sineobex.referrals (id, team_id, patient_id, referred_on, details, recorded_at, author_user_id)
          values (${c.referral}, ${team}, ${patient}, '2026-03-04', 'Demo: foot clinic', now(), ${author})`;
  c.heldReferral = randomUUID();
  await hold(o, by, 'referral', c.heldReferral, {
    patientId: other,
    referredOn: '2026-03-04',
    details: 'Demo',
  });
  const flag = randomUUID();
  await o.begin(async (tx) => {
    const revision = await takeRevision(tx, team);
    await tx`insert into sineobex.team_presets (id, team_id, kind, name, state, current_version, revision)
             values (${flag}, ${team}, 'flag', 'Demo: flag', 'active', 1, ${revision})`;
  });
  c.flagChange = randomUUID();
  const at = new Date(Date.now() - 60_000);
  await o`insert into sineobex.patient_flag_changes (id, team_id, patient_id, flag_id, action, reason, effective_at,
            device_time, clock_verified, author_user_id, created_device_id, change_id)
          values (${c.flagChange}, ${team}, ${patient}, ${flag}, 'set', 'Demo: cold night', ${at}, ${at}, true,
            ${author}, ${device}, ${randomUUID()})`;
  c.heldFlagChange = randomUUID();
  await hold(o, by, 'patient_flag_change', c.heldFlagChange, {
    patientId: other,
    flagId: flag,
    action: 'set',
    reason: 'Demo: slept outside',
  });
  return c;
}

/**
 * Every branch of the function on [c]'s chart, each with the patient it names in [c]'s own team: a
 * record's row, a value naming a record, and each held create the function falls back to. A mark
 * entered in error sends a reason and no patient.
 */
function probesOf(c: Chart): [Probe, string][] {
  const retracted = { reason: 'Demo: entered twice' };
  return [
    [['patient_alias', c.alias, 'x'], c.patient],
    [['patient_allergy', c.allergy, retracted], c.patient],
    [['patient_allergy', c.heldAllergy, retracted], c.other],
    [['patient_consent', c.consent, 'x'], c.patient],
    [['problem', c.problem, 'x'], c.patient],
    [['id_link', c.link, 'x'], c.patient],
    [['referral', c.referral, retracted], c.patient],
    [['referral', c.heldReferral, retracted], c.other],
    [['patient_flag_change', c.flagChange, retracted], c.patient],
    [['patient_flag_change', c.heldFlagChange, retracted], c.other],
    [['problem_note', c.problemNote, 'x'], c.patient],
    [['problem_note', randomUUID(), { problemId: c.problem }], c.patient],
    [['problem_note', randomUUID(), { problemId: c.heldProblem }], c.other],
    [['encounter', c.visit, 'x'], c.patient],
    [['encounter', c.heldVisit, 'x'], c.other],
    [['encounter_note', c.note, 'x'], c.patient],
    [['encounter_note', c.heldNote, 'x'], c.other],
    [['note_signoff', randomUUID(), { noteId: c.note }], c.patient],
    [['note_signoff', randomUUID(), { noteId: c.heldNote }], c.other],
    [['note_correction', randomUUID(), { noteId: c.note }], c.patient],
    [['note_addendum', randomUUID(), { encounterId: c.visit }], c.patient],
    [['note_addendum', randomUUID(), { encounterId: c.heldVisit }], c.other],
  ];
}

/**
 * This phase's orders on [c]'s chart (0029): an order on the visit and an order create held on the
 * held visit, with the probes naming their patients. An order's patient is its visit's; a void's
 * value is a reason, read through the order or its held create.
 */
async function orderProbesOf(o: Sql, c: Chart): Promise<{ order: string; probes: [Probe, string][] }> {
  const item = randomUUID();
  await o.begin(async (tx) => {
    const revision = await takeRevision(tx, c.team);
    await tx`insert into sineobex.team_presets (id, team_id, kind, name, state, current_version, revision)
             values (${item}, ${c.team}, 'item', 'Demo: gauze', 'active', 1, ${revision})`;
  });
  const order = randomUUID();
  const orderedAt = new Date(Date.UTC(2025, 0, 6, 9));
  await o`insert into sineobex.encounter_orders (id, team_id, encounter_id, item_id, item_version, quantity, source,
            ordered_at, author_user_id, clock_verified, created_device_id, change_id)
          values (${order}, ${c.team}, ${c.visit}, ${item}, 1, 1, 'manual', ${orderedAt}, ${c.by.user}, true,
            ${c.by.device}, ${randomUUID()})`;
  const heldOrder = randomUUID();
  await hold(o, c.by, 'encounter_order', heldOrder, {
    encounterId: c.heldVisit,
    itemId: item,
    itemVersion: 1,
    quantity: 1,
    source: 'manual',
  });
  const voided = { reason: 'Demo: wrong bag' };
  return {
    order,
    probes: [
      [['encounter_order', order, voided], c.patient],
      [['encounter_order', randomUUID(), { encounterId: c.visit }], c.patient],
      [['encounter_order', randomUUID(), { encounterId: c.heldVisit }], c.other],
      [['encounter_order', heldOrder, voided], c.other],
    ],
  };
}

/**
 * This phase's alerts on [c]'s chart (0030): an alert on the patient and an alert create held for the
 * other, with the probes naming their patients. An end's value is a reason, read through the alert
 * or its held create.
 */
async function alertProbesOf(o: Sql, c: Chart): Promise<[Probe, string][]> {
  const alert = randomUUID();
  const recordedAt = new Date(Date.UTC(2025, 0, 6, 9));
  await o`insert into sineobex.patient_alerts (id, team_id, patient_id, kind, text, sensitive, author_user_id,
            recorded_at, clock_verified, created_device_id, change_id)
          values (${alert}, ${c.team}, ${c.patient}, 'safety', 'Demo: dog at camp', false, ${c.by.user},
            ${recordedAt}, true, ${c.by.device}, ${randomUUID()})`;
  const heldAlert = randomUUID();
  await hold(o, c.by, 'patient_alert', heldAlert, {
    patientId: c.other,
    kind: 'clinical',
    text: 'Demo: check feet',
    sensitive: false,
  });
  const ended = { reason: 'Demo: moved indoors' };
  return [
    [['patient_alert', alert, ended], c.patient],
    [['patient_alert', heldAlert, ended], c.other],
  ];
}

describe('0026 the patient of a held change names the team', () => {
  let db: ScratchDatabase;
  let dir: string;
  let ours: Chart;
  let theirs: Chart;
  let ourProbes: [Probe, string][];
  let theirProbes: [Probe, string][];
  /**
   * Three of ours that cross into their chart, one for each read whose team the reads after it would
   * otherwise hide: their problem note's ID with our problem in the value; a note of theirs under
   * whose ID we hold a note create of ours; and a note create they hold, naming our visit. A later
   * entity's reads add theirs in the last case.
   */
  let crossed: Probe[];
  /** The patient each crossed probe names in our team. */
  let crossedNamed: (string | null)[];
  let before: (string | null)[][];

  const ask = async (tx: Sql | TransactionSql, asked: Probe[]) => {
    const out: (string | null)[] = [];
    for (const [entity, record, value] of asked) {
      const [row] = await tx<{ p: string | null }[]>`
        select sineobex.patient_of_change(${entity}, ${record}, ${tx.json(value as never)}) as p`;
      out.push(row!.p);
    }
    return out;
  };
  /** The answers in [team]'s transaction as the API's role asks, under the policies. */
  const asApi = (team: string, asked: Probe[]) => asApp(db.appUrl, { teamId: team }, (tx) => ask(tx, asked));
  /** The same on the owner's connection, a superuser no policy binds: only the function's own SQL names the team. */
  const unbound = (team: string, asked: Probe[]) =>
    db.owner.begin(async (tx) => {
      await tx`select set_config('app.team_id', ${team}, true)`;
      return ask(tx, asked);
    }) as Promise<(string | null)[]>;
  const probes = (list: [Probe, string][]) => list.map(([p]) => p);
  const named = (list: [Probe, string][]) => list.map(([, patient]) => patient);
  const none = (list: unknown[]) => list.map(() => null);
  /** What every question asks, in its team: ours, theirs from ours, theirs in theirs, and the crossed ones. */
  const everything = (answer: (team: string, asked: Probe[]) => Promise<(string | null)[]>) =>
    Promise.all([
      answer(ours.team, probes(ourProbes)),
      answer(ours.team, probes(theirProbes)),
      answer(theirs.team, probes(theirProbes)),
      answer(ours.team, crossed),
    ]);
  /** The answers under the policies, before 0026 and after. */
  const expected = () => [named(ourProbes), none(theirProbes), named(theirProbes), crossedNamed];
  /** On a connection no policy binds: none of theirs from ours, and each team's own named as it was. */
  const expectOnlyTheTeams = async () => {
    const [ourAnswers, theirsFromOurs, theirsInTheirs, crossedAnswers] = await everything(unbound);
    // Each answer on its own line, so a branch that reads another team's row names itself.
    expect(probes(theirProbes).map((p, i) => [p[0], theirsFromOurs![i]])).toEqual(
      probes(theirProbes).map((p) => [p[0], null]),
    );
    expect(crossedAnswers).toEqual(crossedNamed);
    // The team, not the connection, leaves them out: each team's own are named as they were.
    expect(ourAnswers).toEqual(named(ourProbes));
    expect(theirsInTheirs).toEqual(named(theirProbes));
  };

  beforeAll(async () => {
    // Every migration before 0026, then two teams' charts, each with a record or a held create behind
    // every branch of the function.
    dir = await mkdtemp(join(tmpdir(), 'sineobex-0025-'));
    for (const f of await readdir(MIGRATIONS_DIR)) {
      if (f.endsWith('.sql') && f < '0026') await copyFile(join(MIGRATIONS_DIR, f), join(dir, f));
    }
    db = await createScratchDatabase({ migrate: false });
    await migrate(db.owner, { dir });
    ours = await chartOf(db.owner, 'Lakeside');
    theirs = await chartOf(db.owner, 'Northgate');
    ourProbes = probesOf(ours);
    theirProbes = probesOf(theirs);
    const theirSecondNote = randomUUID();
    await db.owner`
      insert into sineobex.encounter_notes (id, team_id, encounter_id, note_type_key, author_user_id, data)
      values (${theirSecondNote}, ${theirs.team}, ${theirs.visit}, 'demo_note', ${theirs.by.user}, '{}')`;
    await hold(db.owner, ours.by, 'encounter_note', theirSecondNote, { encounterId: ours.visit });
    const theirNoteOfOurVisit = randomUUID();
    await hold(db.owner, theirs.by, 'encounter_note', theirNoteOfOurVisit, { encounterId: ours.visit });
    crossed = [
      ['problem_note', theirs.problemNote, { problemId: ours.problem }],
      ['note_signoff', randomUUID(), { noteId: theirSecondNote }],
      ['note_signoff', randomUUID(), { noteId: theirNoteOfOurVisit }],
    ];
    crossedNamed = [ours.patient, ours.patient, null];
    before = await everything(asApi);
    // 0026 alone: what a later migration changes is that one's to test.
    await copyFile(
      join(MIGRATIONS_DIR, '0026_patient_of_change_team.sql'),
      join(dir, '0026_patient_of_change_team.sql'),
    );
    expect((await migrate(db.owner, { dir })).applied).toEqual(['0026']);
  });
  afterAll(async () => {
    await db.drop();
    await rm(dir, { recursive: true, force: true });
  });

  it('gives every answer it gave before, under the policies', async () => {
    expect(before).toEqual(expected());
    expect(await everything(asApi)).toEqual(expected());
  });

  it('names only the team’s own records and held creates on a connection no policy binds', () =>
    expectOnlyTheTeams());

  it('reads no record in a transaction with no team', async () => {
    expect(await unbound('', probes(ourProbes))).toEqual(none(ourProbes));
    // What it names without reading: a patient change's own record, and the patient a value names.
    const unread: Probe[] = [
      ['patient', ours.patient, 'x'],
      ['patient_alias', randomUUID(), { patientId: ours.other }],
    ];
    expect(await unbound('', unread)).toEqual([ours.patient, ours.other]);
  });

  // Each migration that adds a synced entity replaces the function (this phase's orders, and phases 7
  // to 10's), so the body copied forward is whichever replaced it last. It keeps every answer and
  // every team condition: a body copied from before 0026 fails here (the wave's second review, F-1).
  // Last, as it migrates the database on; a later entity's probes go here, its tables being newer.
  it('keeps both in the newest body, whichever migration replaced it last', async () => {
    await migrate(db.owner);
    // Orders (0029): each chart's, and two crossed ones, one for each read the order's branch adds:
    // their order's ID with our visit in the value, and an order create they hold naming our visit.
    const ourOrders = await orderProbesOf(db.owner, ours);
    const theirOrders = await orderProbesOf(db.owner, theirs);
    ourProbes.push(...ourOrders.probes);
    theirProbes.push(...theirOrders.probes);
    const theirOrderOfOurVisit = randomUUID();
    await hold(db.owner, theirs.by, 'encounter_order', theirOrderOfOurVisit, { encounterId: ours.visit });
    crossed.push(
      ['encounter_order', theirOrders.order, { encounterId: ours.visit }],
      ['encounter_order', theirOrderOfOurVisit, { reason: 'Demo: wrong bag' }],
    );
    crossedNamed.push(ours.patient, null);
    // Alerts (0030): each chart's. Theirs asked in our team decide both of the branch's reads.
    ourProbes.push(...(await alertProbesOf(db.owner, ours)));
    theirProbes.push(...(await alertProbesOf(db.owner, theirs)));
    expect(await everything(asApi)).toEqual(expected());
    await expectOnlyTheTeams();
  });
});

// Verification probe for I1b-fix2's H1 (not committed): every sender, alert and path. An end applies
// exactly when its sender charts and alertShown lets them read the alert; otherwise it is held. An
// accept applies it with patient_alert.ended in the accept's transaction; a reject leaves its sender
// patient_alert_not_applied (F2). The queue lists a held end to each reviewer exactly as alertShown
// lets them read the alert. Nothing of the alert reaches anyone it is hidden from. Every person and
// alert is made up. Writes a JSON summary for the test server's twin to be compared against.
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createHarness, type Harness } from './harness.ts';
import { auditMark, createPatient } from './patient-fixtures.ts';
import {
  addMember,
  call,
  clinician,
  handOver,
  setRole,
  setupTeam,
  type Change,
  type Clinician,
  type Team,
} from './sync-fixtures.ts';

const TEXT = 'Demo: a dog sleeps in the tent, ask before opening it';
const MARKED = 'Demo: takes daily pills, ask about them in private';
const END_REASON = 'Demo: moved indoors last week';
const OUT = process.env.H1_OUT ?? 'h1-api-matrix.json';

type SenderKind = 'authorSens' | 'authorNoSens' | 'otherSens' | 'otherNoSens' | 'noChart' | 'noChartSens';
type Path = 'push' | 'accept' | 'reject';
const SENDERS: SenderKind[] = ['authorSens', 'authorNoSens', 'otherSens', 'otherNoSens', 'noChart', 'noChartSens'];
const PATHS: Path[] = ['push', 'accept', 'reject'];

describe('ver H1 matrix', () => {
  let h: Harness;
  let t: Team;
  let patient: string;
  let pat: Clinician;
  const roleKeys: Record<string, string> = {};
  let n = 0;
  const problems: string[] = [];
  const check = (cond: boolean, what: string) => {
    if (!cond) problems.push(what);
  };

  const role = async (name: string, permissions: string[]) => {
    const r = await call(h, '/v1/team/roles', {
      method: 'POST',
      token: t.adminToken,
      teamId: t.teamId,
      json: { name, permissions },
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    return r.body.key as string;
  };

  const alertChange = (c: Clinician, sensitive: boolean) =>
    c.phone.change({
      entity: 'patient_alert',
      op: 'create',
      value: { patientId: patient, kind: 'clinical', text: sensitive ? MARKED : TEXT, sensitive },
    });
  const endChange = (c: Clinician, alertId: string) =>
    c.phone.change({
      entity: 'patient_alert',
      recordId: alertId,
      op: 'set',
      field: 'ended',
      value: { reason: END_REASON },
    });

  const decide = (token: string, itemId: string, decision: 'accept' | 'reject') =>
    call(h, `/v1/team/quarantine/${itemId}/decision`, {
      method: 'POST',
      token,
      teamId: t.teamId,
      json: { decision, reason: 'Demo: checked with the team' },
    });
  const itemOf = async (c: Change) =>
    (
      await h.scratch.owner<{ id: string; status: string; reason: string }[]>`
        select id, status, reason from sineobex.quarantine_items where change_id = ${c.changeId}`
    )[0];
  const rowOf = async (id: string) =>
    (
      await h.scratch.owner<{ status: string; endReason: string | null; endedBy: string | null; version: number }[]>`
        select status, end_reason as "endReason", ended_by as "endedBy", version
        from sineobex.patient_alerts where id = ${id}`
    )[0]!;
  const historyOf = (id: string) =>
    h.scratch.owner<{ kind: string; changedBy: string; approvedBy: string | null }[]>`
      select kind, changed_by as "changedBy", approved_by as "approvedBy" from sineobex.field_history
      where record_id = ${id} order by id`;
  const endedEvents = (id: string) =>
    h.scratch.owner<{ actorUserId: string; details: Record<string, unknown>; xid: string }[]>`
      select actor_user_id as "actorUserId", details, xmin::text as xid from sineobex.audit_events
      where action = 'patient_alert.ended' and entity_id = ${id} order by id`;
  const rowXid = async (id: string) =>
    (await h.scratch.owner<{ xid: string }[]>`select xmin::text as xid from sineobex.patient_alerts where id = ${id}`)[0]!
      .xid;
  const noticesOf = (userId: string) =>
    h.scratch.owner<{ kind: string; entity: string; recordId: string; patientId: string | null }[]>`
      select kind, entity, record_id as "recordId", patient_id as "patientId" from sineobex.user_notices
      where team_id = ${t.teamId} and user_id = ${userId} order by created_at`;

  /** A member of this kind, fresh for each cell. */
  const member = async (kind: SenderKind): Promise<Clinician> => {
    const i = ++n;
    const email = `m${i}@example.com`;
    const name = `M${i} (demo)`;
    switch (kind) {
      case 'authorSens':
      case 'otherSens':
      case 'authorNoSens':
        // authorNoSens writes as Healthcare Staff and loses the key before ending (setRole below).
        return clinician(h, t, email, name, 'none');
      case 'otherNoSens':
        return clinician(h, t, email, name, 'none', roleKeys.charting);
      case 'noChart':
        return clinician(h, t, email, name, 'chw', 'community_health_worker');
      case 'noChartSens':
        return clinician(h, t, email, name, 'none', roleKeys.nonChartSens);
    }
  };

  const charts = (k: SenderKind) => !['noChart', 'noChartSens'].includes(k);
  const shown = (k: SenderKind, sensitive: boolean) =>
    !sensitive || k === 'authorSens' || k === 'authorNoSens' || k === 'otherSens' || k === 'noChartSens';
  const appliesOnPush = (k: SenderKind, sensitive: boolean) => charts(k) && shown(k, sensitive);

  const summary: Record<string, unknown>[] = [];
  const heldByPush: { label: string; sender: Clinician; kind: SenderKind; sensitive: boolean; alertId: string; end: Change }[] =
    [];
  let reviewers: Record<string, { token: string; id: string; label: string }> = {};
  let revAuthorCell: { alertId: string; end: Change; sender: Clinician } | null = null;
  let start: string;

  beforeAll(async () => {
    h = await createHarness();
    t = await setupTeam(h);
    roleKeys.charting = await role('Charting', ['patients.view', 'patients.edit', 'encounters.chart']);
    roleKeys.nonChartSens = await role('Sensitive reader', [
      'patients.view',
      'patients.edit',
      'patients.view_sensitive',
      'billing.view_codes',
    ]);
    roleKeys.revSens = await role('Reviewer sensitive', [
      'quarantine.review',
      'patients.view',
      'encounters.chart',
      'patients.view_sensitive',
    ]);
    roleKeys.revNoSens = await role('Reviewer', ['quarantine.review', 'patients.view', 'encounters.chart']);
    roleKeys.revNoView = await role('Reviewer no view', ['quarantine.review']);
    patient = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Ash' })).id;
    pat = await clinician(h, t, 'pat@example.com', 'Pat (demo)', 'none');
    start = await auditMark(h);
  });
  afterAll(() => h.close());

  it('runs every cell', async () => {
    for (const kind of SENDERS) {
      for (const sensitive of [true, false]) {
        for (const path of PATHS) {
          const label = `${kind}/${sensitive ? 'sensitive' : 'plain'}/${path}`;
          const m = await member(kind);
          const author = kind === 'authorSens' || kind === 'authorNoSens' ? m : pat;
          const made = await alertChange(author, sensitive);
          const madeAnswer = await author.send(made);
          check(madeAnswer[0]?.status === 'accepted', `${label}: alert create ${JSON.stringify(madeAnswer)}`);
          if (kind === 'authorNoSens') await setRole(h, t, m.membershipId, roleKeys.charting);
          const alertId = made.recordId;
          const end = await endChange(m, alertId);
          const willApply = appliesOnPush(kind, sensitive);
          const cell: Record<string, unknown> = { label, kind, sensitive, path, expectedOnPush: willApply ? 'applied' : 'held' };

          let heldBy: 'push' | 'handover' | null = null;
          if (path === 'push' || !willApply) {
            const [answer] = await m.send(end);
            cell.pushAnswer = {
              status: answer?.status,
              reason: answer?.reason ?? null,
              quarantined: answer?.quarantined ?? false,
              server: answer?.server ?? null,
              details: answer?.details ?? null,
            };
            if (willApply) {
              check(answer?.status === 'accepted' && !answer.quarantined, `${label}: expected applied, got ${JSON.stringify(answer)}`);
            } else {
              check(
                answer?.status === 'rejected' && answer.reason === 'permission' && answer.quarantined === true,
                `${label}: expected held permission, got ${JSON.stringify(answer)}`,
              );
              // Nothing of the alert in the held answer.
              check(answer?.server === undefined && answer?.details === undefined, `${label}: held answer carries ${JSON.stringify(answer)}`);
              heldBy = 'push';
              heldByPush.push({ label, sender: m, kind, sensitive, alertId, end });
            }
          } else {
            // Applies on a push: held instead by a hand-over after its sender's removal.
            const removed = await call(h, `/v1/team/members/${m.membershipId}/remove`, {
              method: 'POST',
              token: t.adminToken,
              teamId: t.teamId,
              json: { reason: 'Left the program' },
            });
            check(removed.status === 200, `${label}: remove ${removed.status}`);
            const handed = await handOver(h, m.phone, [end]);
            cell.handOver = handed.body.results;
            check(handed.status === 200, `${label}: hand-over ${handed.status}`);
            heldBy = 'handover';
          }
          cell.heldBy = heldBy;
          if (path !== 'push') {
            const item = await itemOf(end);
            cell.itemReason = item?.reason ?? null;
            const decided = await decide(t.adminToken, item!.id, path);
            cell.decision = decided.status;
            check(decided.status === 200, `${label}: ${path} ${decided.status} ${JSON.stringify(decided.body)}`);
            if (heldBy === 'push') {
              // The same change sent again after the decision.
              const [again] = await m.send(end);
              cell.retryAnswer = {
                status: again?.status,
                reason: again?.reason ?? null,
                quarantined: again?.quarantined ?? false,
                server: again?.server ?? null,
                details: again?.details ?? null,
              };
              const text = JSON.stringify(again);
              check(!text.includes(END_REASON) && !text.includes(MARKED) && !text.includes(TEXT), `${label}: retry answer carries the alert: ${text}`);
            }
          }
          const row = await rowOf(alertId);
          const who = (id: string | null) =>
            id === null ? null : id === m.id ? 'sender' : id === t.adminId ? 'admin' : id === pat.id ? 'pat' : id;
          cell.row = { status: row.status, endedBy: who(row.endedBy), reasonIsEnd: row.endReason === END_REASON, version: row.version };
          cell.history = (await historyOf(alertId)).map((r) => [r.kind, who(r.changedBy), who(r.approvedBy)]);
          const events = await endedEvents(alertId);
          const xid = await rowXid(alertId);
          cell.endedEvents = events.map((e) => ({
            actor: who(e.actorUserId),
            onBehalfOf: who((e.details.onBehalfOf as string) ?? null),
            sameTx: e.xid === xid,
            keys: Object.keys(e.details).sort(),
          }));
          const notices = await noticesOf(m.id);
          cell.notices = notices.map((x) => [x.kind, x.entity, x.recordId === alertId, x.patientId === patient]);

          // What each path must leave.
          const ended = row.status === 'ended';
          if (path === 'push') {
            check(ended === willApply, `${label}: ended ${ended}, expected ${willApply}`);
            check(notices.length === 0, `${label}: notices ${JSON.stringify(cell.notices)}`);
            if (willApply)
              check(events.length === 1 && events[0]!.actorUserId === m.id && events[0]!.xid === xid, `${label}: event ${JSON.stringify(cell.endedEvents)}`);
            else check(events.length === 0, `${label}: event while held ${JSON.stringify(cell.endedEvents)}`);
          } else if (path === 'accept') {
            check(ended && row.endedBy === m.id, `${label}: accept left ${JSON.stringify(cell.row)}`);
            check(
              events.length === 1 &&
                events[0]!.actorUserId === t.adminId &&
                events[0]!.details.onBehalfOf === m.id &&
                events[0]!.xid === xid,
              `${label}: accept event ${JSON.stringify(cell.endedEvents)}`,
            );
            check(notices.length === 0, `${label}: notices after accept ${JSON.stringify(cell.notices)}`);
          } else {
            check(!ended, `${label}: reject left it ended`);
            check(events.length === 0, `${label}: event after reject`);
            check(
              notices.length === 1 &&
                notices[0]!.kind === 'patient_alert_not_applied' &&
                notices[0]!.recordId === alertId &&
                notices[0]!.patientId === patient,
              `${label}: reject notices ${JSON.stringify(cell.notices)}`,
            );
          }
          summary.push(cell);
        }
      }
    }

    // A reviewer with no sensitive projection who wrote the alert reads it (CO-18).
    const revAuthor = await clinician(h, t, 'rex@example.com', 'Rex (demo)', 'none', roleKeys.revNoSens);
    const kit = await member('otherNoSens');
    const rexs = await alertChange(revAuthor, true);
    check((await revAuthor.send(rexs))[0]?.status === 'accepted', 'rex alert');
    const kitEnd = await endChange(kit, rexs.recordId);
    const [kitAnswer] = await kit.send(kitEnd);
    check(kitAnswer?.status === 'rejected' && kitAnswer.quarantined === true, `rex/kit end ${JSON.stringify(kitAnswer)}`);
    revAuthorCell = { alertId: rexs.recordId, end: kitEnd, sender: kit };
    heldByPush.push({ label: 'otherNoSens/sensitive/rex-authored', sender: kit, kind: 'otherNoSens', sensitive: true, alertId: rexs.recordId, end: kitEnd });

    reviewers = {
      admin: { token: t.adminToken, id: t.adminId, label: 'admin' },
      revSens: { ...(await addMember(h, t, 'rs@example.com', 'Rev sens (demo)', roleKeys.revSens)), label: 'revSens' },
      revNoSens: { ...(await addMember(h, t, 'rn@example.com', 'Rev (demo)', roleKeys.revNoSens)), label: 'revNoSens' },
      revNoView: { ...(await addMember(h, t, 'rv@example.com', 'Rev no view (demo)', roleKeys.revNoView)), label: 'revNoView' },
      revAuthor: { token: revAuthor.token, id: revAuthor.id, label: 'revAuthor' },
    };
  });

  it('lists each held end exactly as alertShown lets each reviewer read it', async () => {
    // Pending items only: the push-held cells of the 'push' path, and Rex's.
    const pending = [];
    for (const c of heldByPush) {
      const item = await itemOf(c.end);
      if (item?.status === 'pending') pending.push({ ...c, itemId: item.id });
    }
    const listing: Record<string, unknown>[] = [];
    const before = await auditMark(h);
    for (const [label, r] of Object.entries(reviewers)) {
      for (const c of pending) {
        const res = await call(h, `/v1/team/quarantine?userId=${c.sender.id}`, { token: r.token, teamId: t.teamId });
        check(res.status === 200, `${label} list ${res.status}`);
        const items = (res.body.items ?? []) as { changeId: string; value: unknown; hidden?: boolean; field: string | null }[];
        const people = (res.body.people ?? []) as { userId: string }[];
        const mine = items.filter((i) => i.changeId === c.end.changeId);
        // What alertShown says of this reviewer and this alert.
        const isAuthor = r.label === 'revAuthor' && c.alertId === revAuthorCell?.alertId;
        const projection = r.label === 'admin' || r.label === 'revSens';
        const readsPatients = r.label !== 'revNoView';
        const mayRead = !c.sensitive || isAuthor || projection;
        const expected = !mayRead ? 'left_out' : readsPatients ? 'listed' : 'listed_hidden';
        const got =
          mine.length === 0 ? 'left_out' : mine[0]!.hidden === true || mine[0]!.value === null ? 'listed_hidden' : 'listed';
        listing.push({ reviewer: label, cell: c.label, expected, got, inPeople: people.some((p) => p.userId === c.sender.id) });
        check(got === expected, `queue: ${label} ${c.label} expected ${expected}, got ${got} ${JSON.stringify(mine)}`);
        if (got === 'left_out')
          check(!people.some((p) => p.userId === c.sender.id), `queue: ${label} ${c.label} names the sender in people`);
        if (got === 'listed') {
          check(
            JSON.stringify(mine[0]!.value) === JSON.stringify({ reason: END_REASON }) && mine[0]!.field === 'ended',
            `queue: ${label} ${c.label} value ${JSON.stringify(mine[0])}`,
          );
        }
        // A reviewer it is left out for decides nothing of it.
        if (expected === 'left_out') {
          const tried = await decide(r.token, c.itemId, 'reject');
          check(
            tried.status === 403 && tried.body.error?.code === 'change_hidden',
            `queue: ${label} ${c.label} decide answered ${tried.status} ${JSON.stringify(tried.body)}`,
          );
        }
      }
    }
    // The unfiltered list's people, for the reviewer with no projection.
    const all = await call(h, '/v1/team/quarantine', { token: reviewers.revNoSens!.token, teamId: t.teamId });
    const people = ((all.body.people ?? []) as { userId: string }[]).map((p) => p.userId);
    for (const c of pending) {
      if (c.sensitive) check(!people.includes(c.sender.id), `people names ${c.label}'s sender to revNoSens`);
    }
    // What the listing and the refused decisions wrote.
    const events = await h.scratch.owner<{ action: string; actorUserId: string; entity: string | null; details: Record<string, unknown> }[]>`
      select action, actor_user_id as "actorUserId", entity, details from sineobex.audit_events where id > ${before}::bigint order by id`;
    const denied = events.filter((e) => e.action === 'access.denied');
    for (const d of denied) check(JSON.stringify(Object.keys(d.details).sort()) === '["itemId","reason"]', `denied details ${JSON.stringify(d.details)}`);
    // No item_viewed for an item left out for that reviewer.
    for (const e of events.filter((x) => x.action === 'quarantine.item_viewed')) {
      const who = Object.values(reviewers).find((r) => r.id === e.actorUserId)!;
      const c = pending.find((p) => (e.details.itemId as string) === p.itemId);
      if (!c) continue;
      const isAuthor = who.label === 'revAuthor' && c.alertId === revAuthorCell?.alertId;
      const mayRead = !c.sensitive || isAuthor || who.label === 'admin' || who.label === 'revSens';
      check(mayRead, `item_viewed logged for ${who.label} on ${c.label}, which is left out for them`);
    }
    writeFileSync(`${OUT}.queue.json`, JSON.stringify(listing, null, 1));

    // Rex, the author without a projection, accepts Kit's end of his alert.
    const rexItem = pending.find((p) => p.alertId === revAuthorCell?.alertId)!;
    const rexAccept = await decide(reviewers.revAuthor!.token, rexItem.itemId, 'accept');
    check(rexAccept.status === 200, `rex accepts kit's end: ${rexAccept.status} ${JSON.stringify(rexAccept.body)}`);
  });

  it('writes nothing of an alert to the audit log, and no notice but its sender’s', async () => {
    const rows = await h.scratch.owner<{ action: string; entity: string | null; details: string }[]>`
      select action, entity, details::text as details from sineobex.audit_events
      where id > ${start}::bigint
        and (entity = 'patient_alert' or action like 'quarantine.%' or action like 'sync.%' or action = 'access.denied')`;
    for (const r of rows) {
      for (const term of [TEXT, MARKED, END_REASON, 'sensitive', 'marked'])
        check(!r.details.toLowerCase().includes(term.toLowerCase()), `audit ${r.action} mentions "${term}": ${r.details}`);
    }
    const actions = [...new Set(rows.map((r) => r.action))].sort();
    const notices = await h.scratch.owner<{ kind: string; userId: string }[]>`
      select kind, user_id as "userId" from sineobex.user_notices where team_id = ${t.teamId}`;
    writeFileSync(OUT, JSON.stringify({ cells: summary, auditActions: actions, noticeKinds: notices.map((x) => x.kind) }, null, 1));
    console.log('PROBLEMS', JSON.stringify(problems, null, 1));
    expect(problems).toEqual([]);
  });
});

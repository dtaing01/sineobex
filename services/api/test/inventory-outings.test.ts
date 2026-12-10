import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOuting, endOuting, listOutings } from '../src/inventory/outings.ts';
import { bypassRowSecurity } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import {
  dayOf,
  dispensed,
  expectUndone,
  inventoryFootprint,
  inventoryTeam,
  newBag,
  newItem,
  send,
  setUp,
  withAuditRefused,
  type InventoryTeam,
} from './inventory-fixtures.ts';
import { auditMark, expectAudit, expectAuditClean, memberWith, type Member } from './patient-fixtures.ts';
import { archiveDirect, whileLocked } from './presets-fixtures.ts';

/**
 * Outings (phase 6 design 4.1, 7; I2-outings): the bags that go out on a day, one to three people
 * with them, the lead among them (PL-28), made with routes.manage and ended by it or by the lead;
 * an end is the end of the run for its members' stock alerts (TM-37). Each an act whose form makes
 * its ID once (D115), under the team lock first, audited in its transaction. Every team, person and
 * bag is made up.
 */

let h: Harness;

beforeAll(async () => {
  h = await createHarness();
});

afterAll(async () => {
  await h?.close();
});

const outingsOf = (m: Pick<Member, 'token'>, teamId: string, date: string) =>
  send(h, m, teamId, 'GET', `/v1/inventory/outings?date=${date}`);
const createOf = (m: Pick<Member, 'token'>, teamId: string, body: unknown) =>
  send(h, m, teamId, 'POST', '/v1/inventory/outings', body);
const endOf = (
  m: Pick<Member, 'token'>,
  teamId: string,
  outingId: string,
  body: unknown = { id: randomUUID() },
) => send(h, m, teamId, 'POST', `/v1/inventory/outings/${outingId}/end`, body);

/** A member who goes out on runs: routes.view, and what a field role charts with. */
const fieldMember = (teamId: string, displayName: string) =>
  memberWith(h, teamId, ['routes.view', 'encounters.chart'], { displayName });

interface StoredOuting {
  serviceDate: string;
  leadUserId: string;
  name: string | null;
  endedAt: Date | null;
  endedBy: string | null;
}

const storedOuting = async (teamId: string, id: string) => {
  const [row] = await h.scratch.owner<StoredOuting[]>`
    select service_date::text as "serviceDate", lead_user_id as "leadUserId", name, ended_at as "endedAt",
           ended_by as "endedBy"
    from sineobex.bag_outings where team_id = ${teamId} and id = ${id}`;
  return row ?? null;
};
const storedMembers = async (teamId: string, id: string) =>
  (
    await h.scratch.owner<{ userId: string }[]>`
      select user_id as "userId" from sineobex.bag_outing_members
      where team_id = ${teamId} and outing_id = ${id} order by user_id`
  ).map((r) => r.userId);
const storedBags = (teamId: string, id: string) =>
  h.scratch.owner<{ locationId: string; serviceDate: string; position: number }[]>`
    select location_id as "locationId", service_date::text as "serviceDate", position
    from sineobex.bag_outing_bags where team_id = ${teamId} and outing_id = ${id} order by position`;

describe('POST /v1/inventory/outings', () => {
  let t: InventoryTeam;
  let logistics: Member;
  let ana: Member;
  let bo: Member;
  let cy: Member;
  let north: string;
  let south: string;

  beforeAll(async () => {
    t = await inventoryTeam(h, 'Outing Team (demo)');
    logistics = await memberWith(h, t.teamId, ['routes.view', 'routes.manage', 'inventory.view'], {
      displayName: 'Demo Logistics',
    });
    ana = await fieldMember(t.teamId, 'Demo Ana');
    bo = await fieldMember(t.teamId, 'Demo Bo');
    cy = await fieldMember(t.teamId, 'Demo Cy');
    north = await newBag(h, t, 'Demo: north bag');
    south = await newBag(h, t, 'Demo: south bag');
  });

  const body = (over: Record<string, unknown> = {}) => ({
    id: randomUUID(),
    serviceDate: dayOf(h, 30),
    leadUserId: bo.userId,
    memberIds: [cy.userId, bo.userId, ana.userId],
    name: 'Demo: north loop',
    bagIds: [south, north],
    ...over,
  });

  it('makes an outing of three, the lead among them, its bags in their order, and logs who and which bags', async () => {
    const mark = await auditMark(h);
    const sent = body({ name: '  Demo: north loop  ' });
    const r = await createOf(logistics, t.teamId, sent);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body).toEqual({
      id: sent.id,
      serviceDate: sent.serviceDate,
      name: 'Demo: north loop',
      lead: { userId: bo.userId, displayName: 'Demo Bo' },
      members: [
        { userId: ana.userId, displayName: 'Demo Ana' },
        { userId: bo.userId, displayName: 'Demo Bo' },
        { userId: cy.userId, displayName: 'Demo Cy' },
      ],
      bags: [
        { bagId: south, name: 'Demo: south bag', state: 'active' },
        { bagId: north, name: 'Demo: north bag', state: 'active' },
      ],
      endedAt: null,
      endedBy: null,
    });
    expect(await storedOuting(t.teamId, sent.id)).toEqual({
      serviceDate: sent.serviceDate,
      leadUserId: bo.userId,
      name: 'Demo: north loop',
      endedAt: null,
      endedBy: null,
    });
    expect(await storedMembers(t.teamId, sent.id)).toEqual([ana.userId, bo.userId, cy.userId].sort());
    expect(await storedBags(t.teamId, sent.id)).toEqual([
      { locationId: south, serviceDate: sent.serviceDate, position: 0 },
      { locationId: north, serviceDate: sent.serviceDate, position: 1 },
    ]);
    // Each bag's location is made with the outing, if no movement made it first.
    const locations = await h.scratch.owner<{ id: string; kind: string }[]>`
      select id, kind from sineobex.stock_locations
      where team_id = ${t.teamId} and id = any (${[north, south]}::uuid[]) order by id`;
    expect(locations).toEqual([north, south].sort().map((id) => ({ id, kind: 'bag' })));
    const [event] = await expectAudit(h, 'inventory.outing_created', {
      after: mark,
      teamId: t.teamId,
      count: 1,
    });
    expect(event).toMatchObject({ actorUserId: logistics.userId, entity: 'bag_outing', entityId: sent.id });
    expect(event!.details).toEqual({
      serviceDate: sent.serviceDate,
      leadUserId: bo.userId,
      memberIds: [cy.userId, bo.userId, ana.userId],
      bagIds: [south, north],
    });
    await expectAuditClean(h, ['north loop'], mark);
  });

  it('makes an outing of one, its lead, with no bag and no name, for a run on team stock', async () => {
    const sent = body({
      serviceDate: dayOf(h, 31),
      leadUserId: ana.userId,
      memberIds: [ana.userId],
      bagIds: [],
    });
    delete (sent as { name?: unknown }).name;
    const r = await createOf(logistics, t.teamId, sent);
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body).toMatchObject({ name: null, members: [{ userId: ana.userId }], bags: [] });
    const blank = await createOf(
      logistics,
      t.teamId,
      body({
        serviceDate: dayOf(h, 31),
        leadUserId: bo.userId,
        memberIds: [bo.userId],
        bagIds: [],
        name: '   ',
      }),
    );
    expect(blank.status, JSON.stringify(blank.body)).toBe(201);
    expect(blank.body.name).toBeNull();
  });

  it('refuses a team of none or of more than three as team_size, and a lead not among them as lead_not_member', async () => {
    const dee = await fieldMember(t.teamId, 'Demo Dee');
    const before = await inventoryFootprint(h, t.teamId);
    const none = await createOf(logistics, t.teamId, body({ memberIds: [] }));
    expect(none.status).toBe(422);
    expect(none.body).toMatchObject({ error: { code: 'team_size' } });
    const four = await createOf(
      logistics,
      t.teamId,
      body({ memberIds: [ana.userId, bo.userId, cy.userId, dee.userId] }),
    );
    expect(four.status).toBe(422);
    expect(four.body).toMatchObject({ error: { code: 'team_size' } });
    const leadOut = await createOf(logistics, t.teamId, body({ leadUserId: dee.userId }));
    expect(leadOut.status).toBe(422);
    expect(leadOut.body).toMatchObject({ error: { code: 'lead_not_member' } });
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('refuses as member_not_field anyone without routes.view, removed, or of another team, naming them', async () => {
    const desk = await memberWith(h, t.teamId, ['inventory.view', 'inventory.manage'], {
      displayName: 'Demo Desk',
    });
    const gone = await fieldMember(t.teamId, 'Demo Gone');
    await h.scratch.owner`
      update sineobex.team_memberships set status = 'removed', removed_at = now() where id = ${gone.membershipId}`;
    const other = await inventoryTeam(h, 'Other Outing Team (demo)');
    const stranger = await memberWith(h, other.teamId, ['routes.view'], { displayName: 'Demo Stranger' });
    const before = await inventoryFootprint(h, t.teamId);
    for (const who of [desk, gone, stranger]) {
      const r = await createOf(
        logistics,
        t.teamId,
        body({ leadUserId: ana.userId, memberIds: [ana.userId, who.userId] }),
      );
      expect(r.status, JSON.stringify(r.body)).toBe(422);
      expect(r.body).toMatchObject({
        error: { code: 'member_not_field', details: { userIds: [who.userId] } },
      });
    }
    // The lead is a member, held to the same.
    const deskLead = await createOf(
      logistics,
      t.teamId,
      body({ leadUserId: desk.userId, memberIds: [desk.userId] }),
    );
    expect(deskLead.body).toMatchObject({ error: { code: 'member_not_field' } });
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('refuses a bag the team does not hold (404), an archived one and one out that day already, ended or not', async () => {
    const other = await inventoryTeam(h, 'Other Bag Outing Team (demo)');
    const theirBag = await newBag(h, other, 'Demo: their outing bag');
    const shelved = await newBag(h, t, 'Demo: shelved outing bag');
    await archiveDirect(h, t.teamId, shelved, t.admin.userId);
    const east = await newBag(h, t, 'Demo: east bag');
    const day = dayOf(h, 40);
    const first = await createOf(logistics, t.teamId, body({ serviceDate: day, bagIds: [east] }));
    expect(first.status, JSON.stringify(first.body)).toBe(201);
    const before = await inventoryFootprint(h, t.teamId);

    for (const bagId of [randomUUID(), theirBag, t.categoryId]) {
      const r = await createOf(logistics, t.teamId, body({ serviceDate: day, bagIds: [north, bagId] }));
      expect(r.status, bagId).toBe(404);
    }
    const archived = await createOf(
      logistics,
      t.teamId,
      body({ serviceDate: day, bagIds: [north, shelved] }),
    );
    expect(archived.status).toBe(409);
    expect(archived.body).toMatchObject({ error: { code: 'bag_archived', details: { bagIds: [shelved] } } });
    const taken = await createOf(logistics, t.teamId, body({ serviceDate: day, bagIds: [north, east] }));
    expect(taken.status).toBe(409);
    expect(taken.body).toMatchObject({ error: { code: 'bag_taken', details: { bagIds: [east] } } });
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);

    // A bag goes on one route a day, even once that route is back.
    expect((await endOf(logistics, t.teamId, first.body.id)).status).toBe(200);
    const again = await createOf(logistics, t.teamId, body({ serviceDate: day, bagIds: [east] }));
    expect(again.body).toMatchObject({ error: { code: 'bag_taken' } });
    // Another day takes it.
    expect(
      (await createOf(logistics, t.teamId, body({ serviceDate: dayOf(h, 41), bagIds: [east] }))).status,
    ).toBe(201);
  });

  it('holds a name to 80 characters, a person or a bag to once each and a date to a day, writing nothing', async () => {
    const day = dayOf(h, 50);
    // 80 characters, one of them outside the basic plane: Postgres counts characters, not halves.
    const longest = `Demo: ${'é'.repeat(73)}𝔸`;
    expect([...longest]).toHaveLength(80);
    const fits = await createOf(logistics, t.teamId, body({ serviceDate: day, name: longest, bagIds: [] }));
    expect(fits.status, JSON.stringify(fits.body)).toBe(201);
    expect(fits.body.name).toBe(longest);
    const before = await inventoryFootprint(h, t.teamId);
    for (const over of [
      { name: `${longest}x` },
      { memberIds: [ana.userId, bo.userId, bo.userId.toUpperCase()] },
      { bagIds: [north, north.toUpperCase()] },
      { serviceDate: '2026-02-30' },
      { serviceDate: '0000-01-01' },
      { serviceDate: '20261020' },
    ]) {
      const r = await createOf(logistics, t.teamId, body({ serviceDate: dayOf(h, 51), ...over }));
      expect(r.status, JSON.stringify(over)).toBe(422);
      expect(r.body).toMatchObject({ error: { code: 'validation_failed' } });
    }
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('answers the same form sent again with the outing as made, writing nothing more; other details are 409 id_taken', async () => {
    const eve = await fieldMember(t.teamId, 'Demo Eve');
    const sent = body({ serviceDate: dayOf(h, 60), bagIds: [north] });
    const first = await createOf(logistics, t.teamId, sent);
    expect(first.status).toBe(201);
    const before = await inventoryFootprint(h, t.teamId);
    // Sent again as a slow network sends it, its IDs in capitals as another client might write them.
    const again = await createOf(logistics, t.teamId, {
      ...sent,
      id: sent.id.toUpperCase(),
      leadUserId: bo.userId.toUpperCase(),
      memberIds: [ana.userId, bo.userId.toUpperCase(), cy.userId],
      bagIds: [north.toUpperCase()],
    });
    expect(again.status, JSON.stringify(again.body)).toBe(201);
    expect(again.body).toEqual(first.body);
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
    for (const over of [
      { name: 'Demo: another loop' },
      { serviceDate: dayOf(h, 61) },
      { leadUserId: ana.userId },
      { memberIds: [ana.userId, bo.userId] },
      { memberIds: [eve.userId, bo.userId, cy.userId] },
      { bagIds: [] },
    ]) {
      const r = await createOf(logistics, t.teamId, { ...sent, ...over });
      expect(r.status, JSON.stringify(over)).toBe(409);
      expect(r.body).toMatchObject({ error: { code: 'id_taken' } });
    }
    // Its bags' order is the order a phone offers them: another order is another form.
    const two = body({ serviceDate: dayOf(h, 62), bagIds: [north, south] });
    expect((await createOf(logistics, t.teamId, two)).status).toBe(201);
    const swapped = await createOf(logistics, t.teamId, { ...two, bagIds: [south, north] });
    expect(swapped.body).toMatchObject({ error: { code: 'id_taken' } });
    expect(await createOf(logistics, t.teamId, two)).toMatchObject({ status: 201 });
  });

  it('refuses an ID another team’s outing holds as id_taken, writing nothing', async () => {
    const other = await inventoryTeam(h, 'Other Id Outing Team (demo)');
    const theirLead = await fieldMember(other.teamId, 'Demo Their Lead');
    const theirs = await createOf(other.admin, other.teamId, {
      id: randomUUID(),
      serviceDate: dayOf(h, 70),
      leadUserId: theirLead.userId,
      memberIds: [theirLead.userId],
      bagIds: [],
    });
    expect(theirs.status, JSON.stringify(theirs.body)).toBe(201);
    const before = await inventoryFootprint(h, t.teamId);
    const r = await createOf(logistics, t.teamId, body({ id: theirs.body.id, serviceDate: dayOf(h, 70) }));
    expect(r.status, JSON.stringify(r.body)).toBe(409);
    expect(r.body).toMatchObject({ error: { code: 'id_taken' } });
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('takes the team lock before it reads anything', async () => {
    const { waited, relations, answer } = await whileLocked(h, t.teamId, () =>
      createOf(logistics, t.teamId, body({ serviceDate: dayOf(h, 80) })),
    );
    expect(waited).toBe(true);
    expect(relations).toEqual([]);
    expect(answer.status, JSON.stringify(answer.body)).toBe(201);
  });

  it('writes nothing when its audit event cannot be written', async () => {
    const before = await inventoryFootprint(h, t.teamId);
    const answer = await withAuditRefused(h, 'inventory.outing_created', () =>
      createOf(logistics, t.teamId, body({ serviceDate: dayOf(h, 90) })),
    );
    await expectUndone(h, t.teamId, before, answer);
  });

  it('needs routes.manage: routes.view alone is refused and logged', async () => {
    const mark = await auditMark(h);
    const r = await createOf(ana, t.teamId, body({ serviceDate: dayOf(h, 95) }));
    expect(r.status).toBe(403);
    const [denied] = await expectAudit(h, 'access.denied', { after: mark, teamId: t.teamId, count: 1 });
    expect(denied!.details).toEqual({ permission: 'routes.manage', route: '/v1/inventory/outings' });
  });
});

describe('GET /v1/inventory/outings?date=', () => {
  it('lists the outings of the day asked, as made, and no other day’s or team’s', async () => {
    const t = await inventoryTeam(h, 'Listed Outing Team (demo)');
    const lead = await fieldMember(t.teamId, 'Demo List Lead');
    const viewer = await memberWith(h, t.teamId, ['routes.view'], { displayName: 'Demo Viewer' });
    const bag = await newBag(h, t, 'Demo: listed bag');
    const other = await inventoryTeam(h, 'Other Listed Outing Team (demo)');
    const theirLead = await fieldMember(other.teamId, 'Demo Their List Lead');
    const day = dayOf(h, 3);
    const make = (m: Member, teamId: string, d: string, over: Record<string, unknown> = {}) =>
      createOf(m, teamId, {
        id: randomUUID(),
        serviceDate: d,
        leadUserId: over.leadUserId ?? lead.userId,
        memberIds: over.memberIds ?? [lead.userId],
        bagIds: [],
        ...over,
      });
    const first = await make(t.admin, t.teamId, day, { name: 'Demo: first', bagIds: [bag] });
    const second = await make(t.admin, t.teamId, day, { name: 'Demo: second' });
    await make(t.admin, t.teamId, dayOf(h, 4), { name: 'Demo: next day' });
    await make(other.admin, other.teamId, day, {
      leadUserId: theirLead.userId,
      memberIds: [theirLead.userId],
      name: 'Demo: theirs',
    });

    const r = await outingsOf(viewer, t.teamId, day);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toEqual({ outings: [first.body, second.body] });
    expect((await outingsOf(viewer, t.teamId, dayOf(h, 5))).body).toEqual({ outings: [] });
    for (const date of ['2026-02-30', 'today', '']) {
      const bad = await outingsOf(viewer, t.teamId, date);
      expect(bad.status, date).toBe(422);
    }
    expect((await send(h, viewer, t.teamId, 'GET', '/v1/inventory/outings')).status).toBe(422);
  });

  it('needs routes.view, refused and logged without it', async () => {
    const t = await inventoryTeam(h, 'Refused List Outing Team (demo)');
    const desk = await memberWith(h, t.teamId, ['inventory.view', 'inventory.manage']);
    const mark = await auditMark(h);
    const r = await outingsOf(desk, t.teamId, dayOf(h));
    expect(r.status).toBe(403);
    const [denied] = await expectAudit(h, 'access.denied', { after: mark, teamId: t.teamId, count: 1 });
    expect(denied!.details).toEqual({ permission: 'routes.view', route: '/v1/inventory/outings' });
  });
});

describe('POST /v1/inventory/outings/{id}/end', () => {
  let t: InventoryTeam;
  let manager: Member;
  let lead: Member;
  let rider: Member;

  beforeAll(async () => {
    t = await inventoryTeam(h, 'Ending Outing Team (demo)');
    manager = await memberWith(h, t.teamId, ['routes.view', 'routes.manage'], {
      displayName: 'Demo Manager',
    });
    lead = await fieldMember(t.teamId, 'Demo End Lead');
    rider = await fieldMember(t.teamId, 'Demo Rider');
  });

  const outing = async (days = 0) => {
    const r = await createOf(manager, t.teamId, {
      id: randomUUID(),
      serviceDate: dayOf(h, days),
      leadUserId: lead.userId,
      memberIds: [lead.userId, rider.userId],
      bagIds: [],
    });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    return r.body.id as string;
  };

  it('ends an outing for routes.manage, by the API’s clock, and logs it', async () => {
    const id = await outing();
    const mark = await auditMark(h);
    const r = await endOf(manager, t.teamId, id);
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body).toMatchObject({
      id,
      endedAt: h.clock.now.toISOString(),
      endedBy: { userId: manager.userId, displayName: 'Demo Manager' },
    });
    expect(await storedOuting(t.teamId, id)).toMatchObject({ endedAt: h.clock.now, endedBy: manager.userId });
    const [event] = await expectAudit(h, 'inventory.outing_ended', {
      after: mark,
      teamId: t.teamId,
      count: 1,
    });
    expect(event).toMatchObject({ actorUserId: manager.userId, entity: 'bag_outing', entityId: id });
    expect(event!.details).toEqual({ serviceDate: dayOf(h) });
  });

  it('lets its lead end it with routes.view, and refuses any other member routes.manage, logged', async () => {
    const id = await outing(1);
    const mark = await auditMark(h);
    const byRider = await endOf(rider, t.teamId, id);
    expect(byRider.status).toBe(403);
    const desk = await memberWith(h, t.teamId, ['inventory.view']);
    const byDesk = await endOf(desk, t.teamId, id);
    expect(byDesk.status).toBe(403);
    const denied = await expectAudit(h, 'access.denied', { after: mark, teamId: t.teamId, count: 2 });
    expect(denied.map((d) => [d.actorUserId, d.details])).toEqual([
      [rider.userId, { permission: 'routes.manage', route: '/v1/inventory/outings/:id/end' }],
      [desk.userId, { anyOf: ['routes.manage', 'routes.view'], route: '/v1/inventory/outings/:id/end' }],
    ]);
    expect((await storedOuting(t.teamId, id))!.endedAt).toBeNull();

    const byLead = await endOf(lead, t.teamId, id);
    expect(byLead.status, JSON.stringify(byLead.body)).toBe(200);
    expect(byLead.body.endedBy).toEqual({ userId: lead.userId, displayName: 'Demo End Lead' });
  });

  it('answers an end its sender sends again as ended, writing nothing; anyone else’s is 409 already_ended', async () => {
    const id = await outing(2);
    const first = await endOf(lead, t.teamId, id);
    expect(first.status).toBe(200);
    const before = await inventoryFootprint(h, t.teamId);
    const again = await endOf(lead, t.teamId, id);
    expect(again.status).toBe(200);
    expect(again.body).toEqual(first.body);
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
    const late = await endOf(manager, t.teamId, id);
    expect(late.status).toBe(409);
    expect(late.body).toMatchObject({ error: { code: 'already_ended' } });
    expect(await inventoryFootprint(h, t.teamId)).toBe(before);
  });

  it('is 404 for an outing the team does not hold, another team’s included', async () => {
    const other = await inventoryTeam(h, 'Other Ending Outing Team (demo)');
    const theirLead = await fieldMember(other.teamId, 'Demo Their End Lead');
    const theirs = await createOf(other.admin, other.teamId, {
      id: randomUUID(),
      serviceDate: dayOf(h),
      leadUserId: theirLead.userId,
      memberIds: [theirLead.userId],
      bagIds: [],
    });
    for (const id of [randomUUID(), theirs.body.id]) {
      const r = await endOf(manager, t.teamId, id);
      expect(r.status, id).toBe(404);
    }
    expect((await storedOuting(other.teamId, theirs.body.id))!.endedAt).toBeNull();
  });

  it('takes the team lock before it reads anything', async () => {
    const id = await outing(3);
    const { waited, relations, answer } = await whileLocked(h, t.teamId, () => endOf(manager, t.teamId, id));
    expect(waited).toBe(true);
    expect(relations).toEqual([]);
    expect(answer.status).toBe(200);
  });

  it('leaves the outing under way when its audit event cannot be written', async () => {
    const id = await outing(4);
    const before = await inventoryFootprint(h, t.teamId);
    const answer = await withAuditRefused(h, 'inventory.outing_ended', () => endOf(manager, t.teamId, id));
    await expectUndone(h, t.teamId, before, answer);
  });

  it('ends the run for its lead: a stock alert held from them while it is under way shows once it ends', async () => {
    const team = await inventoryTeam(h, 'Run Ending Outing Team (demo)');
    const runLead = await memberWith(h, team.teamId, ['routes.view', 'inventory.view', 'encounters.chart'], {
      displayName: 'Demo Run Lead',
    });
    const bag = await newBag(h, team, 'Demo: run bag');
    const item = await newItem(h, team, 'Demo: run socks');
    const made = await createOf(team.admin, team.teamId, {
      id: randomUUID(),
      serviceDate: dayOf(h),
      leadUserId: runLead.userId,
      memberIds: [runLead.userId],
      bagIds: [bag],
    });
    expect(made.status).toBe(201);
    await setUp(h, team, bag, item, 1);
    await dispensed(h, team, { itemId: item, bagId: bag, quantity: 3, author: runLead.userId });
    const openAlertsAt = async () => {
      const r = await send(h, runLead, team.teamId, 'GET', '/v1/inventory/locations');
      expect(r.status).toBe(200);
      return (r.body.locations as { bagId: string | null; openAlerts: number }[]).find(
        (l) => l.bagId === bag,
      )!.openAlerts;
    };
    // On the run: the negative alert its own dispense opened is held from them, on the portal too.
    expect(await openAlertsAt()).toBe(0);
    expect((await endOf(runLead, team.teamId, made.body.id)).status).toBe(200);
    expect(await openAlertsAt()).toBe(1);
  });
});

describe('outings name their team in their own SQL', () => {
  it('reads, makes and ends only the team’s own outings, with only its own members, on the bypass scope', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const own = await inventoryTeam(h, 'Own Outing Bypass Team (demo)');
      const other = await inventoryTeam(h, 'Other Outing Bypass Team (demo)');
      const email = `outing-${randomUUID().slice(0, 8)}@example.com`;
      await memberWith(h, own.teamId, ['routes.view', 'routes.manage'], { email });
      const scope = await bypass.scope(own.teamId, email);
      const route = '/v1/inventory/outings/:id/end';
      // One person on both teams, who leads the other team's run.
      const both = await fieldMember(other.teamId, 'Demo Both Teams');
      const [role] = await h.scratch.owner<{ id: string }[]>`
        insert into sineobex.roles (team_id, key, name, permissions)
        values (${own.teamId}, ${`field_${randomUUID().slice(0, 8)}`}, 'Demo field', ${['routes.view']})
        returning id`;
      await h.scratch.owner`
        insert into sineobex.team_memberships (team_id, user_id, role_id) values (${own.teamId}, ${both.userId}, ${role!.id})`;
      const theirOnly = await fieldMember(other.teamId, 'Demo Their Rider');
      const day = dayOf(h, 7);
      const theirs = {
        id: randomUUID(),
        serviceDate: day,
        leadUserId: both.userId,
        memberIds: [both.userId],
        name: 'Demo: their run',
        bagIds: [] as string[],
      };
      expect((await createOf(other.admin, other.teamId, theirs)).status).toBe(201);
      const outcome = (p: Promise<unknown>) =>
        p.then(
          (v) => v,
          (e: { status?: number; code?: string }) => `${e.status} ${e.code}`,
        );

      // Their outing, sent as this team's form, is none of this team's: its ID is taken.
      expect(await outcome(createOuting(scope, theirs))).toBe('409 id_taken');
      // Nor is their member this team's.
      expect(
        await outcome(
          createOuting(scope, {
            id: randomUUID(),
            serviceDate: day,
            leadUserId: both.userId,
            memberIds: [both.userId, theirOnly.userId],
            bagIds: [],
          }),
        ),
      ).toBe('422 member_not_field');
      expect(await outcome(endOuting(scope, theirs.id, route))).toBe('404 not_found');
      expect(await outcome(listOutings(scope, day))).toEqual({ outings: [] });
      expect((await storedOuting(other.teamId, theirs.id))!.endedAt).toBeNull();
    } finally {
      await bypass.end();
    }
  });
});

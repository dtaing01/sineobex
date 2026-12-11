import { z } from '@hono/zod-openapi';
import type { TeamScope } from '../auth/context.ts';
import type { Tx } from '../db/database.ts';
import { conflict, invalid, notFound } from '../lib/errors.ts';
import { Uuid } from '../routes/schemas.ts';
import { lockTeamWrites } from '../sync/locks.ts';
import { byName, teamBags, UserRef, userRefs } from './locations.ts';
import { ensureLocation } from './movements.ts';
import { Day } from './reads.ts';
import { ActId } from './restock.ts';

/**
 * Outings: the bags that go out on a day, who goes with them and who leads (phase 6 design 4.1, 7),
 * made and ended on the portal's Bags out today page. An outing's members and bags are written with
 * it, once, so the only change an outing ever takes is its end (0027's guard). Every read and write
 * names the team (D146); a write takes the team lock first and audits in its transaction.
 *
 * PLAN-OPEN (PL-28): what is "the route" before phase 7 builds routes? An outing: a day, a lead, one
 * to three members and the bags taken, made and ended here; phase 7 attaches its route
 * (`bag_outings.route_id`).
 * PLAN-OPEN (TM-37): when does a run start and end, for its members' stock alerts? From its service
 * date's UTC midnight until it is ended here, or 36 hours after that midnight (outingUnderway), so
 * an end is stamped by the clock the alert reads ask.
 */

/** One to three go out, the lead among them (PRD main 327): the API holds it, no constraint does (4.1). */
export const OUTING_MEMBERS_MAX = 3;
/** 0027's check on a name, counted in characters as Postgres counts them. */
export const OUTING_NAME_MAX = 80;
/** A bound on what one form is read for, well past any run's: how many may go out is team_size's. */
const OUTING_LIST_MAX = 50;

const eachOnce = (ids: readonly string[]) => new Set(ids.map((x) => x.toLowerCase())).size === ids.length;

export const OutingBody = z
  .object({
    id: ActId,
    serviceDate: Day.openapi({ description: 'The day (UTC) its bags go out', example: '2026-10-20' }),
    leadUserId: Uuid.openapi({ description: 'The route lead its stock alerts go to: one of its members' }),
    memberIds: z
      .array(Uuid)
      .max(OUTING_LIST_MAX)
      .refine(eachOnce, { message: 'each person once' })
      .openapi({ description: 'Who goes out: one to three, the lead among them, each holding routes.view' }),
    name: z
      .string()
      .trim()
      .refine((s) => [...s].length <= OUTING_NAME_MAX, { message: `at most ${OUTING_NAME_MAX} characters` })
      .nullable()
      .optional()
      .openapi({
        description: 'For the picker ("North loop"), up to 80 characters; empty or left out for none',
      }),
    bagIds: z.array(Uuid).max(OUTING_LIST_MAX).refine(eachOnce, { message: 'each bag once' }).openapi({
      description:
        'The bags it takes, in the order a phone offers them; none when its people take supplies from team stock',
    }),
  })
  .openapi('OutingBody');
export type OutingInput = z.infer<typeof OutingBody>;

export const EndOutingBody = z
  .object({
    id: ActId.openapi({
      description:
        'The end’s ID, made once per form. An end stores none: the same end sent again finds the outing ended by its sender and answers it',
    }),
  })
  .openapi('EndOutingBody');

export const OutingParam = z.object({
  id: Uuid.openapi({ param: { name: 'id', in: 'path' }, description: 'The outing’s ID' }),
});

export const OutingsQuery = z.object({
  date: Day.openapi({
    param: { name: 'date', in: 'query' },
    description: 'The day (UTC) whose outings are listed',
    example: '2026-10-20',
  }),
});

const OutingBag = z
  .object({
    bagId: Uuid.openapi({ description: 'The bag preset, whose ID is its location’s' }),
    name: z.string().openapi({ description: 'The bag’s name now' }),
    state: z.enum(['active', 'archived']).openapi({ description: 'The bag preset’s' }),
  })
  .openapi('OutingBag');

export const Outing = z
  .object({
    id: Uuid,
    serviceDate: z.string().openapi({ description: 'The day (UTC) its bags go out', example: '2026-10-20' }),
    name: z.string().nullable().openapi({ description: 'For the picker; null for none' }),
    lead: UserRef,
    members: z.array(UserRef).openapi({ description: 'Who goes out, the lead among them, A–Z' }),
    bags: z.array(OutingBag).openapi({ description: 'In the order a phone offers them' }),
    endedAt: z
      .string()
      .nullable()
      .openapi({ format: 'date-time', description: 'When its bags were back; null while it is not ended' }),
    // Not UserRef.nullable(), which for a registered schema drops the null from the contract: a
    // union keeps it (sync/schemas.ts QuarantineItem).
    endedBy: z
      .union([UserRef, z.null()])
      .openapi({ description: 'Who ended it; null while it is not ended' }),
  })
  .openapi('Outing');
export type OutingValue = z.infer<typeof Outing>;

export const Outings = z
  .object({ outings: z.array(Outing).openapi({ description: 'As they were made' }) })
  .openapi('Outings');

/**
 * The team's outings on [dates], or by [ids], each with its lead, members and bags, as they were
 * made. A person the users table no longer names shows by ID with no name.
 */
export async function outingsWhere(
  tx: Tx,
  teamId: string,
  where: { dates: readonly string[] } | { ids: readonly string[] },
): Promise<OutingValue[]> {
  const outings = await tx<
    {
      id: string;
      serviceDate: string;
      name: string | null;
      leadUserId: string;
      endedAt: Date | null;
      endedBy: string | null;
    }[]
  >`
    select id, service_date::text as service_date, name, lead_user_id, ended_at, ended_by
    from sineobex.bag_outings
    where team_id = ${teamId}
      and ${'dates' in where ? tx`service_date = any (${[...where.dates]}::date[])` : tx`id = any (${[...where.ids]}::uuid[])`}
    order by service_date, created_at, id`;
  if (outings.length === 0) return [];
  const ids = outings.map((o) => o.id);
  const members = await tx<{ outingId: string; userId: string }[]>`
    select outing_id, user_id from sineobex.bag_outing_members
    where team_id = ${teamId} and outing_id = any (${ids}::uuid[])`;
  const taken = await tx<{ outingId: string; bagId: string }[]>`
    select outing_id, location_id as bag_id from sineobex.bag_outing_bags
    where team_id = ${teamId} and outing_id = any (${ids}::uuid[])
    order by position`;
  const bags = await teamBags(tx, teamId);
  const people = await userRefs(tx, [
    ...outings.flatMap((o) => [o.leadUserId, o.endedBy]),
    ...members.map((m) => m.userId),
  ]);
  const person = (id: string) => people.get(id) ?? { userId: id, displayName: '' };
  return outings.map((o) => ({
    id: o.id,
    serviceDate: o.serviceDate,
    name: o.name,
    lead: person(o.leadUserId),
    members: members
      .filter((m) => m.outingId === o.id)
      .map((m) => person(m.userId))
      .sort((a, b) => byName(a.displayName, b.displayName) || (a.userId < b.userId ? -1 : 1)),
    bags: taken
      .filter((b) => b.outingId === o.id)
      .map((b) => {
        const bag = bags.get(b.bagId);
        return { bagId: b.bagId, name: bag?.name ?? '', state: bag?.state ?? 'active' };
      }),
    endedAt: o.endedAt?.toISOString() ?? null,
    endedBy: o.endedBy ? person(o.endedBy) : null,
  }));
}

/** GET /v1/inventory/outings?date=: routes.view, which the route checked. Names no patient: no audit. */
export function listOutings(scope: TeamScope, date: string): Promise<z.infer<typeof Outings>> {
  return scope.tx(async (tx) => ({ outings: await outingsWhere(tx, scope.team.teamId, { dates: [date] }) }));
}

const outingIdTaken = () =>
  conflict('id_taken', 'This form was already sent with other details. Open the page again to start afresh.');

/** Another team's outing holds the ID: the team's own read finds none, so its key refuses the insert. */
function heldByAnotherTeam(err: unknown): boolean {
  const e = err as { code?: unknown; constraint_name?: unknown } | null;
  return e?.code === '23505' && e.constraint_name === 'bag_outings_pkey';
}

interface Wanted {
  serviceDate: string;
  name: string | null;
  lead: string;
  members: string[];
  bagIds: string[];
}

/** Whether [sent] is the outing [want] would make: its own form sent again. */
function sameOuting(sent: OutingValue, want: Wanted): boolean {
  const members = sent.members.map((m) => m.userId).sort();
  return (
    sent.serviceDate === want.serviceDate &&
    sent.name === want.name &&
    sent.lead.userId === want.lead &&
    members.length === want.members.length &&
    [...want.members].sort().every((m, i) => m === members[i]) &&
    sent.bags.length === want.bagIds.length &&
    sent.bags.every((b, i) => b.bagId === want.bagIds[i])
  );
}

/**
 * POST /v1/inventory/outings: routes.manage, which the route checked. Under the team lock: the same
 * form sent again answers the outing it made and writes nothing more, and an ID another act holds is
 * 409 `id_taken`; then 422 `team_size` (one to three), `lead_not_member`, `member_not_field` (each
 * an active member of the team whose role holds routes.view), 404 for a bag the team does not hold,
 * 409 `bag_archived` and `bag_taken` (out on another outing that day, ended or not: a bag goes on
 * one route a day). Each bag's location is made here if no movement made it. Logged as
 * `inventory.outing_created` with its day, lead, members and bags, never its name.
 */
export function createOuting(scope: TeamScope, input: OutingInput): Promise<OutingValue> {
  const teamId = scope.team.teamId;
  // IDs as the database writes them, so a capital never makes another person or bag.
  const id = input.id.toLowerCase();
  const want: Wanted = {
    serviceDate: input.serviceDate,
    name: input.name ? input.name : null,
    lead: input.leadUserId.toLowerCase(),
    members: input.memberIds.map((m) => m.toLowerCase()),
    bagIds: input.bagIds.map((b) => b.toLowerCase()),
  };
  return scope.tx(async (tx, audit) => {
    await lockTeamWrites(tx, teamId);
    const [sent] = await outingsWhere(tx, teamId, { ids: [id] });
    if (sent) {
      if (!sameOuting(sent, want)) throw outingIdTaken();
      return sent;
    }
    if (want.members.length < 1 || want.members.length > OUTING_MEMBERS_MAX)
      throw invalid('team_size', 'Choose one to three people to go out.');
    if (!want.members.includes(want.lead))
      throw invalid('lead_not_member', 'Choose the lead from the people going out.');
    const field = await tx<{ userId: string }[]>`
      select m.user_id from sineobex.team_memberships m join sineobex.roles r on r.id = m.role_id
      where m.team_id = ${teamId} and m.user_id = any (${want.members}::uuid[]) and m.status = 'active'
        and 'routes.view' = any (r.permissions)`;
    const fieldIds = new Set(field.map((f) => f.userId));
    const notField = want.members.filter((m) => !fieldIds.has(m));
    if (notField.length > 0)
      throw invalid(
        'member_not_field',
        'Someone you chose can’t go out on runs. Choose people who see routes.',
        {
          userIds: notField,
        },
      );
    const bags = await teamBags(tx, teamId);
    if (want.bagIds.some((b) => !bags.has(b))) throw notFound('bag');
    const archived = want.bagIds.filter((b) => bags.get(b)?.state === 'archived');
    if (archived.length > 0)
      throw conflict('bag_archived', 'A bag you chose is archived, so it can’t go out. Restore it first.', {
        bagIds: archived,
      });
    const taken =
      want.bagIds.length === 0
        ? []
        : await tx<{ bagId: string }[]>`
            select location_id as bag_id from sineobex.bag_outing_bags
            where team_id = ${teamId} and service_date = ${want.serviceDate}
              and location_id = any (${want.bagIds}::uuid[])`;
    if (taken.length > 0)
      throw conflict('bag_taken', 'A bag you chose is already out that day. Choose another bag or day.', {
        bagIds: want.bagIds.filter((b) => taken.some((t) => t.bagId === b)),
      });

    await tx`
      insert into sineobex.bag_outings (id, team_id, service_date, lead_user_id, name)
      values (${id}, ${teamId}, ${want.serviceDate}, ${want.lead}, ${want.name})`.catch((err: unknown) => {
      throw heldByAnotherTeam(err) ? outingIdTaken() : err;
    });
    for (const userId of want.members)
      await tx`
        insert into sineobex.bag_outing_members (team_id, outing_id, user_id) values (${teamId}, ${id}, ${userId})`;
    for (const [position, bagId] of want.bagIds.entries()) {
      await ensureLocation(tx, teamId, bagId);
      await tx`
        insert into sineobex.bag_outing_bags (team_id, outing_id, location_id, service_date, position)
        values (${teamId}, ${id}, ${bagId}, ${want.serviceDate}, ${position})`;
    }
    await audit({
      action: 'inventory.outing_created',
      entity: 'bag_outing',
      entityId: id,
      details: {
        serviceDate: want.serviceDate,
        leadUserId: want.lead,
        memberIds: want.members,
        bagIds: want.bagIds,
      },
    });
    return (await outingsWhere(tx, teamId, { ids: [id] }))[0]!;
  });
}

/** The caller may end only an outing they lead, and leads none of this one: refused after the read. */
class NotTheLead extends Error {}

/**
 * POST /v1/inventory/outings/{id}/end: routes.manage ends any outing of the team, and its lead ends
 * their own with routes.view (the route checked one of the two). Which applies is known only once
 * the outing is read, under the team lock: anyone else is refused routes.manage, logged in a
 * transaction of its own (D98) after this one wrote nothing. 404 for an outing the team does not
 * hold. An end stores no ID of its own, so an outing its sender already ended answers as ended, as a
 * form sent again does, and one someone else ended is 409 `already_ended`. Stamped by the API's
 * clock, which the stock alert reads ask (TM-37). Logged as `inventory.outing_ended`.
 */
export async function endOuting(scope: TeamScope, outingId: string, route: string): Promise<OutingValue> {
  const teamId = scope.team.teamId;
  const id = outingId.toLowerCase();
  const me = scope.principal.userId;
  try {
    return await scope.tx(async (tx, audit) => {
      await lockTeamWrites(tx, teamId);
      const [outing] = await outingsWhere(tx, teamId, { ids: [id] });
      if (!outing) throw notFound('outing');
      if (!scope.can('routes.manage') && outing.lead.userId !== me) throw new NotTheLead();
      if (outing.endedAt !== null) {
        if (outing.endedBy?.userId === me) return outing;
        throw conflict('already_ended', 'Someone ended this run already. Open the page again to see it.');
      }
      await tx`
        update sineobex.bag_outings set ended_at = ${scope.deps.now()}, ended_by = ${me}
        where team_id = ${teamId} and id = ${id}`;
      await audit({
        action: 'inventory.outing_ended',
        entity: 'bag_outing',
        entityId: id,
        details: { serviceDate: outing.serviceDate },
      });
      // Here the held pushes of the outing's members become due, in its transaction (design 7, 5.6):
      // push's part, which I3 builds.
      return (await outingsWhere(tx, teamId, { ids: [id] }))[0]!;
    });
  } catch (err) {
    if (err instanceof NotTheLead) await scope.require('routes.manage', route);
    throw err;
  }
}

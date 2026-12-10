import type { Tx } from '../db/database.ts';
import { outingUnderway } from './rules.ts';

/**
 * Outings: the bags that go out on a day, who goes with them and who leads (phase 6 design 4.1, 7).
 */

/**
 * Whether [userId] is on an outing under way at [now]: a member, the lead included, of an outing of
 * the team whose window holds now and that is not ended (outingUnderway, TM-37). A window runs 36
 * hours from its service date's UTC midnight, so only the outings of now's UTC date and the two
 * days before it can hold now; outingUnderway reads each one exactly.
 */
export async function onRunNow(tx: Tx, teamId: string, userId: string, now: Date): Promise<boolean> {
  const day = now.toISOString().slice(0, 10);
  const outings = await tx<{ serviceDate: string; endedAt: Date | null }[]>`
    select o.service_date::text as service_date, o.ended_at from sineobex.bag_outings o
    join sineobex.bag_outing_members m on m.team_id = o.team_id and m.outing_id = o.id
    where o.team_id = ${teamId} and m.user_id = ${userId}
      and o.service_date between ${day}::date - 2 and ${day}::date`;
  return outings.some((o) => outingUnderway({ serviceDate: o.serviceDate, endedAt: o.endedAt, at: now }));
}

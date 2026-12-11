import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Permission } from '../src/auth/permissions.ts';
import { ORDERS_TO_REVIEW_PAGE, ordersToReview } from '../src/orders/reads.ts';
import { bypassRowSecurity } from './bypass-scope.ts';
import { createHarness, type Harness } from './harness.ts';
import { withAuditRefused } from './inventory-fixtures.ts';
import { auditMark, createPatient, expectAudit, memberWith } from './patient-fixtures.ts';
import { insertPreset, platformIds } from './presets-fixtures.ts';
import {
  call,
  clinician,
  FakePhone,
  push,
  register,
  results,
  secondTeam,
  setupTeam,
  visitOf,
  type Change,
  type Clinician,
  type Result,
  type Team,
  type Visit,
} from './sync-fixtures.ts';

// The orders to review (phase 6 design 7, 8, 9; I2-review): GET /v1/team/orders-to-review, for
// team.view_audit, lists each order with a review flag or an allergy override that the one order
// rule (orderShown) gives the reader, newest first, a page at a time: its IDs, flags, author and
// time, never a reason. An order the rule hides from the reader is left out of their list, so a
// treatment item's flagged order in a team with no reviewer whose credential charts Medical is never
// reviewed (BM-108). Each read is logged order.review_viewed with every patient it lists, in its
// transaction. Every person, item and reason is made up.

const OVERRIDE_REASON = 'Demo: took it last month with no reaction';
const VOID_REASON = 'Demo: given to the wrong person';
const ROUTE = '/v1/team/orders-to-review';

/** Whoever pushes: a member with a registered phone. */
interface Sender {
  id: string;
  displayName: string;
  token: string;
  phone: FakePhone;
  send: (...changes: Change[]) => Promise<Result[]>;
}

interface Listed {
  id: string;
  encounterId: string;
  patientId: string | null;
  itemId: string;
  flags: string[];
  overriddenAllergyIds: string[] | null;
  voided: boolean;
  author: { userId: string; displayName: string };
  orderedAt: string;
}

interface Page {
  orders: Listed[];
  nextAfterId: string | null;
}

/** An order as the test made it, and so as the list must name it. */
interface Made {
  id: string;
  visit: Visit;
  itemId: string;
  by: Sender;
  flags: string[];
  at: string;
  override: string[] | null;
  voided: boolean;
}

describe('the orders to review', () => {
  let h: Harness;
  let t: Team;
  let ids: Record<string, string>;
  /** Attending: places the visits and the allergy orders. */
  let ana: Sender;
  /** A student credential: a medication is flagged needs_ordering_credential. */
  let stu: Sender;
  /** No credential: a Medical item is flagged needs_medical_credential. */
  let kim: Sender;
  /** Reviews with every key a treatment item's order asks: reads every order here. */
  let doc: Sender;
  /** Reviews, views patients and charts, attending, with no sensitive key. */
  let rev: Sender;
  /** Reviews and charts as a student, and views no patient: reads only their own orders. */
  let sol: Sender;
  let ash: string;
  let birch: string;
  let cy: string;
  let dot: string;
  let acetAllergy: string;
  let treatment: string;
  const visits: Record<'ash' | 'birch' | 'cy' | 'dot', Visit> = {} as never;
  const made: Record<string, Made> = {};

  const presetId = (key: string) => {
    const id = ids[key];
    if (!id) throw new Error(`the team holds no ${key}`);
    return id;
  };
  const acetaminophen = () => presetId('item.acetaminophen');

  /** Ana as the sync fixtures know her: she starts every visit here. */
  let anaClinician: Clinician;

  const senderOf = (c: Clinician): Sender => ({
    id: c.id,
    displayName: c.displayName,
    token: c.token,
    phone: c.phone,
    send: c.send,
  });

  async function sender(
    permissions: Permission[],
    email: string,
    displayName: string,
    credential: string,
  ): Promise<Sender> {
    const m = await memberWith(h, t.teamId, permissions, { email, displayName, credential });
    const phone = await FakePhone.create();
    await register(h, phone, m.token, t.teamId);
    return {
      id: m.userId,
      displayName,
      token: m.token,
      phone,
      send: async (...changes) => results((await push(h, phone, m.token, t.teamId, changes)).body),
    };
  }

  const orderValue = (visit: Visit, itemId: string, more: Record<string, unknown> = {}) => ({
    encounterId: visit.encounterId,
    itemId,
    itemVersion: 1,
    quantity: 1,
    locationId: null,
    outingId: null,
    source: 'manual',
    bundleId: null,
    bundleVersion: null,
    mapId: null,
    noteId: null,
    labResult: null,
    lot: null,
    expiry: null,
    allergyOverride: null,
    ...more,
  });

  const taken = async (by: Sender, ...changes: Change[]) => {
    const answers = await by.send(...changes);
    expect(
      answers.map((r) => r.status),
      JSON.stringify(answers),
    ).toEqual(changes.map(() => 'accepted'));
  };

  /** One order by [by] at [at], taken, and kept by [name] with what the list must say of it. */
  async function place(
    name: string,
    by: Sender,
    visit: Visit,
    itemId: string,
    at: string,
    expected: { flags: string[]; override?: string[]; more?: Record<string, unknown> },
  ): Promise<Change> {
    const change = await by.phone.change({
      entity: 'encounter_order',
      op: 'create',
      value: orderValue(visit, itemId, expected.more),
      deviceTime: at,
    });
    made[name] = {
      id: change.recordId,
      visit,
      itemId,
      by,
      flags: expected.flags,
      at,
      override: expected.override ?? null,
      voided: false,
    };
    return change;
  }

  const listed = (m: Made): Listed => ({
    id: m.id,
    encounterId: m.visit.encounterId,
    patientId: m.visit.patientId,
    itemId: m.itemId,
    flags: m.flags,
    overriddenAllergyIds: m.override,
    voided: m.voided,
    author: { userId: m.by.id, displayName: m.by.displayName },
    orderedAt: m.at,
  });

  const pageOf = async (who: { token: string }, afterId?: string): Promise<Page> => {
    const r = await call(h, afterId ? `${ROUTE}?afterId=${afterId}` : ROUTE, {
      token: who.token,
      teamId: t.teamId,
    });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body as unknown as Page;
  };
  const namesOf = (page: Page) => {
    const byId = new Map(Object.entries(made).map(([name, m]) => [m.id, name]));
    return page.orders.map((o) => byId.get(o.id) ?? o.id);
  };

  const at = (time: string) => `2026-10-20T${time}.000Z`;

  beforeAll(async () => {
    h = await createHarness();
    t = await setupTeam(h);
    ids = await platformIds(h, t.teamId);
    anaClinician = await clinician(h, t, 'ana@example.com', 'Ana (demo)', 'attending');
    ana = senderOf(anaClinician);
    stu = senderOf(await clinician(h, t, 'stu@example.com', 'Stu (demo)', 'student'));
    kim = senderOf(await clinician(h, t, 'kim@example.com', 'Kim (demo)', 'none'));
    doc = await sender(
      ['team.view_audit', 'patients.view', 'patients.view_sensitive', 'encounters.chart'],
      'doc@example.com',
      'Doc (demo)',
      'attending',
    );
    rev = await sender(
      ['team.view_audit', 'patients.view', 'encounters.chart'],
      'rev@example.com',
      'Rev (demo)',
      'attending',
    );
    sol = await sender(['team.view_audit', 'encounters.chart'], 'sol@example.com', 'Sol (demo)', 'student');
    treatment = (
      await insertPreset(
        h,
        t.teamId,
        'item',
        {
          name: 'Demo: treatment item',
          categoryId: presetId('order_category.supplies'),
          unit: 'each',
          medical: true,
          captureLot: false,
          result: null,
          sensitivity: 'treatment',
        },
        t.adminId,
      )
    ).id;
    ash = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Ash' })).id;
    const allergic = await createPatient(h, t.teamId, t.adminId, {
      preferredName: 'Demo Birch',
      allergies: [{ substance: 'Acetaminophen' }],
    });
    birch = allergic.id;
    acetAllergy = allergic.allergyIds[0]!;
    cy = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Cy' })).id;
    dot = (await createPatient(h, t.teamId, t.adminId, { preferredName: 'Demo Dot' })).id;
    for (const [name, patientId] of [
      ['ash', ash],
      ['birch', birch],
      ['cy', cy],
      ['dot', dot],
    ] as const)
      visits[name] = await visitOf(anaClinician, patientId);

    // Neither flagged nor overridden: never listed.
    await taken(
      ana,
      await place('plain', ana, visits.ash, presetId('item.gauze'), at('14:51:00'), { flags: [] }),
    );
    await taken(
      stu,
      await place('student', stu, visits.ash, acetaminophen(), at('14:52:00'), {
        flags: ['needs_ordering_credential'],
      }),
    );
    await taken(
      kim,
      await place('uncredentialed', kim, visits.ash, acetaminophen(), at('14:53:00'), {
        flags: ['needs_medical_credential', 'needs_ordering_credential'],
      }),
    );
    // No stop on the phone, an allergy on the server.
    await taken(
      ana,
      await place('unchecked', ana, visits.birch, acetaminophen(), at('14:54:00'), {
        flags: ['allergy_unchecked'],
      }),
    );
    // Overridden at the stop: listed for its override alone.
    await taken(
      ana,
      await place('overridden', ana, visits.birch, acetaminophen(), at('14:55:00'), {
        flags: [],
        override: [acetAllergy],
        more: { allergyOverride: { allergyIds: [acetAllergy], reason: OVERRIDE_REASON } },
      }),
    );
    // A sensitive item's (the platform's Pregnancy test), and a treatment item's.
    await taken(
      kim,
      await place('sensitive', kim, visits.cy, presetId('item.pregnancy_test'), at('14:56:00'), {
        flags: ['needs_medical_credential'],
        more: { labResult: 'Positive' },
      }),
    );
    await taken(
      kim,
      await place('treatment', kim, visits.cy, treatment, at('14:57:00'), {
        flags: ['needs_medical_credential'],
      }),
    );
    const voided = await place('voided', stu, visits.ash, acetaminophen(), at('14:58:00'), {
      flags: ['needs_ordering_credential'],
    });
    await taken(stu, voided);
    await taken(
      stu,
      await stu.phone.change({
        entity: 'encounter_order',
        recordId: voided.recordId,
        op: 'set',
        field: 'voided',
        value: { reason: VOID_REASON },
        deviceTime: at('14:58:30'),
      }),
    );
    made.voided!.voided = true;
    await taken(
      sol,
      await place('own', sol, visits.dot, acetaminophen(), at('14:59:00'), {
        flags: ['needs_ordering_credential'],
      }),
    );
  });
  afterAll(() => h.close());

  it('lists each flagged or overridden order the reader may read, newest first, with its IDs, flags, author and time', async () => {
    const page = await pageOf(doc);
    expect(namesOf(page)).toEqual([
      'own',
      'voided',
      'treatment',
      'sensitive',
      'overridden',
      'unchecked',
      'uncredentialed',
      'student',
    ]);
    expect(page.orders).toEqual(
      ['own', 'voided', 'treatment', 'sensitive', 'overridden', 'unchecked', 'uncredentialed', 'student'].map(
        (name) => listed(made[name]!),
      ),
    );
    expect(page.nextAfterId).toBeNull();
  });

  it('never sends a reason: neither an override’s nor a void’s, even to a reader who may read both', async () => {
    for (const who of [doc, { token: t.adminToken }]) {
      const page = await pageOf(who);
      const text = JSON.stringify(page);
      expect(text).not.toContain(OVERRIDE_REASON);
      expect(text).not.toContain(VOID_REASON);
      const byId = new Map(page.orders.map((o) => [o.id, o]));
      expect(byId.get(made.overridden!.id)).toMatchObject({ flags: [], overriddenAllergyIds: [acetAllergy] });
      expect(byId.get(made.voided!.id)).toMatchObject({ voided: true, overriddenAllergyIds: null });
    }
    // The Program Admin reads both reasons where the order itself is read: the visit.
    const visit = await call(h, `/v1/encounters/${visits.birch.encounterId}`, {
      token: t.adminToken,
      teamId: t.teamId,
    });
    expect(visit.status).toBe(200);
    expect(JSON.stringify(visit.body)).toContain(OVERRIDE_REASON);
  });

  it('leaves out each order the order rule hides from the reader, a treatment item’s from a Program Admin with no Medical credential among them', async () => {
    // No sensitive key: neither the sensitive item's order nor the treatment item's.
    expect(namesOf(await pageOf(rev))).toEqual([
      'own',
      'voided',
      'overridden',
      'unchecked',
      'uncredentialed',
      'student',
    ]);
    // BM-108's default: every key, and no credential that charts Medical, which a treatment item's
    // order asks, so no reviewer here but Doc ever sees it.
    expect(namesOf(await pageOf({ token: t.adminToken }))).toEqual([
      'own',
      'voided',
      'sensitive',
      'overridden',
      'unchecked',
      'uncredentialed',
      'student',
    ]);
    // Views no patient: only the order they placed themselves, as its author.
    expect(namesOf(await pageOf(sol))).toEqual(['own']);
  });

  it('logs each read as order.review_viewed with every patient it lists and how many orders, and nothing more', async () => {
    const cases: [Sender | { id: string; token: string }, string[], number][] = [
      [doc, [ash, birch, cy, dot], 8],
      [rev, [ash, birch, dot], 6],
      [sol, [dot], 1],
    ];
    for (const [who, patientIds, count] of cases) {
      const mark = await auditMark(h);
      await pageOf(who);
      const [event] = await expectAudit(h, 'order.review_viewed', {
        after: mark,
        teamId: t.teamId,
        count: 1,
      });
      expect(event).toMatchObject({ actorUserId: who.id, entity: null, entityId: null, patientId: null });
      expect(event!.details).toEqual({ patientIds: [...patientIds].sort(), count });
      await expectAudit(h, 'patient.viewed', { after: mark, count: 0 });
    }
    // A reader who may read none of them is logged reading none.
    const none = await memberWith(h, t.teamId, ['team.view_audit']);
    const mark = await auditMark(h);
    expect(await pageOf(none)).toEqual({ orders: [], nextAfterId: null });
    const [event] = await expectAudit(h, 'order.review_viewed', { after: mark, teamId: t.teamId, count: 1 });
    expect(event!.details).toEqual({ patientIds: [], count: 0 });
  });

  it('needs team.view_audit, refused and logged without it', async () => {
    const mark = await auditMark(h);
    const r = await call(h, ROUTE, { token: ana.token, teamId: t.teamId });
    expect(r.status).toBe(403);
    expect(JSON.stringify(r.body)).not.toContain(made.student!.id);
    const [denied] = await expectAudit(h, 'access.denied', { after: mark, teamId: t.teamId, count: 1 });
    expect(denied).toMatchObject({ actorUserId: ana.id });
    expect(denied!.details).toEqual({ permission: 'team.view_audit', route: ROUTE });
    await expectAudit(h, 'order.review_viewed', { after: mark, count: 0 });
  });

  it('refuses the list when its read cannot be logged', async () => {
    const r = await withAuditRefused(h, 'order.review_viewed', () =>
      call(h, ROUTE, { token: doc.token, teamId: t.teamId }),
    );
    expect(r.status).toBe(500);
    for (const m of Object.values(made)) expect(JSON.stringify(r.body)).not.toContain(m.id);
  });

  it('reads only the team’s own orders, and a cursor naming another team’s order as one it never had, on the bypass scope', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const other = await secondTeam(h, 'Other Review Team (demo)', 'review');
      const zed = await clinician(h, other, 'zed@example.com', 'Zed (demo)', 'student');
      const theirPatient = (await createPatient(h, other.teamId, zed.id, { preferredName: 'Demo Bo' })).id;
      const theirVisit = await visitOf(zed, theirPatient);
      const theirIds = await platformIds(h, other.teamId);
      // Flagged, and newer than every order of this team.
      const theirs = await zed.phone.change({
        entity: 'encounter_order',
        op: 'create',
        value: orderValue(theirVisit, theirIds['item.acetaminophen']!),
        deviceTime: at('14:59:30'),
      });
      expect((await zed.send(theirs)).map((r) => r.status)).toEqual(['accepted']);

      const mine = await ordersToReview(await bypass.scope(t.teamId, 'doc@example.com'), {});
      expect(mine.orders.map((o) => o.id)).toEqual((await pageOf(doc)).orders.map((o) => o.id));
      expect(mine.orders.map((o) => o.id)).not.toContain(theirs.recordId);
      expect(
        await ordersToReview(await bypass.scope(t.teamId, 'doc@example.com'), { afterId: theirs.recordId }),
      ).toEqual({ orders: [], nextAfterId: null });
    } finally {
      await bypass.end();
    }
  });

  it('pages fifty orders at a time, reading on past those left out, each page after the last order of the one before', async () => {
    expect(ORDERS_TO_REVIEW_PAGE).toBe(50);
    // Fifty more of Stu's, older than the rest, and three of the sensitive item's between the
    // fortieth and the forty-first, which Rev may not read.
    const older: Change[] = [];
    for (let k = 1; k <= 50; k++) {
      const time = new Date(Date.parse(at('14:00:00')) - k * 30_000).toISOString();
      older.push(
        await place(`v${k}`, stu, visits.ash, acetaminophen(), time, {
          flags: ['needs_ordering_credential'],
        }),
      );
    }
    await taken(stu, ...older);
    const hidden: Change[] = [];
    for (const [j, time] of [at('13:39:50'), at('13:39:45'), at('13:39:40')].entries())
      hidden.push(
        await place(`h${j + 1}`, kim, visits.cy, presetId('item.pregnancy_test'), time, {
          flags: ['needs_medical_credential'],
          more: { labResult: 'Positive' },
        }),
      );
    await taken(kim, ...hidden);
    const v = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => `v${from + i}`);

    // Rev's first fifty rows hold five left out: the page reads on to fill itself.
    const revFirst = await pageOf(rev);
    expect(namesOf(revFirst)).toEqual([
      'own',
      'voided',
      'overridden',
      'unchecked',
      'uncredentialed',
      'student',
      ...v(1, 44),
    ]);
    expect(revFirst.nextAfterId).toBe(made.v44!.id);
    const revNext = await pageOf(rev, revFirst.nextAfterId!);
    expect(namesOf(revNext)).toEqual(v(45, 50));
    expect(revNext.nextAfterId).toBeNull();

    const docFirst = await pageOf(doc);
    expect(namesOf(docFirst)).toEqual([
      'own',
      'voided',
      'treatment',
      'sensitive',
      'overridden',
      'unchecked',
      'uncredentialed',
      'student',
      ...v(1, 40),
      'h1',
      'h2',
    ]);
    expect(docFirst.nextAfterId).toBe(made.h2!.id);
    const docNext = await pageOf(doc, docFirst.nextAfterId!);
    expect(namesOf(docNext)).toEqual(['h3', ...v(41, 50)]);
    expect(docNext.nextAfterId).toBeNull();
    expect(docNext.orders.map((o) => o.id)).toEqual(['h3', ...v(41, 50)].map((name) => made[name]!.id));

    // A cursor that is no ID is refused before anything is read.
    const mark = await auditMark(h);
    expect((await call(h, `${ROUTE}?afterId=yesterday`, { token: doc.token, teamId: t.teamId })).status).toBe(
      422,
    );
    await expectAudit(h, 'order.review_viewed', { after: mark, count: 0 });
  });

  // The team in the list's own SQL (D146). On a connection without row-level security another team's
  // flagged order among a batch's rows is skipped by its load, but as a batch's last row it would be
  // the cursor the list reads on from, which names no order of the team, and the page would end
  // short. It reads on from the cases above: the bypass case's order of another team is newer than
  // every order here, so a third team's between h1 and h2 (Doc's forty-ninth and fiftieth) would be
  // the fifty-first row of Doc's first batch were the team taken out.
  it('keeps a page whole when another team’s flagged order falls among its rows, on the bypass scope', async () => {
    const bypass = bypassRowSecurity(h);
    try {
      const third = await secondTeam(h, 'Third Review Team (demo)', 'third');
      const quin = await clinician(h, third, 'quin@example.com', 'Quin (demo)', 'student');
      const theirPatient = (await createPatient(h, third.teamId, quin.id, { preferredName: 'Demo Cal' })).id;
      const theirVisit = await visitOf(quin, theirPatient);
      const theirIds = await platformIds(h, third.teamId);
      const theirs = await quin.phone.change({
        entity: 'encounter_order',
        op: 'create',
        value: orderValue(theirVisit, theirIds['item.acetaminophen']!),
        deviceTime: at('13:39:47'),
      });
      expect((await quin.send(theirs)).map((r) => r.status)).toEqual(['accepted']);
      const [flagged] = await h.scratch.owner<{ n: number }[]>`
        select cardinality(review_flags)::int as n from sineobex.encounter_orders where id = ${theirs.recordId}`;
      expect(flagged!.n).toBeGreaterThan(0);

      const first = await ordersToReview(await bypass.scope(t.teamId, 'doc@example.com'), {});
      expect(first.orders.map((o) => o.id)).toEqual((await pageOf(doc)).orders.map((o) => o.id));
      expect(first.nextAfterId).toBe(made.h2!.id);
    } finally {
      await bypass.end();
    }
  });
});

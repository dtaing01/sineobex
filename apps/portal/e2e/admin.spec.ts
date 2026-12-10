import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  apiCall,
  expectAccessible,
  expectReflowWithSpacing,
  expectRoomAsInMain,
  expectTableWords,
  LONG,
  MFA_CODE,
  PASSWORD,
  signIn,
  staffToken,
  tableWordsSplit,
  tablesDecided,
  textSpacing,
  watchCsp,
  withStaffNamed,
} from './helpers';

const VALID_NPI = '1234567893';

test.describe.configure({ mode: 'serial' });

test('done when: a Program Admin invites a user, upgrades a student to resident with fields and a reason, and both are in the audit log', async ({
  page,
}) => {
  // A sign-in with its code, five pages and nine axe checks, three of them at 320 px after the reflow
  // checks: about 30 s on a machine shared with another suite, past the default 30 s at times.
  test.slow();
  const csp = watchCsp(page);

  // Sign in with password and authenticator code; a wrong code is refused accessibly.
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('admin@example.com');
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/sign-in\/mfa$/);
  await expectAccessible(page, '/sign-in/mfa');
  await page.getByLabel('6-digit code').fill('123456');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('form', { name: 'Authenticator code' }).getByRole('alert')).toContainText(
    'code didn’t work',
  );
  await page.getByLabel('6-digit code').fill(MFA_CODE);
  await page.getByRole('button', { name: 'Sign in' }).click();

  // One team: straight to Home.
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Demo Street Team (made-up data)');
  await expectAccessible(page, '/home');

  // Invite a student.
  await page.getByRole('navigation', { name: 'Portal' }).getByRole('link', { name: 'Team members' }).click();
  await expect(page).toHaveURL(/\/team\/members$/);
  await expectAccessible(page, '/team/members');
  // A table, a select of every role and credential: nothing scrolls sideways on a narrow screen
  // (finding outside phase 5).
  await expectReflowWithSpacing(page, '/team/members', { axe: true });
  const invite = page.getByRole('form', { name: 'Invite someone' });
  await invite.getByLabel('Name').fill('Taylor Brooks (demo)');
  await invite.getByLabel('Email').fill('student@example.com');
  await invite.getByLabel('Credential').selectOption('student');
  await invite.getByLabel('School').fill('Demo School of Medicine');
  await invite.getByLabel('Supervising physician').fill('Jordan Lee (demo)');
  await invite.getByRole('button', { name: 'Send invitation' }).click();
  await expect(invite.getByRole('status')).toContainText('Taylor Brooks (demo) was invited');

  // Upgrade to resident: first without the resident's fields, which changes nothing.
  await page.getByRole('link', { name: 'Taylor Brooks (demo)' }).click();
  await expect(page).toHaveURL(/\/team\/members\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Taylor Brooks (demo)');
  await expectAccessible(page, '/team/members/[id]');
  await expectReflowWithSpacing(page, '/team/members/[id]', { axe: true });
  const cred = page.getByRole('form', { name: 'Change credential' });
  await cred.getByLabel('Credential').selectOption('resident');
  await cred.getByLabel('Reason').fill('Started residency');
  await cred.getByRole('button', { name: 'Save credential' }).click();
  const alert = cred.getByRole('alert');
  await expect(alert).toContainText('Fill in the fields this credential needs');
  await expect(alert.getByRole('link', { name: 'NPI is required for this credential.' })).toBeVisible();
  await expectAccessible(page, '/team/members/[id] with errors', { inPlace: true });
  // A resident's fields in the credential's fieldset, each a text box within the panel.
  await expectReflowWithSpacing(page, '/team/members/[id] with errors', { axe: true });

  await cred.getByLabel('NPI').fill(VALID_NPI);
  await cred.getByLabel('Residency program').fill('Demo Internal Medicine');
  await cred.getByLabel('Supervising attending').fill('Jordan Lee (demo)');
  await cred.getByLabel('Reason').fill('Started residency in July');
  await cred.getByRole('button', { name: 'Save credential' }).click();
  await expect(cred.getByRole('status')).toContainText('Credential updated');
  await page.reload();
  const history = page.getByRole('table', { name: /Changes to this person’s access/ });
  await expect(history.getByRole('row').nth(1)).toContainText('Credential changed');
  await expect(history.getByRole('row').nth(1)).toContainText('Started residency in July');

  // Both changes are in the audit log, and the chain is intact.
  await page.getByRole('navigation', { name: 'Portal' }).getByRole('link', { name: 'Audit log' }).click();
  await expect(page).toHaveURL(/\/audit$/);
  await expectAccessible(page, '/audit');
  await page.getByLabel('Action').selectOption({ label: 'Staff access changes' });
  await page.getByRole('button', { name: 'Search' }).click();
  const results = page.getByRole('table', { name: /entries, newest first/ });
  await expect(results).toContainText('membership.credential_changed');
  await expect(results).toContainText('membership.invited');
  await page.getByRole('button', { name: 'Check for tampering' }).click();
  await expect(page.getByText(/^Intact: \d+ entries checked\.$/)).toBeVisible();

  expect(csp).toEqual([]);
});

test('a stacked cell’s word that doesn’t fit the cell’s own line may break: the check measures the cell, not the table', async ({
  page,
}) => {
  const admin = await staffToken('admin@example.com');
  const roles = (await (await apiCall(admin, 'GET', '/v1/team/roles')).json()) as {
    id: string;
    key: string;
  }[];
  const email = `demo.${randomUUID().slice(0, 8)}@example.com`;
  const invited = await apiCall(admin, 'POST', '/v1/team/members', {
    email,
    displayName: 'Demo Member (demo)',
    roleId: roles.find((r) => r.key === 'healthcare_staff')!.id,
  });
  expect(invited.status).toBeLessThan(300);
  const members = (await (await apiCall(admin, 'GET', '/v1/team/members')).json()) as {
    membershipId: string;
    email: string;
  }[];
  const id = members.find((m) => m.email === email)!.membershipId;
  // Review B saw this address reported split at 448 px with text spacing, a pixel within the table's
  // line but past its cell's: a stacked row's borders take two pixels from the table's width.
  const address = 'outreach.coordinator@example.org';
  const changed = await apiCall(admin, 'PUT', `/v1/team/members/${id}/role`, {
    roleId: roles.find((r) => r.key !== 'healthcare_staff' && r.key !== 'program_admin')!.id,
    reason: `Demo: asked by ${address}`,
  });
  expect(changed.status).toBeLessThan(300);

  await signIn(page, 'admin@example.com');
  await page.goto(`/team/members/${id}`);
  await expect(page.getByRole('table', { name: /Changes to this person’s access/ })).toContainText(address);
  const measure = (address: string) => {
    const cell = [...document.querySelectorAll<HTMLElement>('main table td')].find((td) =>
      td.textContent!.includes(address),
    )!;
    const node = [...cell.childNodes].find(
      (n) => n.nodeType === Node.TEXT_NODE && n.textContent!.includes(address),
    )!;
    const range = document.createRange();
    range.setStart(node, node.textContent!.indexOf(address));
    range.setEnd(node, node.textContent!.indexOf(address) + address.length);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0);
    const style = getComputedStyle(cell);
    const across = (...properties: string[]) =>
      properties.reduce((sum, p) => sum + parseFloat(style.getPropertyValue(p)), 0);
    return {
      word: rects.reduce((width, r) => width + r.width, 0),
      lines: new Set(rects.map((r) => Math.round(r.top))).size,
      cellLine:
        cell.getBoundingClientRect().width -
        across('border-left-width', 'border-right-width', 'padding-left', 'padding-right'),
      tableLine: cell.closest('table')!.clientWidth - across('padding-left', 'padding-right'),
    };
  };
  await page.setViewportSize({ width: 448, height: 900 });
  await textSpacing(page, true);
  // Stacked, the cell's line grows with the window: the width at which the address is just wider
  // than the cell's line, so it breaks, and still within the table's line less a pixel.
  const first = await page.evaluate(measure, address);
  await page.setViewportSize({ width: 448 + Math.ceil(first.word - 1 - first.cellLine), height: 900 });
  const at = await page.evaluate(measure, address);
  expect(at.lines, 'the address breaks, wider than its cell’s line').toBeGreaterThan(1);
  expect(at.word, 'the address fits a line of the table').toBeLessThanOrEqual(at.tableLine - 1);
  expect(await page.evaluate(tableWordsSplit), 'a word wider than its cell’s line may break').toEqual([]);
});

/**
 * A member invited under the set's name (helpers.ts, LONG) and moved to another role by Alex with
 * the set's reason: (a) a name with an 18-letter surname and a reason in clinical words with an
 * email address; (b) a name typed as an email and a reason pasted as one 150-character word.
 */
async function longMember(set: 'a' | 'b') {
  const admin = await staffToken('admin@example.com');
  const roles = (await (await apiCall(admin, 'GET', '/v1/team/roles')).json()) as {
    id: string;
    key: string;
  }[];
  const tag = randomUUID().slice(0, 8);
  // A short address: the details list above the tables keeps one of 25 characters whole, and at
  // 320 px with text spacing that widens the page (a finding apart from the tables' words).
  const email = `${tag}@example.com`;
  const displayName = set === 'a' ? `Quinn ${LONG.surname} (demo)` : `quinn.${tag}.outreach.desk@example.org`;
  const invited = await apiCall(admin, 'POST', '/v1/team/members', {
    email,
    displayName,
    roleId: roles.find((r) => r.key === 'healthcare_staff')!.id,
  });
  expect(invited.status).toBeLessThan(300);
  const members = (await (await apiCall(admin, 'GET', '/v1/team/members')).json()) as {
    membershipId: string;
    email: string;
  }[];
  const id = members.find((m) => m.email === email)!.membershipId;
  const reason =
    set === 'a'
      ? 'Demo: covering the immunizations and thrombocytopenia clinics; ask at dropin.centre@example.org'
      : `Demo: pasted ${LONG.pasted}`;
  const changed = await apiCall(admin, 'PUT', `/v1/team/members/${id}/role`, {
    roleId: roles.find((r) => r.key !== 'healthcare_staff' && r.key !== 'program_admin')!.id,
    reason,
  });
  expect(changed.status).toBeLessThan(300);
  return { id, displayName, reason };
}

/** Alex, who made the change, and Jordan, named as each set names staff. */
const MEMBER_STAFF = {
  a: { 'admin@example.com': LONG.staff('Alex'), 'clinician@example.com': LONG.staff('Jordan') },
  b: { 'admin@example.com': LONG.staffEmail('Alex'), 'clinician@example.com': LONG.staffEmail('Jordan') },
} as const;

async function longMembers(page: Page, set: 'a' | 'b', label: string) {
  const member = await longMember(set);
  await withStaffNamed(MEMBER_STAFF[set], async () => {
    await signIn(page, 'admin@example.com');
    await page.goto('/team/members');
    const members = page.getByRole('table', { name: 'Active team members' });
    await expect(members).toContainText(member.displayName);
    await expect(members).toContainText(MEMBER_STAFF[set]['clinician@example.com']);
    await expectTableWords(page, `/team/members, ${label}`);
    await expectReflowWithSpacing(page, `/team/members, ${label}`, { axe: true });

    await page.goto(`/team/members/${member.id}`);
    const history = page.getByRole('table', { name: /Changes to this person’s access/ });
    await expect(history.getByRole('row').nth(1)).toContainText(member.reason);
    await expect(history.getByRole('row').nth(1)).toContainText(MEMBER_STAFF[set]['admin@example.com']);
    await expectTableWords(page, `/team/members/[id], ${label}`);
    await expectReflowWithSpacing(page, `/team/members/[id], ${label}`, { axe: true });
  });
}

test('the members list and a member’s history keep their short words whole beside long names and a long reason, in columns and stacked', async ({
  page,
}) => {
  await longMembers(page, 'a', 'long names');
});

test('the members list and a member’s history break only a word longer than its line: names typed as emails, a pasted reason', async ({
  page,
}) => {
  await longMembers(page, 'b', 'one long word');
});

// Review B (RB-2): until the page has measured, its server HTML is all a reader without scripts
// gets. The members list is stacked below its first guess, its cells wrapping anywhere, and in
// columns above it: a name typed as an email widens nothing at either width.
test('with scripts off, the members list scrolls nowhere at 320 and 640 px beside a name typed as an email', async ({
  page,
  browser,
}) => {
  await withStaffNamed(MEMBER_STAFF.b, async () => {
    await signIn(page, 'admin@example.com');
    const context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
      javaScriptEnabled: false,
      storageState: await page.context().storageState(),
    });
    try {
      const off = await context.newPage();
      for (const width of [320, 640]) {
        for (const spaced of [false, true]) {
          await off.setViewportSize({ width, height: 800 });
          await off.goto('/team/members');
          const members = off.getByRole('table', { name: 'Active team members' });
          await expect(members).toContainText(LONG.staffEmail('Jordan'));
          // The page never decided: no script ran.
          expect(await members.getAttribute('data-fit')).toBeNull();
          if (spaced) await textSpacing(off, true, { decided: false });
          const at = `/team/members, scripts off, at ${width} px${spaced ? ', with text spacing' : ''}`;
          const overflow = await off.evaluate(
            () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
          );
          expect(overflow, `${at} scrolls sideways`).toBeLessThanOrEqual(0);
        }
      }
    } finally {
      await context.close();
    }
  });
});

// Logistics may see the members but not invite them: main holds nothing wider than the table, so
// main is as wide as the table asks. Stacked, the table asks for its lines only, and a wider window
// then changes neither its box nor itself (this round's measuring found it stacked at 1440 px after
// 600, its columns needing 374 px of the 1102 main could give them).
test('the members list draws columns again on a wide window after a narrow one, with nothing wider beside it', async ({
  page,
}) => {
  await signIn(page, 'logistics@example.com');
  await page.goto('/team/members');
  const members = page.getByRole('table', { name: 'Active team members' });
  await expect(members).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Invite someone' })).toHaveCount(0);
  await tablesDecided(page);
  await expectRoomAsInMain(page, 'the members list at 1440 px');
  let before = 1440;
  for (const width of [600, 1440, 640, 1024, 600, 800]) {
    await page.setViewportSize({ width, height: 900 });
    await tablesDecided(page);
    if (width < 640) await expect(members).toHaveAttribute('data-fit', 'stacked');
    else await expectRoomAsInMain(page, `the members list at ${width} px, after ${before} px`);
    before = width;
  }
});

/**
 * The audit log's entries by one person, named as each set names staff: When is the row header, and
 * Who is a display name beside the action's code, the record and where from (the table was drawn
 * outside the rule until this round's C4).
 */
async function longAudit(page: Page, set: 'a' | 'b', label: string) {
  const name = MEMBER_STAFF[set]['admin@example.com'];
  await withStaffNamed(MEMBER_STAFF[set], async () => {
    await signIn(page, 'admin@example.com');
    await page.goto('/audit');
    // Everything the person did in the team, searched twice so that the second search finds the
    // first at least (a sign-in belongs to no team, so a team's log never lists one).
    await page.getByLabel('Person').selectOption({ label: name });
    const search = page.getByRole('button', { name: 'Search', exact: true });
    const results = page.getByRole('table', { name: /entr(y|ies), newest first/ });
    await search.click();
    await expect(results).toBeVisible();
    // The second search's answer, drawn: the button is back once the page has the entries.
    await Promise.all([page.waitForResponse((r) => r.request().method() === 'POST'), search.click()]);
    await expect(search).toBeEnabled();
    const first = results.getByRole('row').nth(1);
    await expect(first.getByRole('rowheader')).toHaveCount(1);
    await expect(first.getByRole('cell').first()).toHaveText(name);
    await expectTableWords(page, `/audit, ${label}`);
    // The Person list is as wide as the longest name it offers, so at 320 px a long name widens the
    // page by itself (a finding apart from the table, in this round's report): the checks at 320 px
    // are the table's, with the search form out of the page.
    await page
      .getByRole('form', { name: 'Search the audit log' })
      .evaluate((form) => form.style.setProperty('display', 'none'));
    await expectReflowWithSpacing(page, `/audit, ${label}`, { axe: true });
  });
}

test('the audit log keeps its short words whole beside a long name, in columns and stacked', async ({
  page,
}) => {
  await longAudit(page, 'a', 'a long name');
});

test('the audit log breaks only a word longer than its line: a name typed as an email', async ({ page }) => {
  await longAudit(page, 'b', 'one long word');
});

test('roles page lists standard roles and builds custom ones from existing permissions', async ({ page }) => {
  await signIn(page, 'admin@example.com');
  await page.goto('/team/roles');
  await expectAccessible(page, '/team/roles');
  const form = page.getByRole('form', { name: 'New custom role' });
  await form.getByLabel('Name', { exact: true }).fill('Outreach driver');
  await form.getByRole('button', { name: 'Create role' }).click();
  await expect(form.getByRole('alert')).toContainText('Choose at least one permission');
  await form.getByLabel('See routes and runs').check();
  await form.getByRole('button', { name: 'Create role' }).click();
  await expect(form.getByRole('status')).toContainText('Outreach driver');
});

test('staff without the permission never see admin screens, and typed URLs are refused', async ({ page }) => {
  await signIn(page, 'clinician@example.com');
  await expect(page).toHaveURL(/\/home$/);
  await expect(
    page.getByRole('navigation', { name: 'Portal' }).getByRole('link', { name: 'Team members' }),
  ).toHaveCount(0);
  await page.goto('/team/members');
  await expect(page).toHaveURL(/\/home\?denied=1$/);
  await expect(page.getByRole('main').getByRole('alert')).toContainText('doesn’t allow');
});

test('owners use the owner console without belonging to a team', async ({ page }) => {
  await signIn(page, 'owner@example.com');
  await expect(page).toHaveURL(/\/owner$/);
  await expectAccessible(page, '/owner');
  // Each team's Program Admins listed with their email.
  await expectReflowWithSpacing(page, '/owner', { axe: true });
  const form = page.getByRole('form', { name: 'Create a team' });
  await form.getByLabel('Team name').fill('Second Demo Team (made-up)');
  await form.getByRole('button', { name: 'Create team' }).click();
  await expect(form.getByRole('status')).toContainText('created');
  await expect(page.getByRole('heading', { name: 'Second Demo Team (made-up)' })).toBeVisible();
});

test('signing out ends the session', async ({ page }) => {
  await signIn(page, 'admin@example.com');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/sign-in\?ended=signed_out$/);
  await expect(page.getByRole('status')).toContainText('You have signed out');
  await page.goto('/home');
  await expect(page).toHaveURL(/\/sign-in$/);
});

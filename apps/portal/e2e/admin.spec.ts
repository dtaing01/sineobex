import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  apiCall,
  expectAccessible,
  expectReflowWithSpacing,
  MFA_CODE,
  PASSWORD,
  signIn,
  staffToken,
  tableWordsSplit,
  textSpacing,
  watchCsp,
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

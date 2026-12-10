import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import {
  customRole,
  expectAccessible,
  expectNothingStored,
  expectReflow,
  expectReflowWithSpacing,
  PASSWORD,
  portalNav,
  registerPhone,
  setRole,
  signIn,
  TAGS,
  watchCsp,
  watchTraffic,
  withStaffNamed,
} from './helpers';

test('@responsive the sign-in page is accessible in all three themes, with no CSP violations', async ({
  page,
}) => {
  const csp = watchCsp(page);
  await page.goto('/sign-in');
  await expectAccessible(page, '/sign-in');
  expect(csp).toEqual([]);
});

test('@responsive it follows the system dark and high-contrast settings when no theme is chosen', async ({
  browser,
  baseURL,
}) => {
  for (const options of [{ colorScheme: 'dark' as const }, { contrast: 'more' as const }]) {
    const context = await browser.newContext({ ...options, baseURL: baseURL! });
    const page = await context.newPage();
    await page.goto('/sign-in');
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(results.violations).toEqual([]);
    await context.close();
  }
});

test('@responsive every screen shows the Demo data only banner in a demo deployment', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(page.getByRole('region', { name: 'Demo environment' })).toContainText('Demo data only');
});

test('the first Tab press reaches the skip link, and it moves focus to the content', async ({ page }) => {
  await page.goto('/sign-in');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
});

test('responses carry no-store, a nonce-based CSP and no framing', async ({ request }) => {
  const res = await request.get('/sign-in');
  const h = res.headers();
  expect(h['cache-control']).toBe('no-store');
  expect(h['content-security-policy']).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-powered-by']).toBeUndefined();
});

test('pages behind sign-in redirect to the sign-in page', async ({ page }) => {
  for (const path of [
    '/',
    '/home',
    '/team/members',
    '/audit',
    '/owner',
    '/patients',
    '/team/duplicates',
    '/team/reviews',
    '/team/merges',
    '/team/problem-reversals',
    '/team/presets',
    '/team/presets/items',
    '/team/presets/flags',
    '/team/presets/field-supplies',
    '/team/presets/note-types',
    '/team/presets/note-types/outreach',
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in$/);
  }
});

test('a wrong password shows an error summary that takes focus', async ({ page }) => {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill('admin@example.com');
  await page.getByLabel('Password').fill(`${PASSWORD}-wrong`);
  await page.getByRole('button', { name: 'Continue' }).click();
  const alert = page.getByRole('form', { name: 'Sign in' }).getByRole('alert');
  await expect(alert).toContainText('don’t match');
  await expect(alert).toBeFocused();
  // The email is kept; the password is not.
  await expect(page.getByLabel('Email')).toHaveValue('admin@example.com');
  await expectAccessible(page, '/sign-in with error', { inPlace: true });
});

test('page titles never carry more than the screen name', async ({ page }) => {
  await page.goto('/sign-in');
  await expect(page).toHaveTitle('Sign in · Sineobex');
});

/** A made-up ID card token: 16 random bytes, base64url (phase 3 design 10.1). */
function cardToken(): string {
  return Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64url');
}

test('@responsive an ID card link shows only a sign-in prompt, and its token never leaves the browser', async ({
  page,
}) => {
  const token = cardToken();
  const traffic = watchTraffic(page);
  const csp = watchCsp(page);
  const response = await page.goto(`/c#${token}`);
  const h = response!.headers();
  expect(h['cache-control']).toBe('no-store');
  expect(h['referrer-policy']).toBe('no-referrer');
  expect(h['content-security-policy']).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  await expect(page).toHaveTitle('Sineobex');

  // One heading and one button; no team name (a team's name can itself disclose care).
  const main = page.getByRole('main');
  await expect(page.getByRole('heading')).toHaveText(['This is a Street Medicine ID card']);
  await expect(main).toContainText('Staff: sign in to open the chart.');
  await expect(main.getByRole('link')).toHaveText(['Sign in']);
  await expect(page.locator('body')).not.toContainText('Demo Street Team');
  await expectAccessible(page, '/c');
  await expectReflow(page, '/c');
  await expectNothingStored(page, '/c');

  await main.getByRole('link', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  expect(await traffic.carrying(token)).toEqual([]);
  expect(csp).toEqual([]);
});

test('signed in, an ID card link shows the same page, and its button goes to the team', async ({ page }) => {
  await signIn(page, 'admin@example.com');
  const token = cardToken();
  const traffic = watchTraffic(page);
  await page.goto(`/c#${token}`);
  await expect(page).toHaveTitle('Sineobex');
  await expect(page.getByRole('heading')).toHaveText(['This is a Street Medicine ID card']);
  await expect(page.locator('body')).not.toContainText('Demo Street Team');
  await page.getByRole('main').getByRole('link', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/home$/);
  expect(await traffic.carrying(token)).toEqual([]);
});

// Phase 3 design 12.2: each patient screen in the navigation by the permission its API checks.
const PATIENT_SCREENS: Record<string, string> = {
  Patients: '/patients',
  Reviews: '/team/reviews',
  Duplicates: '/team/duplicates',
  Merges: '/team/merges',
  'Problem reversals': '/team/problem-reversals',
};

async function patientScreens(page: Page): Promise<string[]> {
  const names = await portalNav(page).getByRole('link').allTextContents();
  return names.filter((n) => n in PATIENT_SCREENS);
}

test('@responsive a Program Admin has every patient screen in the navigation, accessible in all three themes', async ({
  page,
}) => {
  await signIn(page, 'admin@example.com');
  expect(await patientScreens(page)).toEqual(Object.keys(PATIENT_SCREENS));
  for (const [name, href] of Object.entries(PATIENT_SCREENS)) {
    await expect(portalNav(page).getByRole('link', { name, exact: true })).toHaveAttribute('href', href);
  }
  await expectAccessible(page, 'navigation');
  await expectReflow(page, 'navigation');
});

// Phase 4's portal screens (lifecycle 9.11 to 9.14): the visit page, the two queues and Notes not
// complete, each in all three themes and at 320 px (the coordinator's decision on the review of L6).
const PHASE_4_SCREENS: Record<string, string> = {
  'Co-sign queue': '/team/cosign',
  'Attestation queue': '/team/attestation',
  'Notes not complete': '/team/incomplete-notes',
};
// The seeded demo team's first visit (db/seed/demo-encounters.ts).
const SEEDED_VISIT = '/encounters/5eed2000-0000-4000-8000-000000000001';

test('@responsive a Program Admin’s phase 4 screens, and a visit page, are accessible in all three themes and reflow at 320 px', async ({
  page,
}) => {
  await signIn(page, 'admin@example.com');
  const csp = watchCsp(page);
  for (const [name, href] of Object.entries(PHASE_4_SCREENS)) {
    const link = portalNav(page).getByRole('link', { name, exact: true });
    await expect(link).toHaveAttribute('href', href);
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
    await expectAccessible(page, href);
    await expectReflow(page, href);
    await expectNothingStored(page, href);
  }
  await page.goto(SEEDED_VISIT);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Visit');
  await expectAccessible(page, 'visit page');
  await expectReflow(page, 'visit page');
  await expectNothingStored(page, 'visit page');
  expect(csp).toEqual([]);
});

test('a done form keeps focus on the button pressed and says its message, on an older page too: Roles', async ({
  page,
}) => {
  // Review B's R-B1: a button disabled while its form was on its way lost focus to the page.
  await signIn(page, 'admin@example.com');
  await page.goto('/team/roles');
  const form = page.getByRole('form', { name: 'New custom role' });
  await form.getByLabel('Name', { exact: true }).fill('Demo: Keyboard role');
  await form.getByLabel('See routes and runs').check();
  const create = form.getByRole('button', { name: 'Create role' });
  await create.focus();
  await page.keyboard.press('Enter');
  await expect(form.getByRole('status')).toContainText('Demo: Keyboard role');
  await expect(create).toBeFocused();
});

// Phase 5's Team setup (design 8.1): the hub, each area's page, and a preset's own page for each
// kind that has one, opened as a Program Admin finds them, each in all three themes and at 320 px.
const TEAM_SETUP_AREAS = [
  'Categories',
  'Items',
  'Bundles',
  'Flags',
  'Field supplies',
  'Condition supplies',
  'Bag minimums',
  'Note types',
];
const PRESET_PAGES: Record<string, { href: string; title: string }> = {
  Items: { href: '/team/presets/items/', title: 'Item' },
  Bundles: { href: '/team/presets/bundles/', title: 'Bundle' },
  Flags: { href: '/team/presets/flags/', title: 'Flag' },
  // A note type's own page is its editor, by its key.
  'Note types': { href: '/team/presets/note-types/', title: 'Note type' },
};

test('@responsive a Program Admin’s Team setup pages, and a preset’s own page of each kind with one, are accessible in all three themes and reflow at 320 px', async ({
  page,
}) => {
  test.slow();
  await signIn(page, 'admin@example.com');
  const csp = watchCsp(page);
  const presets = () => portalNav(page).getByRole('link', { name: 'Presets', exact: true });
  const sweep = async (label: string) => {
    await expectAccessible(page, label);
    await expectReflow(page, label);
    await expectNothingStored(page, label);
  };
  await expect(presets()).toHaveAttribute('href', '/team/presets');
  await presets().click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Presets');
  await sweep('/team/presets');
  for (const area of TEAM_SETUP_AREAS) {
    await presets().click();
    await page.getByRole('main').getByRole('link', { name: area, exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(area);
    await expect(page).toHaveTitle(`${area} · Sineobex`);
    await sweep(area);
    const own = PRESET_PAGES[area];
    if (!own) continue;
    // The first of the area's presets, as the list shows it.
    const link = page.locator(`main a[href^="${own.href}"]`).first();
    const href = (await link.getAttribute('href'))!;
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expect(page).toHaveTitle(`${own.title} · Sineobex`);
    await sweep(href);
  }
  expect(csp).toEqual([]);
});

// Phase 5's patient flags (design 8.1): the header's pills and the Flags panel on the seeded
// patients that carry a flag (db/seed/demo-flags.ts), Entered in error open on a change of the
// person's own, and the search's Risk level and Conditions, each in all three themes and at 320 px.
// Nothing is sent: other specs read these patients as the seed left them.
const SEEDED_HIGH = '/patients/5eed0000-0000-4000-8000-000000000021'; // High, set by Jordan Lee
const SEEDED_FROST = '/patients/5eed0000-0000-4000-8000-000000000033'; // Frost risk, set by Robin Patel

test('@responsive a patient’s flags and the Flags panel, Entered in error open, and the search’s flag filters are accessible in all three themes and reflow at 320 px', async ({
  page,
}) => {
  await signIn(page, 'admin@example.com');
  const csp = watchCsp(page);
  const sweep = async (label: string, options: { inPlace?: boolean } = {}) => {
    await expectAccessible(page, label, options);
    await expectReflow(page, label);
    await expectNothingStored(page, label);
  };
  await page.goto(SEEDED_HIGH);
  await expect(page.getByRole('list', { name: 'Flags', exact: true })).toContainText('Red · High');
  await expect(page.getByRole('form', { name: 'Set or clear a flag' })).toBeVisible();
  await sweep('a patient’s flags');
  await page.goto('/patients');
  await expect(page.getByRole('group', { name: 'Conditions (optional)' })).toBeVisible();
  await sweep('/patients with the flag filters');

  await signIn(page, 'chw@example.com');
  await page.goto(SEEDED_FROST);
  const panel = page.getByRole('region', { name: 'Flags', exact: true });
  await panel.getByRole('button', { name: /^Entered in error: Set Frost risk,/ }).click();
  await expect(page.getByRole('form', { name: 'Mark entered in error' })).toBeVisible();
  await sweep('Entered in error, open', { inPlace: true });
  expect(csp).toEqual([]);
});

for (const [email, role, screens] of [
  ['clinician@example.com', 'Healthcare Staff', ['Patients', 'Reviews']],
  ['chw@example.com', 'the community health worker preset', ['Patients', 'Reviews']],
  ['billing@example.com', 'Billing/Data', ['Patients']],
  ['owner@example.com', 'an owner outside any team', []],
] as const) {
  test(`${role} sees ${screens.length ? `only ${screens.join(' and ')}` : 'no patient screens'}`, async ({
    page,
  }) => {
    await signIn(page, email);
    expect(await patientScreens(page)).toEqual(screens);
  });
}

test('a role that corrects identities but doesn’t review duplicates gets Reviews and Merges', async ({
  page,
}) => {
  // A short name: the API answers 500 when a name's key outgrows roles.key's 41-character check.
  const role = await customRole('Identity corrections only', ['patients.view', 'patients.correct_identity']);
  await setRole('resident@example.com', role);
  try {
    await signIn(page, 'resident@example.com');
    expect(await patientScreens(page)).toEqual(['Patients', 'Reviews', 'Merges']);
  } finally {
    await setRole('resident@example.com', 'healthcare_staff');
  }
});

test('a phone holding patient and problem work says so in words on the Phones page', async ({ page }) => {
  const phone = await registerPhone('chw@example.com');
  await phone.push([], { patients: 4, problems: 1 });
  try {
    await signIn(page, 'admin@example.com');
    await page.goto('/team/devices');
    const row = page.getByRole('row').filter({ hasText: 'Robin Patel (demo)' }).first();
    await expect(row).toContainText('4 patient details, 1 problem list entry');
    await expectAccessible(page, '/team/devices (patient work)');
    await expectReflowWithSpacing(page, '/team/devices (patient work)');
  } finally {
    // Other specs count the phones still holding work.
    await phone.push([], {});
  }
});

test('the reflow check puts the viewport and the text spacing back when it fails', async ({ page }) => {
  await signIn(page, 'admin@example.com');
  // A line that fits main at 320 px but not with text spacing: the check fails there, narrow and
  // spaced, the state a failure must not leave behind for the rest of a case.
  await page.setViewportSize({ width: 320, height: 900 });
  await page.evaluate(() => {
    const main = document.querySelector('main')!;
    const style = getComputedStyle(main);
    const room = main.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const line = document.createElement('span');
    line.style.whiteSpace = 'nowrap';
    const p = document.createElement('p');
    p.append(line);
    main.prepend(p);
    for (line.textContent = 'x'; line.getBoundingClientRect().width < room - 24;) line.textContent += 'x';
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(expectReflowWithSpacing(page, 'a line too wide with text spacing')).rejects.toThrow(
    /at 320 px, with text spacing scrolls sideways/,
  );
  expect(page.viewportSize()).toEqual({ width: 1440, height: 900 });
  expect(
    await page.evaluate(() => document.querySelector('main')!.style.getPropertyValue('letter-spacing')),
  ).toBe('');
});

// Review A's RA-9: a signed-in person's display name with one long word (here typed as an email, as
// an admin may) widened every page at 320 px with text spacing from the top bar, which wrapped at
// spaces only.
test('a signed-in name typed as one long word breaks in the top bar, at 320 px and with text spacing', async ({
  page,
}) => {
  const name = 'riley.chen.billing.desk.northside@example.org';
  await withStaffNamed({ 'billing@example.com': name }, async () => {
    await signIn(page, 'billing@example.com');
    await expect(page.locator('.px-who span')).toHaveText(new RegExp(`^${name.replace(/\./g, '\\.')}`));
    await expectReflowWithSpacing(page, 'Home, a long display name', { axe: true });
  });
});

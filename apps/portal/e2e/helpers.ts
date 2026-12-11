import { execFileSync } from 'node:child_process';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type Request } from '@playwright/test';

// Shared by every portal spec. The servers playwright.config.ts starts, and the seeded demo team
// (db/seed/seed.ts: made-up staff, all with the same password and authenticator code).
export const API = 'http://localhost:8787';
export const IDP = 'http://localhost:8790';
export const TEAM = '0d3e6f00-0000-4000-8000-000000000001';
export const PASSWORD = 'sineobex-demo';
export const MFA_CODE = '000000';
export const THEMES = ['day', 'night', 'contrast'] as const;
// WCAG 2.2 AA is the target; 2.1 AA is the legal floor (module 15).
export const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'];

/**
 * axe in all three themes. By default each theme is a fresh server render (cookie + reload);
 * `inPlace` swaps the theme attribute without reloading, to check a screen mid-interaction
 * (an error summary, a filled form) that a reload would reset.
 */
export async function expectAccessible(page: Page, label: string, options: { inPlace?: boolean } = {}) {
  for (const theme of THEMES) {
    if (options.inPlace) {
      await page.evaluate((t) => document.documentElement.setAttribute('data-theme', t), theme);
    } else {
      await page
        .context()
        .addCookies([{ name: 'sx-theme', value: theme, domain: new URL(page.url()).hostname, path: '/' }]);
      await page.reload();
    }
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    // Buttons fade to the new theme's colours over 120 ms (.sx-btn transitions). axe must measure
    // where they land, not a frame mid-fade, or contrast fails at random on a fast runner.
    await page.waitForFunction(() => document.getAnimations().every((a) => !(a instanceof CSSTransition)));
    const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    expect(
      results.violations.map(
        (v) => `${label} [${theme}] ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
      ),
    ).toEqual([]);
  }
}

export function watchCsp(page: Page): string[] {
  const violations: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /Content Security Policy/i.test(msg.text())) violations.push(msg.text());
  });
  return violations;
}

export async function signIn(page: Page, email: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/sign-in\/mfa$/);
  await page.getByLabel('6-digit code').fill(MFA_CODE);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/(home|owner|select-team)$/);
}

/** The portal's main navigation. */
export function portalNav(page: Page) {
  return page.getByRole('navigation', { name: 'Portal' });
}

async function post(url: string, body: unknown): Promise<Record<string, unknown>> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  expect(res.status, `POST ${url}`).toBe(200);
  return (await res.json()) as Record<string, unknown>;
}

/** An API token for a seeded staff member, past MFA just now (so recent sign-in checks pass). */
export async function staffToken(email: string): Promise<string> {
  const first = await post(`${IDP}/token`, { grant_type: 'password', email, password: PASSWORD });
  const verified = await post(`${IDP}/mfa/verify`, { access_token: first.access_token, code: MFA_CODE });
  return verified.access_token as string;
}

/** Calls the API as that person, acting for the demo team unless another is given. */
export function apiCall(token: string, method: string, path: string, body?: unknown, team = TEAM) {
  return fetch(`${API}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, 'x-team-id': team, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

async function adminJson<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await apiCall(await staffToken('admin@example.com'), method, path, body);
  expect(res.status, `${method} ${path}`).toBeLessThan(300);
  return (await res.json()) as T;
}

/**
 * A custom role in the demo team made from existing permissions, as the Roles page makes it.
 * Found by name when it already exists, so a rerun against the same database works.
 */
export async function customRole(name: string, permissions: string[]): Promise<string> {
  const roles = await adminJson<{ id: string; name: string }[]>('GET', '/v1/team/roles');
  const existing = roles.find((r) => r.name === name);
  if (existing) return existing.id;
  return (await adminJson<{ id: string }>('POST', '/v1/team/roles', { name, permissions })).id;
}

/**
 * Moves a seeded staff member to another role (a standard role's key, such as 'billing_data', or
 * a role's ID), as the members page does. Put them back when the test is done: specs share the
 * database.
 */
export async function setRole(email: string, role: string): Promise<void> {
  const members = await adminJson<{ membershipId: string; email: string }[]>('GET', '/v1/team/members');
  const roles = await adminJson<{ id: string; key: string }[]>('GET', '/v1/team/roles');
  const roleId = roles.find((r) => r.key === role || r.id === role)?.id;
  expect(roleId, `role ${role}`).toBeDefined();
  await adminJson('PUT', `/v1/team/members/${members.find((m) => m.email === email)!.membershipId}/role`, {
    roleId,
    reason: 'Covering another desk for a day',
  });
}

/** A phone registered for a seeded staff member. `push` sends one sync batch and its unsynced counts. */
export async function registerPhone(email: string) {
  const token = await staffToken(email);
  const keys = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, [
    'sign',
    'verify',
  ])) as CryptoKeyPair;
  const publicKey = Buffer.from(await crypto.subtle.exportKey('raw', keys.publicKey)).toString('base64url');
  const deviceId = crypto.randomUUID();
  const registered = await apiCall(token, 'POST', '/v1/devices', {
    deviceId,
    platform: 'android',
    appVersion: '0.3.0',
    publicKey,
  });
  expect(registered.status).toBe(201);
  const push = async (changes: unknown[] = [], counts: Record<string, number> = {}) => {
    const pushed = await apiCall(token, 'POST', '/v1/sync/push', {
      deviceId,
      clock: { deviceTime: new Date().toISOString() },
      unsynced: { counts },
      changes,
    });
    expect(pushed.status).toBe(200);
    return (await pushed.json()) as Record<string, unknown>;
  };
  return { token, deviceId, push };
}

/**
 * Records what the page sends and every address it shows, for checks that something (a name typed
 * into a search, an ID card's token) never reaches a server, a URL or the history.
 */
export function watchTraffic(page: Page) {
  const requests: Request[] = [];
  const addresses: string[] = [];
  page.on('request', (r) => requests.push(r));
  page.on('framenavigated', (frame) => {
    if (frame === page.mainFrame()) addresses.push(frame.url());
  });
  return {
    /** Every URL the address bar showed, in order (same-page fragment changes included). */
    addresses,
    /** Each request whose URL, headers or body held `secret` (plain or URL-encoded), as "METHOD url". */
    async carrying(secret: string): Promise<string[]> {
      const forms = [secret, encodeURIComponent(secret)];
      const found: string[] = [];
      for (const r of requests) {
        const headers = await r.allHeaders().catch(() => r.headers());
        const sent = [r.url(), ...Object.values(headers), r.postData() ?? ''];
        if (sent.some((s) => forms.some((f) => s.includes(f)))) found.push(`${r.method()} ${r.url()}`);
      }
      return found;
    },
  };
}

/** Nothing in localStorage or sessionStorage (design 12.2: the portal keeps nothing in the browser). */
export async function expectNothingStored(page: Page, label: string) {
  const keys = await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]);
  expect(keys, `${label} wrote to browser storage`).toEqual([]);
}

/** WCAG 1.4.10: at 320 CSS pixels wide nothing scrolls sideways. The viewport is put back after. */
export async function expectReflow(page: Page, label: string, width = 320) {
  const before = page.viewportSize();
  await page.setViewportSize({ width, height: before?.height ?? 800 });
  await tablesDecided(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, `${label} scrolls sideways at ${width} px`).toBeLessThanOrEqual(0);
  if (before) {
    await page.setViewportSize(before);
    await tablesDecided(page);
  }
}

/**
 * WCAG 1.4.12's text spacing on every element, as a reader's own style sheet sets it, or taken off;
 * then, unless `decided` is false (a page whose scripts are off decides nothing), until the page has
 * decided its tables again.
 */
export async function textSpacing(page: Page, on: boolean, { decided = true } = {}) {
  await page.evaluate((on) => {
    const spacing: [string, string][] = [
      ['line-height', '1.5'],
      ['letter-spacing', '0.12em'],
      ['word-spacing', '0.16em'],
    ];
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      const set: [string, string][] = el.tagName === 'P' ? [...spacing, ['margin-bottom', '2em']] : spacing;
      for (const [property, value] of set) {
        if (on) el.style.setProperty(property, value, 'important');
        else el.style.removeProperty(property);
      }
    }
  }, on);
  if (decided) await tablesDecided(page);
}

/**
 * Until the page has decided each table in main as it now is, columns or stacked (StackedTable's
 * data-fit, set before the browser paints the size or the words it decides on), and two frames have
 * passed, so a table it decided again is drawn as decided. A hidden table is decided once shown.
 */
export async function tablesDecided(page: Page) {
  await page.waitForFunction(() =>
    [...document.querySelectorAll<HTMLElement>('main [data-table-room] > table')].every(
      (table) =>
        table.parentElement!.getBoundingClientRect().width === 0 ||
        (table.dataset.fit !== undefined && table.dataset.measure === undefined),
    ),
  );
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(null)))),
  );
}

/**
 * The words of the tables' two data sets. (a) What a team ordinarily writes, at its longest: an
 * 18-letter surname in every name a table shows, patients' and staff's; a 19-letter medicine where
 * a table shows one; clinical words of 12 to 17 letters and an email address in free text; a note in
 * words. (b) One long word wherever a person can type one: a name of one 41-letter word, an alias of
 * one, a staff member's display name typed as an email, a pasted string of 150 characters in free
 * text.
 */
export const LONG = {
  surname: 'Venkatasubramanian',
  /** Set (a)'s display name for a seeded staff member: "Alex Venkatasubramanian (demo)". */
  staff: (given: string) => `${given} Venkatasubramanian (demo)`,
  medicine: 'medroxyprogesterone',
  clinical:
    'Demo: erythematous rash on both forearms, lymphadenopathy, thrombocytopenia suspected; ask at dropin.centre@example.org',
  oneWord: 'Marigoldthistlewoodbriarcliffehaverstocke',
  oneWordAlias: 'Thistlewoodbriarcliffehaverstockemarigold',
  /** Set (b)'s display name, typed as an email: "alex.outreach.desk.northside@example.org". */
  staffEmail: (given: string) => `${given.toLowerCase()}.outreach.desk.northside@example.org`,
  pasted: 'x'.repeat(150),
} as const;

/**
 * Seeded staff under other display names while `check` runs, put back after as it fails or passes:
 * the long word of a name a team gave someone (an 18-letter surname, a name typed as an email) is
 * what its table's column needs. No route renames a person, so this writes the name as the API's
 * own role (playwright.config.ts), as note-types.spec.ts writes an offer.
 */
export async function withStaffNamed(names: Record<string, string>, check: () => Promise<void>) {
  const psql = (sql: string, vars: Record<string, string>) =>
    execFileSync(
      'psql',
      [
        process.env.E2E_API_DATABASE_URL ??
          'postgres://sineobex_api_e2e:e2e-local-only@localhost:5432/sineobex_e2e',
        ...['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1'],
        ...Object.entries(vars).flatMap(([k, v]) => ['-v', `${k}=${v}`]),
      ],
      { input: sql, encoding: 'utf8' },
    ).trim();
  const named = (email: string, name: string) =>
    psql(`update sineobex.users set display_name = :'name' where email = :'email' returning email;`, {
      email,
      name,
    });
  const before = Object.keys(names).map(
    (email) =>
      [email, psql(`select display_name from sineobex.users where email = :'email';`, { email })] as const,
  );
  try {
    for (const [email, name] of Object.entries(names)) expect(named(email, name)).toBe(email);
    await check();
  } finally {
    for (const [email, name] of before) named(email, name);
  }
}

/**
 * The words a table in main draws across two lines although they would fit on one line: in
 * columns, a line of the table, so a word only wider than the table may break, and a table whose
 * columns can't give each word its room must stack instead (a column squeezed to keep the page from
 * scrolling splits nearly every word in it); stacked, a line of the cell itself, its content box,
 * which the row's borders make narrower than the table's. A break after a hyphen or a slash is a
 * line break, not a split word; a stacked table's heading row, kept for screen readers in a box one
 * pixel wide, is not drawn.
 */
export function tableWordsSplit(): string[] {
  const out: string[] = [];
  const range = document.createRange();
  for (const cell of document.querySelectorAll<HTMLElement>('main table th, main table td')) {
    if (cell.closest('thead') && cell.closest('thead')!.getBoundingClientRect().width <= 1) continue;
    const style = getComputedStyle(cell);
    const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    const line =
      style.display === 'table-cell'
        ? cell.closest('table')!.clientWidth - padding
        : cell.getBoundingClientRect().width -
          padding -
          parseFloat(style.borderLeftWidth) -
          parseFloat(style.borderRightWidth);
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement?.closest('.sr-only')) continue;
      for (const m of (node.textContent ?? '').matchAll(/[^\s\-\u2010-\u2014/]+/g)) {
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const rects = [...range.getClientRects()].filter((r) => r.width > 0);
        if (new Set(rects.map((r) => Math.round(r.top))).size < 2) continue;
        if (rects.reduce((width, r) => width + r.width, 0) <= line - 1) out.push(m[0]);
      }
    }
  }
  return out;
}

/**
 * A table's words where its columns have the least room (StackedTable): at 640 px, the narrowest
 * width at which a table may draw columns; at 800 and 1024 px, where a first guess lets a table draw
 * them before the page has measured; at 960 px, where the navigation takes a column and main is
 * narrower than at 800 px; and at 1280 px. At each, plain and with text spacing, no table splits a
 * word that fits a line of it and nothing scrolls sideways. The spacing is taken off and the viewport
 * put back after, as the check fails or passes.
 */
export async function expectTableWords(page: Page, label: string) {
  const before = page.viewportSize();
  try {
    for (const width of [640, 800, 960, 1024, 1280]) {
      for (const spaced of [false, true]) {
        await textSpacing(page, spaced);
        await page.setViewportSize({ width, height: before?.height ?? 800 });
        await tablesDecided(page);
        const at = `${label} at ${width} px${spaced ? ', with text spacing' : ''}`;
        expect(await page.evaluate(tableWordsSplit), `${at}: table words split that fit a line`).toEqual([]);
        await expectReflow(page, at, width);
      }
    }
  } finally {
    await textSpacing(page, false);
    if (before) {
      await page.setViewportSize(before);
      await tablesDecided(page);
    }
  }
}

/**
 * The first table in main, in a box a quarter of a pixel narrower than what its columns need, then as
 * wide as that and a little wider (up to 3 px): it stacks in the first, and draws columns in the
 * others with each word whole. That close to their narrowest, Chromium may draw a column a fraction
 * of a pixel short of its longest word, and gives each column a share of the room to spare by how
 * much it could grow, so a column beside a long note gets almost none: a word that may break there
 * splits ("Possibly" in the duplicates queue with 2 to 3 px to spare, "Older" in Notes not complete
 * with a tenth of a pixel; review RB-2). The need is measured as the page measures it (StackedTable),
 * plain and with text spacing, and the box given its width itself, so no breakpoint of the page's
 * comes into it. The box's width and the spacing are taken off after, as the check fails or passes.
 */
export async function expectRoomToSpare(page: Page, label: string) {
  const roomOf = (spare: number | null) =>
    page.evaluate((spare) => {
      const table = document.querySelector<HTMLElement>('main [data-table-room] > table')!;
      const room = table.parentElement!;
      room.style.removeProperty('width');
      if (!room.style.length) room.removeAttribute('style');
      if (spare === null) return 0;
      table.dataset.measure = '';
      const style = getComputedStyle(table);
      const needed =
        table.getBoundingClientRect().width + parseFloat(style.marginLeft) + parseFloat(style.marginRight);
      delete table.dataset.measure;
      room.style.setProperty('width', `${needed + spare}px`);
      return needed;
    }, spare);
  try {
    for (const spaced of [false, true]) {
      await textSpacing(page, spaced);
      for (const [spare, fit] of [
        [-0.25, 'stacked'],
        [0, 'columns'],
        [0.25, 'columns'],
        [1, 'columns'],
        [2, 'columns'],
        [2.5, 'columns'],
        [3, 'columns'],
      ] as const) {
        const needed = await roomOf(spare);
        await tablesDecided(page);
        const at = `${label} in a room of ${(needed + spare).toFixed(2)} px, its columns needing ${needed.toFixed(2)}${spaced ? ', with text spacing' : ''}`;
        expect(await page.evaluate(tableWordsSplit), `${at}: table words split that fit a line`).toEqual([]);
        await expect(page.locator('main [data-table-room] > table').first(), at).toHaveAttribute(
          'data-fit',
          fit,
        );
      }
    }
  } finally {
    await roomOf(null);
    await textSpacing(page, false);
  }
}

/**
 * The first table in main has the room a plain table in main had: main is centred by auto margins,
 * so it is as wide as its content asks, up to its own widest, and the table's box asks for what the
 * table does. So the table draws columns exactly where what its columns need fits main at its
 * widest, and in columns main is as wide as the table's widest (each cell on one line) asks. A box
 * that asked for nothing (this round's measuring) left main as narrow as its other content: Patients'
 * results in 630 px at 1440 px, where the base drew them in 1102.
 */
export async function expectRoomAsInMain(page: Page, label: string) {
  const m = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    const table = main.querySelector<HTMLElement>('[data-table-room] > table')!;
    const room = table.parentElement!;
    const style = getComputedStyle(main);
    const tracks = getComputedStyle(main.parentElement!).gridTemplateColumns.split(' ');
    const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
    // The room at main's widest: main's grid track or its max-width, whichever is less, less its
    // padding and whatever sits between main's content and the room (a section's own padding).
    const inset = main.getBoundingClientRect().width - padding - room.getBoundingClientRect().width;
    const most =
      Math.min(parseFloat(tracks[tracks.length - 1]!), parseFloat(style.maxWidth)) - padding - inset;
    const fit = table.dataset.fit;
    table.dataset.measure = '';
    const needed = table.getBoundingClientRect().width;
    table.style.setProperty('width', 'max-content');
    const widest = table.getBoundingClientRect().width;
    table.style.removeProperty('width');
    if (!table.style.length) table.removeAttribute('style');
    delete table.dataset.measure;
    return { fit, needed, widest, most, room: room.getBoundingClientRect().width };
  });
  const at = `${label}: columns needing ${m.needed.toFixed(2)} px, ${m.widest.toFixed(2)} at their widest, the room at most ${m.most.toFixed(2)}`;
  // A need within a pixel of main's most is left to expectRoomToSpare.
  if (Math.abs(m.needed - m.most) >= 1) expect(m.fit, at).toBe(m.needed <= m.most ? 'columns' : 'stacked');
  if (m.fit === 'columns')
    expect(m.room, `${at}: the table's room`).toBeGreaterThanOrEqual(Math.min(m.most, m.widest) - 0.5);
}

/**
 * WCAG 1.4.10 under 1.4.12, as the preset pages check it: nothing scrolls sideways at 320 px, nor
 * with text spacing there and at 640 px (1280 px at 200% zoom), and no table splits a word that fits
 * a line of it, there or at the page's own width; with `axe`, then axe in all three themes at 320 px,
 * in place. The spacing is taken off and the viewport put back after, as the check fails or passes.
 */
export async function expectReflowWithSpacing(page: Page, label: string, options: { axe?: boolean } = {}) {
  const before = page.viewportSize();
  try {
    for (const [width, spaced] of [
      [before?.width ?? 1440, false],
      [320, false],
      [320, true],
      [640, true],
    ] as const) {
      await textSpacing(page, spaced);
      await page.setViewportSize({ width, height: before?.height ?? 800 });
      await tablesDecided(page);
      const at = `${label} at ${width} px${spaced ? ', with text spacing' : ''}`;
      expect(await page.evaluate(tableWordsSplit), `${at}: table words split that fit a line`).toEqual([]);
      await expectReflow(page, at, width);
    }
    await textSpacing(page, false);
    if (options.axe) {
      await page.setViewportSize({ width: 320, height: before?.height ?? 800 });
      await tablesDecided(page);
      await expectAccessible(page, `${label} at 320 px`, { inPlace: true });
    }
  } finally {
    await textSpacing(page, false);
    if (before) {
      await page.setViewportSize(before);
      await tablesDecided(page);
    }
  }
}

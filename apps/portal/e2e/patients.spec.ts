import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  expectAccessible,
  expectNothingStored,
  expectReflow,
  expectReflowWithSpacing,
  expectRoomAsInMain,
  expectTableWords,
  LONG,
  signIn,
  tablesDecided,
  watchTraffic,
} from './helpers';
import { newBirthDate, newPatient, newSurname, phoneOf } from './phone-records';

// Phase 3 design 13.7: search, the profile as each role sees it, field reviews and history, against
// the seeded demo team (made-up people, db/seed/demo-patients.ts).
const patient = (n: number) => `5eed0000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DEL = patient(1); // the done-when's patient: street name "Smitty", born 1946
const ROSA = patient(8); // kept when Rosie (9) was merged into her; both records have a card
const ROSIE = patient(9);
const DEE = patient(16); // two problems, one of them sensitive
const KEN = patient(20); // where he is usually found has an open review
const SMOKEY = patient(26); // a street name, and a coded problem beside a sensitive one
const NANA = patient(34); // two allergies

test.describe.configure({ mode: 'serial' });

/** Tab until `name` has focus: the page works from the keyboard alone. */
async function tabTo(page: Page, name: string, limit = 40) {
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(
      () => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '',
    );
    if (focused.replace(/\s+/g, ' ').trim() === name) return;
  }
  throw new Error(`${name} never took focus`);
}

test('a misspelled street name finds the patient, from the keyboard, and nothing typed reaches an address, title or history', async ({
  page,
}) => {
  await signIn(page, 'logistics@example.com');
  const traffic = watchTraffic(page);
  await page.goto('/patients');
  await expect(page).toHaveTitle('Patients · Sineobex');
  // Names and birth dates never enter the browser's form history.
  for (const label of [/^Name, street name or description/, /^Month/, /^Day/, /^Year/])
    await expect(page.getByLabel(label)).toHaveAttribute('autocomplete', 'off');
  await expectAccessible(page, '/patients');

  // Nothing to search by: the error summary takes focus and links to the field.
  await page.getByRole('button', { name: 'Search' }).click();
  // The form's own summary: Next's route announcer is an alert too.
  const summary = page.getByRole('form', { name: 'Search patients' }).getByRole('alert');
  await expect(summary).toBeFocused();
  await expect(summary.getByRole('link')).toHaveText([
    'Type a name, street name or description, or a full date of birth.',
  ]);
  // A year alone never browses the list.
  await page.getByLabel(/^Year/).fill('1946');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(summary).toContainText('Add a name with the birth year');
  await page.getByLabel(/^Year/).fill('');

  await page.getByLabel(/^Name, street name or description/).focus();
  await page.keyboard.type('Smity');
  await page.keyboard.press('Enter');
  const results = page.getByRole('table', { name: 'Search results' });
  const del = results.getByRole('link', { name: 'Open chart: Del, born 1946' });
  await expect(del).toBeVisible();
  await expect(page.getByRole('status')).toContainText(/found/);
  const row = results
    .getByRole('row')
    .filter({ has: page.getByRole('link', { name: 'Open chart: Del, born 1946' }) });
  await expect(row).toContainText('Smitty');
  await expect(row).toContainText('Likely: Street name');
  await expect(page).toHaveURL(/\/patients$/);
  await expectAccessible(page, 'search results', { inPlace: true });
  await expectReflow(page, 'search results');

  // The results take focus, so the first Tab reaches the first chart link.
  await expect(results).toBeFocused();
  await tabTo(page, 'Open chart: Del, born 1946');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/patients/${DEL}$`));
  await expect(page).toHaveTitle('Patient · Sineobex');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Del');

  // Only UUIDs in the address bar; the search text went in the search's POST body and nowhere else.
  for (const address of traffic.addresses) expect(address).toMatch(/\/patients(\/[0-9a-f-]{36})?$/);
  expect(await traffic.carrying('Smity')).toEqual(['POST http://localhost:3100/patients']);
  const state = await page.evaluate(() => JSON.stringify(history.state));
  for (const phi of ['Smity', 'Smitty', 'Delbert', 'Del,']) expect(state).not.toContain(phi);
  await expectNothingStored(page, 'search');
});

test('Billing/Data sees the chart read-only: street names, allergies and coded problems, nothing sensitive', async ({
  page,
}) => {
  await signIn(page, 'billing@example.com');
  await page.goto(`/patients/${SMOKEY}`);
  const main = page.getByRole('main');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Smokey');
  await expect(main.getByRole('region', { name: 'Street names' })).toContainText('Smoke');
  const problems = main.getByRole('region', { name: 'Problems' });
  await expect(problems).toContainText('Immersion foot, right foot, initial encounter');
  await expect(problems).toContainText('T69.021A');
  // Hidden, not counted (design 4.3).
  await expect(main).not.toContainText('Alcohol dependence');
  await expect(main).not.toContainText('F10.20');
  await expect(main).not.toContainText('Sensitive');
  // Nothing to change: no correction, no card link or new card, no review decision.
  await expect(main.getByRole('link', { name: 'Correct identity' })).toHaveCount(0);
  await expect(main.getByRole('button', { name: /link|card|decision/i })).toHaveCount(0);
  await expect(main.getByRole('form')).toHaveCount(0);

  await page.goto(`/patients/${NANA}`);
  const allergies = page.getByRole('table', { name: 'Allergies on the chart' });
  await expect(allergies.getByRole('rowheader')).toHaveText(['sulfa', 'codeine']);
  await expect(allergies).toContainText('Demo: nausea');
  await expectAccessible(page, 'profile, Billing/Data');
});

test('a Program Admin sees every problem with its history, and the profile works in every theme and at 320 px', async ({
  page,
}) => {
  await signIn(page, 'admin@example.com');
  await page.goto(`/patients/${DEE}`);
  const problems = page.getByRole('region', { name: 'Problems' });
  await expect(problems.getByRole('heading', { level: 3 })).toHaveText([
    'Opioid dependence, uncomplicated',
    'Essential (primary) hypertension',
  ]);
  await expect(problems).toContainText('Sensitive');
  // The status history is a disclosure, opened from the keyboard.
  const disclosure = problems.getByText('Status history and notes for Essential (primary) hypertension');
  await disclosure.focus();
  await page.keyboard.press('Enter');
  await expect(problems.locator('details[open]')).toContainText('Ongoing');
  await expect(page.getByRole('link', { name: 'Correct identity' })).toBeVisible();
  // The chart's card links never reach the browser; Show link asks for them (id-card.spec.ts).
  expect(await page.content()).not.toContain('/c#');
  await expectAccessible(page, 'profile, Program Admin');
  await expectReflow(page, 'profile');
  await expectNothingStored(page, 'profile');
});

test('a field review decided from the queue by keyboard, and the history shows the old and the new value', async ({
  page,
}) => {
  // A phone that didn't see Ken's current spot records another: the chart keeps its own.
  const spot = `Demo: e2e spot ${randomUUID().slice(0, 8)}`;
  const phone = await phoneOf('admin@example.com');
  await phone.send({
    entity: 'patient',
    recordId: KEN,
    op: 'set',
    field: 'usualArea',
    value: spot,
    minutesAgo: 0,
  });

  await signIn(page, 'logistics@example.com');
  await page.goto('/team/reviews');
  await expect(page).toHaveTitle('Reviews · Sineobex');
  const choice = `Use “${spot}”`;
  const form = page.getByRole('form').filter({ has: page.getByRole('radio', { name: choice }) });
  await expect(form).toHaveCount(1);
  await expect(form).toContainText('Recorded by');
  // The queue names whose chart each review is on (review finding W1).
  const section = page.getByRole('region').filter({ has: form });
  await expect(section.getByRole('heading', { level: 2 })).toContainText('Usually found, Ken');
  await expect(section.getByRole('link', { name: /^Open the chart of Ken/ })).toHaveCount(1);
  await expectAccessible(page, '/team/reviews');

  // No choice: nothing changes, and the error summary takes focus.
  await form.getByRole('button', { name: 'Record decision' }).click();
  await expect(form.getByRole('alert')).toBeFocused();
  await expectAccessible(page, 'review without a choice', { inPlace: true });

  await form.getByRole('radio', { name: choice }).focus();
  await page.keyboard.press('Space');
  await form.getByRole('button', { name: 'Record decision' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/team\/reviews\?decided=alternate$/);
  await expect(page.getByRole('status')).toContainText('The chart now shows the value you chose');

  await page.goto(`/patients/${KEN}`);
  await expect(page.getByRole('region', { name: 'Details' })).toContainText(spot);
  await page
    .getByRole('region', { name: 'Details' })
    .getByRole('link', { name: 'History of Usually found' })
    .click();
  await expect(page).toHaveURL(new RegExp(`/patients/${KEN}/history\\?field=usualArea$`));
  await expect(page).toHaveTitle('History · Sineobex');
  const decided = page.getByRole('row').filter({ hasText: 'Review decision' }).filter({ hasText: spot });
  await expect(decided).toHaveCount(1);
  await expect(decided.getByRole('rowheader')).toHaveText('Usually found');
  // The old value is the one the chart held before, never the one chosen.
  const cells = decided.getByRole('cell');
  await expect(cells.nth(0)).not.toHaveText(spot);
  await expect(cells.nth(0)).toHaveText(/^Demo: /);
  await expect(cells.nth(1)).toHaveText(spot);
  // Recorded by the person who saw the value, approved by the reviewer.
  await expect(cells.nth(2)).toContainText('Alex Rivera (demo)');
  await expect(cells.nth(2)).toContainText('Approved by Sam Okafor (demo)');
  await expectAccessible(page, 'history');
  await expectReflow(page, 'history');
});

test('a merged record’s address opens the chart it was merged into, with the banner and both ID cards', async ({
  page,
}) => {
  await signIn(page, 'logistics@example.com');
  const traffic = watchTraffic(page);
  await page.goto(`/patients/${ROSIE}`);
  await expect(page).toHaveTitle('Patient · Sineobex');
  await expect(
    page.getByText('The record you opened was merged into this chart on Sep 27, 2026.'),
  ).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Rosa');
  await expect(page.getByRole('link', { name: 'History', exact: true })).toHaveAttribute(
    'href',
    `/patients/${ROSA}/history`,
  );
  // Each record's card keeps opening the kept chart until a new card is made (D39).
  const panel = page.getByRole('region', { name: 'ID card' });
  await expect(panel).toContainText('2 cards open this chart');
  await expect(panel.getByRole('listitem')).toHaveText([
    'Card made Sep 20, 2026, for a record merged into this chart',
    'Card made Sep 3, 2026',
  ]);
  await expectAccessible(page, 'merged chart');
  await panel.getByRole('button', { name: 'Show links' }).click();
  await expect(panel.locator('code')).toHaveText([
    /\/c#DemoCardToken000000009$/,
    /\/c#DemoCardToken000000008$/,
  ]);
  for (const token of ['DemoCardToken000000009', 'DemoCardToken000000008'])
    expect(await traffic.carrying(token)).toEqual([]);
});

/**
 * Two patients the search finds by a family name of this run's (their legal names'), holding the
 * tables' two data sets (helpers.ts, LONG): (a) names with an 18-letter surname, clinical words and
 * an email address in what they look like and where they are found, an alias in words; (b) a name
 * of one 41-letter word and an alias of one, a pasted string of 150 characters in a description and
 * a place. The names they go by end in a fixed wide surname, so the columns are as wide every run
 * (review A's RA-2: with a random one, the case passed or failed by the surname drawn).
 */
async function longResults(set: 'a' | 'b') {
  const family = newSurname();
  const phone = await phoneOf('admin@example.com');
  const juniper = newPatient(
    set === 'a'
      ? {
          preferredName: `Juniper ${LONG.surname} Mmwwmm`,
          legalName: { given: 'Juniper Rosalind', family },
          birth: { precision: 'day', date: newBirthDate() },
          visualDescriptor:
            'Demo: tall, erythematous patches on both hands, a green army jacket with a torn sleeve',
          usualArea: 'Demo: the made-up drop-in centre on Elm, ask at dropin.centre@example.org',
        }
      : {
          preferredName: LONG.oneWord,
          legalName: { given: 'Juniper', family },
          birth: { precision: 'day', date: newBirthDate() },
          visualDescriptor: `Demo: short, a grey beard, ${LONG.pasted}`,
          usualArea: `Demo: near ${LONG.pasted}`,
        },
    30,
  );
  const smitty = newPatient(
    {
      preferredName: set === 'a' ? `Smitty ${LONG.surname} Mmwwmm` : 'Smitty Mmwwmm',
      legalName: { given: 'Smitty', family },
      birth: { precision: 'year', year: 1961 },
      visualDescriptor: 'Demo: short, a grey beard and a made-up cart of cans',
      usualArea: 'Demo: under the made-up Fifth Street overpass near the old rail yard, most evenings',
    },
    29,
  );
  await phone.send(juniper, smitty, {
    entity: 'patient_alias',
    recordId: randomUUID(),
    op: 'create',
    value: { patientId: juniper.recordId, alias: set === 'a' ? 'Junebug the Gardener' : LONG.oneWordAlias },
    minutesAgo: 28,
  });
  return {
    family,
    rows: [
      { id: juniper.recordId, name: set === 'a' ? `Juniper ${LONG.surname} Mmwwmm` : LONG.oneWord },
      { id: smitty.recordId, name: set === 'a' ? `Smitty ${LONG.surname} Mmwwmm` : 'Smitty Mmwwmm' },
    ],
  };
}

/**
 * The search by this run's family name, and the two charts' rows in its results, found by their
 * links: on a database that earlier runs filled, a family name like this one finds their charts too,
 * by the same names.
 */
async function searchFor(page: Page, family: string, rows: { id: string; name: string }[]) {
  await signIn(page, 'admin@example.com');
  await page.goto('/patients');
  await page.getByLabel(/^Name, street name or description/).fill(family);
  await page.getByRole('button', { name: 'Search' }).click();
  const results = page.getByRole('table', { name: 'Search results' });
  for (const { id, name } of rows)
    await expect(results.locator(`a[href="/patients/${id}"]`)).toHaveAccessibleName(
      new RegExp(`^Open chart: ${name}`),
    );
  return results;
}

// Phase 5's second verification (VR6): beside long names, descriptions and places, the results split
// their short words mid-word ("Smit|ty", "Like|ly:") up to 1280 px with text spacing.
test('the results keep their short words whole beside long names, descriptions and places, in columns and stacked', async ({
  page,
}) => {
  const { family, rows } = await longResults('a');
  const results = await searchFor(page, family, rows);
  await expect(results).toContainText('dropin.centre@example.org');
  await expectTableWords(page, 'search results');
  await expectReflowWithSpacing(page, 'search results', { axe: true });
  await expectNothingStored(page, 'search results');
});

// This round's measuring: the results' box asked main for nothing (contain: inline-size), so main
// shrank to the search form and drew the results in 630 px at 1440 px, where the base drew them in
// 1102. Read as the table is drawn, the room would keep a stacked table stacked after a narrow window.
test('the results have the room a table in main had, on a wide window and after a narrow one', async ({
  page,
}) => {
  const { family, rows } = await longResults('a');
  await searchFor(page, family, rows);
  await tablesDecided(page);
  await expectRoomAsInMain(page, 'search results at 1440 px');
  for (const width of [640, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await tablesDecided(page);
    await expectRoomAsInMain(page, `search results at ${width} px${width === 640 ? '' : ', after 640 px'}`);
  }
});

test('the results break only a word longer than its line: a one-word name and alias, pasted words', async ({
  page,
}) => {
  const { family, rows } = await longResults('b');
  const results = await searchFor(page, family, rows);
  await expect(results).toContainText(LONG.oneWordAlias);
  await expectTableWords(page, 'search results, one long word');
  await expectReflowWithSpacing(page, 'search results, one long word', { axe: true });
});

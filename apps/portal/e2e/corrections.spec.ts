import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  expectAccessible,
  expectNothingStored,
  expectReflow,
  expectReflowWithSpacing,
  expectTableWords,
  LONG,
  MFA_CODE,
  signIn,
  withStaffNamed,
} from './helpers';
import { newBirthDate, newPatient, newSurname, phoneOf } from './phone-records';

// Phase 3 design 11.6 and 13.7: an admin corrects a legal name or date of birth, behind a fresh
// sign-in, with a reason; a patient's request can be declined. Benny is a made-up seeded patient.
const BENNY = '5eed0000-0000-4000-8000-000000000036';

test.describe.configure({ mode: 'serial' });

/** Through the profile's Correct identity link: the authenticator code first, then the form. */
async function openCorrections(page: Page) {
  await page.goto(`/patients/${BENNY}`);
  await page.getByRole('link', { name: 'Correct identity' }).click();
  await expect(page).toHaveURL(/\/reauth\?next=/);
  await expect(page).toHaveTitle('Confirm it’s you · Sineobex');
  await page.getByLabel('6-digit code').fill(MFA_CODE);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(new RegExp(`/patients/${BENNY}/correct$`));
  await expect(page).toHaveTitle('Correct identity · Sineobex');
}

test('a date of birth is corrected behind the sign-in check, read back in words, and needs a reason', async ({
  page,
}) => {
  await signIn(page, 'admin@example.com');
  await openCorrections(page);
  for (const label of [/^Given name/, /^Family name/, /^Date of birth or age/])
    await expect(page.getByLabel(label)).toHaveAttribute('autocomplete', 'off');
  await expectAccessible(page, '/correct');
  await expectReflow(page, '/correct');

  // A different day each run, so the correction always changes the chart.
  const day = 1 + Math.floor(Math.random() * 27);
  const form = page.getByRole('form', { name: 'Correct the date of birth' });
  await form.getByLabel(/^Date of birth or age/).fill(`2/${day}/1961`);
  await form.getByRole('button', { name: 'Check the date' }).click();
  const summary = form.getByRole('alert');
  await expect(summary).toBeFocused();
  await expect(summary.getByRole('link')).toHaveText([
    'Choose why the change is made.',
    'Give a reason of at least 3 characters.',
  ]);
  await expectAccessible(page, 'correction without a reason', { inPlace: true });

  await form.getByRole('radio', { name: 'Correcting a mistake on the chart' }).check();
  await form.getByLabel(/^Reason/).fill('Demo: checked against the made-up shelter intake form');
  await form.getByRole('button', { name: 'Check the date' }).click();
  // The read-back is its own step, under its own heading, before anything is saved.
  await expect(form.getByRole('heading', { name: 'Check the date of birth' })).toBeFocused();
  await expect(form).toContainText(new RegExp(`February ${day}, 1961 · age \\d+`));
  await expectAccessible(page, 'date read back', { inPlace: true });
  await form.getByRole('button', { name: 'Save' }).click();

  await expect(page).toHaveURL(new RegExp(`/patients/${BENNY}\\?corrected=birth$`));
  // The ID card panel has a status region of its own.
  await expect(page.getByRole('status').filter({ hasText: 'Date of birth corrected' })).toBeVisible();
  await expect(page.getByRole('main')).toContainText(`Born February ${day}, 1961`);
  await page.goto(`/patients/${BENNY}/history?field=birth`);
  const row = page.getByRole('row').filter({ hasText: 'Admin correction' }).first();
  await expect(row.getByRole('cell').nth(1)).toContainText(`February ${day}, 1961`);
  await expect(row.getByRole('cell').nth(2)).toHaveText('Alex Rivera (demo)');
  await expectNothingStored(page, 'corrections');
});

test('a patient’s request to change the legal name, declined: recorded with a reason, the chart unchanged', async ({
  page,
}) => {
  await signIn(page, 'admin@example.com');
  await openCorrections(page);
  const form = page.getByRole('form', { name: 'Correct the legal name' });
  await form.getByLabel(/^Given name/).fill('Benjamín');
  await form.getByRole('radio', { name: 'The patient asked, and the request is declined' }).check();
  await form.getByLabel(/^Reason/).fill('Demo: the made-up ID card shows the recorded spelling');
  await form.getByRole('button', { name: 'Save' }).click();
  await expect(page).toHaveURL(new RegExp(`/patients/${BENNY}\\?corrected=declined$`));
  await expect(
    page.getByRole('status').filter({ hasText: 'The declined request is recorded' }),
  ).toBeVisible();
  await expect(page.getByRole('main')).toContainText('Legal name: Benjamin Ross');
});

test('without patients.correct_identity there is no way to a correction', async ({ page }) => {
  await signIn(page, 'logistics@example.com');
  await page.goto(`/patients/${BENNY}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Benny');
  await expect(page.getByRole('link', { name: 'Correct identity' })).toHaveCount(0);
  await page.goto(`/patients/${BENNY}/correct`);
  await expect(page).toHaveURL(/\/home\?denied=1$/);
});

/**
 * A chart whose history holds the tables' two data sets (helpers.ts, LONG), made on admin's phone:
 * (a) names with an 18-letter surname, clinical words and an email address in what they look like
 * and where they are found; (b) a name of one 41-letter word, an alias of one, a pasted string of 150
 * characters where they are found. Phase 5's second verification (VR6) found a chart's history
 * splitting its short words ("Regis|tered", "Usual|ly") beside long values up to 1024 px.
 */
async function longHistory(set: 'a' | 'b') {
  const phone = await phoneOf('admin@example.com');
  const family = newSurname();
  const chart = newPatient(
    {
      preferredName: `Hazel ${family}`,
      legalName: { given: set === 'a' ? `Hazel ${LONG.surname}` : 'Hazel Wilhelmina', family },
      birth: { precision: 'day', date: newBirthDate() },
      visualDescriptor: 'Demo: short, a grey beard and a blue backpack covered in made-up patches',
      usualArea: 'Demo: the made-up library porch on rainy days, and the bus shelter on Elm otherwise',
    },
    30,
  );
  const change = (field: string, value: unknown, baseVersion: number, minutesAgo: number) => ({
    entity: 'patient',
    recordId: chart.recordId,
    op: 'set' as const,
    field,
    value,
    baseVersion,
    minutesAgo,
  });
  await phone.send(
    chart,
    ...(set === 'a'
      ? [
          change('preferredName', `Hazel ${LONG.surname} ${family}`, 1, 20),
          change(
            'usualArea',
            'Demo: the made-up drop-in centre on Elm, ask at dropin.centre@example.org',
            2,
            19,
          ),
          change(
            'visualDescriptor',
            'Demo: erythematous patches on both hands, lymphadenopathy, a blue backpack',
            3,
            18,
          ),
        ]
      : [
          change('preferredName', LONG.oneWord, 1, 20),
          change('usualArea', `Demo: near the made-up overpass, ${LONG.pasted}`, 2, 19),
          {
            entity: 'patient_alias',
            recordId: randomUUID(),
            op: 'create' as const,
            value: { patientId: chart.recordId, alias: LONG.oneWordAlias },
            minutesAgo: 18,
          },
        ]),
  );
  return chart.recordId;
}

// Phase 5's second verification (VR6): beside long old and new values, a chart's history split its
// short words mid-word ("Regis|tered", "Usual|ly") up to 1024 px with text spacing.
test('a chart’s history keeps its short words whole beside long old and new values, in columns and stacked', async ({
  page,
}) => {
  const id = await longHistory('a');
  await withStaffNamed({ 'admin@example.com': LONG.staff('Alex') }, async () => {
    await signIn(page, 'admin@example.com');
    await page.goto(`/patients/${id}/history`);
    const table = page.getByRole('table', { name: /^Changes to this chart, newest first/ });
    await expect(table).toContainText('dropin.centre@example.org');
    await expect(table).toContainText(LONG.staff('Alex'));
    await expectTableWords(page, '/patients/[id]/history');
    await expectReflowWithSpacing(page, '/patients/[id]/history', { axe: true });
    await expectNothingStored(page, '/patients/[id]/history');
  });
});

test('a chart’s history breaks only a word longer than its line: a one-word name, an email for a name, a pasted place', async ({
  page,
}) => {
  const id = await longHistory('b');
  await withStaffNamed({ 'admin@example.com': LONG.staffEmail('Alex') }, async () => {
    await signIn(page, 'admin@example.com');
    await page.goto(`/patients/${id}/history`);
    const table = page.getByRole('table', { name: /^Changes to this chart, newest first/ });
    await expect(table).toContainText(LONG.oneWord);
    await expect(table).toContainText(LONG.staffEmail('Alex'));
    await expect(table).toContainText('Demo: near the made-up overpass, xxx');
    await expectTableWords(page, '/patients/[id]/history, one long word');
    await expectReflowWithSpacing(page, '/patients/[id]/history, one long word', { axe: true });
  });
});

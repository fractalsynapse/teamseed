import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { signIn } from './sign-in.ts';

test('a member follows progress into the current measure and its strategy edition', async ({ page }) => {
  await signIn(page, '/work/progress');
  await expect(page.getByRole('heading', { name: 'Progress', exact: true })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Measures', exact: true }).click();
  await page.getByRole('link', { name: 'Application review time' }).click();
  await expect(page.getByRole('heading', { name: 'Application review time', exact: true })).toBeVisible();
  await expect(page.getByText('15 business days', { exact: true }).first()).toBeVisible();
  await page.getByRole('link', { name: 'Strategy progress' }).click();
  await expect(page.getByRole('heading', { name: 'Commitments in force' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Application review time' })).toBeVisible();
});

test('an exact observation opens in context and can be cited in a new proposal', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'The desktop run creates a proposal using the exact evidence.');
  const measureId = 'measure_supplier_review_duration';
  const observationId = 'obs_supplier_review_duration_sample';
  const citation = `teamseed://measures/${measureId}/observations/${observationId}`;
  await signIn(page, `/work/progress/measures/${measureId}?observationId=${observationId}`);
  const evidence = page.getByRole('article', { name: 'Cited observation' });
  await expect(evidence).toBeFocused();
  await expect(evidence.getByText('15 business days', { exact: false })).toBeVisible();
  await evidence.getByRole('link', { name: 'Use in revision' }).click();
  await expect(page.getByRole('textbox', { name: 'Proposal rationale' })).toHaveValue(new RegExp(citation));
  await page.getByRole('button', { name: 'Review proposal' }).click();
  const link = page.getByRole('link', { name: citation, exact: true });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.getByRole('article', { name: 'Cited observation' })).toBeFocused();
});

test('a registered measure can receive its first target through a strategy draft', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'The desktop run registers a test measure and saves a strategy draft.');
  const strategy = '/work/knowledge/doc_supplier_onboarding';
  await signIn(page, `${strategy}/progress`, 'operator');
  await page.getByText('Register a measure', { exact: true }).click();
  const title = `Application confirmation time ${randomUUID().slice(0, 8)}`;
  await page.getByRole('textbox', { name: 'Measure name' }).fill(title);
  await page.getByRole('textbox', { name: 'Unit' }).fill('hours');
  await page.getByRole('button', { name: 'Register measure' }).click();
  const row = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: title }) });
  await expect(row).toContainText('Target pending');
  await page.goto(`${strategy}/revise`);
  await page.getByText(`Set draft target for ${title}`, { exact: true }).click();
  await page.getByRole('textbox', { name: 'Proposed target in hours' }).fill('2');
  await page.getByRole('button', { name: 'Apply to draft' }).click();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/versions\/ver_/);
  const versionId = new URL(page.url()).pathname.split('/').at(-1);
  const saved = await page.request.get(`/api/v1/documents/doc_supplier_onboarding/versions/${versionId}`);
  expect(saved.ok()).toBe(true);
  const draft = await saved.json();
  expect(draft.measureTargets).toContainEqual(expect.objectContaining({ target: '2' }));
});

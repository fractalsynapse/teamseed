import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { signIn as openAsEmployee } from './sign-in.ts';

test('an employee resumes an exact book after signing in', async ({ page }) => {
  const exact = '/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3';
  await openAsEmployee(page, exact);
  await expect(page.getByRole('heading', { level: 1, name: 'Supplier onboarding' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Onboarding commitment' })).toBeVisible();
  await expect(page.getByText(/Review complete supplier applications within 15 business days/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Improve supplier participation' })).toHaveAttribute('href', /versions\/ver_improve_supplier_participation_1$/);
  await page.setViewportSize({ width: 390, height: 844 });
  const targets = page.getByRole('region', { name: 'Measure targets' });
  await expect(targets.getByText('≤ 15 business days')).toBeVisible();
  await expect(targets.getByRole('link', { name: 'Application review time' }))
    .toHaveAttribute('href', '/work/progress/measures/measure_supplier_review_duration');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.goto('/work/knowledge/doc_supplier_onboarding');
  await expect(targets.getByRole('link', { name: 'Application review time' })).toBeVisible();
});

test('an employee filters a large shelf and follows the parent goal inside a card', async ({ page }) => {
  await openAsEmployee(page, '/work/knowledge');
  await expect(page.getByRole('heading', { name: 'Knowledge', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Goals', exact: true })).toBeVisible();
  await page.getByLabel('Document type').selectOption('strategy');
  await page.getByLabel('Goal', { exact: true }).selectOption('doc_improve_supplier_participation');
  await page.getByRole('button', { name: 'Find documents' }).click();
  const card = page.getByRole('article').filter({ has: page.locator('a[href="/work/knowledge/doc_supplier_onboarding"]') });
  await expect(card.getByRole('link', { name: 'Improve supplier participation', exact: true })).toBeVisible();
  await expect(page.getByText('Success criterion', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Next page' })).toBeVisible();
  await card.getByRole('link', { name: 'Improve supplier participation', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Success criterion' })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel('Goal', { exact: true })).toHaveValue('doc_improve_supplier_participation');
});

test('the Knowledge shelf keeps its team scope through sign-in and a new search', async ({ page }) => {
  const filtered = '/work/knowledge?teamId=team_operations&q=supplier';
  await openAsEmployee(page, filtered);
  const scopes = page.getByRole('combobox', { name: 'Scope' });
  await expect(scopes).toHaveValue('team_operations');
  await expect(page.getByRole('searchbox', { name: 'Find a document' })).toHaveValue('supplier');
  await page.getByRole('searchbox', { name: 'Find a document' }).fill('handoff');
  await page.getByRole('button', { name: 'Find documents' }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get('teamId') === 'team_operations' && url.searchParams.get('q') === 'handoff');
  await expect(page.getByRole('link', { name: 'Supplier review handoff' })).toBeVisible();
  await scopes.selectOption('team_supplier_operations');
  await page.getByRole('button', { name: 'Find documents' }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get('teamId') === 'team_supplier_operations' && !url.searchParams.has('cursor'));
  await expect(page.getByRole('link', { name: 'Supplier review handoff' })).toHaveCount(0);
});

test('section editing keeps a revised target in step with the wording and comparison', async ({ page }) => {
  const strategy = '/work/knowledge/doc_supplier_onboarding';
  await openAsEmployee(page, `${strategy}/revise`);
  await page.getByRole('combobox', { name: /Section to edit/ }).selectOption('1');
  await page.getByRole('button', { name: 'Edit Application review time target, 15 business days' }).click();
  const target = page.getByRole('region', { name: 'Change draft target' });
  await target.getByLabel('Proposed target in business days').fill('10');
  await target.getByRole('button', { name: 'Apply to draft' }).click();
  await expect(page.getByRole('textbox', { name: 'Section text', exact: true })).toHaveText(/10 business days/);
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/versions\/ver_/);
  await expect(page.getByText(/Strategy · Version \d+ · Draft/)).toBeVisible();
  const exactDraft = page.url();
  await page.getByRole('link', { name: 'Resume draft' }).click();
  await expect(page).toHaveURL(/\/revise\?draftVersionId=ver_/);
  await page.reload();
  await page.getByRole('combobox', { name: /Section to edit/ }).selectOption('1');
  await expect(page.getByRole('textbox', { name: 'Section text', exact: true })).toHaveText(/10 business days/);
  await page.goto(exactDraft);
  await page.getByRole('link', { name: 'Changes', exact: true }).click();
  await expect(page.getByText('1 section affected · 1 changed · 0 added · 0 removed · 0 moved')).toBeVisible();
  const governingData = page.locator('dl[aria-label="Changes to governing data"]');
  await expect(governingData.getByRole('link', { name: 'Application review time' })).toBeVisible();
  await expect(governingData.getByText('≤ 15 business days → ≤ 10 business days')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Export', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Onboarding commitment' })).toBeVisible();
  await expect(page.locator('ins').filter({ hasText: '10' })).toBeVisible();
  await expect(page.locator('del').filter({ hasText: '15' })).toBeVisible();
  await page.getByRole('link', { name: 'Full document', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Record handling' })).toBeVisible();
  await page.getByRole('link', { name: 'Versions', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Version history' })).toBeVisible();
  const governing = page.getByRole('link', { name: 'Version 3', exact: true });
  const more = page.getByRole('link', { name: 'More versions', exact: true });
  while (!await governing.count() && await more.count()) {
    const next = await more.getAttribute('href');
    await more.click();
    await expect(page).toHaveURL((url) => `${url.pathname}${url.search}` === next);
  }
  await governing.click();
  await expect(page.getByText(/Review complete supplier applications within 15 business days/)).toBeVisible();
});

test('a new goal saves its criterion and exact objective with the first draft', async ({ page, isMobile }) => {
  await openAsEmployee(page, '/work/knowledge/new');
  const title = `Acceptance goal ${Date.now()}`;
  await page.getByRole('combobox', { name: /Document type/ }).selectOption('goal');
  await page.getByLabel('Title', { exact: true }).fill(title);
  await page.getByRole('combobox', { name: /Objective/ }).selectOption('doc_supplier_participation');
  await page.getByLabel('Success criterion').fill('Applicants receive a named point of contact.');
  await page.getByLabel('Section heading').fill('Commitment');
  await page.getByLabel('Section text').fill('Publish an account of assistance for qualified suppliers.');
  await page.getByLabel('Summary', { exact: true }).fill('Create the goal and its criterion.');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Success criterion' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Supplier participation', exact: true })).toHaveAttribute('href', /versions\/ver_supplier_participation_1$/);
  const exact = new URL(page.url()).pathname;
  if (isMobile) await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'Home', exact: true }).click();
  const row = page.getByRole('region', { name: 'Your drafts' }).getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: title, exact: true }) });
  const draft = row.getByRole('link', { name: 'Resume draft', exact: true });
  await expect(draft).toHaveAttribute('href', exact);
  await draft.click();
  await expect(page).toHaveURL((url) => url.pathname === exact);
});

test('the workspace Export opens and downloads an approved snapshot', async ({ page }) => {
  await openAsEmployee(page, '/work/knowledge');
  await page.getByRole('link', { name: 'Export', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Export knowledge' })).toBeVisible();
  await page.getByRole('button', { name: 'Prepare export' }).click();
  await expect(page).toHaveURL(/\?export=pack_/);
  const savedUrl = page.url();
  await expect(page.getByRole('heading', { name: 'Included editions' })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download Markdown', exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^fractalsynapse-knowledge-.*\.md$/);
  expect(await readFile((await file.path())!, 'utf8')).toContain('15 business days');
  await expect(page.getByRole('heading', { name: 'Markdown download requested' })).toBeVisible();
  const retry = page.getByRole('link', { name: 'Retry download', exact: true });
  await expect(retry).toHaveAttribute('href', /\/knowledge-exports\/pack_.*\/file$/);
  await expect(page.getByRole('heading', { name: 'Snapshot ready' })).toBeVisible();
  const [retried] = await Promise.all([page.waitForEvent('download'), retry.click()]);
  expect(await readFile((await retried.path())!)).toEqual(await readFile((await file.path())!));
  await page.goto(savedUrl);
  await expect(page.getByRole('link', { name: 'Download Markdown', exact: true })).toBeVisible();
  const unavailable = await page.goto('/work/knowledge?export=pack_unavailable_fixture');
  expect(unavailable?.status()).toBe(404);
  await expect(page.getByRole('region', { name: 'This snapshot is unavailable' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Download Markdown', exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Create a new snapshot' }).click();
  await expect(page.getByRole('button', { name: 'Prepare export' })).toBeVisible();
  await page.getByRole('radio', { name: 'Selected documents' }).check();
  const search = page.getByRole('searchbox', { name: 'Find approved documents' });
  await search.fill('Supplier onboarding');
  await search.press('Enter');
  const supplierOnboarding = page.getByRole('checkbox', { name: 'Supplier onboarding', exact: true })
    .or(page.getByRole('checkbox', { name: 'Supplier onboarding doc_supplier_onboarding', exact: true }));
  await supplierOnboarding.check();
  await search.fill('Fractal Synapse bylaws');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(supplierOnboarding).toHaveCount(0);
  await expect(page.getByText('1 selected', { exact: true })).toBeVisible();
  await page.getByRole('checkbox', { name: 'Fractal Synapse bylaws', exact: true }).check();
  await expect(page.getByText('2 selected', { exact: true })).toBeVisible();
});

test('an employee submits the first edition with an exact governing book link in one flow', async ({ page }) => {
  await openAsEmployee(page, '/work/knowledge/new');
  const title = `Supplier support ${randomUUID().slice(0, 8)}`;
  await page.getByLabel('Document type').selectOption('guide');
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Section heading').fill('Assistance with applications');
  await page.getByLabel('Section text').fill('Contact the review team for help submitting records.');
  await page.getByLabel('Summary', { exact: true }).fill('How suppliers get support.');
  await page.getByLabel('Why are you proposing this?').fill('Give suppliers a clear point of contact.');
  await page.getByRole('button', { name: 'Add related record' }).click();
  await page.getByRole('button', { name: 'Related document: Choose a document' }).click();
  await page.getByRole('searchbox', { name: 'Search related document options' }).fill('Supplier onboarding');
  await page.getByRole('button', { name: 'Supplier onboarding', exact: true })
    .or(page.getByRole('button', { name: 'Supplier onboarding doc_supplier_onboarding', exact: true })).click();
  const governanceLink = '/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3';
  await expect(page.getByRole('region', { name: 'Related records' }).getByRole('link', { name: 'Supplier onboarding · v3', exact: true }))
    .toHaveAttribute('href', governanceLink);
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByRole('heading', { name: 'Review proposal' })).toBeVisible();
  await expect(page.getByText(title, { exact: false })).toBeVisible();
  await expect(page.getByText('Give suppliers a clear point of contact.', { exact: false })).toBeVisible();
  await expect(page.getByText('In review', { exact: true })).toBeVisible();
  const proposalId = new URL(page.url()).pathname.split('/').at(-2);
  const proposal = await (await page.request.get(`/api/v1/proposals/${proposalId}`)).json();
  const candidate = proposal.comparison.candidateVersion;
  expect(candidate.links).toContainEqual(expect.objectContaining({ relation: 'governed_by', path: governanceLink }));
  await page.goto(candidate.path);
  await expect(page.getByRole('region', { name: 'Related governance documents' }).getByRole('link', { name: 'Supplier onboarding' }))
    .toHaveAttribute('href', governanceLink);
});

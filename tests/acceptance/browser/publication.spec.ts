import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { devices, expect, test } from '@playwright/test';
import { signIn } from './sign-in.ts';

test('the operator reviews the same exact edition a visitor reads and withdraws it with a reason', async ({ page, browser, baseURL }, info) => {
  const fixture = info.project.name === 'mobile' ? {
    document: 'doc_fractal_synapse_bylaws', version: 'ver_fractal_synapse_bylaws_1',
    title: 'Fractal Synapse bylaws', exactSection: 'Membership', slug: 'browser-cooperative-bylaws', number: 1,
  } : {
    document: 'doc_supplier_onboarding', version: 'ver_supplier_onboarding_3',
    title: 'Supplier onboarding', exactSection: 'Onboarding commitment', slug: 'browser-supplier-onboarding', number: 3,
  };
  const privatePath = `/work/knowledge/${fixture.document}/versions/${fixture.version}`;
  await signIn(page, privatePath, 'operator');
  await page.getByRole('link', { name: 'Preview public edition' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Publications' })).toBeVisible();
  await page.getByLabel('Public address').fill(fixture.slug);
  await expect(page.getByRole('complementary').getByText(`/record/${fixture.slug}/versions/${fixture.version}`, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Create preview' }).click();
  await expect(page).toHaveURL(/\/work\/admin\/publications\/previews\/preview_/);
  const reviewed = page.getByRole('region', { name: 'What visitors will read' });
  await expect(reviewed.getByRole('heading', { name: fixture.title })).toBeVisible();
  const editionLabel = `Edition ${fixture.number}`;
  await expect(reviewed.getByText(editionLabel, { exact: true })).toBeVisible();
  await expect(page.getByText('Exact edition link', { exact: true }).locator('..')).toContainText(`/record/${fixture.slug}/versions/${fixture.version}`);
  const text = await reviewed.getByRole('article').innerText();
  const previewPath = new URL(page.url()).pathname;

  const anonymous = await browser.newContext({ ...devices[info.project.name === 'mobile' ? 'Pixel 7' : 'Desktop Chrome'], baseURL });
  try {
    const visitor = await anonymous.newPage();
    const publicPath = `/record/${fixture.slug}`;
    const exactPath = `${publicPath}/versions/${fixture.version}`;
    expect((await anonymous.request.get(previewPath, { maxRedirects: 0 })).status()).toBe(302);
    expect((await visitor.goto(publicPath))?.status()).toBe(404);
    await page.getByRole('button', { name: 'Publish edition', exact: true }).click();
    const confirmation = page.getByRole('region', { name: 'Publication confirmed' });
    await expect(confirmation.getByRole('status').filter({ hasText: `${editionLabel} published` })).toBeVisible();
    await page.reload();
    await expect(confirmation.getByRole('status').filter({ hasText: `${editionLabel} published` })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Ready to publish' })).toHaveCount(0);
    await expect(reviewed.getByRole('article')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Open public edition' })).toHaveAttribute('href', exactPath);
    const open = await visitor.goto(exactPath);
    expect(open?.status()).toBe(200);
    expect(open?.headers()['cache-control']).toBe('no-store');
    await expect(visitor.getByRole('heading', { level: 1, name: fixture.title })).toBeVisible();
    await expect(visitor.getByText(`Current publication · ${editionLabel}`, { exact: true })).toBeVisible();
    await expect(visitor.getByRole('region', { name: 'Cite this edition' })).toContainText(`${editionLabel}. Published`);
    await expect(visitor.getByRole('article')).toHaveText(text.replace(/\s+/g, ' ').trim());
    await visitor.goto(publicPath);
    await expect(visitor.getByText(`Current publication · ${editionLabel}`, { exact: true })).toBeVisible();
    await visitor.goto(`/record?q=${encodeURIComponent(fixture.title)}`);
    await expect(visitor.getByRole('link', { name: `Read edition ${fixture.number} of ${fixture.title}` })).toHaveAttribute('href', exactPath);
    await visitor.goto(exactPath);
    const contents = visitor.getByRole('navigation', { name: 'Contents' });
    if (!await contents.isVisible()) await visitor.locator('summary').filter({ hasText: /^Contents$/ }).click();
    await contents.getByRole('link', { name: fixture.exactSection, exact: true }).click();
    await expect(visitor).toHaveURL(new RegExp(`#${fixture.exactSection.toLowerCase().replaceAll(' ', '-')}$`));

    await page.getByRole('link', { name: '← Publications', exact: true }).click();
    await expect(page.getByRole('link', { name: 'New preview' })).toHaveCount(0);
    const title = `${fixture.title} · ${editionLabel}`;
    await expect(page.getByRole('link', { name: title, exact: true })).toHaveAttribute('href', exactPath);
    await page.getByRole('link', { name: '← Administration', exact: true }).click();
    await page.getByRole('link', { name: 'Manage publication records' }).click();
    const edition = page.getByRole('listitem').filter({ hasText: fixture.title });
    await edition.getByRole('link', { name: 'Manage record' }).click();
    await expect(page.getByRole('region', { name: 'Publication records' })).toBeVisible();
    await edition.getByRole('link', { name: 'Review withdrawal' }).click();
    await expect(page.getByRole('region', { name: 'Effect on access' })).toContainText('Becomes unavailable until another edition is published');
    await page.getByRole('link', { name: 'Keep edition published' }).click();
    await expect(edition.getByRole('link', { name: title, exact: true })).toHaveAttribute('href', exactPath);
    await edition.getByRole('link', { name: 'Review withdrawal' }).click();
    await page.getByLabel('Reason recorded for withdrawal').fill('Testing the exact visitor withdrawal path.');
    await page.getByRole('button', { name: 'Withdraw public edition' }).click();
    await expect(page.getByRole('status')).toContainText(`Public edition ${fixture.number} withdrawn`);
    await expect(page.getByRole('status')).toContainText('The book’s current public address is unavailable.');
    await expect(page.getByRole('link', { name: `Open official edition v${fixture.number}` })).toHaveAttribute('href', privatePath);
    const history = page.getByRole('region', { name: 'Publication records' });
    await expect(history.getByRole('heading', { level: 3, name: title, exact: true })).toBeVisible();
    await expect(edition.getByRole('link', { name: title, exact: true })).toHaveCount(0);
    await expect(edition.getByText('Withdrawn', { exact: true })).toBeVisible();
    await page.reload();
    await expect(edition.locator('time')).toHaveAttribute('datetime', /T.*Z$/);
    await expect(edition.locator('time')).toHaveText(/UTC$/);
    await expect(page.getByRole('status').locator('time')).toHaveText(await edition.locator('time').innerText());
    for (const path of [exactPath, publicPath]) expect((await visitor.goto(path))?.status()).toBe(404);
    await visitor.goto(`/record?q=${encodeURIComponent(fixture.title)}`);
    await expect(visitor.getByRole('status')).toHaveText('No public documents match this search.');
    await page.goto(privatePath);
    await expect(page.getByRole('heading', { level: 1, name: fixture.title })).toBeVisible();
    await page.getByRole('link', { name: 'Preview public edition' }).click();
    await page.getByLabel('Public address').fill(fixture.slug);
    await page.getByRole('button', { name: 'Create preview' }).click();
    await expect(page.getByRole('region', { name: 'Publication is waiting' })).toContainText('This exact edition already has a publication record.');
    await expect(page.getByRole('button', { name: 'Publish edition', exact: true })).toHaveCount(0);
  } finally {
    await anonymous.close();
  }
});

test('a conflicting publication returns to review with its exact source and reviewed address', async ({ page, isMobile }) => {
  test.skip(isMobile, 'This live conflict uses one publication fixture and is verified at both viewport widths.');
  const source = '/work/knowledge/doc_self_hosted_deployment/versions/ver_self_hosted_deployment_1';
  const slug = `conflict-deployment-${randomUUID().slice(0, 8)}`;
  await signIn(page, source, 'operator');
  await page.getByRole('link', { name: 'Preview public edition' }).click();
  await page.getByLabel('Public address').fill(slug);
  await page.getByRole('button', { name: 'Create preview' }).click();
  await expect(page.getByRole('region', { name: 'What visitors will read' })).toBeVisible();
  await page.route('**/api/v1/publication-previews/*/publish', async (route) => {
    await route.continue({ postData: JSON.stringify({ digest: `sha256:${'0'.repeat(64)}` }) });
  }, { times: 1 });
  const conflict = page.waitForResponse((response) => response.url().endsWith('/publish') && response.status() === 409);
  await page.getByRole('button', { name: 'Publish edition', exact: true }).click();
  expect((await (await conflict).json()).details).toEqual({ publicationReviewReason: 'review_required' });
  const review = page.getByRole('region', { name: 'Preview source' });
  await expect(review.getByRole('link', { name: 'Guide teams through self-hosted deployment · Edition 1' })).toHaveAttribute('href', source);
  await expect(review).toContainText(`/record/${slug}/versions/ver_self_hosted_deployment_1`);
  await expect(page.getByRole('region', { name: 'What visitors will read' })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole('link', { name: 'Create fresh preview' }).click();
  await expect(page.getByLabel('Public address')).toHaveValue(slug);
  await page.getByRole('button', { name: 'Create preview' }).click();
  await expect(page.getByRole('heading', { name: 'Fresh preview ready' })).toBeVisible();
});

test('an expired preview recovers the exact source and slug without exposing its visitor text', async ({ page }, info) => {
  const project = process.env.TEAMSEED_AUDIT_PROJECT;
  test.skip(!project, 'The single-stack runner supplies a disposable publication database.');
  expect(project).toMatch(/^teamseed-audit-\d+$/);
  const privatePath = '/work/knowledge/doc_self_hosted_deployment/versions/ver_self_hosted_deployment_1';
  const slug = `expired-deployment-${randomUUID().slice(0, 8)}`;
  await signIn(page, privatePath, 'operator');
  await page.getByRole('link', { name: 'Preview public edition' }).click();
  await page.getByLabel('Public address').fill(slug);
  await page.getByRole('button', { name: 'Create preview' }).click();
  await expect(page.getByRole('region', { name: 'What visitors will read' })).toBeVisible();
  const previewId = new URL(page.url()).pathname.split('/').at(-1)!;
  expect(previewId).toMatch(/^preview_[a-f0-9-]+$/);
  const expiredAt = '2026-11-30T12:00:00.000Z';
  execFileSync('docker', ['compose', '-p', project!, 'exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'teamseed',
    '-v', 'ON_ERROR_STOP=1', '-c', `UPDATE publication_previews
      SET expires_at = '${expiredAt}', preview = jsonb_set(preview, '{expiresAt}', to_jsonb('${expiredAt}'::text))
      WHERE id = '${previewId}'`], { timeout: 10_000 });
  const read = await page.request.get(`/api/v1/publication-previews/${previewId}`);
  expect(read.status()).toBe(410);
  expect(read.headers()['cache-control']).toBe('private, no-store');
  const recovery = await read.json();
  expect(Object.keys(recovery).sort()).toEqual(['id', 'source', 'title', 'editionNumber', 'slug', 'editionPath', 'expiresAt', 'sourceDetails'].sort());
  expect(recovery).toMatchObject({ id: previewId, slug, expiresAt: expiredAt, sourceDetails: { path: privatePath } });
  expect((await page.reload())?.status()).toBe(410);
  await expect(page.getByRole('heading', { name: 'This preview expired' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'What visitors will read' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Preview source' })).toContainText(recovery.editionPath);
  await page.screenshot({ path: info.outputPath('expired-preview.png'), fullPage: true });
  await page.getByRole('link', { name: 'Create fresh preview' }).click();
  await expect(page.getByLabel('Public address')).toHaveValue(slug);
  await page.getByRole('button', { name: 'Create preview' }).click();
  await expect(page.getByRole('heading', { name: 'Fresh preview ready' })).toBeVisible();
  expect(page.url()).not.toContain(previewId);
});

test('a visitor filters a large shelf and follows its in-card goal to the criterion and strategy books', async ({ page, browser, baseURL, isMobile }) => {
  test.skip(isMobile, 'The dedicated large public fixture is published by one browser session.');
  await signIn(page, '/work/account', 'operator');
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  const headers = () => ({ 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf });
  async function fixture(documentId: string, versionId: string, slug: string) {
    const existing = await page.request.get(`/api/v1/public/records/${slug}`);
    if (existing.ok()) {
      expect((await existing.json()).versionId).toBe(versionId);
      return;
    }
    const candidate = await page.request.post('/api/v1/publication-previews', { headers: headers(), data: { slug, source: { kind: 'document', documentId, versionId } } });
    expect(candidate.status()).toBe(201);
    const preview = await candidate.json();
    expect(preview.canPublish).toBe(true);
    const published = await page.request.post(`/api/v1/publication-previews/${preview.id}/publish`, { headers: headers(), data: { digest: preview.digest } });
    expect(published.status()).toBe(201);
  }
  await fixture('doc_supplier_participation', 'ver_supplier_participation_1', 'browser-supplier-participation');
  await fixture('doc_improve_supplier_participation', 'ver_improve_supplier_participation_1', 'browser-supplier-goal');
  // Serialize confirmation for each edition because sibling publication can change a reviewed visitor projection.
  for (let index = 1; index <= 32; index++) {
    const suffix = String(index).padStart(2, '0');
    await fixture(`doc_supplier_strategy_${suffix}`, `ver_supplier_strategy_${suffix}_1`, `browser-supplier-strategy-${suffix}`);
  }

  const anonymous = await browser.newContext({ baseURL, ...devices['Pixel 7'] });
  try {
    const visitor = await anonymous.newPage();
    await visitor.goto('/record');
    await visitor.getByRole('combobox', { name: 'Shelf', exact: true }).selectOption('strategy');
    await visitor.getByRole('combobox', { name: 'Objective', exact: true }).selectOption('browser-supplier-participation');
    await visitor.getByRole('combobox', { name: 'Goal', exact: true }).selectOption('browser-supplier-goal');
    await visitor.getByRole('button', { name: 'Search', exact: true }).click();
    const shelf = visitor.getByRole('region', { name: 'Strategies', exact: true });
    await expect(shelf.getByRole('article')).toHaveCount(30);
    const first = shelf.getByRole('article').first();
    await expect(first.getByRole('link', { name: 'Improve supplier participation' })).toBeVisible();
    await expect(first.getByText('Applicants receive a timely review', { exact: false })).toHaveCount(0);
    await visitor.getByRole('link', { name: 'Next page' }).click();
    await expect(shelf.getByRole('article')).toHaveCount(2);
    await expect(shelf.getByRole('heading', { name: 'Supplier strategy 32' })).toBeVisible();
    await shelf.getByRole('article').first().getByRole('link', { name: 'Improve supplier participation' }).click();
    await expect(visitor.getByRole('heading', { level: 1, name: 'Improve supplier participation' })).toBeVisible();
    await expect(visitor.getByText('Applicants receive a timely review and know who to contact during onboarding.')).toBeVisible();
    const relationships = visitor.getByRole('region', { name: 'Related governance documents' });
    await expect(relationships.getByRole('link', { name: 'Supplier participation', exact: true })).toHaveAttribute('href', '/record/browser-supplier-participation');
    await expect(relationships.getByRole('link', { name: 'Supplier strategy 32', exact: true })).toBeVisible();
    await visitor.goBack();
    await expect(visitor).toHaveURL(/goalSlug=browser-supplier-goal.*cursor=/);
    await expect(shelf.getByRole('article')).toHaveCount(2);
  } finally {
    await anonymous.close();
  }
});

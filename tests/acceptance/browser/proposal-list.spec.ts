import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { signIn } from './sign-in.ts';

test('the proposals list pages within the selected document and stage', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The seeded list pagination is verified on desktop.');
  await signIn(page, '/work/account');
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  async function create(operation: string, data: object, params = {}) {
    const response = await page.request.post(expandPath(apiEndpoint(operation), params), {
      data, headers: { 'X-CSRF-Token': csrf, 'Idempotency-Key': randomUUID() },
    });
    expect(response.status()).toBe(201);
    return response.json();
  }
  const book = await create('createDocument', { type: 'guide', title: 'Proposal list fixture' });
  const edition = await create('createDocumentVersion', {
    baseVersionId: null, title: 'Proposal list fixture', summary: 'Page the proposal list.', bodyMarkdown: 'Example guide.', links: [],
  }, { documentId: book.id });
  for (let index = 1; index <= 18; index += 1) {
    await create('createProposal', { documentId: book.id, baseVersionId: null, candidateVersionId: edition.id,
      title: `Supplier guide option ${index}`, rationale: `Consider guide option ${index}.` });
  }
  await page.goto(`/work/governance/proposals?state=draft&documentId=${book.id}`);
  await expect(page.getByRole('link', { name: /^Supplier guide option/ })).toHaveCount(8);
  await expect(page.getByRole('link', { name: 'Supplier guide option 18', exact: true })).toBeVisible();
  const pager = page.getByRole('navigation', { name: 'Proposal pages' });
  await expect(pager.getByText('Page 1', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Next page' }).click();
  await expect(pager.getByText('Page 2', { exact: true })).toBeVisible();
  const secondPage = page.url();
  await expect(page.getByRole('link', { name: 'Supplier guide option 10', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Next page' }).click();
  await expect(pager.getByText('Page 3', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Supplier guide option/ })).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Supplier guide option 1', exact: true })).toBeVisible();
  await expect(page.getByLabel('Stage')).toHaveValue('draft');
  await page.getByRole('link', { name: 'Previous page' }).click();
  await expect(page).toHaveURL(secondPage);
  await expect(pager.getByText('Page 2', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Previous page' }).click();
  await expect(page.getByRole('link', { name: /^Supplier guide option/ })).toHaveCount(8);
});

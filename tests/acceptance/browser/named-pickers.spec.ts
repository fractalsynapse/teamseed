import { expect, test } from '@playwright/test';
import { signIn } from './sign-in.ts';

test('governance document filters restore the selected title by exact ID', async ({ page }) => {
  const documentId = 'doc_supplier_onboarding';
  await signIn(page, `/work/governance/proposals?documentId=${documentId}`, 'operator');
  for (const collection of ['proposals', 'decisions']) {
    await page.goto(`/work/governance/${collection}?documentId=${documentId}`);
    await expect(page.getByRole('button', { name: 'Document: Supplier onboarding', exact: true })).toBeVisible();
    const result = await page.request.get(`/api/v1/${collection}/document-options?documentId=${documentId}`);
    expect(await result.json()).toEqual({ items: [{ id: documentId, title: 'Supplier onboarding' }], nextCursor: null });
    await page.getByRole('button', { name: 'Document: Supplier onboarding', exact: true }).click();
    await page.getByRole('button', { name: 'All documents', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/work/governance/${collection}$`));
  }
});

test('operators can search for people by name and an active representative is excluded', async ({ page }) => {
  await signIn(page, '/work/admin/authority', 'operator');
  await page.getByRole('link', { name: 'Add grant', exact: true }).click();
  await page.getByRole('button', { name: 'Participant: Choose a person' }).click();
  await page.getByRole('searchbox', { name: 'Search participant options' }).fill('Morgan');
  await page.getByRole('button', { name: 'Morgan Author', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Participant: Morgan Author' })).toBeVisible();
  const endpoint = '/api/v1/admin/memberships/mem_fixture_supplier/representative-options';
  const excluded = await page.request.get(`${endpoint}?participantId=supplier-delegate`);
  expect(excluded.status()).toBe(404);
  await page.goto('/work/admin/memberships/mem_fixture_supplier');
  const representation = page.getByRole('link', { name: 'Review representation', exact: true });
  if (await representation.isVisible()) await representation.click();
  await page.getByRole('link', { name: 'Add representative', exact: true }).click();
  await page.getByRole('button', { name: 'Verified participant: Choose a person' }).click();
  await page.getByRole('searchbox', { name: 'Search verified participant options' }).fill('Sam Supplier');
  await expect(page.getByText('No matching options.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Authorize representative', exact: true })).toBeDisabled();
});

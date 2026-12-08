import { expect, type Locator, type Page } from '@playwright/test';

export async function restrictArgument(
  page: Page,
  reader: Locator,
  endpoint: string,
  input: { visibility: 'restricted'; reason: string },
) {
  const manage = reader.locator('header').getByRole('button', { name: 'Manage visibility', exact: true });
  await expect(manage).toBeVisible();
  await manage.click();
  const reason = reader.getByLabel('Reason recorded in Audit');
  await expect(reason).toBeFocused();
  await reader.getByRole('button', { name: 'Keep visible' }).click();
  await expect(manage).toBeFocused();
  await manage.click();
  await reason.fill(input.reason);

  const responsePromise = page.waitForResponse((response) =>
    new URL(response.url()).pathname === endpoint && response.request().method() === 'POST');
  await reader.getByRole('button', { name: 'Restrict visibility', exact: true }).click();
  const response = await responsePromise;
  expect(response.status()).toBe(200);
  expect(response.request().postDataJSON()).toEqual(input);
  const receipt = await response.json();
  await expect(reader.getByRole('status').filter({ hasText: 'Restricted visibility' })).toBeVisible();
  await expect(reader.locator('.moderation-recorded time')).toHaveAttribute('datetime', receipt.recordedAt);
  const headers = await response.request().allHeaders();
  return { 'Idempotency-Key': headers['idempotency-key'], 'X-CSRF-Token': headers['x-csrf-token'] };
}

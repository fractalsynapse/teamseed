import { expect, type Page } from '@playwright/test';

const credentials = {
  employee: { provider: 'Fractal Synapse', username: 'employee-author', password: 'local-employee-fixture' },
  customer: { provider: 'Platfolio', username: 'customer-delegate', password: 'local-platfolio-fixture' },
  supplier: { provider: 'Platfolio', username: 'supplier-delegate', password: 'local-platfolio-fixture' },
};

export async function signIn(page: Page, path: string, account: keyof typeof credentials = 'employee') {
  const credential = credentials[account];
  await page.goto(path);
  await page.getByRole('link', { name: `Continue with ${credential.provider}`, exact: true }).click();
  await page.getByLabel('Username or email').fill(credential.username);
  await page.getByLabel('Password', { exact: true }).fill(credential.password);
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL((url) => `${url.pathname}${url.search}` === path);
}

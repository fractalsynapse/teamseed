import { expect, type Page } from '@playwright/test';

export const credentials = {
  employee: { provider: 'Fractal Synapse', username: 'employee-author', password: 'local-employee-fixture' },
  customer: { provider: 'Platfolio', username: 'customer-delegate', password: 'local-platfolio-fixture' },
  supplier: { provider: 'Platfolio', username: 'supplier-delegate', password: 'local-platfolio-fixture' },
  observer: { provider: 'Platfolio', username: 'platfolio-observer', password: 'local-platfolio-fixture' },
  operator: { provider: 'Fractal Synapse', username: 'governance-operator', password: 'local-operator-fixture' },
  investor: { provider: 'Fractal Synapse', username: 'investor-delegate', password: 'local-investor-fixture' },
  applicant: { provider: 'Fractal Synapse', username: 'investor-applicant', password: 'local-applicant-fixture' },
};

export async function submitProvider(page: Page, account: keyof typeof credentials) {
  await expect(page.getByLabel('Username or email')).toBeVisible();
  await page.getByLabel('Username or email').fill(credentials[account].username);
  await submitProviderPassword(page, account);
}

export async function submitProviderPassword(page: Page, account: keyof typeof credentials) {
  await page.getByLabel('Password', { exact: true }).fill(credentials[account].password);
  await page.getByRole('button', { name: 'Sign In' }).click();
}

export async function signIn(page: Page, path: string, account: keyof typeof credentials = 'employee') {
  await page.goto(path);
  const choice = credentials[account].provider === 'Platfolio' ? /^Continue with Platfolio$/ : /^Use your (Teamseed|cooperative) account$/;
  await page.getByRole('link', { name: choice }).click();
  await submitProvider(page, account);
  const target = new URL(path, 'https://teamseed.example.invalid');
  await expect(page).toHaveURL((url) => `${url.pathname}${url.search}` === `${target.pathname}${target.search}`);
}

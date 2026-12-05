import { expect, test } from '@playwright/test';

test('a visitor can discover Platfolio and cite an exact public objective', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Build on technology you can own.' })).toBeVisible();
  await expect(page.getByText('Teamseed', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Visit Platfolio' })).toHaveAttribute('href', 'https://platfolio.dev/');
  await expect(page.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/fractalsynapse/platfolio');
  await expect(page.getByRole('heading', { name: 'How the cooperative evolves' })).toBeVisible();
  await page.getByRole('link', { name: 'Learn more about individual ownership' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Individual ownership' })).toBeVisible();
  await page.getByRole('link', { name: 'Read exact edition' }).click();
  await expect(page).toHaveURL(/\/record\/individual-ownership\/versions\/ver_individual_ownership_1$/);
});

test('project, cooperative, membership, and participation paths serve different visitor needs', async ({ page }) => {
  await page.goto('/what-we-do');
  await expect(page.getByRole('heading', { name: 'What we do', level: 1 })).toBeVisible();
  await expect(page.getByText('Teamseed', { exact: true })).toBeVisible();
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Cooperative', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'How members make decisions' })).toBeVisible();
  await expect(page.getByText('2023', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Explore membership' }).click();
  await expect(page.getByRole('heading', { name: 'Membership', level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Get involved' }).click();
  await expect(page.getByRole('main').getByRole('article').first().getByRole('heading')).toHaveText('Use our software');
});

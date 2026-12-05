import { expect, test } from '@playwright/test';

test('an employee resumes an exact book after signing in', async ({ page }) => {
  const exact = '/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3';
  await page.goto(exact);
  await page.getByLabel('Username or email').fill('employee-author');
  await page.getByLabel('Password', { exact: true }).fill('local-employee-fixture');
  await page.getByRole('button', { name: 'Sign In' }).click();
  await expect(page).toHaveURL(new RegExp(`${exact}$`));
  await expect(page.getByRole('heading', { level: 1, name: 'Supplier onboarding' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Onboarding commitment' })).toBeVisible();
  await expect(page.getByText(/15 business days/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Improve supplier participation' })).toHaveAttribute('href', /versions\/ver_improve_supplier_participation_1$/);
});

import { expect } from '@playwright/test';

export async function openPublicExport(page) {
  await page.getByRole('button', { name: 'Export knowledge', exact: true }).click();
  return expectAllExportShelves(page);
}

export async function expectAllExportShelves(page) {
  const panel = page.getByRole('region', { name: 'Export knowledge' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('checkbox')).toHaveCount(5);
  for (const checkbox of await panel.getByRole('checkbox').all()) await expect(checkbox).toBeChecked();
  return panel;
}

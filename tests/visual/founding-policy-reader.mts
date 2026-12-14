import { expect, type Page } from '@playwright/test';
import type { FoundingReceipt } from '../../packages/founding/src/model.ts';
import type { BookEdition } from '../../packages/knowledge/src/projection.ts';
import { recordedEditionApiPath } from '../acceptance/founding-receipt.mts';
import { isFoundingPolicyReference, readCatalog } from './catalog.mts';
import { capturePolicyReader } from './policy-reader-captures.mts';
import { evaluatePage, writeReport } from './report.mts';

export async function verifyFoundingPolicyReader(page: Page, receipt: FoundingReceipt) {
  const origin = new URL(page.url()).origin;
  const response = await page.request.get(origin + recordedEditionApiPath(receipt.policy));
  expect(response.ok()).toBe(true);
  const edition = await response.json() as BookEdition;
  const rules = edition.votingRules!;
  expect(rules.aggregation.method).toBe('chamber_consent');
  const names = edition.votingChamberLabels!.map(({ name }) => name);
  expect(names).toEqual(['Employees', 'Customers', 'Suppliers', 'Investors']);

  const entry = (await readCatalog()).find(({ id }) => id === 'document-version')!;
  const screens = entry.screens.filter(isFoundingPolicyReference);
  const references = 'docs/mockups/work/knowledge/founding-voting-policy/';
  const rows = [];
  const capture = (state: 'consent' | 'details', width: number) => capturePolicyReader(page,
    references + state + (width === 390 ? '-mobile.png' : '-desktop.png'), state,
    'founding administrator', 'retained Fractal Synapse Draft 4');
  for (const [width, height] of [[1440, 868], [390, 854]]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin + receipt.policy.path);
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { name: 'Voting policy', exact: true })).toBeVisible();
    await expect(main.getByRole('heading', { name: 'Ordinary decisions', exact: true })).toBeVisible();
    await expect(main.getByText('Every required chamber must approve.', { exact: true })).toBeVisible();
    const chambers = main.getByRole('region', { name: 'Chambers', exact: true });
    await expect(chambers.getByRole('listitem')).toHaveCount(names.length);
    for (const name of names) {
      const row = chambers.locator('summary').filter({ has: page.getByText(name, { exact: true }) });
      await expect(row).toContainText('Consent required');
    }
    await expect(main.getByRole('link', { name: 'Version history', exact: true })).toHaveAttribute('href',
      `/work/knowledge/${edition.documentId}?tab=versions`);
    await expect(main.getByRole('button', { name: 'Copy citation', exact: true })).toBeVisible();
    await expect(chambers.locator('details[open]')).toHaveCount(0);
    rows.push(await capture('consent', width));

    const employee = chambers.locator('summary').filter({ has: page.getByText('Employees', { exact: true }) });
    await employee.press('Enter');
    await expect(employee).toBeFocused();
    await expect(chambers.locator('details[open]')).toHaveCount(1);
    await expect(chambers.locator('details[open]').getByText('Voting power', { exact: true })).toBeVisible();
    const full = main.locator('summary').filter({ has: page.getByText('Full document', { exact: true }) });
    await full.click();
    await expect(main.getByRole('heading', { name: 'Decision rule', exact: true })).toBeVisible();
    const amendment = main.locator('summary').filter({ has: page.getByText('Bylaw amendments', { exact: true }) });
    await amendment.click();
    await expect(main.getByText(/During caretaker, a chamber becomes required/)).toBeVisible();
    await expect(chambers.locator('details[open]')).toHaveCount(1);
    await expect(main).not.toContainText(/\bch[_ -][0-9a-f]{8}[- ][0-9a-f]{4}/i);
    await page.mouse.move(0, 0);
    await amendment.blur();
    await page.evaluate(() => window.scrollTo(0, 0));
    rows.push(await capture('details', width));
  }

  const report = evaluatePage({ ...entry, screens }, rows, true, []);
  await writeReport([report]);
  expect(report.closes, 'All four founding voting-policy references must match exactly').toBe(true);
}

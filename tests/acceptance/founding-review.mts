import assert from 'node:assert/strict';
import { expect, type Page } from '@playwright/test';

export async function saveFoundingEvidence(page: Page) {
  const asOf = '2026-12-10';
  await page.getByLabel('Ratified on', { exact: true }).fill(asOf);
  await page.getByLabel('Approval reference', { exact: true }).fill('Fixture minutes, item 4');
  await page.getByLabel('Approved on', { exact: true }).fill(asOf);
  await page.getByLabel('Configuration approval reference', { exact: true }).fill('Fixture minutes, item 5');
  const saved = page.waitForResponse(response => response.url().endsWith('/installation/setup/draft') &&
    response.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Save approval evidence', exact: true }).click();
  assert.equal((await saved).status(), 200);
}

export async function resolveFoundingNotes(page: Page, sectionId: string) {
  const reviewUrl = page.url();
  const originalViewport = page.viewportSize();
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 868 });
    await page.goto(reviewUrl);
    await expect(page.getByRole('button', { name: 'Record founding setup', exact: true })).toBeDisabled();
    await expect(page.getByText('Resolve the flagged wording in Founding bylaws', { exact: false })).toBeVisible();
    await page.getByRole('link', { name: 'Resolve drafting notes', exact: true }).click();
    assert.equal(new URL(page.url()).hash, '#' + sectionId);
    await expect(page.locator('.editor-panel')).toContainText('Review these notes');
  }
  if (originalViewport) await page.setViewportSize(originalViewport);
  await page.reload();
  await expect(page.locator('.editor-panel')).toContainText('Move any governing wording');
  page.once('dialog', dialog => dialog.accept());
  await page.getByRole('button', { name: 'Remove section', exact: true }).click();
  await page.getByRole('button', { name: 'Save and continue', exact: true }).click();
  await expect(page).toHaveURL(/\/setup\?step=chambers$/);
}

export async function recordFoundingThroughReview(page: Page) {
  const confirm = page.getByRole('checkbox', { name: 'I confirm this exact founding setup.', exact: true });
  const record = page.getByRole('button', { name: 'Record founding setup', exact: true });
  await expect(record).toBeDisabled();
  assert.equal((await confirm.boundingBox())?.width, 16);
  await confirm.check();
  await expect(record).toBeEnabled();
  const completed = page.waitForResponse(response => response.url().endsWith('/installation/setup/complete'));
  await record.click();
  const response = await completed;
  assert.equal(response.status(), 200);
  return response;
}

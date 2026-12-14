import { expect, type Page } from '@playwright/test';
import type { FoundingReceipt } from '../../packages/founding/src/model.ts';
import type { Snapshot } from '../../packages/founding/src/draft-model.ts';
import type { RecordedEdition } from '../../packages/founding/src/redesign-model.ts';
import type { BookEdition } from '../../packages/knowledge/src/projection.ts';
import { renderBookMarkdown } from '../../packages/knowledge/src/reader-markdown.ts';

export const recordedEditionApiPath = ({ documentId, versionId }: RecordedEdition) =>
  `/api/v1/documents/${encodeURIComponent(documentId)}/versions/${encodeURIComponent(versionId)}`;

export async function readRecordedCards(page: Page, receipt: FoundingReceipt) {
  const inputs = receipt.recordedInputs!;
  const origin = new URL(page.url()).origin;
  const read = async (edition: RecordedEdition) => {
    const reply = await page.request.get(origin + recordedEditionApiPath(edition));
    expect(reply.ok()).toBe(true);
    return await reply.json() as BookEdition;
  };
  const [purpose, ...objectives] = await Promise.all([read(inputs.purpose), ...inputs.objectives.map(({ edition }) => read(edition))]);
  return { purpose, objectives };
}

export async function verifyRecordedCards(page: Page, receipt: FoundingReceipt, cards: Awaited<ReturnType<typeof readRecordedCards>>) {
  const inputs = receipt.recordedInputs!;
  const purpose = page.locator('.purpose-card');
  const objectives = page.locator('.objectives-card');
  await expect(purpose.getByRole('heading', { name: 'Purpose', exact: true })).toBeVisible();
  const markdown = purpose.locator('.purpose-markdown');
  await expect(markdown).toBeVisible();
  expect(await markdown.innerHTML()).toBe(renderBookMarkdown(cards.purpose.bodyMarkdown, 'founding-purpose-').html);
  await expect(purpose.getByRole('link', { name: 'Read purpose', exact: true })).toHaveCount(0);
  await expect(objectives.getByRole('heading', { name: 'Objectives', exact: true })).toBeVisible();
  const links = objectives.getByRole('link');
  await expect(links).toHaveText(cards.objectives.map(edition => edition.title));
  for (const [index, { edition }] of inputs.objectives.entries()) {
    await expect(links.nth(index)).toHaveAttribute('href', edition.path);
  }
}

export async function verifyFoundingReceipt(page: Page, receipt: FoundingReceipt, snapshot: Snapshot) {
  const origin = new URL(page.url()).origin;
  const width = page.viewportSize()!;
  const rows = page.locator('.chambers');
  const open = rows.locator(':scope > .chamber[open]');
  const inputs = receipt.recordedInputs!;
  const linked = inputs.chambers.filter(chamber => chamber.sections.length);
  const [first, second] = linked;
  expect(linked.length).toBeGreaterThanOrEqual(2);
  const firstRow = rows.locator(':scope > .chamber').filter({ has: page.getByText(first.name, { exact: true }) });
  const secondRow = rows.locator(':scope > .chamber').filter({ has: page.getByText(second.name, { exact: true }) });
  const firstToggle = firstRow.locator(':scope > summary');
  const bylawLink = first.sections[0];
  const clause = snapshot.document.sections.find(section => section.id === bylawLink.sectionId)!;
  const cards = await readRecordedCards(page, receipt);
  await verifyRecordedCards(page, receipt, cards);

  for (const viewport of [{ width: 1440, height: 868 }, { width: 390, height: 854 }]) {
    await page.setViewportSize(viewport);
    await page.goto('about:blank');
    await page.goto(origin + '/setup');
    await expect(page.getByRole('heading', { name: 'Founding receipt' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Manage people & memberships' })).toHaveAttribute('href', '/work/admin/memberships');
    await expect(page.getByRole('link', { name: 'Read bylaws', exact: true })).toHaveAttribute('href', receipt.bylaws.path);
    await expect(page.getByRole('link', { name: 'Read exact configuration' })).toHaveAttribute('href', inputs.configurationPath);
    await verifyRecordedCards(page, receipt, cards);
    await expect(open).toHaveCount(0);
    await expect(firstToggle).toContainText(`Show ${first.sections.length} linked`);

    await firstToggle.focus();
    await firstToggle.press('Enter');
    await expect(firstToggle).toBeFocused();
    await expect(open).toHaveCount(1);
    await secondRow.locator(':scope > summary').click();
    await expect(open).toHaveCount(2);
    const link = firstRow.getByRole('link', { name: clause.title ?? clause.label, exact: false });
    const article = firstRow.locator('details.article').filter({ has: page.locator(`a[href="${bylawLink.path}"]`) });
    const firstArticle = article.locator('summary');
    await expect(firstArticle).toBeVisible();
    await expect(firstRow.locator('details.article[open]')).toHaveCount(0);
    await expect(link).not.toBeVisible();
    await firstArticle.focus();
    await firstArticle.press('Enter');
    await expect(firstArticle).toBeFocused();
    await expect(link).toHaveAttribute('href', bylawLink.path);
    await link.scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    await link.click();
    await expect(page).toHaveURL(new URL(bylawLink.path, origin).href);
    await expect.poll(() => page.evaluate(() => Boolean(document.getElementById(decodeURIComponent(location.hash.slice(1)))))).toBe(true);
    await page.goBack();
    await expect(open).toHaveCount(2);
    await expect(article).toHaveAttribute('open', '');
    await expect(link).toBeVisible();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(before);
    await firstToggle.click();
    await expect(open).toHaveCount(1);
    await expect(secondRow).toHaveAttribute('open', '');

    const approval = page.locator('.governing-record').first().locator('summary');
    await expect(page.getByText(receipt.bylaws.ratificationReference, { exact: true }).first()).not.toBeVisible();
    await approval.click();
    await expect(page.getByText(receipt.bylaws.ratificationReference, { exact: true }).first()).toBeVisible();
    await approval.click();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  }
  await page.setViewportSize(width);
}

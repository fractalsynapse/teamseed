import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { captureXml } from '../visual/knowledge-xml-gate.mts';
import { withReferenceTime } from '../visual/reference-time.mts';
import { pinTemplateAddress, pinVisualSnapshot, riverbendTemplate, templateSnapshot } from './template-visual-fixture.mts';
import { capturePublicCurrent, captureWithdrawnPublicCurrent, pinnedPublicCurrent } from './public-current-visual.mts';
import { browserOperation, read } from './founding-governance.mts';

export const templateReference = '2026-12-13T15:30:00Z';
export const templateTitle = 'Riverbend cooperative template';

export async function exerciseTemplatePublication(page: Page, output: string) {
  const context = page.context();
  const root = '/work/admin/knowledge-exports?view=template';
  const screenshot = async (state: string, role: string, fixture: string, target = page) => {
    await target.mouse.move(0, 0);
    await captureXml(target, state, role, fixture);
  };
  const visitor = await context.browser()!.newPage({ locale: 'en-US', timezoneId: 'America/New_York',
    colorScheme: 'light', deviceScaleFactor: 1 });
  const origin = new URL(page.url()).origin;
  const publicList = origin + '/record?export=templates';
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await visitor.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  try {
    await page.goto(root);
    await expect(page.getByRole('heading', { name: 'No templates yet' })).toBeVisible();
    await screenshot('template-empty', 'Template administrator', 'Riverbend before creating a template');
    await page.getByRole('link', { name: 'New template' }).click();
    await page.getByLabel('Template name').fill(templateTitle);
    await page.getByLabel('Template name').blur();
    await expect(page.getByRole('checkbox', { name: 'Local shops' })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Members' })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Delivery partners' })).toBeChecked();
    await screenshot('template-create', 'Template administrator', 'Named template with Riverbend sources and three selected chambers');
    await withReferenceTime(templateReference, async () => {
      await page.getByRole('button', { name: 'Save private template' }).click();
      await expect(page.getByRole('heading', { name: templateTitle, exact: true })).toBeVisible();
      await expect(page.getByText('Private', { exact: true })).toBeVisible();
    });
    const templateId = new URL(page.url()).searchParams.get('template');
    assert.ok(templateId);
    const initial = await read(context, 'getKnowledgeXmlTemplate', { path: { templateId } });
    assert.equal(initial.revision, 1);
    assert.equal(initial.publicationState, 'private');
    assert.equal((await visitor.request.get(initial.privateSeries.xmlUrl)).status(), 401);
    pinTemplateAddress(templateId, riverbendTemplate);
    const path = { templateId: riverbendTemplate };
    await pinVisualSnapshot(page.request, initial.privateSeries.head, templateSnapshot('2201'));
    await page.goto(root + '&template=' + riverbendTemplate);
    const original = await read(context, 'getKnowledgeXmlTemplate', { path });
    await screenshot('template-private', 'Template administrator', 'Saved private revision 1');
    await page.getByRole('link', { name: 'Review founding inputs' }).click();
    await expect(page.getByText('Linked admission clauses', { exact: true })).toBeVisible();
    const key = page.getByText('Source key', { exact: true }).first();
    await key.click();
    await expect(key.locator('..').locator('code')).toBeVisible();
    await screenshot('template-dependencies', 'Template administrator', 'Exact clauses, including one expanded source key');
    await page.getByRole('link', { name: 'Back to template' }).click();
    await page.getByRole('link', { name: 'Edit template' }).click();
    await page.getByText('Replace specific bylaw wording', { exact: true }).click();
    const picker = page.getByRole('combobox', { name: /^Clause/ });
    const clause = picker.locator('option').filter({ hasText: '2.2 Local shops' });
    await picker.selectOption((await clause.getAttribute('value'))!);
    const markdown = page.getByLabel('Reusable Markdown');
    await markdown.fill((await markdown.inputValue()).replace('Local shops join', 'Local shops may apply'));
    await markdown.blur();
    await screenshot('template-edit', 'Template administrator', 'Unsaved wording for retained clause 2.2');
    await withReferenceTime(templateReference, async () => {
      await page.getByRole('button', { name: 'Save private revision' }).click();
      await expect(page.getByRole('heading', { name: templateTitle, exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Review publication' })).toBeVisible();
    });
    let revised = await read(context, 'getKnowledgeXmlTemplate', { path });
    assert.equal(revised.revision, 2);
    assert.notEqual(revised.privateSeries.head.snapshotId, original.privateSeries.head.snapshotId);
    await pinVisualSnapshot(page.request, revised.privateSeries.head, templateSnapshot('2202'));
    await page.reload();
    revised = await read(context, 'getKnowledgeXmlTemplate', { path });
    const privateRead = await page.request.get(revised.privateSeries.xmlUrl);
    assert.equal(privateRead.status(), 200);
    assert.match(await privateRead.text(), /Local shops may apply/);
    assert.match(await privateRead.text(), /admission_governed_by/);
    assert.doesNotMatch(await privateRead.text(), /Our independently authored purpose/);
    await withReferenceTime(templateReference, async () => {
      await page.getByRole('button', { name: 'Review publication' }).click();
      await expect(page.getByText('Publish Revision 2?')).toBeVisible();
      await screenshot('template-confirm', 'Template publisher', 'Reviewed public projection of private revision 2');
      const address = await page.getByRole('heading', { name: 'Public address' }).locator('..').locator('code').textContent();
      assert.ok(address);
      assert.equal((await visitor.request.get(address)).status(), 404);
      await page.getByRole('button', { name: 'Publish Revision 2' }).click();
      await expect(page.getByRole('link', { name: 'Open private draft' })).toBeVisible();
    });
    let release = await read(context, 'getKnowledgeXmlTemplate', { path });
    const released = await visitor.request.get(release.publicSeries.xmlUrl);
    assert.equal(released.status(), 200);
    assert.equal(released.headers()['teamseed-sha256'], release.publicSeries.head.sha256);
    await pinVisualSnapshot(visitor.request, release.publicSeries.head, templateSnapshot('2203'));
    await page.reload();
    release = await read(context, 'getKnowledgeXmlTemplate', { path });
    const publicUrl = release.publicSeries.xmlUrl as string;
    const publicRead = await visitor.request.get(publicUrl);
    assert.equal(publicRead.status(), 200);
    const bytes = await publicRead.body();
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    assert.equal(publicRead.headers()['teamseed-sha256'], sha256);
    assert.equal(release.publicSeries.head.sha256, sha256);
    await writeFile(join(output, 'template.xml'), bytes, { mode: 0o600 });
    await writeFile(join(output, 'template.json'), JSON.stringify({ sha256, snapshotId: release.publicSeries.head.snapshotId,
      templateTitle, sourceChambers: release.draft.chamberIds }), { mode: 0o600 });
    await screenshot('template-published', 'Template publisher', 'Exact released XML projection');
    await page.getByRole('button', { name: 'Copy XML link' }).click();
    await expect(page.getByText('XML link copied.', { exact: true })).toBeVisible();
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), publicUrl);
    await visitor.goto(publicList);
    const open = visitor.getByRole('link', { name: 'Open template: ' + templateTitle });
    await expect(open).toBeVisible();
    for (const document of ['Accessible AI', 'Individual ownership', 'Riverbend bylaws', 'Reliable local service']) {
      await expect(visitor.getByRole('link', { name: document, exact: true })).toBeVisible();
    }
    await screenshot('public-templates', 'Anonymous visitor', 'Released Riverbend template catalog', visitor);
    await open.click();
    await expect(visitor.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
    await screenshot('public-template', 'Anonymous visitor', 'Exact Riverbend public XML projection', visitor);
    await visitor.getByRole('button', { name: 'Copy XML link' }).click();
    await expect(visitor.getByText('XML link copied.', { exact: true })).toBeVisible();
    assert.equal(await visitor.evaluate(() => navigator.clipboard.readText()), publicUrl);
    await withReferenceTime(templateReference, () => browserOperation(context, 'reviseKnowledgeXmlTemplate', {
      path, method: 'PUT', expected: 200, data: {
        ...release.draft, guidanceMarkdown: 'Private working guidance.', expectedRevision: release.revision,
      },
    }));
    assert.deepEqual(await (await visitor.request.get(publicUrl)).body(), bytes);
    const working = await read(context, 'getKnowledgeXmlTemplate', { path });
    await pinVisualSnapshot(page.request, working.privateSeries.head, templateSnapshot('2204'));
    await page.reload();
    await page.getByRole('button', { name: 'Review withdrawal' }).click();
    await withReferenceTime(templateReference, async () => {
      await page.getByRole('button', { name: 'Withdraw template', exact: true }).click();
      await expect(page.getByText('Public template withdrawn', { exact: true })).toBeVisible();
    });
    await screenshot('template-withdrawn', 'Template publisher', 'Withdrawn release with private export retained');
    assert.equal((await visitor.request.get(publicUrl)).status(), 404);
    assert.equal((await visitor.request.get(release.publicSeries.head.exactXmlUrl)).status(), 404);
    assert.equal((await page.request.get(original.privateSeries.head.exactXmlUrl)).status(), 200);
    assert.equal((await visitor.reload())?.status(), 404);
    await expect(visitor.getByText('This template is no longer published.')).toBeVisible();
    await screenshot('public-template-withdrawn', 'Anonymous visitor', 'Unavailable withdrawn exact release', visitor);
    const before = await pinnedPublicCurrent(visitor.request, origin, 'public', 'before');
    await capturePublicCurrent(visitor, origin, 'public', before.xmlUrl);
    const publications = await read(context, 'listPublications');
    const bylaw = publications.items.find(item => item.edition.slug === 'riverbend-bylaws');
    assert.ok(bylaw);
    const publishedBylaws = await visitor.request.get(before.xmlUrl);
    assert.equal(publishedBylaws.status(), 200);
    assert.match(await publishedBylaws.text(), /Riverbend bylaws/);
    await browserOperation(context, 'withdrawEdition', { expected: 200, path: { publicationId: bylaw.id },
      data: { versionId: bylaw.edition.versionId, reason: 'Verify that the stable Bylaws link respects withdrawal.' } });
    const after = await pinnedPublicCurrent(visitor.request, origin, 'public', 'after');
    assert.equal(after.xmlUrl, before.xmlUrl);
    assert.notEqual(after.head.snapshotId, before.head.snapshotId);
    assert.doesNotMatch(await (await visitor.request.get(after.xmlUrl)).text(), /Riverbend bylaws/);
    assert.equal((await visitor.request.get(before.head.exactXmlUrl)).status(), 404);
    await captureWithdrawnPublicCurrent(visitor, origin, 'public');
  } finally {
    await visitor.close();
  }
}

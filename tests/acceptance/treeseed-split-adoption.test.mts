import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium, expect } from '@playwright/test';
import { adoptedStrategy, adoptionEffectiveAt } from '../visual/scenarios/document-adoption-fixture.mts';
import { session } from '../visual/scenarios/governance-fixture.mts';

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const project = process.env.TEAMSEED_AUDIT_PROJECT;

test('Supplier onboarding adoption, publication, and withdrawal keep exact records connected', { skip: !origin }, async () => {
  assert.match(project ?? '', /^teamseed-audit-\d+$/);
  assert.equal(project, process.env.TEAMSEED_ACCEPTANCE_PROJECT);
  assert.equal(project, process.env.COMPOSE_PROJECT_NAME);
  assert.equal(new URL(origin!).hostname, '127.0.0.1');
  const browser = await chromium.launch();
  try {
    const author = await session(browser, 'employee');
    const operator = await session(browser, 'operator');
    const { documentId, version, decision } = await adoptedStrategy(browser, author, operator, adoptionEffectiveAt, true);
    const saved = await author.read('getDocumentVersion', { documentId, versionId: version.id });
    assert.equal(saved.decisionId, decision.id);
    assert.match(saved.bodyMarkdown, /10 business days/);

    async function publish(source: object, slug: string) {
      const preview = await operator.write('createPublicationPreview', { source, slug }, {}, 201);
      assert.equal(preview.canPublish, true);
      return operator.write('publishEdition', { digest: preview.digest }, { previewId: preview.id }, 201);
    }

    const slug = 'split-supplier-onboarding';
    const edition = await publish({ kind: 'document', documentId, versionId: version.id }, slug);
    const adoption = await publish({ kind: 'decision', decisionId: decision.id }, slug + '-decision');
    const exact = `/record/${slug}/versions/${version.id}`;
    assert.equal(edition.edition.editionPath, exact);
    const visitor = await browser.newPage({ baseURL: origin });
    const api = `/api/v1/public/records/${slug}?versionId=${version.id}`;
    const record = await visitor.request.get(api);
    assert.equal(record.status(), 200);
    assert.equal((await record.json()).bodyMarkdown, saved.bodyMarkdown);
    assert.equal((await visitor.goto(exact))?.status(), 200);
    await expect(visitor.getByRole('main')).toContainText('10 business days');
    assert.equal((await visitor.goto(adoption.edition.publicPath))?.status(), 200);
    const adoptedEdition = visitor.locator(`a[href="${exact}"]`);
    await expect(adoptedEdition).toBeVisible();

    await operator.write('withdrawEdition', { versionId: version.id, reason: 'Verify the exact edition withdrawal path.' },
      { publicationId: edition.id });
    assert.equal((await visitor.request.get(api)).status(), 404);
    assert.equal((await visitor.goto(exact))?.status(), 404);
    assert.equal((await visitor.goto(adoption.edition.publicPath))?.status(), 200);
    await expect(adoptedEdition).toHaveCount(0);
    const retained = await author.read('getDecision', { decisionId: decision.id });
    assert.equal(retained.adoptedVersionId, version.id);
  } finally {
    await browser.close();
  }
});

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { knowledgeXml, xmlKey, type XmlRecord } from '../../packages/knowledge/src/xml/format.ts';
import { indexDraftSections } from '../../packages/founding/src/draft-sections.ts';
import { remapVotingRules } from '../../packages/knowledge/src/xml/template-graph.ts';
import { foundingAuditStack as stack } from './founding-test-identity.mts';
import { browserOperation, read } from './founding-governance.mts';
import { founder, foundingDrafts } from './founding-setup-fixture.mts';
import type { VotingRules } from '../../packages/contracts/src/voting-rules.ts';
import type { Json } from '../../packages/runtime/src/idempotency.ts';

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
test('a verified founder imports portable chamber and clause identities and resumes the ordinary editable setup', {
  skip: !process.env.TEAMSEED_AUDIT_PROJECT || !origin, timeout: 115_000,
}, async () => {
  const provider = await import('../visual/scenarios/provider-fixture.mts');
  const account = await provider.addUser('teamseed', { ...founder, nickname: 'template-founder' });
  const bodyMarkdown = '## Article I. Membership\n\n### 1.1 Admission\n\nMembers join under the recorded admission rules.\n';
  const sections = indexDraftSections(bodyMarkdown);
  const clause = sections.find(section => section.label.includes('Admission'));
  assert.ok(clause);
  const policy = foundingDrafts.consent;
  const keys = new Map(policy.chambers.map(({ class: key }, i) => [key, `chamber_${i + 1}`]));
  const rules = remapVotingRules(policy.policy.rules as VotingRules, keys);
  const records: XmlRecord[] = [
    { kind: 'bylaw', id: 'bylaws', key: xmlKey('bylaw', 'bylaws'), markdown: bodyMarkdown,
      children: sections.map(({ position }) => ({ kind: 'section', id: `section_${position}`, key: `k_section_${position}`, ordinal: position })) },
    ...policy.chambers.map(({ class: key, name }) => ({ kind: 'chamber', id: keys.get(key)!, key: xmlKey('chamber', keys.get(key)!),
      title: name, fields: [{ name: 'admission', value: 'administrator_review' }],
      links: [{ relation: 'admission_governed_by', target: `k_section_${clause.position}` }] })),
    { kind: 'voting_rule', id: 'rules', key: xmlKey('voting_rule', 'rules'), fields: [{ name: 'rules', value: rules as Json }] },
  ];
  const xml = [...knowledgeXml({ id: 'seed_template', profile: 'template', asOf: '2026-12-13T15:30:00Z' }, 'Reusable bylaws', records)].join('');
  const browser = await chromium.launch();
  const page = await browser.newPage({ baseURL: origin, viewport: { width: 390, height: 844 } });
  try {
    await page.goto('/setup');
    await page.getByRole('link', { name: 'Verify founding account' }).click();
    await provider.signIntoProvider(page, account);
    await page.getByLabel('Setup credential').fill(stack('exec', '-T', 'app', 'node', 'scripts/setup-credential.ts'));
    await page.getByRole('button', { name: 'Claim and continue' }).click();
    await page.getByRole('radio', { name: /Start from template/ }).check();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Choose file').setInputFiles({ name: 'template.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) });
    await page.getByRole('button', { name: 'Validate file' }).click();
    await expect(page.getByRole('heading', { name: 'Review template' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Review template' })).toBeVisible();
    await page.getByRole('button', { name: 'Start from template' }).click();
    await expect(page.getByRole('heading', { name: 'Purpose & objectives' })).toBeVisible();

    const response = await page.request.get('/api/v1/installation/setup');
    const editing = await response.json();
    assert.equal(response.status(), 200);
    assert.equal(editing.state, 'editing');
    assert.equal(editing.draft.purposeAndObjectives, undefined);
    assert.equal(editing.draft.bylaws.bodyMarkdown, bodyMarkdown);
    assert.equal(editing.draft.chambers.length, policy.chambers.length);
    for (const chamber of editing.draft.chambers) {
      assert.match(chamber.class, /^ch_[a-f0-9-]+$/);
      assert.equal(chamber.bylawSections[0].bylawsDraftId, editing.documentDrafts.bylaws);
      assert.ok(editing.draft.bylaws.sections.some(section => section.id === chamber.bylawSections[0].sectionId));
    }
    assert.equal(editing.votingConfiguration.rules.aggregation.method, 'chamber_consent');
    assert.equal(editing.configurationApproval, null);
    async function setupWrite(path: string, method: 'PUT' | 'POST', data: object) {
      const response = await page.request.fetch('/api/v1/installation/setup/' + path, { method, data,
        headers: { Origin: origin!, 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': editing.csrfToken } });
      assert.equal(response.status(), 200, response.ok() ? undefined : await response.text());
      return response.json();
    }
    const saved = await setupWrite('draft', 'PUT', { expectedRevision: editing.revision, draft: { ...editing.draft,
      organizationName: 'Cooperative from template', purposeAndObjectives: { bodyMarkdown: 'Our independently authored purpose.',
        objectives: [{ id: 'founding_objective_first', title: 'Steward common resources', bodyMarkdown: 'Support durable stewardship.' }] } } });
    assert.equal(saved.nextStep, 'review');
    const approved = await setupWrite('draft', 'PUT', { expectedRevision: saved.revision, draft: saved.draft,
      ratifications: { bylaws: { draftId: saved.documentDrafts.bylaws, ratifiedOn: '2026-12-13', ratificationReference: 'Verified founding assembly.' } },
      configurationApproval: { configurationId: saved.votingConfiguration.id, approvedOn: '2026-12-13', approvalReference: 'Verified voting rules.' } });
    const outcome = await setupWrite('complete', 'POST', { expectedRevision: approved.revision, purposeAndObjectivesSha256: approved.purposeAndObjectivesSha256,
      bylawsDraftId: approved.documentDrafts.bylaws, chamberRegistrySha256: approved.chamberRegistrySha256,
      votingConfigurationId: approved.votingConfiguration.id, confirmRatified: true });
    assert.equal(outcome.organizationName, 'Cooperative from template');
    assert.equal((await page.request.get('/api/v1/me')).ok(), true);
    const chamberIds = outcome.recordedInputs.chambers.map((chamber: { chamberId: string }) => chamber.chamberId);
    const context = page.context();
    const result = (await browserOperation(context, 'createKnowledgeXmlTemplate', { expected: 201, data: { title: 'Publishable template',
      sourceBylawVersionId: outcome.bylaws.versionId, sourceVotingPolicyVersionId: outcome.policy.versionId, chamberIds } }));
    const template = await result.json();
    assert.equal(template.publicationState, 'private');
    const path = { templateId: template.templateId };
    const privateHead = template.privateSeries.head;
    assert.ok(privateHead);
    const privateBytes = await (await page.request.get(template.privateSeries.xmlUrl)).text();
    assert.match(privateBytes, /admission_governed_by/);
    assert.doesNotMatch(privateBytes, /Our independently authored purpose/);
    const review = await (await browserOperation(context, 'previewKnowledgeXmlTemplatePublication', {
      path, expected: 201, data: { expectedRevision: template.revision, snapshotId: privateHead.snapshotId },
    })).json();
    assert.equal((await fetch(review.proposedXmlUrl)).status, 404);
    const publicTemplate = await (await browserOperation(context, 'setKnowledgeXmlTemplatePublication', {
      path, expected: 200, method: 'PUT', data: { state: 'published', expectedRevision: review.revision, snapshotId: privateHead.snapshotId,
        previewId: review.previewId, sha256: review.sha256 },
    })).json();
    const publicHead = publicTemplate.publicSeries.head;
    const publicRead = await fetch(review.proposedXmlUrl);
    assert.equal(publicRead.status, 200);
    assert.equal(publicRead.headers.get('Teamseed-SHA256'), review.sha256);
    await page.goto('/work/admin/knowledge-exports?' + new URLSearchParams({ view: 'edit', template: template.templateId }));
    await page.getByLabel('Template name').fill('Private unpublished title');
    await page.getByText('Replace specific bylaw wording', { exact: true }).click();
    const clausePicker = page.getByRole('combobox', { name: /^Clause/ });
    const admissionClause = clausePicker.locator('option').filter({ hasText: 'Admission' });
    await expect(admissionClause).toHaveCount(1);
    await clausePicker.selectOption(await admissionClause.getAttribute('value') ?? '');
    const wording = page.getByLabel('Reusable Markdown');
    await wording.fill((await wording.inputValue()).replace('Members join', 'New members join'));
    const [revisionResponse] = await Promise.all([
      page.waitForResponse(response => response.request().method() === 'PUT' && response.url().endsWith('/templates/' + template.templateId)),
      page.getByRole('button', { name: 'Save private revision' }).click(),
    ]);
    assert.equal(revisionResponse.status(), 200, revisionResponse.ok() ? undefined : JSON.stringify({
      problem: await revisionResponse.json(), substitutions: revisionResponse.request().postDataJSON()?.substitutions,
    }));
    await expect(page.getByRole('heading', { name: 'Private unpublished title' })).toBeVisible();
    const rev = await read(context, 'getKnowledgeXmlTemplate', { path });
    assert.match(await (await page.request.get(rev.privateSeries.xmlUrl)).text(), /New members join/);
    const listing = await read(context, 'listPublicKnowledgeXmlTemplates');
    assert.equal(listing.items[0].title, 'Publishable template');
    assert.equal(listing.items[0].publicSeries.head.snapshotId, publicHead.snapshotId);
    await browserOperation(context, 'setKnowledgeXmlTemplatePublication', { path, expected: 200, method: 'PUT', data: {
      state: 'withdrawn', expectedRevision: rev.revision, snapshotId: publicHead.snapshotId,
    } });
    assert.equal((await fetch(review.proposedXmlUrl)).status, 404);
    assert.equal((await fetch(publicHead.exactXmlUrl)).status, 404);

  } finally { await browser.close(); }
});

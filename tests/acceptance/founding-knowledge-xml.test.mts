import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { captureXml } from '../visual/knowledge-xml-gate.mts';
import { knowledgeXml, xmlKey, type XmlRecord } from '../../packages/knowledge/src/xml/format.ts';
import { indexDraftSections } from '../../packages/founding/src/draft-sections.ts';
import { remapVotingRules } from '../../packages/knowledge/src/xml/template-graph.ts';
import { foundingAuditStack as stack, provisionFoundingService } from './founding-test-identity.mts';
import { browserOperation, read } from './founding-governance.mts';
import { founder, foundingDrafts } from './founding-setup-fixture.mts';
import type { VotingRules } from '../../packages/contracts/src/voting-rules.ts';
import type { Json } from '../../packages/runtime/src/idempotency.ts';

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
test('a verified founder imports portable chamber and clause identities and resumes the ordinary editable setup', {
  skip: !process.env.TEAMSEED_AUDIT_PROJECT || !origin, timeout: 180_000,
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
  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  const page = await browser.newPage({ baseURL: origin, viewport: { width: 390, height: 844 } });
  try {
    await page.goto('/setup');
    await page.getByRole('link', { name: 'Verify founding account' }).click();
    await provider.signIntoProvider(page, account);
    await page.getByLabel('Setup credential').fill(stack('exec', '-T', 'app', 'node', 'scripts/setup-credential.ts'));
    await page.getByRole('button', { name: 'Claim and continue' }).click();
    await page.getByRole('radio', { name: /Start from template/ }).check();
    await captureXml(page, 'setup-template', 'Verified founder', 'Fresh claimed installation');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Choose file').setInputFiles({ name: 'template.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) });
    await page.getByRole('button', { name: 'Validate file' }).click();
    await expect(page.getByRole('heading', { name: 'Review template' })).toBeVisible();
    await captureXml(page, 'setup-template-review', 'Verified founder', 'Portable founding template');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Review template' })).toBeVisible();
    await page.getByRole('button', { name: 'Start from template' }).click();
    await expect(page.getByRole('heading', { name: 'Purpose & objectives' })).toBeVisible();
    await captureXml(page, 'setup-template-complete', 'Verified founder', 'Imported founding template');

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
    if (process.env.TEAMSEED_XML_VISUAL_OUT) {
      await page.goto('/work/admin/knowledge-exports?view=template');
      await expect(page.getByRole('heading', { name: 'No templates to show' })).toBeVisible();
      await captureXml(page, 'template-empty', 'Template administrator', 'Founded cooperative without templates');
      await page.getByRole('link', { name: 'New template' }).click();
      await expect(page.getByLabel('Template name')).toBeVisible();
      await captureXml(page, 'template-create', 'Template administrator', 'Founded cooperative with ratified records');
    }
    const result = (await browserOperation(context, 'createKnowledgeXmlTemplate', { expected: 201, data: { title: 'Publishable template',
      sourceBylawVersionId: outcome.bylaws.versionId, sourceVotingPolicyVersionId: outcome.policy.versionId, chamberIds } }));
    const template = await result.json();
    assert.equal(template.publicationState, 'private');
    const path = { templateId: template.templateId };
    if (process.env.TEAMSEED_XML_VISUAL_OUT) {
      await page.goto('/work/admin/knowledge-exports?view=template&template=' + template.templateId);
      await expect(page.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
      await captureXml(page, 'template-private', 'Template administrator', 'Saved private cooperative template');
      await page.getByRole('button', { name: 'Review publication' }).click();
      await expect(page.getByRole('heading', { name: 'Publish this template?' })).toBeVisible();
      await captureXml(page, 'template-confirm', 'Template publisher', 'Reviewed private cooperative template');
    }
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
    if (process.env.TEAMSEED_XML_VISUAL_OUT) {
      await page.goto('/work/admin/knowledge-exports?view=template&template=' + template.templateId);
      await expect(page.getByRole('button', { name: 'Copy XML link' })).toHaveCount(2);
      await captureXml(page, 'template-published', 'Template publisher', 'Released cooperative template');
      const visitor = await browser.newPage({ baseURL: origin, timezoneId: 'America/New_York', locale: 'en-US' });
      await visitor.goto('/record?export=templates');
      await expect(visitor.getByRole('link', { name: 'Publishable template' })).toBeVisible();
      await captureXml(visitor, 'public-templates', 'Anonymous visitor', 'Released cooperative template');
      await visitor.getByRole('link', { name: 'Publishable template' }).click();
      await expect(visitor.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
      await captureXml(visitor, 'public-template', 'Anonymous visitor', 'Released cooperative template');
      await visitor.close();
    }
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
    await captureXml(page, 'template-edit', 'Template administrator', 'Private template clause edit');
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
    if (process.env.TEAMSEED_XML_VISUAL_OUT) {
      await page.reload();
      await expect(page.getByRole('button', { name: 'Copy XML link' })).toHaveCount(1);
      await captureXml(page, 'template-withdrawn', 'Template publisher', 'Withdrawn cooperative template');
      const visitor = await browser.newPage({ baseURL: origin, timezoneId: 'America/New_York', locale: 'en-US' });
      await visitor.goto('/record?export=templates&template=' + template.templateId);
      await expect(visitor.getByText('This template is no longer published.')).toBeVisible();
      await captureXml(visitor, 'public-template-withdrawn', 'Anonymous visitor', 'Withdrawn cooperative template');
      await visitor.close();
    }


    const auditDir = process.env.TEAMSEED_HISTORICAL_AUDIT_DIR;
    if (auditDir) {
      if (process.env.TEAMSEED_XML_VISUAL_OUT) {
        await page.goto('/work/admin/knowledge-exports');
        await expect(page.getByRole('heading', { name: 'No backup yet' })).toBeVisible();
        await captureXml(page, 'backup-empty', 'Workspace backup administrator', 'Founded cooperative without backups');
      }
      const project = await (await browserOperation(context, 'createProject', { expected: 201, data: {
        title: 'Riverbend seed exchange', summary: 'Preserve the project profile and its Markdown.',
        trackerUrl: 'https://example.invalid/riverbend', overviewMarkdown: '## Seed exchange\n\nPreserve the seasonal record.',
      } })).json();
      const draft = await (await browserOperation(context, 'createDocumentVersion', { expected: 201,
        path: { documentId: outcome.bylaws.documentId }, data: { baseVersionId: outcome.bylaws.versionId,
          title: 'Draft membership refinement', summary: 'Clarify a founding clause for review only.',
          bodyMarkdown: bodyMarkdown + '\nRecord proposed refinements without adopting them.', links: [],
        } })).json();
      const publicationReview = await (await browserOperation(context, 'createPublicationPreview', { expected: 201, data: {
        slug: 'riverbend-archive-bylaws', source: { kind: 'document', documentId: outcome.bylaws.documentId, versionId: outcome.bylaws.versionId },
      } })).json();
      assert.equal(publicationReview.canPublish, true);
      const publication = await (await browserOperation(context, 'publishEdition', { expected: 201, path: { previewId: publicationReview.id },
        data: { digest: publicationReview.digest },
      } )).json();
      if (process.env.TEAMSEED_XML_VISUAL_OUT) {
        const visitor = await browser.newPage({ baseURL: origin, timezoneId: 'America/New_York', locale: 'en-US', colorScheme: 'light' });
        await visitor.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await visitor.goto('/record?export=choose&shelves=bylaws');
        await expect(visitor.getByRole('button', { name: 'Preview XML export' })).toBeVisible();
        await captureXml(visitor, 'public-shelves', 'Anonymous visitor', 'Built-in reader with published bylaws');
        await visitor.getByRole('button', { name: 'Preview XML export' }).click();
        await expect(visitor.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
        await captureXml(visitor, 'public-preview', 'Anonymous visitor', 'Built-in reader with published bylaws');
        await visitor.getByRole('button', { name: 'Copy XML link' }).click();
        await expect(visitor.getByText('XML link copied.')).toBeVisible();
        await captureXml(visitor, 'public-copied', 'Anonymous visitor', 'Built-in reader with published bylaws');
        await visitor.close();
      }
      await browserOperation(context, 'withdrawEdition', { expected: 200, path: { publicationId: publication.id },
        data: { versionId: outcome.bylaws.versionId, reason: 'Preserve the recorded withdrawal during restore.' },
      });
      if (process.env.TEAMSEED_XML_VISUAL_OUT) {
        const visitor = await browser.newPage({ baseURL: origin, timezoneId: 'America/New_York', locale: 'en-US', colorScheme: 'light' });
        await visitor.goto('/record?export=preview&shelves=bylaws');
        await expect(visitor.getByText('No records in this scope.')).toBeVisible();
        await captureXml(visitor, 'public-withdrawal', 'Anonymous visitor', 'Built-in reader after bylaws withdrawal');
        await visitor.close();
      }
      const pack = await (await browserOperation(context, 'createKnowledgeExport', { expected: 201,
        data: { documentIds: [outcome.bylaws.documentId] },
      })).json();
      const savedPack = await page.request.get(pack.downloadPath);
      assert.equal(savedPack.status(), 200);
      const packBytes = await savedPack.body();
      const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
      assert.equal(sha(packBytes), pack.sha256);
      const enqueue = () => browserOperation(context, 'startKnowledgeXmlBackup', { expected: 202, data: {} }).then(reply => reply.json());
      const service = await provisionFoundingService(provider.identityAdmin, { scope: 'knowledge:backup_create',
        environment: 'TEAMSEED_KNOWLEDGE_BACKUP_CLIENTS', id: 'audit-backup-client', label: 'Dedicated backup audit client',
      });
      const url = new URL('/api/v1/knowledge-xml/backups', origin);
      const key = randomUUID();
      function automated(token: string) {
        return fetch(url, { method: 'POST', body: '{}', headers: { Authorization: 'Bearer ' + token,
          'Content-Type': 'application/json', 'Idempotency-Key': key } });
      }
      assert.equal((await automated(service.wrongScope)).status, 401);
      assert.equal((await automated(service.mcp)).status, 401);
      const queued = await automated(service.api);
      assert.equal(queued.status, 202, queued.ok ? undefined : await queued.text());
      const first = await queued.json();
      assert.equal((await fetch(url.href + '/' + first.backupId, { headers: { Authorization: 'Bearer ' + service.api } })).status, 403);
      assert.ok(['queued', 'creating'].includes(first.state));
      async function ready(id: string) {
        const check = () => read(context, 'getKnowledgeXmlBackup', { path: { backupId: id } });
        await expect.poll(async () => (await check()).state, { timeout: 20000 }).toMatch(/^(ready|failed)$/);
        const result = await check();
        assert.equal(result.state, 'ready', JSON.stringify(result.problem));
        return result;
      }
      const older = await ready(first.backupId);
      const repeat = await automated(service.api);
      assert.equal(repeat.status, 202);
      const repeated = await repeat.json();
      assert.equal(repeated.backupId, first.backupId);
      assert.equal(repeated.snapshot, null);
      const link = await read(context, 'getKnowledgeXmlSeries', { path: { seriesId: first.seriesId } });
      assert.equal(link.head.snapshotId, older.snapshot.snapshotId);
      const stable = await page.request.get(link.xmlUrl);
      assert.equal(stable.status(), 200);
      assert.equal(sha(await stable.body()), older.snapshot.sha256);
      assert.equal((await fetch(link.xmlUrl)).status, 401);
      if (process.env.TEAMSEED_XML_VISUAL_OUT) {
        await page.goto('/work/admin/knowledge-exports?backup=' + first.backupId);
        await expect(page.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
        await captureXml(page, 'backup-ready', 'Workspace backup administrator', 'Founded cooperative with completed backup');
      }
      const firstXml = await stable.text();
      assert.match(firstXml, /profile="historical_knowledge"/);
      assert.match(firstXml, /## Article I\. Membership/);
      assert.doesNotMatch(firstXml, /field name="(?:credential_digest|session_digest|provider_snapshot|code_digest|enrollment_subject)"/);
      const shiftPack = (restore: boolean) => stack('exec', '-T', 'app', 'node', '--input-type=module', '-e',
        'import {rename} from "node:fs/promises"; const p = process.env.TEAMSEED_EXPORT_DIRECTORY + "/" + process.argv[1] + ".md"; await rename(process.argv[2] === "restore" ? p + ".held" : p, process.argv[2] === "restore" ? p : p + ".held");',
        pack.exportId, restore ? 'restore' : 'hold');
      shiftPack(false);
      try {
        const broken = await enqueue();
        const check = () => read(context, 'getKnowledgeXmlBackup', { path: { backupId: broken.backupId } });
        await expect.poll(async () => (await check()).state, { timeout: 20000 }).toBe('failed');
        const unchanged = await page.request.get(link.xmlUrl, { headers: { 'If-None-Match': stable.headers()['etag'] } });
        assert.equal(unchanged.status(), 304);
        if (process.env.TEAMSEED_XML_VISUAL_OUT) {
          await page.goto('/work/admin/knowledge-exports?backup=' + broken.backupId);
          await expect(page.getByRole('heading', { name: 'Backup failed' })).toBeVisible();
          await captureXml(page, 'backup-failed', 'Workspace backup administrator', 'Failed backup with retained previous head');
        }
      } finally { shiftPack(true); }
      const second = await ready((await enqueue()).backupId);
      const latest = await page.request.get(link.xmlUrl, { headers: { 'If-None-Match': stable.headers()['etag'] } });
      assert.equal(latest.status(), 200);
      assert.equal(latest.headers()['teamseed-snapshot-id'], second.snapshot.snapshotId);
      const archiveBytes = await latest.body();
      assert.equal(sha(archiveBytes), second.snapshot.sha256);
      const exact = await page.request.get(older.snapshot.exactXmlUrl);
      assert.equal(sha(await exact.body()), older.snapshot.sha256);
      await writeFile(join(auditDir, 'source.xml'), archiveBytes, { mode: 0o600 });
      await writeFile(join(auditDir, 'source.json'), JSON.stringify({ outcome, pack, project, draft, older, second, series: link.seriesId,
        publicTemplateId: template.templateId, retainedTemplate: rev.privateSeries.head }), { mode: 0o600 });
    }

  } finally { await browser.close(); }
});

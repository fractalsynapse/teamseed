import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { sql } from '../visual/db.mts';
import { visualEnvironment } from '../visual/session.mts';
import { chromium, expect } from '@playwright/test';
import { captureXml } from '../visual/knowledge-xml-gate.mts';
import { withReferenceTime } from '../visual/reference-time.mts';
import { seedTemplateLibrary } from './template-visual-fixture.mts';
import { exerciseTemplatePublication, templateReference } from './template-publication.mts';
import { knowledgeXml, xmlKey, type XmlRecord } from '../../packages/knowledge/src/xml/format.ts';
import { registryDigest } from '../../packages/founding/src/configuration-records.ts';
import { configurationFromRules } from '../../packages/founding/src/configuration-rules.ts';
import type { FoundingChamber } from '../../packages/founding/src/model.ts';
import { indexDraftSections } from '../../packages/founding/src/draft-sections.ts';
import { remapVotingRules } from '../../packages/knowledge/src/xml/template-graph.ts';
import { foundingAuditStack as stack, provisionFoundingService } from './founding-test-identity.mts';
import { browserOperation, read } from './founding-governance.mts';
import { historicalReference, pinBackupRequest, pinBackupSnapshot, stageHistoricalSeries } from './historical-xml-fixture.mts';
import { founder, foundingDrafts } from './founding-setup-fixture.mts';
import type { VotingRules } from '../../packages/governance/src/voting-rules.ts';
import type { Json } from '../../packages/runtime/src/idempotency.ts';

async function holdBackupLock<T>(name: 'historical-worker' | 'historical-artifacts', action: () => Promise<T>) {
  const { project } = visualEnvironment();
  const child = spawn('docker', ['compose', '-p', project, 'exec', '-T', 'postgres', 'psql', '-U', 'postgres',
    '-d', 'teamseed', '-At', '-v', 'ON_ERROR_STOP=1'], { stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = createInterface({ input: child.stdout });
  const closed = new Promise<void>(resolve => child.once('close', () => resolve()));
  try {
    const acquired = new Promise<void>((resolve, reject) => {
      child.once('error', reject);
      child.once('close', status => reject(new Error('Backup fixture lock closed before acquisition with status ' + status)));
      lines.on('line', line => { if (line === 'locked') resolve(); });
    });
    child.stdin.write("SELECT pg_advisory_lock(hashtext('" + name + ":'||workspace_id)) FROM installation_workspace; SELECT 'locked';\n");
    await acquired;
    return await action();
  } finally {
    child.stdin.end();
    await closed;
    lines.close();
  }
}

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
test('a verified founder imports portable chamber and clause identities and resumes the ordinary editable setup', {
  skip: !process.env.TEAMSEED_AUDIT_PROJECT || !origin, timeout: 180_000,
}, async () => {
  const provider = await import('../visual/scenarios/provider-fixture.mts');
  const historicalVisual = Boolean(process.env.TEAMSEED_HISTORICAL_AUDIT_DIR && process.env.TEAMSEED_XML_VISUAL_OUT);
  const templateAudit = process.env.TEAMSEED_TEMPLATE_AUDIT_DIR;
  const workspaceName = historicalVisual || templateAudit ? 'Riverbend Cooperative' : 'Cooperative from template';
  const account = await provider.addUser('teamseed', { ...founder, ...((historicalVisual || templateAudit) && { firstName: 'Taylor', lastName: 'Reed' }), nickname: 'template-founder' });
  const bodyMarkdown = templateAudit
    ? "## Article II. Membership\n\n### 2.1 Members\n\nMembers join under the recorded admission rules.\n\n" +
      "### 2.2 Local shops\n\nLocal shops join as organization members. Admission follows the bylaws and the recorded chamber rule.\n\n" +
      "### 2.3 Delivery partners\n\nDelivery partners name a representative before making decisions.\n"
    : '## Article I. Membership\n\n### 1.1 Admission\n\nMembers join under the recorded admission rules.\n';
  const sections = indexDraftSections(bodyMarkdown);
  const clause = sections.find(section => section.label.includes(templateAudit ? 'Local shops' : 'Admission'));
  assert.ok(clause);
  const policy = foundingDrafts.consent;
  const keys = new Map(policy.chambers.map(({ class: key }, i) => [key, `chamber_${i + 1}`]));
  const rules = remapVotingRules(policy.policy.rules as VotingRules, keys);
  const records: XmlRecord[] = [
    { kind: 'bylaw', id: 'bylaws', key: xmlKey('bylaw', 'bylaws'), markdown: bodyMarkdown,
      children: sections.map(({ position }) => ({ kind: 'section', id: `section_${position}`, key: `k_section_${position}`, ordinal: position })) },
    ...policy.chambers.map(({ class: key, name }, index) => ({ kind: 'chamber', id: keys.get(key)!, key: xmlKey('chamber', keys.get(key)!),
      title: templateAudit ? ['Members', 'Local shops', 'Delivery partners'][index] : name,
      fields: [{ name: 'admission', value: 'administrator_review' }],
      links: [{ relation: 'admission_governed_by', target: `k_section_${templateAudit
        ? sections.find(section => section.label.includes(['2.1 Members', '2.2 Local shops', '2.3 Delivery partners'][index]))!.position
        : clause.position}` }] })),
    { kind: 'voting_rule', id: 'rules', key: xmlKey('voting_rule', 'rules'), fields: [{ name: 'rules', value: rules as Json }] },
  ];
  const xml = [...knowledgeXml({ id: 'seed_template', profile: 'template', asOf: '2026-12-13T15:30:00Z' }, 'Reusable bylaws', records)].join('');
  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  const page = await browser.newPage({ baseURL: origin, viewport: { width: 390, height: 844 },
    colorScheme: 'light', deviceScaleFactor: 1, timezoneId: 'America/New_York', locale: 'en-US' });
  try {
    await page.goto('/setup');
    await page.getByRole('link', { name: 'Verify founding account' }).click();
    await provider.signIntoProvider(page, account);
    await page.getByLabel('Setup credential').fill(stack('exec', '-T', 'app', 'npm', 'run', '--silent', 'setup:credential'));
    await page.getByRole('button', { name: 'Claim and continue' }).click();
    await page.getByRole('radio', { name: /Start from template/ }).check();
    if (!templateAudit) await captureXml(page, 'setup-template', 'Verified founder', 'Fresh claimed installation');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByLabel('Choose file').setInputFiles({ name: 'template.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) });
    await page.getByRole('button', { name: 'Validate file' }).click();
    await expect(page.getByRole('heading', { name: 'Review template' })).toBeVisible();
    if (!templateAudit) await captureXml(page, 'setup-template-review', 'Verified founder', 'Portable founding template');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Review template' })).toBeVisible();
    await page.getByRole('button', { name: 'Start from template' }).click();
    await expect(page.getByRole('heading', { name: 'Purpose & objectives' })).toBeVisible();
    if (!templateAudit) await captureXml(page, 'setup-template-complete', 'Verified founder', 'Imported founding template');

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
    const draft = { ...editing.draft };
    let fixtureConfiguration;
    if (templateAudit) {
      // Setup shows the authored file order. Keep the fixture order independent of generated chamber IDs.
      const order = ['Local shops', 'Members', 'Delivery partners'];
      const keys = new Map((draft.chambers as FoundingChamber[]).map(chamber => {
        const position = order.indexOf(chamber.name) + 1;
        assert.ok(position);
        return [chamber.class, 'ch_10000000-0000-4000-8000-00000000000' + position];
      }));
      const chambers = (draft.chambers as FoundingChamber[]).map(chamber => ({ ...chamber, class: keys.get(chamber.class)! }));
      draft.chambers = chambers;
      fixtureConfiguration = {
        base: { configurationId: editing.votingConfiguration.id, chamberRegistrySha256: registryDigest(chambers) },
        configuration: configurationFromRules(remapVotingRules(editing.votingConfiguration.rules, keys), chambers),
      };
    }
    const saved = await setupWrite('draft', 'PUT', { expectedRevision: editing.revision, draft: { ...draft,
      organizationName: workspaceName, purposeAndObjectives: { bodyMarkdown: 'Our independently authored purpose.',
        objectives: [{ id: 'founding_objective_first', title: 'Steward common resources', bodyMarkdown: 'Support durable stewardship.' }] } },
      ...(fixtureConfiguration && { votingConfiguration: fixtureConfiguration }) });
    assert.equal(saved.nextStep, 'review');
    const approved = await setupWrite('draft', 'PUT', { expectedRevision: saved.revision, draft: saved.draft,
      ratifications: { bylaws: { draftId: saved.documentDrafts.bylaws, ratifiedOn: '2026-12-13', ratificationReference: 'Verified founding assembly.' } },
      configurationApproval: { configurationId: saved.votingConfiguration.id, approvedOn: '2026-12-13', approvalReference: 'Verified voting rules.' } });
    const completeFounding = () => setupWrite('complete', 'POST', { expectedRevision: approved.revision, purposeAndObjectivesSha256: approved.purposeAndObjectivesSha256,
      bylawsDraftId: approved.documentDrafts.bylaws, chamberRegistrySha256: approved.chamberRegistrySha256,
      votingConfigurationId: approved.votingConfiguration.id, confirmRatified: true });
    const outcome = templateAudit ? await withReferenceTime(templateReference, completeFounding) : await completeFounding();
    assert.equal(outcome.organizationName, workspaceName);
    assert.equal((await page.request.get('/api/v1/me')).ok(), true);
    const chamberIds = outcome.recordedInputs.chambers.map((chamber: { chamberId: string }) => chamber.chamberId);
    const context = page.context();
    if (templateAudit) {
      seedTemplateLibrary(outcome.bylaws, outcome.policy);
      return await exerciseTemplatePublication(page, templateAudit);
    }
    if (process.env.TEAMSEED_XML_VISUAL_OUT) {
      await page.goto('/work/admin/knowledge-exports?view=template');
      await expect(page.getByRole('heading', { name: 'No templates yet' })).toBeVisible();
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
      await page.getByRole('link', { name: 'Review founding inputs' }).click();
      await expect(page.getByText('Linked admission clauses', { exact: true })).toBeVisible();
      await expect(page.getByText('Source key', { exact: true }).first()).toBeVisible();
      await captureXml(page, 'template-dependencies', 'Template administrator', 'Saved private cooperative template with linked admission clauses');
      await page.getByRole('link', { name: 'Back to template' }).click();
      await page.getByRole('button', { name: 'Review publication' }).click();
      await expect(page.getByText(/^Publish Revision \d+\?$/)).toBeVisible();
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
      await expect(page.getByRole('button', { name: 'Copy XML link' })).toHaveCount(1);
      await expect(page.getByRole('link', { name: 'Open private draft' })).toBeVisible();
      await captureXml(page, 'template-published', 'Template publisher', 'Released cooperative template');
      const visitor = await browser.newPage({ baseURL: origin, timezoneId: 'America/New_York', locale: 'en-US' });
      await visitor.goto('/record?export=templates');
      await expect(visitor.getByRole('link', { name: 'Open template: Publishable template' })).toBeVisible();
      await captureXml(visitor, 'public-templates', 'Anonymous visitor', 'Released cooperative template');
      await visitor.getByRole('link', { name: 'Open template: Publishable template' }).click();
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
      if (historicalVisual) {
        await page.goto('/work/admin/knowledge-exports');
        await expect(page.getByRole('heading', { name: 'No completed backup' })).toBeVisible();
        await captureXml(page, 'backup-empty', 'Workspace backup administrator', 'Founded cooperative without backups');
        const foundingGrant = "WHERE reason='Recorded founding setup'";
        const capabilities = sql("SELECT to_json(capabilities) FROM authority_grants " + foundingGrant);
        const original = JSON.parse(capabilities) as string[];
        assert.ok(original.every(value => /^[a-z:_]+$/.test(value)));
        sql("UPDATE authority_grants SET capabilities=ARRAY['workspace:read','knowledge:read','knowledge:export'] " + foundingGrant);
        try {
          await page.goto('/work/knowledge');
          await page.locator('summary[aria-label="Export"]').click();
          await page.getByRole('link', { name: /^Historical knowledge/ }).click();
          await expect(page.getByRole('heading', { name: 'Backup access required' })).toBeVisible();
          await expect(page.getByRole('link', { name: 'Administration', exact: true })).toHaveCount(0);
          await captureXml(page, 'backup-denied', 'Workspace exporter without backup authority', 'Riverbend exporter without administrative grants');
        } finally {
          sql("UPDATE authority_grants SET capabilities=ARRAY[" + original.map(value => "'" + value + "'").join(',') + "] " + foundingGrant);
        }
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
      if (historicalVisual) {
        const notices = await read(context, 'listNotices') as { items: { id: string; readAt: string | null }[] };
        for (const notice of notices.items.filter(item => !item.readAt)) {
          await browserOperation(context, 'markNoticeRead', { expected: 200, path: { noticeId: notice.id }, data: {} });
        }
      }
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
      const firstResult = async () => {
        const response = await automated(service.api);
        assert.equal(response.status, 202, response.ok ? undefined : await response.text());
        return response.json();
      };
      if (historicalVisual) stageHistoricalSeries();
      let first: Awaited<ReturnType<typeof firstResult>>;
      if (process.env.TEAMSEED_XML_VISUAL_OUT) await holdBackupLock('historical-worker', async () => {
        first = await firstResult();
        assert.equal(first.seriesId, historicalReference.seriesId);
        pinBackupRequest(first.backupId);
        await page.goto('/work/admin/knowledge-exports?backup=' + first.backupId);
        await expect(page.getByRole('heading', { name: 'Backup queued' })).toBeVisible();
        await captureXml(page, 'backup-queued', 'Workspace backup administrator', 'First backup queued while workspace worker is held');
      }); else first = await firstResult();
      assert.ok(first!);
      assert.equal((await fetch(url.href + '/' + first.backupId, { headers: { Authorization: 'Bearer ' + service.api } })).status, 403);
      assert.ok(['queued', 'creating'].includes(first.state));
      async function ready(id: string) {
        const check = () => read(context, 'getKnowledgeXmlBackup', { path: { backupId: id } });
        await expect.poll(async () => (await check()).state, { timeout: 20000 }).toMatch(/^(ready|failed)$/);
        const result = await check();
        assert.equal(result.state, 'ready', JSON.stringify(result.problem));
        return result;
      }
      let older = await ready(first.backupId);
      if (historicalVisual) {
        await pinBackupSnapshot(context, older.snapshot, historicalReference.firstSnapshotId, historicalReference.cutoff);
        older = await ready(first.backupId);
        assert.equal(older.snapshot.asOf, historicalReference.cutoff);
      }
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
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.getByRole('button', { name: 'Copy XML link' }).click();
        await expect(page.getByRole('status').filter({ hasText: 'XML link copied.' })).toBeVisible();
        assert.equal(await page.evaluate(() => navigator.clipboard.readText()), link.xmlUrl);
        await page.reload();
        await captureXml(page, 'backup-ready', 'Workspace backup administrator', 'Founded cooperative with completed backup');
      }
      const firstXml = await stable.text();
      assert.match(firstXml, /profile="historical_knowledge"/);
      assert.match(firstXml, /## Article I\. Membership/);
      assert.doesNotMatch(firstXml, /field name="(?:credential_digest|session_digest|provider_snapshot|code_digest|enrollment_subject)"/);
      const shiftPack = (restore: boolean) => stack('exec', '-T', 'app', 'node', '--input-type=module', '-e',
        'import {rename} from "node:fs/promises"; const p = process.env.TREESEED_EXPORT_DIRECTORY + "/" + process.argv[1] + ".md"; await rename(process.argv[2] === "restore" ? p + ".held" : p, process.argv[2] === "restore" ? p : p + ".held");',
        pack.exportId, restore ? 'restore' : 'hold');
      const beforeFailure = await page.request.get(link.xmlUrl);
      shiftPack(false);
      try {
        let failedId: string;
        if (historicalVisual) {
          failedId = await holdBackupLock('historical-artifacts', async () => {
            const [start] = await Promise.all([
              page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/backups')),
              page.getByRole('button', { name: 'Create new backup' }).click(),
            ]);
            assert.equal(start.status(), 202);
            await expect(page).toHaveURL(/\?backup=xml_backup_[a-z0-9-]+$/);
            const activeId = new URL(page.url()).searchParams.get('backup')!;
            assert.notEqual(activeId, first.backupId);
            pinBackupRequest(activeId);
            await expect.poll(async () => (await read(context, 'getKnowledgeXmlBackup', { path: { backupId: activeId } })).state).toBe('creating');
            await page.goto('/work/admin/knowledge-exports?backup=' + activeId);
            await expect(page.getByRole('heading', { name: 'Creating backup' })).toBeVisible();
            await captureXml(page, 'backup-creating', 'Workspace backup administrator', 'Backup writing while the pinned snapshot remains readable');
            return activeId;
          });
        } else failedId = (await enqueue()).backupId;
        const check = () => read(context, 'getKnowledgeXmlBackup', { path: { backupId: failedId } });
        await expect.poll(async () => (await check()).state, { timeout: 20000 }).toBe('failed');
        const unchanged = await page.request.get(link.xmlUrl, { headers: { 'If-None-Match': beforeFailure.headers()['etag'] } });
        assert.equal(unchanged.status(), 304);
        if (process.env.TEAMSEED_XML_VISUAL_OUT) {
          await page.goto('/work/admin/knowledge-exports?backup=' + failedId);
          await expect(page.getByText('Backup failed', { exact: true })).toBeVisible();
          await captureXml(page, 'backup-failed', 'Workspace backup administrator', 'Failed backup with retained previous head');
        }
      } finally { shiftPack(true); }
      let retryId = '';
      if (process.env.TEAMSEED_XML_VISUAL_OUT) await holdBackupLock('historical-worker', async () => {
        const [retry] = await Promise.all([
          page.waitForResponse(response => response.request().method() === 'POST' && response.url().endsWith('/backups')),
          page.getByRole('button', { name: 'Retry backup' }).click(),
        ]);
        assert.equal(retry.status(), 202);
        await expect(page.getByText('Retry queued', { exact: true })).toBeVisible();
        retryId = new URL(page.url()).searchParams.get('backup') ?? '';
        assert.match(retryId, /^xml_backup_[a-z0-9-]+$/);
        pinBackupRequest(retryId);
        await captureXml(page, 'backup-retry', 'Workspace backup administrator', 'Failed backup retried while workspace worker is held');
      }); else retryId = (await enqueue()).backupId;
      let second = await ready(retryId);
      if (historicalVisual) {
        await pinBackupSnapshot(context, second.snapshot, historicalReference.retrySnapshotId, historicalReference.retryCutoff);
        second = await ready(retryId);
        assert.equal(second.snapshot.asOf, historicalReference.retryCutoff);
      }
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

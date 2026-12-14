import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { foundingAuditStack } from './founding-test-identity.mts';
import { enroll, firstDecision, prepare, read } from './founding-governance.mts';
import { captureXml } from '../visual/knowledge-xml-gate.mts';
import { sql } from '../visual/db.mts';

const dir = process.env.TEAMSEED_TEMPLATE_AUDIT_DIR;
const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const names = ['Delivery partners', 'Local shops', 'Members'];
const currentEdition = '<?xml version="1.0"?><knowledge xmlns="urn:teamseed:knowledge:1" version="1" profile="current_edition" snapshotId="sample" asOf="2026-12-13T15:30:00Z"><source>Riverbend Cooperative</source></knowledge>';

test('a fresh verified founder imports the exact released template and adopts its first regular decision', {
  skip: !dir || !origin || !process.env.TEAMSEED_AUDIT_PROJECT, timeout: 120000,
}, async () => {
  assert.ok(dir && origin);
  const release = JSON.parse(await readFile(join(dir, 'template.json'), 'utf8'));
  const bytes = await readFile(join(dir, 'template.xml'));
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  assert.equal(sha256, release.sha256);
  const provider = await import('../visual/scenarios/provider-fixture.mts');
  const account = await provider.addUser('teamseed', { nickname: 'template-founder' });
  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  try {
    const context = await browser.newContext({ baseURL: origin, timezoneId: 'America/New_York', locale: 'en-US',
      colorScheme: 'light', deviceScaleFactor: 1, viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const screenshot = async (state: string, fixture: string) => {
      await page.mouse.move(0, 0);
      await captureXml(page, state, 'Verified founder', fixture);
    };

    await page.goto('/setup');
    await page.getByRole('link', { name: 'Verify founding account' }).click();
    await provider.signIntoProvider(page, account);
    await page.getByLabel('Setup credential').fill(foundingAuditStack('exec', '-T', 'app', 'node', 'scripts/setup-credential.ts'));
    await page.getByRole('button', { name: 'Claim and continue' }).click();
    await expect(page.getByRole('heading', { name: 'Start your cooperative' })).toBeVisible();
    await screenshot('setup-start', 'Fresh claimed installation');
    await page.getByRole('radio', { name: /^Start from template/ }).check();
    await expect(page.getByRole('heading', { name: 'Start from template' })).toBeVisible();
    await screenshot('setup-template', 'Fresh claimed installation with template selected');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Choose a knowledge XML file' })).toBeVisible();
    await screenshot('setup-upload', 'Fresh claimed installation before upload');

    async function upload(buffer: Buffer, expected: number) {
      await page.getByLabel('Choose file').setInputFiles({ name: 'workspace.xml', mimeType: 'application/xml', buffer });
      const [response] = await Promise.all([
        page.waitForResponse(reply => reply.url().endsWith('/knowledge-imports') && reply.request().method() === 'POST'),
        page.getByRole('button', { name: 'Validate file' }).click(),
      ]);
      assert.equal(response.status(), expected, response.ok() ? undefined : await response.text());
      return response.json();
    }

    await upload(Buffer.from(currentEdition), 422);
    await expect(page.getByText('Current edition XML is for reading', { exact: true })).toBeVisible();
    await screenshot('setup-invalid', 'Current edition supplied to verified setup');
    assert.equal(sql('SELECT count(*) FROM governance_books'), '0');
    const preview = await upload(bytes, 201);
    assert.equal(preview.profile, 'template');
    assert.equal(preview.fileSha256, sha256);
    assert.deepEqual(preview.sampleRecords.filter((record: { kind: string }) => record.kind === 'chamber')
      .map((record: { title: string }) => record.title).sort(), names);
    await expect(page.getByRole('heading', { name: 'Review template' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Review template' })).toBeVisible();
    const checksum = page.getByText('SHA-256 checksum', { exact: true });
    await checksum.click();
    await expect(page.getByText(sha256, { exact: true })).toBeVisible();
    await checksum.click();
    await screenshot('setup-template-review', 'Validated XML from Riverbend private Revision 2 public release');

    // The server commits successfully but the browser loses the response.
    let commitStatus: number | undefined;
    await page.route('**/knowledge-imports/*/commit', async route => {
      commitStatus = (await route.fetch()).status();
      await route.abort('connectionreset');
    }, { times: 1 });
    await page.getByRole('button', { name: 'Start from template' }).click();
    await expect(page.getByRole('heading', { name: 'Resume import review' })).toBeVisible();
    assert.equal(commitStatus, 200);
    await page.getByRole('button', { name: 'Resume review' }).click();
    await expect(page.getByRole('heading', { name: 'Purpose & objectives' })).toBeVisible();
    await expect(page.getByText('Template added to your founding draft')).toBeVisible();
    await expect(page.locator('.mdxeditor')).toBeVisible();
    const clauses = page.getByText('Linked bylaw sections', { exact: true });
    await clauses.click();
    await expect(page.getByText('Local shops · 2.2 Local shops', { exact: true })).toBeVisible();
    await clauses.click();
    await screenshot('setup-template-complete', 'Template copied into an editable founding draft');

    const receipt = await read(context, 'getKnowledgeXmlImportReceipt', { path: { importId: preview.importId } });
    assert.equal(receipt.profile, 'template');
    assert.equal(receipt.fileSha256, sha256);
    const editing = await read(context, 'getInstallationSetup');
    assert.equal(editing.state, 'editing');
    assert.equal(editing.draft.purposeAndObjectives, undefined);
    assert.match(editing.draft.bylaws.bodyMarkdown, /Local shops may apply/);
    assert.equal(editing.configurationApproval, null);
    assert.equal(editing.votingConfiguration.rules.aggregation.method, 'chamber_consent');
    const chambers = editing.draft.chambers as { class: string; name: string; bylawSections: { bylawsDraftId: string; sectionId: string }[] }[];
    assert.deepEqual(chambers.map(chamber => chamber.name).sort(), names);
    for (const chamber of chambers) {
      assert.ok(!release.sourceChambers.includes(chamber.class));
      assert.equal(chamber.bylawSections[0].bylawsDraftId, editing.documentDrafts.bylaws);
      const importedSection = editing.draft.bylaws.sections.find((section: { id: string }) => section.id === chamber.bylawSections[0].sectionId);
      assert.ok(importedSection);
      assert.match(importedSection.title, new RegExp(chamber.name, 'i'));
    }
    async function writeSetup(path: string, method: 'PUT' | 'POST', data: object) {
      const response = await context.request.fetch('/api/v1/installation/setup/' + path, { method, data, headers: {
        Origin: origin!, 'X-CSRF-Token': editing.csrfToken, 'Idempotency-Key': randomUUID(),
      } });
      assert.equal(response.status(), 200, response.ok() ? undefined : await response.text());
      return response.json();
    }
    const saved = await writeSetup('draft', 'PUT', { expectedRevision: editing.revision, draft: { ...editing.draft,
      organizationName: 'Meadow Workshop Cooperative', purposeAndObjectives: {
        bodyMarkdown: 'Share workshop resources with our neighborhood.',
        objectives: [{ id: 'founding_objective_meadow', title: 'Provide workshop access', bodyMarkdown: 'Maintain an accessible shared workshop.' }],
      } } });
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', dateStyle: 'short' }).format(new Date());
    const approved = await writeSetup('draft', 'PUT', { expectedRevision: saved.revision, draft: saved.draft,
      ratifications: { bylaws: { draftId: saved.documentDrafts.bylaws, ratifiedOn: date, ratificationReference: 'Recorded by the Meadow founding assembly.' } },
      configurationApproval: { configurationId: saved.votingConfiguration.id, approvedOn: date, approvalReference: 'Approved the imported rules for Meadow.' },
    });
    const founded = await writeSetup('complete', 'POST', {
      expectedRevision: approved.revision, purposeAndObjectivesSha256: approved.purposeAndObjectivesSha256,
      bylawsDraftId: approved.documentDrafts.bylaws, chamberRegistrySha256: approved.chamberRegistrySha256,
      votingConfigurationId: approved.votingConfiguration.id, confirmRatified: true,
    });
    assert.equal(founded.organizationName, 'Meadow Workshop Cooperative');
    assert.deepEqual((await read(context, 'listDecisions')).items, []);
    const voters = [];
    const eligibleClasses = editing.votingConfiguration.rules.chambers.map((rule: { class: string }) => rule.class);
    assert.equal(eligibleClasses.length, 2);
    assert.ok(eligibleClasses.every(key => chambers.some(chamber => chamber.class === key)));
    for (const [index, key] of eligibleClasses.entries()) {
      voters.push(await enroll(browser, context, key, 'meadow-voter-' + (index + 1), provider));
    }
    const purpose = { ...founded.recordedInputs.purpose, title: 'Purpose' };
    const first = await prepare(context, purpose, {
      summary: 'Extend access to shared tools and workshop resources.',
      bodyMarkdown: 'Share workshop resources and make tools available to our neighborhood.',
    });
    assert.equal(first.preview.policy.id, founded.policy.versionId);
    assert.equal(first.preview.policy.rules.aggregation.method, 'chamber_consent');
    const { decision } = await firstDecision(context, first, voters, 'adopted', () => 'approve');
    assert.equal(decision.policyVersionId, founded.policy.versionId);
    assert.equal(decision.adoptedVersionId, first.candidate.id);
    assert.equal((await read(context, 'listDecisions')).items.length, 1);
    console.log('First regular decision', decision.id, 'pinned the template-founded policy', decision.policyVersionId);
  } finally {
    await browser.close();
  }
});

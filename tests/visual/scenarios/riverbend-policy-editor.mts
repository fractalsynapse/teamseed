import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralOperator, provisionNeutralParticipant } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mts';
import { sql } from '../db.mts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { documentId, editorPath, exactPath, labels, rules as baselineRules, sample, stageRiverbendPolicy, versionId } from './riverbend-voting-policy-fixture.mts';
import { verify } from './screen.mts';

visualEnvironment();
if (process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse' || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Use the neutral visual single-stack audit for the Riverbend policy editor.');
}

const slug = 'document-revision';
const role = 'policy editor';
const folder = `docs/split-mockups/phase-2${editorPath}`;
const mock = file => ({ 1440: `${folder}/${file}.png`, 390: `${folder}/${file}-mobile.png` });
const editionEndpoint = `/api/v1/documents/${documentId}/versions`;
const evaluationEndpoint = '/api/v1/voting-policy-evaluations';
const operator = await provisionNeutralOperator();
const applicant = await provisionNeutralParticipant({ firstName: 'Robin', lastName: 'Shah' });
const rules = { ...baselineRules, chambers: baselineRules.chambers.map(rule => ({ ...rule, approval: { ...rule.approval, basisPoints: 6000 } })) };
stageRiverbendPolicy(operator, { rename: false, policyRules: rules });
sql(`BEGIN;
  UPDATE authority_grants SET capabilities = capabilities || ARRAY['proposals:draft', 'proposals:submit']
    WHERE participant_id = '${operator.participantId}';
  INSERT INTO workspace_chambers (workspace_id, id, class, name, source, admission_mode, state, updated_at)
    SELECT workspace_id, 'chamber_' || seed.class, seed.class, seed.name, 'teamseed_invitation', 'administrator_review', seed.state, '2026-12-07T15:00:00Z'
    FROM installation_workspace CROSS JOIN (VALUES ('regional', 'Regional supporters', 'active'),
      ('former-committee', 'Former committee', 'archived')) AS seed(class, name, state);
  INSERT INTO chamber_revisions (workspace_id, class, revision, name, state, admission_mode, recorded_at)
    SELECT workspace_id, class, revision, name, state, admission_mode, updated_at
    FROM workspace_chambers WHERE class IN ('regional', 'former-committee');
COMMIT;`);

const decisionRule = page => page.getByRole('combobox', { name: 'Decision rule', exact: true });
const chamberPicker = page => page.getByRole('combobox', { name: 'Chamber to edit', exact: true });
const row = (page, name) => page.getByRole('region', { name: 'Chambers in this draft' }).getByRole('listitem').filter({ has: page.getByText(name, { exact: true }) });
const required = (page, name) => row(page, name).getByRole('checkbox', { name: `${name} required` });
const showSample = page => page.getByRole('button', { name: 'Test draft with sample votes' }).click();
const sandbox = page => page.getByRole('region', { name: 'Draft policy sandbox' });
const leaveSample = page => sandbox(page).getByRole('button', { name: 'Edit draft rules' }).click();
const capture = { async prepareImage(page) {
  await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
  await page.mouse.move(0, 0);
} };

async function checkBase(page) {
  await expect(page.getByRole('heading', { name: 'Propose voting policy revision', level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Governing base v2' })).toHaveAttribute('href', exactPath);
  await expect(page.getByRole('link', { name: '← Voting policy' })).toHaveAttribute('href', '/work/admin/policies');
  await expect(page.getByRole('navigation', { name: 'Workspace', includeHidden: true }).getByRole('link', { name: 'Knowledge', includeHidden: true })).toHaveAttribute('aria-current', 'location');
  await expect(page.getByRole('textbox', { name: /Policy document text/ })).toHaveValue('This policy defines participation and approval rules for each included chamber.');
  const add = page.getByLabel('Add active chamber');
  await expect(add.getByRole('option', { name: 'Regional supporters' })).toHaveCount(1);
  await expect(add.getByRole('option', { name: /Former committee|Delivery partners/ })).toHaveCount(0);
}

async function testSample(page, expected) {
  await showSample(page);
  const panel = sandbox(page);
  await expect(panel.getByRole('heading', { name: 'Test draft rules', exact: true })).toBeVisible();
  await expect(panel.getByRole('status')).toContainText('One or more chambers missed quorum.');
  await panel.getByRole('button', { name: 'Edit sample votes' }).click();
  for (const { name, eligible } of sample) {
    const group = panel.getByRole('group', { name, exact: true });
    await group.getByLabel('Eligible slots').fill(String(eligible));
    await group.getByLabel('Approve', { exact: true }).fill(String(eligible / 2));
  }
  const pending = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === evaluationEndpoint);
  await panel.getByRole('button', { name: 'Test policy', exact: true }).click();
  const response = await pending;
  expect(response.status()).toBe(200);
  expect(await response.json()).toMatchObject({ sandbox: true, outcome: 'adopted' });
  expect(response.request().postDataJSON().rules.aggregation).toMatchObject(expected);
  await expect(panel.getByRole('status')).toContainText('Adopted in this test');
  await leaveSample(page);
}

async function saveDraft(page, expected) {
  const pending = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === editionEndpoint);
  const editionPrefix = exactPath.slice(0, exactPath.lastIndexOf('/') + 1);
  const opensSavedEdition = page.waitForURL(url => url.pathname.startsWith(editionPrefix));
  await page.getByRole('button', { name: 'Save draft', exact: true }).filter({ visible: true }).click();
  const response = await pending;
  expect(response.status()).toBe(201);
  await opensSavedEdition;
  const candidatePath = new URL(page.url()).pathname;
  const candidateId = candidatePath.slice(editionPrefix.length);
  const saved = await page.request.get(`${editionEndpoint}/${candidateId}`);
  expect(saved.status()).toBe(200);
  const candidate = await saved.json();
  expect(candidate).toMatchObject({ id: candidateId, path: candidatePath, status: 'draft', votingRules: { aggregation: expected } });
  expect(candidate.number).toBeGreaterThan(2);
  await checkGoverningPolicy(page);
  return candidate;
}

async function checkGoverningPolicy(page) {
  const governing = await page.request.get(`${editionEndpoint}/${versionId}`);
  expect(governing.status()).toBe(200);
  expect(await governing.json()).toMatchObject({ number: 2, status: 'in_force', votingRules: rules, votingChamberLabels: labels });
}

const rows = await verify({ slug, variant: 'riverbend-policy-editor', desktopContext: true, mobileHeight: 854,
  async authenticate(page, destination, actorRole) {
    await page.goto(destination);
    await enterNeutralProvider(page);
    await completeNeutralSignIn(page, actorRole === role ? operator : applicant);
    await expect(page).toHaveURL(destination);
  },
  cases: [
    { state: 'five-weighted-chambers', role, path: editorPath, mockup: mock('policy-weighted'), ...capture,
      async check(page) {
        await checkBase(page);
        await expect(decisionRule(page)).toHaveValue('weighted_class_share');
        await chamberPicker(page).selectOption('delivery-partners');
        const weight = page.getByLabel('Relative chamber weight');
        await expect(weight).toHaveValue('0.10');
        await weight.fill('0.20');
        await expect(row(page, 'Delivery partners')).toContainText('18.18%');
        await weight.fill('0.10');
        await expect(row(page, 'Delivery partners')).toContainText('10%');
      },
      async after(page) {
        await page.locator('summary').filter({ hasText: /^Voting settings$/ }).click();
        await expect(page.getByLabel('Combined approval (%)')).toHaveValue('60');
        await expect(page.getByLabel('Aggregate tally visibility')).toBeVisible();
        await page.locator('summary').filter({ hasText: /^Selected chamber settings$/ }).click();
        await expect(page.getByLabel('Quorum (%)')).toHaveValue('50');
        await page.locator('summary').filter({ hasText: /^Sections and document details$/ }).click();
        await expect(page.getByLabel('Section to edit')).toBeVisible();
        await page.locator('summary').filter({ hasText: /^Review handoff$/ }).click();
        await expect(page.getByRole('button', { name: 'Send for review' })).toBeVisible();
        await testSample(page, { method: 'weighted_class_share', classWeights: expect.arrayContaining(rules.aggregation.classWeights) });
        await page.getByLabel('Add active chamber').selectOption('regional');
        await expect(row(page, 'Regional supporters')).toHaveCount(1);
        await expect(chamberPicker(page)).toHaveValue('regional');
        await saveDraft(page, { method: 'weighted_class_share', classWeights: [...rules.aggregation.classWeights.filter(item => item.class !== 'delivery-partners'),
          { class: 'delivery-partners', weight: '0.10' }, { class: 'regional', weight: '0.10' }] });
      },
    },
    { state: 'five-consent-chambers', role, path: editorPath, mockup: mock('policy-consent'), ...capture,
      async check(page) {
        await checkBase(page);
        await decisionRule(page).selectOption('chamber_consent');
        await chamberPicker(page).selectOption('delivery-partners');
        for (const { name } of labels.filter(item => item.class !== 'delivery-partners')) await required(page, name).uncheck();
        await expect(required(page, 'Delivery partners')).toBeChecked();
        await expect(page.getByLabel('Chambers required for consent')).toHaveValue('Delivery partners');
      },
      async after(page) {
        const expected = { method: 'chamber_consent', requiredClasses: ['delivery-partners'] };
        await testSample(page, expected);
        await decisionRule(page).selectOption('weighted_class_share');
        await expect(row(page, 'Delivery partners')).toContainText('10%');
        await decisionRule(page).selectOption('chamber_consent');
        await expect(required(page, 'Delivery partners')).toBeChecked();
        await expect(required(page, 'Local shops')).not.toBeChecked();
        const draft = await saveDraft(page, expected);
        await page.goto(`${editorPath}?${new URLSearchParams({ draftVersionId: draft.id })}`);
        await expect(page.locator('.focused-policy-amendment .workspace-heading')).toContainText(`· v${draft.number} draft`);
        await page.locator('summary').filter({ hasText: /^Review handoff$/ }).click();
        await page.getByLabel('Why propose this change?').fill('Require consent from Delivery partners before adopting a change.');
        await page.getByRole('button', { name: 'Send for review' }).click();
        const receipt = page.getByRole('region', { name: 'In review' });
        await expect(receipt.getByRole('heading')).toHaveText(/Version \d+ sent for review/);
        await expect(receipt.getByRole('link', { name: 'View review' })).toBeVisible();
        const { draftVersionId, proposalId } = Object.fromEntries(new URL(page.url()).searchParams);
        expect(draftVersionId).toBeTruthy();
        expect(proposalId).toBeTruthy();
        const pending = await page.request.get(`/api/v1/proposals/${proposalId}?${new URLSearchParams({ candidateVersionId: draftVersionId })}`);
        expect(pending.status()).toBe(200);
        expect(await pending.json()).toMatchObject({ proposal: { id: proposalId, state: 'in_review', candidateVersionId: draftVersionId },
          comparison: { candidateVersion: { votingRules: { aggregation: expected } } } });
        await checkGoverningPolicy(page);
      },
    },
    { state: 'unauthorized-policy-editor', role: 'verified applicant', path: editorPath, status: 404,
      async check(page) { await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible(); },
    },
  ],
});

const entry = (await readCatalog()).find(item => item.id === slug);
const screens = entry.screens.filter(({ file }) => file.startsWith(folder + '/'));
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
const report = evaluatePage({ ...entry, screens }, rows, true, exceptions);
await writeReport([report]);
if (!report.closes) process.exitCode = 1;

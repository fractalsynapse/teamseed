import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralOperator, provisionNeutralParticipant } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mjs';
import { sql } from '../db.mjs';
import { evaluatePage, writeReport } from '../report.mjs';
import { visualEnvironment } from '../session.mjs';
import { documentId, exactPath, labels, renamedChamber, rules, stageRiverbendPolicy, versionId } from './riverbend-voting-policy-fixture.mjs';
import { verify, verifyCopiedCitation } from './screen.mjs';

visualEnvironment();
if (process.env.TEAMSEED_DEMO_WORKSPACE_ID || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Use the neutral visual single-stack audit for the Riverbend policy edition.');
}

const slug = 'document-version';
const role = 'authorized member';
const operatorRole = 'policy operator';
const endpoint = `/api/v1/documents/${documentId}/versions/${versionId}`;
const folder = `docs/split-mockups/phase-2${exactPath}`;
const citation = `teamseed://documents/${documentId}/versions/${versionId}`;
const operator = await provisionNeutralOperator();
const member = await provisionNeutralParticipant({ firstName: 'Maya', lastName: 'Ortiz' });
const applicant = await provisionNeutralParticipant({ firstName: 'Robin', lastName: 'Shah' });
stageRiverbendPolicy(operator);
sql(`INSERT INTO authority_grants (id, workspace_id, participant_id, capabilities, issued_by, reason)
  SELECT 'visual_riverbend_policy_reader', workspace_id, '${member.participantId}',
    ARRAY['workspace:read','knowledge:read','knowledge:export','proposals:read','progress:read'], 'audit-fixture', 'Disposable audit'
  FROM installation_workspace;`);

const rows = await verify({ slug, variant: 'riverbend-policy-edition', desktopContext: true, mobileHeight: 854,
  async authenticate(page, destination, actorRole) {
    await page.goto(destination);
    await enterNeutralProvider(page);
    const account = actorRole === operatorRole ? operator : actorRole === role ? member : applicant;
    await completeNeutralSignIn(page, account);
    await expect(page).toHaveURL(destination);
  },
  cases: [
    { state: 'policy-edition-after-rename', role, path: exactPath,
      mockup: { 1440: `${folder}/policy-exact.png`, 390: `${folder}/policy-exact-mobile.png` },
      async check(page) {
        const response = await page.request.get(endpoint);
        expect(response.status()).toBe(200);
        expect(await response.json()).toMatchObject({ id: versionId, number: 2, citationUri: citation,
          votingChamberLabels: labels, votingRules: rules });
        await expect(page.getByRole('heading', { name: 'Cooperative voting policy', level: 1 })).toBeVisible();
        await expect(page.getByText('Exact edition · v2', { exact: true })).toBeVisible();
        await expect(page.getByText('Delivery partners', { exact: true })).toBeVisible();
        await expect(page.getByText(renamedChamber, { exact: true })).toHaveCount(0);
        await expect(page.getByRole('link', { name: '← Knowledge', exact: true })).toHaveAttribute('href', '/work/knowledge');
        await expect(page.getByText('At least 60% combined approval')).toBeVisible();
        await expect(page.getByText('At least 50% of eligible slots in every chamber')).toBeVisible();
        await expect(page.getByRole('link', { name: /Draft an amendment|Test with sample votes/ })).toHaveCount(0);
      },
      async after(page) {
        const full = page.locator('summary').filter({ hasText: 'Full document' });
        if (await full.isVisible()) await full.click();
        await expect(page.getByText('This policy defines participation and approval rules for each included chamber.')).toBeVisible();
        await expect(page.getByRole('link', { name:'Version history' })).toHaveAttribute('href', `/work/knowledge/${documentId}?tab=versions`);
        await verifyCopiedCitation(page, page, citation);
      },
    },
    { state: 'operator-sandbox-from-exact-edition', role: operatorRole, path: exactPath,
      async check(page) {
        const sandbox = page.getByRole('link', { name: 'Test with sample votes' });
        await expect(sandbox).toHaveAttribute('href', '/work/admin/policies?test=1');
        await sandbox.click();
        await expect(page.getByRole('heading', { name: 'Test voting rules', level: 1 })).toBeVisible();
      },
    },
    { state: 'unauthorized-policy-edition', role: 'verified applicant', path: exactPath, status: 404,
      async check(page) {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        expect([403, 404]).toContain((await page.request.get(endpoint)).status());
      },
    },
  ],
});

const entry = (await readCatalog()).find(item => item.id === slug);
const screens = entry.screens.filter(({ file }) => file.startsWith(folder + '/'));
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
const report = evaluatePage({ ...entry, screens }, rows, true, exceptions);
await writeReport([report]);
if (!report.closes) process.exitCode = 1;

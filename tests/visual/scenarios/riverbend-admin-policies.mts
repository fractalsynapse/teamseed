import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralOperator, provisionNeutralParticipant } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { documentId, editorPath, exactPath, labels, renamedChamber, rules, sample, stageRiverbendPolicy, versionId } from './riverbend-voting-policy-fixture.mts';
import { verify } from './screen.mts';

visualEnvironment();
if (process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse' || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Use the neutral visual single-stack audit for Riverbend voting policy.');
}

const slug = 'admin-policies';
const role = 'policy operator';
const path = '/work/admin/policies';
const sandboxPath = `${path}?test=1`;
const endpoint = '/api/v1/voting-policy-evaluations';
const folder = 'docs/split-mockups/phase-2/work/admin/policies';
const mock = file => ({ 1440: `${folder}/${file}.png`, 390: `${folder}/${file}-mobile.png` });
const chamber = (page, name) => page.getByRole('group', { name, exact: true });
const operator = await provisionNeutralOperator();
const participant = await provisionNeutralParticipant({ firstName: 'Robin', lastName: 'Shah' });
stageRiverbendPolicy(operator);

async function read(page, route) {
  const response = await page.request.get('/api/v1' + route);
  expect(response.status()).toBe(200);
  return response.json();
}
const policy = page => read(page, `/voting-policies/${versionId}`);

async function evaluate(page, outcome) {
  const completed = page.waitForResponse(res => res.request().method() === 'POST' && new URL(res.url()).pathname === endpoint);
  await page.getByRole('button', { name: 'Test policy', exact: true }).click();
  const response = await completed;
  expect(response.status()).toBe(200);
  const result = await response.json();
  expect(result).toMatchObject({ outcome, sandbox: true });
  expect(result.classTallies.find(item => item.class === 'delivery-partners').chamberName).toBe(renamedChamber);
  expect(response.request().postDataJSON().rules).toEqual(rules);
}

const rows = await verify({ slug, variant: 'riverbend-voting-policy', desktopContext: true, mobileHeight: 854,
  async authenticate(page, destination, actorRole) {
    await page.goto(destination);
    await enterNeutralProvider(page);
    await completeNeutralSignIn(page, actorRole === role ? operator : participant);
    await expect(page).toHaveURL(destination);
  },
  cases: [
    { state: 'adopted-five-chamber-policy', role, path, mockup: mock('policy-current'),
      async check(page) {
        const { items } = await read(page, '/voting-policies');
        expect(items).toEqual([expect.objectContaining({ id: versionId, documentId, state: 'effective', chamberLabels: labels, rules })]);
        const exact = await read(page, `/documents/${documentId}/versions/${versionId}`);
        expect(exact).toMatchObject({ id: versionId, number: 2, votingChamberLabels: labels });
        const entries = page.getByRole('region', { name: 'Chambers in this edition' }).getByRole('listitem');
        await expect(entries).toHaveCount(5);
        for (const [index, label] of labels.entries()) await expect(entries.nth(index)).toContainText(label.name);
        await expect(page.getByRole('link', { name: 'Read cooperative voting policy v2' })).toHaveAttribute('href', exactPath);
        await expect(page.getByRole('link', { name: 'Propose revision' })).toHaveAttribute('href', editorPath);
        await expect(page.getByRole('link', { name: 'Test with sample votes' })).toHaveAttribute('href', sandboxPath);
      },
      async after(page) {
        await page.getByRole('link', { name: 'Read cooperative voting policy v2' }).click();
        await expect(page).toHaveURL(exactPath);
        await expect(page.getByRole('heading', { name: 'Cooperative voting policy', level: 1 })).toBeVisible();
        await page.goto(path);
        await page.getByRole('link', { name: 'Propose revision' }).click();
        await expect(page).toHaveURL(editorPath);
        await expect(page.getByRole('heading', { name: 'Propose voting policy revision', level: 1 })).toBeVisible();
      },
    },
    { state: 'five-chamber-sample', role, path: sandboxPath, mockup: mock('policy-sandbox'),
      async check(page) {
        await expect(page.getByRole('heading', { name: 'Test voting rules', level: 1 })).toBeVisible();
        await expect(page.getByText('Sample votes · Cooperative voting policy · v2 · In force')).toBeVisible();
        for (const { name, eligible } of sample) {
          await chamber(page, name).getByLabel('Eligible slots').fill(String(eligible));
          await chamber(page, name).getByLabel('Approve', { exact: true }).fill(String(eligible / 2));
        }
        await evaluate(page, 'adopted');
        const result = page.getByRole('region', { name: 'Sample electorate' });
        await expect(result.getByRole('listitem')).toHaveCount(5);
        for (const { name, eligible } of sample) {
          const row = result.getByRole('listitem').filter({ hasText: name });
          await expect(row).toContainText(`${eligible} eligible`);
          await expect(row).toContainText('Quorum met');
        }
      },
      async after(page) {
        const original = await policy(page);
        await page.getByRole('button', { name: 'Edit sample votes' }).click();
        await expect(chamber(page, 'Delivery partners').getByLabel('Eligible slots')).toHaveValue('2');
        await chamber(page, 'Delivery partners').getByLabel('Eligible slots').fill('10');
        await evaluate(page, 'no_quorum');
        await expect(page.getByRole('region', { name: 'Sample electorate' }).getByRole('listitem')
          .filter({ hasText: 'Delivery partners' })).toContainText('Below quorum');
        expect(await policy(page)).toEqual(original);
      },
    },
    { state: 'unauthorized-sandbox', role: 'verified applicant', path: sandboxPath, status: 404,
      async check(page) {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        expect((await page.request.get(`/api/v1/voting-policies/${versionId}`)).status()).toBe(403);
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

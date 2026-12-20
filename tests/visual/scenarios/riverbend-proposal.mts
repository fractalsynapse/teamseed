import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { sandboxMcpClient } from '../../acceptance/live-clients.ts';
import { provisionNeutralMcpToken } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mts';
import { sql } from '../db.mts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { argumentTitle as title, oldChamber, restrictionReason as reason, stageRiverbendArgument } from './riverbend-argument-fixture.mts';
import { signInRiverbend } from './riverbend-ballot-fixture.mts';
import { renamedChamber } from './riverbend-voting-policy-fixture.mts';
import { verify } from './screen.mts';

const { origin } = visualEnvironment();
if (process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse' || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Use the neutral visual single-stack audit for the Riverbend proposal.');
}

const slug = 'proposal';
const folder = 'docs/split-mockups/phase-2/work/governance/proposals/prop_delivery';

const browser = await chromium.launch();
let states;
try {
  const { proposal, candidate, argument, params, revision, operator, representative, applicant, moderator, member } = await stageRiverbendArgument(browser);
  sql(`INSERT INTO authority_grants (id, workspace_id, participant_id, capabilities, issued_by, reason)
    SELECT 'authority_riverbend_proposal_agent', workspace_id, '${representative.participantId}', ARRAY['agents:manage'], 'audit-fixture', 'Disposable audit'
    FROM installation_workspace;`);
  const summaryPath = `${proposal.path}?${new URLSearchParams({ tab: 'arguments', candidateVersionId: candidate.id })}`;

  await member.page.goto(summaryPath);
  await member.page.getByRole('link', { name: 'Argue against', exact: true }).click();
  await expect(member.page.getByText(`Posted as Maya Ortiz · ${renamedChamber} member.`)).toBeVisible();
  const roles = { moderator: operator, 'authorized member': representative, 'verified applicant': applicant };
  states = await verify({ slug, variant: 'riverbend-moderation', desktopContext: true, partialRaster: false, mobileHeight: 854,
    authenticate: (page, destination, role) => signInRiverbend(page, destination, roles[role]), cases: [
      { state: 'argument-after-rename', role: 'moderator', path: argument.path, viewportCapture: true,
        mockup: { 1440: `${folder}/moderation.png`, 390: `${folder}/moderation-mobile.png` },
        async check(page) {
          const dialog = reader(page);
          await expect(dialog.locator('time[data-argument-byline]')).toHaveText(`Maya Ortiz · ${oldChamber} member · Dec 12, 2026`);
          await openRestriction(page);
          await expect(dialog.getByRole('button', { name: 'Restrict visibility', exact: true })).toBeDisabled();
          await dialog.getByRole('heading', { name: title, exact: true }).focus();
        },
        async after(page) {
          const dialog = reader(page);
          await dialog.getByRole('button', { name: 'Keep visible' }).click();
          await expect(dialog.getByRole('button', { name: 'Manage visibility' })).toBeFocused();
          await page.keyboard.press('Escape');
          await expect(dialog).toBeHidden();
          expect(new URL(page.url()).searchParams.get('tab')).toBe('arguments');
        },
      },
      { state: 'member-reads-frozen-byline', role: 'authorized member', path: argument.path,
        async check(page) {
          await expect(reader(page).locator('time[data-argument-byline]')).toContainText(oldChamber);
          await expect(reader(page).getByRole('button', { name: 'Manage visibility' })).toHaveCount(0);
        },
      },
      { state: 'applicant-cannot-read-proposal', role: 'verified applicant', path: argument.path, status: 404,
        async check(page) { await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible(); },
      },
    ] });

  const { client, transport } = sandboxMcpClient(await provisionNeutralMcpToken());
  const grant = await member.write('createAgentGrant', { agentId: 'sponsored-drafter', scopes: ['arguments:read'],
    targetIds: [candidate.documentId], expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() }, {}, 201);
  try {
    await client.connect(transport);
    const readAsAgent = () => client.callTool({ name: 'teamseed_get_argument', arguments: { ...params, ...revision } });
    expect((await readAsAgent()).structuredContent).toMatchObject({ ok: true, result: { argument } });
    await moderator.page.goto(argument.path);
    const dialog = reader(moderator.page);
    await openRestriction(moderator.page);
    await dialog.getByLabel('Reason recorded in Audit').fill(reason);
    await dialog.getByRole('button', { name: 'Restrict visibility', exact: true }).click();
    await expect(dialog.getByText('Restricted visibility', { exact: true })).toBeVisible();
    await expect(dialog.locator('time[data-argument-byline]')).not.toContainText('Maya Ortiz');
    const { items } = await moderator.read('listAuditEvents', {}, new URLSearchParams({ argumentId: argument.id }));
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ chamberName: oldChamber, reason, target: { id: argument.id, versionId: argument.argumentRevisionId } });
    await member.page.goto(argument.path);
    await expect(reader(member.page)).toBeHidden();
    expect((await readAsAgent()).structuredContent).toMatchObject({ ok: false });
    await dialog.getByRole('link', { name: 'View argument audit history' }).click();
    await expect(moderator.page).toHaveURL(new URL(`/work/admin/audit?argumentId=${argument.id}`, origin).href);
  } finally {
    await client.close();
    await member.write('revokeAgentGrant', { expectedRevision: grant.revision, reason: 'End the argument read fixture.' }, { grantId: grant.id });
  }
} finally {
  await browser.close();
}

function reader(page) { return page.getByRole('dialog', { name: title, exact: true }); }
async function openRestriction(page) {
  const dialog = reader(page);
  await dialog.getByRole('button', { name: 'Manage visibility' }).click();
  await expect(dialog.getByRole('heading', { name: 'Restrict visibility for this argument?' })).toBeVisible();
}

const entry = (await readCatalog()).find(item => item.id === slug);
const screens = entry.screens.filter(({ file }) => file.startsWith(folder + '/'));
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
const report = evaluatePage({ ...entry, screens }, states, true, exceptions);
await writeReport([report]);
if (!report.closes) process.exitCode = 1;

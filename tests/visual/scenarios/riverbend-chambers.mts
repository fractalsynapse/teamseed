import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';
import { readCatalog } from '../catalog.mts';
import { sql } from '../db.mts';
import { markExistingRead } from '../notice-count-fixture.mts';
import { withReferenceTime } from '../reference-time.mts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { signInRiverbend, stageRiverbendProposal } from './riverbend-ballot-fixture.mts';
import { stageRiverbendHistoricDecision } from './riverbend-historic-decision-fixture.mts';
import { renamedChamber } from './riverbend-voting-policy-fixture.mts';
import { verify } from './screen.mts';

visualEnvironment();
if (process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse' || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Use the neutral visual single-stack runner for the Riverbend chamber directory.');
}

const { representative, applicant, operator, proposal } = await stageRiverbendProposal();
const directory = '/work/governance/chambers';
const delivery = directory + '/chamber_delivery-partners';
const archiveTime = '2026-12-18T15:00:00.000Z';
const prefix = 'docs/split-mockups/phase-2' + directory + '/member-directory';
sql(`BEGIN;
  UPDATE proposals SET state = 'draft' WHERE id = '${proposal.id}';
  UPDATE workspace_chambers SET name = '${renamedChamber}', revision = 2, updated_at = '2026-12-08T14:00:00Z'
    WHERE class = 'delivery-partners';
  INSERT INTO workspace_chambers (workspace_id,id,class,name,state,source,admission_mode,updated_at)
    SELECT workspace_id,'chamber_launch','launch','Launch partners','archived','teamseed_invitation','administrator_review','${archiveTime}'
    FROM installation_workspace;
  INSERT INTO chamber_revisions (workspace_id,class,revision,name,state,admission_mode,recorded_at)
    SELECT workspace_id,class,revision,name,state,admission_mode,updated_at FROM workspace_chambers WHERE class IN ('delivery-partners','launch');
  ${markExistingRead(representative.participantId)}
COMMIT;`);
const activeDecision = stageRiverbendHistoricDecision({ id:'dec_delivery', title:'Delivery scheduling guide', chamber:'delivery-partners',
  name:'Delivery partners', effectiveAt:'2026-12-16T22:15:00.000Z', operator });
const archivedDecision = stageRiverbendHistoricDecision({ id:'dec_launch_pilot', title:'Pilot enrollment guide', chamber:'launch',
  name:'Launch partners', effectiveAt:'2026-12-11T15:00:00.000Z', operator });

const page = 'chambers';
const people = { representative, 'verified applicant': applicant };
const authenticate = (browser, destination, role) => signInRiverbend(browser, destination, people[role]);
const captures = await verify({ slug: page, variant:'riverbend-directory', desktopContext:true, mobileHeight:844, authenticate,
  cases:[
    { state:'renamed-chamber', role:'representative', path:directory, mockup:{1440:prefix + '.png',390:prefix + '-mobile.png'},
      async check(page) {
        const list = page.getByRole('list', { name:'Cooperative chambers' });
        await expect(list.getByRole('link')).toHaveText(['Community members', 'Contributors', 'Food producers', 'Local shops', renamedChamber]);
        await expect(list.getByText('Northline Logistics · Authorized representative', { exact:true })).toBeVisible();
        await expect(list.getByText('Member', { exact:true })).toHaveCount(1);
        await expect(list.getByRole('link', { name:'Launch partners' })).toHaveCount(0);
        await expect(list.getByRole('link', { name:renamedChamber })).toHaveAttribute('href', delivery);
        const response = await page.request.get('/api/v1/chambers');
        expect(response.status()).toBe(200);
        expect((await response.json()).items.map(chamber => chamber.class)).toEqual(['community','contributors','food','shops','delivery-partners']);
      },
      async after(page) {
        await page.getByRole('link', { name:renamedChamber }).click();
        await expect(page).toHaveURL(delivery);
        await expect(page.getByRole('heading', { name:renamedChamber, level:1 })).toBeVisible();
      },
    },
    { state:'no-workspace-access', role:'verified applicant', path:directory, status:404, async check(page) {
      await expect(page.getByRole('heading', { name:'Page not found' })).toBeVisible();
      expect((await page.request.get('/api/v1/chambers')).status()).toBe(403);
    }},
  ],
});

function detailCase(state, chamberId, reference, chamberName, frozenName, decision, archived = false) {
  const referencePath = `docs/split-mockups/phase-2${directory}/${chamberId}/${reference}`;
  return { state, role:'representative', path:`${directory}/${chamberId}`,
    mockup: {1440:referencePath + '.png',390:referencePath + '-mobile.png'},
    async check(page) {
      await expect(page.getByRole('heading', { name:chamberName, level:1 })).toBeVisible();
      const activity = page.getByRole('region', { name:'Visible activity' });
      await expect(activity.getByText(`Adopted · Candidate v2 · ${frozenName} at ballot opening`)).toBeVisible();
      await expect(activity.getByRole('link', { name:decision.title })).toHaveAttribute('href', decision.path);
      const response = await page.request.get(`/api/v1/chambers/${chamberId}`);
      expect(response.status()).toBe(200);
      const result = await response.json();
      expect(result.visibleActivity).toContainEqual(expect.objectContaining({
        title:decision.title, candidateNumber:2, chamberName:frozenName, path:decision.path,
      }));
      if (archived) {
        expect(result.chamber).toMatchObject({ state:'archived', archivedAt:archiveTime });
        await expect(page.getByRole('main').locator('time')).toHaveAttribute('datetime', archiveTime);
      } else {
        await expect(page.getByText('You act for Northline Logistics for this holding.')).toBeVisible();
      }
    },
    async after(page) {
      await page.getByRole('region', { name:'Visible activity' }).getByRole('link', { name:decision.title }).click();
      await expect(page).toHaveURL(decision.path);
    },
  };
}
const detail = 'chamber';
const detailCaptures = await withReferenceTime(archiveTime, () => verify({
  slug:detail, variant:'riverbend-chamber-detail', desktopContext:true, mobileHeight:844, authenticate,
  cases:[
    detailCase('renamed-chamber','chamber_delivery-partners','member-chamber',renamedChamber,'Delivery partners',activeDecision),
    detailCase('archived-launch','chamber_launch','member-archived','Launch partners','Launch partners',archivedDecision,true),
  ],
}));
const catalog = await readCatalog();
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
const reports = [[page, captures], [detail, detailCaptures]].map(([id, rows]) => {
  const entry = catalog.find(item => item.id === id);
  const screens = entry.screens.filter(({ file }) => file.startsWith('docs/split-mockups/phase-2/'));
  return evaluatePage({ ...entry, screens }, rows, true, exceptions);
});
await writeReport(reports);
if (reports.some(report => !report.closes)) process.exitCode = 1;

import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralOperator } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mjs';
import { evaluatePage, writeReport } from '../report.mjs';
import { visualEnvironment } from '../session.mjs';
import { withReferenceTime } from '../reference-time.mjs';
import { sql } from '../db.mjs';
import { verify } from './screen.mjs';
import { supplierFixture } from '../../../packages/knowledge/src/fixtures.ts';

visualEnvironment();
if (process.env.TEAMSEED_FIXTURE_PROFILE || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Use the neutral visual single-stack runner for Riverbend chamber administration.');
}

const home = '/work/admin/chambers';
const delivery = home + '/chamber_delivery-partners';
const launch = home + '/chamber_launch';
const mockups = 'docs/split-mockups/phase-2';
const operator = await provisionNeutralOperator();
const options = ['Community members', 'Contributors', 'Delivery partners', 'Food producers', 'Local shops', 'Launch partners'];
const keys = ['community','contributors','delivery-partners','food','shops','launch'];
const active = '2026-12-07T15:00:00Z';
const archiveTime = '2026-12-18T15:00:00Z';
const { rules: baseline } = supplierFixture().documents.votingPolicy;
const policyRules = classes => ({ ...baseline,
  chambers: classes.map(key => ({ ...baseline.chambers[0], class: key })),
  aggregation: { method: 'chamber_consent', requiredClasses: classes },
});
const policyContent = classes => JSON.stringify({ title: 'Cooperative voting policy', bodyMarkdown: 'Participation rules',
  summary: 'Riverbend voting rules', links: [], measureTargets: [], votingRules: policyRules(classes) });

sql(`INSERT INTO workspace_chambers (workspace_id,id,class,name,source,admission_mode,updated_at)
  SELECT workspace_id, 'chamber_' || seed.key, seed.key, seed.name, 'teamseed_invitation', seed.admission, '${active}'
  FROM installation_workspace CROSS JOIN (VALUES
    ${options.map((name, index) => `('${keys[index]}','${name}','${index === 2 ? 'recorded_governance_decision' : 'administrator_review'}')`).join(',')}
  ) seed(key,name,admission)
  ON CONFLICT (workspace_id,class) DO NOTHING;
  INSERT INTO chamber_revisions (workspace_id,class,revision,name,state,admission_mode,recorded_at)
    SELECT workspace_id,class,revision,name,state,admission_mode,updated_at FROM workspace_chambers ON CONFLICT DO NOTHING;
  INSERT INTO governance_books (id,workspace_id,document_type,title,visibility)
    SELECT 'doc_riverbend_voting_policy',workspace_id,'policy','Cooperative voting policy','organization'
    FROM installation_workspace ON CONFLICT DO NOTHING;
  INSERT INTO governance_editions (id,document_id,number,created_at,content) VALUES
    ('ver_riverbend_policy_2','doc_riverbend_voting_policy',2,'${active}',
      '${policyContent(keys.slice(0,5))}'),
    ('ver_riverbend_policy_3','doc_riverbend_voting_policy',3,'${active}',
      '${policyContent(['delivery-partners'])}')
    ON CONFLICT DO NOTHING;
  INSERT INTO cooperative_voting_policies SELECT workspace_id,'doc_riverbend_voting_policy' FROM installation_workspace ON CONFLICT DO NOTHING;
  INSERT INTO governance_adoptions VALUES ('doc_riverbend_voting_policy','ver_riverbend_policy_2','fixture_riverbend_adoption_2','${active}')
    ON CONFLICT DO NOTHING;
  INSERT INTO memberships (id,workspace_id,participant_id,class,state,source,effective_at)
    SELECT 'holder_' || n, workspace_id,'person_' || n, 'delivery-partners','active','teamseed_invitation','${active}'
    FROM installation_workspace CROSS JOIN generate_series(1,3) AS n ON CONFLICT DO NOTHING;
  INSERT INTO membership_invitations (id,workspace_id,email,class,issued_by,expires_at,state)
    SELECT 'invite_fixture_delivery',workspace_id,'delivery-fixture@example.invalid','delivery-partners','audit','2099-12-30T12:00:00Z','pending'
    FROM installation_workspace ON CONFLICT DO NOTHING;
`);

async function authenticate(page, destination) {
  await page.goto(destination);
  await enterNeutralProvider(page);
  await completeNeutralSignIn(page, operator);
  await expect(page).toHaveURL(destination);
}

const fixture = 'riverbend-chamber-administration';
const createButton = page => page.getByRole('button', {name:'Create chamber'});
function scenario(state, reference, path, check, before, after) {
  const root = mockups + reference + '/' + state;
  return { state, path, role: 'operator', mockup:{1440:root + '.png',390:root + '-mobile.png'}, check, before, after };
}
function resetLaunch(state) {
  sql(`UPDATE workspace_chambers SET state = '${state}', updated_at = '${state === 'active' ? active : archiveTime}'
    WHERE class = 'launch';`);
}
function resetDelivery() {
  sql(`UPDATE workspace_chambers SET name = 'Delivery partners', admission_mode = 'recorded_governance_decision',
    revision = 1, updated_at = '${active}' WHERE class = 'delivery-partners';
    DELETE FROM chamber_revisions WHERE class = 'delivery-partners' AND revision > 1;`);
}
function futurePolicy(present) {
  sql(present ? `INSERT INTO governance_adoptions VALUES
    ('doc_riverbend_voting_policy','ver_riverbend_policy_3','fixture_riverbend_adoption_3','2099-01-08T12:00:00Z') ON CONFLICT DO NOTHING;`
    : "DELETE FROM governance_adoptions WHERE version_id = 'ver_riverbend_policy_3';");
}

const groups = {
  'admin-chambers': [
    scenario('registry', home, home, async page => {
      await expect(page.getByRole('link',{name:'Delivery partners'})).toHaveAttribute('href', delivery);
      await expect(page.getByRole('link',{name:'Launch partners'})).toHaveAttribute('href', launch);
    }, () => { resetDelivery(); resetLaunch('archived'); }),
    scenario('create', home, home + '?new=1', async page => {
      await expect(page.getByLabel('Chamber name')).toBeEmpty();
      await expect(page.getByRole('radio',{name:/Recorded governance decision/})).toBeChecked();
    }),
    scenario('validation', home, home + '?new=1', async page => {
      await createButton(page).click();
      await expect(page.getByRole('heading',{name:'Enter a chamber name'})).toBeVisible();
    }),
  ],
  'admin-chamber': [
    scenario('created', delivery, delivery + '?created=1', async page => {
      await expect(page.getByRole('heading',{name:'Chamber created'})).toBeVisible();
      await expect(page.getByText('Awaiting policy adoption',{exact:true})).toBeVisible();
    }, () => { resetDelivery(); sql(`UPDATE governance_editions SET content = '${policyContent(keys.slice(0,5).filter(key => key !== 'delivery-partners'))}'
      WHERE id = 'ver_riverbend_policy_2';`); }),
    scenario('settings', delivery, delivery, async page => {
      await expect(page.getByLabel('Chamber name')).toHaveValue('Delivery partners');
      await expect(page.getByText('Included in this edition',{exact:true})).toBeVisible();
    }, () => sql(`UPDATE governance_editions SET content = '${policyContent(keys.slice(0,5))}' WHERE id = 'ver_riverbend_policy_2';`)),
    scenario('stale', delivery, delivery, async page => {
      const csrf = await page.locator('astro-island[props]').last().getAttribute('props').then(value => JSON.parse(value).csrf[1]);
      const changed = await page.request.patch('/api/v1/admin/chambers/chamber_delivery-partners', {
        headers:{'X-CSRF-Token':csrf,'Idempotency-Key':randomUUID()},
        data:{expectedRevision:1,admissionMode:'administrator_review'},
      });
      expect(changed.status()).toBe(200);
      await page.getByLabel('Chamber name').fill('Logistics partners');
      await page.getByRole('button',{name:'Save changes'}).click();
      await expect(page.getByRole('heading',{name:'Chamber changed'})).toBeVisible();
      await expect(page.getByLabel('Chamber name')).toHaveValue('Logistics partners');
    }, resetDelivery, async page => {
      await page.getByRole('button',{name:'Review saved settings'}).click();
      await expect(page.getByRole('radio',{name:/Administrator review/})).toBeChecked();
      await expect(page.getByLabel('Chamber name')).toHaveValue('Logistics partners');
      await page.getByRole('button',{name:'Save changes'}).click();
      await expect(page.getByRole('heading',{name:'Logistics partners',exact:true})).toBeVisible();
    }),
    scenario('saved', delivery, delivery, async page => {
      await page.getByLabel('Chamber name').fill('Logistics partners');
      await page.getByRole('button',{name:'Save changes'}).click();
      await expect(page.getByRole('heading',{name:'Chamber settings saved'})).toBeVisible();
    }, resetDelivery),
    scenario('archive-blocked', delivery, delivery + '?archive=review', async page => {
      await expect(page.getByRole('heading',{name:'Archive blockers'})).toBeVisible();
      await expect(page.getByRole('button',{name:/Archive Delivery partners/})).toHaveCount(0);
      await expect(page.getByText('Future policy',{exact:true})).toBeVisible();
    }, () => { resetDelivery(); futurePolicy(true); }),
    scenario('archive-ready', launch, launch + '?archive=review', async page => {
      await expect(page.getByRole('button',{name:'Archive Launch partners'})).toBeEnabled();
      await expect(page.getByRole('link',{name:'Keep active'})).toHaveAttribute('href', launch);
    }, () => resetLaunch('active')),
    scenario('archived', launch, launch + '?archive=review', async page => {
      await withReferenceTime(archiveTime, async () => {
        await page.getByRole('button',{name:'Archive Launch partners'}).click();
        await expect(page.getByRole('heading',{name:'Chamber archived'})).toBeVisible();
        await expect(page).toHaveURL(launch);
      });
      await expect(page.getByRole('link',{name:'Read chamber history'})).toHaveAttribute('href','/work/governance/chambers/chamber_launch');
    }, () => resetLaunch('active')),
  ],
};
const catalog = await readCatalog();
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json','utf8'));
const reports = [];
for (const [slug, cases] of Object.entries(groups)) {
  const captures = await verify({ slug, variant:fixture, desktopContext:true, mobileHeight:875, authenticate, cases });
  reports.push(evaluatePage(catalog.find(page => page.id === slug), captures, true, exceptions));
  await writeReport(reports);
}
if (reports.some(page => !page.closes)) process.exitCode = 1;

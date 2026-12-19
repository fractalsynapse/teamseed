import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { chromium, expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralOperator, provisionNeutralParticipant } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { withReferenceTime } from '../reference-time.mts';
import { sql } from '../db.mts';
import { verify } from './screen.mts';
import { supplierFixture } from '../../fixtures/supplier-onboarding.ts';

visualEnvironment();
if (process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse' || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Use the neutral visual single-stack runner for Riverbend chamber administration.');
}

const home = '/work/admin/chambers';
const delivery = home + '/chamber_delivery-partners';
const launch = home + '/chamber_launch';
const mockups = 'docs/split-mockups/phase-2';
const operator = await provisionNeutralOperator();
const authorityOnly = await provisionNeutralParticipant({ firstName: 'Authority', lastName: 'Reviewer' });
const options = ['Community members', 'Contributors', 'Delivery partners', 'Food producers', 'Local shops', 'Launch partners'];
const keys = ['community','contributors','delivery-partners','food','shops','launch'];
const active = '2026-12-07T15:00:00Z';
const archiveTime = '2026-12-18T15:00:00Z';
const futureEffective = '2027-01-08T15:00:00Z';
const policyPath = edition => `/work/knowledge/doc_riverbend_voting_policy/versions/ver_riverbend_policy_${edition}`;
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
  INSERT INTO documents (id,workspace_id,document_type,title,visibility)
    SELECT 'doc_riverbend_voting_policy',workspace_id,'policy','Cooperative voting policy','organization'
    FROM installation_workspace ON CONFLICT DO NOTHING;
  INSERT INTO document_editions (id,document_id,number,created_at,content) VALUES
    ('ver_riverbend_policy_2','doc_riverbend_voting_policy',2,'${active}',
      '${policyContent(keys.slice(0,5))}'),
    ('ver_riverbend_policy_3','doc_riverbend_voting_policy',3,'${active}',
      '${policyContent(['delivery-partners'])}')
    ON CONFLICT DO NOTHING;
  INSERT INTO cooperative_voting_policies SELECT workspace_id,'doc_riverbend_voting_policy' FROM installation_workspace ON CONFLICT DO NOTHING;
  WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('doc_riverbend_voting_policy','ver_riverbend_policy_2','fixture_riverbend_adoption_2','${active}')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
  INSERT INTO memberships (id,workspace_id,participant_id,class,state,source,effective_at)
    SELECT 'holder_' || n, workspace_id,'person_' || n, 'delivery-partners','active','teamseed_invitation','${active}'
    FROM installation_workspace CROSS JOIN generate_series(1,3) AS n ON CONFLICT DO NOTHING;
  INSERT INTO membership_invitations (id,workspace_id,email,class,issued_by,expires_at,state)
    SELECT 'invite_fixture_delivery',workspace_id,'delivery-fixture@example.invalid','delivery-partners','audit','2099-12-30T12:00:00Z','pending'
    FROM installation_workspace ON CONFLICT DO NOTHING;
`);

async function authenticate(page, destination, _role, person = operator) {
  await page.goto(destination);
  await enterNeutralProvider(page);
  await completeNeutralSignIn(page, person);
  await expect(page).toHaveURL(destination);
}

const fixture = 'riverbend-chamber-administration';
const createButton = page => page.getByRole('button', {name:'Create chamber'});
async function settingsCsrf(page) {
  const props = await page.locator('astro-island[props]').last().getAttribute('props');
  return JSON.parse(props).csrf[1];
}
function scenario(state, reference, path, check, before, after) {
  const root = mockups + reference + '/' + state;
  return { state, path, role: 'operator', mockup:{1440:root + '.png',390:root + '-mobile.png'}, check, before, after,
    prepareImage: page => page.mouse.move(0, 0) };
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
  sql(present ? `WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES
    ('doc_riverbend_voting_policy','ver_riverbend_policy_3','fixture_riverbend_adoption_3','${futureEffective}')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;`
    : "DELETE FROM effective_editions WHERE version_id = 'ver_riverbend_policy_3';");
}

const chamberEndpoint = '/api/v1/admin/chambers';
const policyEvidence = (number, effectiveAt) => ({ title: 'Cooperative voting policy', editionNumber: number,
  effectiveAt: new Date(effectiveAt).toISOString(), path: policyPath(number) });
const browser = await chromium.launch();
try {
  sql(`INSERT INTO authority_grants (id, workspace_id, participant_id, capabilities, issued_by, reason)
    SELECT 'chamber_redacted_policies', workspace_id, '${authorityOnly.participantId}',
      ARRAY['workspace:read','authority:admin','policies:read'], 'audit-fixture', 'Disposable audit' FROM installation_workspace;`);
  sql(`UPDATE authority_grants SET capabilities = capabilities || ARRAY['chambers:read']
    WHERE participant_id = '${operator.participantId}';`);
  futurePolicy(true);
  const restricted = await browser.newPage({ baseURL: process.env.TEAMSEED_ACCEPTANCE_ORIGIN });
  await authenticate(restricted, delivery, 'authority reviewer', authorityOnly);
  await withReferenceTime(active, async () => {
    const response = await restricted.request.get(chamberEndpoint + '/chamber_delivery-partners');
    expect(response.status()).toBe(200);
    const record = await response.json();
    expect(record.policyInForce).toBe(true);
    expect(record.governingPolicy).toBeUndefined();
    expect(record.archiveBlockers.filter(({kind}) => kind.endsWith('_policy'))).toEqual([
      { kind: 'governing_policy', count: 1 }, { kind: 'future_policy', count: 1 },
    ]);
  });
} finally {
  futurePolicy(false);
  await browser.close();
}

const groups = {
  'admin-chambers': [
    scenario('registry', home, home, async page => {
      await expect(page.getByRole('link',{name:'Delivery partners'})).toHaveAttribute('href', delivery);
      await expect(page.getByRole('link',{name:'Launch partners'})).toHaveAttribute('href', launch);
      const response = await page.request.get(chamberEndpoint);
      expect(response.status()).toBe(200);
      expect((await response.json()).items).toContainEqual(expect.objectContaining({
        name:'Delivery partners', policyInForce:true, governingPolicy:policyEvidence(2, active),
      }));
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
      await expect(page.getByRole('link',{name:'Cooperative voting policy · v2'})).toHaveAttribute('href', policyPath(2));
    }, () => { resetDelivery(); sql(`UPDATE document_editions SET content = '${policyContent(keys.slice(0,5).filter(key => key !== 'delivery-partners'))}'
      WHERE id = 'ver_riverbend_policy_2';`); }),
    scenario('settings', delivery, delivery, async page => {
      await expect(page.getByLabel('Chamber name')).toHaveValue('Delivery partners');
      await expect(page.getByText('Included in this edition',{exact:true})).toBeVisible();
    }, () => sql(`UPDATE document_editions SET content = '${policyContent(keys.slice(0,5))}' WHERE id = 'ver_riverbend_policy_2';`)),
    scenario('stale', delivery, delivery, async page => {
      const csrf = await settingsCsrf(page);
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
      await expect(page.getByRole('link', { name:'Read policy v2' })).toHaveAttribute('href', policyPath(2));
      await expect(page.getByRole('link', { name:'Read policy v3' })).toHaveAttribute('href', policyPath(3));
      const response = await page.request.get(chamberEndpoint + '/chamber_delivery-partners');
      expect(response.status()).toBe(200);
      const chamber = await response.json();
      expect(chamber.governingPolicy).toEqual(policyEvidence(2, active));
      expect(chamber.archiveBlockers.filter(({kind}) => kind.endsWith('_policy'))).toEqual([
        { kind:'governing_policy', count:1, path:policyPath(2), policy:policyEvidence(2, active) },
        { kind:'future_policy', count:1, path:policyPath(3), policy:policyEvidence(3, futureEffective) },
      ]);
      const csrf = await settingsCsrf(page);
      const rejected = await page.request.patch(chamberEndpoint + '/chamber_delivery-partners', {
        headers: { 'X-CSRF-Token': csrf, 'Idempotency-Key': randomUUID() },
        data: { expectedRevision: chamber.revision, state:'archived' },
      });
      expect(rejected.status()).toBe(409);
      expect((await rejected.json()).details.chamberArchiveBlockers).toEqual(chamber.archiveBlockers);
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
    }, () => resetLaunch('active'), async page => {
      const archived = await page.request.get('/api/v1/chambers/chamber_launch');
      expect(archived.status()).toBe(200);
      expect((await archived.json()).chamber).toMatchObject({ state:'archived', archivedAt:new Date(archiveTime).toISOString() });
      await page.getByRole('link',{name:'Read chamber history'}).click();
      await expect(page.getByRole('main').locator('time')).toHaveAttribute('datetime', new Date(archiveTime).toISOString());
    }),
  ],
};
const catalog = await readCatalog();
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json','utf8'));
const reports = [];
for (const [slug, cases] of Object.entries(groups)) {
  const captures = await withReferenceTime(active, () =>
    verify({ slug, variant:fixture, desktopContext:true, mobileHeight:875, authenticate, cases }));
  reports.push(evaluatePage(catalog.find(page => page.id === slug), captures, true, exceptions));
  await writeReport(reports);
}
if (reports.some(page => !page.closes)) process.exitCode = 1;

import { readFile } from 'node:fs/promises';
import { chromium, expect } from '@playwright/test';
import { completeNeutralSignIn, enterNeutralProvider, provisionNeutralOperator, provisionNeutralParticipant } from '../../acceptance/neutral-fixture.ts';
import { readCatalog } from '../catalog.mts';
import { sql } from '../db.mts';
import { withReferenceTime } from '../reference-time.mts';
import { evaluatePage, writeReport } from '../report.mts';
import { visualEnvironment } from '../session.mts';
import { stageRiverbendHistoricDecision } from './riverbend-historic-decision-fixture.mts';
import { verify } from './screen.mts';

const { origin } = visualEnvironment();
if (process.env.TEAMSEED_AUDIT_FIXTURE === 'fractalsynapse' || process.env.TEAMSEED_ORGANIZATION_NAME !== 'Riverbend Cooperative') {
  throw new Error('Run membership review through the neutral visual single-stack audit.');
}

const operator = await provisionNeutralOperator();
const robin = await provisionNeutralParticipant({ firstName: 'Robin', lastName: 'Shah', verifiedEmail: 'robin@example.invalid' });
const slug = 'admin-member';
const directory = '/work/admin/memberships/';
const api = '/api/v1/admin/memberships/';
const personal = 'mem_delivery_robin';
const holding = 'mem_delivery_northline';
const organization = 'org_delivery_northline';
const maya = 'participant_maya_visual';
const proof = 'Operations director confirmation · Dec 7, 2026';
const reason = 'Application and verified account meet the chamber requirements.';
const summary = 'The cooperative approved this holding for membership.';
const representationReason = 'Authorized contact for the Delivery partners holding.';
const verifiedReason = 'Recorded decision authorizes this holding.';
const evidenceTime = '2026-12-10T15:00:00.000Z';
const folder = 'docs/split-mockups/phase-2/work/admin/memberships';
const mock = (id, file) => ({ 1440: `${folder}/${id}/${file}.png`, 390: `${folder}/${id}/${file}-mobile.png` });
const operatorRole = 'membership administrator';

sql(`BEGIN;
  INSERT INTO workspace_participants (id, workspace_id, display_name)
    SELECT '${maya}', workspace_id, 'Maya Ortiz' FROM installation_workspace;
  INSERT INTO workspace_chambers (workspace_id, id, class, name, source, admission_mode, updated_at)
    SELECT workspace_id, 'chamber_' || seed.class, seed.class, seed.name, 'teamseed_invitation', seed.mode, '2026-12-07T15:00:00Z'
    FROM installation_workspace CROSS JOIN (VALUES
      ('delivery-partners', 'Delivery partners', 'recorded_governance_decision'),
      ('food', 'Food producers', 'administrator_review')
    ) AS seed(class, name, mode);
  INSERT INTO chamber_revisions (workspace_id, class, revision, name, state, admission_mode, recorded_at)
    SELECT workspace_id, class, revision, name, state, admission_mode, updated_at FROM workspace_chambers;
  INSERT INTO membership_organizations (id, workspace_id, name)
    SELECT '${organization}', workspace_id, 'Northline Logistics' FROM installation_workspace;
  INSERT INTO memberships (id, workspace_id, participant_id, class, organization_id, state, source, admission_mode, pending_since, effective_at)
    SELECT fixture.id, workspace_id, fixture.participant_id, fixture.class, fixture.organization_id, fixture.state,
      'teamseed_invitation', fixture.mode, '2026-12-08T15:00:00Z', fixture.effective::timestamptz
    FROM installation_workspace CROSS JOIN (VALUES
      ('${personal}', '${robin.participantId}', 'food', NULL, 'pending', 'administrator_review', NULL),
      ('${holding}', '${maya}', 'delivery-partners', '${organization}', 'active', 'recorded_governance_decision', '2026-12-08T15:00:00Z')
    ) AS fixture(id, participant_id, class, organization_id, state, mode, effective);
  INSERT INTO verified_organization_roles (organization_id, participant_id, evidence_ref, verified_at)
    VALUES ('${organization}', '${maya}', 'managed-affiliation-key', '2026-12-08T15:00:00Z');
  INSERT INTO managed_organization_affiliations (organization_id, participant_id, evidence_reference, verified_by, verified_at)
    VALUES ('${organization}', '${maya}', 'Maya’s confirmed role in this fixture', '${operator.participantId}', '2026-12-08T15:00:00Z');
COMMIT;`);
const governingDecision = stageRiverbendHistoricDecision({
  id:'dec_admit_northline', title:'Admit Northline Logistics to Delivery partners', chamber:'delivery-partners',
  name:'Delivery partners', effectiveAt:evidenceTime, operator,
});
sql(`UPDATE authority_grants SET capabilities = capabilities || ARRAY['decisions:read'] WHERE participant_id = '${operator.participantId}';`);

async function authenticate(page, destination, role = operatorRole) {
  await page.goto(destination);
  await enterNeutralProvider(page);
  await completeNeutralSignIn(page, role === operatorRole ? operator : robin);
  await expect(page).toHaveURL(destination);
}
async function fill(page, label, value) {
  const field = page.getByLabel(label, { exact: true });
  await field.fill(value);
  await field.blur();
}
async function post(page, endpoint, label, status) {
  const operation = page.waitForResponse(response => new URL(response.url()).pathname === endpoint && response.request().method() === 'POST');
  await page.getByRole('button', { name: label, exact: true }).click();
  const result = await operation;
  expect(result.status(), result.ok() ? undefined : await result.text()).toBe(status);
  return result.request().postDataJSON();
}
async function record(page, id) {
  const response = await page.request.get(api + id);
  expect(response.status()).toBe(200);
  return response.json();
}

const browser = await chromium.launch();
try {
  const robinPage = await browser.newPage({ baseURL: origin });
  await authenticate(robinPage, '/work/account', 'verified applicant');
} finally {
  await browser.close();
}

const receiptCase = { state: 'granted-managed-holding', role: operatorRole, path: `${directory}${holding}?representation=updated`,
  mockup: mock(holding, 'representative-granted'),
  async check(page) {
    await expect(page.getByRole('heading', { name: 'Representation granted', level: 1 })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Current representative' })).toContainText('Maya Ortiz');
    const exact = new URL(page.url()).searchParams.get('representationId');
    expect((await record(page, holding)).reviewContext.people).toContainEqual(expect.objectContaining({ participantId: maya,
      capacity: 'authorized_representative', representationId: exact }));
    await expect(page.locator('time')).toHaveAttribute('datetime', '2026-12-08T15:00:00.000Z');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Representation granted', level: 1 })).toBeVisible();
  },
  async after(page, { width }) {
    if (width !== 1440) return;
    const visitor = await page.context().browser().newPage({ baseURL: origin });
    try {
      await authenticate(visitor, receiptCase.path);
      await expect(visitor.getByRole('region', { name: 'Current representative' })).toContainText('Maya Ortiz');
    } finally {
      await visitor.context().close();
    }
  },
};

const governingCases = [
  { state:'missing-decision', role:operatorRole, path:directory + holding, mockup:mock(holding,'governance-evidence'),
    before() {
      sql(`DELETE FROM managed_admission_evidence WHERE membership_id = '${holding}';
        UPDATE memberships SET state = 'pending', effective_at = NULL, revision = revision + 1 WHERE id = '${holding}';`);
    },
    async check(page) {
      const choice = page.getByLabel('Exact governing decision');
      await expect(choice.locator(`option[value="${governingDecision.id}"]`)).toHaveText(governingDecision.title);
      await choice.selectOption(governingDecision.id);
      await expect(page.getByRole('link', { name:'Read selected decision' })).toHaveAttribute('href', governingDecision.path);
    },
    async after(page) {
      await fill(page, 'How this decision applies', verifiedReason);
      expect(await post(page, `${api}${holding}/admission-evidence`, 'Record verified decision', 200)).toMatchObject({
        decisionId:governingDecision.id, authorizedOutcome:'admit', verificationStatement:verifiedReason,
      });
      await expect(page.getByRole('region', { name:'Admission rule' }).getByRole('link', { name:governingDecision.title })).toBeVisible();
    },
  },
  { state:'verified-decision', role:operatorRole, path:directory + holding, mockup:mock(holding,'governance-admission'),
    async check(page) {
      const rule = page.getByRole('region', { name:'Admission rule' });
      await expect(rule.getByRole('link', { name:governingDecision.title })).toHaveAttribute('href', governingDecision.path);
      await expect(rule.locator('time')).toHaveAttribute('datetime', evidenceTime);
      await fill(page, 'Private reason', verifiedReason);
      await fill(page, 'Member-facing explanation (optional)', summary);
    },
    async after(page) {
      expect(await post(page, `${api}${holding}/decision`, 'Record admission outcome', 200)).toMatchObject({
        decision:'admit', reason:verifiedReason, memberSummary:summary,
      });
      await expect(page).toHaveURL(`${directory}${holding}?decision=active`);
    },
  },
  { state:'admission-saved', role:operatorRole, path:`${directory}${holding}?decision=active`, mockup:mock(holding,'admission-saved'),
    async check(page) {
      await expect(page.getByRole('heading', { name:'Admission recorded' })).toBeVisible();
      await expect(page.getByRole('region', { name:'Recorded decision' }).getByRole('link', { name:governingDecision.title }))
        .toHaveAttribute('href', governingDecision.path);
      expect((await record(page, holding)).state).toBe('active');
    },
  },
];
const rows = await withReferenceTime(evidenceTime, () => verify({ slug, variant: 'riverbend-managed-review',
  desktopContext: true, partialRaster: false, mobileHeight: 854, authenticate, cases: [
  { state: 'administrator-review', role: operatorRole, path: directory + personal, mockup: mock(personal, 'admin-admission'),
    before() { sql(`UPDATE memberships SET state = 'pending', effective_at = NULL, revision = revision + 1 WHERE id = '${personal}';`); },
    async check(page) {
      await expect(page.getByRole('heading', { name: 'Robin Shah', level: 1 })).toBeVisible();
      await expect(page.getByRole('region', { name: 'Admission rule' })).toContainText('Administrator review');
      await fill(page, 'Private reason', reason);
      await fill(page, 'Member-facing explanation (optional)', summary);
    },
    async after(page, { width }) {
      const admit = width === 1440;
      const result = admit ? 'active' : 'declined';
      await page.getByRole('combobox').selectOption(admit ? 'admit' : 'decline');
      expect(await post(page, `${api}${personal}/decision`, 'Record admission outcome', 200))
        .toMatchObject({ reason, memberSummary: summary, decision: admit ? 'admit' : 'decline' });
      await expect(page).toHaveURL(`${directory}${personal}?decision=${result}`);
      expect((await record(page, personal)).state).toBe(result);
      if (admit) {
        const memberPage = await page.context().browser().newPage({ baseURL: origin });
        try {
          await authenticate(memberPage, '/work/account/membership', 'verified applicant');
          const { membershipOutcomeLinks } = await (await memberPage.request.get('/api/v1/me')).json();
          const exact = membershipOutcomeLinks.find(({ membershipId }) => membershipId === personal);
          await memberPage.goto(exact.path);
          await expect(memberPage.getByRole('region', { name: 'Admission outcome' })).toContainText(summary);
          await expect(memberPage.getByText(reason, { exact: true })).toHaveCount(0);
        } finally {
          await memberPage.context().close();
        }
      }
    },
  },
  { state: 'additional-affiliate', role: operatorRole, path: `${directory}${holding}?representation=verify`, mockup: mock(holding, 'verify-affiliation'),
    before() {
      // Keycloak sign-in records proof at wall time. This workflow is captured at evidenceTime.
      const address = sql(`WITH pinned AS (UPDATE bundled_verified_addresses SET verified_at = '${evidenceTime}'::timestamptz
        WHERE identity_id = 'identity_${robin.participantId}' AND email = '${robin.email}' RETURNING email)
        SELECT email FROM pinned;`);
      expect(address).toBe(robin.email);
    },
    async check(page) {
      await expect(page.getByRole('heading', { name: 'Verify organization affiliation', level: 1 })).toBeVisible();
      await fill(page, 'Verified Teamseed email', robin.email);
      await fill(page, 'Checked evidence reference', proof);
    },
    async after(page) {
      expect(await post(page, `/api/v1/admin/membership-organizations/${organization}/affiliations`, 'Record affiliation', 201))
        .toMatchObject({ email: robin.email, evidenceReference: proof });
      await expect(page).toHaveURL(directory + holding);
      const people = (await record(page, holding)).reviewContext.people;
      expect(people).toContainEqual(expect.objectContaining({ participantId: robin.participantId, capacity: 'affiliation_only' }));
      expect(people.find(person => person.participantId === robin.participantId).representationId).toBeUndefined();
    },
  },
  { state: 'verified-affiliate', role: operatorRole, path: `${directory}${holding}?representation=add`, mockup: mock(holding, 'grant-representation'),
    before() { sql(`UPDATE membership_representations SET revoked_at = '${evidenceTime}'::timestamptz WHERE membership_id = '${holding}'
      AND participant_id = '${maya}' AND revoked_at IS NULL;`); },
    async check(page) {
      await expect(page.getByRole('heading', { name: 'Grant representation', level: 1 })).toBeVisible();
      const button = page.getByRole('button', { name: 'Grant representation' });
      await expect(button).toBeDisabled();
      await page.getByRole('button', { name: 'Verified person: Choose a person' }).click();
      await page.getByRole('searchbox', { name: 'Search verified person options' }).fill('Maya');
      await page.getByRole('button', { name: 'Maya Ortiz', exact: true }).click();
      await fill(page, 'Reason', representationReason);
      await expect(button).toBeEnabled();
    },
    async after(page) {
      expect(await post(page, '/api/v1/admin/representations', 'Grant representation', 201))
        .toMatchObject({ membershipId: holding, participantId: maya, reason: representationReason });
      await expect(page).toHaveURL(url => url.pathname === directory + holding && url.searchParams.has('representationId'));
      const savedId = new URL(page.url()).searchParams.get('representationId');
      expect(savedId).toMatch(/^repr_[a-f0-9-]{36}$/);
      expect(sql(`WITH pinned AS (UPDATE membership_representations SET created_at = '${evidenceTime}'::timestamptz
        WHERE membership_id = '${holding}' AND id = '${savedId}' RETURNING id) SELECT id FROM pinned;`)).toBe(savedId);
      receiptCase.path = page.url();
    },
  }, receiptCase, ...governingCases,
  { state: 'unauthorized-review', role: 'verified applicant', path: directory + holding, status: 404,
    async check(page) {
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      await expect(page.getByText('Northline Logistics')).toHaveCount(0);
      expect((await page.request.get(api + holding)).status()).toBe(403);
    },
  },
] }));

const entry = (await readCatalog()).find(({ id }) => id === slug);
const files = new Set([mock(personal, 'admin-admission'), mock(holding, 'verify-affiliation'), mock(holding, 'grant-representation'),
  receiptCase.mockup, ...governingCases.map(item => item.mockup)].flatMap(pair => Object.values(pair)));
const screens = entry.screens.filter(({ file }) => files.has(file));
const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
const report = evaluatePage({ ...entry, screens }, rows, true, exceptions);
await writeReport([report]);
if (!report.closes) process.exitCode = 1;

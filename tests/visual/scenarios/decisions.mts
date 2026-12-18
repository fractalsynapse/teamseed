import { chromium, expect } from '@playwright/test';
import { recordBindingDecision } from './decision-fixtures.mts';
import { session } from './governance-fixture.mts';
import { clearOverviewRecords, overviewBallotDocument, stageOverviewRecords } from './governance-overview-fixture.mts';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mts';
import { sql } from '../db.mts';
import { withReferenceTime } from '../reference-time.mts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';

let decision, version;
const path = '/work/governance/decisions';
const mock = (wide, compact = wide + '-mobile') => ({
  1440: `docs/mockups/work/governance/decisions/${wide}.png`,
  390: `docs/mockups/work/governance/decisions/${compact}.png`,
});
const pager = page => page.getByRole('navigation', { name: 'Decision pages' });
const list = page => page.getByRole('region', { name: 'Recorded decisions' });
const image = { viewportCapture: true, prepareImage: paintWorkspaceAtReferenceWidths };

async function recordSupplierDecision() {
  const browser = await chromium.launch();
  try {
    const operator = await session(browser, 'operator');
    const members = [];
    for (const role of ['employee', 'supplier', 'customer', 'investor']) members.push(await session(browser, role));
    return await recordBindingDecision({ operator, members, outcome: 'adopted', documentId: overviewBallotDocument, timeline: {
      opensAt: '2026-12-04T14:00:00Z', votesAt: '2026-12-04T15:20:00Z',
      closesAt: '2026-12-15T22:00:00Z', decidedAt: '2026-12-15T22:10:00Z', effectiveAt: '2026-12-18T14:00:00Z',
    } });
  } finally {
    await browser.close();
  }
}
function stageArchive() {
  stageOverviewRecords({ decisionArchive: true });
  sql(`BEGIN;
    UPDATE governance_decisions AS decision SET
      outcome=fixture.outcome,
      decided_at=COALESCE(fixture.decided::timestamptz, decision.decided_at),
      effective_at=fixture.effective::timestamptz,
      adopted_version_id=CASE WHEN fixture.outcome='adopted' THEN decision.adopted_version_id END
    FROM (VALUES
      ('quarterly_purchasing','rejected',NULL,NULL),
      ('supplier_documentation','no_quorum',NULL,NULL),
      ('access_review','adopted',NULL,'2026-11-23T17:00:00Z'),
      ('supplier_notice','adopted',NULL,'2026-11-18T17:00:00Z'),
      ('reporting_format','adopted',NULL,'2026-11-16T17:00:00Z'),
      ('support_handoff','rejected',NULL,NULL),
      ('maintenance_notice','adopted',NULL,'2026-11-09T17:00:00Z'),
      ('agent_access','no_quorum',NULL,NULL),
      ('expense_review','rejected',NULL,NULL),
      ('review_calendar','adopted','2026-10-20T17:00:00Z','2026-10-21T17:00:00Z')
    ) AS fixture(id,outcome,decided,effective) WHERE decision.id='decision_overview_'||fixture.id;
    DELETE FROM effective_editions AS edition
      USING edition_effective_evidence AS evidence, governance_decisions AS decision
      WHERE edition.version_id=evidence.version_id AND evidence.decision_id=decision.id
        AND starts_with(decision.id,'decision_overview_') AND decision.outcome<>'adopted';
    UPDATE effective_editions AS adoption SET effective_at=decision.effective_at
      FROM governance_decisions AS decision JOIN edition_effective_evidence evidence ON evidence.decision_id=decision.id WHERE evidence.version_id=adoption.version_id AND starts_with(decision.id,'decision_overview_');
    COMMIT;`);
}
async function chooseDocument(page) {
  await page.getByRole('button', { name: 'Document: All documents' }).click();
  await page.getByRole('searchbox', { name: 'Search document options' }).fill('Supplier onboarding');
  await page.getByRole('button', { name: 'Supplier onboarding', exact: true }).click();
  await expect(page).toHaveURL(path + '?documentId=' + decision.documentId);
}

try {
  clearOverviewRecords();
  stageArchive();
  ({ decision, version } = await recordSupplierDecision());
  expect(version.number).toBe(4);
  for (const user of ['employee-author', 'supplier-delegate']) {
    showThreeUnread(user, 'doc_supplier_onboarding', 'ver_supplier_onboarding_3');
  }
  await withReferenceTime('2026-12-16T17:00:00Z', () =>
    withProfileNames({'employee-author': 'Avery Chen', 'supplier-delegate': 'Avery Chen'}, () =>
      verify({ slug: 'decisions', variant: 'catalog', desktopChromium: true, partialRaster: false, desktop: [1440, 1750], mobileHeight: 2300, cases: [
        {state: 'default', role: 'employee', path, mockup: mock('index', 'mobile'), ...image, async check(page) {
          const first = list(page).getByRole('listitem').first();
          await expect(list(page).getByRole('listitem')).toHaveCount(8);
          await expect(first.getByRole('link', { name: 'Supplier onboarding', exact: true })).toHaveAttribute('href', decision.path);
          await expect(first).toContainText('Decided Dec 15, 2026');
          await expect(first).toContainText('v4 takes effect Dec 18, 2026');
          await expect(list(page).getByRole('listitem').filter({ hasText: 'Quarterly purchasing exception' })).toContainText('Rejected');
          await expect(list(page).getByRole('listitem').filter({ hasText: 'Supplier documentation requirements' })).toContainText('No quorum');
          await expect(pager(page).getByText('Page 1', { exact: true })).toBeVisible();
        }},
        {state: 'page-2', role: 'employee', path, mockup: mock('page-2'), ...image, async check(page) {
          const firstPage = await list(page).getByRole('link').allTextContents();
          await pager(page).getByRole('link', { name: 'Next page' }).click();
          await expect(pager(page).getByText('Page 2', { exact: true })).toBeVisible();
          await expect(pager(page).getByRole('link', { name: 'Previous page' })).toHaveAttribute('href', path);
          await expect(list(page).getByRole('listitem')).toHaveCount(8);
          const secondPage = await list(page).getByRole('link').allTextContents();
          expect(secondPage.some(title => firstPage.includes(title))).toBe(false);
          expect(secondPage[0]).toBe('Monthly operations reporting format');
          expect(secondPage.at(-1)).toBe('Supplier points of contact');
          await expect(pager(page).getByRole('link', { name: 'Next page' })).toBeVisible();
        }, async after(page) { await chooseDocument(page); }},
        {state: 'supplier-onboarding', role: 'supplier', path, mockup: mock('supplier-onboarding'), ...image, async check(page) {
          await chooseDocument(page);
          const filtered = page.getByRole('region', { name: '1 matching decision' });
          await expect(filtered.getByRole('link', { name: 'Supplier onboarding', exact: true })).toHaveAttribute('href', decision.path);
          await expect(filtered).toContainText('Candidate v' + version.number);
          await expect(page.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', path);
        }},
        {state: 'unauthorized', role: 'applicant', path, status: 404, async check(page) {
          await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        }},
      ]})));
} finally {
  clearOverviewRecords();
  clearUnreadFixture();
}

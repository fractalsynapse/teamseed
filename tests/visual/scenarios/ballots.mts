import { chromium, expect } from '@playwright/test';
import { sql } from '../db.mts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mts';
import { ballotFixture, proposalFixture, session } from './governance-fixture.mts';
import { clearOverviewRecords, overviewBallotDocument, referenceClose, stageOverviewRecords } from './governance-overview-fixture.mts';
import { expectViewportContent, paintWorkspaceAtReferenceWidths, verify } from './screen.mts';

const refs = 'docs/mockups/work/governance/ballots';
const path = '/work/governance/ballots';
const participant = 'supplier-delegate';
const mock = (desktop, mobile = desktop + '-mobile') => ({ 1440: `${refs}/${desktop}.png`, 390: `${refs}/${mobile}.png` });
const input = (page) => page.getByRole('combobox', { name: 'Ballot state' });
const pager = (page) => page.getByRole('navigation', { name: 'Ballot pages' });
const opens = (page) => page.getByRole('region', { name: 'Open for voting' });
const image = { viewportCapture: true, prepareImage: paintWorkspaceAtReferenceWidths };
const view = { slug: 'ballots', desktopChromium: true, partialRaster: false, desktop: [1440, 1800], mobileHeight: 1800 };

const pageOne = ['Incident escalation and ownership', 'Customer support response targets', 'Quarterly purchasing exception',
  'Supplier documentation requirements', 'Workspace access reviews'];
const pageTwo = ['Published record corrections', 'Supplier notification standards', 'Monthly operations reporting format',
  'Support handoff hours', 'Maintenance notice period', 'Agent access review cadence', 'Incident review timetable',
  'Deployment verification evidence'];

// All changes here affect the disposable Compose stack. Other pages retain their own ballot fixtures.
const ballotListTime = '2026-12-07T14:00:00.000Z';
const availabilityTime = '2026-12-07T13:59:00.000Z';

async function openStaged(operator, key, closesAt, opensAt) {
  const detail = await operator.read('getProposal', { proposalId: 'proposal_overview_' + key });
  return ballotFixture(operator, { proposal: detail.proposal, version: detail.comparison.candidateVersion }, closesAt, opensAt);
}

function isolateCatalog() {
  const hidden = sql(`WITH hidden AS (
    SELECT DISTINCT book.id, book.visibility, book.team_id
    FROM governance_books book JOIN ballots ballot ON ballot.document_id=book.id
    WHERE NOT starts_with(book.id, 'doc_overview_')
  ), moved AS (
    UPDATE governance_books book SET visibility='team', team_id='team_visual_ballot_catalog_hidden'
    FROM hidden WHERE book.id=hidden.id
    RETURNING hidden.*
  )
  SELECT coalesce(jsonb_agg(to_jsonb(moved)), '[]'::jsonb) FROM moved;`);
  return () => sql(`UPDATE governance_books book SET visibility=original.visibility, team_id=original.team_id
    FROM jsonb_to_recordset($catalog$${hidden}$catalog$::jsonb) original(id text, visibility text, team_id text)
    WHERE book.id=original.id;`);
}

async function assertRows(page, name, titles) {
  const section = page.getByRole('region', { name, exact: true });
  await expect(section.getByRole('heading', { level: 3 })).toHaveText(titles);
}

async function assertFits(page) {
  await expect(page.getByRole('link', { name: 'Notices, 3 unread', exact: true })).toBeVisible();
  await expectViewportContent(page, page.locator('.governance-directory'));
}

await withReferenceTime(ballotListTime, async () => {
  const browser = await chromium.launch();
  let restoreCatalog = () => {};
  try {
    const operator = await session(browser, 'operator');
    const author = await session(browser, 'employee');
    const voter = await session(browser, 'supplier');
    stageOverviewRecords({ ballotArchive: true });
    const later = '2026-12-17T22:00:00.000Z';
    const eligibility = sql("SELECT effective_at FROM memberships WHERE id='mem_fixture_supplier'");
    let availability;
    try {
      sql("UPDATE memberships SET effective_at='2026-12-08T00:00:00Z' WHERE id='mem_fixture_supplier'");
      availability = await withReferenceTime(availabilityTime,
        () => openStaged(operator, 'platform_availability', later, availabilityTime));
      await operator.read('getBallot', { ballotId: availability.id });
    } finally {
      sql(`UPDATE memberships SET effective_at='${eligibility}' WHERE id='mem_fixture_supplier'`);
    }
    const current = await ballotFixture(operator, await proposalFixture(author, operator, {
      documentId: overviewBallotDocument, title: 'Supplier onboarding',
    }), referenceClose, ballotListTime);
    const scheduled = await openStaged(operator, 'quarterly_maintenance', later,
      '2026-12-08T14:00:00.000Z');
    sql(`UPDATE ballots SET mode='binding' WHERE id IN ('${current.id}', '${availability.id}', '${scheduled.id}');`);
    restoreCatalog = isolateCatalog();
    const ballot = await voter.read('getBallot', { ballotId: current.id });
    const eligible = ballot.slots.filter(({ state }) => state === 'eligible');
    expect(eligible.map(({ class: chamber }) => chamber)).toEqual(['supplier']);
    expect((await voter.read('getBallot', { ballotId: availability.id })).slots).toEqual([]);

    showThreeUnread(participant, overviewBallotDocument, 'ver_overview_supplier_3');
    await withProfileNames({ [participant]: 'Avery Chen' }, async () => {
      await verify({ ...view, variant: 'before-vote', cases: [
        { state: 'default', role: 'supplier', path, mockup: mock('index', 'mobile'), ...image, async check(page) {
          await expect(page.getByRole('heading', { name: 'Ballots', level: 1 })).toBeVisible();
          await assertRows(page, 'Open for voting', ['Supplier onboarding', 'Platform availability response policy']);
          await expect(opens(page).getByRole('link', { name: 'Supplier onboarding', exact: true })).toHaveAttribute('href', current.path);
          await expect(opens(page).getByRole('link', { name: 'Platform availability response policy' })).toHaveAttribute('href', availability.path);
          await expect(opens(page)).toContainText('Eligible to vote · Supplier chamber');
          await expect(opens(page)).toContainText('View only');
          const scheduledLink = page.getByRole('region', { name: 'Scheduled' }).getByRole('link', { name: 'Quarterly maintenance schedule' });
          await expect(scheduledLink).toHaveAttribute('href', scheduled.path);
          await assertRows(page, 'Past ballots', pageOne);
          await expect(pager(page).getByText('Page 1', { exact: true })).toBeVisible();
          await assertFits(page);
        } },
        { state: 'no-results', role: 'supplier', path, mockup: mock('no-results'), ...image, async check(page) {
          await input(page).selectOption('cancelled');
          await expect(page).toHaveURL(/state=cancelled$/);
          await expect(page.getByRole('heading', { name: 'No cancelled ballots' })).toBeVisible();
          await expect(page.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', path);
          await assertFits(page);
        } },
        { state: 'page-2', role: 'supplier', path, mockup: mock('page-2'), ...image, async check(page) {
          await pager(page).getByRole('link', { name: 'Next page' }).click();
          await expect(pager(page).getByText('Page 2', { exact: true })).toBeVisible();
          await assertRows(page, 'Past ballots', pageTwo);
          await expect(page.getByRole('region', { name: 'Past ballots' }).getByRole('link', { name: 'Read decision' })).toHaveCount(8);
          await expect(pager(page).getByRole('link', { name: 'Previous page' })).toHaveAttribute('href', path);
          await expect(pager(page).getByRole('link', { name: 'Next page' })).toBeVisible();
          await assertFits(page);
        } },
        { state: 'unauthorized', role: 'applicant', path, status: 404, async check(page) {
          await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        } },
      ] });
      const receipt = await voter.write('castVote', {
        candidateVersionId: ballot.candidate.id, participationId: eligible[0].id, choice: 'approve',
      }, { ballotId: current.id });
      await verify({ ...view, variant: 'after-vote', cases: [
        { state: 'vote-received', role: 'supplier', path: path + '?state=open', mockup: mock('vote-received'), ...image, async check(page) {
          const link = opens(page).getByRole('link', { name: 'View receipt' });
          await expect(link).toHaveAttribute('href', receipt.path);
          await expect(opens(page)).toContainText('Vote received · Supplier chamber');
          await expect(input(page)).toHaveValue('open');
          await assertFits(page);
        } },
      ] });
    });
  } finally {
    try { restoreCatalog(); } finally {
      try { clearOverviewRecords(); } finally { clearUnreadFixture(); await browser.close(); }
    }
  }
});

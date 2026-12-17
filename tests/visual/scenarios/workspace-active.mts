import { chromium, expect } from '@playwright/test';
import { membershipDeadline } from '../../../packages/ui/src/work/membership-labels.ts';
import { sandboxMcpClient, sponsoredToken } from '../../acceptance/live-clients.ts';
import { sql } from '../db.mts';
import { clearUnreadFixture, showThreeUnread } from '../notice-count-fixture.mts';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mts';
import { ballotFixture, proposalFixture, session } from './governance-fixture.mts';
import { verify } from './screen.mts';

const fixtureBooks = ['doc_visual_home_ballot', 'doc_visual_home_agent'];
const profiles = {
  'supplier-delegate': { displayName: 'Avery Chen', teamIds: [] },
  'employee-author': { displayName: 'Avery Chen', teamIds: ['team_operations'] },
  'sponsored-drafter': 'Supplier docs assistant',
};
const draftTitle = 'Supplier application checklist';
const opensAt = '2026-12-04T14:00:00.000Z';
const closesAt = '2026-12-15T22:00:00.000Z';

function seedBooks() {
  sql(`BEGIN;
    INSERT INTO documents (id, workspace_id, document_type, title, visibility)
      SELECT fixture.id, source.workspace_id, source.document_type, source.title, 'organization'
      FROM documents source
      CROSS JOIN (VALUES ('${fixtureBooks[0]}'), ('${fixtureBooks[1]}')) fixture(id)
      WHERE source.id='doc_supplier_onboarding';
    INSERT INTO document_editions (id, document_id, number, author_id, created_at, content)
      SELECT 'ver_' || fixture.id, fixture.id, 3, source.author_id, source.created_at,
        jsonb_set(source.content, '{measureTargets}', '[]')
      FROM document_editions source
      JOIN documents fixture ON fixture.id IN ('${fixtureBooks.join("','")}')
      WHERE source.id='ver_supplier_onboarding_3';
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (SELECT document_id, id, 'decision_' || id, created_at FROM document_editions
      WHERE document_id IN ('${fixtureBooks.join("','")}')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
  COMMIT;`);
}

async function personalDraft(actor, books) {
  const book = await actor.write('createDocument', {
    type: 'guide', title: draftTitle, teamId: 'team_operations', visibility: 'team',
  }, {}, 201);
  books.push(book.id);
  return actor.write('createDocumentVersion', {
    baseVersionId: null, title: draftTitle, summary: 'Check completeness before assigning a reviewer.',
    bodyMarkdown: '## Confirm completeness\n\nCheck the signed application and verified business details.', links: [],
  }, { documentId: book.id }, 201);
}

async function capture({ state, role, participantId, images, height, taskName, taskUrl, task, draft, after, date }) {
  await verify({ slug: 'workspace', variant: state, desktopChromium: true, mobileHeight: height, cases: [{
    state, path: '/work', role, mockup: images, viewportCapture: true,
    async check(page) {
      await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Account for Avery Chen' })).toBeVisible();
      const response = await page.request.get('/api/v1/me');
      expect(response.status()).toBe(200);
      expect(await response.json()).toMatchObject({ participantId, displayName: 'Avery Chen', unreadNoticeCount: 3 });
      await expect(page.getByRole('link', { name: 'Notices, 3 unread' })).toBeVisible();
      const priority = page.getByRole('region', { name: taskName });
      await expect(priority).toContainText(task);
      await expect(priority.getByRole('link')).toHaveAttribute('href', taskUrl);
      const drafts = page.getByRole('region', { name: 'Your drafts' });
      await expect(drafts.getByRole('heading', { name: draftTitle })).toBeVisible();
      await expect(drafts.getByRole('link', { name: 'Resume draft' })).toHaveAttribute('href', draft.path);
      const groups = page.getByRole('region', { name: 'Your working groups' });
      const operations = groups.getByRole('link', { name: 'Open Operations', exact: true });
      await expect(operations).toHaveAttribute('href', '/work/teams/team_operations');
      if (date) {
        await expect(priority.locator('time')).toHaveAttribute('datetime', date);
        await expect(priority.locator('time')).toHaveText(`Closes ${membershipDeadline(date)}`);
      }
    },
    async after(page) {
      await page.getByRole('region', { name: 'Your drafts' }).getByRole('link', { name: 'Resume draft' }).click();
      expect(new URL(page.url()).pathname).toBe(draft.path);
      await page.getByRole('link', { name: 'Resume draft', exact: true }).click();
      expect(new URL(page.url()).searchParams.get('draftVersionId')).toBe(draft.id);
      await page.goto('/work');
      await page.getByRole('region', { name: taskName }).getByRole('link').click();
      await after(page);
    },
  }] });
}

const browser = await chromium.launch();
const books = [...fixtureBooks];
let operator, author, delegated, sponsored, liveBallot, mcp;
try {
  await withProfileNames(profiles, async () => {
    seedBooks();
    operator = await session(browser, 'operator');
    author = await session(browser, 'employee');
    const supplier = await session(browser, 'supplier');
    delegated = await operator.write('createAuthorityGrant', {
      participantId: 'supplier-delegate', teamId: 'team_operations', capabilities: ['knowledge:draft'],
      reason: 'Allow the supplier representative to maintain the Operations application checklist.',
    }, {}, 201);
    const supplierDraft = await personalDraft(supplier, books);
    const ballotCandidate = await proposalFixture(operator, operator, { documentId: fixtureBooks[0], title: 'Supplier onboarding' });
    expect(ballotCandidate.version.number).toBe(4);
    await withReferenceTime(opensAt, async () => {
      liveBallot = await ballotFixture(operator, ballotCandidate, closesAt, opensAt);
      const ballotId = liveBallot.id;
      const { ballot, slots } = await supplier.read('getBallot', { ballotId });
      expect(ballot).toMatchObject({ state: 'open', opensAt, closesAt });
      const [slot] = slots.filter(({ state }) => state === 'eligible');
      expect(slot).toBeDefined();
      const supplierView = { role: 'supplier', participantId: 'supplier-delegate',
        task: 'Candidate v4 · Supplier chamber · Northline Systems', draft: supplierDraft };
      showThreeUnread(supplierView.participantId, fixtureBooks[0], `ver_${fixtureBooks[0]}`);
      await capture({ ...supplierView, state: 'default', taskName: 'Voting open', taskUrl: liveBallot.path,
        height: 805, date: closesAt, images: { 1440: 'docs/mockups/work/index.png', 390: 'docs/mockups/work/mobile.png' },
        after: (page) => expect(page.getByRole('heading', { name: 'Review ballot' })).toBeVisible() });
      const candidateVersionId = ballotCandidate.version.id;
      const receipt = await supplier.write('castVote', { candidateVersionId, participationId: slot.id, choice: 'approve' }, { ballotId });
      await capture({ ...supplierView, state: 'vote-received', taskName: 'Vote received', taskUrl: receipt.path,
        height: 781, images: { 1440: 'docs/mockups/work/vote-received.png', 390: 'docs/mockups/work/vote-received-mobile.png' },
        after: (page) => expect(page.getByRole('heading', { name: 'Vote receipt' })).toBeVisible() });
      await operator.write('cancelBallot', { candidateVersionId, reason: 'Complete this disposable visual audit.' }, { ballotId });
      liveBallot = undefined;
    });

    const employeeDraft = await personalDraft(author, books);
    const documentId = fixtureBooks[1];
    const { effectiveVersion: base } = await author.read('getDocument', { documentId });
    sponsored = await author.write('createAgentGrant', {
      agentId: 'sponsored-drafter', targetIds: [documentId, 'doc_improve_supplier_participation'],
      scopes: ['knowledge:draft', 'proposals:read', 'proposals:draft'], expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    }, {}, 201);
    const { client, transport } = sandboxMcpClient(await sponsoredToken('mcp'));
    mcp = client;
    await client.connect(transport);
    async function call(name, args) {
      const result = await client.callTool({ name, arguments: { ...args, idempotencyKey: crypto.randomUUID() } });
      expect(result.isError, JSON.stringify(result.structuredContent)).not.toBe(true);
      return result.structuredContent.result;
    }
    const edition = await call('teamseed_draft_version', {
      documentId, baseVersionId: base.id, title: base.title, summary: 'Specify who confirms receipt of each application.',
      bodyMarkdown: base.bodyMarkdown + '\n\n## Confirm receipt\n\nThe reviewer sends a receipt to the applicant.',
      links: base.links.map(({ relation, target }) => ({ relation, target })),
    });
    expect(edition.number).toBe(4);
    const candidate = await call('teamseed_draft_proposal', {
      documentId, baseVersionId: base.id, candidateVersionId: edition.id, title: 'Supplier onboarding',
      rationale: 'Give suppliers a confirmation that they can cite in follow-up.',
    });
    showThreeUnread('employee-author', fixtureBooks[0], `ver_${fixtureBooks[0]}`);
    await capture({ state: 'agent-draft-ready', role: 'employee', participantId: 'employee-author',
      draft: employeeDraft, height: 780, taskName: 'Supplier onboarding v4 is ready to check', taskUrl: candidate.reviewPath,
      task: 'Private draft by Supplier docs assistant · Sponsored by you',
      images: { 1440: 'docs/mockups/work/agent-draft-ready.png', 390: 'docs/mockups/work/agent-draft-ready-mobile.png' },
      after: (page) => expect(page.getByRole('heading', { name: 'Check agent draft' })).toBeVisible() });
  });
} finally {
  try {
    if (liveBallot) await withReferenceTime(opensAt, () => operator.write('cancelBallot', {
      candidateVersionId: liveBallot.candidateVersionId, reason: 'Clean up this disposable visual audit.',
    }, { ballotId: liveBallot.id }));
    if (sponsored) await author.write('revokeAgentGrant', { expectedRevision: sponsored.revision,
      reason: 'Complete this disposable visual audit.' }, { grantId: sponsored.id });
    if (delegated) await operator.write('revokeAuthorityGrant', { expectedRevision: delegated.revision,
      reason: 'Complete this disposable visual audit.' }, { grantId: delegated.id });
  } finally {
    clearUnreadFixture();
    const ids = books.map((book) => `'${book}'`).join(',');
    sql(`BEGIN;
      DELETE FROM notice_reads WHERE event_id IN (SELECT id FROM work_events WHERE document_id IN (${ids}));
      DELETE FROM work_events WHERE document_id IN (${ids});
      DELETE FROM ballot_votes WHERE ballot_id IN (SELECT id FROM ballots WHERE document_id IN (${ids}));
      DELETE FROM ballot_participation WHERE ballot_id IN (SELECT id FROM ballots WHERE document_id IN (${ids}));
      DELETE FROM ballot_seats WHERE ballot_id IN (SELECT id FROM ballots WHERE document_id IN (${ids}));
      DELETE FROM ballots WHERE document_id IN (${ids});
      DELETE FROM proposal_candidates WHERE document_id IN (${ids});
      DELETE FROM proposals WHERE document_id IN (${ids});
      DELETE FROM effective_editions WHERE document_id IN (${ids});
      DELETE FROM document_editions WHERE document_id IN (${ids});
      DELETE FROM documents WHERE id IN (${ids});
    COMMIT;`);
    await mcp?.close();
    await browser.close();
  }
}

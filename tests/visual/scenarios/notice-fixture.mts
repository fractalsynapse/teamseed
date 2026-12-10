import { chromium, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { sandboxMcpClient, sponsoredToken } from '../../acceptance/live-clients.ts';
import { sql } from '../db.mts';
import { cloneStrategy } from '../publication/clone-audit-strategy.mts';
import { ballotFixture, proposalFixture, session } from './governance-fixture.mts';

export const supplier = 'supplier-delegate';
export const reviewer = 'governance-operator';
const sponsor = 'employee-author';
const agent = 'sponsored-drafter';
const memberBook = 'doc_visual_notices_supplier';
const reviewBook = 'doc_visual_notices_review';
const baseVersion = (book) => `ver_${book}_3`;
const publicationSlug = 'supplier-onboarding-notice-fixture';

async function submitAgentProposal(author, client) {
  const { effectiveVersion } = await author.read('getDocument', { documentId: reviewBook });
  async function call(name, args) {
    const result = await client.callTool({ name, arguments: { ...args, idempotencyKey: randomUUID() } });
    expect(result.isError, JSON.stringify(result.structuredContent)).not.toBe(true);
    return result.structuredContent.result;
  }
  const candidate = await call('teamseed_draft_version', {
    documentId: reviewBook, baseVersionId: effectiveVersion.id, title: effectiveVersion.title,
    summary: 'Draft a clear notice handoff.', bodyMarkdown: effectiveVersion.bodyMarkdown + '\n\n## Application handoff\n\nSend applicants a confirmation.',
    links: effectiveVersion.links.map(({ relation, target }) => ({ relation, target })),
  });
  expect(candidate.number).toBe(4);
  const proposal = await call('teamseed_draft_proposal', {
    documentId: reviewBook, baseVersionId: effectiveVersion.id, candidateVersionId: candidate.id,
    title: 'Review Supplier onboarding', rationale: 'Keep the exact attribution available to reviewers.',
  });
  return author.write('sendProposalForReview', { candidateVersionId: candidate.id, expectedRevision: proposal.revision }, { proposalId: proposal.id });
}

function pinDeliveredNotices({ ballot, deliberation, handoff, publication }) {
  sql(`BEGIN;
    CREATE TABLE visual_notices_recipients AS SELECT id, recipient_id FROM work_events WHERE notice_topic IS NOT NULL;
    UPDATE work_events SET recipient_id='visual-notices-suppressed' WHERE id IN (SELECT id FROM visual_notices_recipients);
    UPDATE work_events AS event SET occurred_at=fixture.occurred::timestamptz, recipient_id=fixture.recipient,
      notice_title=coalesce(fixture.title, event.notice_title), delivered_at=clock_timestamp()
      FROM (VALUES
        ('${ballot.id}', 'ballot.created', 'open', '2026-12-04T14:15:00Z', '${supplier}', 'Vote on the Supplier onboarding revision'),
        ('${deliberation.id}', 'proposal.review_stage_changed', 'deliberation', '2026-12-03T20:05:00Z', '${supplier}', 'Supplier onboarding opened for deliberation'),
        ('${handoff.id}', 'proposal.review_stage_changed', 'in_review', '2026-12-03T18:46:00Z', '${reviewer}', NULL),
        ('${publication.id}', 'publication.published', 'published', '2026-12-02T16:45:00Z', NULL, 'Supplier onboarding · Version 3 published')
      ) AS fixture(target, name, state, occurred, recipient, title)
      WHERE event.target_id=fixture.target AND event.event=fixture.name AND event.result=fixture.state;
    INSERT INTO work_events (id, workspace_id, event, target_kind, target_id, actor_id, result, occurred_at,
      notice_topic, notice_title, notice_path, recipient_id, delivered_at)
      SELECT 'visual_notices_membership', workspace_id, 'membership.updated', 'membership', id, '${reviewer}', state,
        '2026-12-04T14:10:00Z', 'membership', 'Your Platfolio membership was updated', '/work/account/membership', '${supplier}', now()
      FROM memberships WHERE id='mem_fixture_supplier';
    INSERT INTO notice_reads (event_id, participant_id)
      SELECT event.id, actor.id FROM work_events event CROSS JOIN (VALUES ('${supplier}'), ('${reviewer}'), ('${sponsor}')) actor(id)
      WHERE event.target_id='${publication.id}' AND event.notice_topic='publication';
  COMMIT;`);
}

export function resetNoticeRead(id) {
  expect(id).toMatch(/^[a-z0-9_-]+$/);
  sql(`DELETE FROM notice_reads WHERE event_id='${id}' AND participant_id='${supplier}';`);
}

export async function withNoticeFixtures(use) {
  const browser = await chromium.launch();
  const { client, transport } = sandboxMcpClient(await sponsoredToken('mcp'));
  let author, grant;
  let pinned = false;
  try {
    author = await session(browser, 'employee');
    const operator = await session(browser, 'operator');
    for (const book of [memberBook, reviewBook]) {
      cloneStrategy(sql, book, baseVersion(book));
      sql(`UPDATE governance_editions SET content=jsonb_set(content,'{measureTargets}','[]') WHERE document_id='${book}';`);
    }
    const draft = await proposalFixture(author, operator, { documentId: memberBook, title: 'Supplier onboarding' });
    expect(draft.version.number).toBe(4);
    const ballot = await ballotFixture(operator, draft);
    grant = await author.write('createAgentGrant', { agentId: agent, targetIds: [reviewBook, 'doc_improve_supplier_participation'],
      scopes: ['knowledge:draft', 'proposals:read', 'proposals:draft'], expiresAt: new Date(Date.now() + 15 * 60_000).toISOString() }, {}, 201);
    await client.connect(transport);
    const handoff = await submitAgentProposal(author, client);
    const preview = await operator.write('createPublicationPreview', {
      source: { kind: 'document', documentId: memberBook, versionId: baseVersion(memberBook) }, slug: publicationSlug,
    }, {}, 201);
    const publication = await operator.write('publishEdition', { digest: preview.digest }, { previewId: preview.id }, 201);
    pinDeliveredNotices({ ballot, deliberation: draft.proposal, handoff, publication });
    pinned = true;
    await use({ ballot, deliberation: draft.proposal, handoff, publication });
  } finally {
    try {
      if (grant) await author.write('revokeAgentGrant', { expectedRevision: grant.revision, reason: 'Finish the disposable notice audit.' }, { grantId: grant.id });
    } finally {
      sql(`BEGIN;
        ${pinned ? 'UPDATE work_events e SET recipient_id=s.recipient_id FROM visual_notices_recipients s WHERE e.id=s.id; DROP TABLE visual_notices_recipients;' : ''}
        DELETE FROM notice_reads WHERE event_id IN (SELECT id FROM work_events WHERE document_id IN ('${reviewBook}','${memberBook}') OR id='visual_notices_membership');
        DELETE FROM work_events WHERE document_id IN ('${reviewBook}','${memberBook}') OR id='visual_notices_membership';
        DELETE FROM publication_audit WHERE publication_id IN (SELECT id FROM publications WHERE slug='${publicationSlug}');
        DELETE FROM publications WHERE slug='${publicationSlug}';
        DELETE FROM publication_series WHERE slug='${publicationSlug}';
        DELETE FROM publication_previews WHERE preview->'edition'->>'slug'='${publicationSlug}';
        DELETE FROM ballot_participation WHERE ballot_id IN (SELECT id FROM ballots WHERE document_id='${memberBook}');
        DELETE FROM ballot_seats WHERE ballot_id IN (SELECT id FROM ballots WHERE document_id='${memberBook}');
        DELETE FROM ballots WHERE document_id='${memberBook}';
        DELETE FROM proposal_candidates WHERE document_id IN ('${reviewBook}','${memberBook}');
        DELETE FROM proposals WHERE document_id IN ('${reviewBook}','${memberBook}');
        DELETE FROM governance_adoptions WHERE document_id IN ('${reviewBook}','${memberBook}');
        DELETE FROM governance_editions WHERE document_id IN ('${reviewBook}','${memberBook}');
        DELETE FROM governance_books WHERE id IN ('${reviewBook}','${memberBook}');
      COMMIT;`);
      await client.close();
      await browser.close();
    }
  }
}

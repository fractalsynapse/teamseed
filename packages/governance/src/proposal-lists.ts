import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Principal } from '../../access/src/principal.ts';
import { canReadProposalReview, scopedCapability } from '../../access/src/authority.ts';
import { selectRecordAuthority } from '../../access/src/agent-grants.ts';
import { membershipPage, type PageInput } from '../../access/src/membership/records.ts';
import { proposalDiscussionPath } from '../../ui/src/site/routes.ts';
import { documentChoice, namedChoices, type ChoiceQuery } from '../../access/src/named-choices.ts';
import { bookTitle, readBooks, type BookSnapshot } from '../../knowledge/src/books.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { canReadProposal, canWriteProposal, isProposalAuthor, projectProposal, projectReadableProposal, readProposalContext, proposalReviewPath, selectProposals, selectReadableProposals,
  type Executor, type ProposalRow, type ProposalState } from './proposal-records.ts';

export async function listProposals(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, input: PageInput & { state?: ProposalState; documentId?: string }, now = new Date()) {
  const snapshot = await readBooks(publishing, db, actor, now);
  if (input.documentId) snapshot.book(input.documentId);
  return membershipPage(db, actor, input, ['proposals', input.state ?? null, input.documentId ?? null], async (after, limit) => {
    const visible: ReturnType<typeof projectReadableProposal>[] = [];
    const bookIds = Array.from(snapshot.books.keys());
    // Fill the page after policy checks, including when many preliminary drafts are private.
    while (visible.length < limit && bookIds.length) {
      const { rows } = await db.query<ProposalRow>(`${selectReadableProposals}
        LEFT JOIN proposals previous ON previous.workspace_id = $1 AND previous.id = $3
        WHERE p.workspace_id = $1 AND p.document_id = ANY($2::text[])
        AND (previous.id IS NULL OR (p.created_at, p.id COLLATE "C") < (previous.created_at, previous.id COLLATE "C"))
        AND ($4::text IS NULL OR p.state = $4) AND ($5::text IS NULL OR p.document_id = $5)
        ORDER BY p.created_at DESC, p.id COLLATE "C" DESC LIMIT 100`,
      [actor.workspaceId, bookIds, after, input.state ?? null, input.documentId ?? null]);
      for (const row of rows) {
        const book = snapshot.book(row.document_id);
        if (canReadProposal(actor, book, row)) visible.push(projectReadableProposal(row, snapshot, book, actor));
      }
      if (rows.length < 100) break;
      after = rows.at(-1)!.id;
    }
    return visible.slice(0, limit);
  });
}

export function listProposalDocumentOptions(publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces'>, db: Executor, actor: Principal, input: ChoiceQuery & { documentId?: string }, now = new Date()) {
  return namedChoices(publishing.workspaces, db, actor, input, ['proposal-documents'], input.documentId, async () => {
    const snapshot = await readBooks(publishing, db, actor, now);
    if (input.documentId) {
      const book = snapshot.book(input.documentId);
      return [documentChoice(book.id, bookTitle(snapshot, book))];
    }
    const { rows } = await db.query<ProposalRow>(`${selectProposals} WHERE p.workspace_id = $1 AND p.document_id = ANY($2::text[])`,
      [actor.workspaceId, [...snapshot.books.keys()]]);
    const ids = new Set(rows.filter((row) => canReadProposal(actor, snapshot.book(row.document_id), row)).map(({ document_id }) => document_id));
    return [...ids].map((id) => documentChoice(id, bookTitle(snapshot, snapshot.book(id))));
  });
}

export async function listSponsoredDrafts(db: Executor, actor: Principal, snapshot: BookSnapshot) {
  const { rows } = await db.query<ProposalRow>(`${selectProposals}
    JOIN proposal_candidates c ON c.proposal_id = p.id AND c.version_id = p.candidate_version_id
    WHERE p.workspace_id = $1 AND p.sponsor_id = $2 AND p.state = 'draft' AND p.document_id = ANY($3::text[])
    ORDER BY c.saved_at DESC, p.id COLLATE "C" DESC LIMIT 8`, [actor.workspaceId, actor.id, [...snapshot.books.keys()]]);
  return rows.filter((row) => snapshot.exact(row.document_id, row.candidate_version_id)).map(projectProposal);
}

export async function retainedGrantReviews(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, sponsor: Principal, grantIds: string[], now: Date) {
  const links = new Map<string, { proposalId: string; candidateVersionId: string; candidateNumber: number; title: string; path: string }[]>();
  if (!grantIds.length) return links;
  const snapshot = await readBooks(publishing, db, sponsor, now);
  const { rows } = await db.query<ProposalRow & { candidate_id: string; candidate_grant_id: string }>(`
    SELECT proposal.*, candidate.version_id AS candidate_id, candidate.grant_id AS candidate_grant_id
    FROM (${selectProposals} WHERE p.workspace_id = $1) proposal
    JOIN proposal_candidates candidate ON candidate.proposal_id = proposal.id
    WHERE candidate.grant_id = ANY($2::text[]) AND candidate.sponsor_id = $3
    ORDER BY candidate.saved_at DESC, candidate.revision DESC, candidate.proposal_id`, [sponsor.workspaceId, grantIds, sponsor.id]);
  for (const row of rows) {
    const book = snapshot.books.get(row.document_id);
    if (!book || !scopedCapability(sponsor, 'proposals:read', book.team_id) || !canReadProposal(sponsor, book, row)) continue;
    const version = snapshot.exact(book.id, row.candidate_id);
    if (!version || (version.parent_version_id && !snapshot.exact(book.id, version.parent_version_id))) continue;
    const linked = links.get(row.candidate_grant_id) ?? [];
    linked.push({ proposalId: row.id, candidateVersionId: version.id, candidateNumber: version.number,
      title: version.content.title, path: proposalReviewPath(row.id, version.id) });
    links.set(row.candidate_grant_id, linked);
  }
  return links;
}

type NoteRow = { id: string; candidate_version_id: string; author_id: string; notes: string; created_at: Date };

type CandidateRow = { version_id: string; actor_id: string; sponsor_id: string | null; saved_at: Date; discussion_opened_at: Date | null };

export async function listProposalCandidates(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, id: string, input: PageInput, now = new Date()) {
  const { snapshot, book } = await readProposalContext(publishing, db, actor, id, now);
  const authorized = new Map(snapshot.history(book.id).map((edition) => [edition.id, edition]));
  const discussionAuthorized = canWriteProposal(actor, book, 'arguments:read') && (!actor.grants
    || Boolean(selectRecordAuthority(actor, 'arguments:read', book.id, book.team_id, book.visibility)));
  const page = await membershipPage(db, actor, input, ['candidate-history', id], async (after, limit) => {
    const { rows } = await db.query<CandidateRow>(`SELECT c.* FROM proposal_candidates c
      LEFT JOIN proposal_candidates previous ON previous.proposal_id = $1 AND previous.version_id = $3
      WHERE c.proposal_id = $1 AND c.version_id = ANY($2::text[]) AND (previous.version_id IS NULL OR c.revision < previous.revision)
      ORDER BY c.revision DESC LIMIT $4`, [id, [...authorized.keys()], after, limit]);
    return rows.map((row) => {
      const edition = authorized.get(row.version_id)!;
      const discussionOpened = Boolean(row.discussion_opened_at);
      return { id: row.version_id, documentId: book.id, versionId: row.version_id, number: edition.number,
        baseVersionId: edition.parent_version_id, savedAt: row.saved_at.toISOString(), authorId: edition.author_id ?? row.actor_id,
        sponsorId: edition.sponsor_id ?? row.sponsor_id, discussionOpened, reviewPath: proposalReviewPath(id, row.version_id),
        ...(discussionOpened && discussionAuthorized ? { discussionPath: proposalDiscussionPath(id, row.version_id) } : {}) };
    });
  });
  return { items: page.items.map(({ id: _cursorId, ...item }) => item), nextCursor: page.nextCursor };
}

export async function listReviewNotes(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, id: string, input: PageInput, now = new Date()) {
  const { row, book } = await readProposalContext(publishing, db, actor, id, now);
  if (!(isProposalAuthor(actor, row, book) || canReadProposalReview(actor, book.team_id))) throw unavailableRecord();
  return membershipPage(db, actor, input, ['proposal-review-notes', id], async (after, limit) => {
    const { rows } = await db.query<NoteRow>(`SELECT * FROM proposal_review_notes WHERE proposal_id = $1
      AND id COLLATE "C" > $2 ORDER BY id COLLATE "C" LIMIT $3`, [id, after, limit]);
    return rows.map(({ id, candidate_version_id, author_id, notes, created_at }) => ({ id, candidateVersionId: candidate_version_id,
      authorId: author_id, notes, createdAt: created_at.toISOString() }));
  });
}

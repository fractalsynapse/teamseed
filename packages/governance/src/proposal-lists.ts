import type { Principal } from '../../access/src/principal.ts';
import { membershipPage, type PageInput } from '../../access/src/membership/records.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { canReadProposal, canWriteProposal, isProposalAuthor, projectProposal, proposalById, selectProposals,
  type Executor, type ProposalRow, type ProposalState } from './proposal-records.ts';

export async function listProposals(db: Executor, actor: Principal, input: PageInput & { state?: ProposalState; documentId?: string }, now = new Date()) {
  const snapshot = await readBooks(db, actor, now);
  if (input.documentId) snapshot.book(input.documentId);
  return membershipPage(db, actor, input, ['proposals', input.state ?? null, input.documentId ?? null], async (after, limit) => {
    const visible: ReturnType<typeof projectProposal>[] = [];
    const bookIds = Array.from(snapshot.books.keys());
    // Fill the page after policy checks, including when many preliminary drafts are private.
    while (visible.length < limit && bookIds.length) {
      const { rows } = await db.query<ProposalRow>(`${selectProposals}
        LEFT JOIN proposals previous ON previous.workspace_id = $1 AND previous.id = $3
        WHERE p.workspace_id = $1 AND p.document_id = ANY($2::text[])
        AND (previous.id IS NULL OR (p.created_at, p.id COLLATE "C") < (previous.created_at, previous.id COLLATE "C"))
        AND ($4::text IS NULL OR p.state = $4) AND ($5::text IS NULL OR p.document_id = $5)
        ORDER BY p.created_at DESC, p.id COLLATE "C" DESC LIMIT 100`,
      [actor.workspaceId, bookIds, after, input.state ?? null, input.documentId ?? null]);
      for (const row of rows) {
        if (canReadProposal(actor, snapshot.book(row.document_id), row)) visible.push(projectProposal(row));
      }
      if (rows.length < 100) break;
      after = rows.at(-1)!.id;
    }
    return visible.slice(0, limit);
  });
}

type NoteRow = { id: string; candidate_version_id: string; author_id: string; notes: string; created_at: Date };

export async function listReviewNotes(db: Executor, actor: Principal, id: string, input: PageInput, now = new Date()) {
  const row = await proposalById(db, actor.workspaceId, id);
  const snapshot = await readBooks(db, actor, now);
  const book = snapshot.book(row.document_id);
  if (!canReadProposal(actor, book, row) || !(isProposalAuthor(actor, row, book) || canWriteProposal(actor, book, 'proposals:review'))) throw unavailableRecord();
  return membershipPage(db, actor, input, ['proposal-review-notes', id], async (after, limit) => {
    const { rows } = await db.query<NoteRow>(`SELECT * FROM proposal_review_notes WHERE proposal_id = $1
      AND id COLLATE "C" > $2 ORDER BY id COLLATE "C" LIMIT $3`, [id, after, limit]);
    return rows.map(({ id, candidate_version_id, author_id, notes, created_at }) => ({ id, candidateVersionId: candidate_version_id,
      authorId: author_id, notes, createdAt: created_at.toISOString() }));
  });
}

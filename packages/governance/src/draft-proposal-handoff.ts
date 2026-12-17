import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import type { Book, Edition } from '../../knowledge/src/books.ts';
import type { ReadDraftProposalHandoff } from '../../knowledge/src/draft-handoff.ts';
import { canReadProposal, canWriteProposal, proposalReviewPath, selectProposals, type Executor, type ProposalRow } from './proposal-records.ts';

export function canHandOffDraft(actor: Principal, book: Book, edition: Edition) {
  return actor.kind === 'human' && Boolean(actor.sessionDigest)
    && [edition.author_id, edition.sponsor_id].includes(actor.id)
    && canWriteProposal(actor, book, 'proposals:draft') && canWriteProposal(actor, book, 'proposals:submit');
}

export async function findCandidateProposal(db: Executor, actor: Principal, book: Book, versionId: string) {
  const { rows } = await db.query<ProposalRow>(`${selectProposals}
    WHERE p.workspace_id = $1 AND p.document_id = $2 AND
      (p.candidate_version_id = $3 OR EXISTS (SELECT 1 FROM proposal_candidates c
        WHERE c.proposal_id = p.id AND c.version_id = $3))
    ORDER BY p.created_at, p.id COLLATE "C"`, [actor.workspaceId, book.id, versionId]);
  return { proposal: rows.find((row) => canReadProposal(actor, book, row)), linked: rows.length > 0 };
}

export const readDraftProposalHandoff: ReadDraftProposalHandoff = async (db, actor, snapshot, book, edition) => {
  if (edition.effectiveAt || edition.participant_visible || !canHandOffDraft(actor, book, edition)) return undefined;
  const { proposal, linked } = await findCandidateProposal(db, actor, book, edition.id);
  if (proposal) return { mode: 'resume', path: proposalReviewPath(proposal.id, edition.id) };
  if (linked || edition.parent_version_id !== (snapshot.effective(book.id)?.id ?? null)) return undefined;
  const path = sitePath('document-revision', { documentId: book.id });
  return { mode: 'prepare', path: `${path}?${new URLSearchParams({ draftVersionId: edition.id, review: '1' })}` };
};

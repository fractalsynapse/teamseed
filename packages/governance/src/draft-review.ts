import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { AuthorizeDraftReview } from '../../knowledge/src/draft-review.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { canWriteProposal, isProposalAuthor, proposalById, readProposalContext } from './proposal-records.ts';

export const draftReviewPolicy = (publishing: Pick<PublishingDataAccess, 'versions'>): AuthorizeDraftReview => async (db, author, documentId, context, mode) => {
  if (author.kind !== 'human') throw unavailableRecord();
  const { row: observed, snapshot, book } = await readProposalContext(publishing, db, author, context.proposalId);
  if (book.id !== documentId || !isProposalAuthor(author, observed, book) || !snapshot.exact(documentId, context.candidateVersionId))
    throw unavailableRecord();
  const row = mode === 'save' ? await proposalById(db, author.workspaceId, context.proposalId, true) : observed;
  if (mode === 'save') {
    if (!canWriteProposal(author, book, 'proposals:draft')) throw unavailableRecord();
    if (row.candidate_version_id !== context.candidateVersionId || row.ballot_id || !['draft', 'deliberation'].includes(row.state))
      throw new OperationProblem(409, 'transition_conflict', 'Reopen the proposal and review its active candidate.');
  } else if (row.candidate_version_id !== context.candidateVersionId) {
    const { rowCount } = await db.query('SELECT 1 FROM proposal_candidates WHERE proposal_id = $1 AND version_id = $2',
      [row.id, context.candidateVersionId]);
    if (!rowCount) throw unavailableRecord();
  }
};

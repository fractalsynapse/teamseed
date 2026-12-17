import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { listProposalCandidates, listProposalDocumentOptions, listProposals, listReviewNotes } from './proposal-lists.ts';
import { getProposal } from './proposal-records.ts';
import { createProposal, replaceCandidate, reviewProposal } from './proposal-writes.ts';
import { participantOperation } from '../../runtime/src/operations.ts';

export default definePlugin({
  mount() {},
  operations(ctx) {
    const pool = ctx.teamseedPool;
    function review(operation: 'sendProposalForReview' | 'openDeliberation' | 'requestProposalChanges') {
      return participantOperation(({ path, body }, actor, key) => reviewProposal(ctx.publishingDataAccess, pool, actor, String(path.proposalId),
        { operation, input: body } as Parameters<typeof reviewProposal>[4], key));
    }
    return {
      listProposalDocumentOptions: participantOperation(({ query }, actor) => listProposalDocumentOptions(ctx.publishingDataAccess, pool, actor, query)),
      listProposals: participantOperation(({ query }, actor) => listProposals(ctx.publishingDataAccess, pool, actor, query)),
      getProposal: participantOperation(({ path, query }, actor) => getProposal(ctx.publishingDataAccess, pool, actor, String(path.proposalId), query.candidateVersionId as string | undefined)),
      listProposalCandidates: participantOperation(({ path, query }, actor) => listProposalCandidates(ctx.publishingDataAccess, pool, actor, String(path.proposalId), query)),
      createProposal: participantOperation(({ body }, actor, key) => createProposal(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createProposal>[3], key)),
      replaceProposalCandidate: participantOperation(({ path, body }, actor, key) => replaceCandidate(ctx.publishingDataAccess, pool, actor, String(path.proposalId), body as Parameters<typeof replaceCandidate>[4], key)),
      listProposalReviewNotes: participantOperation(({ path, query }, actor) => listReviewNotes(ctx.publishingDataAccess, pool, actor, String(path.proposalId), query)),
      sendProposalForReview: review('sendProposalForReview'),
      openDeliberation: review('openDeliberation'),
      requestProposalChanges: review('requestProposalChanges'),
    };
  },
});

import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { listProposalCandidates, listProposalDocumentOptions, listProposals, listReviewNotes } from './proposal-lists.ts';
import { getProposal } from './proposal-records.ts';
import { createProposal, replaceCandidate, reviewProposal } from './proposal-writes.ts';
import { participantOperation } from '../../runtime/src/operations.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<never>()(ctx => {
    const pool = ctx.publishingDatabase;
    function review(operation: 'sendProposalForReview' | 'openDeliberation' | 'requestProposalChanges') {
      return participantOperation(({ path, body }, actor, key) => reviewProposal(ctx.publishingDataAccess, pool, actor, String(path.proposalId),
        { operation, input: body } as Parameters<typeof reviewProposal>[4], key));
    }
    return { ctx, pool, review };
  }, {
      listProposalDocumentOptions: ({ ctx, pool }) => participantOperation(({ query }, actor) => listProposalDocumentOptions(ctx.publishingDataAccess, pool, actor, query)),
      listProposals: ({ ctx, pool }) => participantOperation(({ query }, actor) => listProposals(ctx.publishingDataAccess, pool, actor, query)),
      getProposal: ({ ctx, pool }) => participantOperation(({ path, query }, actor) => getProposal(ctx.publishingDataAccess, pool, actor, String(path.proposalId), query.candidateVersionId as string | undefined)),
      listProposalCandidates: ({ ctx, pool }) => participantOperation(({ path, query }, actor) => listProposalCandidates(ctx.publishingDataAccess, pool, actor, String(path.proposalId), query)),
      createProposal: ({ ctx, pool }) => participantOperation(({ body }, actor, key) => createProposal(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createProposal>[3], key)),
      replaceProposalCandidate: ({ ctx, pool }) => participantOperation(({ path, body }, actor, key) => replaceCandidate(ctx.publishingDataAccess, pool, actor, String(path.proposalId), body as Parameters<typeof replaceCandidate>[4], key)),
      listProposalReviewNotes: ({ ctx, pool }) => participantOperation(({ path, query }, actor) => listReviewNotes(ctx.publishingDataAccess, pool, actor, String(path.proposalId), query)),
      sendProposalForReview: ({ review }) => review('sendProposalForReview'),
      openDeliberation: ({ review }) => review('openDeliberation'),
      requestProposalChanges: ({ review }) => review('requestProposalChanges'),
    }),
});

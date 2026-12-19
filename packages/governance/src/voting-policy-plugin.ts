import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { evaluateVotingPolicy } from './policy-evaluation.ts';
import { getBylawAmendmentCaretaker, recordBylawAmendmentCommencement } from './bylaw-caretaker.ts';
import { getVotingPolicy, listVotingPolicies } from './voting-policy.ts';
import { participantOperation } from '../../runtime/src/operations.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<never>()(ctx => {
    const pool = ctx.publishingDatabase;
    return { ctx, pool };
  }, {
      evaluateVotingPolicy: ({ ctx, pool }) => participantOperation(({ body }, actor, key) => evaluateVotingPolicy(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof evaluateVotingPolicy>[3], key)),
      listVotingPolicies: ({ ctx, pool }) => participantOperation(({ query }, actor) => listVotingPolicies(ctx.publishingDataAccess, pool, actor, query)),
      getBylawAmendmentCaretaker: ({ ctx, pool }) => participantOperation((_, actor) => getBylawAmendmentCaretaker(ctx.publishingDataAccess, pool, actor, visualReferenceTime())),
      recordBylawAmendmentCommencement: ({ ctx, pool }) => participantOperation(({ body }, actor, key) => recordBylawAmendmentCommencement(ctx.publishingDataAccess, pool, actor,
      body as Parameters<typeof recordBylawAmendmentCommencement>[3], key)),
      getVotingPolicy: ({ ctx, pool }) => participantOperation(({ path }, actor) => getVotingPolicy(ctx.publishingDataAccess, pool, actor, String(path.policyVersionId))),
    }),
});

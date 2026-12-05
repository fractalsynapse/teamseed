import type { Context } from 'cordis';
import type { Principal } from '../../access/src/principal.ts';
import type { OperationInput } from '../../runtime/src/operations.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { listProposalCandidates, listProposals, listReviewNotes } from './proposal-lists.ts';
import { getProposal } from './proposal-records.ts';
import { createProposal, replaceCandidate, reviewProposal } from './proposal-writes.ts';
import { listArguments } from './argument-records.ts';
import { moderateArgument, postArgument } from './argument-writes.ts';
import { listAuditEvents } from './argument-audit.ts';

export const governancePlugin = {
  inject: ['teamseedOperations', 'teamseedPool'],
  apply(ctx: Context) {
    const pool = ctx.teamseedPool;
    function register(id: string, handle: (input: OperationInput, principal: Principal, key: string) => unknown) {
      ctx.effect(() => ctx.teamseedOperations.register(id, (input, principal) => {
        if (!principal) throw unavailableRecord();
        return handle(input, principal, String(input.header['Idempotency-Key'] ?? ''));
      }));
    }
    register('listProposals', ({ query }, actor) => listProposals(pool, actor, query));
    register('getProposal', ({ path, query }, actor) => getProposal(pool, actor, String(path.proposalId), query.candidateVersionId as string | undefined));
    register('listProposalCandidates', ({ path, query }, actor) => listProposalCandidates(pool, actor, String(path.proposalId), query));
    register('createProposal', ({ body }, actor, key) => createProposal(pool, actor, body as Parameters<typeof createProposal>[2], key));
    register('replaceProposalCandidate', ({ path, body }, actor, key) => replaceCandidate(pool, actor, String(path.proposalId), body as Parameters<typeof replaceCandidate>[3], key));
    register('listProposalReviewNotes', ({ path, query }, actor) => listReviewNotes(pool, actor, String(path.proposalId), query));
    register('listArguments', ({ path, query }, actor) => listArguments(pool, actor, String(path.proposalId), query));
    register('postArgument', ({ path, body }, actor, key) => postArgument(pool, actor, String(path.proposalId), body as Parameters<typeof postArgument>[3], key));
    register('moderateArgument', ({ path, body }, actor, key) => moderateArgument(pool, actor, String(path.proposalId), String(path.argumentId), body as Parameters<typeof moderateArgument>[4], key));
    register('listAuditEvents', ({ query }, actor) => listAuditEvents(pool, actor, query));
    for (const operation of ['sendProposalForReview', 'openDeliberation', 'requestProposalChanges'] as const) {
      register(operation, ({ path, body }, actor, key) => reviewProposal(pool, actor, String(path.proposalId), { operation, input: body } as Parameters<typeof reviewProposal>[3], key));
    }
  },
};

import type { Context } from 'cordis';
import type { Principal } from '../../access/src/principal.ts';
import type { OperationInput } from '../../runtime/src/operations.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { pollTask } from '../../runtime/src/poll-task.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { listProposalCandidates, listProposalDocumentOptions, listProposals, listReviewNotes } from './proposal-lists.ts';
import { getProposal } from './proposal-records.ts';
import { createProposal, replaceCandidate, reviewProposal } from './proposal-writes.ts';
import { getArgument, listArgumentRevisions, listArguments } from './argument-records.ts';
import { moderateArgument, postArgument, reviseArgument, setArgumentUpvote } from './argument-writes.ts';
import { listAuditEvents } from './argument-audit.ts';
import { listArgumentComments, moderateArgumentThread, postArgumentComment } from './argument-comments.ts';
import { getChamber, listChambers } from './chambers.ts';
import { evaluateVotingPolicy } from './policy-evaluation.ts';
import { getBylawAmendmentCaretaker, recordBylawAmendmentCommencement, recordPendingCaretakerActivations } from './bylaw-caretaker.ts';
import { getVotingPolicy, listVotingPolicies } from './voting-policy.ts';
import { previewBallot } from './ballot-preparation.ts';
import { listBallots } from './ballot-records.ts';
import { cancelBallot, openBallot } from './ballot-writes.ts';
import { getDecision, listDecisionDocumentOptions, listDecisions } from './decision-records.ts';
import { getBallot } from './ballot-detail.ts';
import { castVote, getVoteReceipt } from './ballot-participation.ts';
import { finalizeBallot } from './ballot-finalization.ts';

export const governancePlugin = {
  inject: ['teamseedOperations', 'teamseedPool', 'teamseedInstallation'],
  apply(ctx: Context) {
    const pool = ctx.teamseedPool;
    const workspaceId = ctx.teamseedInstallation.workspaceId;
    ctx.effect(() => pollTask(() => recordPendingCaretakerActivations(pool, workspaceId),
      (error?: unknown) => console.error('Caretaker activation could not be recorded.', error), 30_000));
    function register(id: string, handle: (input: OperationInput, principal: Principal, key: string) => unknown) {
      ctx.effect(() => ctx.teamseedOperations.register(id, (input, principal) => {
        if (!principal) throw unavailableRecord();
        return handle(input, principal, String(input.header['Idempotency-Key'] ?? ''));
      }));
    }
    register('listProposalDocumentOptions', ({ query }, actor) => listProposalDocumentOptions(pool, actor, query));
    register('listProposals', ({ query }, actor) => listProposals(pool, actor, query));
    register('getProposal', ({ path, query }, actor) => getProposal(pool, actor, String(path.proposalId), query.candidateVersionId as string | undefined));
    register('listProposalCandidates', ({ path, query }, actor) => listProposalCandidates(pool, actor, String(path.proposalId), query));
    register('createProposal', ({ body }, actor, key) => createProposal(pool, actor, body as Parameters<typeof createProposal>[2], key));
    register('replaceProposalCandidate', ({ path, body }, actor, key) => replaceCandidate(pool, actor, String(path.proposalId), body as Parameters<typeof replaceCandidate>[3], key));
    register('listProposalReviewNotes', ({ path, query }, actor) => listReviewNotes(pool, actor, String(path.proposalId), query));
    register('listArguments', ({ path, query }, actor) => listArguments(pool, actor, String(path.proposalId), query));
    register('getArgument', ({ path, query }, actor) => getArgument(pool, actor, String(path.proposalId), String(path.argumentId), query.argumentRevisionId as string | undefined));
    register('listArgumentRevisions', ({ path, query }, actor) => listArgumentRevisions(pool, actor, String(path.proposalId), String(path.argumentId), query));
    register('postArgument', ({ path, body }, actor, key) => postArgument(pool, actor, String(path.proposalId), body as Parameters<typeof postArgument>[3], key));
    register('reviseArgument', ({ path, body }, actor, key) => reviseArgument(pool, actor, String(path.proposalId), String(path.argumentId), body as Parameters<typeof reviseArgument>[4], key));
    register('setArgumentUpvote', ({ path, body }, actor, key) => setArgumentUpvote(pool, actor, String(path.proposalId), String(path.argumentId), body as Parameters<typeof setArgumentUpvote>[4], key));
    register('moderateArgument', ({ path, body }, actor, key) => moderateArgument(pool, actor, String(path.proposalId), String(path.argumentId), body as Parameters<typeof moderateArgument>[4], key, visualReferenceTime()));
    register('listArgumentComments', ({ path, query }, actor) => listArgumentComments(pool, actor, String(path.proposalId), String(path.argumentId), query as Parameters<typeof listArgumentComments>[4]));
    register('postArgumentComment', ({ path, body }, actor, key) => postArgumentComment(pool, actor, String(path.proposalId), String(path.argumentId), body as Parameters<typeof postArgumentComment>[4], key));
    register('moderateArgumentThread', ({ path, body }, actor, key) => moderateArgumentThread(pool, actor, String(path.proposalId), String(path.argumentId), String(path.commentId), body as Parameters<typeof moderateArgumentThread>[5], key));
    register('listAuditEvents', ({ query }, actor) => listAuditEvents(pool, actor, query));
    register('listChambers', ({ query }, actor) => listChambers(pool, actor, query));
    register('getChamber', ({ path }, actor) => getChamber(pool, actor, String(path.chamberId), visualReferenceTime()));
    register('evaluateVotingPolicy', ({ body }, actor, key) => evaluateVotingPolicy(pool, actor, body as Parameters<typeof evaluateVotingPolicy>[2], key));
    register('listVotingPolicies', ({ query }, actor) => listVotingPolicies(pool, actor, query));
    register('getBylawAmendmentCaretaker', (_, actor) => getBylawAmendmentCaretaker(pool, actor, visualReferenceTime()));
    register('recordBylawAmendmentCommencement', ({ body }, actor, key) => recordBylawAmendmentCommencement(pool, actor,
      body as Parameters<typeof recordBylawAmendmentCommencement>[2], key));
    register('getVotingPolicy', ({ path }, actor) => getVotingPolicy(pool, actor, String(path.policyVersionId)));
    register('previewBallot', ({ path, query }, actor) => previewBallot(pool, actor, String(path.proposalId), String(query.candidateVersionId), visualReferenceTime()));
    register('openBallot', ({ path, body }, actor, key) => openBallot(pool, actor, String(path.proposalId), body as Parameters<typeof openBallot>[3], key, visualReferenceTime()));
    register('cancelBallot', ({ path, body }, actor, key) => cancelBallot(pool, actor, String(path.ballotId), body as Parameters<typeof cancelBallot>[3], key, visualReferenceTime()));
    register('finalizeBallot', ({ path, body }, actor, key) => finalizeBallot(pool, actor, String(path.ballotId), body as Parameters<typeof finalizeBallot>[3], key, visualReferenceTime()));
    register('listBallots', ({ query }, actor) => listBallots(pool, actor, query, visualReferenceTime()));
    register('getBallot', ({ path }, actor) => getBallot(pool, actor, String(path.ballotId), visualReferenceTime()));
    register('castVote', ({ path, body }, actor, key) => castVote(pool, actor, String(path.ballotId), body as Parameters<typeof castVote>[3], key, visualReferenceTime()));
    register('getVoteReceipt', ({ path }, actor) => getVoteReceipt(pool, actor, String(path.ballotId), String(path.receiptId), visualReferenceTime()));
    register('listDecisionDocumentOptions', ({ query }, actor) => listDecisionDocumentOptions(pool, actor, query));
    register('listDecisions', ({ query }, actor) => listDecisions(pool, actor, query));
    register('getDecision', ({ path }, actor) => getDecision(pool, actor, String(path.decisionId)));
    for (const operation of ['sendProposalForReview', 'openDeliberation', 'requestProposalChanges'] as const) {
      register(operation, ({ path, body }, actor, key) => reviewProposal(pool, actor, String(path.proposalId), { operation, input: body } as Parameters<typeof reviewProposal>[3], key));
    }
  },
};

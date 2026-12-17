import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type {} from '@fractalsynapse/treeseed/publishing/document-versions';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { previewBallot } from './ballot-preparation.ts';
import { listBallots } from './ballot-records.ts';
import { cancelBallot, openBallot } from './ballot-writes.ts';
import { getBallot } from './ballot-detail.ts';
import { castVote, getVoteReceipt } from './ballot-participation.ts';
import { finalizeBallot } from './ballot-finalization.ts';
import { participantOperation } from '../../runtime/src/operations.ts';

export default definePlugin({
  mount() {},
  operations(ctx) {
    const { teamseedPool: pool, publishingDocumentVersions: versions } = ctx;
    return {
      previewBallot: participantOperation(({ path, query }, actor) => previewBallot(ctx.publishingDataAccess, pool, actor, String(path.proposalId), String(query.candidateVersionId), visualReferenceTime())),
      openBallot: participantOperation(({ path, body }, actor, key) => openBallot(ctx.publishingDataAccess, pool, actor, String(path.proposalId), body as Parameters<typeof openBallot>[4], key, visualReferenceTime())),
      cancelBallot: participantOperation(({ path, body }, actor, key) => cancelBallot(ctx.publishingDataAccess, pool, actor, String(path.ballotId), body as Parameters<typeof cancelBallot>[4], key, visualReferenceTime())),
      finalizeBallot: participantOperation(({ path, body }, actor, key) => finalizeBallot(ctx.publishingDataAccess,
        pool, actor, String(path.ballotId), body as Parameters<typeof finalizeBallot>[4], key, visualReferenceTime(), versions)),
      listBallots: participantOperation(({ query }, actor) => listBallots(ctx.publishingDataAccess, pool, actor, query, visualReferenceTime())),
      getBallot: participantOperation(({ path }, actor) => getBallot(ctx.publishingDataAccess, pool, actor, String(path.ballotId), visualReferenceTime())),
      castVote: participantOperation(({ path, body }, actor, key) => castVote(ctx.publishingDataAccess, pool, actor, String(path.ballotId), body as Parameters<typeof castVote>[4], key, visualReferenceTime())),
      getVoteReceipt: participantOperation(({ path }, actor) => getVoteReceipt(ctx.publishingDataAccess, pool, actor, String(path.ballotId), String(path.receiptId), visualReferenceTime())),
    };
  },
});

import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { getArgument, listArgumentRevisions, listArguments } from './argument-records.ts';
import { moderateArgument, postArgument, reviseArgument, setArgumentUpvote } from './argument-writes.ts';
import { listAuditEvents } from './argument-audit.ts';
import { listArgumentComments, moderateArgumentThread, postArgumentComment } from './argument-comments.ts';
import { participantOperation } from '../../runtime/src/operations.ts';

export default definePlugin({
  mount() {},
  operations(ctx) {
    const pool = ctx.teamseedPool;
    return {
      listArguments: participantOperation(({ path, query }, actor) => listArguments(ctx.publishingDataAccess, pool, actor, String(path.proposalId), query)),
      getArgument: participantOperation(({ path, query }, actor) => getArgument(ctx.publishingDataAccess, pool, actor, String(path.proposalId), String(path.argumentId), query.argumentRevisionId as string | undefined)),
      listArgumentRevisions: participantOperation(({ path, query }, actor) => listArgumentRevisions(ctx.publishingDataAccess, pool, actor, String(path.proposalId), String(path.argumentId), query)),
      postArgument: participantOperation(({ path, body }, actor, key) => postArgument(ctx.publishingDataAccess, pool, actor, String(path.proposalId), body as Parameters<typeof postArgument>[4], key)),
      reviseArgument: participantOperation(({ path, body }, actor, key) => reviseArgument(ctx.publishingDataAccess, pool, actor, String(path.proposalId), String(path.argumentId), body as Parameters<typeof reviseArgument>[5], key)),
      setArgumentUpvote: participantOperation(({ path, body }, actor, key) => setArgumentUpvote(ctx.publishingDataAccess, pool, actor, String(path.proposalId), String(path.argumentId), body as Parameters<typeof setArgumentUpvote>[5], key)),
      moderateArgument: participantOperation(({ path, body }, actor, key) => moderateArgument(ctx.publishingDataAccess, pool, actor, String(path.proposalId), String(path.argumentId), body as Parameters<typeof moderateArgument>[5], key, visualReferenceTime())),
      listArgumentComments: participantOperation(({ path, query }, actor) => listArgumentComments(ctx.publishingDataAccess, pool, actor, String(path.proposalId), String(path.argumentId), query as Parameters<typeof listArgumentComments>[5])),
      postArgumentComment: participantOperation(({ path, body }, actor, key) => postArgumentComment(ctx.publishingDataAccess, pool, actor, String(path.proposalId), String(path.argumentId), body as Parameters<typeof postArgumentComment>[5], key)),
      moderateArgumentThread: participantOperation(({ path, body }, actor, key) => moderateArgumentThread(ctx.publishingDataAccess, pool, actor, String(path.proposalId), String(path.argumentId), String(path.commentId), body as Parameters<typeof moderateArgumentThread>[6], key)),
      listAuditEvents: participantOperation(({ query }, actor) => listAuditEvents(ctx.publishingDataAccess, pool, actor, query)),
    };
  },
});

import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { integrationsPaused } from '../../runtime/src/restoration.ts';
import type { Principal } from '../../access/src/principal.ts';
import { pollTask } from '../../runtime/src/poll-task.ts';
import { workEventNoticeSource } from '../../runtime/src/work-events.ts';
import { getNoticePreferences, listNotices, markNoticeRead, saveNoticePreferences, type NoticePreferences } from './notices.ts';

export default definePlugin({
  inject: ['teamseedPool','teamseedInstallation','publishingDataAccess'],
  apply(ctx) {
    const pool = ctx.teamseedPool;
    const { workspaceId } = ctx.teamseedInstallation;
    const projectPendingNotices = ctx.publishingDataAccess.notices.queuedNoticeDelivery(workEventNoticeSource);
    if (process.env.TEAMSEED_NOTICE_DELIVERY !== '0') ctx.effect(() => pollTask(async () => {
      if (!await integrationsPaused(pool, workspaceId)) await projectPendingNotices(pool, workspaceId);
    }, () => console.error('The local notice queue could not be read.')));
  },
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.teamseedPool;
    return { ctx, pool };
  }, {
      getNoticePreferences: ({ pool }) => participantOperation((_input, principal) => getNoticePreferences(pool, principal)),
      saveNoticePreferences: ({ ctx, pool }) => participantOperation(({ body }, principal, key) => saveNoticePreferences(ctx.publishingDataAccess, pool, principal, body as NoticePreferences, key)),
      listNotices: ({ ctx, pool }) => participantOperation(({ query }, principal) => listNotices(ctx.publishingDataAccess, pool, principal, query)),
      markNoticeRead: ({ ctx, pool }) => participantOperation(({ path }, principal, key) => markNoticeRead(ctx.publishingDataAccess, pool, principal, String(path.noticeId), key)),
    }),
});

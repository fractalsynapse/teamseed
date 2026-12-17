import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { integrationsPaused } from '../../runtime/src/restoration.ts';
import type { Principal } from '../../access/src/principal.ts';
import { pollTask } from '../../runtime/src/poll-task.ts';
import { projectPendingNotices } from '../../runtime/src/work-events.ts';
import { getNoticePreferences, listNotices, markNoticeRead, saveNoticePreferences, type NoticePreferences } from './notices.ts';

export default definePlugin({
  mount(ctx) {
    const pool = ctx.teamseedPool;
    const { workspaceId } = ctx.teamseedInstallation;
    if (process.env.TEAMSEED_NOTICE_DELIVERY !== '0') ctx.effect(() => pollTask(async () => {
      if (!await integrationsPaused(pool, workspaceId)) await projectPendingNotices(pool, workspaceId);
    }, () => console.error('The local notice queue could not be read.')));
  },
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    return {
      getNoticePreferences: participantOperation((_input, principal) => getNoticePreferences(pool, principal)),
      saveNoticePreferences: participantOperation(({ body }, principal, key) => saveNoticePreferences(ctx.publishingDataAccess, pool, principal, body as NoticePreferences, key)),
      listNotices: participantOperation(({ query }, principal) => listNotices(ctx.publishingDataAccess, pool, principal, query)),
      markNoticeRead: participantOperation(({ path }, principal, key) => markNoticeRead(ctx.publishingDataAccess, pool, principal, String(path.noticeId), key)),
    };
  },
});

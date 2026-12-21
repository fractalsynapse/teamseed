import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { integrationsPaused } from '../../runtime/src/restoration.ts';
import { projectPendingNotices } from '../../runtime/src/work-events.ts';
import { cooperativeNoticePolicy } from './notices.ts';

export default definePlugin({
  provides: ['workspaceNoticePolicy'],
  inject: ['publishingDatabase', 'teamseedInstallation', 'publishingDataAccess'],
  apply(ctx) {
    const pool = ctx.publishingDatabase;
    const { workspaceId } = ctx.teamseedInstallation;
    ctx.provide('workspaceNoticePolicy', {
      ...cooperativeNoticePolicy(ctx.publishingDataAccess),
      delivery: process.env.TEAMSEED_NOTICE_DELIVERY === '0' ? undefined : {
        deliver: () => projectPendingNotices(pool, workspaceId),
        paused: () => integrationsPaused(ctx.publishingDataAccess, pool, workspaceId),
      },
    });
  },
});

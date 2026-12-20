import type { WorkspaceNoticeOperations } from '@fractalsynapse/treeseed/workspace/notice-workflow';
import type { Principal } from '../../access/src/principal.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { integrationsPaused } from '../../runtime/src/restoration.ts';
import { workEventNoticeSource } from '../../runtime/src/work-events.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { cooperativeNoticeWorkflow, type NoticePreferences } from './notices.ts';

export default definePlugin({
  provides: ['workspaceNoticePolicy'],
  inject: ['publishingDatabase', 'teamseedInstallation', 'publishingDataAccess'],
  apply(ctx) {
    const pool = ctx.publishingDatabase;
    const { workspaceId } = ctx.teamseedInstallation;
    const notices = cooperativeNoticeWorkflow(ctx.publishingDataAccess);
    const policy: WorkspaceNoticeOperations<Principal> = {
      unavailable: unavailableRecord,
      preferences: actor => notices.preferences(pool, actor),
      save: (actor, input, key) => notices.save(pool, actor, input as NoticePreferences, key),
      list: (actor, query) => notices.list(pool, actor, query),
      markRead: (actor, id, key) => notices.markRead(pool, actor, id, key),
      delivery: process.env.TEAMSEED_NOTICE_DELIVERY === '0' ? undefined : {
        source: workEventNoticeSource,
        paused: () => integrationsPaused(ctx.publishingDataAccess, pool, workspaceId),
        workspace: workspaceId,
      },
    };
    ctx.provide('workspaceNoticePolicy', policy);
  },
});

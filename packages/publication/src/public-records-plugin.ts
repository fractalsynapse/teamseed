import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { listPublicRecords, openPublicRecord } from './public-records.ts';
import type { Principal } from '../../access/src/principal.ts';
import { downloadPublicKnowledgeExport, previewPublicKnowledgeExport } from './public-export.ts';
import type { PublicShelf } from './shelves.ts';
import { readPublicProfile } from '../../runtime/src/installation.ts';

declare module 'cordis' {
  interface Context {
    teamseedPublicLibraryCursorKey: string;
  }
}

export default definePlugin({
  provides: ['teamseedPublicLibraryCursorKey'],
  inject: ['teamseedConfig','teamseedPool','teamseedInstallation','publishingDataAccess'],
  async apply(ctx) {
    const { workspaceId } = ctx.teamseedInstallation;
    const { rows: [workspace] } = await ctx.teamseedPool.query<{ signing_key: string }>(
      'SELECT signing_key FROM library_cursor_keys WHERE workspace_id=$1', [workspaceId]);
    if (!workspace) throw new Error('Public library pagination is unavailable.');
    ctx.provide('teamseedPublicLibraryCursorKey', workspace.signing_key);
  },
  operations: defineOperations<Principal>()(ctx => {
    const { teamseedConfig: config, teamseedPool: pool, teamseedInstallation: { workspaceId }, teamseedPublicLibraryCursorKey } = ctx;
    return { ctx, config, pool, workspaceId, teamseedPublicLibraryCursorKey };
  }, {
      listPublicRecords: ({ ctx, pool, workspaceId, teamseedPublicLibraryCursorKey }) => ({ query }) => listPublicRecords(ctx.publishingDataAccess, pool, workspaceId, query, teamseedPublicLibraryCursorKey),
      previewPublicKnowledgeExport: ({ ctx, pool, workspaceId }) => ({ query }) =>
          previewPublicKnowledgeExport(ctx.publishingDataAccess, pool, workspaceId, query.shelves as PublicShelf[] | undefined),
      downloadPublicKnowledgeExport: ({ ctx, config, pool, workspaceId }) => ({ query }) =>
          downloadPublicKnowledgeExport(ctx.publishingDataAccess, pool, workspaceId, (transaction) => readPublicProfile(ctx.publishingDataAccess, transaction, config), query.shelves as PublicShelf[] | undefined),
      getPublicRecord: ({ ctx, pool, workspaceId }) => ({ path, query }) => openPublicRecord(ctx.publishingDataAccess, pool, workspaceId, String(path.slug), typeof query.versionId === 'string' ? query.versionId : undefined),
    }),
});

import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { listPublicRecords, openPublicRecord, type PublicLibraryCursor } from './public-records.ts';
import type { Principal } from '../../access/src/principal.ts';
import { downloadPublicKnowledgeExport, previewPublicKnowledgeExport } from './public-export.ts';
import type { PublicShelf } from './shelves.ts';
import { readPublicProfile } from '../../runtime/src/installation.ts';

import { membershipPageErrors } from '../../access/src/membership/records.ts';

declare module 'cordis' {
  interface Context {
    teamseedPublicLibraryCursor: PublicLibraryCursor;
  }
}

export default definePlugin({
  provides: ['teamseedPublicLibraryCursor'],
  inject: ['teamseedConfig','teamseedPool','teamseedInstallation','publishingDataAccess'],
  async apply(ctx) {
    const { workspaceId } = ctx.teamseedInstallation;
    const sign = await ctx.publishingDataAccess.workspaces.workspaceCursorSigner(ctx.teamseedPool, workspaceId, {
      ...membershipPageErrors, unavailable: () => new Error('Public library pagination is unavailable.'),
    });
    ctx.provide('teamseedPublicLibraryCursor', sign);
  },
  operations: defineOperations<Principal>()(ctx => {
    const { teamseedConfig: config, teamseedPool: pool, teamseedInstallation: { workspaceId }, teamseedPublicLibraryCursor } = ctx;
    return { ctx, config, pool, workspaceId, teamseedPublicLibraryCursor };
  }, {
      listPublicRecords: ({ ctx, pool, workspaceId, teamseedPublicLibraryCursor }) => ({ query }) => listPublicRecords(ctx.publishingDataAccess, pool, workspaceId, query, teamseedPublicLibraryCursor),
      previewPublicKnowledgeExport: ({ ctx, pool, workspaceId }) => ({ query }) =>
          previewPublicKnowledgeExport(ctx.publishingDataAccess, pool, workspaceId, query.shelves as PublicShelf[] | undefined),
      downloadPublicKnowledgeExport: ({ ctx, config, pool, workspaceId }) => ({ query }) =>
          downloadPublicKnowledgeExport(ctx.publishingDataAccess, pool, workspaceId, (transaction) => readPublicProfile(ctx.publishingDataAccess, transaction, config), query.shelves as PublicShelf[] | undefined),
      getPublicRecord: ({ ctx, pool, workspaceId }) => ({ path, query }) => openPublicRecord(ctx.publishingDataAccess, pool, workspaceId, String(path.slug), typeof query.versionId === 'string' ? query.versionId : undefined),
    }),
});

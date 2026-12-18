import type { Context } from 'cordis';
import { defineOperations } from '@fractalsynapse/treeseed/sdk';
import { listPublicRecords, openPublicRecord, type PublicLibraryCursor } from './public-records.ts';
import type { Principal } from '../../access/src/principal.ts';
import { downloadPublicKnowledgeExport, previewPublicKnowledgeExport } from './public-export.ts';
import type { PublicShelf } from './shelves.ts';
import { readPublicProfile } from '../../runtime/src/installation.ts';

import { membershipPageErrors } from '../../access/src/membership/records.ts';

const cursors = new WeakMap<Context, PublicLibraryCursor>();

export async function prepareCooperativePublicCatalog(ctx: Context) {
  const { workspaceId } = ctx.teamseedInstallation;
  const sign = await ctx.publishingDataAccess.workspaces.workspaceCursorSigner(ctx.teamseedPool, workspaceId, {
    ...membershipPageErrors, unavailable: () => new Error('Public library pagination is unavailable.'),
  });
  cursors.set(ctx, sign);
}

export const cooperativePublicOperations = defineOperations<Principal>()(ctx => {
    const { teamseedConfig: config, teamseedPool: pool, teamseedInstallation: { workspaceId } } = ctx;
    return { ctx, config, pool, workspaceId, sign: cursors.get(ctx)! };
  }, {
      listPublicRecords: ({ ctx, pool, workspaceId, sign }) => ({ query }) => listPublicRecords(ctx.publishingDataAccess, pool, workspaceId, query, sign),
      previewPublicKnowledgeExport: ({ ctx, pool, workspaceId }) => ({ query }) =>
          previewPublicKnowledgeExport(ctx.publishingDataAccess, pool, workspaceId, query.shelves as PublicShelf[] | undefined),
      downloadPublicKnowledgeExport: ({ ctx, config, pool, workspaceId }) => ({ query }) =>
          downloadPublicKnowledgeExport(ctx.publishingDataAccess, pool, workspaceId, (transaction) => readPublicProfile(ctx.publishingDataAccess, transaction, config), query.shelves as PublicShelf[] | undefined),
      getPublicRecord: ({ ctx, pool, workspaceId }) => ({ path, query }) => openPublicRecord(ctx.publishingDataAccess, pool, workspaceId, String(path.slug), typeof query.versionId === 'string' ? query.versionId : undefined),
    });

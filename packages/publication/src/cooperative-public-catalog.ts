import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { PublicRecordOperations } from '@fractalsynapse/treeseed/publishing/public-record-operations';
import { listPublicRecords, openPublicRecord } from './public-records.ts';
import { downloadPublicKnowledgeExport, previewPublicKnowledgeExport } from './public-export.ts';
import type { PublicShelf } from './shelves.ts';
import { readPublicProfile } from '../../runtime/src/installation.ts';
import { membershipPageErrors } from '../../access/src/membership/records.ts';

export default definePlugin({
  provides: ['publicRecordPolicy'],
  inject: ['publishingDataAccess', 'teamseedConfig', 'publishingDatabase', 'teamseedInstallation'],
  async apply(ctx) {
    const { publishingDataAccess: data, teamseedConfig: config, publishingDatabase: pool, teamseedInstallation: { workspaceId } } = ctx;
    const sign = await data.workspaces.workspaceCursorSigner(pool, workspaceId, {
      ...membershipPageErrors, unavailable: () => new Error('Public library pagination is unavailable.'),
    });
    const policy: PublicRecordOperations = {
      list: query => listPublicRecords(data, pool, workspaceId, query, sign),
      previewExport: shelves => previewPublicKnowledgeExport(data, pool, workspaceId, shelves as PublicShelf[] | undefined),
      downloadExport: shelves => downloadPublicKnowledgeExport(data, pool, workspaceId,
        transaction => readPublicProfile(data, transaction, config), shelves as PublicShelf[] | undefined),
      read: (slug, version) => openPublicRecord(data, pool, workspaceId, slug, version),
    };
    ctx.provide('publicRecordPolicy', policy);
  },
});

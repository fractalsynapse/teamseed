import type { Principal } from '../../access/src/principal.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type {} from '@fractalsynapse/treeseed/publishing/export-storage';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { createExports } from './exports.ts';

export default definePlugin({
  inject: ['teamseedPool','teamseedContracts','teamseedConfig','publishingExportStorage','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const contracts = ctx.teamseedContracts;
    const pool = ctx.teamseedPool;
    const config = ctx.teamseedConfig;
    const download = contracts.operations.get('downloadKnowledgeExport');
    const template = contracts.resources.knowledge_export.uriTemplate;
    if (!download) throw new Error('The approved knowledge export download is missing.');
    const exports = createExports(ctx.publishingDataAccess, pool, ctx.publishingExportStorage.markdown, (exportId) => ({
      downloadPath: `/api/v1${expandPath(download.path, { exportId })}`,
      resourceUri: expandPath(template, { exportId }),
    }), config.knowledgeExportFilenamePrefix);
    return { ctx, contracts, pool, config, download, template, exports };
  }, {
      createKnowledgeExport: ({ exports }) => async ({ body, header }, principal, channel) => {
        if (!principal) throw unavailableRecord();
        return exports.create(principal, (body as { documentIds?: string[] }).documentIds, String(header['Idempotency-Key']), channel);
      },
      getKnowledgeExport: ({ exports }) => async ({ path }, principal) => {
        if (!principal) throw unavailableRecord();
        return exports.read(principal, String(path.exportId));
      },
      downloadKnowledgeExport: ({ download, exports }) => async ({ path }, principal) => {
        if (!principal) throw unavailableRecord();
        return exports.download(principal, String(path.exportId));
      },
    }),
});

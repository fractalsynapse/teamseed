import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import type { Principal } from '../../access/src/principal.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type {} from '@fractalsynapse/treeseed/publishing/export-storage';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { createExports } from './exports.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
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
    return {
      createKnowledgeExport: async ({ body, header }, principal, channel) => {
        if (!principal) throw unavailableRecord();
        return exports.create(principal, (body as { documentIds?: string[] }).documentIds, String(header['Idempotency-Key']), channel);
      },
      getKnowledgeExport: async ({ path }, principal) => {
        if (!principal) throw unavailableRecord();
        return exports.read(principal, String(path.exportId));
      },
      downloadKnowledgeExport: async ({ path }, principal) => {
        if (!principal) throw unavailableRecord();
        return exports.download(principal, String(path.exportId));
      },
    };
  },
});

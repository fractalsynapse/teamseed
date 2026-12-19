import type { Principal } from '../../access/src/principal.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Context } from 'cordis';
import type { WorkspaceMarkdownOperations } from '@fractalsynapse/treeseed/publishing/workspace-markdown';
import type {} from '@fractalsynapse/treeseed/publishing/export-storage';
import type {} from '@fractalsynapse/treeseed/publishing/workflows';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { createExports } from './exports.ts';

function markdownOperations(ctx: Context): WorkspaceMarkdownOperations<Principal> {
    const contracts = ctx.teamseedContracts;
    const pool = ctx.publishingDatabase;
    const config = ctx.teamseedConfig;
    const download = contracts.operations.get('downloadKnowledgeExport');
    const template = contracts.resources.knowledge_export.uriTemplate;
    if (!download) throw new Error('The approved knowledge export download is missing.');
    const exports = createExports(ctx.publishingDataAccess, pool, ctx.publishingExportStorage.markdown, (exportId) => ({
      downloadPath: `/api/v1${expandPath(download.path, { exportId })}`,
      resourceUri: expandPath(template, { exportId }),
    }), config.knowledgeExportFilenamePrefix, ctx.publishingWorkflows.workspaceMarkdownExports);
    return { ...exports, unavailable: unavailableRecord };
}

export default definePlugin({
  provides: ['workspaceMarkdownOperations'],
  inject: ['teamseedContracts','publishingDatabase','teamseedConfig','publishingDataAccess','publishingExportStorage','publishingWorkflows'],
  apply(ctx) { ctx.provide('workspaceMarkdownOperations', markdownOperations(ctx)); },
});

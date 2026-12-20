import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type {} from '@fractalsynapse/treeseed/publishing/markdown-operations';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { markdownPolicy } from './exports.ts';

export default definePlugin({
  provides: ['workspaceMarkdownPolicy'],
  inject: ['teamseedContracts', 'teamseedConfig', 'publishingDataAccess'],
  apply(ctx) {
    const contracts = ctx.teamseedContracts;
    const download = contracts.operations.get('downloadKnowledgeExport');
    const template = contracts.resources.knowledge_export.uriTemplate;
    if (!download) throw new Error('The approved knowledge export download is missing.');
    ctx.provide('workspaceMarkdownPolicy', {
      ...markdownPolicy(ctx.publishingDataAccess, exportId => ({
        downloadPath: `/api/v1${expandPath(download.path, { exportId })}`,
        resourceUri: expandPath(template, { exportId }),
      })),
      filenamePrefix: ctx.teamseedConfig.knowledgeExportFilenamePrefix,
    });
  },
});

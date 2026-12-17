import { definePlugin } from '@fractalsynapse/treeseed/sdk';

export default definePlugin({
  routes: [
    {id: 'strategy-progress', pattern: '/work/knowledge/[documentId]/progress', entrypoint: './pages/work/knowledge/[documentId]/progress.astro'},
    {id: 'document-revision', pattern: '/work/knowledge/[documentId]/revise', entrypoint: './pages/work/knowledge/[documentId]/revise.astro'},
    {id: 'knowledge', pattern: '/work/knowledge', entrypoint: './pages/work/knowledge/index.astro'},
    {id: 'knowledge-xml', pattern: '/work/knowledge/exports', entrypoint: './pages/work/knowledge/exports.astro'},
    {id: 'document-version', pattern: '/work/knowledge/[documentId]/versions/[versionId]', entrypoint: './pages/work/knowledge/[documentId]/versions/[versionId].astro'},
    {id: 'document', pattern: '/work/knowledge/[documentId]', entrypoint: './pages/work/knowledge/[documentId]/index.astro'},
    {id: 'document-new', pattern: '/work/knowledge/new', entrypoint: './pages/work/knowledge/new.astro'},
  ], apply() {} });

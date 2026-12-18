import { definePlugin } from '@fractalsynapse/treeseed/sdk';

export default definePlugin({
  webComponents: {
    documentPresentation: '../../../ui/src/work/CooperativeDocument.astro',
    editionChanges: '../../../ui/src/work/CooperativeEditionChanges.astro',
    historyCandidate: '../../../ui/src/work/CooperativeHistoryCandidate.astro',
    documentEditor: '../../../ui/src/work/CooperativeDocumentEditor.astro',
    documentHandoff: '../../../ui/src/work/CooperativeDocumentHandoff.astro',
  },
  routes: [
    {id: 'strategy-progress', pattern: '/work/knowledge/[documentId]/progress', entrypoint: './pages/work/knowledge/[documentId]/progress.astro'},
    {id: 'document-revision', pattern: '/work/knowledge/[documentId]/revise', entrypoint: '@fractalsynapse/treeseed/web/pages/document-draft.astro', components: ['workspaceLayout', 'documentEditor', 'documentHandoff']},
    {id: 'knowledge', pattern: '/work/knowledge', entrypoint: '@fractalsynapse/treeseed/web/pages/document-library.astro', components: ['workspaceLayout']},
    {id: 'knowledge-xml', pattern: '/work/knowledge/exports', entrypoint: '@fractalsynapse/treeseed/web/pages/xml-exports.astro', components: ['workspaceLayout']},
    {id: 'document-version', pattern: '/work/knowledge/[documentId]/versions/[versionId]', entrypoint: '@fractalsynapse/treeseed/web/pages/private-document.astro', components: ['workspaceLayout', 'documentPresentation', 'editionChanges', 'historyCandidate']},
    {id: 'document', pattern: '/work/knowledge/[documentId]', entrypoint: '@fractalsynapse/treeseed/web/pages/private-document.astro', components: ['workspaceLayout', 'documentPresentation', 'editionChanges', 'historyCandidate']},
    {id: 'document-new', pattern: '/work/knowledge/new', entrypoint: '@fractalsynapse/treeseed/web/pages/document-draft.astro', components: ['workspaceLayout', 'documentEditor', 'documentHandoff']},
  ], apply() {} });

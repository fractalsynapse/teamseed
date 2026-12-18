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
  ], apply() {} });

import { loadExportPage as loadPage } from '@fractalsynapse/treeseed/web/export-preview';
import { csrfForRequest } from '../../../access/src/browser-sessions.ts';
import { sitePath } from './routes.ts';
import type { KnowledgeExport } from '../../../knowledge/src/exports.ts';
import type { LibraryPage } from '../../../knowledge/src/library.ts';
import type { Detail } from './knowledge-client.ts';
import { fetchOperation, apiEndpoint } from './api-client.ts';

export function loadExportPage(request: Request, id: string, xml = false) {
  return loadPage<KnowledgeExport, LibraryPage['items'][number], LibraryPage, NonNullable<Detail['selectedVersion']>>(request, id, xml, {
    list: query => fetchOperation(request, 'listDocuments', {}, query),
    snapshot: exportId => fetchOperation(request, 'getKnowledgeExport', { exportId }),
    document: (documentId, versionId) => fetchOperation(request, 'getDocument', { documentId },
      versionId ? new URLSearchParams({ versionId }) : undefined),
    csrf: () => csrfForRequest(request),
    signIn: sitePath('sign-in'),
    action: apiEndpoint(xml ? 'createCurrentKnowledgeXml' : 'createKnowledgeExport'),
    listPath: apiEndpoint('listDocuments'),
    xmlPreviewPath: sitePath('knowledge-xml'),
  });
}

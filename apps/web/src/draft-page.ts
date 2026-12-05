import { csrfForRequest } from '../../../packages/access/src/browser-sessions.ts';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import { supplierFixture } from '../../../packages/knowledge/src/fixtures.ts';
import type { LibraryPage } from '../../../packages/knowledge/src/library.ts';
import type { Detail } from './knowledge-client.ts';
import { fetchOperation, apiEndpoint } from './api-client.ts';

export async function loadDraftPage(request: Request, documentId?: string) {
  const response = documentId
    ? await fetchOperation(request, 'getDocument', { documentId })
    : await fetchOperation(request, 'listDocuments', {}, new URLSearchParams({ limit: '1' }));
  const csrf = csrfForRequest(request);
  if (response.status === 401 || !csrf) {
    const resume = documentId ? sitePath('document-revision', { documentId }) : sitePath('document-new');
    return { signIn: `${sitePath('sign-in')}?${new URLSearchParams({ continue: resume })}` };
  }
  if (!response.ok) return { unavailable: true };
  const detail: Detail | undefined = documentId ? await response.json() : undefined;
  const parents = new URLSearchParams({ limit: '100' });
  parents.append('types', 'objective');
  parents.append('types', 'goal');
  const parentResponse = await fetchOperation(request, 'listDocuments', {}, parents);
  if (!parentResponse.ok) return { unavailable: true };
  const parentPage: LibraryPage = await parentResponse.json();
  const fixture = supplierFixture();

  return { editor: {
    current: detail?.effectiveVersion ?? undefined, type: detail?.document.type, parentOptions: parentPage.items,
    measures: documentId === fixture.documents.strategy.id ? [fixture.measure] : [],
    csrf, createPath: apiEndpoint('createDocument'), versionPath: apiEndpoint('createDocumentVersion'),
  } };
}

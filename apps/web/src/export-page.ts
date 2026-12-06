import { csrfForRequest } from '../../../packages/access/src/browser-sessions.ts';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { KnowledgeExport } from '../../../packages/knowledge/src/exports.ts';
import type { LibraryPage } from '../../../packages/knowledge/src/library.ts';
import type { Detail } from './knowledge-client.ts';
import { fetchOperation, apiEndpoint } from './api-client.ts';

export async function loadExportPage(request: Request, id: string) {
  const create = id === 'new';
  const select = new URLSearchParams({ limit: '30' });
  const response = create
    ? await fetchOperation(request, 'listDocuments', {}, select)
    : await fetchOperation(request, 'getKnowledgeExport', { exportId: id });

  if (response.status === 401) {
    const url = new URL(request.url);
    return { signIn: `${sitePath('sign-in')}?${new URLSearchParams({ continue: sitePath('knowledge') + url.search })}` };
  }
  if (!create && (response.status === 403 || response.status === 404)) return { unavailableSnapshot: true };
  if (!response.ok) return { unavailable: true };
  if (!create) {
    const snapshot: KnowledgeExport = await response.json();
    const first = snapshot.editions[0];
    const exact = first && await fetchOperation(request, 'getDocument', { documentId: first.documentId },
      new URLSearchParams({ versionId: first.versionId }));
    const detail: Detail | undefined = exact?.ok ? await exact.json() : undefined;
    const effective = detail?.effectiveVersion;
    return { snapshot, excerpt: detail?.selectedVersion && { type: detail.document.type, edition: detail.selectedVersion },
      superseded: Boolean(snapshot.editions.length === 1 && effective && effective.id !== first?.versionId &&
        effective.effectiveAt && Date.parse(effective.effectiveAt) > Date.parse(snapshot.receipt.asOf)) };
  }

  const csrf = csrfForRequest(request);
  if (!csrf) return { unavailable: true };
  const options: LibraryPage = await response.json();
  const selectedId = new URL(request.url).searchParams.get('documentId') ?? undefined;
  if (selectedId && !options.items.some((item) => item.id === selectedId)) {
    const selected = await fetchOperation(request, 'getDocument', { documentId: selectedId });
    if (!selected.ok) return { unavailable: true };
    options.items.unshift((await selected.json()).document);
  }
  return { form: { initial: options, selectedId, csrf, action: apiEndpoint('createKnowledgeExport'), listPath: apiEndpoint('listDocuments') } };
}

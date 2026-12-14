import { csrfForRequest } from '../../../packages/access/src/browser-sessions.ts';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { KnowledgeExport } from '../../../packages/knowledge/src/exports.ts';
import type { LibraryPage } from '../../../packages/knowledge/src/library.ts';
import type { Detail } from './knowledge-client.ts';
import { fetchOperation, apiEndpoint } from './api-client.ts';

async function loadManifestMetadata(request: Request, editions: KnowledgeExport['editions']) {
  const remaining = new Map(editions.map((edition) => [edition.documentId, edition.versionId]));
  const metadata: Record<string, { type: string; number?: number }> = {};
  const query = new URLSearchParams({ edition: 'any', limit: '100' });
  while (remaining.size) {
    const response = await fetchOperation(request, 'listDocuments', {}, query).catch(() => undefined);
    if (!response?.ok) break;
    const { items, nextCursor }: LibraryPage = await response.json();
    for (const item of items) {
      const includedEdition = remaining.get(item.id);
      if (!includedEdition) continue;
      metadata[item.id] = { type: item.type, ...(item.listedEdition?.versionId === includedEdition ? { number: item.listedEdition.number } : {}) };
      remaining.delete(item.id);
    }
    if (!nextCursor) break;
    query.set('cursor', nextCursor);
  }
  return metadata;
}

export async function loadExportPage(request: Request, id: string, xml = false) {
  const create = id === 'new';
  const select = new URLSearchParams({ limit: '30' });
  const response = create
    ? await fetchOperation(request, 'listDocuments', {}, select)
    : await fetchOperation(request, 'getKnowledgeExport', { exportId: id });

  if (response.status === 401) {
    const url = new URL(request.url);
    return { signIn: `${sitePath('sign-in')}?${new URLSearchParams({ continue: url.pathname + url.search })}` };
  }
  if (!create && (response.status === 403 || response.status === 404)) return { unavailableSnapshot: true };
  if (!response.ok) return { unavailable: true };
  if (!create) {
    const snapshot: KnowledgeExport = await response.json();
    const first = snapshot.editions[0];
    const [exact, manifestMetadata] = await Promise.all([
      first && fetchOperation(request, 'getDocument', { documentId: first.documentId }, new URLSearchParams({ versionId: first.versionId })),
      snapshot.editions.length > 1 ? loadManifestMetadata(request, snapshot.editions) : undefined,
    ]);
    const detail: Detail | undefined = exact?.ok ? await exact.json() : undefined;
    const effective = detail?.effectiveVersion;
    return { snapshot, manifestMetadata, excerpt: detail?.selectedVersion && { type: detail.document.type, edition: detail.selectedVersion },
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
  return { form: { initial: options, selectedId, csrf, action: apiEndpoint(xml ? 'createCurrentKnowledgeXml' : 'createKnowledgeExport'), listPath: apiEndpoint('listDocuments'),
    ...(xml ? { xmlPreviewPath: sitePath('knowledge-xml') } : {}) } };
}

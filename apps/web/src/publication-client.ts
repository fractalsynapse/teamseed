import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { PublicationSource, PublishedRecord } from '../../../packages/publication/src/editions.ts';
import type { getDecision, listDecisions } from '../../../packages/governance/src/decision-records.ts';
import type { BookEdition } from '../../../packages/knowledge/src/projection.ts';
import { fetchOperation } from './api-client.ts';

export function publicationStart(source: PublicationSource) {
  return `${sitePath('admin-publications')}?${new URLSearchParams(source)}`;
}

export function sourceFromSearch(query: URLSearchParams): PublicationSource | undefined {
  const documentId = query.get('documentId');
  const versionId = query.get('versionId');
  const decisionId = query.get('decisionId');
  if (documentId && versionId && query.get('kind') === 'document') return { kind: 'document', documentId, versionId };
  if (decisionId && query.get('kind') === 'decision') return { kind: 'decision', decisionId };
}

type Choice = { source: PublicationSource; label: string; slug: string };
type DocumentPage = { items: { id: string; title: string; effectiveVersionId: string | null; visibility: string }[]; nextCursor: string | null };

function suggestedSlug(title: string) {
  return title.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 96).replace(/^-|-$/g, '');
}

export async function loadPublicationChoices(request: Request, query: URLSearchParams, publications: PublishedRecord[]) {
  const pinned = sourceFromSearch(query);
  function choice(source: PublicationSource, label: string, title: string): Choice {
    const previous = publications.find(({ source: other }) => source.kind === 'document' && other.kind === 'document' && other.documentId === source.documentId
      || source.kind === 'decision' && other.kind === 'decision' && other.decisionId === source.decisionId);
    return { source, label, slug: previous?.edition.slug ?? suggestedSlug(title) };
  }

  async function readDecision(decision: Awaited<ReturnType<typeof getDecision>>) {
    const response = await fetchOperation(request, 'getDocumentVersion', { documentId: decision.documentId, versionId: decision.candidateVersionId });
    if (!response.ok) return [];
    const edition: BookEdition = await response.json();
    const title = `${edition.title} decision`;
    return [choice({ kind: 'decision', decisionId: decision.id }, `${title} · v${edition.number} · ${decision.decidedAt.slice(0, 10)}`, title)];
  }

  if (pinned?.kind === 'document') {
    const response = await fetchOperation(request, 'getDocumentVersion', { documentId: pinned.documentId, versionId: pinned.versionId });
    if (!response.ok) return { choices: [], pinned: true };
    const edition: BookEdition = await response.json();
    return { choices: [choice(pinned, `${edition.title} · Version ${edition.number}`, edition.title)], pinned: true };
  }
  if (pinned?.kind === 'decision') {
    const response = await fetchOperation(request, 'getDecision', { decisionId: pinned.decisionId });
    return { choices: response.ok ? await readDecision(await response.json()) : [], pinned: true };
  }

  const sourceKind = query.get('source') === 'decision' ? 'decision' : 'document';
  const page = new URLSearchParams({ limit: '35' });
  const cursor = query.get('sourceCursor');
  if (cursor) page.set('cursor', cursor);
  if (sourceKind === 'decision') {
    const response = await fetchOperation(request, 'listDecisions', {}, page);
    const records: Awaited<ReturnType<typeof listDecisions>> = response.ok ? await response.json() : { items: [], nextCursor: null };
    const choices = (await Promise.all(records.items.filter(({ mode }) => mode === 'binding').map(readDecision))).flat();
    return { choices, nextCursor: records.nextCursor };
  }
  const response = await fetchOperation(request, 'listDocuments', {}, page);
  const records: DocumentPage = response.ok ? await response.json() : { items: [], nextCursor: null };
  const choices = records.items.flatMap(({ id, title, visibility, effectiveVersionId }) => effectiveVersionId && visibility === 'organization'
    ? [choice({ kind: 'document', documentId: id, versionId: effectiveVersionId }, title, title)] : []);
  return { choices, nextCursor: records.nextCursor };
}

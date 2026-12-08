import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { PublicationListEntry, PublicationSource, PublishedRecord } from '../../../packages/publication/src/editions.ts';
import type { getDecision, listDecisions } from '../../../packages/governance/src/decision-records.ts';
import type { BookEdition } from '../../../packages/knowledge/src/projection.ts';
import { fetchOperation } from './api-client.ts';

export function publicationStart(source: PublicationSource, slug?: string) {
  const query = new URLSearchParams(source);
  if (slug) query.set('slug', slug);
  return `${sitePath('admin-publications')}?${query}`;
}

export function publicationSourcePath(source: PublicationSource) {
  return source.kind === 'document' ? sitePath('document-version', { documentId: source.documentId, versionId: source.versionId })
    : sitePath('decision', { decisionId: source.decisionId });
}

export function sourceFromSearch(query: URLSearchParams): PublicationSource | undefined {
  const documentId = query.get('documentId');
  const versionId = query.get('versionId');
  const decisionId = query.get('decisionId');
  if (documentId && versionId && query.get('kind') === 'document') return { kind: 'document', documentId, versionId };
  if (decisionId && query.get('kind') === 'decision') return { kind: 'decision', decisionId };
}

type PublicationPage = { items: PublicationListEntry[]; nextCursor: string | null };

export async function loadPublicationHistory(request: Request, id: string, first?: PublicationPage) {
  let history: PublicationListEntry[] = [];
  let published = first;
  let selected: PublicationListEntry | undefined;
  let cursor: string | undefined;

  do {
    if (!published) {
      const query = new URLSearchParams({ limit: '30', ...(cursor ? { cursor } : {}) });
      const response = await fetchOperation(request, 'listPublications', {}, query);
      if (!response.ok) return;
      published = await response.json() as PublicationPage;
    }
    history.push(...published.items);
    selected ??= published.items.find((record) => record.id === id);
    if (selected) history = history.filter((record) => record.edition.slug === selected?.edition.slug);
    cursor = published.nextCursor ?? undefined;
    published = undefined;
  } while (cursor);
  return selected ? { selected, history } : undefined;
}

export async function readPublicationEdition(request: Request, source: Extract<PublicationSource, { kind: 'document' }>) {
  const response = await fetchOperation(request, 'getDocumentVersion', { documentId: source.documentId, versionId: source.versionId });
  return response.ok ? await response.json() as BookEdition : undefined;
}

type Choice = { source: PublicationSource; label: string; slug: string };
type DocumentPage = { items: { id: string; title: string; effectiveVersionId: string | null; visibility: string }[]; nextCursor: string | null };

export async function loadPublicationPriority(request: Request, publications: PublicationListEntry[]) {
  const current = new Map(publications.flatMap((record) => record.publicSeriesState === 'current' && record.source.kind === 'document'
    ? [[record.source.documentId, record] as const] : []));
  const query = new URLSearchParams({ limit: '100' });
  while (current.size) {
    const response = await fetchOperation(request, 'listDocuments', {}, query);
    if (!response.ok) break;
    const { items, nextCursor }: DocumentPage = await response.json();
    for (const { id, effectiveVersionId, visibility } of items) {
      const published = current.get(id);
      if (!published) continue;
      current.delete(id);
      if (visibility !== 'organization' || !effectiveVersionId || published.edition.versionId === effectiveVersionId) continue;
      const source = { kind: 'document' as const, documentId: id, versionId: effectiveVersionId };
      const edition = await readPublicationEdition(request, source);
      if (edition?.status === 'in_force' && edition.effectiveAt) {
        return { edition, previousNumber: published.edition.editionNumber, path: publicationStart(source, published.edition.slug) };
      }
    }
    if (!nextCursor) break;
    query.set('cursor', nextCursor);
  }
  return null;
}

function suggestedSlug(title: string) {
  return title.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 96).replace(/^-|-$/g, '');
}

export async function loadPublicationChoices(request: Request, query: URLSearchParams, publications: PublishedRecord[]) {
  const pinned = sourceFromSearch(query);
  const reviewedSlug = pinned ? query.get('slug') : null;
  function choice(source: PublicationSource, label: string, title: string): Choice {
    const previous = publications.find(({ source: other }) => source.kind === 'document' && other.kind === 'document' && other.documentId === source.documentId
      || source.kind === 'decision' && other.kind === 'decision' && other.decisionId === source.decisionId);
    const slug = reviewedSlug && reviewedSlug.length <= 96 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(reviewedSlug) ? reviewedSlug
      : previous?.edition.slug ?? suggestedSlug(title);
    return { source, label, slug };
  }

  async function readDecision(decision: Awaited<ReturnType<typeof getDecision>>) {
    const response = await fetchOperation(request, 'getDocumentVersion', { documentId: decision.documentId, versionId: decision.candidateVersionId });
    if (!response.ok) return [];
    const edition: BookEdition = await response.json();
    const title = `${edition.title} v${edition.number} decision`;
    return [choice({ kind: 'decision', decisionId: decision.id }, `${edition.title} v${edition.number} · ${decision.outcome === 'adopted' ? 'Adoption decision' : 'Recorded decision'}`, title)];
  }

  if (pinned?.kind === 'document') {
    const edition = await readPublicationEdition(request, pinned);
    return { choices: edition ? [choice(pinned, `${edition.title} · Edition ${edition.number}`, edition.title)] : [], pinned: true };
  }
  if (pinned?.kind === 'decision') {
    const response = await fetchOperation(request, 'getDecision', { decisionId: pinned.decisionId });
    return { choices: response.ok ? await readDecision(await response.json()) : [], pinned: true };
  }

  const sourceKind = query.get('source') === 'decision' ? 'decision' : 'document';
  const operation = sourceKind === 'decision' ? 'listDecisions' : 'listDocuments';
  const page = new URLSearchParams({ limit: '12' });
  const cursor = query.get('sourceCursor');
  if (cursor) page.set('cursor', cursor);
  for (;;) {
    const response = await fetchOperation(request, operation, {}, page);
    if (!response.ok) return { choices: [], nextCursor: null };
    let choices: Choice[];
    let nextCursor: string | null;
    if (sourceKind === 'decision') {
      const records: Awaited<ReturnType<typeof listDecisions>> = await response.json();
      choices = (await Promise.all(records.items.filter(({ mode }) => mode === 'binding').map(readDecision))).flat();
      nextCursor = records.nextCursor;
    } else {
      const records: DocumentPage = await response.json();
      choices = (await Promise.all(records.items.flatMap(({ id, visibility, effectiveVersionId }) => effectiveVersionId && visibility === 'organization'
        ? [{ kind: 'document' as const, documentId: id, versionId: effectiveVersionId }] : []).map(async (source) => {
        const edition = await readPublicationEdition(request, source);
        return edition ? [choice(source, `${edition.title} · Edition ${edition.number}`, edition.title)] : [];
      }))).flat();
      nextCursor = records.nextCursor;
    }
    if (choices.length || !nextCursor) return { choices, nextCursor };
    // Private drafts and sandbox decisions can fill an entire page of the underlying list.
    page.set('cursor', nextCursor);
  }
}

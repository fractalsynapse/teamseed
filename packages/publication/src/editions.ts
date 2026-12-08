import { sitePath } from '../../contracts/src/site.ts';
import type { DocumentType } from '../../knowledge/src/books.ts';

export type PublicTarget = { kind: 'document' | 'decision'; id: string; versionId?: string };
export type PublicationSource = { kind: 'document'; documentId: string; versionId: string } | { kind: 'decision'; decisionId: string };
export type PublicationCandidate = { source: PublicationSource; slug: string };
export type PublicEditionRef = { slug: string; title: string; path: string; documentType: DocumentType; versionId: string };
type EditionMetadata = {
  kind: PublicationSource['kind'];
  slug: string;
  versionId: string | null;
  editionNumber: number | null;
  title: string;
  summary: string;
  documentType: DocumentType | null;
  publicPath: string;
  editionPath: string;
  successCriterion?: string;
};
type Edition = EditionMetadata & { bodyMarkdown: string };
type PublicRelations = { parent: PublicEditionRef | null; children: PublicEditionRef[] };
type Projection = { links: { title: string; path: string }[]; ogsm?: PublicRelations };
export type PublicBook = Edition & Projection & { publishedAt: string };
export type ProspectiveEdition = Edition & Projection & { publishedAt: null };
export type PreviewSourceDetails = {
  path: string | null; effectiveAt: string | null;
  adoptionDecision: { id: string; path: string; decidedAt: string } | null;
  decisionRecordedAt?: string;
  adoptedPublicEdition?: { documentType: DocumentType; editionNumber: number; path: string };
};
export type SavedPublicationPreview = {
  id: string; source: PublicationSource; edition: ProspectiveEdition;
  digest: string; createdAt: string; expiresAt: string; canPublish: boolean; blockers: string[];
};
export type PublicationPreview = SavedPublicationPreview & { sourceDetails: PreviewSourceDetails; publication: PublishedRecord | null;
  publicSeriesState?: 'current' | 'earlier' };
export type ExpiredPublicationPreview = Pick<PublicationPreview, 'id' | 'source' | 'expiresAt' | 'sourceDetails'> &
  Pick<ProspectiveEdition, 'title' | 'editionNumber' | 'slug' | 'editionPath'>;
export type PublishedRecord = { id: string; source: PublicationSource; edition: PublicBook; state: 'published' | 'withdrawn' };
export type PublicationListEntry = PublishedRecord & { publicSeriesState: 'current' | 'earlier' | 'withdrawn'; withdrawnAt: string | null };
export type PublicationWithdrawalReceipt = PublishedRecord & { state: 'withdrawn'; withdrawnAt: string };
export type ProjectionInput<E extends EditionMetadata = Edition> = {
  source: PublicationSource;
  edition: E;
  targets: PublicTarget[];
  parent?: PublicTarget;
};
export type PublishedEntry = ProjectionInput<EditionMetadata & { bodyMarkdown?: string }> & { id: string; publishedAt: string; withdrawn: boolean };

export function sourceTarget(source: PublicationSource): PublicTarget {
  return source.kind === 'document'
    ? { kind: 'document', id: source.documentId, versionId: source.versionId }
    : { kind: 'decision', id: source.decisionId };
}

export function publicEditionPaths(slug: string, versionId: string | null) {
  const publicPath = sitePath('public-edition', { slug });
  return { publicPath, editionPath: versionId ? sitePath('public-version', { slug, versionId }) : publicPath };
}

// Entries arrive newest first, including withdrawals. A withdrawal leaves no substitute at the current address.
export function publicationSnapshot(entries: PublishedEntry[]) {
  const current = new Map<string, PublishedEntry>();
  const eligible = entries.filter((entry) => !entry.withdrawn);
  const bySource = (target: PublicTarget) => JSON.stringify([target.kind, target.id]);
  const byEdition = (target: PublicTarget) => JSON.stringify([target.kind, target.id, target.versionId ?? null]);
  const currentBySource = new Map<string, PublishedEntry>();
  const exactBySource = new Map(eligible.map((entry) => [byEdition(sourceTarget(entry.source)), entry]));
  const exactChildren = new Map<string, Map<string, PublishedEntry>>();
  for (const entry of entries) {
    if (current.has(entry.edition.slug)) continue;
    current.set(entry.edition.slug, entry);
    if (!entry.withdrawn) currentBySource.set(bySource(sourceTarget(entry.source)), entry);
  }
  const currentChildren = new Map<string, PublishedEntry[]>();
  for (const entry of currentBySource.values()) {
    if (!entry.parent) continue;
    const key = bySource(entry.parent);
    const children = currentChildren.get(key) ?? [];
    children.push(entry);
    currentChildren.set(key, children);
  }
  for (const entry of eligible) {
    if (!entry.parent) continue;
    const key = byEdition(entry.parent);
    const children = exactChildren.get(key) ?? new Map<string, PublishedEntry>();
    const sourceKey = bySource(sourceTarget(entry.source));
    if (!children.has(sourceKey)) children.set(sourceKey, entry);
    exactChildren.set(key, children);
  }

  function resolve(target: PublicTarget, exact: boolean) {
    return exact ? exactBySource.get(byEdition(target)) : currentBySource.get(bySource(target));
  }

  function project<E extends EditionMetadata>(input: ProjectionInput<E>, exact: boolean): E & Projection {
    function reference(entry: PublishedEntry): PublicEditionRef | null {
      const { slug, title, publicPath, editionPath, documentType, versionId } = entry.edition;
      return (documentType === 'objective' || documentType === 'goal' || documentType === 'strategy') && versionId
        ? { slug, title, path: exact ? editionPath : publicPath, documentType, versionId } : null;
    }

    const own = sourceTarget(input.source);
    const children = exact ? [...(exactChildren.get(byEdition(own))?.values() ?? [])] : currentChildren.get(bySource(own)) ?? [];
    const parent = input.parent && resolve(input.parent, exact);
    const { documentType } = input.edition;
    const ogsm = documentType && ['purpose', 'objective', 'goal', 'strategy'].includes(documentType) ? {
      parent: parent ? reference(parent) : null,
      children: children.map(reference).filter((child) => child !== null).sort((a, b) => a.title.localeCompare(b.title) || a.slug.localeCompare(b.slug)),
    } : undefined;

    const links = new Map<string, { title: string; path: string }>();
    // The public OGSM book link covers objectives, goals, and strategies. Purpose uses the general public link.
    if (parent?.edition.documentType === 'purpose') {
      const { title, editionPath, publicPath } = parent.edition;
      const path = exact ? editionPath : publicPath;
      links.set(path, { title, path });
    }
    for (const target of input.targets) {
      if (input.parent && byEdition(target) === byEdition(input.parent)) continue;
      const entry = target.versionId || target.kind === 'decision' ? resolve(target, true) : resolve(target, false);
      if (!entry) continue;
      const { title, editionPath, publicPath } = entry.edition;
      const path = target.versionId ? editionPath : publicPath;
      links.set(path, { title, path });
    }
    return { ...input.edition, links: [...links.values()], ...(ogsm ? { ogsm } : {}) };
  }

  return { project, current, eligible, resolve };
}

export type PublicationSnapshot = ReturnType<typeof publicationSnapshot>;

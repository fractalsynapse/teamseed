import type { Pool } from 'pg';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { listCursor } from '../../knowledge/src/cursors.ts';
import { corporateSummary, objectives } from './corporate.ts';
import { publicationSnapshot, publicEditionPaths, sourceTarget, type PublishedEntry, type PublicBook, type PublicEditionRef } from './editions.ts';
import { publicShelves } from './shelves.ts';

type Executor = Pick<Pool, 'query'>;
const publishedAt = '2026-11-10T12:00:00.000Z';

function localPublicBook(book: { slug: string; version: string; editionNumber: number; title: string; summary: string; type: 'objective' | 'purpose'; text: string }): PublishedEntry {
  const { slug, version, editionNumber, title, summary, type, text } = book;
  return {
    id: version, publishedAt, withdrawn: false, targets: [],
    source: { kind: 'document', documentId: version, versionId: version },
    edition: { kind: 'document', slug, versionId: version, editionNumber, title, summary, documentType: type,
      ...publicEditionPaths(slug, version), bodyMarkdown: text },
  };
}

const purpose = localPublicBook({ slug: 'purpose', version: 'ver_public_purpose_1', editionNumber: 1, type: 'purpose',
  title: 'Why we exist', summary: corporateSummary, text: `## Purpose\n\n${corporateSummary}` });
const localRecords = [purpose, ...objectives.map((item) => ({
  ...localPublicBook({ ...item, type: 'objective', text: `## Public benefit objective\n\n${item.summary}\n\n## How we work toward it\n\n${item.explanation}` }),
  parent: sourceTarget(purpose.source),
}))];
export const reservedPublicSlugs = new Set(localRecords.map(({ edition }) => edition.slug));

export async function readPublicSnapshot(db: Executor, workspace: string, includeBodyForSlug?: string) {
  const { rows } = await db.query<{ id: string; payload: PublishedEntry; created_at: Date; withdrawn_at: Date | null }>(
    `SELECT id, CASE WHEN slug = $2 AND withdrawn_at IS NULL THEN payload ELSE payload #- '{edition,bodyMarkdown}' END AS payload,
      created_at, withdrawn_at FROM publications WHERE workspace_id = $1 ORDER BY publication_sequence DESC`, [workspace, includeBodyForSlug ?? null]);
  return publicationSnapshot([
    ...rows.map((row) => ({ ...row.payload, id: row.id, publishedAt: row.created_at.toISOString(), withdrawn: row.withdrawn_at !== null })),
    ...localRecords,
  ]);
}

export async function readPublishedBody(db: Executor, workspace: string, id: string) {
  const { rows: [row] } = await db.query<{ body: string | null }>(
    "SELECT payload #>> '{edition,bodyMarkdown}' AS body FROM publications WHERE workspace_id = $1 AND id = $2 AND withdrawn_at IS NULL",
    [workspace, id]);
  if (typeof row?.body !== 'string') throw new Error('Published edition text is missing.');
  return row.body;
}

export async function openPublicRecord(db: Executor, workspace: string, slug: string, versionId?: string): Promise<PublicBook> {
  const snapshot = await readPublicSnapshot(db, workspace, slug);
  const entry = versionId ? snapshot.eligible.find((item) => item.edition.slug === slug && item.edition.versionId === versionId)
    : snapshot.current.get(slug);
  if (!entry || entry.withdrawn) throw unavailableRecord();
  const { bodyMarkdown } = entry.edition;
  if (bodyMarkdown === undefined) throw new Error('Published edition text is missing.');
  const projection = snapshot.project(entry, Boolean(versionId));
  if (!versionId && entry.edition.kind === 'document') {
    const earlier = snapshot.eligible.find((candidate) =>
      candidate.id !== entry.id && candidate.edition.slug === slug && candidate.edition.versionId);
    if (earlier && !projection.links.some(({ path }) => path === earlier.edition.editionPath)) {
      const { editionNumber, editionPath } = earlier.edition;
      projection.links.push({ path: editionPath,
        title: editionNumber === null ? 'Read an earlier edition' : `Read earlier edition ${editionNumber}` });
    }
  }
  return { ...projection, bodyMarkdown, publishedAt: entry.publishedAt };
}

export async function listPublicRecords(db: Executor, workspace: string, query: Record<string, unknown>, key: string) {
  const { objectiveSlug, goalSlug, q, type, kind } = query;
  const snapshot = await readPublicSnapshot(db, workspace);
  const books = [...snapshot.current.values()].filter((entry) => !entry.withdrawn)
    .map((entry) => ({ ...snapshot.project(entry, false), publishedAt: entry.publishedAt }));
  const bySlug = new Map(books.map((book) => [book.slug, book]));
  if ((objectiveSlug && bySlug.get(String(objectiveSlug))?.documentType !== 'objective')
    || (goalSlug && bySlug.get(String(goalSlug))?.documentType !== 'goal')) throw unavailableRecord();

  function matchesObjective(book: (typeof books)[number]) {
    const parent: PublicEditionRef | null | undefined = book.ogsm?.parent;
    return !objectiveSlug || book.slug === objectiveSlug || parent?.slug === objectiveSlug
      || (parent?.documentType === 'goal' && bySlug.get(parent.slug)?.ogsm?.parent?.slug === objectiveSlug);
  }
  const publicBooks = books.filter((book) => (!type || type === book.documentType) && (!kind || kind === book.kind)
    && matchesObjective(book) && (!goalSlug || book.slug === goalSlug || book.ogsm?.parent?.slug === goalSlug)
    && (!q || `${book.title} ${book.summary}`.toLowerCase().includes(String(q).toLowerCase())));

  const limit = Number(query.limit ?? 30);
  const cursor = listCursor<{ slug: string; shelf?: number }>(key, JSON.stringify(['public', workspace, objectiveSlug, goalSlug, q, type, kind, limit]));
  const after = typeof query.cursor === 'string' ? cursor.decode(query.cursor) : undefined;
  // Finish a traversal that began with a slug-only cursor in its original order.
  const legacyOrder = after !== undefined && after.shelf === undefined;
  const position = (book: (typeof publicBooks)[number]) => {
    const shelf = publicShelves.findIndex(({ types }) => types.some((value) => value === book.documentType));
    return { slug: book.slug, ...(!legacyOrder && { shelf: shelf === -1 ? publicShelves.length - 1 : shelf }) };
  };
  const compare = (left: ReturnType<typeof position>, right: ReturnType<typeof position>) =>
    (left.shelf ?? 0) - (right.shelf ?? 0) || left.slug.localeCompare(right.slug);
  const page = publicBooks.map((book) => ({ book, position: position(book) }))
    .sort((left, right) => compare(left.position, right.position)).filter((row) => !after || compare(row.position, after) > 0)
    .slice(0, limit + 1);
  const entries = page.slice(0, limit);
  const items = entries.map(({ book: { links: _links, bodyMarkdown: _text, successCriterion: _criterion, ogsm, ...card } }) =>
    ({ ...card, ...(ogsm?.parent ? { ogsmParent: ogsm.parent } : {}) }));
  const last = entries.at(-1);
  const nextCursor = last && page.length > limit ? cursor.encode(last.position) : null;
  return { items, nextCursor };
}

export type PublicBooks = Awaited<ReturnType<typeof listPublicRecords>>;
export type { PublicBook } from './editions.ts';

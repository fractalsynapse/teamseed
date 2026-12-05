import { sitePath } from '../../contracts/src/site.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { listCursor } from '../../knowledge/src/cursors.ts';
import { corporateSummary, objectives } from './corporate.ts';

const publishedAt = '2026-11-10T12:00:00.000Z';

function localPublicBook(book: { slug: string; version: string; title: string; summary: string; type: string; text: string }) {
  const { slug, version, title, summary, type, text } = book;
  return {
    kind: 'document', slug, versionId: version, title, summary, publishedAt, documentType: type,
    publicPath: sitePath('public-edition', { slug }), editionPath: sitePath('public-version', { slug, versionId: version }),
    links: [], bodyMarkdown: text,
  };
}

// These public records exercise visitor navigation in the local sandbox before publication workflows land.
const localRecords = [
  localPublicBook({ slug: 'purpose', version: 'ver_public_purpose_1', type: 'purpose', title: 'Why we exist', summary: corporateSummary,
    text: `## Purpose\n\n${corporateSummary}` }),
  ...objectives.map((item) => localPublicBook({ ...item, type: 'objective', text: `## Public benefit objective\n\n${item.summary}\n\n## How we work toward it\n\n${item.explanation}` })),
];

export function openPublicRecord(slug: string, versionId?: string) {
  const record = localRecords.find((item) => item.slug === slug && (!versionId || item.versionId === versionId));
  if (!record) throw unavailableRecord();
  return record;
}

export function listPublicRecords(query: Record<string, unknown>, key: string) {
  const { objectiveSlug, goalSlug, q, type, kind } = query;
  if (goalSlug || (objectiveSlug && !localRecords.some((item) => item.slug === objectiveSlug && item.documentType === 'objective'))) {
    throw unavailableRecord();
  }
  const publicBooks = localRecords.filter((item) => (!type || type === item.documentType) && (!kind || kind === item.kind) &&
    (!objectiveSlug || objectiveSlug === item.slug) && (!q || `${item.title} ${item.summary}`.toLowerCase().includes(String(q).toLowerCase())));
  const limit = Number(query.limit ?? 30);
  const codec = listCursor<{ slug: string }>(key, JSON.stringify(['public', objectiveSlug, goalSlug, q, type, kind, limit]));
  const after = typeof query.cursor === 'string' ? codec.decode(query.cursor) : undefined;
  const remaining = publicBooks.sort((left, right) => left.slug.localeCompare(right.slug)).filter((row) => !after || row.slug.localeCompare(after.slug) > 0);
  const items = remaining.slice(0, limit).map(({ links: _links, bodyMarkdown: _text, ...card }) => card);
  const last = items.at(-1);
  return { items, nextCursor: last && remaining.length > limit ? codec.encode({ slug: last.slug }) : null };
}

export type PublicBook = ReturnType<typeof openPublicRecord>;
export type PublicBooks = ReturnType<typeof listPublicRecords>;

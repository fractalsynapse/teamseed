import { markdownHeaders } from '@fractalsynapse/treeseed/editions';
import type { Pool, PoolClient } from 'pg';
import type { PublicWorkspaceProfile } from '../../runtime/src/installation.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { type PublishedEntry } from './editions.ts';
import { readPublicSnapshot, readPublishedBody } from './public-records.ts';
import { publicShelves, type PublicShelf } from './shelves.ts';

const oneLine = (title: string) => title.replace(/[\r\n]+/g, ' ');
type ExportProfile = (client: PoolClient) => Promise<Pick<PublicWorkspaceProfile, 'name' | 'publicRecordOrigin'>>;

async function readSelection(client: PoolClient, workspace: string, shelves?: readonly PublicShelf[]) {
  const cutoff = visualReferenceTime()
    ?? (await client.query<{ cutoff: Date }>('SELECT statement_timestamp() AS cutoff')).rows[0].cutoff;
  const snapshot = await readPublicSnapshot(client, workspace);
  const entries = [...snapshot.current.values()].filter((entry) => !entry.withdrawn);
  const byType = new Map<string, PublishedEntry[]>();
  for (const entry of entries) {
    const { kind, documentType, versionId } = entry.edition;
    if (kind !== 'document' || !documentType || !versionId) continue;
    const books = byType.get(documentType) ?? [];
    books.push(entry);
    byType.set(documentType, books);
  }
  const groups = publicShelves.filter(({ id }) => !shelves || shelves.includes(id))
    .map((shelf) => ({ shelf, books: shelf.types.flatMap((type) => byType.get(type) ?? [])
      .sort((left, right) => left.edition.slug.localeCompare(right.edition.slug, 'en')) }));
  return { asOf: cutoff.toISOString(), snapshot, entries, groups };
}

// Keep one read snapshot open for selection, citations and streamed text.
async function* publicExportRead(pool: Pool, workspace: string, shelves?: readonly PublicShelf[]) {
  const client = await pool.connect();
  let transactionError: Error | undefined;
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    yield { client, ...await readSelection(client, workspace, shelves) };
  } finally {
    try { await client.query('ROLLBACK'); }
    catch (error) { transactionError = error instanceof Error ? error : new Error(String(error)); }
    finally { client.release(transactionError); }
  }
}

export async function previewPublicKnowledgeExport(pool: Pool, workspace: string, shelves?: readonly PublicShelf[]) {
  for await (const { asOf, groups } of publicExportRead(pool, workspace, shelves)) {
    const editions = groups.flatMap(({ books }) => books.map(({ edition, publishedAt }) => {
      const { bodyMarkdown: _text, successCriterion: _criterion, ...summary } = edition;
      return { ...summary, publishedAt };
    }));
    return { asOf, shelves: groups.map(({ shelf }) => shelf.id), documentCount: editions.length, editions };
  }
  throw new Error('Public export selection is unavailable.');
}

export type PublicKnowledgeExportManifest = Awaited<ReturnType<typeof previewPublicKnowledgeExport>>;

async function* publicMarkdown(pool: Pool, workspace: string, readProfile: ExportProfile, shelves?: readonly PublicShelf[]) {
  for await (const { client, asOf, snapshot, entries, groups } of publicExportRead(pool, workspace, shelves)) {
    const { name, publicRecordOrigin } = await readProfile(client);
    const exactPaths = new Map(entries.map(({ edition }) => [edition.publicPath, edition.editionPath]));
    yield `# ${oneLine(name)} public knowledge pack\n\nCurrent public editions as of ${asOf}.\n\n`;
    for (const { shelf, books } of groups) {
      if (!books.length) continue;
      yield `## ${shelf.title}\n\n`;
      for (const entry of books) {
        const book = snapshot.project(entry, true);
        const related = new Map<string, string>();
        const references = [...book.links, ...(book.ogsm?.children ?? [])];
        if (book.ogsm?.parent) references.unshift(book.ogsm.parent);
        for (const { path, title } of references) related.set(exactPaths.get(path) ?? path, title);

        yield `### ${oneLine(book.title)}\n\nEdition ${book.versionId} · Published ${entry.publishedAt}\n\nCitation: <${new URL(book.editionPath, publicRecordOrigin).href}>\n\n`;
        if (book.successCriterion) yield `**Success criterion**\n\n${book.successCriterion}\n\n`;
        if (related.size) {
          yield '**Related public records**\n\n';
          for (const [path, title] of related) yield `- ${oneLine(title)} · <${new URL(path, publicRecordOrigin).href}>\n`;
          yield '\n';
        }
        yield book.bodyMarkdown ?? await readPublishedBody(client, workspace, entry.id);
        yield '\n\n---\n\n';
      }
    }
    if (groups.every(({ books }) => books.length === 0)) yield 'No public books in the selected shelves at this cutoff.\n';
  }
}

export async function downloadPublicKnowledgeExport(pool: Pool, workspace: string, readProfile: ExportProfile, shelves?: readonly PublicShelf[]) {
  const chunks = publicMarkdown(pool, workspace, readProfile, shelves);
  // Establish the cutoff and surface database setup errors before committing HTTP headers.
  const first = await chunks.next();
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      if (first.done) controller.close();
      else controller.enqueue(encoder.encode(first.value));
    },
    async pull(controller) {
      const next = await chunks.next();
      if (next.done) controller.close();
      else controller.enqueue(encoder.encode(next.value));
    },
    async cancel() { await chunks.return(undefined); },
  });
  return new Response(body, { headers: markdownHeaders() });
}

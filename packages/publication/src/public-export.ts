import type { Pool } from 'pg';
import { type PublishedEntry } from './editions.ts';
import { readPublicSnapshot, readPublishedBody } from './public-records.ts';
import { publicShelves, type PublicShelf } from './shelves.ts';

const oneLine = (title: string) => title.replace(/[\r\n]+/g, ' ');

async function* publicMarkdown(pool: Pool, workspace: string, origin: URL, shelves?: readonly PublicShelf[]) {
  const client = await pool.connect();
  let transactionError: Error | undefined;
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const { rows: [clock] } = await client.query<{ cutoff: Date }>('SELECT statement_timestamp() AS cutoff');
    const snapshot = await readPublicSnapshot(client, workspace);
    const byType = new Map<string, PublishedEntry[]>();
    const exactPaths = new Map<string, string>();
    for (const entry of snapshot.current.values()) {
      if (entry.withdrawn) continue;
      const { kind, documentType, publicPath, editionPath } = entry.edition;
      exactPaths.set(publicPath, editionPath);
      if (kind !== 'document' || !documentType) continue;
      const books = byType.get(documentType) ?? [];
      books.push(entry);
      byType.set(documentType, books);
    }

    yield `# Fractal Synapse public knowledge pack\n\nCurrent public editions as of ${clock.cutoff.toISOString()}.\n\n`;
    let included = false;
    for (const shelf of publicShelves) {
      if (shelves && !shelves.includes(shelf.id)) continue;
      const books = shelf.types.flatMap((type) => byType.get(type) ?? []);
      if (!books.length) continue;
      included = true;
      yield `## ${shelf.title}\n\n`;
      books.sort((left, right) => left.edition.slug.localeCompare(right.edition.slug, 'en'));
      for (const entry of books) {
        const book = snapshot.project(entry, true);
        const related = new Map<string, string>();
        const references = [...book.links, ...(book.ogsm?.children ?? [])];
        if (book.ogsm?.parent) references.unshift(book.ogsm.parent);
        for (const { path, title } of references) related.set(exactPaths.get(path) ?? path, title);

        yield `### ${oneLine(book.title)}\n\nEdition ${book.versionId} · Published ${entry.publishedAt}\n\nCitation: <${new URL(book.editionPath, origin).href}>\n\n`;
        if (book.successCriterion) yield `**Success criterion**\n\n${book.successCriterion}\n\n`;
        if (related.size) {
          yield '**Related public records**\n\n';
          for (const [path, title] of related) yield `- ${oneLine(title)} · <${new URL(path, origin).href}>\n`;
          yield '\n';
        }
        yield book.bodyMarkdown ?? await readPublishedBody(client, workspace, entry.id);
        yield '\n\n---\n\n';
      }
    }
    if (!included) yield 'No public books in the selected shelves at this cutoff.\n';
  } finally {
    try { await client.query('ROLLBACK'); }
    catch (error) { transactionError = error instanceof Error ? error : new Error(String(error)); }
    finally { client.release(transactionError); }
  }
}

export async function downloadPublicKnowledgeExport(pool: Pool, workspace: string, origin: URL, shelves?: readonly PublicShelf[]) {
  const chunks = publicMarkdown(pool, workspace, origin, shelves);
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
  return new Response(body, { headers: { 'Content-Type': 'text/markdown; charset=utf-8' } });
}

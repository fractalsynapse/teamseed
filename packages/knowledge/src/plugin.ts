import type { Context } from 'cordis';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { readBooks } from './books.ts';
import { projectBook, projectEdition, projectRelationships } from './projection.ts';

export const knowledgePlugin = {
  inject: ['teamseedOperations', 'teamseedPool'],
  apply(ctx: Context) {
    const operations = ctx.teamseedOperations;
    const pool = ctx.teamseedPool;
    ctx.effect(() => operations.register('getDocumentVersion', async ({ path }, principal) => {
      if (!principal) throw unavailableRecord();
      const snapshot = await readBooks(pool, principal, new Date());
      const book = snapshot.book(String(path.documentId));
      const edition = snapshot.exact(book.id, String(path.versionId));
      if (!edition) throw unavailableRecord();
      return projectEdition(snapshot, book, edition);
    }));
    ctx.effect(() => operations.register('getDocument', async ({ path, query }, principal) => {
      if (!principal) throw unavailableRecord();
      const snapshot = await readBooks(pool, principal, new Date());
      const book = snapshot.book(String(path.documentId));
      const effective = snapshot.effective(book.id);
      const requested = query.versionId ? snapshot.exact(book.id, String(query.versionId)) : undefined;
      if (query.versionId && !requested) throw unavailableRecord();
      const selected = requested ?? effective;
      const selectedVersion = selected ? projectEdition(snapshot, book, selected) : null;
      const mode = requested ? 'exact' : 'current';
      return {
        document: projectBook(snapshot, book, selected, mode),
        effectiveVersion: effective ? projectEdition(snapshot, book, effective) : null,
        selectedVersion, links: selectedVersion?.links ?? [], openProposalIds: [], actions: [],
        ...(selected && selectedVersion?.ogsm ? { ogsm: projectRelationships(snapshot, selected, mode) } : {}),
      };
    }));
  },
};

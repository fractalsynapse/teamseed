import type { Principal } from '../../access/src/principal.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { readBooks } from './books.ts';
import { pageBooks } from './library.ts';
import { createBook } from './drafting.ts';
import { projectBook, projectEdition, projectRelationships } from './projection.ts';
import type {} from '@fractalsynapse/treeseed/publishing/document-versions';

export default definePlugin({
  inject: ['teamseedPool','publishingDocumentVersions','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const { teamseedPool: pool, publishingDocumentVersions: versions } = ctx;
    return { ctx, pool, versions };
  }, {
      listDocuments: ({ ctx, pool }) => async ({ query }, principal) => {
        if (!principal) throw unavailableRecord();
        return pageBooks(ctx.publishingDataAccess, pool, principal, query, visualReferenceTime() ?? new Date());
      },
      createDocument: ({ ctx, pool }) => async ({ body, header }, principal) => {
        if (!principal) throw unavailableRecord();
        return createBook(ctx.publishingDataAccess, pool, principal, body as Parameters<typeof createBook>[3], String(header['Idempotency-Key']));
      },
      getDocument: ({ ctx, pool, versions }) => async ({ path, query }, principal) => {
        if (!principal) throw unavailableRecord();
        const snapshot = await readBooks(ctx.publishingDataAccess, pool, principal, visualReferenceTime() ?? new Date(), undefined, versions);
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
      },
    }),
});

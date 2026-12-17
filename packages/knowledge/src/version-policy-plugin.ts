import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import type { Principal } from '../../access/src/principal.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { readBooks } from './books.ts';
import { createEdition } from './drafting.ts';
import { compareEditions, readHistory } from './history.ts';
import { projectEdition } from './projection.ts';
import { readableDraftReview } from './draft-review.ts';
import type {} from '@fractalsynapse/treeseed/publishing/document-versions';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const { teamseedPool: pool, publishingDocumentVersions: versions } = ctx;
    return {
      createDocumentVersion: async ({ path, body, header }, principal) => {
        if (!principal) throw unavailableRecord();
        return createEdition(ctx.publishingDataAccess, pool, principal, String(path.documentId), body as Parameters<typeof createEdition>[4], String(header['Idempotency-Key']),
          ctx.teamseedAuthorizeDraftReview, versions);
      },
      listDocumentVersions: async ({ path, query }, principal) => {
        if (!principal) throw unavailableRecord();
        return readHistory(ctx.publishingDataAccess, pool, principal, String(path.documentId), Number(query.limit ?? 30), typeof query.cursor === 'string' ? query.cursor : undefined, versions);
      },
      compareDocumentVersions: async ({ path, query }, principal) => {
        if (!principal) throw unavailableRecord();
        return compareEditions(ctx.publishingDataAccess, pool, principal, String(path.documentId), String(path.versionId), typeof query.baseVersionId === 'string' ? query.baseVersionId : undefined, versions);
      },
      getDocumentVersion: async ({ path }, principal, channel) => {
        if (!principal) throw unavailableRecord();
        const snapshot = await readBooks(ctx.publishingDataAccess, pool, principal, visualReferenceTime() ?? new Date(), undefined, versions);
        const book = snapshot.book(String(path.documentId));
        const edition = snapshot.exact(book.id, String(path.versionId));
        if (!edition) throw unavailableRecord();
        const draftReviewContext = await readableDraftReview(pool, principal, edition, ctx.teamseedAuthorizeDraftReview);
        const draftProposalHandoff = channel === 'api'
          ? await ctx.teamseedReadDraftProposalHandoff(pool, principal, snapshot, book, edition) : undefined;
        return { ...projectEdition(snapshot, book, edition), ...(draftReviewContext && { draftReviewContext }),
          ...(draftProposalHandoff && { draftProposalHandoff }) };
      },
    };
  },
});

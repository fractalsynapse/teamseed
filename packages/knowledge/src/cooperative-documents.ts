import type {} from '../../governance/src/draft-policy-plugin.ts';
import type { Context } from 'cordis';
import type { Principal } from '../../access/src/principal.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { DocumentOperationPolicy } from '@fractalsynapse/treeseed/knowledge/document-policy';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { readBooks, type Book, type Edition, type BookSnapshot } from './books.ts';
import { bookList } from './library.ts';
import { documentCreationPolicy, documentRevisionPolicy, type NewBook, type DraftVersion } from './drafting.ts';
import { membershipPageErrors } from '../../access/src/membership/records.ts';
import { projectBook, projectEdition, projectEditionSummary, projectRelationships } from './projection.ts';
import { readableDraftReview } from './draft-review.ts';

function documentPolicy(ctx: Context): DocumentOperationPolicy<Principal, Book, Edition, BookSnapshot, ReturnType<typeof projectBook>, ReturnType<typeof projectEdition>> {
  const { publishingDatabase: pool, publishingDataAccess: data,
    teamseedDraftPolicy: { authorizeDraftReview, readDraftProposalHandoff } } = ctx;
  return {
    unavailable: unavailableRecord,
    snapshot: (actor, at) => readBooks(data, pool, actor, at),
    referenceTime: visualReferenceTime,
    book: projectBook,
    edition: projectEdition,
    list: bookList,
    history: {
      project: projectEditionSummary,
      pageErrors: { ...membershipPageErrors, unavailable: () => new OperationProblem(503, 'unavailable', 'Version history is unavailable.') },
    },
    creation: (actor, input) => documentCreationPolicy(data, actor, input as NewBook),
    revision: (actor, id, input) => documentRevisionPolicy(data, actor, id, input as DraftVersion, authorizeDraftReview),
    extendRead(snapshot, selected, mode, projected) {
      return { openProposalIds: [], actions: [],
        ...(selected && projected?.ogsm ? { ogsm: projectRelationships(snapshot, selected, mode) } : {}),
      };
    },
    async extendExact(actor, snapshot, book, edition, channel) {
      const draftReviewContext = await readableDraftReview(pool, actor, edition, authorizeDraftReview);
      const draftProposalHandoff = channel === 'api' ? await readDraftProposalHandoff(pool, actor, snapshot, book, edition) : undefined;
      return { ...(draftReviewContext && { draftReviewContext }),
        ...(draftProposalHandoff && { draftProposalHandoff }) };
    },
  };
}

export default definePlugin({
  provides: ['documentOperationPolicy'],
  inject: ['publishingDatabase', 'publishingDataAccess', 'teamseedDraftPolicy'],
  apply(ctx) { ctx.provide('documentOperationPolicy', documentPolicy(ctx)); },
});

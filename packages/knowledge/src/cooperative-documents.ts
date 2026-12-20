import type {} from '../../governance/src/draft-policy-plugin.ts';
import type { Context } from 'cordis';
import type { Principal } from '../../access/src/principal.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { DocumentOperationPolicy } from '@fractalsynapse/treeseed/knowledge/document-policy';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { readBooks, type Book, type Edition, type BookSnapshot } from './books.ts';
import { pageBooks } from './library.ts';
import { createBook, createEdition } from './drafting.ts';
import { compareEditions, readHistory } from './history.ts';
import { projectBook, projectEdition, projectRelationships } from './projection.ts';
import { readableDraftReview } from './draft-review.ts';
import type {} from '@fractalsynapse/treeseed/publishing/document-versions';

function documentPolicy(ctx: Context): DocumentOperationPolicy<Principal> {
  const { publishingDatabase: pool, publishingDataAccess: data, publishingDocumentVersions: versions,
    teamseedDraftPolicy: { authorizeDraftReview, readDraftProposalHandoff } } = ctx;
  const now = () => visualReferenceTime() ?? new Date();
  const read = (actor: Principal) => readBooks(data, pool, actor, now(), undefined, versions);
  const documents = ctx.publishingWorkflows.workspaceDocumentReader<Principal, Book, Edition, BookSnapshot, ReturnType<typeof projectBook>,
    ReturnType<typeof projectEdition>>(read, { book: projectBook, edition: projectEdition, unavailable: unavailableRecord });
  return {
    unavailable: unavailableRecord,
    list: (actor, query) => pageBooks(data, pool, actor, query, now()),
    create: (actor, input, key) => createBook(data, pool, actor, input as Parameters<typeof createBook>[3], key),
    async read(actor, id, version) {
      const { snapshot, selected, mode, result } = await documents.read(actor, id, version);
      return { ...result, openProposalIds: [], actions: [],
        ...(selected && result.selectedVersion?.ogsm ? { ogsm: projectRelationships(snapshot, selected, mode) } : {}),
      };
    },
    revise: (actor, id, input, key) => createEdition(data, pool, actor, id, input as Parameters<typeof createEdition>[4], key, authorizeDraftReview, versions),
    editions: (actor, id, limit, cursor) => readHistory(data, pool, actor, id, limit, cursor, versions),
    compare: (actor, id, version, base) => compareEditions(data, pool, actor, id, version, base, versions),
    async exact(actor, id, version, channel) {
      const { snapshot, book, selected: edition, result } = await documents.exact(actor, id, version);
      const draftReviewContext = await readableDraftReview(pool, actor, edition, authorizeDraftReview);
      const draftProposalHandoff = channel === 'api' ? await readDraftProposalHandoff(pool, actor, snapshot, book, edition) : undefined;
      return { ...result, ...(draftReviewContext && { draftReviewContext }),
        ...(draftProposalHandoff && { draftProposalHandoff }) };
    },
  };
}

export default definePlugin({
  provides: ['documentOperationPolicy'],
  inject: ['publishingDatabase', 'publishingDataAccess', 'publishingDocumentVersions', 'teamseedDraftPolicy', 'publishingWorkflows'],
  apply(ctx) { ctx.provide('documentOperationPolicy', documentPolicy(ctx)); },
});

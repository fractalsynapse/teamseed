import type {} from '../../governance/src/draft-policy-plugin.ts';
import type { Context } from 'cordis';
import type { Principal } from '../../access/src/principal.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { DocumentOperationPolicy } from '@fractalsynapse/treeseed/knowledge/document-policy';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { readBooks } from './books.ts';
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
  return {
    unavailable: unavailableRecord,
    list: (actor, query) => pageBooks(data, pool, actor, query, now()),
    create: (actor, input, key) => createBook(data, pool, actor, input as Parameters<typeof createBook>[3], key),
    async read(actor, id, version) {
      const snapshot = await read(actor);
      const book = snapshot.book(id);
      const effective = snapshot.effective(book.id);
      const requested = version ? snapshot.exact(book.id, version) : undefined;
      if (version && !requested) throw unavailableRecord();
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
    revise: (actor, id, input, key) => createEdition(data, pool, actor, id, input as Parameters<typeof createEdition>[4], key, authorizeDraftReview, versions),
    editions: (actor, id, limit, cursor) => readHistory(data, pool, actor, id, limit, cursor, versions),
    compare: (actor, id, version, base) => compareEditions(data, pool, actor, id, version, base, versions),
    async exact(actor, id, version, channel) {
      const snapshot = await read(actor);
      const book = snapshot.book(id);
      const edition = snapshot.exact(book.id, version);
      if (!edition) throw unavailableRecord();
      const draftReviewContext = await readableDraftReview(pool, actor, edition, authorizeDraftReview);
      const draftProposalHandoff = channel === 'api' ? await readDraftProposalHandoff(pool, actor, snapshot, book, edition) : undefined;
      return { ...projectEdition(snapshot, book, edition), ...(draftReviewContext && { draftReviewContext }),
        ...(draftProposalHandoff && { draftProposalHandoff }) };
    },
  };
}

export default definePlugin({
  provides: ['documentOperationPolicy'],
  inject: ['publishingDatabase', 'publishingDataAccess', 'publishingDocumentVersions', 'teamseedDraftPolicy'],
  apply(ctx) { ctx.provide('documentOperationPolicy', documentPolicy(ctx)); },
});

import { compareExactEditions, pageEditionHistory } from '@fractalsynapse/treeseed/knowledge/version-workflow';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { type DocumentVersions } from '@fractalsynapse/treeseed/documents';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { readBooks } from './books.ts';
import { membershipPageErrors } from '../../access/src/membership/records.ts';
import { projectEdition, projectEditionSummary } from './projection.ts';

export { effectiveEditionSuccessors } from '@fractalsynapse/treeseed/edition-history';

export async function readHistory(publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces'>,
  pool: Pool, principal: Principal, documentId: string, limit: number, cursor?: string,
  versions: DocumentVersions = publishing.versions,
) {
  return pageEditionHistory(pool, publishing.workspaces, versions, principal, documentId, limit, cursor, {
    async read() {
      const snapshot = await readBooks(publishing, pool, principal, new Date(), undefined, versions);
      const book = snapshot.book(documentId);
      return { entries: snapshot.history(documentId), project: edition => projectEditionSummary(snapshot, book, edition) };
    },
    pageErrors: { ...membershipPageErrors, unavailable: () => new OperationProblem(503, 'unavailable', 'Version history is unavailable.') },
  });
}

export async function compareEditions(publishing: Pick<PublishingDataAccess, 'versions'>,
  pool: Pool, principal: Principal, documentId: string, versionId: string, baseVersionId?: string,
  versions: DocumentVersions = publishing.versions,
) {
  const snapshot = await readBooks(publishing, pool, principal, new Date(), undefined, versions);
  const book = snapshot.book(documentId);
  return compareExactEditions(versions, versionId, baseVersionId, {
    exact: id => snapshot.exact(documentId, id),
    project: edition => projectEdition(snapshot, book, edition),
    unavailable: unavailableRecord,
  });
}

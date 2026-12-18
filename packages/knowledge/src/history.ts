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
  const snapshot = await readBooks(publishing, pool, principal, new Date(), undefined, versions);
  const book = snapshot.book(documentId);
  const codec = await publishing.workspaces.workspaceCursor<{ number: number }>(pool, principal.workspaceId,
    JSON.stringify([principal.id, principal.kind, principal.workspaceId, documentId, limit, 'versions']), {
      ...membershipPageErrors, unavailable: () => new OperationProblem(503, 'unavailable', 'Version history is unavailable.'),
    });
  const after = cursor ? codec.decode(cursor).number : Infinity;
  const { items, nextNumber } = versions.pageDocumentVersions(snapshot.history(documentId), limit, after);
  return { items: items.map(edition => projectEditionSummary(snapshot, book, edition)),
    nextCursor: nextNumber === undefined ? null : codec.encode({ number: nextNumber }) };
}

export async function compareEditions(publishing: Pick<PublishingDataAccess, 'versions'>,
  pool: Pool, principal: Principal, documentId: string, versionId: string, baseVersionId?: string,
  versions: DocumentVersions = publishing.versions,
) {
  const snapshot = await readBooks(publishing, pool, principal, new Date(), undefined, versions);
  const book = snapshot.book(documentId);
  const readExact = (id: string) => snapshot.exact(documentId, id);
  const comparison = versions.readVersionComparison(readExact, versionId, baseVersionId);
  if (!comparison) throw unavailableRecord();
  const { candidate: edition, base } = comparison;
  return {
    baseVersion: base ? projectEdition(snapshot, book, base) : null,
    candidateVersion: projectEdition(snapshot, book, edition),
  };
}

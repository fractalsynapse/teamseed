import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { type DocumentVersions } from '@fractalsynapse/treeseed/documents';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { readBooks } from './books.ts';
import { listCursor } from './cursors.ts';
import { projectEdition, projectEditionSummary } from './projection.ts';

type Adoption = Pick<ReturnType<typeof projectEditionSummary>, 'id' | 'status' | 'effectiveAt'>;

export function effectiveEditionSuccessors(editions: readonly Adoption[]) {
  const adopted = editions.filter(({ status, effectiveAt }) => effectiveAt && (status === 'in_force' || status === 'historical'));
  adopted.sort((left, right) => Date.parse(left.effectiveAt!) - Date.parse(right.effectiveAt!));
  const replacements = new Map<string, string>();
  for (const [index, edition] of adopted.entries()) {
    const replacedAt = adopted[index + 1]?.effectiveAt;
    if (replacedAt) replacements.set(edition.id, replacedAt);
  }
  return replacements;
}

export async function readHistory(publishing: Pick<PublishingDataAccess, 'versions'>,
  pool: Pool, principal: Principal, documentId: string, limit: number, cursor?: string,
  versions: DocumentVersions = publishing.versions,
) {
  const snapshot = await readBooks(publishing, pool, principal, new Date(), undefined, versions);
  const book = snapshot.book(documentId);
  const { rows: [workspace] } = await pool.query<{ signing_key: string }>('SELECT signing_key FROM library_cursor_keys WHERE workspace_id=$1', [principal.workspaceId]);
  if (!workspace) throw new OperationProblem(503, 'unavailable', 'Version history is unavailable.');
  const codec = listCursor<{ number: number }>(workspace.signing_key, JSON.stringify([principal.id, principal.kind, principal.workspaceId, documentId, limit, 'versions']));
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

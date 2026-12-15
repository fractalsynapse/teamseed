import { editionComparison } from '@fractalsynapse/treeseed/editions';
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

export async function readHistory(pool: Pool, principal: Principal, documentId: string, limit: number, cursor?: string) {
  const snapshot = await readBooks(pool, principal, new Date());
  const book = snapshot.book(documentId);
  const { rows: [workspace] } = await pool.query<{ signing_key: string }>('SELECT signing_key FROM library_cursor_keys WHERE workspace_id=$1', [principal.workspaceId]);
  if (!workspace) throw new OperationProblem(503, 'unavailable', 'Version history is unavailable.');
  const codec = listCursor<{ number: number }>(workspace.signing_key, JSON.stringify([principal.id, principal.kind, principal.workspaceId, documentId, limit, 'versions']));
  const after = cursor ? codec.decode(cursor).number : Infinity;
  const editions = snapshot.history(documentId).filter((edition) => edition.number < after);
  const items = editions.slice(0, limit).map((edition) => projectEditionSummary(snapshot, book, edition));
  const last = items.at(-1);
  return { items, nextCursor: last && editions.length > limit ? codec.encode({ number: last.number }) : null };
}

export async function compareEditions(pool: Pool, principal: Principal, documentId: string, versionId: string, baseVersionId?: string) {
  const snapshot = await readBooks(pool, principal, new Date());
  const book = snapshot.book(documentId);
  const readExact = (id: string) => snapshot.exact(documentId, id);
  const comparison = editionComparison(readExact(versionId), edition => baseVersionId ?? edition.parent_version_id, readExact);
  if (!comparison) throw unavailableRecord();
  const { candidate: edition, base } = comparison;
  return {
    baseVersion: base ? projectEdition(snapshot, book, base) : null,
    candidateVersion: projectEdition(snapshot, book, edition),
  };
}

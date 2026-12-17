import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { canWriteProposal, type Executor } from './proposal-records.ts';

export async function openBallotsForHolding(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, membershipId: string, at: Date) {
  const snapshot = await readBooks(publishing, db, actor, at);
  const readable = [...snapshot.books.values()].filter((book) => canWriteProposal(actor, book, 'ballots:read'));
  if (!readable.length) return [];
  const { rows } = await db.query<{ id: string; document_id: string; candidate_version_id: string }>(`
    SELECT b.id, b.document_id, b.candidate_version_id
    FROM ballots b JOIN ballot_seats seat ON seat.ballot_id = b.id AND seat.membership_id = $1
    WHERE b.document_id = ANY($2::text[]) AND b.terminal_state IS NULL
      AND b.snapshot_recorded_at IS NOT NULL AND b.opens_at <= $3 AND b.closes_at > $3
    ORDER BY b.closes_at, b.id`, [membershipId, readable.map(({ id }) => id), at]);
  return rows.flatMap((row) => {
    const edition = snapshot.exact(row.document_id, row.candidate_version_id);
    return edition ? [{ ballotId: row.id, path: sitePath('ballot', { ballotId: row.id }), candidateNumber: edition.number, title: edition.content.title }] : [];
  });
}

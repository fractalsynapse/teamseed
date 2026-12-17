import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { readableBallotCandidate } from './ballot-records.ts';
import type { Executor } from './proposal-records.ts';
import { readVotingPolicies } from './voting-policy.ts';

type ReceiptLink = { ballotId: string; receiptId: string; candidateNumber: number; path: string };
type ReceiptRow = { membership_id: string; ballot_id: string; receipt_id: string;
  document_id: string; candidate_version_id: string; policy_version_id: string };

export async function formerRepresentativeReceipts(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, holdingIds: string[], at = new Date()) {
  const links = new Map<string, ReceiptLink>();
  const capabilities = ['ballots:read', 'ballots:cast'];
  if (actor.kind !== 'human' || !holdingIds.length || !capabilities.every((capability) => actor.capabilities.includes(capability))) return links;
  const { rows } = await db.query<ReceiptRow>(`
    SELECT v.membership_id, v.ballot_id, v.id AS receipt_id, b.document_id, b.candidate_version_id, b.policy_version_id
    FROM ballot_votes v JOIN ballot_participation p ON (p.ballot_id, p.membership_id, p.participant_id, p.id) =
      (v.ballot_id, v.membership_id, v.participant_id, v.participation_id)
    JOIN ballots b ON b.id = v.ballot_id AND b.snapshot_recorded_at IS NOT NULL
    JOIN ${publishing.readProjection('document')} book ON book.id = b.document_id AND book.workspace_id = $1
    JOIN memberships m ON m.id = v.membership_id AND m.workspace_id = $1
    JOIN LATERAL (
      SELECT max(r.revoked_at) AS ended_at FROM membership_representations r
      WHERE r.membership_id = m.id AND r.organization_id = m.organization_id AND r.participant_id = $2
    ) former ON v.received_at <= former.ended_at
    WHERE v.participant_id = $2 AND v.membership_id = ANY($3::text[])
    ORDER BY v.membership_id, v.received_at DESC, v.id COLLATE "C"`, [actor.workspaceId, actor.id, holdingIds]);
  if (!rows.length) return links;
  // Use the read policies for the ballot and receipt without materializing or changing its frozen record.
  const { snapshot, editions } = await readVotingPolicies(publishing, db, actor, at);
  const policies = new Set(editions.map(({ id }) => id));
  for (const row of rows) {
    if (links.has(row.membership_id) || !policies.has(row.policy_version_id)) continue;
    const readable = readableBallotCandidate(snapshot, actor, row, ...capabilities);
    if (!readable) continue;
    const ballotId = row.ballot_id;
    const receiptId = row.receipt_id;
    links.set(row.membership_id, { ballotId, receiptId, candidateNumber: readable.candidate.number,
      path: sitePath('vote-receipt', { ballotId, receiptId }) });
  }
  return links;
}

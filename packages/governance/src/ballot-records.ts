import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Principal } from '../../access/src/principal.ts';
import type { ChamberLabel } from '../../access/src/membership/chamber-labels.ts';
import { membershipPage, type PageInput } from '../../access/src/membership/records.ts';
import type { AmendmentConsent } from './voting-rules.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { readBooks, type BookSnapshot } from '../../knowledge/src/books.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { canWriteProposal, type Executor } from './proposal-records.ts';

export type BallotState = 'scheduled' | 'open' | 'closed' | 'finalized' | 'cancelled';
export type BallotRow = {
  id: string; document_id: string; proposal_id: string; candidate_version_id: string; policy_version_id: string;
  opens_at: Date; closes_at: Date; effective_at_if_adopted: Date | null; terminal_state: 'finalized' | 'cancelled' | null;
  snapshot_recorded_at: Date | null; mode: 'sandbox' | 'binding'; created_at: Date; decision_id: string | null;
  cancelled_at?: Date | null;
  chamber_labels?: ChamberLabel[] | null;
  uses_bylaw_amendment?: boolean;
  amendment_consent?: AmendmentConsent | null;
};

export function ballotState(row: Pick<BallotRow, 'terminal_state' | 'opens_at' | 'closes_at'>, at: Date): BallotState {
  return row.terminal_state ?? (at < row.opens_at ? 'scheduled' : at < row.closes_at ? 'open' : 'closed');
}

export function projectBallot(row: BallotRow, at: Date) {
  return { id: row.id, proposalId: row.proposal_id, candidateVersionId: row.candidate_version_id, policyVersionId: row.policy_version_id,
    opensAt: row.opens_at.toISOString(), closesAt: row.closes_at.toISOString(), effectiveAtIfAdopted: row.effective_at_if_adopted?.toISOString() ?? null,
    state: ballotState(row, at), decisionId: row.decision_id, path: sitePath('ballot', { ballotId: row.id }), mode: row.mode,
    ...(row.terminal_state === 'cancelled' && row.cancelled_at ? { cancelledAt: row.cancelled_at.toISOString() } : {}) };
}

export async function ballotParticipationPresent(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, workspaceId: string, participantIds: string[]) {
  // A receipt references the exact participation record. Return only category presence for the recovery reviewer.
  const { rows: [row] } = await db.query<{ present: boolean }>(`SELECT EXISTS (
    SELECT 1 FROM ballot_participation participation
    JOIN ballots ballot ON ballot.id = participation.ballot_id
    WHERE ballot.document_id = ANY($1::text[]) AND participation.participant_id = ANY($2)
  ) AS present`, [await publishing.versions.workspaceDocumentIds(db, workspaceId), participantIds]);
  return row.present;
}

export async function ballotById(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, id: string, capability: string, at: Date, lock = false) {
  if (actor.kind !== 'human') throw unavailableRecord();
  const documentIds = await publishing.versions.workspaceDocumentIds(db, actor.workspaceId);
  const { rows: [row] } = await db.query<BallotRow>(`SELECT b.* FROM ballots b
    WHERE b.id = $1 AND b.document_id = ANY($2::text[]) ${lock ? 'FOR UPDATE OF b' : ''}`, [id, documentIds]);
  if (!row) throw unavailableRecord();
  const snapshot = await readBooks(publishing, db, actor, at);
  const readable = readableBallotCandidate(snapshot, actor, row, capability);
  if (!readable) throw unavailableRecord();
  return { row, snapshot, ...readable };
}

export function readableBallotCandidate(snapshot: BookSnapshot, actor: Principal,
  row: Pick<BallotRow, 'document_id' | 'candidate_version_id'>, ...capabilities: string[]) {
  const book = snapshot.books.get(row.document_id);
  const candidate = snapshot.exact(row.document_id, row.candidate_version_id);
  if (actor.kind !== 'human' || !book || !candidate || !capabilities.every((capability) => canWriteProposal(actor, book, capability))) return undefined;
  return { book, candidate };
}

export async function listBallots(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, input: PageInput & { state?: BallotState }, at = new Date()) {
  const snapshot = await readBooks(publishing, db, actor, at);
  const documents = [...snapshot.books.values()].filter((book) => canWriteProposal(actor, book, 'ballots:read')).map(({ id }) => id);
  return membershipPage(db, actor, input, ['ballots', input.state ?? null, documents], async (after, limit) => {
    const { rows } = await db.query<BallotRow>(`WITH visible AS (
      SELECT b.*, COALESCE(b.terminal_state, CASE WHEN $4 < b.opens_at THEN 'scheduled' WHEN $4 < b.closes_at THEN 'open' ELSE 'closed' END) AS stage
      FROM ballots b WHERE b.document_id = ANY($1::text[])
    ), ranked AS (SELECT *, CASE stage WHEN 'open' THEN 0 WHEN 'scheduled' THEN 1 ELSE 2 END AS priority
      FROM visible WHERE $3::text IS NULL OR stage = $3)
    SELECT b.* FROM ranked b LEFT JOIN ranked previous ON previous.id = $2
    WHERE previous.id IS NULL OR b.priority > previous.priority OR (b.priority = previous.priority
      AND (b.created_at, b.id COLLATE "C") < (previous.created_at, previous.id COLLATE "C"))
    ORDER BY b.priority, b.created_at DESC, b.id COLLATE "C" DESC LIMIT $5`, [documents, after, input.state ?? null, at, limit]);
    return rows.map((row) => projectBallot(row, at));
  });
}

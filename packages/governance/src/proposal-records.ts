import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { canReadProposalReview, scopedCapability } from '../../access/src/authority.ts';
import { selectRecordAuthority } from '../../access/src/agent-grants.ts';
import { participantName } from '../../access/src/local-accounts.ts';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { readBooks, type Book, type BookSnapshot, type Edition } from '../../knowledge/src/books.ts';
import { projectEdition } from '../../knowledge/src/projection.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';

export type Executor = Parameters<typeof readBooks>[1];
export type ProposalState = 'draft' | 'in_review' | 'deliberation' | 'voting' | 'decided';
export type ProposalRow = {
  id: string; document_id: string; base_version_id: string | null; candidate_version_id: string; title: string;
  rationale: string; state: ProposalState; created_by: string; sponsor_id: string | null; grant_id: string | null;
  revision: number; ballot_id: string | null; decision_id: string | null; previously_reviewed?: boolean;
  ballot_closes_at?: Date | null; decision_decided_at?: Date | null;
};

export function proposalReviewPath(proposalId: string, candidateVersionId: string) {
  return `${sitePath('proposal-review', { proposalId })}?${new URLSearchParams({ candidateVersionId })}`;
}

export function projectProposal(row: ProposalRow) {
  return { id: row.id, documentId: row.document_id, baseVersionId: row.base_version_id, candidateVersionId: row.candidate_version_id,
    title: row.title, rationale: row.rationale, state: row.state, createdBy: row.created_by, revision: row.revision,
    ballotId: row.ballot_id, decisionId: row.decision_id, path: sitePath('proposal', { proposalId: row.id }),
    reviewPath: proposalReviewPath(row.id, row.candidate_version_id) };
}

export function projectReadableProposal(row: ProposalRow, snapshot: BookSnapshot, book: Book, actor: Principal) {
  const candidate = snapshot.exact(book.id, row.candidate_version_id);
  const creatorLabel = candidate && participantName(row.created_by);
  const closesAt = candidate && actor.kind === 'human' && scopedCapability(actor, 'ballots:read', book.team_id) ? row.ballot_closes_at : null;
  const canReadDecision = scopedCapability(actor, 'decisions:read', book.team_id) && (actor.kind === 'human'
    || Boolean(selectRecordAuthority(actor, 'decisions:read', book.id, book.team_id, book.visibility)));
  const decidedAt = canReadDecision ? row.decision_decided_at : null;
  return { ...projectProposal(row), documentType: book.document_type, ...(candidate && { candidateNumber: candidate.number }),
    ...(creatorLabel && { creatorLabel }), ...(closesAt && { closesAt: closesAt.toISOString() }),
    ...(decidedAt && { decidedAt: decidedAt.toISOString() }) };
}

export function canWriteProposal(actor: Principal, book: Book, capability: string) {
  return scopedCapability(actor, capability, book.team_id);
}

export function isProposalAuthor(actor: Principal, row: ProposalRow, book: Book, capability = 'proposals:draft') {
  if (actor.kind === 'human') return actor.id === row.created_by || actor.id === row.sponsor_id;
  const grant = selectRecordAuthority(actor, capability, row.document_id, book.team_id, book.visibility, row.sponsor_id);
  return Boolean(grant && actor.id === row.created_by);
}

export function canReadProposal(actor: Principal, book: Book, row: ProposalRow) {
  const author = isProposalAuthor(actor, row, book, 'proposals:read');
  if (row.state === 'draft' && !row.previously_reviewed) return author;
  if (row.state === 'draft' || row.state === 'in_review') return author || canReadProposalReview(actor, book.team_id);
  return canWriteProposal(actor, book, 'proposals:read');
}

export const selectProposals = `SELECT p.*, EXISTS (SELECT 1 FROM proposal_review_notes n WHERE n.proposal_id = p.id
  AND n.candidate_version_id = p.candidate_version_id) AS previously_reviewed FROM proposals p`;

export const selectReadableProposals = `SELECT p.*,
  (SELECT b.closes_at FROM ballots b WHERE b.id = p.ballot_id AND b.proposal_id = p.id AND b.candidate_version_id = p.candidate_version_id) AS ballot_closes_at,
  (SELECT d.decided_at FROM governance_decisions d JOIN ballots b ON b.id = d.ballot_id
    WHERE d.id = p.decision_id AND b.proposal_id = p.id) AS decision_decided_at
  FROM (${selectProposals}) p`;

export async function proposalById(db: Executor, workspace: string, id: string, lock = false) {
  const { rows: [row] } = await db.query<ProposalRow>(`${selectProposals} WHERE p.workspace_id = $1 AND p.id = $2 ${lock ? 'FOR UPDATE OF p' : ''}`, [workspace, id]);
  if (!row) throw unavailableRecord();
  return row;
}

export async function readProposalContext(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, id: string, now = new Date(), metadata = false) {
  const row = metadata
    ? (await db.query<ProposalRow>(`${selectReadableProposals} WHERE p.workspace_id = $1 AND p.id = $2`, [actor.workspaceId, id])).rows[0]
    : await proposalById(db, actor.workspaceId, id);
  if (!row) throw unavailableRecord();
  const snapshot = await readBooks(publishing, db, actor, now);
  const book = snapshot.book(row.document_id);
  if (!canReadProposal(actor, book, row)) throw unavailableRecord();
  return { row, snapshot, book };
}

function comparisonFor(snapshot: BookSnapshot, book: Book, base: Edition | undefined, candidate: Edition) {
  return { baseVersion: base ? projectEdition(snapshot, book, base) : null, candidateVersion: projectEdition(snapshot, book, candidate) };
}

export async function getProposal(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, id: string, versionId?: string, now = new Date()) {
  const { row, snapshot, book } = await readProposalContext(publishing, db, actor, id, now, true);
  const active = !versionId || versionId === row.candidate_version_id;
  const candidate = snapshot.exact(book.id, active ? row.candidate_version_id : versionId);
  if (!candidate) throw unavailableRecord();
  if (!active) {
    const { rowCount } = await db.query('SELECT 1 FROM proposal_candidates WHERE proposal_id = $1 AND version_id = $2', [id, candidate.id]);
    if (!rowCount) throw unavailableRecord();
  }
  const base = candidate.parent_version_id ? snapshot.exact(book.id, candidate.parent_version_id) : undefined;
  if (candidate.parent_version_id && !base) throw unavailableRecord();
  const comparison = comparisonFor(snapshot, book, base, candidate);
  const actions: string[] = [];
  const proposal = projectReadableProposal(row, snapshot, book, actor);
  if (!active) return { proposal, comparison, actions };
  const context = actor.kind === 'human' && isProposalAuthor(actor, row, book);
  if (row.state === 'draft' && context && canWriteProposal(actor, book, 'proposals:submit')) actions.push('sendProposalForReview');
  if (row.state === 'in_review' && actor.kind === 'human' && canWriteProposal(actor, book, 'proposals:review')) actions.push('requestProposalChanges', 'openDeliberation');
  if (['draft', 'deliberation'].includes(row.state) && context && canWriteProposal(actor, book, 'proposals:draft')) actions.push('replaceProposalCandidate');
  const { rows: [lastReturn] } = await db.query<{ candidate_version_id: string }>(`SELECT candidate_version_id
    FROM proposal_review_notes WHERE proposal_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`, [id]);
  const returned = lastReturn && lastReturn.candidate_version_id !== candidate.id ? snapshot.exact(book.id, lastReturn.candidate_version_id) : undefined;
  return { proposal, comparison, actions, ...(returned ? { returnedComparison: comparisonFor(snapshot, book, returned, candidate) } : {}) };
}

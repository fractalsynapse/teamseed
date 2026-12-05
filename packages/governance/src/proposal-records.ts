import { scopedCapability } from '../../access/src/authority.ts';
import { selectRecordAuthority } from '../../access/src/agent-grants.ts';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../contracts/src/site.ts';
import { readBooks, type Book } from '../../knowledge/src/books.ts';
import { projectEdition } from '../../knowledge/src/projection.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';

export type Executor = Parameters<typeof readBooks>[0];
export type ProposalState = 'draft' | 'in_review' | 'deliberation' | 'voting' | 'decided';
export type ProposalRow = {
  id: string; document_id: string; base_version_id: string | null; candidate_version_id: string; title: string;
  rationale: string; state: ProposalState; created_by: string; sponsor_id: string | null; grant_id: string | null;
  revision: number; ballot_id: string | null; decision_id: string | null; previously_reviewed?: boolean;
};

export function projectProposal(row: ProposalRow) {
  const review = sitePath('proposal-review', { proposalId: row.id });
  return { id: row.id, documentId: row.document_id, baseVersionId: row.base_version_id, candidateVersionId: row.candidate_version_id,
    title: row.title, rationale: row.rationale, state: row.state, createdBy: row.created_by, revision: row.revision,
    ballotId: row.ballot_id, decisionId: row.decision_id, path: sitePath('proposal', { proposalId: row.id }),
    reviewPath: `${review}?${new URLSearchParams({ candidateVersionId: row.candidate_version_id })}` };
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
  if (row.state === 'draft' || row.state === 'in_review') return author || (actor.kind === 'human' && canWriteProposal(actor, book, 'proposals:review'));
  return canWriteProposal(actor, book, 'proposals:read');
}

export const selectProposals = `SELECT p.*, EXISTS (SELECT 1 FROM proposal_review_notes n WHERE n.proposal_id = p.id
  AND n.candidate_version_id = p.candidate_version_id) AS previously_reviewed FROM proposals p`;

export async function proposalById(db: Executor, workspace: string, id: string, lock = false) {
  const { rows: [row] } = await db.query<ProposalRow>(`${selectProposals} WHERE p.workspace_id = $1 AND p.id = $2 ${lock ? 'FOR UPDATE OF p' : ''}`, [workspace, id]);
  if (!row) throw unavailableRecord();
  return row;
}

export async function getProposal(db: Executor, actor: Principal, id: string, now = new Date()) {
  const row = await proposalById(db, actor.workspaceId, id);
  const snapshot = await readBooks(db, actor, now);
  const book = snapshot.book(row.document_id);
  if (!canReadProposal(actor, book, row)) throw unavailableRecord();
  const candidate = snapshot.exact(book.id, row.candidate_version_id);
  const base = row.base_version_id ? snapshot.exact(book.id, row.base_version_id) : undefined;
  if (!candidate || (row.base_version_id && !base)) throw unavailableRecord();
  const actions: string[] = [];
  const context = actor.kind === 'human' && isProposalAuthor(actor, row, book);
  if (row.state === 'draft' && context && canWriteProposal(actor, book, 'proposals:submit')) actions.push('sendProposalForReview');
  if (row.state === 'in_review' && actor.kind === 'human' && canWriteProposal(actor, book, 'proposals:review')) actions.push('requestProposalChanges', 'openDeliberation');
  if (['draft', 'deliberation'].includes(row.state) && context && canWriteProposal(actor, book, 'proposals:draft')) actions.push('replaceProposalCandidate');
  return { proposal: projectProposal(row), comparison: { baseVersion: base ? projectEdition(snapshot, book, base) : null,
    candidateVersion: projectEdition(snapshot, book, candidate) }, actions };
}

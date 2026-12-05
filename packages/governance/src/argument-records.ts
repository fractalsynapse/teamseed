import type { Principal } from '../../access/src/principal.ts';
import { selectRecordAuthority } from '../../access/src/agent-grants.ts';
import { membershipPage, type ChamberClass, type PageInput } from '../../access/src/membership/records.ts';
import { readBooks, type BookSnapshot, type DocumentLink } from '../../knowledge/src/books.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { canWriteProposal, getProposal, proposalById, type Executor } from './proposal-records.ts';

export type Visibility = 'visible' | 'restricted';
export type Evidence = DocumentLink['target'];
export type ArgumentRow = { id: string; proposal_id: string; candidate_version_id: string; position: 'support' | 'oppose';
  author_id: string; author_class: ChamberClass | null; created_at: Date; revision_id: string; visibility: Visibility;
  title: string; body_markdown: string; evidence: Evidence[] };

const currentArgument = `SELECT a.*, r.id AS revision_id, r.title, r.body_markdown, r.evidence FROM proposal_arguments a
  JOIN LATERAL (SELECT id, title, body_markdown, evidence FROM proposal_argument_revisions
    WHERE argument_id = a.id ORDER BY revision DESC LIMIT 1) r ON true`;

export async function proposalDiscussion(db: Executor, actor: Principal, proposalId: string, capability: string, lock = false) {
  const proposal = await proposalById(db, actor.workspaceId, proposalId, lock);
  const books = await readBooks(db, actor, new Date());
  const book = books.book(proposal.document_id);
  if (!canWriteProposal(actor, book, capability)) throw unavailableRecord();
  const moderator = actor.kind === 'human' && canWriteProposal(actor, book, 'arguments:moderate');
  return { proposal, book, moderator };
}

export async function argumentById(db: Executor, proposalId: string, argumentId: string, lock = false) {
  const { rows: [row] } = await db.query<ArgumentRow>(`${currentArgument} WHERE a.proposal_id = $1 AND a.id = $2 ${lock ? 'FOR UPDATE OF a' : ''}`,
    [proposalId, argumentId]);
  if (!row) throw unavailableRecord();
  return row;
}

async function visibleEvidence(db: Executor, actor: Principal, record: Evidence, snapshot: BookSnapshot) {
  if (record.type === 'document') return snapshot.books.has(record.id) && (!record.versionId || Boolean(snapshot.exact(record.id, record.versionId)));
  if (record.type === 'measure' && !record.versionId) {
    const { rows: [result] } = await db.query<{ document_id: string }>('SELECT document_id FROM strategy_measures WHERE id = $1', [record.id]);
    return Boolean(result && snapshot.books.has(result.document_id));
  }
  if (record.type !== 'proposal' || record.versionId) return false;
  try {
    await getProposal(db, { ...actor, operationCapability: 'proposals:read' }, record.id);
    return true;
  } catch (error) {
    if (error instanceof OperationProblem && error.status === 404) return false;
    throw error;
  }
}

export async function filterEvidence(db: Executor, actor: Principal, evidence: Evidence[], books?: BookSnapshot) {
  if (!evidence.length) return evidence;
  const snapshot = books ?? await readBooks(db, { ...actor, operationCapability: 'knowledge:read' }, new Date());
  const visible = await Promise.all(evidence.map((record) => visibleEvidence(db, actor, record, snapshot)));
  return evidence.filter((_, index) => visible[index]);
}

export function projectArgument(row: ArgumentRow, evidence = row.evidence) {
  return { id: row.id, proposalId: row.proposal_id, candidateVersionId: row.candidate_version_id, position: row.position,
    title: row.title, bodyMarkdown: row.body_markdown, evidence, authorId: row.author_id, authorClass: row.author_class,
    createdAt: row.created_at.toISOString() };
}

export async function listArguments(db: Executor, actor: Principal, proposalId: string, input: PageInput & { candidateVersionId?: string }) {
  const { proposal, book, moderator } = await proposalDiscussion(db, actor, proposalId, 'arguments:read');
  if (actor.grants && !selectRecordAuthority(actor, 'arguments:read', book.id, book.team_id, book.visibility)) throw unavailableRecord();
  const candidate = input.candidateVersionId ?? proposal.candidate_version_id;
  const { rowCount } = await db.query(`SELECT 1 FROM proposal_candidates WHERE proposal_id = $1 AND version_id = $2
    AND discussion_opened_at IS NOT NULL`, [proposalId, candidate]);
  if (!rowCount) throw unavailableRecord();
  return membershipPage(db, actor, input, ['proposal-arguments', proposalId, candidate, moderator], async (after, limit) => {
    const { rows } = await db.query<ArgumentRow>(`${currentArgument} WHERE a.proposal_id = $1 AND a.candidate_version_id = $2
      AND a.id COLLATE "C" > $3 AND ($4::boolean OR a.visibility = 'visible') ORDER BY a.id COLLATE "C" LIMIT $5`,
    [proposalId, candidate, after, moderator, limit]);
    const books = rows.some(({ evidence }) => evidence.length) ? await readBooks(db, { ...actor, operationCapability: 'knowledge:read' }, new Date()) : undefined;
    return Promise.all(rows.map(async (row) => projectArgument(row, await filterEvidence(db, actor, row.evidence, books))));
  });
}

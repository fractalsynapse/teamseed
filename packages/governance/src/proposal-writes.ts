import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { requireActiveGrant, selectRecordAuthority, type GrantAuthority } from '../../access/src/agent-grants.ts';
import type { Principal } from '../../access/src/principal.ts';
import { readBooks, shareEditionForGovernance, type Book, type BookSnapshot } from '../../knowledge/src/books.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';
import { proposalDiscussionPath } from '../../ui/src/site/routes.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { canReadProposal, canWriteProposal, isProposalAuthor, projectProposal, proposalById, proposalReviewPath, type ProposalRow } from './proposal-records.ts';
import { canHandOffDraft, findCandidateProposal } from './draft-proposal-handoff.ts';

type NewProposal = { documentId: string; baseVersionId: string | null; candidateVersionId: string; title: string; rationale: string;
  reuseCandidateProposal?: boolean };
type NewCandidate = { expectedCandidateVersionId: string; candidateVersionId: string; baseVersionId?: string | null; rationale: string };
type Expected = { candidateVersionId: string; expectedRevision: number };
type Review = { operation: 'sendProposalForReview'; input: Expected } | { operation: 'openDeliberation'; input: Expected }
  | { operation: 'requestProposalChanges'; input: Expected & { notes: string } };
const conflict = (message: string) => new OperationProblem(409, 'transition_conflict', message);

function required(value: string, message: string) {
  const normalized = value.trim();
  if (!normalized) throw new OperationProblem(422, 'invalid_input', message);
  return normalized;
}

async function lockBook(publishing: Pick<PublishingDataAccess, 'versions'>, transaction: PoolClient, actor: Principal, documentId: string) {
  const rowCount = await publishing.versions.lockWorkspaceDocument(transaction, actor.workspaceId, documentId);
  if (!rowCount) throw unavailableRecord();
  const snapshot = await readBooks(publishing, transaction, actor, new Date());
  return { snapshot, book: snapshot.book(documentId) };
}

function verifyBase(snapshot: BookSnapshot, book: Book, expected: string | null) {
  const current = snapshot.effective(book.id)?.id;
  if ((current ?? null) !== expected) throw new OperationProblem(409, 'version_conflict', 'The governing edition has changed.',
    current ? { currentVersionId: current } : undefined);
}

function candidateAuthority(snapshot: BookSnapshot, actor: Principal, book: Book, candidateId: string, sponsorId?: string | null) {
  const edition = snapshot.exact(book.id, candidateId);
  const grant = selectRecordAuthority(actor, 'proposals:draft', book.id, book.team_id, book.visibility, sponsorId ?? edition?.sponsor_id);
  if (!edition || !(actor.kind === 'human' ? (edition.author_id === actor.id || edition.sponsor_id === actor.id)
    : edition.author_id === actor.id && edition.sponsor_id === grant?.sponsorId && Boolean(grant))) throw unavailableRecord();
  return { edition, grant };
}

function verifyCandidate(edition: NonNullable<ReturnType<BookSnapshot['exact']>>, base: string | null) {
  if (edition.effectiveAt || edition.parent_version_id !== base) throw conflict('Choose a saved candidate based on the governing edition.');
}

async function recordCandidate(transaction: PoolClient, row: ProposalRow, actor: Principal, grant?: GrantAuthority) {
  await transaction.query(`INSERT INTO proposal_candidates (proposal_id, document_id, version_id, rationale, revision, actor_id, sponsor_id, grant_id)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [row.id, row.document_id, row.candidate_version_id, row.rationale, row.revision,
    actor.id, grant?.sponsorId ?? null, grant?.id ?? null]);
}

async function openCandidateDiscussion(publishing: Pick<PublishingDataAccess, 'versions'>, transaction: PoolClient, row: ProposalRow) {
  await transaction.query(`UPDATE proposal_candidates SET discussion_opened_at = COALESCE(discussion_opened_at, now())
    WHERE proposal_id = $1 AND version_id = $2`, [row.id, row.candidate_version_id]);
  await shareEditionForGovernance(publishing, transaction, row.document_id, row.candidate_version_id, true);
}

export async function createProposal(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions' | 'sponsoredGrants'>, pool: Pool, actor: Principal, input: NewProposal, key: string) {
  const title = required(input.title, 'Enter a proposal title.');
  const rationale = required(input.rationale, 'Explain why the proposal is needed.');
  const { reuseCandidateProposal, ...candidate } = input;
  const reuse = reuseCandidateProposal === true;
  const exactResult = (row: ProposalRow) => ({
    ...projectProposal(row), reviewPath: proposalReviewPath(row.id, candidate.candidateVersionId),
  });
  return commitIntent<ReturnType<typeof projectProposal>>(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createProposal', targetId: input.documentId, idempotencyKey: key,
    normalizedInput: { ...candidate, title, rationale, ...(reuse && { reuseCandidateProposal: true }) },
  }, {
    async authorize(transaction) {
      const { snapshot, book } = await lockBook(publishing, transaction, actor, input.documentId);
      if (!canWriteProposal(actor, book, 'proposals:draft')) throw unavailableRecord();
      const { edition, grant } = candidateAuthority(snapshot, actor, book, input.candidateVersionId);
      if (reuse && !canHandOffDraft(actor, book, edition)) throw unavailableRecord();
      await requireActiveGrant(publishing, transaction, actor, grant);
    },
    async execute(transaction) {
      const { snapshot, book } = await lockBook(publishing, transaction, actor, input.documentId);
      const { edition, grant } = candidateAuthority(snapshot, actor, book, input.candidateVersionId);
      if (reuse) {
        const { proposal, linked } = await findCandidateProposal(transaction, actor, book, edition.id);
        if (proposal) return exactResult(proposal);
        if (linked || edition.participant_visible) throw unavailableRecord();
      }
      verifyBase(snapshot, book, input.baseVersionId);
      verifyCandidate(edition, input.baseVersionId);
      const id = `proposal_${randomUUID()}`;
      const { rows: [row] } = await transaction.query<ProposalRow>(`INSERT INTO proposals
        (id, workspace_id, document_id, base_version_id, candidate_version_id, title, rationale, created_by, sponsor_id, grant_id)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [id, actor.workspaceId, book.id, input.baseVersionId, input.candidateVersionId, title, rationale, actor.id, grant?.sponsorId ?? null, grant?.id ?? null]);
      await recordCandidate(transaction, row, actor, grant);
      const proposal = projectProposal(row);
      await appendWorkEvent(transaction, actor.workspaceId, actor.id, { event: 'proposal.candidate_saved', result: 'draft',
        target: { kind: 'proposal', id, versionId: row.candidate_version_id }, documentId: book.id, sponsorId: grant?.sponsorId,
        ...(grant ? { notice: { topic: 'proposal', title: proposal.title, path: proposal.reviewPath, recipientId: grant.sponsorId } } : {}) });
      return proposal;
    },
    ...(reuse && { async replay(transaction, result) {
      const { book } = await lockBook(publishing, transaction, actor, input.documentId);
      const row = await proposalById(transaction, actor.workspaceId, result.id);
      if (!canReadProposal(actor, book, row)) throw unavailableRecord();
      return exactResult(row);
    } }),
  });
}

async function lockProposal(publishing: Pick<PublishingDataAccess, 'versions'>, transaction: PoolClient, actor: Principal, id: string) {
  const existing = await proposalById(transaction, actor.workspaceId, id);
  const { snapshot, book } = await lockBook(publishing, transaction, actor, existing.document_id);
  const row = await proposalById(transaction, actor.workspaceId, id, true);
  return { snapshot, book, row };
}

export async function replaceCandidate(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions' | 'sponsoredGrants'>, pool: Pool, actor: Principal, id: string, input: NewCandidate, key: string) {
  const rationale = required(input.rationale, 'Explain why the candidate is being replaced.');
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'replaceProposalCandidate', targetId: id, idempotencyKey: key,
    normalizedInput: { ...input, rationale },
  }, {
    async authorize(transaction) {
      const { book, row } = await lockProposal(publishing, transaction, actor, id);
      if (!isProposalAuthor(actor, row, book) || !canWriteProposal(actor, book, 'proposals:draft')) throw unavailableRecord();
      await requireActiveGrant(publishing, transaction, actor, selectRecordAuthority(actor, 'proposals:draft', book.id, book.team_id, book.visibility, row.sponsor_id));
    },
    async execute(transaction) {
      const { snapshot, book, row } = await lockProposal(publishing, transaction, actor, id);
      if (row.state !== 'draft' && (actor.kind !== 'human' || row.state !== 'deliberation')) throw conflict('The current stage does not allow candidate replacement.');
      if (row.ballot_id || row.candidate_version_id !== input.expectedCandidateVersionId) throw conflict('Reopen the proposal and review its active candidate.');
      const base = input.baseVersionId === undefined ? row.base_version_id : input.baseVersionId;
      verifyBase(snapshot, book, base);
      const { edition, grant } = candidateAuthority(snapshot, actor, book, input.candidateVersionId, row.sponsor_id);
      verifyCandidate(edition, base);
      const { rowCount } = await transaction.query('SELECT 1 FROM proposal_candidates WHERE proposal_id = $1 AND version_id = $2', [id, input.candidateVersionId]);
      if (rowCount) throw conflict('Choose a new saved candidate for this proposal.');
      const { rows: [updated] } = await transaction.query<ProposalRow>(`UPDATE proposals SET candidate_version_id = $2,
        rationale = $3, base_version_id = $4, revision = revision + 1 WHERE id = $1 RETURNING *`, [id, input.candidateVersionId, rationale, base]);
      await recordCandidate(transaction, updated, actor, grant);
      if (updated.state === 'deliberation') await openCandidateDiscussion(publishing, transaction, updated);
      const proposal = projectProposal(updated);
      await appendWorkEvent(transaction, actor.workspaceId, actor.id, { event: 'proposal.candidate_replaced', result: proposal.state,
        target: { kind: 'proposal', id, versionId: proposal.candidateVersionId }, documentId: book.id, sponsorId: grant?.sponsorId,
        ...(grant ? { notice: { topic: 'proposal', title: proposal.title, path: proposal.reviewPath, recipientId: grant.sponsorId } } : {}) });
      return proposal;
    },
  });
}

export async function reviewProposal(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions' | 'sponsoredGrants'>, pool: Pool, actor: Principal, id: string, change: Review, key: string) {
  const submit = change.operation === 'sendProposalForReview';
  const notes = change.operation === 'requestProposalChanges' ? required(change.input.notes, 'Enter the changes the author needs to make.') : null;
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: change.operation, targetId: id, idempotencyKey: key,
    normalizedInput: { ...change.input, notes },
  }, {
    async authorize(transaction) {
      const { row, book } = await lockProposal(publishing, transaction, actor, id);
      if (actor.kind !== 'human' || !canReadProposal(actor, book, row)
        || !canWriteProposal(actor, book, submit ? 'proposals:submit' : 'proposals:review')
        || (submit && !isProposalAuthor(actor, row, book))) throw unavailableRecord();
    },
    async execute(transaction) {
      const { snapshot, book, row } = await lockProposal(publishing, transaction, actor, id);
      if (row.candidate_version_id !== change.input.candidateVersionId || row.revision !== change.input.expectedRevision)
        throw conflict('Reopen the proposal to review the current candidate.');
      if (row.state !== (submit ? 'draft' : 'in_review')) throw conflict('The current proposal stage does not allow this transition.');
      verifyBase(snapshot, book, row.base_version_id);
      if (notes) await transaction.query(`INSERT INTO proposal_review_notes (id, proposal_id, candidate_version_id, author_id, notes)
        VALUES ($1,$2,$3,$4,$5)`, [`note_${randomUUID()}`, id, row.candidate_version_id, actor.id, notes]);
      const state = submit ? 'in_review' : notes ? 'draft' : 'deliberation';
      if (state === 'deliberation') await openCandidateDiscussion(publishing, transaction, row);
      if (submit) await shareEditionForGovernance(publishing, transaction, book.id, row.candidate_version_id, false);
      const { rows: [updated] } = await transaction.query<ProposalRow>('UPDATE proposals SET state = $2, revision = revision + 1 WHERE id = $1 RETURNING *', [id, state]);
      const proposal = projectProposal(updated);
      await appendWorkEvent(transaction, actor.workspaceId, actor.id, { event: 'proposal.review_stage_changed', result: state,
        target: { kind: 'proposal', id, versionId: proposal.candidateVersionId }, documentId: book.id,
        notice: { topic: 'proposal', title: proposal.title,
          path: state === 'deliberation' ? proposalDiscussionPath(id, proposal.candidateVersionId) : proposal.reviewPath,
          ...(submit ? { capability: 'proposals:review' } : notes ? { recipientId: row.sponsor_id ?? row.created_by } : { capability: 'proposals:read' }) } });
      return proposal;
    },
  });
}

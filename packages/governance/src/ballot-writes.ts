import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { conflict, invalid, requireReason } from '../../access/src/membership/records.ts';
import { designatedPolicyId } from '../../knowledge/src/cooperative-policy.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { ballotById, ballotState, projectBallot, type BallotRow } from './ballot-records.ts';
import { ballotPreparationContext, installationBallotMode } from './ballot-preparation.ts';
import { freezeBallot } from './ballot-snapshot.ts';
import { proposalById, readProposalContext, canWriteProposal } from './proposal-records.ts';
import { getVotingPolicy } from './voting-policy.ts';

type BallotInput = { candidateVersionId: string; policyVersionId: string; opensAt: string; closesAt: string; effectiveAtIfAdopted?: string | null };
type Cancellation = { candidateVersionId: string; reason: string };

export async function votingTime(db: Pick<PoolClient, 'query'>, at?: Date) {
  if (at) return at;
  const { rows: [{ now }] } = await db.query<{ now: Date }>('SELECT clock_timestamp() AS now');
  return now;
}

export async function lockVotingBooks(publishing: Pick<PublishingDataAccess, 'versions'>, transaction: PoolClient, workspaceId: string, documentId: string) {
  const policy = await designatedPolicyId(transaction, workspaceId);
  await publishing.versions.lockDocuments(transaction, [documentId, ...(policy ? [policy] : [])]);
}

export async function openBallot(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions'>, pool: Pool, actor: Principal, proposalId: string, input: BallotInput, key: string, at?: Date) {
  const requestedOpen = new Date(input.opensAt);
  const closesAt = new Date(input.closesAt);
  const effectiveAt = input.effectiveAtIfAdopted ? new Date(input.effectiveAtIfAdopted) : null;
  if (![requestedOpen, closesAt, ...(effectiveAt ? [effectiveAt] : [])].every((value) => Number.isFinite(value.getTime()))) {
    throw invalid('Enter valid ballot dates.');
  }
  const normalizedInput = { ...input, opensAt: requestedOpen.toISOString(), closesAt: closesAt.toISOString(),
    effectiveAtIfAdopted: effectiveAt?.toISOString() ?? null };
  return commitIntent<ReturnType<typeof projectBallot>>(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'openBallot', targetId: proposalId, idempotencyKey: key, normalizedInput,
  }, {
    async authorize(transaction) {
      const { book } = await readProposalContext(publishing, transaction, actor, proposalId);
      if (actor.kind !== 'human' || !canWriteProposal(actor, book, 'ballots:manage')) throw unavailableRecord();
    },
    async execute(transaction) {
      const source = await proposalById(transaction, actor.workspaceId, proposalId);
      await lockVotingBooks(publishing, transaction, actor.workspaceId, source.document_id);
      await proposalById(transaction, actor.workspaceId, proposalId, true);
      const now = await votingTime(transaction, at);
      const { row, policy, amendmentRule } = await ballotPreparationContext(publishing, transaction, actor, proposalId, input.candidateVersionId, now);
      if (input.policyVersionId !== policy.id) {
        throw new OperationProblem(409, 'version_conflict', 'The voting policy changed. Review it and confirm the ballot again.', { currentVersionId: policy.id });
      }
      const opensAt = requestedOpen < now ? now : requestedOpen;
      if (closesAt <= opensAt || (effectiveAt && effectiveAt < closesAt)) throw invalid('The close must follow the opening. An effective date must be at or after the close.');
      if ((policy.rules.effectiveTiming === 'scheduled_in_ballot') !== Boolean(effectiveAt)) {
        throw invalid(policy.rules.effectiveTiming === 'scheduled_in_ballot'
          ? 'The voting policy requires an effective date on the ballot.' : 'This rule makes an adopted edition effective on finalization.');
      }
      const pending = await publishing.versions.hasFutureEffectiveEdition(transaction, row.document_id, now);
      if (pending) throw conflict('An adopted successor is waiting to take effect.');
      const { rowCount: active } = await transaction.query('SELECT 1 FROM ballots WHERE document_id = $1 AND terminal_state IS NULL', [row.document_id]);
      if (active) throw conflict('This document already has a scheduled or unfinalized ballot.');
      const { rows: [ballot] } = await transaction.query<BallotRow>(`INSERT INTO ballots
        (id, document_id, proposal_id, candidate_version_id, policy_version_id, opens_at, closes_at, effective_at_if_adopted, mode, created_at, created_by, uses_bylaw_amendment)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        ON CONFLICT (document_id) WHERE terminal_state IS NULL DO NOTHING RETURNING *`,
      [`ballot_${randomUUID()}`, row.document_id, row.id, input.candidateVersionId, policy.id, opensAt, closesAt, effectiveAt,
        await installationBallotMode(transaction, actor.workspaceId), now, actor.id, Boolean(amendmentRule)]);
      if (!ballot) throw conflict('This document already has a scheduled or unfinalized ballot.');
      await transaction.query(`UPDATE proposals SET state = 'voting', ballot_id = $2, revision = revision + 1 WHERE id = $1`, [proposalId, ballot.id]);
      await freezeBallot(publishing, transaction, ballot, actor.workspaceId, policy.rules, now);
      const result = projectBallot(ballot, now);
      await appendWorkEvent(transaction, actor.workspaceId, actor.id, { event: 'ballot.created', result: result.state, documentId: row.document_id,
        target: { kind: 'ballot', id: ballot.id, versionId: ballot.candidate_version_id },
        notice: { topic: 'ballot', title: row.title, path: result.path, capability: 'ballots:read' } });
      return result;
    },
  });
}

export async function cancelBallot(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions'>, pool: Pool, actor: Principal, id: string, input: Cancellation, key: string, at?: Date) {
  const reason = requireReason(input.reason);
  return commitIntent<ReturnType<typeof projectBallot>>(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'cancelBallot', targetId: id, idempotencyKey: key,
    normalizedInput: { ...input, reason },
  }, {
    async authorize(transaction) { await ballotById(publishing, transaction, actor, id, 'ballots:manage', new Date()); },
    async execute(transaction) {
      const { row } = await ballotById(publishing, transaction, actor, id, 'ballots:manage', at ?? new Date(), true);
      const now = await votingTime(transaction, at);
      const state = ballotState(row, now);
      if (row.candidate_version_id !== input.candidateVersionId || !['scheduled', 'open'].includes(state)) {
        throw conflict('Review the current ballot state and the pinned candidate before cancelling.');
      }
      if (state === 'open') {
        const policy = await getVotingPolicy(publishing, transaction, actor, row.policy_version_id, now);
        await freezeBallot(publishing, transaction, row, actor.workspaceId, policy.rules, now);
      }
      const { rows: [cancelled] } = await transaction.query<BallotRow>(`UPDATE ballots SET terminal_state = 'cancelled',
        cancelled_at = $2, cancelled_by = $3, cancel_reason = $4 WHERE id = $1 RETURNING *`, [id, now, actor.id, reason]);
      await transaction.query(`UPDATE proposals SET state = 'deliberation', ballot_id = NULL, revision = revision + 1
        WHERE id = $1 AND ballot_id = $2`, [row.proposal_id, id]);
      const result = projectBallot(cancelled, now);
      await appendWorkEvent(transaction, actor.workspaceId, actor.id, { event: 'ballot.cancelled', result: 'cancelled', documentId: row.document_id,
        target: { kind: 'ballot', id: row.id, versionId: row.candidate_version_id },
        notice: { topic: 'ballot', title: 'Ballot cancelled', path: result.path, capability: 'ballots:read' } });
      return result;
    },
  });
}

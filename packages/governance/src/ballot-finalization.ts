import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { recordEffectiveEvidence } from '../../knowledge/src/edition-evidence.ts';
import { type DocumentVersions } from '@fractalsynapse/treeseed/documents';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { conflict, invalid, requireReason } from '../../access/src/membership/records.ts';
import { lockChamberRegistry, requireRegisteredVotingChambers } from '../../access/src/membership/chamber-registry.ts';
import { designatedPolicyId } from '../../knowledge/src/cooperative-policy.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { authoredParent } from '../../knowledge/src/projection.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';
import { ballotTally } from './ballot-detail.ts';
import { ballotById, ballotState } from './ballot-records.ts';
import { freezeBallot } from './ballot-snapshot.ts';
import { lockVotingBooks, votingTime } from './ballot-writes.ts';
import { getDecision } from './decision-records.ts';
import { proposalById, type ProposalRow } from './proposal-records.ts';
import { getVotingPolicy } from './voting-policy.ts';
import { votingChamberKeys } from './voting-rules.ts';
import { preserveInitialCaretaker } from './bylaw-caretaker.ts';
import { needsApprovalEvidence, pinnedBallotRules } from './amendment-electorate.ts';

type Input = { candidateVersionId: string; policyVersionId: string;
  bylawApprovalEvidence?: { reference: string; confirmRequiredApprovals: true } };

async function verifyAdoption(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: PoolClient, actor: Principal, proposal: ProposalRow, decidedAt: Date, effectiveAt: Date) {
  const books = await readBooks(publishing, db, actor, decidedAt);
  const current = books.effective(proposal.document_id);
  if ((current?.id ?? null) !== proposal.base_version_id) {
    throw new OperationProblem(409, 'version_conflict', 'The governing edition changed before finalization.', current ? { currentVersionId: current.id } : undefined);
  }
  const candidate = books.exact(proposal.document_id, proposal.candidate_version_id)!;
  if (candidate.content.votingRules && proposal.document_id === await designatedPolicyId(db, actor.workspaceId)) {
    await lockChamberRegistry(db, actor.workspaceId);
    await requireRegisteredVotingChambers(db, actor.workspaceId, votingChamberKeys(candidate.content.votingRules));
    await preserveInitialCaretaker(publishing, db, actor.workspaceId, candidate.content.votingRules.bylawAmendment, decidedAt);
  }
  const parent = authoredParent(candidate);
  if (parent) {
    const selected = parent.versionId ? books.exact(parent.id, parent.versionId) : undefined;
    if (!selected?.effectiveAt || selected.effectiveAt > effectiveAt) {
      throw conflict('The pinned parent must be adopted and take effect by the child’s effective date.');
    }
  }
}

export async function finalizeBallot(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions'>,
  pool: Pool, actor: Principal, id: string, input: Input, key: string, at?: Date,
  versions: DocumentVersions = publishing.versions,
) {
  const evidence = input.bylawApprovalEvidence && { ...input.bylawApprovalEvidence, reference: requireReason(input.bylawApprovalEvidence.reference) };
  return commitIntent<Awaited<ReturnType<typeof getDecision>>>(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'finalizeBallot', targetId: id, idempotencyKey: key,
    normalizedInput: { ...input, ...(evidence && { bylawApprovalEvidence: evidence }) },
  }, {
    async authorize(transaction, replay) {
      await ballotById(publishing, transaction, actor, id, 'ballots:finalize', at ?? new Date());
      if (replay) await getDecision(publishing, transaction, actor, replay.id);
    },
    async execute(transaction) {
      const { row } = await ballotById(publishing, transaction, actor, id, 'ballots:finalize', at ?? new Date(), true);
      await lockVotingBooks(publishing, transaction, actor.workspaceId, row.document_id);
      const proposal = await proposalById(transaction, actor.workspaceId, row.proposal_id, true);
      const now = await votingTime(transaction, at);
      if (ballotState(row, now) !== 'closed' || proposal.ballot_id !== id || proposal.candidate_version_id !== row.candidate_version_id
        || row.candidate_version_id !== input.candidateVersionId || row.policy_version_id !== input.policyVersionId) {
        throw conflict('Review the closed ballot and its pinned candidate and policy before finalizing.');
      }
      const { rules } = await getVotingPolicy(publishing, transaction, actor, row.policy_version_id, now);
      const frozen = await freezeBallot(publishing, transaction, row, actor.workspaceId, rules, now);
      const tally = await ballotTally(transaction, id, pinnedBallotRules(frozen, rules), frozen.chamber_labels);
      const required = needsApprovalEvidence(frozen, tally.outcome);
      if (required && !evidence?.confirmRequiredApprovals) {
        throw invalid('Confirm the required separate member approvals and enter their record reference.');
      }
      if (!required && evidence) throw invalid('Separate approval evidence applies only to a passing binding bylaw amendment.');
      const approval = evidence ? { reference: evidence.reference, confirmedAt: now.toISOString(), confirmedBy: actor.id } : null;
      const adopted = tally.outcome === 'adopted' && row.mode === 'binding';
      const effectiveAt = adopted ? new Date(Math.max(now.getTime(), row.effective_at_if_adopted?.getTime() ?? 0)) : null;
      if (effectiveAt) await verifyAdoption(publishing, transaction, actor, proposal, now, effectiveAt);
      const decisionId = `decision_${randomUUID()}`;
      await transaction.query(`INSERT INTO governance_decisions
        (id, ballot_id, outcome, class_tallies, decided_at, decided_by, effective_at, adopted_version_id, bylaw_approval_evidence)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [decisionId, id, tally.outcome, JSON.stringify(tally.classTallies), now, actor.id, effectiveAt, adopted ? row.candidate_version_id : null, approval]);
      if (effectiveAt) {
        await versions.recordEffectiveEdition(transaction,
          { documentId: row.document_id, versionId: row.candidate_version_id, effectiveAt });
        await recordEffectiveEvidence(transaction, row.candidate_version_id, { decisionId });
      }
      await transaction.query("UPDATE ballots SET terminal_state = 'finalized', decision_id = $2 WHERE id = $1", [id, decisionId]);
      await transaction.query("UPDATE proposals SET state = 'decided', decision_id = $2, revision = revision + 1 WHERE id = $1", [proposal.id, decisionId]);
      return getDecision(publishing, transaction, actor, decisionId, now);
    },
    workEvent: (decision) => ({ event: 'ballot.finalized', result: decision.outcome, documentId: decision.documentId,
      target: { kind: 'decision', id: decision.id, versionId: decision.candidateVersionId },
      notice: { topic: 'decision', title: 'Ballot decision recorded', path: decision.path, capability: 'decisions:read' } }),
  });
}

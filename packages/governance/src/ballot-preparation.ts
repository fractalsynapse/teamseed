import type { Principal } from '../../access/src/principal.ts';
import { chamberLabelsAt, withChamberLabels } from '../../access/src/membership/chamber-labels.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { readFoundingState } from '../../runtime/src/installation.ts';
import { canWriteProposal, readProposalContext, type Executor } from './proposal-records.ts';
import { eligibleSeats, projectElectorate } from './electorate.ts';
import { effectiveVotingPolicy } from './voting-policy.ts';

export async function ballotPreparationContext(db: Executor, actor: Principal, proposalId: string, candidateVersionId: string, now: Date) {
  const { row, snapshot, book } = await readProposalContext(db, actor, proposalId, now);
  if (actor.kind !== 'human' || !canWriteProposal(actor, book, 'ballots:manage')) throw unavailableRecord();
  if (row.candidate_version_id !== candidateVersionId) {
    throw new OperationProblem(409, 'version_conflict', 'The proposal candidate has changed.', { currentVersionId: row.candidate_version_id });
  }
  if (row.state !== 'deliberation') throw new OperationProblem(409, 'transition_conflict', 'The proposal must be in deliberation to prepare a ballot.');
  const base = snapshot.effective(book.id);
  if ((base?.id ?? null) !== row.base_version_id) {
    throw new OperationProblem(409, 'version_conflict', 'The governing base has changed.', base ? { currentVersionId: base.id } : undefined);
  }
  const policy = await effectiveVotingPolicy(db, actor, now);
  if (!policy) throw new OperationProblem(409, 'transition_conflict', 'The cooperative needs a voting policy in force before preparing a ballot.');
  return { row, policy };
}

export async function previewBallot(db: Executor, actor: Principal, proposalId: string, candidateVersionId: string, now = new Date()) {
  const { row, policy } = await ballotPreparationContext(db, actor, proposalId, candidateVersionId, now);
  const [seats, labels] = await Promise.all([eligibleSeats(db, actor.workspaceId, policy.rules, now),
    chamberLabelsAt(db, actor.workspaceId, policy.rules.chambers.map(rule => rule.class), now)]);
  const electorate = projectElectorate(seats, policy.rules, now, 'projected');
  return { proposalId, candidateVersionId, baseVersionId: row.base_version_id, policy, mode: await installationBallotMode(db, actor.workspaceId),
    electorate: { ...electorate, classes: withChamberLabels(electorate.classes, labels) } };
}

export async function installationBallotMode(db: Executor, workspaceId: string) {
  return await readFoundingState(db, workspaceId) === 'completed' ? 'binding' : 'sandbox';
}

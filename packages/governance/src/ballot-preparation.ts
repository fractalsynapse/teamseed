import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Principal } from '../../access/src/principal.ts';
import { chamberLabelsAt, withChamberLabels } from '../../access/src/membership/chamber-labels.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { readFoundingState } from '../../runtime/src/installation.ts';
import { canWriteProposal, readProposalContext, type Executor } from './proposal-records.ts';
import { eligibleSeats, projectElectorate } from './electorate.ts';
import { assessAmendment } from './bylaw-caretaker.ts';
import { amendmentSeats } from './amendment-electorate.ts';
import { effectiveVotingPolicy } from './voting-policy.ts';

export async function ballotPreparationContext(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, proposalId: string, candidateVersionId: string, now: Date) {
  const { row, snapshot, book } = await readProposalContext(publishing, db, actor, proposalId, now);
  if (actor.kind !== 'human' || !canWriteProposal(actor, book, 'ballots:manage')) throw unavailableRecord();
  if (row.candidate_version_id !== candidateVersionId) {
    throw new OperationProblem(409, 'version_conflict', 'The proposal candidate has changed.', { currentVersionId: row.candidate_version_id });
  }
  if (row.state !== 'deliberation') throw new OperationProblem(409, 'transition_conflict', 'The proposal must be in deliberation to prepare a ballot.');
  const base = snapshot.effective(book.id);
  if ((base?.id ?? null) !== row.base_version_id) {
    throw new OperationProblem(409, 'version_conflict', 'The governing base has changed.', base ? { currentVersionId: base.id } : undefined);
  }
  const policy = await effectiveVotingPolicy(publishing, db, actor, now);
  if (!policy) throw new OperationProblem(409, 'transition_conflict', 'The cooperative needs a voting policy in force before preparing a ballot.');
  const amendmentRule = book.document_type === 'bylaw' && base ? policy.rules.bylawAmendment : undefined;
  return { row, policy, amendmentRule };
}

export async function previewBallot(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, proposalId: string, candidateVersionId: string, now = new Date()) {
  const { row, policy, amendmentRule } = await ballotPreparationContext(publishing, db, actor, proposalId, candidateVersionId, now);
  const [electorate, amendmentConsent] = await Promise.all([
    projectedElectorate(db, actor.workspaceId, policy.rules, now, amendmentRule),
    amendmentRule ? assessAmendment(publishing, db, actor.workspaceId, amendmentRule, now, 'projected') : undefined,
  ]);
  return { proposalId, candidateVersionId, baseVersionId: row.base_version_id, policy, mode: await installationBallotMode(db, actor.workspaceId),
    electorate, ...(amendmentConsent && { amendmentConsent }) };
}

export async function projectedElectorate(db: Executor, workspaceId: string, policy: Parameters<typeof eligibleSeats>[2],
  now: Date, amendment?: NonNullable<typeof policy.bylawAmendment>) {
  const chambers = amendment?.chambers ?? policy.chambers;
  const [seats, labels] = await Promise.all([
    amendment ? amendmentSeats(db, workspaceId, chambers, now) : eligibleSeats(db, workspaceId, policy, now),
    chamberLabelsAt(db, workspaceId, chambers.map(rule => rule.class), now),
  ]);
  const electorate = projectElectorate(seats, { ...policy, chambers }, now, 'projected');
  return { ...electorate, classes: withChamberLabels(electorate.classes, labels) };
}

export async function installationBallotMode(db: Executor, workspaceId: string) {
  return await readFoundingState(db, workspaceId) === 'completed' ? 'binding' : 'sandbox';
}

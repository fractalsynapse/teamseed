import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import type { ChamberClass } from '../../access/src/membership/records.ts';
import { withChamberLabels, type ChamberLabel } from '../../access/src/membership/chamber-labels.ts';
import type { VotingRules } from './voting-rules.ts';
import { projectEdition } from '../../knowledge/src/projection.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { ballotById, ballotState, projectBallot } from './ballot-records.ts';
import { freezeBallot, frozenSeats } from './ballot-snapshot.ts';
import { participationSlots, postOpeningRepresentations, type Choice } from './ballot-participation.ts';
import { projectElectorate } from './electorate.ts';
import { projectedElectorate } from './ballot-preparation.ts';
import { assessAmendment } from './bylaw-caretaker.ts';
import { needsApprovalEvidence, pinnedBallotRules } from './amendment-electorate.ts';
import { canWriteProposal, type Executor } from './proposal-records.ts';
import { getVotingPolicyWithEditionNumber } from './voting-policy.ts';
import { tallySelectedRules } from './amendment-evaluation.ts';
import { votingTime } from './ballot-writes.ts';

export async function ballotTally(db: Executor, id: string, rules: VotingRules, labels?: ChamberLabel[] | null) {
  const { rows } = await db.query<{ class: ChamberClass; eligible_slots: number; cast_slots: number; eligible_weight: string;
    approve: string; reject: string; abstain: string }>(`SELECT s.class, count(*)::int AS eligible_slots, count(v.id)::int AS cast_slots,
    sum(s.weight)::text AS eligible_weight, COALESCE(sum(s.weight) FILTER (WHERE v.choice = 'approve'), 0)::text AS approve,
    COALESCE(sum(s.weight) FILTER (WHERE v.choice = 'reject'), 0)::text AS reject,
    COALESCE(sum(s.weight) FILTER (WHERE v.choice = 'abstain'), 0)::text AS abstain
    FROM ballot_seats s LEFT JOIN ballot_votes v USING (ballot_id, membership_id) WHERE s.ballot_id = $1 GROUP BY s.class`, [id]);
  const byClass = new Map(rows.map((row) => [row.class, row]));
  const result = tallySelectedRules(rules, rules.chambers.map(({ class: chamber }) => {
    const row = byClass.get(chamber);
    return { class: chamber, eligibleSlots: row?.eligible_slots ?? 0, castSlots: row?.cast_slots ?? 0,
      eligibleWeight: row?.eligible_weight ?? '0', approve: row?.approve ?? '0', reject: row?.reject ?? '0', abstain: row?.abstain ?? '0' };
  }));
  return { ...result, classTallies: withChamberLabels(result.classTallies, labels) };
}

export async function getBallot(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, pool: Pool, actor: Principal, id: string, at?: Date) {
  return inTransaction(pool, async (transaction) => {
    const { row, snapshot, book, candidate } = await ballotById(publishing, transaction, actor, id, 'ballots:read', at ?? new Date(), true);
    const now = await votingTime(transaction, at);
    const { policy, policyEditionNumber } = await getVotingPolicyWithEditionNumber(publishing, transaction, actor, row.policy_version_id, now);
    const ballot = projectBallot(row, now);
    const current = ballot.state === 'cancelled' ? row : await freezeBallot(publishing, transaction, row, actor.workspaceId, policy.rules, now);
    const rules = pinnedBallotRules(current, policy.rules);
    const slots = await participationSlots(transaction, current, actor, rules, now);
    const postOpening = await postOpeningRepresentations(transaction, current, actor, rules, now);
    const choices: Choice[] = ballot.state === 'open' && slots.some((slot) => slot.state === 'eligible')
      ? ['approve', 'reject', ...(policy.rules.allowAbstention ? ['abstain' as const] : [])] : [];
    const canManage = canWriteProposal(actor, book, 'ballots:manage');
    const branch = row.uses_bylaw_amendment ? policy.rules.bylawAmendment : undefined;
    const amendmentConsent = current.amendment_consent ?? (branch && ballot.state === 'scheduled'
      ? await assessAmendment(publishing, transaction, actor.workspaceId, branch, now, 'projected') : undefined);
    const frozen = canManage && current.snapshot_recorded_at
      ? projectElectorate(await frozenSeats(transaction, id), rules, row.opens_at, 'frozen') : undefined;
    const electorate = frozen ? { ...frozen, classes: withChamberLabels(frozen.classes, current.chamber_labels) }
      : canManage && ballot.state === 'scheduled' ? await projectedElectorate(transaction, actor.workspaceId, policy.rules, now, branch) : undefined;
    const tally = ballotState(current, now) === 'closed' && canWriteProposal(actor, book, 'ballots:finalize')
      ? await ballotTally(transaction, id, rules, current.chamber_labels) : undefined;
    const finalizationPreview = tally && { ...tally,
      ...(needsApprovalEvidence(current, tally.outcome) && { bylawApprovalEvidenceRequired: true as const }) };
    return { ballot, candidate: projectEdition(snapshot, book, candidate), policy, policyEditionNumber, slots, choices,
      ...(postOpening && { postOpeningRepresentations: postOpening }),
      ...(electorate && { electorate }),
      ...(amendmentConsent && { amendmentConsent }),
      ...(finalizationPreview ? { finalizationPreview } : {}) };
  });
}

import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import type { ChamberClass } from '../../access/src/membership/records.ts';
import { chamberLabelsAt, withChamberLabels, type ChamberLabel } from '../../access/src/membership/chamber-labels.ts';
import type { VotingRules } from '../../contracts/src/voting-rules.ts';
import { projectEdition } from '../../knowledge/src/projection.ts';
import { inTransaction } from '../../runtime/src/postgres.ts';
import { ballotById, ballotState, projectBallot } from './ballot-records.ts';
import { freezeBallot, frozenSeats } from './ballot-snapshot.ts';
import { participationSlots, postOpeningRepresentations, type Choice } from './ballot-participation.ts';
import { eligibleSeats, projectElectorate } from './electorate.ts';
import { canWriteProposal, type Executor } from './proposal-records.ts';
import { getVotingPolicyWithEditionNumber } from './voting-policy.ts';
import { tallyElectorate } from './voting-tally.ts';
import { votingTime } from './ballot-writes.ts';

export async function ballotTally(db: Executor, id: string, rules: VotingRules, labels?: ChamberLabel[] | null) {
  const { rows } = await db.query<{ class: ChamberClass; eligible_slots: number; cast_slots: number; eligible_weight: string;
    approve: string; reject: string; abstain: string }>(`SELECT s.class, count(*)::int AS eligible_slots, count(v.id)::int AS cast_slots,
    sum(s.weight)::text AS eligible_weight, COALESCE(sum(s.weight) FILTER (WHERE v.choice = 'approve'), 0)::text AS approve,
    COALESCE(sum(s.weight) FILTER (WHERE v.choice = 'reject'), 0)::text AS reject,
    COALESCE(sum(s.weight) FILTER (WHERE v.choice = 'abstain'), 0)::text AS abstain
    FROM ballot_seats s LEFT JOIN ballot_votes v USING (ballot_id, membership_id) WHERE s.ballot_id = $1 GROUP BY s.class`, [id]);
  const byClass = new Map(rows.map((row) => [row.class, row]));
  const result = tallyElectorate(rules, rules.chambers.map(({ class: chamber }) => {
    const row = byClass.get(chamber);
    return { class: chamber, eligibleSlots: row?.eligible_slots ?? 0, castSlots: row?.cast_slots ?? 0,
      eligibleWeight: row?.eligible_weight ?? '0', approve: row?.approve ?? '0', reject: row?.reject ?? '0', abstain: row?.abstain ?? '0' };
  }));
  return { ...result, classTallies: withChamberLabels(result.classTallies, labels) };
}

export async function getBallot(pool: Pool, actor: Principal, id: string, at?: Date) {
  return inTransaction(pool, async (transaction) => {
    const { row, snapshot, book, candidate } = await ballotById(transaction, actor, id, 'ballots:read', at ?? new Date(), true);
    const now = await votingTime(transaction, at);
    const { policy, policyEditionNumber } = await getVotingPolicyWithEditionNumber(transaction, actor, row.policy_version_id, now);
    const ballot = projectBallot(row, now);
    const current = ballot.state === 'cancelled' ? row : await freezeBallot(transaction, row, actor.workspaceId, policy.rules, now);
    const slots = await participationSlots(transaction, current, actor, policy.rules, now);
    const postOpening = await postOpeningRepresentations(transaction, current, actor, policy.rules, now);
    const choices: Choice[] = ballot.state === 'open' && slots.some((slot) => slot.state === 'eligible')
      ? ['approve', 'reject', ...(policy.rules.allowAbstention ? ['abstain' as const] : [])] : [];
    const canManage = canWriteProposal(actor, book, 'ballots:manage');
    const electorate = canManage && current.snapshot_recorded_at ? projectElectorate(await frozenSeats(transaction, id), policy.rules, row.opens_at, 'frozen')
      : canManage && ballot.state === 'scheduled' ? projectElectorate(await eligibleSeats(transaction, actor.workspaceId, policy.rules, now), policy.rules, now, 'projected') : undefined;
    const labels = electorate?.status === 'projected'
      ? await chamberLabelsAt(transaction, actor.workspaceId, policy.rules.chambers.map(rule => rule.class), now) : current.chamber_labels;
    const finalizationPreview = ballotState(current, now) === 'closed' && canWriteProposal(actor, book, 'ballots:finalize')
      ? await ballotTally(transaction, id, policy.rules, labels) : undefined;
    return { ballot, candidate: projectEdition(snapshot, book, candidate), policy, policyEditionNumber, slots, choices,
      ...(postOpening && { postOpeningRepresentations: postOpening }),
      ...(electorate ? { electorate: { ...electorate, classes: withChamberLabels(electorate.classes, labels) } } : {}),
      ...(finalizationPreview ? { finalizationPreview } : {}) };
  });
}

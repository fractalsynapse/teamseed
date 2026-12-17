import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { conflict, invalid, type ChamberClass } from '../../access/src/membership/records.ts';
import { labelByClass } from '../../access/src/membership/chamber-labels.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { weightText, weightUnits, type VotingRules } from './voting-rules.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { ballotById, ballotState, type BallotRow } from './ballot-records.ts';
import { freezeBallot } from './ballot-snapshot.ts';
import { votingTime } from './ballot-writes.ts';
import type { Executor } from './proposal-records.ts';
import { getVotingPolicy } from './voting-policy.ts';
import { eligibleSeats } from './electorate.ts';
import { pinnedBallotRules } from './amendment-electorate.ts';

export type Choice = 'approve' | 'reject' | 'abstain';
type Cast = { candidateVersionId: string; participationId: string; choice: Choice };
type Receipt = { id: string; ballot_id: string; participation_id: string; received_at: Date };
type Slot = { id: string; membership_id: string; class: ChamberClass; represented_name: string | null; weight: string;
  entitled: boolean; own_receipt: string | null; seat_cast: boolean; shared_cast: boolean };

function receipt(row: BallotRow, vote: Receipt, chamberClass: string) {
  const chamberName = labelByClass(row.chamber_labels, chamberClass);
  return { id: vote.id, ballotId: row.id, candidateVersionId: row.candidate_version_id, participationId: vote.participation_id,
    class: chamberClass, ...(chamberName && { chamberName }), receivedAt: vote.received_at.toISOString(),
    path: sitePath('vote-receipt', { ballotId: row.id, receiptId: vote.id }) };
}

function voteEntitlement(rules: VotingRules, chamber: ChamberClass) {
  return rules.multiClass === 'one_slot_total' ? 'all' : chamber;
}

async function actorSlots(db: Executor, id: string, actor: Principal, rules: VotingRules, at: Date) {
  const { rows } = await db.query<Slot>(`SELECT p.id, p.membership_id, s.class, s.represented_name, s.weight::text,
    seat_vote.id IS NOT NULL AS seat_cast, entitlement_vote.id IS NOT NULL AS shared_cast,
    CASE WHEN seat_vote.participant_id = p.participant_id THEN seat_vote.id ELSE NULL END AS own_receipt,
    m.state = 'active' AND m.effective_at <= $4 AND (m.organization_id IS NULL OR EXISTS (
      SELECT 1 FROM membership_representations r JOIN organization_affiliation_evidence v
        ON v.organization_id = r.organization_id AND v.participant_id = r.participant_id
      WHERE r.membership_id = m.id AND r.organization_id = m.organization_id AND r.participant_id = p.participant_id
        AND r.created_at <= $4 AND r.revoked_at IS NULL AND v.verified_source = m.source AND v.verified_at <= $4 AND v.revoked_at IS NULL
    )) AS entitled
    FROM ballot_participation p JOIN ballot_seats s USING (ballot_id, membership_id) JOIN memberships m ON m.id = p.membership_id
    LEFT JOIN ballot_votes seat_vote USING (ballot_id, membership_id)
    LEFT JOIN ballot_votes entitlement_vote ON entitlement_vote.ballot_id = p.ballot_id AND entitlement_vote.participant_id = p.participant_id
      AND entitlement_vote.entitlement = CASE WHEN $3 THEN 'all' ELSE s.class END
    WHERE p.ballot_id = $1 AND p.participant_id = $2 ORDER BY s.class, s.represented_name, p.id`,
  [id, actor.id, rules.multiClass === 'one_slot_total', at]);
  return rows;
}

export async function participationSlots(db: Executor, row: BallotRow, actor: Principal, rules: VotingRules, at: Date) {
  const state = ballotState(row, at);
  const slots = await actorSlots(db, row.id, actor, rules, at);
  return slots.map((slot) => {
    const chamberName = labelByClass(row.chamber_labels, slot.class);
    return {
    id: slot.id, class: slot.class, representedName: slot.represented_name, weight: weightText(weightUnits(slot.weight)),
    ...(chamberName && { chamberName }),
    receiptId: slot.own_receipt, state: slot.own_receipt ? 'accepted' as const
      : state === 'open' && slot.entitled && !slot.seat_cast && !slot.shared_cast ? 'eligible' as const : 'unavailable' as const,
    };
  });
}

export async function postOpeningRepresentations(db: Executor, row: BallotRow, actor: Principal, rules: VotingRules, at: Date) {
  // The frozen record proves this ballot opened. Its electorate was evaluated at opens_at,
  // which can precede the transaction that materialized the snapshot.
  if (!row.snapshot_recorded_at || actor.kind !== 'human') return undefined;
  const seats = await eligibleSeats(db, actor.workspaceId, rules, at);
  const held = seats.filter(({ representedName, participants }) => representedName && participants.includes(actor.id));
  if (!held.length) return [];
  const { rows } = await db.query<{ membership_id: string; name: string; class: ChamberClass; created_at: Date }>(`
    SELECT r.membership_id, org.name, m.class, r.created_at
    FROM membership_representations r
    JOIN organization_affiliation_evidence verified ON verified.participant_id = r.participant_id AND verified.organization_id = r.organization_id
    JOIN memberships m ON m.workspace_id = $6 AND m.id = r.membership_id AND m.organization_id = r.organization_id
    JOIN membership_organizations org ON org.id = m.organization_id
    WHERE r.participant_id = $2 AND r.membership_id = ANY($3::text[])
      AND r.created_at > $4 AND r.created_at <= $5 AND r.revoked_at IS NULL
      AND verified.verified_source = m.source AND verified.verified_at <= $5 AND verified.revoked_at IS NULL
      AND NOT EXISTS (SELECT 1 FROM ballot_participation frozen
        WHERE frozen.ballot_id = $1 AND frozen.participant_id = $2 AND frozen.membership_id = r.membership_id)
    ORDER BY m.class, org.name, m.id`, [row.id, actor.id, held.map(({ membershipId }) => membershipId), row.opens_at, at, actor.workspaceId]);
  return rows.map(item => {
    const chamberName = labelByClass(row.chamber_labels, item.class);
    return { membershipId: item.membership_id, organizationName: item.name, class: item.class, grantedAt: item.created_at.toISOString(),
      ...(chamberName && { chamberName }) };
  });
}

export async function getVoteReceipt(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, id: string, receiptId: string, at = new Date()) {
  const { row } = await ballotById(publishing, db, actor, id, 'ballots:cast', at);
  const { rows: [vote] } = await db.query<Receipt & { class: string }>(`SELECT v.id, v.ballot_id, v.participation_id, v.received_at, s.class
    FROM ballot_votes v JOIN ballot_seats s USING (ballot_id, membership_id)
    WHERE v.id = $1 AND v.ballot_id = $2 AND v.participant_id = $3`, [receiptId, id, actor.id]);
  if (!vote) throw unavailableRecord();
  return receipt(row, vote, vote.class);
}

export async function castVote(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions'>, pool: Pool, actor: Principal, id: string, input: Cast, key: string, at?: Date) {
  return commitIntent<ReturnType<typeof receipt>>(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'castVote',
    targetId: id, idempotencyKey: key, normalizedInput: input }, {
    async authorize(transaction) {
      await ballotById(publishing, transaction, actor, id, 'ballots:cast', at ?? new Date());
    },
    async execute(transaction) {
      const { row } = await ballotById(publishing, transaction, actor, id, 'ballots:cast', at ?? new Date(), true);
      const now = await votingTime(transaction, at);
      if (ballotState(row, now) !== 'open' || row.candidate_version_id !== input.candidateVersionId) {
        throw conflict('This ballot is closed, or the candidate does not match the ballot.');
      }
      const { rules: policyRules } = await getVotingPolicy(publishing, transaction, actor, row.policy_version_id, now);
      if (input.choice === 'abstain' && !policyRules.allowAbstention) throw invalid('This ballot does not offer abstention.');
      const frozen = await freezeBallot(publishing, transaction, row, actor.workspaceId, policyRules, now);
      const rules = pinnedBallotRules(frozen, policyRules);
      const { rows: [membership] } = await transaction.query<{ id: string }>(`SELECT m.id FROM memberships m
        JOIN ballot_participation p ON p.membership_id = m.id WHERE p.id = $1 AND p.ballot_id = $2 AND p.participant_id = $3
        FOR SHARE OF m`, [input.participationId, id, actor.id]);
      if (!membership) throw unavailableRecord();
      // Keep a concurrent revocation from crossing acceptance of this vote.
      await transaction.query(`SELECT r.id FROM membership_representations r JOIN verified_organization_roles v USING (organization_id, participant_id)
        WHERE r.membership_id = $1 AND r.participant_id = $2 AND r.revoked_at IS NULL AND v.revoked_at IS NULL FOR SHARE OF r, v`,
      [membership.id, actor.id]);
      const acceptedAt = await votingTime(transaction, at);
      if (ballotState(row, acceptedAt) !== 'open') throw conflict('The ballot closed before the vote could be accepted.');
      const slot = (await actorSlots(transaction, id, actor, rules, acceptedAt)).find(({ id: slotId }) => slotId === input.participationId);
      if (!slot || !slot.entitled) throw unavailableRecord();
      if (slot.seat_cast || slot.shared_cast) throw conflict('A vote has already been accepted for this voting entitlement.');
      const { rows: [vote] } = await transaction.query<Receipt>(`INSERT INTO ballot_votes
        (id, ballot_id, membership_id, participant_id, participation_id, entitlement, choice, received_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING id, ballot_id, participation_id, received_at`,
      [`receipt_${randomUUID()}`, id, slot.membership_id, actor.id, slot.id, voteEntitlement(rules, slot.class), input.choice, acceptedAt]);
      if (!vote) throw conflict('A vote has already been accepted for this voting entitlement.');
      return receipt(frozen, vote, slot.class);
    },
    replay: (transaction, prior) => getVoteReceipt(publishing, transaction, actor, id, prior.id, at),
  });
}

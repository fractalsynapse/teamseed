import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import type { ChamberClass } from '../../access/src/membership/records.ts';
import { chamberLabelsAt } from '../../access/src/membership/chamber-labels.ts';
import { lockChamberRegistry } from '../../access/src/membership/chamber-registry.ts';
import type { VotingRules } from '../../contracts/src/voting-rules.ts';
import { weightText, weightUnits } from '../../contracts/src/voting-rules.ts';
import { eligibleSeats, type EligibleSeat } from './electorate.ts';
import type { BallotRow } from './ballot-records.ts';
import type { Executor } from './proposal-records.ts';

export async function freezeBallot(transaction: PoolClient, row: BallotRow, workspaceId: string, rules: VotingRules, at: Date) {
  if (row.snapshot_recorded_at || row.opens_at > at) return row;
  await lockChamberRegistry(transaction, workspaceId);
  const labels = await chamberLabelsAt(transaction, workspaceId, rules.chambers.map(rule => rule.class), row.opens_at);
  const seats = await eligibleSeats(transaction, workspaceId, rules, row.opens_at);
  const participants = seats.flatMap(({ membershipId, participants: identities }) =>
    identities.map((participantId) => ({ id: `slot_${randomUUID()}`, membershipId, participantId })));
  await transaction.query(`INSERT INTO ballot_seats (ballot_id, membership_id, class, represented_name, weight)
    SELECT $1, id, class, name, weight FROM jsonb_to_recordset($2) AS records(id text, class text, name text, weight numeric)`,
  [row.id, JSON.stringify(seats.map((seat) => ({ id: seat.membershipId, class: seat.class, name: seat.representedName, weight: seat.weight })))]);
  await transaction.query(`INSERT INTO ballot_participation (id, ballot_id, membership_id, participant_id)
    SELECT id, $1, membership, participant FROM jsonb_to_recordset($2) AS records(id text, membership text, participant text)`,
  [row.id, JSON.stringify(participants.map((entry) => ({ id: entry.id, membership: entry.membershipId, participant: entry.participantId })))]);
  await transaction.query('UPDATE ballots SET snapshot_recorded_at = $2, chamber_labels = $3 WHERE id = $1', [row.id, at, JSON.stringify(labels)]);
  return { ...row, snapshot_recorded_at: at, chamber_labels: labels };
}

export async function frozenSeats(db: Executor, ballotId: string): Promise<EligibleSeat[]> {
  const { rows } = await db.query<{ membership_id: string; class: ChamberClass; represented_name: string | null; weight: string }>(
    'SELECT membership_id, class, represented_name, weight::text FROM ballot_seats WHERE ballot_id = $1', [ballotId]);
  return rows.map((seat) => ({ membershipId: seat.membership_id, class: seat.class, representedName: seat.represented_name,
    participants: [], weight: weightText(weightUnits(seat.weight)) }));
}

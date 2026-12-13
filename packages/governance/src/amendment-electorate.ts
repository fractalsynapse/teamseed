import { amendmentVotingRules, weightText, weightUnits, type BylawAmendmentRule, type VotingRules } from '../../contracts/src/voting-rules.ts';
import type { BallotRow } from './ballot-records.ts';
import type { EligibleSeat } from './electorate.ts';
import type { Executor } from './proposal-records.ts';

export async function amendmentSeats(db: Executor, workspaceId: string, chambers: BylawAmendmentRule['chambers'], at: Date): Promise<EligibleSeat[]> {
  const { rows } = await db.query<{ class: string; membership_id: string; organization_name: string | null; participants: string[]; weight: string }>(
    `SELECT rule.class, member.membership_id, member.organization_name, member.participants, member.weight::text
      FROM jsonb_to_recordset($3) AS rule(class text, "weightBy" text)
      CROSS JOIN LATERAL amendment_voting_members($1,$2,rule.class,rule."weightBy") member
      ORDER BY member.membership_id COLLATE "C"`, [workspaceId, at, JSON.stringify(chambers)]);
  return rows.map(row => ({ class: row.class, membershipId: row.membership_id, representedName: row.organization_name,
    participants: row.participants, weight: weightText(weightUnits(row.weight)) }));
}

export function pinnedBallotRules(row: Pick<BallotRow, 'amendment_consent'>, policy: VotingRules) {
  return row.amendment_consent ? amendmentVotingRules(policy, row.amendment_consent) : policy;
}

export function needsApprovalEvidence(row: Pick<BallotRow, 'mode' | 'amendment_consent'>, outcome: string) {
  return row.mode === 'binding' && Boolean(row.amendment_consent) && outcome === 'adopted';
}

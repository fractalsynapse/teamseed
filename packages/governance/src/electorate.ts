import type { ChamberClass } from '../../access/src/membership/records.ts';
import type { Executor } from './proposal-records.ts';
import { weightText, weightUnits, type VotingRules } from './voting-tally.ts';

type EligibleMember = { id: string; class: ChamberClass; organization_name: string | null; participants: string[]; capital_weight: string | null };
export type EligibleSeat = { membershipId: string; class: ChamberClass; representedName: string | null; participants: string[]; weight: string };

export async function eligibleSeats(db: Executor, workspaceId: string, rules: VotingRules, at: Date): Promise<EligibleSeat[]> {
  const { rows } = await db.query<EligibleMember>(`SELECT m.id, m.class, org.name AS organization_name,
    CASE WHEN m.organization_id IS NULL THEN ARRAY[m.participant_id] ELSE ARRAY(
      SELECT DISTINCT r.participant_id FROM membership_representations r JOIN organization_affiliation_evidence v
        ON v.organization_id = r.organization_id AND v.participant_id = r.participant_id
      WHERE r.membership_id = m.id AND r.organization_id = m.organization_id
        AND r.created_at <= $2 AND (r.revoked_at IS NULL OR r.revoked_at > $2)
        AND v.verified_source = m.source AND v.verified_at <= $2 AND (v.revoked_at IS NULL OR v.revoked_at > $2)
      ORDER BY r.participant_id) END AS participants,
    (SELECT weight::text FROM membership_capital_interests interest WHERE interest.membership_id = m.id
      AND interest.effective_at <= $2 ORDER BY interest.effective_at DESC LIMIT 1) AS capital_weight
    FROM memberships m LEFT JOIN membership_organizations org ON org.id = m.organization_id
    WHERE m.workspace_id = $1 AND m.effective_at <= $2 AND m.class = ANY($3::text[])
    AND (m.state = 'active' OR (m.state = 'revoked' AND m.updated_at > $2))
    ORDER BY m.id COLLATE "C"`, [workspaceId, at, rules.chambers.map(({ class: chamber }) => chamber)]);
  const byClass = new Map(rules.chambers.map((rule) => [rule.class, rule.weightBy]));
  return rows.flatMap((row) => {
    const weight = byClass.get(row.class) === 'eligible_member' ? '1' : row.capital_weight;
    return row.participants.length && weight && weightUnits(weight) > 0n ? [{ membershipId: row.id,
      class: row.class, representedName: row.organization_name, participants: row.participants, weight: weightText(weightUnits(weight)) }] : [];
  });
}

export function projectElectorate(seats: EligibleSeat[], rules: VotingRules, at: Date, status: 'projected' | 'frozen') {
  const classes = rules.chambers.map(({ class: chamber }) => {
    const members = seats.filter((seat) => seat.class === chamber);
    const weight = members.reduce((sum, seat) => sum + weightUnits(seat.weight), 0n);
    return { class: chamber, eligibleSlots: members.length, eligibleWeight: weightText(weight) };
  });
  return { status, asOf: at.toISOString(), classes };
}

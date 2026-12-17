import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { createHash } from 'node:crypto';
import { sitePath } from '../../../ui/src/site/routes.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import type { Principal } from '../principal.ts';
import { visibleAdmissionBylaw, type BylawCitation } from './admission-policy.ts';
import type { Executor } from './records.ts';

type OutcomeRow = {
  membership_id: string;
  revision: number;
  decision: 'admit' | 'decline' | 'revoke';
  recorded_at: Date;
  member_summary: string | null;
  chamber_name: string | null;
  admission_bylaw?: BylawCitation | null;
};

const readableOutcomes = `FROM membership_decisions d JOIN memberships m ON d.membership_id = m.id
  WHERE m.workspace_id = $1 AND m.source IN ('investor_admission', 'teamseed_invitation') AND (
    (m.organization_id IS NULL AND m.participant_id = $2) OR
    EXISTS (
      SELECT 1 FROM membership_representations r JOIN organization_affiliation_evidence v USING (organization_id, participant_id)
      WHERE r.membership_id = m.id AND r.participant_id = $2 AND r.revoked_at IS NULL AND v.revoked_at IS NULL
        AND v.verified_source = m.source
    )
  )`;

export function outcomeLink({ membership_id: membershipId, revision }: Pick<OutcomeRow, 'membership_id' | 'revision'>) {
  const outcomeId = `outcome_${createHash('sha256').update(JSON.stringify([membershipId, revision])).digest('hex')}`;
  return { membershipId, outcomeId, path: `${sitePath('membership-request')}?${new URLSearchParams({ membershipId, outcomeId })}` };
}

export async function latestMembershipOutcomes(db: Executor, actor: Principal) {
  const { rows } = await db.query<OutcomeRow>(`SELECT DISTINCT ON (d.membership_id) d.membership_id, d.revision
    ${readableOutcomes} ORDER BY d.membership_id, d.revision DESC`, [actor.workspaceId, actor.id]);
  return rows.map(outcomeLink);
}

export async function getMembershipOutcome(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, membershipId: string, outcomeId: string) {
  const { rows } = await db.query<OutcomeRow>(`SELECT d.membership_id, d.revision, d.decision, d.recorded_at, d.member_summary, d.chamber_name, d.admission_bylaw
    ${readableOutcomes} AND m.id = $3`, [actor.workspaceId, actor.id, membershipId]);
  const outcome = rows.find((row) => outcomeLink(row).outcomeId === outcomeId);
  if (!outcome) throw unavailableRecord();
  const admissionBylaw = await visibleAdmissionBylaw(publishing, db, actor, outcome.admission_bylaw ?? undefined, new Date());
  return { id: outcomeId, membershipId, ...(admissionBylaw && { admissionBylaw }), path: outcomeLink(outcome).path,
    decision: outcome.decision, recordedAt: outcome.recorded_at.toISOString(),
    ...(outcome.chamber_name && { chamberName: outcome.chamber_name }),
    ...(outcome.member_summary ? { memberSummary: outcome.member_summary } : {}) };
}

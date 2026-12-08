import type { Principal } from '../principal.ts';
import type { accountMemberships } from './memberships.ts';
import type { ChamberClass, Executor, MembershipState } from './records.ts';

type Membership = Awaited<ReturnType<typeof accountMemberships>>[number];
type Capacity = 'individual' | 'authorized_representative' | 'affiliation_only';

export async function accountMembershipParticipation(db: Executor, actor: Principal, memberships: Membership[]) {
  const { rows } = await db.query<{
    id: string; class: ChamberClass; name: string; state: MembershipState;
    has_representation: boolean; ended_at: Date | null;
  }>(`SELECT m.id, m.class, m.state, o.name, COALESCE(grants.active, false) AS has_representation, grants.ended_at
    FROM memberships m JOIN membership_organizations o ON o.id = m.organization_id AND o.workspace_id = m.workspace_id
    JOIN organization_affiliation_evidence v ON v.organization_id = o.id AND v.participant_id = $2
      AND v.verified_source = m.source AND v.verified_at <= CURRENT_TIMESTAMP AND v.revoked_at IS NULL
    LEFT JOIN LATERAL (
      SELECT bool_or(r.revoked_at IS NULL) AS active, max(r.revoked_at) AS ended_at FROM membership_representations r
      WHERE r.membership_id = m.id AND r.organization_id = o.id AND r.participant_id = $2
    ) grants ON true
    WHERE m.workspace_id = $1 ORDER BY m.class, m.id`, [actor.workspaceId, actor.id]);
  const byHolding = new Map(rows.map((row) => [row.id, row]));
  const currentIds = new Set(memberships.map(({ id }) => id));
  const membershipParticipation = memberships.flatMap((holding) => {
    const verified = byHolding.get(holding.id);
    const capacity: Capacity | undefined = !holding.organizationId && holding.participantId === actor.id ? 'individual'
      : verified?.has_representation && holding.state === 'active' ? 'authorized_representative'
      : verified ? 'affiliation_only' : undefined;
    return capacity ? [{ membershipId: holding.id, capacity }] : [];
  });
  const membershipAffiliations = rows.filter((row) => row.state === 'active' && !row.has_representation && !currentIds.has(row.id)).map((row) => ({
    membershipId: row.id, organizationName: row.name, class: row.class,
    ...(row.ended_at ? { representationEndedAt: row.ended_at.toISOString() } : {}),
  }));
  return { membershipParticipation, membershipAffiliations };
}

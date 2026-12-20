import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { sitePath } from '../../../ui/src/site/routes.ts';
import { openBallotsForHolding } from '../../../governance/src/ballot-impact.ts';
import { readAuthorizedDecision } from '../../../governance/src/decision-records.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { scopedCapability } from '../authority.ts';
import { participantName } from '../local-accounts.ts';
import type { Principal } from '../principal.ts';
import { membershipById, projectMembership, type EndMembershipEvidence, type MembershipRow } from './memberships.ts';
import { visibleAdmissionBylaw } from './admission-policy.ts';
import { currentAdmissionEvidence, verifyEffectiveAdmissionDecision } from './managed-admission.ts';
import type { ChamberClass, Executor, MembershipState } from './records.ts';

type Person = { participant_id: string; id: string | null; verified_at: Date | null; role_ended: Date | null; grant_ended: Date | null;
  display_name: string | null };

async function organizationPeople(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, holding: MembershipRow, at: Date) {
  const { rows } = await db.query<Person>(`
    SELECT person.participant_id, representation.id, proof.verified_at, proof.revoked_at AS role_ended, representation.revoked_at AS grant_ended,
      participant.display_name
    FROM (
      SELECT v.participant_id FROM organization_affiliation_evidence v WHERE v.organization_id = $1
        AND v.verified_source = $3 AND v.verified_at <= $4 AND v.revoked_at IS NULL
      UNION
      SELECT r.participant_id FROM membership_representations r WHERE r.organization_id = $1 AND r.membership_id = $2
    ) person
    LEFT JOIN ${publishing.readProjection('participantDirectory')} participant ON participant.id = person.participant_id AND participant.workspace_id = $5
    LEFT JOIN organization_affiliation_evidence proof ON proof.organization_id = $1 AND proof.participant_id = person.participant_id
      AND proof.verified_source = $3 AND proof.verified_at <= $4
    LEFT JOIN LATERAL (
      SELECT r.id, r.revoked_at FROM membership_representations r WHERE r.organization_id = $1 AND r.membership_id = $2
        AND r.participant_id = person.participant_id AND r.created_at <= $4
      ORDER BY (r.revoked_at IS NULL) DESC, r.created_at DESC, r.id LIMIT 1
    ) representation ON true`, [holding.organization_id, holding.id, holding.source, at, holding.workspace_id]);
  return rows.flatMap((row) => {
    const displayName = row.display_name ?? participantName(row.participant_id);
    const current = row.verified_at && !row.role_ended;
    const ended = row.id ? row.grant_ended ?? row.role_ended : undefined;
    const authorized = row.id && current && !ended && holding.state === 'active' && holding.effective_at && holding.effective_at <= at;
    if (!displayName || (!current && !ended && !row.id)) return [];
    const capacity = authorized ? 'authorized_representative' as const
      : row.id && (!current || ended) ? 'former_representative' as const : 'affiliation_only' as const;
    return [{ participantId: row.participant_id, displayName, capacity, ...(row.id && { representationId: row.id }),
      ...(ended && { representationEndedAt: ended.toISOString() }) }];
  }).sort((left, right) => left.displayName.localeCompare(right.displayName) || left.participantId.localeCompare(right.participantId));
}

async function relatedOrganizationHoldings(db: Executor, actor: Principal, holding: MembershipRow, at: Date) {
  const { rows } = await db.query<{ id: string; class: ChamberClass; state: MembershipState }>(`
    SELECT m.id, m.class, m.state FROM memberships m WHERE m.workspace_id = $1 AND m.organization_id = $2 AND m.id <> $3
      AND EXISTS (SELECT 1 FROM organization_affiliation_evidence proof WHERE proof.organization_id = $2
        AND proof.verified_source = $4 AND proof.verified_at <= $5 AND proof.revoked_at IS NULL)
    ORDER BY m.class, m.id`, [actor.workspaceId, holding.organization_id, holding.id, holding.source, at]);
  return rows.map(({ id, class: chamber, state }) => ({ membershipId: id, class: chamber, state, path: sitePath('admin-member', { membershipId: id }) }));
}

async function sourceAdmissionDecision(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, holding: MembershipRow, at: Date) {
  if (holding.source === 'teamseed_invitation') {
    const evidence = await currentAdmissionEvidence(db, holding.id, at);
    const { rows: [direct] } = evidence ? { rows: [] } : await db.query<{ decision_id: string }>(
      `SELECT direct_admission_evidence #>> '{authorization,decisionId}' AS decision_id
        FROM membership_decisions WHERE membership_id = $1 AND direct_admission_evidence #>> '{authorization,mode}' = 'binding_decision'`, [holding.id]);
    const decisionId = evidence?.decision_id ?? direct?.decision_id;
    if (!decisionId) return undefined;
    try {
      const row = await verifyEffectiveAdmissionDecision(publishing, db, actor, decisionId, at);
      return { path: sitePath('decision', { decisionId: row.id }), recordedAt: row.decided_at.toISOString(),
        authorizedOutcome: evidence?.authorized_outcome ?? 'admit' as const };
    } catch (error) {
      if (error instanceof OperationProblem && [404, 409].includes(error.status)) return undefined;
      throw error;
    }
  }
  if (holding.class !== 'investor' || holding.source !== 'investor_admission') return undefined;
  const { rows: [evidence] } = await db.query<{ decision_id: string; verified_at: Date }>(`
    SELECT decision_id, verified_at FROM membership_admission_evidence WHERE membership_id = $1 AND verified_at <= $2`,
  [holding.id, at]);
  if (!evidence) return undefined;
  try {
    const { row } = await readAuthorizedDecision(publishing, db, actor, evidence.decision_id, at);
    if (row.mode !== 'binding' || row.decided_at > evidence.verified_at) return undefined;
    return { path: sitePath('decision', { decisionId: row.id }), recordedAt: row.decided_at.toISOString() };
  } catch (error) {
    if (error instanceof OperationProblem && error.status === 404) return undefined;
    throw error;
  }
}

async function recordedMembershipEvidence(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, id: string, at: Date) {
  const { rows } = await db.query<{ mode: 'authorized_review' | 'binding_decision' | 'founding_decision' | null;
    basis: EndMembershipEvidence['basis'] | null; recorded_at: Date; admission_bylaw: Parameters<typeof visibleAdmissionBylaw>[3];
    actor_id: string; display_name: string | null; authority_label: string | null }>(
    `SELECT d.direct_admission_evidence #>> '{authorization,mode}' AS mode, d.end_membership_evidence->>'basis' AS basis,
      d.recorded_at, d.admission_bylaw, d.actor_id, p.display_name, d.direct_admission_evidence->>'authorityLabel' AS authority_label
      FROM membership_decisions d LEFT JOIN ${publishing.readProjection('participantDirectory')} p ON p.id = d.actor_id AND p.workspace_id = $2
      WHERE d.membership_id = $1 AND (d.direct_admission_evidence IS NOT NULL OR d.end_membership_evidence IS NOT NULL)
      ORDER BY d.revision DESC`, [id, actor.workspaceId]);
  const admission = rows.find(row => row.mode);
  const endedMembershipBasis = rows.find(row => row.basis)?.basis;
  const bylaw = await visibleAdmissionBylaw(publishing, db, actor, admission?.admission_bylaw, at);
  const recordedBy = admission && (admission.display_name ?? participantName(admission.actor_id));
  const authorityLabel = admission?.authority_label;
  return { ...(admission?.mode && { directAdmissionAuthority: { mode: admission.mode, recordedAt: admission.recorded_at.toISOString(),
    ...(recordedBy && { recordedBy }), ...(authorityLabel && { authorityLabel }), ...(bylaw && { bylaw }) } }),
    ...(endedMembershipBasis && { endedMembershipBasis }) };
}

export async function getMembershipReview(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, membershipId: string, at: Date) {
  if (actor.kind !== 'human' || !scopedCapability(actor, 'membership:admin', null)) throw unavailableRecord();
  const holding = await membershipById(db, actor.workspaceId, membershipId);
  const membership = projectMembership(holding);
  const [people, relatedHoldings, openBallotImpact, sourceDecision, admissionBylaw, recordedEvidence] = await Promise.all([
    holding.organization_id ? organizationPeople(publishing, db, holding, at) : undefined,
    holding.organization_id ? relatedOrganizationHoldings(db, actor, holding, at) : undefined,
    openBallotsForHolding(publishing, db, actor, holding.id, at),
    sourceAdmissionDecision(publishing, db, actor, holding, at),
    visibleAdmissionBylaw(publishing, db, actor, holding.admission_bylaw ?? undefined, at),
    recordedMembershipEvidence(publishing, db, actor, membershipId, at),
  ]);
  return { ...membership, ...(holding.holder_name && { holderDisplayName: holding.holder_name }),
    reviewContext: { ...recordedEvidence, ...(admissionBylaw && { admissionBylaw }), ...(people && { people }), ...(relatedHoldings && { relatedHoldings }), openBallotImpact,
    ...(holding.admission_mode && { admissionMode: holding.admission_mode }), ...(sourceDecision && { sourceDecision }) } };
}

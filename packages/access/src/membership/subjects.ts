import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { sitePath } from '../../../ui/src/site/routes.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import { scopedCapability } from '../authority.ts';
import type { Principal } from '../principal.ts';
import { hasEffectiveMembership, isRecordedFounder } from './founding-admission.ts';
import { projectMembership, type MembershipRow } from './memberships.ts';
import { scopedPageCursor, type Executor, type PageInput } from './records.ts';
import { representationProjection, representationJoin, type RepresentationEvidence } from './representations.ts';

export type HolderKind = 'individual' | 'organization';
export type SubjectKey = { holderKind: HolderKind; holderId: string };
type SubjectRow = { id: string; name: string; kind: HolderKind; founder: boolean; sort_name: string; active_count: number };
type SubjectCursor = { name: string; kind: HolderKind; id: string };

export function requireMembershipAdministration(actor: Principal) {
  if (actor.kind !== 'human' || !scopedCapability(actor, 'membership:admin', null)) {
    throw new OperationProblem(403, 'not_authorized', 'Membership administration requires workspace-wide authority.');
  }
}

const subjects = (publishing: Pick<PublishingDataAccess, 'readProjection'>) => `WITH subjects AS (
    SELECT p.id, p.display_name AS name, 'individual'::text AS kind,
      EXISTS (SELECT 1 FROM installation_founding f JOIN ${publishing.readProjection('linkedIdentity')} i ON i.id = f.founder_identity_id
        WHERE f.workspace_id = $1 AND f.state = 'completed' AND i.participant_id = p.id) AS founder
    FROM ${publishing.readProjection('participantDirectory')} p WHERE p.workspace_id = $1
    AND EXISTS (SELECT 1 FROM ${publishing.readProjection('linkedIdentity')} i WHERE i.participant_id = p.id AND i.revoked_at IS NULL AND NOT i.restore_detached)
    UNION ALL
    SELECT id, name, 'organization', false FROM membership_organizations WHERE workspace_id = $1
  ) SELECT s.*, lower(s.name) AS sort_name, (
    SELECT count(DISTINCT m.class)::int FROM memberships m WHERE m.workspace_id = $1 AND m.state = 'active' AND m.effective_at <= $2
      AND ((s.kind = 'individual' AND m.organization_id IS NULL AND m.participant_id = s.id) OR (s.kind = 'organization' AND m.organization_id = s.id))
  ) AS active_count FROM subjects s`;

export function subjectPath(holderKind: HolderKind, holderId: string) {
  return sitePath('admin-membership-subject', { holderKind, holderId });
}

const project = (row: SubjectRow) => ({
  holderKind: row.kind, holderId: row.id, displayName: row.name, foundingAdministrator: row.founder,
  activeChamberCount: row.active_count, path: subjectPath(row.kind, row.id),
});

export async function requireSubject(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, actor: Principal, key: SubjectKey, at: Date) {
  requireMembershipAdministration(actor);
  const { rows: [row] } = await db.query<SubjectRow>(subjects(publishing) + ' WHERE kind = $3 AND id = $4',
    [actor.workspaceId, at, key.holderKind, key.holderId]);
  if (!row) throw unavailableRecord();
  return project(row);
}

export async function listMembershipSubjects(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, actor: Principal,
  input: PageInput & { q?: string; holderKind?: HolderKind }, at: Date) {
  requireMembershipAdministration(actor);
  const query = input.q?.trim().toLowerCase() || '';
  const { limit, cursor } = await scopedPageCursor<SubjectCursor>(db, actor, input, ['membership-subjects', query, input.holderKind ?? null]);
  const after = input.cursor ? cursor.decode(input.cursor) : null;
  const [{ rows }, hasAdmittedMember, founder] = await Promise.all([
    db.query<SubjectRow>(subjects(publishing) + ` WHERE strpos(lower(name), $3) > 0 AND ($4::text IS NULL OR kind = $4)
      AND ($5::text IS NULL OR (lower(name) COLLATE "C", kind COLLATE "C", id COLLATE "C") >
        ($5::text COLLATE "C", $6::text COLLATE "C", $7::text COLLATE "C"))
      ORDER BY lower(name) COLLATE "C", kind COLLATE "C", id COLLATE "C" LIMIT $8`,
    [actor.workspaceId, at, query, input.holderKind ?? null, after?.name ?? null, after?.kind ?? null, after?.id ?? null, limit + 1]),
    hasEffectiveMembership(db, actor.workspaceId, at), isRecordedFounder(publishing, db, actor),
  ]);
  const last = rows[limit - 1];
  return { items: rows.slice(0, limit).map(project), hasAdmittedMember,
    ...(founder && !hasAdmittedMember && { founderPath: subjectPath('individual', actor.id) }),
    nextCursor: rows.length > limit ? cursor.encode({ id: last.id, kind: last.kind, name: last.sort_name }) : null };
}

export async function getMembershipSubject(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, actor: Principal, key: SubjectKey, at: Date) {
  const subject = await requireSubject(publishing, db, actor, key, at);
  const params = [actor.workspaceId, key.holderKind, key.holderId];
  const { rows: holdings } = await db.query<MembershipRow>(`SELECT m.*, o.name AS organization_name, c.name AS chamber_name, a.sync_state, a.checked_at, a.as_of, a.snapshot
    FROM memberships m JOIN workspace_chambers c ON c.workspace_id = m.workspace_id AND c.class = m.class
    LEFT JOIN membership_organizations o ON o.id = m.organization_id
    LEFT JOIN platfolio_membership_activity a ON a.membership_id = m.id
    WHERE m.workspace_id = $1 AND (($2 = 'individual' AND m.participant_id = $3 AND m.organization_id IS NULL)
      OR ($2 = 'organization' AND m.organization_id = $3))
    ORDER BY c.name, m.id`, params);
  const { rows: representations } = await db.query<RepresentationEvidence & { person: string; organization: string; chamber: string }>(
    `SELECT r.*, m.source, v.verified_at, v.revoked_at AS role_revoked_at, p.display_name AS person, o.name AS organization, c.name AS chamber
    ${representationJoin} JOIN ${publishing.readProjection('participantDirectory')} p ON p.id = r.participant_id AND p.workspace_id = m.workspace_id
    JOIN membership_organizations o ON o.id = r.organization_id AND o.workspace_id = m.workspace_id
    JOIN workspace_chambers c ON c.workspace_id = m.workspace_id AND c.class = m.class
    WHERE m.workspace_id = $1 AND (($2 = 'individual' AND r.participant_id = $3) OR ($2 = 'organization' AND r.organization_id = $3))
    ORDER BY r.revoked_at NULLS FIRST, r.id`, params);
  const memberPath = (id: string) => sitePath('admin-member', { membershipId: id });
  return { subject, holdings: holdings.map(holding => ({ membership: projectMembership(holding), path: memberPath(holding.id) })),
    representations: representations.map(row => ({ representation: representationProjection(row), representativeName: row.person,
      organizationName: row.organization, chamberName: row.chamber, membershipPath: memberPath(row.membership_id) })) };
}

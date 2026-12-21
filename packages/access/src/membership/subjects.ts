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

function subjects(people: string, founder: string) { return `WITH subjects AS (
    SELECT p.id, p.name, 'individual'::text AS kind, COALESCE(p.id = ${founder}, false) AS founder
    FROM jsonb_to_recordset(${people}::jsonb) p(id text, name text)
    UNION ALL
    SELECT id, name, 'organization', false FROM membership_organizations WHERE workspace_id = $1
  ) SELECT s.*, lower(s.name) AS sort_name, (
    SELECT count(DISTINCT m.class)::int FROM memberships m WHERE m.workspace_id = $1 AND m.state = 'active' AND m.effective_at <= $2
      AND ((s.kind = 'individual' AND m.organization_id IS NULL AND m.participant_id = s.id) OR (s.kind = 'organization' AND m.organization_id = s.id))
  ) AS active_count FROM subjects s`; }

async function subjectDirectory(data: Pick<PublishingDataAccess, 'identities'>, db: Executor, workspace: string) {
  const [{ rows: [founding] }, people] = await Promise.all([
    db.query<{ founder_identity_id: string | null }>(`SELECT founder_identity_id FROM installation_founding
      WHERE workspace_id = $1 AND state = 'completed'`, [workspace]),
    data.identities.linkedParticipants(db, workspace),
  ]);
  const founder = founding?.founder_identity_id && await data.identities.participantForIdentity(db, founding.founder_identity_id);
  return { people: JSON.stringify(people), founder: founder || null };
}

export function subjectPath(holderKind: HolderKind, holderId: string) {
  return sitePath('admin-membership-subject', { holderKind, holderId });
}

const project = (row: SubjectRow) => ({
  holderKind: row.kind, holderId: row.id, displayName: row.name, foundingAdministrator: row.founder,
  activeChamberCount: row.active_count, path: subjectPath(row.kind, row.id),
});

export async function requireSubject(publishing: Pick<PublishingDataAccess, 'identities'>, db: Executor, actor: Principal, key: SubjectKey, at: Date) {
  requireMembershipAdministration(actor);
  const { people, founder } = await subjectDirectory(publishing, db, actor.workspaceId);
  const { rows: [row] } = await db.query<SubjectRow>(subjects('$5', '$6') + ' WHERE kind = $3 AND id = $4',
    [actor.workspaceId, at, key.holderKind, key.holderId, people, founder]);
  if (!row) throw unavailableRecord();
  return project(row);
}

export async function listMembershipSubjects(publishing: Pick<PublishingDataAccess, 'identities'>, db: Executor, actor: Principal,
  input: PageInput & { q?: string; holderKind?: HolderKind }, at: Date) {
  requireMembershipAdministration(actor);
  const query = input.q?.trim().toLowerCase() || '';
  const { limit, cursor } = await scopedPageCursor<SubjectCursor>(db, actor, input, ['membership-subjects', query, input.holderKind ?? null]);
  const after = input.cursor ? cursor.decode(input.cursor) : null;
  const directory = await subjectDirectory(publishing, db, actor.workspaceId);
  const [{ rows }, hasAdmittedMember, founder] = await Promise.all([
    db.query<SubjectRow>(subjects('$9', '$10') + ` WHERE strpos(lower(name), $3) > 0 AND ($4::text IS NULL OR kind = $4)
      AND ($5::text IS NULL OR (lower(name) COLLATE "C", kind COLLATE "C", id COLLATE "C") >
        ($5::text COLLATE "C", $6::text COLLATE "C", $7::text COLLATE "C"))
      ORDER BY lower(name) COLLATE "C", kind COLLATE "C", id COLLATE "C" LIMIT $8`,
    [actor.workspaceId, at, query, input.holderKind ?? null, after?.name ?? null, after?.kind ?? null, after?.id ?? null, limit + 1, directory.people, directory.founder]),
    hasEffectiveMembership(db, actor.workspaceId, at), isRecordedFounder(publishing, db, actor),
  ]);
  const last = rows[limit - 1];
  return { items: rows.slice(0, limit).map(project), hasAdmittedMember,
    ...(founder && !hasAdmittedMember && { founderPath: subjectPath('individual', actor.id) }),
    nextCursor: rows.length > limit ? cursor.encode({ id: last.id, kind: last.kind, name: last.sort_name }) : null };
}

export async function getMembershipSubject(publishing: Pick<PublishingDataAccess, 'identities' | 'workspaces'>, db: Executor, actor: Principal, key: SubjectKey, at: Date) {
  const subject = await requireSubject(publishing, db, actor, key, at);
  const params = [actor.workspaceId, key.holderKind, key.holderId];
  const { rows: holdings } = await db.query<MembershipRow>(`SELECT m.*, o.name AS organization_name, c.name AS chamber_name, a.sync_state, a.checked_at, a.as_of, a.snapshot
    FROM memberships m JOIN workspace_chambers c ON c.workspace_id = m.workspace_id AND c.class = m.class
    LEFT JOIN membership_organizations o ON o.id = m.organization_id
    LEFT JOIN platfolio_membership_activity a ON a.membership_id = m.id
    WHERE m.workspace_id = $1 AND (($2 = 'individual' AND m.participant_id = $3 AND m.organization_id IS NULL)
      OR ($2 = 'organization' AND m.organization_id = $3))
    ORDER BY c.name, m.id`, params);
  const { rows: representations } = await db.query<RepresentationEvidence & { organization: string; chamber: string }>(
    `SELECT r.*, m.source, v.verified_at, v.revoked_at AS role_revoked_at, o.name AS organization, c.name AS chamber
    ${representationJoin}
    JOIN membership_organizations o ON o.id = r.organization_id AND o.workspace_id = m.workspace_id
    JOIN workspace_chambers c ON c.workspace_id = m.workspace_id AND c.class = m.class
    WHERE m.workspace_id = $1 AND (($2 = 'individual' AND r.participant_id = $3) OR ($2 = 'organization' AND r.organization_id = $3))
    ORDER BY r.revoked_at NULLS FIRST, r.id`, params);
  const names = await publishing.workspaces.participantDisplayNames(db, actor.workspaceId, representations.map(row => row.participant_id));
  const memberPath = (id: string) => sitePath('admin-member', { membershipId: id });
  return { subject, holdings: holdings.map(holding => ({ membership: projectMembership(holding), path: memberPath(holding.id) })),
    representations: representations.flatMap(row => {
      const name = names.get(row.participant_id);
      return name === undefined ? [] : [{ representation: representationProjection(row), representativeName: name,
        organizationName: row.organization, chamberName: row.chamber, membershipPath: memberPath(row.membership_id) }];
    }) };
}

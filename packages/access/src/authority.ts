import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { checkRevision, conflict, membershipPage, requireReason, type Executor, type PageInput, type ReasonedRevision } from './membership/records.ts';
import { namedChoices, namedChoice, type ChoiceQuery } from './named-choices.ts';
import { localAccounts, participantName } from './local-accounts.ts';
import type { Principal } from './principal.ts';
import { teamGrantCapabilities, workspaceGrantCapabilities } from './authority-capabilities.ts';
import { getTeam } from '../../workspace/src/teams.ts';

type AuthorityRow = { id: string; participant_id: string; team_id: string | null; capabilities: string[]; revision: number; revoked_at: Date | null };
const project = (row: AuthorityRow) => ({ id: row.id, participantId: row.participant_id, teamId: row.team_id, capabilities: row.capabilities,
  revision: row.revision, state: row.revoked_at ? 'revoked' : 'active' });

export function scopedCapability(actor: Principal, capability: string, teamId: string | null) {
  const global = actor.workspaceCapabilities ?? actor.capabilities;
  return global.includes(capability) || (teamId !== null && actor.teamCapabilities?.[teamId]?.includes(capability) === true);
}

export function canReadProposalReview(actor: Principal, teamId: string | null) {
  return actor.kind === 'human' && (scopedCapability(actor, 'proposals:review', teamId)
    || (teamId !== null && actor.teamCapabilities?.[teamId]?.includes('proposals:read_review') === true));
}

export function authorityDelegationOptions(actor: Principal, teamId: string | null) {
  if (actor.kind !== 'human' || !scopedCapability(actor, 'authority:admin', null)) throw unavailableRecord();
  if (teamId) getTeam(actor, teamId);
  const supported = teamId ? teamGrantCapabilities : workspaceGrantCapabilities;
  return { capabilities: [...supported].filter((capability) => scopedCapability(actor, capability, teamId)).sort() };
}

export async function effectiveAuthority(db: Executor, principal: Principal) {
  const { rows } = await db.query<Pick<AuthorityRow, 'capabilities' | 'team_id'>>(`SELECT capabilities, team_id FROM authority_grants
    WHERE workspace_id = $1 AND participant_id = $2 AND revoked_at IS NULL`, [principal.workspaceId, principal.id]);
  if (!rows.length) return principal;
  const byTeam: Record<string, string[]> = {};
  const global = new Set(principal.capabilities);
  for (const row of rows) {
    if (row.team_id) byTeam[row.team_id] = [...new Set([...(byTeam[row.team_id] ?? []), ...row.capabilities])];
    else for (const capability of row.capabilities) global.add(capability);
  }
  return {
    ...principal, workspaceCapabilities: [...global], teamCapabilities: byTeam,
    capabilities: [...new Set([...global, ...Object.values(byTeam).flat()])],
    teamIds: [...new Set([...principal.teamIds, ...Object.keys(byTeam)])],
  };
}

export async function listAuthorityGrants(db: Executor, actor: Principal, input: PageInput & { participantId?: string }) {
  return membershipPage(db, actor, input, ['authority', input.participantId ?? null], async (after, limit) => {
    const { rows } = await db.query<AuthorityRow>(`SELECT * FROM authority_grants WHERE workspace_id = $1 AND id COLLATE "C" > $2
      AND ($3::text IS NULL OR participant_id = $3) ORDER BY id COLLATE "C" LIMIT $4`, [actor.workspaceId, after, input.participantId ?? null, limit]);
    return rows.map(project);
  });
}

export function listAuthorityParticipantOptions(db: Executor, actor: Principal,
  input: ChoiceQuery & { participantId?: string; purpose: 'filter' | 'grant' }) {
  return namedChoices(db, actor, input, ['authority-participants', input.purpose], input.participantId, async () => {
    const { rows } = await db.query<{ participant_id: string; display_name: string | null }>(input.purpose === 'grant'
      ? 'SELECT id AS participant_id, display_name FROM workspace_participants WHERE workspace_id=$1'
      : `SELECT DISTINCT g.participant_id, p.display_name FROM authority_grants g
         LEFT JOIN workspace_participants p ON (p.id,p.workspace_id)=(g.participant_id,g.workspace_id) WHERE g.workspace_id=$1`, [actor.workspaceId]);
    const people = new Map(rows.map(row => [row.participant_id, row.display_name]));
    if (input.purpose === 'grant' && actor.workspaceId === process.env.TEAMSEED_DEMO_WORKSPACE_ID) {
      for (const id of Object.keys(localAccounts)) if (!people.has(id)) people.set(id, null);
    }
    return [...people].flatMap(([id, label]) => {
      const displayName = label ?? participantName(id);
      return displayName ? [namedChoice(id, displayName, { id, displayName })] : [];
    });
  });
}

type GrantInput = { participantId: string; teamId?: string; capabilities: string[]; reason: string };

export async function createAuthorityGrant(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, actor: Principal, input: GrantInput, key: string) {
  const teamId = input.teamId ?? null;
  const reason = requireReason(input.reason);
  const capabilities = [...input.capabilities].sort();
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createAuthorityGrant', targetId: input.participantId, idempotencyKey: key,
    normalizedInput: { ...input, teamId, capabilities, reason },
  }, {
    async authorize(transaction) {
      const fixture = actor.workspaceId === process.env.TEAMSEED_DEMO_WORKSPACE_ID && participantName(input.participantId);
      const { rowCount } = await transaction.query('SELECT 1 FROM workspace_participants WHERE workspace_id=$1 AND id=$2',
        [actor.workspaceId, input.participantId]);
      if (!fixture && !rowCount) throw unavailableRecord();
      const allowed = authorityDelegationOptions(actor, teamId).capabilities;
      if (capabilities.some((capability) => !allowed.includes(capability))) {
        throw new OperationProblem(403, 'not_authorized', 'This operator cannot delegate the selected capabilities in this scope.');
      }
    },
    async execute(transaction) {
      const { rows: [row] } = await transaction.query<AuthorityRow>(`INSERT INTO authority_grants
        (id, workspace_id, participant_id, team_id, capabilities, issued_by, reason) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [`authority_${randomUUID()}`, actor.workspaceId, input.participantId, teamId, capabilities, actor.id, reason]);
      return project(row);
    },
    workEvent: (grant) => ({ event: 'authority_grant.created', target: { kind: 'authority_grant', id: grant.id }, result: grant.state }),
  });
}

async function authorityById(db: Executor, workspace: string, id: string) {
  const { rows: [row] } = await db.query<AuthorityRow>('SELECT * FROM authority_grants WHERE workspace_id = $1 AND id = $2 FOR UPDATE', [workspace, id]);
  if (!row) throw unavailableRecord();
  return row;
}

export async function revokeAuthorityGrant(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, actor: Principal, id: string, input: ReasonedRevision, key: string) {
  const reason = requireReason(input.reason);
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'revokeAuthorityGrant', targetId: id, idempotencyKey: key, normalizedInput: { ...input, reason },
  }, {
    async authorize(transaction) { await authorityById(transaction, actor.workspaceId, id); },
    async execute(transaction) {
      const active = await authorityById(transaction, actor.workspaceId, id);
      checkRevision(active.revision, input.expectedRevision);
      if (active.revoked_at) throw conflict('This authority grant was already revoked.');
      const { rows: [row] } = await transaction.query<AuthorityRow>(`UPDATE authority_grants SET revoked_at = now(), revoked_by = $2,
        revoke_reason = $3, revision = revision + 1 WHERE id = $1 RETURNING *`, [id, actor.id, reason]);
      return project(row);
    },
    workEvent: (grant) => ({ event: 'authority_grant.revoked', target: { kind: 'authority_grant', id: grant.id }, result: grant.state }),
  });
}

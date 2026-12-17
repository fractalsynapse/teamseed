import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { scopedCapability } from './authority.ts';
import { checkRevision, conflict, invalid, membershipPage, requireReason, type Executor, type PageInput, type ReasonedRevision } from './membership/records.ts';
import type { Principal } from './principal.ts';

const registeredAgent = 'sponsored-drafter';
type GrantRow = { id: string; agent_id: string; sponsor_id: string; scopes: string[]; team_id: string | null; target_ids: string[];
  expires_at: Date; revision: number; revoked_at: Date | null };

export type GrantAuthority = {
  id: string; sponsorId: string; scopes: string[]; teamId: string | null; targetIds: string[]; visibleTeams: string[];
};

const project = (row: GrantRow, now: Date) => ({ id: row.id, agentId: row.agent_id, sponsorId: row.sponsor_id, scopes: row.scopes,
  teamId: row.team_id, targetIds: row.target_ids, expiresAt: row.expires_at.toISOString(), revision: row.revision,
  state: row.revoked_at ? 'revoked' : row.expires_at <= now ? 'expired' : 'active',
  ...(row.revoked_at && { revokedAt: row.revoked_at.toISOString() }),
});

export function selectRecordAuthority(actor: Principal, capability: string, recordId: string, teamId: string | null, visibility: 'team' | 'organization', sponsorId?: string | null) {
  return actor.grants?.find((grant) => grant.scopes.includes(capability)
    && (sponsorId === undefined || sponsorId === grant.sponsorId)
    && (!grant.teamId || grant.teamId === teamId)
    && (!grant.targetIds.length || grant.targetIds.includes(recordId))
    && (visibility === 'organization' || (teamId !== null && grant.visibleTeams.includes(teamId))));
}

export async function requireActiveGrant(db: Executor, actor: Principal, grant: GrantAuthority | undefined) {
  if (!actor.grants) return;
  if (!grant) throw unavailableRecord();
  const { rowCount } = await db.query(`SELECT 1 FROM agent_grants WHERE id = $1 AND agent_id = $2 AND workspace_id = $3
    AND revoked_at IS NULL AND expires_at > now() FOR SHARE`, [grant.id, actor.id, actor.workspaceId]);
  if (!rowCount) throw unavailableRecord();
}

export async function listAgentGrants(db: Executor, sponsor: Principal, page: PageInput, now: Date) {
  return membershipPage(db, sponsor, page, ['agent-grants'], async (after, limit) => {
    const { rows } = await db.query<GrantRow>(`SELECT issued.* FROM agent_grants issued
      LEFT JOIN agent_grants previous ON previous.id = $3 AND previous.workspace_id = $1 AND previous.sponsor_id = $2
      WHERE issued.workspace_id = $1 AND issued.sponsor_id = $2
      AND (previous.id IS NULL OR (issued.created_at, issued.id COLLATE "C") < (previous.created_at, previous.id COLLATE "C"))
      ORDER BY issued.created_at DESC, issued.id COLLATE "C" DESC LIMIT $4`, [sponsor.workspaceId, sponsor.id, after, limit]);
    return rows.map((row) => project(row, now));
  });
}

type GrantInput = { agentId: string; teamId?: string; targetIds?: string[]; scopes: string[]; expiresAt: string };

export async function createAgentGrant(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection'>, pool: Pool, sponsor: Principal, input: GrantInput, key: string, now: Date) {
  const teamId = input.teamId ?? null;
  const targetIds = [...(input.targetIds ?? [])].sort();
  const scopes = [...input.scopes].sort();
  const expiresAt = new Date(input.expiresAt);
  return commitIntent(publishing, pool, {
    workspaceId: sponsor.workspaceId, actorId: sponsor.id, operationId: 'createAgentGrant', targetId: input.agentId, idempotencyKey: key,
    normalizedInput: { ...input, teamId, targetIds, scopes },
  }, {
    async authorize(transaction) {
      if (input.agentId !== registeredAgent || (teamId && !sponsor.teamIds.includes(teamId))) throw unavailableRecord();
      if (scopes.some((scope) => !scopedCapability(sponsor, scope, teamId))) {
        throw new OperationProblem(403, 'not_authorized', 'The sponsor cannot delegate these capabilities in the selected scope.');
      }
      if (!targetIds.length) return;
      const { rowCount } = await transaction.query(`SELECT b.id FROM ${publishing.readProjection('document')} b WHERE b.workspace_id = $1
        AND b.id = ANY($2::text[]) AND ($3::text IS NULL OR b.team_id = $3) AND (b.visibility = 'organization' OR b.team_id = ANY($4::text[]))`,
      [sponsor.workspaceId, targetIds, teamId, sponsor.teamIds]);
      if (rowCount !== targetIds.length) throw unavailableRecord();
    },
    async execute(transaction) {
      if (expiresAt <= now || !Number.isFinite(expiresAt.getTime())) throw invalid('Choose a future grant expiry.');
      const { rows: [row] } = await transaction.query<GrantRow>(`INSERT INTO agent_grants
        (id, workspace_id, agent_id, sponsor_id, scopes, team_id, target_ids, expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [`grant_${randomUUID()}`, sponsor.workspaceId, input.agentId, sponsor.id, scopes, teamId, targetIds, expiresAt]);
      return project(row, now);
    },
    workEvent: (grant) => ({ event: 'agent_grant.created', target: { kind: 'agent_grant', id: grant.id }, result: grant.state }),
  });
}

async function sponsorGrant(db: Executor, sponsor: Principal, grantId: string) {
  const { rows: [row] } = await db.query<GrantRow>('SELECT * FROM agent_grants WHERE workspace_id = $1 AND sponsor_id = $2 AND id = $3 FOR UPDATE',
    [sponsor.workspaceId, sponsor.id, grantId]);
  if (!row) throw unavailableRecord();
  return row;
}

export async function revokeAgentGrant(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, sponsor: Principal, id: string, input: ReasonedRevision, key: string, now: Date) {
  const reason = requireReason(input.reason);
  return commitIntent(publishing, pool, {
    workspaceId: sponsor.workspaceId, actorId: sponsor.id, operationId: 'revokeAgentGrant', targetId: id, idempotencyKey: key, normalizedInput: { ...input, reason },
  }, {
    async authorize(transaction) { await sponsorGrant(transaction, sponsor, id); },
    async execute(transaction) {
      const current = await sponsorGrant(transaction, sponsor, id);
      checkRevision(current.revision, input.expectedRevision);
      if (current.revoked_at || current.expires_at <= now) throw conflict('Only an active grant can be revoked.');
      const { rows: [row] } = await transaction.query<GrantRow>(`UPDATE agent_grants SET revoked_at = $2,
        revoke_reason = $3, revision = revision + 1 WHERE id = $1 RETURNING *`, [id, now, reason]);
      return project(row, now);
    },
    workEvent: (grant) => ({ event: 'agent_grant.revoked', target: { kind: 'agent_grant', id: grant.id }, result: grant.state }),
  });
}

export async function resolveSponsoredAgent(db: Executor, workspace: string, client: string, now: Date, resolveSponsor: (id: string) => Promise<Principal | null>) {
  if (!['teamseed-sponsored-api', 'teamseed-sponsored-mcp'].includes(client)) return null;
  const { rows } = await db.query<GrantRow>(`SELECT * FROM agent_grants WHERE workspace_id = $1 AND agent_id = $2
    AND revoked_at IS NULL AND expires_at > $3 ORDER BY cardinality(target_ids) DESC, created_at DESC, id`, [workspace, registeredAgent, now]);
  const grants: GrantAuthority[] = [];
  const resolved = new Map(rows.map(({ sponsor_id }) => [sponsor_id, null as Principal | null]));
  for (const id of resolved.keys()) resolved.set(id, await resolveSponsor(id));
  for (const row of rows) {
    const sponsor = resolved.get(row.sponsor_id);
    if (!sponsor?.capabilities.includes('agents:manage') || (row.team_id && !sponsor.teamIds.includes(row.team_id))) continue;
    const scopes = row.scopes.filter((scope) => scopedCapability(sponsor, scope, row.team_id));
    if (scopes.length) grants.push({ id: row.id, sponsorId: row.sponsor_id, scopes, teamId: row.team_id, targetIds: row.target_ids, visibleTeams: sponsor.teamIds });
  }
  if (!grants.length) return null;
  return { id: registeredAgent, kind: 'agent' as const, workspaceId: workspace, grants,
    capabilities: [...new Set(grants.flatMap(({ scopes }) => scopes))], teamIds: [...new Set(grants.flatMap(({ visibleTeams }) => visibleTeams))] };
}

import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { agentGrantRecords, projectAgentGrant, type GrantAuthority } from '@fractalsynapse/treeseed/identity/agent-grants';
export { selectRecordAuthority, type GrantAuthority } from '@fractalsynapse/treeseed/identity/agent-grants';
import type { Pool } from 'pg';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { scopedCapability } from './authority.ts';
import { checkRevision, conflict, invalid, membershipPage, requireReason, type Executor, type PageInput, type ReasonedRevision } from './membership/records.ts';
import type { Principal } from './principal.ts';

const registeredAgent = 'sponsored-drafter';
export async function requireActiveGrant(db: Executor, actor: Principal, grant: GrantAuthority | undefined) {
  if (!actor.grants) return;
  if (!grant) throw unavailableRecord();
  if (!await agentGrantRecords.lockActive(db, actor, grant.id)) throw unavailableRecord();
}

export async function listAgentGrants(db: Executor, sponsor: Principal, page: PageInput, now: Date) {
  return membershipPage(db, sponsor, page, ['agent-grants'], async (after, limit) => {
    const rows = await agentGrantRecords.list(db, sponsor, after, limit);
    return rows.map(row => projectAgentGrant(row, now));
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
      const row = await agentGrantRecords.issue(transaction, sponsor, { agentId: input.agentId, scopes, teamId, targetIds, expiresAt });
      return projectAgentGrant(row, now);
    },
    workEvent: (grant) => ({ event: 'agent_grant.created', target: { kind: 'agent_grant', id: grant.id }, result: grant.state }),
  });
}

async function sponsorGrant(db: Executor, sponsor: Principal, grantId: string) {
  const row = await agentGrantRecords.lock(db, sponsor, grantId);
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
      const row = await agentGrantRecords.revoke(transaction, sponsor, id, now, reason);
      return projectAgentGrant(row, now);
    },
    workEvent: (grant) => ({ event: 'agent_grant.revoked', target: { kind: 'agent_grant', id: grant.id }, result: grant.state }),
  });
}

export async function resolveSponsoredAgent(db: Executor, workspace: string, client: string, now: Date, resolveSponsor: (id: string) => Promise<Principal | null>) {
  if (!['teamseed-sponsored-api', 'teamseed-sponsored-mcp'].includes(client)) return null;
  const rows = await agentGrantRecords.active(db, workspace, registeredAgent, now);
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

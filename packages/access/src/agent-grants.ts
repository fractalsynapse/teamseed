import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { resolveGrantAuthorities, type GrantAuthority } from '@fractalsynapse/treeseed/identity/agent-grants';
export { selectRecordAuthority, type GrantAuthority } from '@fractalsynapse/treeseed/identity/agent-grants';
import type { Pool } from 'pg';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { scopedCapability } from './authority.ts';
import { conflict, invalid, membershipPageErrors, type Executor, type PageInput, type ReasonedRevision } from './membership/records.ts';
import type { Principal } from './principal.ts';
import { sponsoredGrantWorkflow, type SponsoredGrantInput } from '@fractalsynapse/treeseed/identity/sponsored-grant-workflow';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';

const registeredAgent = 'sponsored-drafter';
export async function requireActiveGrant(publishing: Pick<PublishingDataAccess, 'sponsoredGrants'>, db: Executor, actor: Principal, grant: GrantAuthority | undefined) {
  if (!actor.grants) return;
  if (!grant) throw unavailableRecord();
  if (!await publishing.sponsoredGrants.lockActive(db, actor, grant.id)) throw unavailableRecord();
}

function cooperativeGrantWorkflow(publishing: Pick<PublishingDataAccess, 'readProjection' | 'sponsoredGrants'>) {
  return sponsoredGrantWorkflow<Principal>(publishing.sponsoredGrants, {
    async authorize(db, sponsor, agent, { teamId, targetIds, scopes }) {
      if (agent !== registeredAgent || (teamId && !sponsor.teamIds.includes(teamId))) throw unavailableRecord();
      if (scopes.some(scope => !scopedCapability(sponsor, scope, teamId))) {
        throw new OperationProblem(403, 'not_authorized', 'The sponsor cannot delegate these capabilities in the selected scope.');
      }
      if (!targetIds.length) return;
      const { rowCount } = await db.query(`SELECT b.id FROM ${publishing.readProjection('document')} b WHERE b.workspace_id = $1
        AND b.id = ANY($2::text[]) AND ($3::text IS NULL OR b.team_id = $3) AND (b.visibility = 'organization' OR b.team_id = ANY($4::text[]))`,
      [sponsor.workspaceId, targetIds, teamId, sponsor.teamIds]);
      if (rowCount !== targetIds.length) throw unavailableRecord();
    },
    changed: (db, actor, grant, action) => appendWorkEvent(db, actor.workspaceId, actor.id, {
      event: `agent_grant.${action}`, target: { kind: 'agent_grant', id: grant.id }, result: grant.state,
    }),
    unavailable: unavailableRecord, invalid, conflict, pageErrors: membershipPageErrors,
    idempotencyConflict: message => new IdempotencyConflict(message),
  });
}

export function listAgentGrants(publishing: Pick<PublishingDataAccess, 'readProjection' | 'sponsoredGrants'>, db: Executor, sponsor: Principal, page: PageInput, now: Date) {
  return cooperativeGrantWorkflow(publishing).list(db, sponsor, page, now);
}

export function createAgentGrant(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'sponsoredGrants'>, pool: Pool,
  sponsor: Principal, input: SponsoredGrantInput, key: string, now: Date) {
  return cooperativeGrantWorkflow(publishing).create(publishing, pool, sponsor, input, key, now);
}

export function revokeAgentGrant(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'sponsoredGrants'>, pool: Pool,
  sponsor: Principal, id: string, input: ReasonedRevision, key: string, now: Date) {
  return cooperativeGrantWorkflow(publishing).revoke(publishing, pool, sponsor, id, input, key, now);
}

export async function resolveSponsoredAgent(publishing: Pick<PublishingDataAccess, 'sponsoredGrants'>, db: Executor, workspace: string, client: string, now: Date, resolveSponsor: (id: string) => Promise<Principal | null>) {
  if (!['teamseed-sponsored-api', 'teamseed-sponsored-mcp'].includes(client)) return null;
  const rows = await publishing.sponsoredGrants.active(db, workspace, registeredAgent, now);
  const grants = await resolveGrantAuthorities(rows, resolveSponsor, (sponsor, row) => {
    if (!sponsor.capabilities.includes('agents:manage') || (row.team_id && !sponsor.teamIds.includes(row.team_id))) return;
    return { scopes: row.scopes.filter(scope => scopedCapability(sponsor, scope, row.team_id)), visibleTeams: sponsor.teamIds };
  });
  if (!grants.length) return null;
  return { id: registeredAgent, kind: 'agent' as const, workspaceId: workspace, grants,
    capabilities: [...new Set(grants.flatMap(({ scopes }) => scopes))], teamIds: [...new Set(grants.flatMap(({ visibleTeams }) => visibleTeams))] };
}

import type { createBrowserSessions } from './browser-sessions.ts';
import type { LocalIdentity } from './local-identity.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { localAccounts, sandboxTeamIds } from './local-accounts.ts';
import type { Pool } from 'pg';
import { accountMemberships } from './membership/memberships.ts';
import { effectiveAuthority } from './authority.ts';
import { resolveSponsoredAgent, type GrantAuthority } from './agent-grants.ts';
import { fractalSynapseWorkspaceId } from '../../runtime/src/installation.ts';

export type Principal = {
  id: string;
  kind: 'human' | 'agent';
  workspaceId: string;
  teamIds: string[];
  capabilities: string[];
  workspaceCapabilities?: string[];
  teamCapabilities?: Record<string, string[]>;
  csrfToken?: string;
  sessionIdentityId?: string;
  grants?: GrantAuthority[];
  operationCapability?: string;
  legacyAuthorId?: string;
  displayName?: string;
};

export const employeeFixtureId = 'employee-author';

export function createSandboxPrincipals(config: LocalConfig, identity: LocalIdentity, sessions: ReturnType<typeof createBrowserSessions>, workspaceId: string, pool: Pool) {
  const accountCapabilities = ['account:read', 'account:write'];
  const legacyAccounts = workspaceId === fractalSynapseWorkspaceId;
  function human(id: string): Principal | null {
    const account = legacyAccounts && Object.hasOwn(localAccounts, id) ? localAccounts[id] : undefined;
    if (!account) return null;
    const capabilities = ['account:read', 'account:write', 'knowledge:read', 'knowledge:export', 'workspace:read', 'search:read', 'agents:manage'];
    capabilities.push('proposals:read', 'arguments:read', 'arguments:post', 'chambers:read', 'ballots:read', 'ballots:cast', 'decisions:read', 'progress:read');
    if (account.chamber === 'employee') capabilities.push('knowledge:draft', 'proposals:draft', 'proposals:submit', 'proposals:read_review', 'progress:update');
    if (id === 'governance-operator') capabilities.push('membership:admin', 'authority:admin', 'identity:admin', 'proposals:review', 'arguments:moderate', 'audit:read', 'policies:read', 'policies:evaluate', 'ballots:manage', 'ballots:finalize', 'publication:manage', 'publication:withdraw', 'progress:manage');
    return { id, kind: 'human', workspaceId, teamIds: sandboxTeamIds(account), capabilities };
  }

  async function resolveHuman(id: string) {
    const principal = human(id);
    if (!principal) {
      const { rows: [participant] } = await pool.query<{ display_name: string }>(
        'SELECT display_name FROM workspace_participants WHERE id = $1 AND workspace_id = $2', [id, workspaceId]);
      if (!participant) return null;
      const actor: Principal = { id, workspaceId, kind: 'human', displayName: participant.display_name, teamIds: [], capabilities: [...accountCapabilities] };
      const memberships = await accountMemberships(pool, actor);
      if (memberships.some(membership => membership.state === 'active' && membership.effectiveAt && new Date(membership.effectiveAt) <= new Date())) {
        actor.capabilities.push('knowledge:read', 'knowledge:export', 'workspace:read', 'search:read', 'proposals:read',
          'arguments:read', 'arguments:post', 'chambers:read', 'ballots:read', 'ballots:cast', 'decisions:read', 'progress:read');
      }
      return effectiveAuthority(pool, actor);
    }
    if (localAccounts[id].chamber === 'investor') {
      const memberships = await accountMemberships(pool, principal);
      if (!memberships.some((membership) => membership.class === 'investor' && membership.state === 'active')) {
        const acceptedBefore = memberships.some((membership) => membership.class === 'investor' && membership.effectiveAt);
        return { ...principal, capabilities: ['account:read', 'account:write', ...(acceptedBefore ? ['ballots:cast'] : [])] };
      }
    }
    return effectiveAuthority(pool, principal);
  }

  async function grantFor(request: Request, gateway: 'api' | 'mcp'): Promise<Principal | null> {
    const audience = new URL(gateway === 'api' ? '/api/v1' : '/mcp', config.origin).href;
    const token = await identity.serviceToken(request.headers.get('authorization'), audience);
    if (!token) return null;
    if (token.client === `teamseed-sandbox-${gateway}`) {
      if (config.fixtureProfile !== 'fractal_synapse') return null;
      const fixture = human(employeeFixtureId);
      if (!fixture) return null;
      return { ...fixture, capabilities: fixture.capabilities.filter((scope) => !scope.startsWith('proposals:') && !scope.startsWith('arguments:')), kind: 'agent',
        id: 'sandbox-drafter', legacyAuthorId: token.subject };
    }
    if (token.client !== `teamseed-sponsored-${gateway}`) return null;
    return resolveSponsoredAgent(pool, workspaceId, token.client, new Date(), resolveHuman);
  }

  return {
    async api(request: Request): Promise<Principal | null> {
      if (request.headers.has('authorization')) return grantFor(request, 'api');
      const session = await sessions.resolve(request.headers.get('cookie'));
      const principal = session ? await resolveHuman(session.participantId) : null;
      return principal && session ? { ...principal, csrfToken: session.csrfToken, sessionIdentityId: session.identityId } : null;
    },
    mcp: (request: Request) => grantFor(request, 'mcp'),
  };
}

export type SandboxPrincipals = ReturnType<typeof createSandboxPrincipals>;

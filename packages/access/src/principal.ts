import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { BrowserSessions } from './browser-sessions.ts';
import type { ServiceIdentity } from '@fractalsynapse/treeseed/identity/service';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { localAccounts, sandboxTeamIds } from './local-accounts.ts';
import type { Pool } from 'pg';
import { accountMemberships } from './membership/memberships.ts';
import { integrationsPaused } from '../../runtime/src/restoration.ts';
import { effectiveAuthority } from './authority.ts';
import { resolveSponsoredAgent, type GrantAuthority } from './agent-grants.ts';

export type Principal = {
  id: string;
  kind: 'human' | 'agent' | 'integration';
  workspaceId: string;
  teamIds: string[];
  capabilities: string[];
  workspaceCapabilities?: string[];
  teamCapabilities?: Record<string, string[]>;
  csrfToken?: string;
  sessionIdentityId?: string;
  sessionDigest?: string;
  grants?: GrantAuthority[];
  operationCapability?: string;
  legacyAuthorId?: string;
  foundingCredential?: { issuer: string; clientId: string; subject: string };
  displayName?: string;
};

function knowledgeXmlReader(principal: Principal | null): Principal | null {
  if (!principal) return principal;
  const operator = principal.kind === 'human' && (principal.workspaceCapabilities ?? principal.capabilities).includes('authority:admin');
  const capabilities = [...principal.capabilities];
  if (operator) capabilities.push('knowledge:template_manage');
  if (operator || capabilities.includes('knowledge:export') || capabilities.includes('knowledge:backup_read')) capabilities.push('knowledge:xml_read');
  return { ...principal, capabilities };
}

export const employeeFixtureId = 'employee-author';

export function createSandboxPrincipals(publishing: Pick<PublishingDataAccess, 'readProjection' | 'workspaces' | 'xmlRestorations' | 'capabilityGrants' | 'sponsoredGrants'>, config: LocalConfig, identity: ServiceIdentity, sessions: BrowserSessions, workspaceId: string, pool: Pool) {
  const accountCapabilities = ['account:read', 'account:write'];
  const legacyAccounts = workspaceId === config.demoWorkspaceId;
  function human(id: string): Principal | null {
    const account = legacyAccounts && Object.hasOwn(localAccounts, id) ? localAccounts[id] : undefined;
    if (!account) return null;
    return { id, kind: 'human', workspaceId, teamIds: sandboxTeamIds(account), capabilities: [...account.capabilities] };
  }

  async function resolveHuman(id: string) {
    const principal = human(id);
    if (!principal) {
      const participant = await publishing.workspaces.findWorkspaceParticipant(pool, workspaceId, id);
      if (!participant) return null;
      const actor: Principal = { id, workspaceId, kind: 'human', displayName: participant.display_name, teamIds: [], capabilities: [...accountCapabilities] };
      const memberships = await accountMemberships(pool, actor);
      if (memberships.some(membership => membership.state === 'active' && membership.effectiveAt && new Date(membership.effectiveAt) <= new Date())) {
        actor.capabilities.push('knowledge:read', 'knowledge:export', 'workspace:read', 'search:read', 'proposals:read',
          'arguments:read', 'arguments:post', 'chambers:read', 'ballots:read', 'ballots:cast', 'decisions:read', 'progress:read');
      }
      return effectiveAuthority(publishing, pool, actor);
    }
    if (localAccounts[id].requireHolding) {
      const memberships = await accountMemberships(pool, principal);
      if (!memberships.some((membership) => membership.class === localAccounts[id].chamber && membership.state === 'active')) {
        const acceptedBefore = memberships.some((membership) => membership.class === localAccounts[id].chamber && membership.effectiveAt);
        return { ...principal, capabilities: ['account:read', 'account:write', ...(acceptedBefore ? ['ballots:cast'] : [])] };
      }
    }
    return effectiveAuthority(publishing, pool, principal);
  }

  async function grantFor(request: Request, gateway: 'api' | 'mcp'): Promise<Principal | null> {
    const audience = new URL(gateway === 'api' ? '/api/v1' : '/mcp', config.origin).href;
    const token = await identity.serviceToken(request.headers.get('authorization'), audience);
    if (!token) return null;
    const backup = config.backupClients.find(row => row.enabled && row.clientId === token.client && row.subject === token.subject);
    if (backup) {
      if (gateway !== 'api') return null;
      const capabilities = token.scopes.filter(scope => ['knowledge:backup_read', 'knowledge:backup_create'].includes(scope));
      if (!capabilities.length) return null;
      return { kind: 'agent', id: backup.id, workspaceId, teamIds: [], capabilities, workspaceCapabilities: capabilities };
    }
    if (await integrationsPaused(publishing, pool, workspaceId)) return null;
    if (token.scopes.includes('setup:draft:suggest')) {
      const agent = config.foundingDraftAgents.find(row => row.enabled && row.clientId === token.client && row.subject === token.subject);
      return agent ? { kind: 'integration', id: agent.id, workspaceId, teamIds: [], capabilities: ['setup:draft:suggest'],
        foundingCredential: { issuer: config.issuer.href, clientId: token.client, subject: token.subject } } : null;
    }
    const connection = config.admissionConnections.find(row => row.clientId === token.client && row.subject === token.subject);
    if (connection) {
      return connection.enabled && token.scopes.includes('membership:sync')
        ? { kind: 'integration', id: connection.id, workspaceId, teamIds: [], capabilities: ['membership:sync'] } : null;
    }
    if (token.client === `teamseed-sandbox-${gateway}`) {
      if (!legacyAccounts) return null;
      const fixture = human(employeeFixtureId);
      if (!fixture) return null;
      return { ...fixture, capabilities: fixture.capabilities.filter((scope) => !scope.startsWith('proposals:') && !scope.startsWith('arguments:')), kind: 'agent',
        id: 'sandbox-drafter', legacyAuthorId: token.subject };
    }
    if (token.client !== `teamseed-sponsored-${gateway}`) return null;
    return resolveSponsoredAgent(publishing, pool, workspaceId, token.client, new Date(), resolveHuman);
  }

  return {
    async api(request: Request, exactReceipt?: { ballotId: string; receiptId: string }): Promise<Principal | null> {
      if (request.headers.has('authorization')) return knowledgeXmlReader(await grantFor(request, 'api'));
      const session = await sessions.resolve(request.headers.get('cookie'));
      const principal = session ? await resolveHuman(session.participantId) : null;
      if (!principal || !session) return null;
      if (exactReceipt && !principal.capabilities.includes('ballots:cast')) {
        // An ended holding retains its own receipt. This capability is confined to the exact receipt request.
        const { rowCount } = await pool.query(`SELECT 1 FROM ballot_votes v JOIN ballots b ON b.id = v.ballot_id
          JOIN ${publishing.readProjection('document')} book ON book.id = b.document_id
          WHERE book.workspace_id = $1 AND v.participant_id = $2 AND v.ballot_id = $3 AND v.id = $4`,
        [workspaceId, principal.id, exactReceipt.ballotId, exactReceipt.receiptId]);
        if (rowCount) {
          principal.capabilities = [...principal.capabilities, 'ballots:cast'];
          if (principal.workspaceCapabilities) principal.workspaceCapabilities = [...principal.workspaceCapabilities, 'ballots:cast'];
        }
      }
      return knowledgeXmlReader({ ...principal, csrfToken: session.csrfToken, sessionIdentityId: session.identityId, sessionDigest: session.sessionDigest });
    },
    mcp: async (request: Request) => knowledgeXmlReader(await grantFor(request, 'mcp')),
    async knowledgeXmlOwner(kind: 'human' | 'agent', id: string) {
      if (kind === 'human') return resolveHuman(id);
      const agent = await resolveSponsoredAgent(publishing, pool, workspaceId, 'teamseed-sponsored-api', new Date(), resolveHuman);
      return agent?.id === id ? agent : null;
    },
  };
}

export type SandboxPrincipals = ReturnType<typeof createSandboxPrincipals>;

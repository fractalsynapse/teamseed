import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { BrowserSessions } from './browser-sessions.ts';
import type { ServiceIdentity } from '@fractalsynapse/treeseed/identity/service';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import type { Pool } from 'pg';
import { accountMemberships } from './membership/memberships.ts';
import type { Context } from 'cordis';
import type { IdentityProof } from './local-accounts.ts';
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
  provisionedEmail?: string;
};

function knowledgeXmlReader(principal: Principal | null): Principal | null {
  if (!principal) return principal;
  const operator = principal.kind === 'human' && (principal.workspaceCapabilities ?? principal.capabilities).includes('authority:admin');
  const capabilities = [...principal.capabilities];
  if (operator) capabilities.push('knowledge:template_manage');
  if (operator || capabilities.includes('knowledge:export') || capabilities.includes('knowledge:backup_read')) capabilities.push('knowledge:xml_read');
  return { ...principal, capabilities };
}

// Additional participant authorities and externally provisioned account links are explicit profile contributions.
export type ParticipantSource = {
  directory?(workspace: string): ReadonlyMap<string, string>;
  participant?(id: string, workspace: string): Promise<{ actor: Principal; applyGrants?: boolean } | undefined>;
  automation?(token: { client: string; subject: string }, gateway: 'api' | 'mcp', workspace: string): Promise<Principal | undefined>;
  link?(provider: string, claims: IdentityProof, workspace: string): string | undefined;
  mayLink?(provider: string, claims: IdentityProof, participant: string): boolean;
};

declare module 'cordis' { interface Context { cooperativeParticipantSource: ParticipantSource; } }

export function createCooperativePrincipals(publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces' | 'xmlRestorations' | 'capabilityGrants' | 'sponsoredGrants'>,
  config: LocalConfig, identity: ServiceIdentity, sessions: BrowserSessions, workspaceId: string, pool: Pool, context: Context,
) {
  const accountCapabilities = ['account:read', 'account:write'];
  async function resolveHuman(id: string) {
    const principal = await context.get('cooperativeParticipantSource')?.participant?.(id, workspaceId);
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
    return principal.applyGrants === false ? principal.actor : effectiveAuthority(publishing, pool, principal.actor);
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
    const external = await context.get('cooperativeParticipantSource')?.automation?.(token, gateway, workspaceId);
    if (external) return external;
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
          WHERE b.document_id = ANY($1::text[]) AND v.participant_id = $2 AND v.ballot_id = $3 AND v.id = $4`,
        [await publishing.versions.workspaceDocumentIds(pool, workspaceId), principal.id, exactReceipt.ballotId, exactReceipt.receiptId]);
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

export type CooperativePrincipals = ReturnType<typeof createCooperativePrincipals>;

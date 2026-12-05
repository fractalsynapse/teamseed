import type { createBrowserSessions } from './browser-sessions.ts';
import type { LocalIdentity } from './local-identity.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { localAccounts } from './local-accounts.ts';
import type { Pool } from 'pg';
import { accountMemberships } from './membership/memberships.ts';
import { effectiveAuthority } from './authority.ts';

export type Principal = {
  id: string;
  kind: 'human' | 'agent';
  workspaceId: string;
  teamIds: string[];
  capabilities: string[];
  workspaceCapabilities?: string[];
  teamCapabilities?: Record<string, string[]>;
  csrfToken?: string;
};

export const employeeFixtureId = 'employee-author';

export function createSandboxPrincipals(config: LocalConfig, identity: LocalIdentity, sessions: ReturnType<typeof createBrowserSessions>, workspaceId: string, pool: Pool) {
  function human(id: string): Principal | null {
    const account = Object.hasOwn(localAccounts, id) ? localAccounts[id] : undefined;
    if (!account) return null;
    const capabilities = ['account:read', 'account:write', 'knowledge:read', 'knowledge:export', 'workspace:read', 'search:read'];
    if (account.chamber === 'employee') capabilities.push('knowledge:draft');
    if (id === 'governance-operator') capabilities.push('membership:admin', 'authority:admin', 'identity:admin');
    return { id, kind: 'human', workspaceId, teamIds: account.teamIds, capabilities };
  }

  async function grantFor(request: Request, gateway: 'api' | 'mcp'): Promise<Principal | null> {
    const audience = new URL(gateway === 'api' ? '/api/v1' : '/mcp', config.origin).href;
    const subject = await identity.sandboxGrantSubject(request.headers.get('authorization'), audience, `teamseed-sandbox-${gateway}`);
    if (!subject) return null;
    return { ...human(employeeFixtureId)!, kind: 'agent', id: subject };
  }

  return {
    async api(request: Request): Promise<Principal | null> {
      if (request.headers.has('authorization')) return grantFor(request, 'api');
      const session = await sessions.resolve(request.headers.get('cookie'));
      const principal = session ? human(session.participantId) : null;
      if (!principal || !session) return null;
      const account = localAccounts[principal.id];
      if (account.chamber === 'investor') {
        const memberships = await accountMemberships(pool, principal);
        if (!memberships.some((membership) => membership.class === 'investor' && membership.state === 'active')) {
          return { ...principal, capabilities: ['account:read', 'account:write'], csrfToken: session.csrfToken };
        }
      }
      return { ...await effectiveAuthority(pool, principal), csrfToken: session.csrfToken };
    },
    mcp: (request: Request) => grantFor(request, 'mcp'),
  };
}

export type SandboxPrincipals = ReturnType<typeof createSandboxPrincipals>;

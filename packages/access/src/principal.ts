import type { createBrowserSessions } from './browser-sessions.ts';
import type { LocalIdentity } from './local-identity.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { localAccounts } from './local-accounts.ts';

export type Principal = {
  id: string;
  kind: 'human' | 'agent';
  workspaceId: string;
  teamIds: string[];
  capabilities: string[];
  csrfToken?: string;
};

export const employeeFixtureId = 'employee-author';

export function createSandboxPrincipals(config: LocalConfig, identity: LocalIdentity, sessions: ReturnType<typeof createBrowserSessions>, workspaceId: string) {
  function human(id: string): Principal | null {
    const account = Object.hasOwn(localAccounts, id) ? localAccounts[id] : undefined;
    if (!account) return null;
    const member = ['account:read', 'knowledge:read', 'knowledge:export', 'workspace:read', 'search:read'];
    return { id, kind: 'human', workspaceId, teamIds: account.teamIds, capabilities: account.chamber === 'employee' ? [...member, 'knowledge:draft', 'account:write'] : member };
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
      return principal && session ? { ...principal, csrfToken: session.csrfToken } : null;
    },
    mcp: (request: Request) => grantFor(request, 'mcp'),
  };
}

export type SandboxPrincipals = ReturnType<typeof createSandboxPrincipals>;

import type { createBrowserSessions } from './browser-sessions.ts';
import type { LocalIdentity } from './local-identity.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';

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
  const employee: Principal = {
    id: employeeFixtureId, kind: 'human', workspaceId, teamIds: ['team_supplier_operations'],
    capabilities: ['account:read', 'knowledge:read', 'knowledge:draft', 'knowledge:export'],
  };

  async function grantFor(request: Request, gateway: 'api' | 'mcp'): Promise<Principal | null> {
    const audience = new URL(gateway === 'api' ? '/api/v1' : '/mcp', config.origin).href;
    const subject = await identity.sandboxGrantSubject(request.headers.get('authorization'), audience, `teamseed-sandbox-${gateway}`);
    if (!subject) return null;
    return { ...employee, kind: 'agent', id: subject };
  }

  return {
    async api(request: Request): Promise<Principal | null> {
      if (request.headers.has('authorization')) return grantFor(request, 'api');
      const session = await sessions.resolve(request.headers.get('cookie'));
      return session?.participantId === employee.id ? { ...employee, csrfToken: session.csrfToken } : null;
    },
    mcp: (request: Request) => grantFor(request, 'mcp'),
  };
}

export type SandboxPrincipals = ReturnType<typeof createSandboxPrincipals>;

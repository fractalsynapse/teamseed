import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { LocalConfig } from '../../runtime/src/local-config.ts';

export function createLocalIdentity(config: LocalConfig) {
  const { identityOrigin, issuer } = config;
  const realmEndpoint = (relative: string) => new URL(`${issuer.pathname}/${relative}`, identityOrigin);
  const jwks = createRemoteJWKSet(realmEndpoint('protocol/openid-connect/certs'), { timeoutDuration: 2_000 });

  async function serviceToken(authorization: string | null, audience: string) {
    if (!authorization?.startsWith('Bearer ')) return null;
    try {
      const { payload } = await jwtVerify(authorization.slice(7), jwks, {
        algorithms: ['RS256'], issuer: issuer.href, audience, requiredClaims: ['exp', 'iat', 'sub'],
      });
      return typeof payload.azp === 'string' && typeof payload.sub === 'string' ? { client: payload.azp, subject: payload.sub, scopes: typeof payload.scope === 'string' ? payload.scope.split(' ') : [] } : null;
    } catch {
      return null;
    }
  }

  return {
    async checkDiscovery() {
      const response = await fetch(realmEndpoint('.well-known/openid-configuration'), { signal: AbortSignal.timeout(2_000) });
      if (!response.ok) throw new Error(`OIDC discovery returned ${response.status}.`);
      const data = await response.json();
      if (data.issuer !== issuer.href || new URL(data.authorization_endpoint).origin !== issuer.origin) {
        throw new Error('The local OIDC provider advertised a different issuer or browser origin.');
      }
    },
    serviceToken,
    async sandboxGrantSubject(authorization: string | null, audience: string, client: 'teamseed-sandbox-mcp' | 'teamseed-sandbox-api') {
      const token = await serviceToken(authorization, audience);
      return token?.client === client ? token.subject : null;
    },
  };
}

export type LocalIdentity = ReturnType<typeof createLocalIdentity>;

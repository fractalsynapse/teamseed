import { oidcProvider } from '@fractalsynapse/treeseed/identity';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import type { LocalConfig } from '../../runtime/src/local-config.ts';

export function createLocalIdentity(config: LocalConfig) {
  const { identityOrigin, issuer } = config;
  const provider = oidcProvider(issuer, identityOrigin);
  const jwks = createRemoteJWKSet(provider.endpoint('protocol/openid-connect/certs'), { timeoutDuration: 2_000 });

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
    checkDiscovery: provider.checkDiscovery,
    serviceToken,
    async sandboxGrantSubject(authorization: string | null, audience: string, client: 'teamseed-sandbox-mcp' | 'teamseed-sandbox-api') {
      const token = await serviceToken(authorization, audience);
      return token?.client === client ? token.subject : null;
    },
  };
}

export type LocalIdentity = ReturnType<typeof createLocalIdentity>;

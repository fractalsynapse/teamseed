import type { LocalConfig } from '../../runtime/src/local-config.ts';

export function bundledKeycloakAdmin(config: LocalConfig) {
  const password = process.env.TEAMSEED_KEYCLOAK_ADMIN_PASSWORD;
  if (!password) return undefined;
  const tokenUrl = new URL('/realms/master/protocol/openid-connect/token', config.identityOrigin);
  const realm = config.issuer.pathname.split('/').at(-1);
  const realmPath = `/admin/realms/${encodeURIComponent(realm ?? '')}`;

  return async () => {
    const token = await fetch(tokenUrl, { method: 'POST', body: new URLSearchParams({
      grant_type: 'password', client_id: 'admin-cli', username: 'local-admin', password,
    }), signal: AbortSignal.timeout(5_000), redirect: 'error' });
    if (!token.ok) throw new Error('Bundled identity administration is unavailable.');
    const { access_token } = await token.json() as { access_token: string };
    if (!access_token) throw new Error('Bundled identity administration returned no authorization.');
    return (path = '', init: { method?: string; body?: object } = {}) =>
      fetch(new URL(realmPath + path, config.identityOrigin), {
        method: init.method, headers: { Authorization: `Bearer ${access_token}`, 'Content-Type': 'application/json' },
        body: init.body ? JSON.stringify(init.body) : undefined, signal: AbortSignal.timeout(5_000), redirect: 'error',
      });
  };
}

export type BundledRealm = Awaited<ReturnType<NonNullable<ReturnType<typeof bundledKeycloakAdmin>>>>;

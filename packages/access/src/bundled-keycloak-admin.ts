import type { LocalConfig } from '../../runtime/src/local-config.ts';

export function bundledKeycloakAdmin(config: LocalConfig) {
  const password = process.env.TEAMSEED_KEYCLOAK_ADMIN_PASSWORD;
  const clientId = process.env.TEAMSEED_KEYCLOAK_ADMIN_CLIENT_ID;
  const clientSecret = process.env.TEAMSEED_KEYCLOAK_ADMIN_CLIENT_SECRET;
  if (config.hosted ? !clientId || !clientSecret : !password) return undefined;
  const tokenUrl = new URL(`${config.hosted ? config.issuer.pathname : '/realms/master'}/protocol/openid-connect/token`, config.identityOrigin);
  const realm = config.issuer.pathname.split('/').at(-1);
  const realmPath = `/admin/realms/${encodeURIComponent(realm ?? '')}`;

  return async () => {
    const credentials = config.hosted
      ? { grant_type: 'client_credentials', client_id: clientId!, client_secret: clientSecret! }
      : { grant_type: 'password', client_id: 'admin-cli', username: 'local-admin', password: password! };
    const token = await fetch(tokenUrl, { method: 'POST', body: new URLSearchParams(Object.entries(credentials)),
      signal: AbortSignal.timeout(5_000), redirect: 'error' });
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

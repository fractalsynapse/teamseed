import { keycloakRealmAdmin, type RealmRequest } from '@fractalsynapse/treeseed/identity/accounts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';

export function bundledKeycloakAdmin(config: LocalConfig) {
  const password = process.env.TEAMSEED_KEYCLOAK_ADMIN_PASSWORD;
  const clientId = process.env.TEAMSEED_KEYCLOAK_ADMIN_CLIENT_ID;
  const clientSecret = process.env.TEAMSEED_KEYCLOAK_ADMIN_CLIENT_SECRET;
  const credentials = config.hosted
    ? clientId && clientSecret && { clientId, clientSecret }
    : password && { username: 'local-admin', password };
  if (credentials) return keycloakRealmAdmin(config.issuer, config.identityOrigin, credentials);
}

export type BundledRealm = RealmRequest;

import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { InstalledIdentityPolicy } from '@fractalsynapse/treeseed/identity/installed';
import { sessionPolicy } from '../../access/src/browser-sessions.ts';
import { readLocalConfig } from './local-config.ts';

export default definePlugin({
  provides: ['teamseedConfig', 'installedIdentityPolicy'],
  apply(ctx) {
    const config = readLocalConfig();
    const { TEAMSEED_KEYCLOAK_ADMIN_PASSWORD: password, TEAMSEED_KEYCLOAK_ADMIN_CLIENT_ID: clientId,
      TEAMSEED_KEYCLOAK_ADMIN_CLIENT_SECRET: clientSecret } = process.env;
    const credentials = config.hosted ? (clientId && clientSecret ? { clientId, clientSecret } : undefined)
      : (password ? { username: 'local-admin', password } : undefined);
    const policy: InstalledIdentityPolicy = { issuer: config.issuer, backchannel: config.identityOrigin,
      session: sessionPolicy, credentials, realmPresentation: true };
    ctx.provide('teamseedConfig', config);
    ctx.provide('installedIdentityPolicy', policy);
  },
});

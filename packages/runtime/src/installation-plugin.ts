import { prepareFractalSynapse } from '../../../config/fractal-synapse/fixtures.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type {} from '@fractalsynapse/treeseed/publishing/database';
import { provisionIdentityConnections } from '../../access/src/identity-connections.ts';
import { createBrowserSessions, type BrowserSessions } from '../../access/src/browser-sessions.ts';
import { createLocalIdentity } from '../../access/src/local-identity.ts';
import { createSandboxPrincipals, type SandboxPrincipals } from '../../access/src/principal.ts';
import { loadContracts, type ApprovedContracts } from './product-catalog.ts';
import { loadInstallation, prepareInstallation, type Installation } from './installation.ts';
import { readLocalConfig, type LocalConfig } from './local-config.ts';

declare module 'cordis' {
  interface Context {
    teamseedConfig: LocalConfig;
    teamseedContracts: ApprovedContracts;
    teamseedBrowserSessions: BrowserSessions;
    teamseedPrincipals: SandboxPrincipals;
    teamseedInstallation: Installation;
  }
}

export default definePlugin({
  provides: ['teamseedConfig', 'teamseedContracts', 'teamseedInstallation', 'teamseedPrincipals', 'teamseedBrowserSessions'],
  migrations: ['./../../../config/postgres/migrations/001_teamseed_governance.sql'],
  prepareRequires: ['publishingDataAccess'],
  inputs: ['./../../../config/fractal-synapse'],
  inject: ['publishingDatabase','publishingDataAccess','browserSessionStorage'],
  async apply(ctx) {
    const config = readLocalConfig();
    const identity = createLocalIdentity(config);
    const pool = ctx.publishingDatabase;
    const sessions = createBrowserSessions(pool, ctx.browserSessionStorage);

    async function checkDependencies() {
      const [, installation] = await Promise.all([
        identity.checkDiscovery(),
        loadInstallation(ctx.publishingDataAccess, pool, config),
      ]);
      return installation;
    }

    const installation = await checkDependencies();
    const contracts = loadContracts();
    ctx.provide('teamseedConfig', config);
    ctx.provide('teamseedContracts', contracts);
    ctx.provide('teamseedBrowserSessions', sessions);
    ctx.provide('teamseedInstallation', installation);
    ctx.provide('teamseedPrincipals', createSandboxPrincipals(ctx.publishingDataAccess, config, identity, sessions, installation.workspaceId, pool));
  },
  readiness(ctx) {
    const config = ctx.teamseedConfig;
    return async () => {
      await createLocalIdentity(config).checkDiscovery();
      await loadInstallation(ctx.publishingDataAccess, ctx.publishingDatabase, config);
    };
  },
  async prepare(transaction, ctx) {
    const config = readLocalConfig();
    if (process.env.TEAMSEED_FRAC_AUDIT_FIXTURE === '1') return prepareFractalSynapse(ctx.publishingDataAccess, transaction, config);
    const workspace = await prepareInstallation(ctx.publishingDataAccess, transaction, config);
    await provisionIdentityConnections(transaction, config, workspace.id);
  },
});

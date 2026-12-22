import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type {} from '@fractalsynapse/treeseed/publishing/database';
import type { BrowserSessions } from '../../access/src/browser-sessions.ts';
import type {} from '@fractalsynapse/treeseed/identity/installed';
import { createCooperativePrincipals, type CooperativePrincipals } from '../../access/src/principal.ts';
import { loadContracts, type ApprovedContracts } from './product-catalog.ts';
import { loadInstallation, prepareInstallation, type Installation } from './installation.ts';
import { readLocalConfig, type LocalConfig } from './local-config.ts';

declare module 'cordis' {
  interface Context {
    teamseedConfig: LocalConfig;
    teamseedContracts: ApprovedContracts;
    teamseedBrowserSessions: BrowserSessions;
    teamseedPrincipals: CooperativePrincipals;
    teamseedInstallation: Installation;
  }
}

export default definePlugin({
  provides: ['teamseedContracts', 'teamseedInstallation', 'teamseedPrincipals', 'teamseedBrowserSessions'],
  migrations: ['./../../../config/postgres/migrations/001_teamseed_governance.sql', './../../../config/postgres/migrations/002_remove_fixture_state.sql'],
  prepareRequires: ['publishingDataAccess'],
  inject: ['publishingDatabase','publishingDataAccess','teamseedConfig','installedWorkspaceIdentity'],
  async apply(ctx) {
    const { teamseedConfig: config, installedWorkspaceIdentity: identity, publishingDatabase: pool } = ctx;
    const { sessions } = identity;
    const installation = await loadInstallation(ctx.publishingDataAccess, pool, config);
    const contracts = loadContracts();
    ctx.provide('teamseedContracts', contracts);
    ctx.provide('teamseedBrowserSessions', sessions);
    ctx.provide('teamseedInstallation', installation);
    ctx.provide('teamseedPrincipals', createCooperativePrincipals(ctx.publishingDataAccess, config, identity, sessions, installation.workspaceId, pool, ctx));
  },
  readiness(ctx) {
    return async () => { await loadInstallation(ctx.publishingDataAccess, ctx.publishingDatabase, ctx.teamseedConfig); };
  },
  async prepare(transaction, ctx) {
    const config = readLocalConfig();
    const workspace = await prepareInstallation(ctx.publishingDataAccess, transaction, config);
    await ctx.publishingDataAccess.identityConnections.provision(transaction, workspace.id, config.brokers);
  },
});

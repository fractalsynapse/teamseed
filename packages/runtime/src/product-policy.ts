import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { teamSeedPageContext } from './request-context.ts';
import { cooperativeTransport } from './transport-policy.ts';

import { cooperativeSignIn } from '../../access/src/cooperative-sign-in.ts';
import { bundledKeycloakAdmin } from '../../access/src/bundled-keycloak-admin.ts';
import { requireInstallationWorkspace } from './installation.ts';


export default definePlugin({
  provides: ['workspaceTransport', 'workspaceSignIn'],
  inputs: ['./../../access/src', './../../founding/src', './../../governance/src', './../../knowledge/src', './../../progress/src', './../../publication/src', './', './../../ui/src', './../../workspace/src'],
  catalogs: { sitemap: '../../ui/specs/sitemap.yaml', openapi: '../specs/openapi.yaml', mcp: '../specs/mcp.yaml' },
  inject: ['teamseedConfig','teamseedInstallation','publishingDatabase','teamseedPrincipals','publishingDataAccess',
    'browserSessionStorage','oidcHandoffs','browserIdentity','browserSignIn','accountWorkflows','teamseedBrowserSessions','identityAccounts','identityRealmPresentation','teamseedContracts'],
  async apply(ctx) {
    const admin = bundledKeycloakAdmin(ctx.teamseedConfig);
    const brand = admin && ctx.identityRealmPresentation(register => ctx.effect(register), admin, async () =>
      (await requireInstallationWorkspace(ctx.publishingDataAccess, ctx.publishingDatabase)).name);
    const [handlers] = await Promise.all([cooperativeSignIn(ctx, ctx.teamseedConfig), brand]);
    ctx.provide('workspaceSignIn', handlers);
    ctx.provide('workspaceTransport', cooperativeTransport(ctx, ctx.teamseedConfig));
  },
  requestContext(ctx) { return teamSeedPageContext(ctx, ctx.teamseedConfig); },
});

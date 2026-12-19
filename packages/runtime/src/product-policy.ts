import { definePlugin, defineTransportPolicy, type NativeHandler } from '@fractalsynapse/treeseed/sdk';
import { teamSeedPageContext } from './request-context.ts';
import { teamSeedTransport } from './transport-policy.ts';

import { cooperativeSignIn, cooperativeSignInRoutes } from '../../access/src/cooperative-sign-in.ts';
import { bundledKeycloakAdmin } from '../../access/src/bundled-keycloak-admin.ts';
import { requireInstallationWorkspace } from './installation.ts';


const signInBindings = new WeakMap<object, Readonly<Record<string, NativeHandler>>>();

export default definePlugin({
  inputs: ['./../../access/src', './../../founding/src', './../../governance/src', './../../knowledge/src', './../../progress/src', './../../publication/src', './', './../../ui/src', './../../workspace/src'],
  catalogs: { sitemap: '../../ui/specs/sitemap.yaml', openapi: '../specs/openapi.yaml', mcp: '../specs/mcp.yaml' },
  inject: ['teamseedConfig','teamseedInstallation','publishingDatabase','teamseedPrincipals','publishingDataAccess',
    'browserSessionStorage','oidcHandoffs','browserIdentity','browserSignIn','accountWorkflows','teamseedBrowserSessions','identityAccounts','identityRealmPresentation','teamseedContracts'],
  native: cooperativeSignInRoutes,
  async apply(ctx) {
    const admin = bundledKeycloakAdmin(ctx.teamseedConfig);
    const brand = admin && ctx.identityRealmPresentation(register => ctx.effect(register), admin, async () =>
      (await requireInstallationWorkspace(ctx.publishingDataAccess, ctx.publishingDatabase)).name);
    const [handlers] = await Promise.all([cooperativeSignIn(ctx, ctx.teamseedConfig), brand]);
    signInBindings.set(ctx, handlers);
  },
  nativeHandlers(ctx) { return signInBindings.get(ctx)!; },
  transport(ctx) { return defineTransportPolicy(teamSeedTransport(ctx, ctx.teamseedConfig)); },
  requestContext(ctx) { return teamSeedPageContext(ctx, ctx.teamseedConfig); },
});

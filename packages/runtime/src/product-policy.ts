import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { teamSeedPageContext } from './request-context.ts';
import { cooperativeTransport } from './transport-policy.ts';

import { cooperativeSignInPolicy } from '../../access/src/cooperative-sign-in.ts';


export default definePlugin({
  provides: ['workspaceTransport', 'workspaceSignInPolicy'],
  inputs: ['./../../access/src', './../../founding/src', './../../governance/src', './../../knowledge/src', './../../progress/src', './../../publication/src', './', './../../ui/src', './../../workspace/src'],
  catalogs: { sitemap: '../../ui/specs/sitemap.yaml', openapi: '../specs/openapi.yaml', mcp: '../specs/mcp.yaml' },
  inject: ['teamseedConfig','teamseedInstallation','publishingDatabase','teamseedPrincipals','publishingDataAccess',
    'teamseedBrowserSessions','workspaceRecovery','workspaceIdentityConnections','teamseedContracts'],
  apply(ctx) {
    ctx.provide('workspaceSignInPolicy', cooperativeSignInPolicy(ctx));
    ctx.provide('workspaceTransport', cooperativeTransport(ctx, ctx.teamseedConfig));
  },
  requestContext(ctx) { return teamSeedPageContext(ctx, ctx.teamseedConfig); },
});

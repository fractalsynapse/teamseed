import { definePlugin, defineTransportPolicy } from '@fractalsynapse/treeseed/sdk';
import { teamSeedPageContext } from './request-context.ts';
import { teamSeedTransport } from './transport-policy.ts';

export default definePlugin({
  inputs: ['./../../access/src', './../../founding/src', './../../governance/src', './../../knowledge/src', './../../progress/src', './../../publication/src', './', './../../ui/src', './../../workspace/src'],
  catalogs: {sitemap: './../../ui/specs/sitemap.yaml', openapi: './../specs/openapi.yaml', mcp: './../specs/mcp.yaml'},
  inject: ['teamseedConfig','teamseedInstallation','teamseedPool','teamseedPrincipals','publishingDataAccess'],
  transport(ctx) { return defineTransportPolicy(teamSeedTransport(ctx, ctx.teamseedConfig)); },
  requestContext(ctx) { return teamSeedPageContext(ctx, ctx.teamseedConfig); },
});

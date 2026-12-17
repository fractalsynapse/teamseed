import { definePlugin, defineTransportPolicy } from '@fractalsynapse/treeseed/sdk';
import { teamSeedPageContext } from './request-context.ts';
import { teamSeedTransport } from './transport-policy.ts';

export default definePlugin({
  mount() {},
  transport(ctx) { return defineTransportPolicy(teamSeedTransport(ctx, ctx.teamseedConfig)); },
  requestContext(ctx) { return teamSeedPageContext(ctx, ctx.teamseedConfig); },
});

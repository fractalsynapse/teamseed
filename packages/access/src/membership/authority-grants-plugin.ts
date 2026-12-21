import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { cooperativeAuthorityPolicy } from '../authority.ts';

export default definePlugin({
  provides: ['capabilityGrantPolicy'],
  inject: ['publishingDataAccess'],
  apply(ctx) {
    ctx.provide('capabilityGrantPolicy', cooperativeAuthorityPolicy(ctx.publishingDataAccess, workspace =>
      ctx.get('cooperativeParticipantSource')?.directory?.(workspace) ?? new Map()));
  },
});

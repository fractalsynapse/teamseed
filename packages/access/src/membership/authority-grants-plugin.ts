import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { CapabilityGrantOperations } from '@fractalsynapse/treeseed/workspace/capability-grant-operations';
import type { Principal } from '../principal.ts';
import { authorityGrants } from '../authority.ts';

export default definePlugin({
  provides: ['capabilityGrantPolicy'],
  inject: ['teamseedPool', 'publishingDataAccess'],
  apply(ctx) {
    const policy: CapabilityGrantOperations<Principal> = authorityGrants(ctx.publishingDataAccess, ctx.teamseedPool);
    ctx.provide('capabilityGrantPolicy', policy);
  },
});

import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { changeBrandImage, readBrandImage } from './branding.ts';
import type { BrandSlot } from '../../runtime/src/presentation.ts';

export default definePlugin({
  inject: ['teamseedPool','teamseedConfig','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.teamseedPool;
    const config = ctx.teamseedConfig;
    return { ctx, pool, config };
  }, {
      getPublicBrandAsset: ({ ctx, pool }) => ({ path }) => readBrandImage(ctx.publishingDataAccess, pool, path.asset as BrandSlot, String(path.digest)),
      saveOrganizationBrandAsset: ({ ctx, pool, config }) => participantOperation(({ path, query, body }, principal, key) =>
          changeBrandImage(ctx.publishingDataAccess, pool, config, principal, path.asset as BrandSlot, Number(query.expectedRevision), key, body as Buffer)),
      removeOrganizationBrandAsset: ({ ctx, pool, config }) => participantOperation(({ path, query }, principal, key) =>
          changeBrandImage(ctx.publishingDataAccess, pool, config, principal, path.asset as BrandSlot, Number(query.expectedRevision), key)),
    }),
});

import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { changeBrandImage, readBrandImage } from './branding.ts';
import type { BrandSlot } from '../../runtime/src/presentation.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const config = ctx.teamseedConfig;
    return {
      getPublicBrandAsset: ({ path }) => readBrandImage(ctx.publishingDataAccess, pool, path.asset as BrandSlot, String(path.digest)),
      saveOrganizationBrandAsset: participantOperation(({ path, query, body }, principal, key) =>
          changeBrandImage(ctx.publishingDataAccess, pool, config, principal, path.asset as BrandSlot, Number(query.expectedRevision), key, body as Buffer)),
      removeOrganizationBrandAsset: participantOperation(({ path, query }, principal, key) =>
          changeBrandImage(ctx.publishingDataAccess, pool, config, principal, path.asset as BrandSlot, Number(query.expectedRevision), key)),
    };
  },
});

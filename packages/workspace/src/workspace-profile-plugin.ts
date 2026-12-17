import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { readPublicProfile } from '../../runtime/src/installation.ts';
import { readOrganizationSettings, saveOrganizationSettings, type OrganizationSettingsInput } from './organization.ts';

export default definePlugin({
  inject: ['teamseedPool','teamseedConfig','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.teamseedPool;
    const config = ctx.teamseedConfig;
    return { ctx, pool, config };
  }, {
      getPublicWorkspaceProfile: ({ ctx, pool, config }) => () => readPublicProfile(ctx.publishingDataAccess, pool, config),
      getOrganizationSettings: ({ ctx, pool, config }) => participantOperation((_input, principal) => readOrganizationSettings(ctx.publishingDataAccess, pool, config, principal)),
      saveOrganizationSettings: ({ ctx, pool, config }) => participantOperation(({ body }, principal, key) => saveOrganizationSettings(ctx.publishingDataAccess, pool, config, principal, body as OrganizationSettingsInput, key)),
    }),
});

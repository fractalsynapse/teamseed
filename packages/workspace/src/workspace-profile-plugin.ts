import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { readPublicProfile } from '../../runtime/src/installation.ts';
import { readOrganizationSettings, saveOrganizationSettings, type OrganizationSettingsInput } from './organization.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const config = ctx.teamseedConfig;
    return {
      getPublicWorkspaceProfile: () => readPublicProfile(ctx.publishingDataAccess, pool, config),
      getOrganizationSettings: participantOperation((_input, principal) => readOrganizationSettings(ctx.publishingDataAccess, pool, config, principal)),
      saveOrganizationSettings: participantOperation(({ body }, principal, key) => saveOrganizationSettings(ctx.publishingDataAccess, pool, config, principal, body as OrganizationSettingsInput, key)),
    };
  },
});

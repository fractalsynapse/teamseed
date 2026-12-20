import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { WorkspaceSessionPolicy } from '@fractalsynapse/treeseed/identity/workspace-account';
import { identityOrganizationLabel, readCooperativeAccount } from '../../access/src/identity-management.ts';
import type { Principal } from '../../access/src/principal.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { cooperativeSessionDetails } from './workspace-session.ts';

export default definePlugin({
  provides: ['workspaceSessionPolicy'],
  inject: ['accountWorkflows', 'publishingDataAccess', 'workspaceNoticeFeed'],
  apply(ctx) {
    const { publishingDataAccess: data, accountWorkflows } = ctx;
    const policy: WorkspaceSessionPolicy<Principal, Awaited<ReturnType<typeof readCooperativeAccount>>> = {
      unavailable: unavailableRecord,
      account: (db, actor) => readCooperativeAccount(data, accountWorkflows.readParticipantAccount, db, actor),
      async identityFields(db, actor, identity) {
        const label = identity.provider === 'platfolio' ? await identityOrganizationLabel(data, db, actor, identity.id) : undefined;
        return label ? { organizationLabel: label } : {};
      },
      details: (db, actor, account) => cooperativeSessionDetails(data, ctx.workspaceNoticeFeed, db, actor, account),
    };
    ctx.provide('workspaceSessionPolicy', policy);
  },
});

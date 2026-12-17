import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { membershipOperation } from './operation.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { Principal } from '../principal.ts';
import { acceptInvitation, createInvitation, getInvitation, listInvitationOrganizationOptions, listInvitations, retryInvitationAccountSetup, revokeInvitation } from './invitations.ts';
import { listInvitationChambers } from './chamber-registry.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const referenceTime = (now: Date) => visualReferenceTime() ?? now;
    return {
      listInvitationChambers: membershipOperation(({ query }, actor) => listInvitationChambers(pool, actor, query)),
      listInvitations: membershipOperation(({ query }, actor, now) => listInvitations(pool, actor, query, referenceTime(now), false)),
      getInvitation: membershipOperation(({ path }, actor, now) => getInvitation(pool, actor, String(path.invitationId), referenceTime(now))),
      acceptInvitation: membershipOperation(({ path, body }, actor, now, key) =>
          acceptInvitation(ctx.publishingDataAccess, pool, actor, String(path.invitationId), body as Parameters<typeof acceptInvitation>[4], key, referenceTime(now))),
      listManagedInvitations: membershipOperation(({ query }, actor, now) => listInvitations(pool, actor, query, referenceTime(now), true)),
      listInvitationOrganizationOptions: membershipOperation(({ query }, actor, now) => listInvitationOrganizationOptions(pool, actor, query, referenceTime(now))),
      createInvitation: membershipOperation(({ body }, actor, now, key) => createInvitation(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createInvitation>[3], key, referenceTime(now))),
      revokeInvitation: membershipOperation(({ path, body }, actor, now, key) => revokeInvitation(ctx.publishingDataAccess, pool, actor, String(path.invitationId), body as Parameters<typeof revokeInvitation>[4], key, referenceTime(now))),
      retryInvitationAccountSetup: membershipOperation(({ path, body }, actor, now, key) =>
          retryInvitationAccountSetup(ctx.publishingDataAccess, pool, actor, String(path.invitationId), body as Parameters<typeof retryInvitationAccountSetup>[4], key, referenceTime(now))),
    };
  },
});

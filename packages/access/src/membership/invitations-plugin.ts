import { membershipOperation } from './operation.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { Principal } from '../principal.ts';
import { acceptInvitation, createInvitation, getInvitation, listInvitationOrganizationOptions, listInvitations, retryInvitationAccountSetup, revokeInvitation } from './invitations.ts';
import { listInvitationChambers } from './chamber-registry.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.publishingDatabase;
    const referenceTime = (now: Date) => visualReferenceTime() ?? now;
    return { ctx, pool, referenceTime };
  }, {
      listInvitationChambers: ({ pool }) => membershipOperation(({ query }, actor) => listInvitationChambers(pool, actor, query)),
      listInvitations: ({ ctx, pool, referenceTime }) => membershipOperation(({ query }, actor, now) => listInvitations(ctx.publishingDataAccess, pool, actor, query, referenceTime(now), false)),
      getInvitation: ({ ctx, pool, referenceTime }) => membershipOperation(({ path }, actor, now) => getInvitation(ctx.publishingDataAccess, pool, actor, String(path.invitationId), referenceTime(now))),
      acceptInvitation: ({ ctx, pool, referenceTime }) => membershipOperation(({ path, body }, actor, now, key) =>
          acceptInvitation(ctx.publishingDataAccess, pool, actor, String(path.invitationId), body as Parameters<typeof acceptInvitation>[4], key, referenceTime(now))),
      listManagedInvitations: ({ ctx, pool, referenceTime }) => membershipOperation(({ query }, actor, now) => listInvitations(ctx.publishingDataAccess, pool, actor, query, referenceTime(now), true)),
      listInvitationOrganizationOptions: ({ ctx, pool, referenceTime }) => membershipOperation(({ query }, actor, now) => listInvitationOrganizationOptions(ctx.publishingDataAccess, pool, actor, query, referenceTime(now))),
      createInvitation: ({ ctx, pool, referenceTime }) => membershipOperation(({ body }, actor, now, key) => createInvitation(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createInvitation>[3], key, referenceTime(now))),
      revokeInvitation: ({ ctx, pool, referenceTime }) => membershipOperation(({ path, body }, actor, now, key) => revokeInvitation(ctx.publishingDataAccess, pool, actor, String(path.invitationId), body as Parameters<typeof revokeInvitation>[4], key, referenceTime(now))),
      retryInvitationAccountSetup: ({ ctx, pool, referenceTime }) => membershipOperation(({ path, body }, actor, now, key) =>
          retryInvitationAccountSetup(ctx.publishingDataAccess, pool, actor, String(path.invitationId), body as Parameters<typeof retryInvitationAccountSetup>[4], key, referenceTime(now))),
    }),
});

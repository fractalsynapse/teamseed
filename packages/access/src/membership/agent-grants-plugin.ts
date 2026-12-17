import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { membershipOperation } from './operation.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { retainedGrantReviews } from '../../../governance/src/proposal-lists.ts';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import { participantName } from '../local-accounts.ts';
import type { Principal } from '../principal.ts';
import { createAgentGrant, listAgentGrants, revokeAgentGrant } from '../agent-grants.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const referenceTime = (now: Date) => visualReferenceTime() ?? now;
    return {
      listAgentGrants: membershipOperation(async ({ query }, actor, now) => {
          const at = referenceTime(now);
          const page = await listAgentGrants(pool, actor, query, at);
          const links = await retainedGrantReviews(ctx.publishingDataAccess, pool, actor, page.items.filter(({ revokedAt }) => revokedAt).map(({ id }) => id), at);
          return { ...page, items: page.items.map((grant) => {
            const sponsorLabel = participantName(grant.sponsorId);
            const retainedProposalReviews = links.get(grant.id);
            return { ...grant, ...(sponsorLabel ? { sponsorLabel } : {}), ...(retainedProposalReviews ? { retainedProposalReviews } : {}) };
          }) };
      }),
      createAgentGrant: membershipOperation(({ body }, actor, now, key) =>
          createAgentGrant(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createAgentGrant>[3], key, referenceTime(now))),
      revokeAgentGrant: membershipOperation(({ path, body }, actor, now, key) =>
          revokeAgentGrant(ctx.publishingDataAccess, pool, actor, String(path.grantId), body as Parameters<typeof revokeAgentGrant>[4], key, referenceTime(now))),
    };
  },
});

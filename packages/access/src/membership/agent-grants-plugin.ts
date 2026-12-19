import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { SponsoredGrantOperations } from '@fractalsynapse/treeseed/identity/sponsored-grant-operations';
import { retainedGrantReviews } from '../../../governance/src/proposal-lists.ts';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import { participantName } from '../local-accounts.ts';
import type { Principal } from '../principal.ts';
import { createAgentGrant, listAgentGrants, revokeAgentGrant } from '../agent-grants.ts';

export default definePlugin({
  provides: ['sponsoredGrantPolicy'],
  inject: ['publishingDatabase', 'publishingDataAccess'],
  apply(ctx) {
    const { publishingDatabase: pool, publishingDataAccess: data } = ctx;
    const policy: SponsoredGrantOperations<Principal> = {
      unavailable: unavailableRecord,
      referenceTime: now => visualReferenceTime() ?? now,
      async list(actor, query, at) {
        const page = await listAgentGrants(data, pool, actor, query, at);
        const links = await retainedGrantReviews(data, pool, actor, page.items.filter(({ revokedAt }) => revokedAt).map(({ id }) => id), at);
        return { ...page, items: page.items.map(grant => {
          const sponsorLabel = participantName(grant.sponsorId);
          const retainedProposalReviews = links.get(grant.id);
          return { ...grant, ...(sponsorLabel ? { sponsorLabel } : {}), ...(retainedProposalReviews ? { retainedProposalReviews } : {}) };
        }) };
      },
      create: (actor, body, key, at) => createAgentGrant(data, pool, actor, body, key, at),
      revoke: (actor, id, body, key, at) => revokeAgentGrant(data, pool, actor, id, body, key, at),
    };
    ctx.provide('sponsoredGrantPolicy', policy);
  },
});

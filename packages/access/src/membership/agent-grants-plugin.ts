import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { SponsoredGrantExtension } from '@fractalsynapse/treeseed/identity/sponsored-grant-operations';
import { retainedGrantReviews } from '../../../governance/src/proposal-lists.ts';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import { participantName } from '../local-accounts.ts';
import type { Principal } from '../principal.ts';
import { cooperativeSponsoredGrantPolicy } from '../agent-grants.ts';

export default definePlugin({
  provides: ['sponsoredGrantPolicy'],
  inject: ['publishingDataAccess'],
  apply(ctx) {
    const { publishingDataAccess: data } = ctx;
    const policy: SponsoredGrantExtension<Principal> = {
      ...cooperativeSponsoredGrantPolicy(data),
      unavailable: unavailableRecord,
      referenceTime: now => visualReferenceTime() ?? now,
      async project(pool, actor, items, at) {
        const links = await retainedGrantReviews(data, pool, actor, items.filter(({ revokedAt }) => revokedAt).map(({ id }) => id), at);
        return items.map(grant => {
          const sponsorLabel = participantName(grant.sponsorId);
          const retainedProposalReviews = links.get(grant.id);
          return { ...grant, ...(sponsorLabel ? { sponsorLabel } : {}), ...(retainedProposalReviews ? { retainedProposalReviews } : {}) };
        });
      },
    };
    ctx.provide('sponsoredGrantPolicy', policy);
  },
});

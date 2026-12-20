import { membershipOperation } from './operation.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { Principal } from '../principal.ts';
import { decideMembership, listMemberships } from './memberships.ts';
import { getMembershipReview } from './review.ts';
import { getMembershipOutcome } from './outcomes.ts';
import { requestMembership } from './requests.ts';
import { recordMembershipAdmissionEvidence } from './managed-admission.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.publishingDatabase;
    const referenceTime = (now: Date) => visualReferenceTime() ?? now;
    return { ctx, pool, referenceTime };
  }, {
      getMembershipOutcome: ({ ctx, pool }) => membershipOperation(({ path }, actor) => getMembershipOutcome(ctx.publishingDataAccess, pool, actor, String(path.membershipId), String(path.outcomeId))),
      requestMembership: ({ ctx, pool }) => membershipOperation(({ body }, actor, now, key) => requestMembership(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof requestMembership>[3], key, now)),
      listMemberships: ({ ctx, pool }) => membershipOperation(({ query }, actor) => listMemberships(ctx.publishingDataAccess, pool, actor, query)),
      recordMembershipAdmissionEvidence: ({ ctx, pool, referenceTime }) => membershipOperation(({ path, body }, actor, now, key) => recordMembershipAdmissionEvidence(ctx.publishingDataAccess, pool, actor,
          String(path.membershipId), body as Parameters<typeof recordMembershipAdmissionEvidence>[4], key, referenceTime(now))),
      getMembership: ({ ctx, pool, referenceTime }) => membershipOperation(({ path }, actor, now) => getMembershipReview(ctx.publishingDataAccess, pool, actor, String(path.membershipId), referenceTime(now))),
      decideMembership: ({ ctx, pool }) => membershipOperation(({ path, body }, actor, _now, key) => decideMembership(ctx.publishingDataAccess, pool, actor, String(path.membershipId), body as Parameters<typeof decideMembership>[4], key, visualReferenceTime())),
    }),
});

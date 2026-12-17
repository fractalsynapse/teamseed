import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { membershipOperation } from './operation.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { Principal } from '../principal.ts';
import { decideMembership, listMemberships } from './memberships.ts';
import { getMembershipReview } from './review.ts';
import { getMembershipOutcome } from './outcomes.ts';
import { requestMembership } from './requests.ts';
import { recordMembershipAdmissionEvidence } from './managed-admission.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const referenceTime = (now: Date) => visualReferenceTime() ?? now;
    return {
      getMembershipOutcome: membershipOperation(({ path }, actor) => getMembershipOutcome(ctx.publishingDataAccess, pool, actor, String(path.membershipId), String(path.outcomeId))),
      requestMembership: membershipOperation(({ body }, actor, now, key) => requestMembership(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof requestMembership>[3], key, now)),
      listMemberships: membershipOperation(({ query }, actor) => listMemberships(pool, actor, query)),
      recordMembershipAdmissionEvidence: membershipOperation(({ path, body }, actor, now, key) => recordMembershipAdmissionEvidence(ctx.publishingDataAccess, pool, actor,
          String(path.membershipId), body as Parameters<typeof recordMembershipAdmissionEvidence>[4], key, referenceTime(now))),
      getMembership: membershipOperation(({ path }, actor, now) => getMembershipReview(ctx.publishingDataAccess, pool, actor, String(path.membershipId), referenceTime(now))),
      decideMembership: membershipOperation(({ path, body }, actor, _now, key) => decideMembership(ctx.publishingDataAccess, pool, actor, String(path.membershipId), body as Parameters<typeof decideMembership>[4], key, visualReferenceTime())),
    };
  },
});

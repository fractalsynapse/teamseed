import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { membershipOperation } from './operation.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { Principal } from '../principal.ts';
import { listDirectAdmissionOptions, recordDirectMembershipAdmission } from './direct-admission.ts';
import { getMembershipSubject, listMembershipSubjects, type SubjectKey } from './subjects.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const config = ctx.teamseedConfig;
    const referenceTime = (now: Date) => visualReferenceTime() ?? now;
    return {
      listMembershipSubjects: membershipOperation(({ query }, actor, now) => listMembershipSubjects(pool, actor, query, referenceTime(now))),
      getMembershipSubject: membershipOperation(({ path }, actor, now) => getMembershipSubject(pool, actor, path as SubjectKey, referenceTime(now))),
      listDirectAdmissionOptions: membershipOperation(({ path }, actor, now) =>
          listDirectAdmissionOptions(ctx.publishingDataAccess, pool, actor, path as SubjectKey, referenceTime(now), config.admissionConnections)),
      recordDirectMembershipAdmission: membershipOperation(({ body }, actor, _now, key) =>
          recordDirectMembershipAdmission(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof recordDirectMembershipAdmission>[3], key,
            config.admissionConnections, visualReferenceTime())),
    };
  },
});

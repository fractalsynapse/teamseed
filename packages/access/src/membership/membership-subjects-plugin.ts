import { membershipOperation } from './operation.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { visualReferenceTime } from '../../../runtime/src/visual-reference-time.ts';
import type { Principal } from '../principal.ts';
import { listDirectAdmissionOptions, recordDirectMembershipAdmission } from './direct-admission.ts';
import { getMembershipSubject, listMembershipSubjects, type SubjectKey } from './subjects.ts';

export default definePlugin({
  inject: ['publishingDatabase','teamseedConfig','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.publishingDatabase;
    const config = ctx.teamseedConfig;
    const referenceTime = (now: Date) => visualReferenceTime() ?? now;
    return { ctx, pool, config, referenceTime };
  }, {
      listMembershipSubjects: ({ ctx, pool, referenceTime }) => membershipOperation(({ query }, actor, now) => listMembershipSubjects(ctx.publishingDataAccess, pool, actor, query, referenceTime(now))),
      getMembershipSubject: ({ ctx, pool, referenceTime }) => membershipOperation(({ path }, actor, now) => getMembershipSubject(ctx.publishingDataAccess, pool, actor, path as SubjectKey, referenceTime(now))),
      listDirectAdmissionOptions: ({ ctx, pool, config, referenceTime }) => membershipOperation(({ path }, actor, now) =>
          listDirectAdmissionOptions(ctx.publishingDataAccess, pool, actor, path as SubjectKey, referenceTime(now), config.admissionConnections)),
      recordDirectMembershipAdmission: ({ ctx, pool, config }) => membershipOperation(({ body }, actor, _now, key) =>
          recordDirectMembershipAdmission(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof recordDirectMembershipAdmission>[3], key,
            config.admissionConnections, visualReferenceTime())),
    }),
});

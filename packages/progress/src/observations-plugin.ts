import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { getObservation, listObservations, recordObservation } from './observations.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.publishingDatabase;
    const now = () => visualReferenceTime() ?? new Date();
    return { ctx, pool, now };
  }, {
      listObservations: ({ ctx, pool, now }) => participantOperation(({ path, query }, actor) => listObservations(ctx.publishingDataAccess, pool, actor, String(path.measureId), query, now())),
      getObservation: ({ ctx, pool, now }) => participantOperation(({ path }, actor) => getObservation(ctx.publishingDataAccess, pool, actor, String(path.measureId), String(path.observationId), now())),
      recordObservation: ({ ctx, pool, now }) => participantOperation(({ body, path }, actor, key, channel) =>
          recordObservation(ctx.publishingDataAccess, pool, actor, String(path.measureId), body as Parameters<typeof recordObservation>[4], key, now(), channel)),
    }),
});

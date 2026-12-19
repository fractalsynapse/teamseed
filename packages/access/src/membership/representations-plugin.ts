import { membershipOperation } from './operation.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../principal.ts';
import { createRepresentation, listRepresentations, listRepresentativeOptions, revokeRepresentation } from './representations.ts';

export default definePlugin({
  inject: ['publishingDatabase','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.publishingDatabase;
    return { ctx, pool };
  }, {
      listRepresentativeOptions: ({ ctx, pool }) => membershipOperation(({ query, path }, actor) => listRepresentativeOptions(ctx.publishingDataAccess, pool, actor, String(path.membershipId), query)),
      listRepresentations: ({ pool }) => membershipOperation(({ query }, actor) => listRepresentations(pool, actor, query)),
      createRepresentation: ({ ctx, pool }) => membershipOperation(({ body }, actor, _now, key) => createRepresentation(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createRepresentation>[3], key)),
      revokeRepresentation: ({ ctx, pool }) => membershipOperation(({ path, body }, actor, _now, key) => revokeRepresentation(ctx.publishingDataAccess, pool, actor, String(path.representationId), body as Parameters<typeof revokeRepresentation>[4], key)),
    }),
});

import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { membershipOperation } from './operation.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../principal.ts';
import { createRepresentation, listRepresentations, listRepresentativeOptions, revokeRepresentation } from './representations.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    return {
      listRepresentativeOptions: membershipOperation(({ query, path }, actor) => listRepresentativeOptions(pool, actor, String(path.membershipId), query)),
      listRepresentations: membershipOperation(({ query }, actor) => listRepresentations(pool, actor, query)),
      createRepresentation: membershipOperation(({ body }, actor, _now, key) => createRepresentation(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createRepresentation>[3], key)),
      revokeRepresentation: membershipOperation(({ path, body }, actor, _now, key) => revokeRepresentation(ctx.publishingDataAccess, pool, actor, String(path.representationId), body as Parameters<typeof revokeRepresentation>[4], key)),
    };
  },
});

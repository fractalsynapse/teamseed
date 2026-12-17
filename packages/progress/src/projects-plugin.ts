import type { OperationHandler } from '@fractalsynapse/treeseed/operations';
import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { createProject, getProject, listProjects, updateProject } from './projects.ts';

export default definePlugin({
  mount() {},
  operations(ctx): Record<string, OperationHandler<Principal>> {
    const pool = ctx.teamseedPool;
    const now = () => visualReferenceTime() ?? new Date();
    return {
      listProjects: participantOperation(({ query }, actor) => listProjects(ctx.publishingDataAccess, pool, actor, query, now())),
      getProject: participantOperation(({ path }, actor) => getProject(ctx.publishingDataAccess, pool, actor, String(path.projectId), now())),
      createProject: participantOperation(({ body }, actor, key) =>
          createProject(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createProject>[3], key)),
      updateProject: participantOperation(({ path, body }, actor, key) =>
          updateProject(ctx.publishingDataAccess, pool, actor, String(path.projectId), body as Parameters<typeof updateProject>[4], key, now())),
    };
  },
});

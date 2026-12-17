import { participantOperation } from '../../runtime/src/operations.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import type { Principal } from '../../access/src/principal.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { createProject, getProject, listProjects, updateProject } from './projects.ts';

export default definePlugin({
  inject: ['teamseedPool','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const pool = ctx.teamseedPool;
    const now = () => visualReferenceTime() ?? new Date();
    return { ctx, pool, now };
  }, {
      listProjects: ({ ctx, pool, now }) => participantOperation(({ query }, actor) => listProjects(ctx.publishingDataAccess, pool, actor, query, now())),
      getProject: ({ ctx, pool, now }) => participantOperation(({ path }, actor) => getProject(ctx.publishingDataAccess, pool, actor, String(path.projectId), now())),
      createProject: ({ ctx, pool }) => participantOperation(({ body }, actor, key) =>
          createProject(ctx.publishingDataAccess, pool, actor, body as Parameters<typeof createProject>[3], key)),
      updateProject: ({ ctx, pool, now }) => participantOperation(({ path, body }, actor, key) =>
          updateProject(ctx.publishingDataAccess, pool, actor, String(path.projectId), body as Parameters<typeof updateProject>[4], key, now())),
    }),
});

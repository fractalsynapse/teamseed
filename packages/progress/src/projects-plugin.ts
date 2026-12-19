import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { ProjectOperations } from '@fractalsynapse/treeseed/workspace/project-operations';
import type { Principal } from '../../access/src/principal.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { createProject, getProject, listProjects, updateProject } from './projects.ts';

export default definePlugin({
  provides: ['workspaceProjectPolicy'],
  inject: ['publishingDatabase', 'publishingDataAccess'],
  apply(ctx) {
    const { publishingDatabase: pool, publishingDataAccess: data } = ctx;
    const now = () => visualReferenceTime() ?? new Date();
    const policy: ProjectOperations<Principal> = {
      unavailable: unavailableRecord,
      list: (actor, query) => listProjects(data, pool, actor, query, now()),
      get: (actor, id) => getProject(data, pool, actor, id, now()),
      create: (actor, input, key) => createProject(data, pool, actor, input, key),
      update: (actor, id, patch, key) => updateProject(data, pool, actor, id, patch, key, now()),
    };
    ctx.provide('workspaceProjectPolicy', policy);
  },
});

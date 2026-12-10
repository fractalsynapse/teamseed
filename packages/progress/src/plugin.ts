import type { Context } from 'cordis';
import type { Principal } from '../../access/src/principal.ts';
import type { OperationChannel, OperationInput } from '../../runtime/src/operations.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { createMeasure, getMeasure, listMeasureStrategyOptions, listMeasures } from './measures.ts';
import { getObservation, listObservations, recordObservation } from './observations.ts';
import { getProgressUpdate, listProgressUpdates, recordProgressUpdate } from './updates.ts';
import { createProject, getProject, listProjects, listProjectStrategies, saveStrategyProjectLink, updateProject } from './projects.ts';

export const progressPlugin = {
  inject: ['teamseedOperations', 'teamseedPool'],
  apply(ctx: Context) {
    const pool = ctx.teamseedPool;
    const now = () => visualReferenceTime() ?? new Date();
    function register(id: string, run: (input: OperationInput, actor: Principal, key: string, channel: OperationChannel) => unknown) {
      ctx.effect(() => ctx.teamseedOperations.register(id, (input, actor, channel) => {
        if (!actor) throw unavailableRecord();
        return run(input, actor, String(input.header['Idempotency-Key'] ?? ''), channel);
      }));
    }
    register('listMeasureStrategyOptions', ({ query }, actor) => listMeasureStrategyOptions(pool, actor, query));
    register('listMeasures', ({ query }, actor) => listMeasures(pool, actor, query, now()));
    register('getStrategyProgress', ({ query, path }, actor) => listMeasures(pool, actor, { ...query, strategyId: String(path.strategyId) }, now()));
    register('getMeasure', ({ path }, actor) => getMeasure(pool, actor, String(path.measureId), now()));
    register('createMeasure', ({ body, path }, actor, key, channel) =>
      createMeasure(pool, actor, String(path.strategyId), body as Parameters<typeof createMeasure>[3], key, new Date(), channel));
    register('listObservations', ({ path, query }, actor) => listObservations(pool, actor, String(path.measureId), query, now()));
    register('getObservation', ({ path }, actor) => getObservation(pool, actor, String(path.measureId), String(path.observationId), now()));
    register('recordObservation', ({ body, path }, actor, key, channel) =>
      recordObservation(pool, actor, String(path.measureId), body as Parameters<typeof recordObservation>[3], key, now(), channel));
    register('listProgressUpdates', ({ query }, actor) => listProgressUpdates(pool, actor, query, now()));
    register('getProgressUpdate', ({ path }, actor) => getProgressUpdate(pool, actor, String(path.documentId), String(path.updateId), now()));
    register('recordProgressUpdate', ({ body, path }, actor, key, channel) =>
      recordProgressUpdate(pool, actor, String(path.documentId), body as Parameters<typeof recordProgressUpdate>[3], key,
        now(), channel));
    register('listProjects', ({ query }, actor) => listProjects(pool, actor, query, now()));
    register('getProject', ({ path }, actor) => getProject(pool, actor, String(path.projectId), now()));
    register('listProjectStrategies', ({ path, query }, actor) => listProjectStrategies(pool, actor, String(path.projectId), query, now()));
    register('createProject', ({ body }, actor, key) =>
      createProject(pool, actor, body as Parameters<typeof createProject>[2], key));
    register('updateProject', ({ path, body }, actor, key) =>
      updateProject(pool, actor, String(path.projectId), body as Parameters<typeof updateProject>[3], key, now()));
    register('saveStrategyProjectLink', ({ path, body }, actor, key) =>
      saveStrategyProjectLink(pool, actor, String(path.strategyId), String(path.projectId), body as Parameters<typeof saveStrategyProjectLink>[4], key, now()));
  },
};

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Context } from 'cordis';
import { loadContracts } from '../../contracts/src/approved.ts';
import { createOperations } from '../../runtime/src/operations.ts';
import { progressPlugin } from '../src/plugin.ts';

test('the progress plugin mounts each locked project operation', async () => {
  const ctx = new Context();
  const operations = createOperations(loadContracts());
  ctx.provide('teamseedOperations', operations);
  ctx.provide('teamseedPool', { query() { throw new Error('Registration must not query the database.'); } });
  const runtime = ctx.use(progressPlugin);
  try {
    await runtime;
    for (const id of ['listProjects', 'createProject', 'getProject', 'updateProject', 'listProjectStrategies', 'saveStrategyProjectLink']) {
      assert(operations.has(id), id);
    }
  } finally {
    await ctx.fiber.dispose();
  }
});

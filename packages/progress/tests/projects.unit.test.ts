import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Context } from 'cordis';
import { resolveLockedProfile } from '@fractalsynapse/treeseed/profile';
import { fileURLToPath } from 'node:url';
import projects from '@fractalsynapse/treeseed/workspace/project-operations';
import { workspaceProjectReads } from '@fractalsynapse/treeseed/workspace/project-reader';
import { namedChoiceErrors } from '../../access/src/named-choices.ts';
import projectLinks from '../src/project-links-plugin.ts';

test('TreeSeed binds projects while TeamSeed contributes project strategy links', async () => {
  const profile = await resolveLockedProfile(fileURLToPath(new URL('../../../profiles/cooperative/cordis.yml', import.meta.url)));
  const ctx = new Context();
  ctx.provide('publishingDatabase', { query() { throw new Error('Registration must not query the database.'); } });
  ctx.provide('publishingDataAccess', { projects: workspaceProjectReads });
  ctx.provide('workspaceProjectPolicy', { errors: namedChoiceErrors });
  try {
    for (const [owner, plugin, expected] of [
      ['workspace-project-operations', projects, ['listProjects', 'getProject', 'createProject', 'updateProject']],
      ['teamseed-project-links', projectLinks, ['listProjectStrategies', 'saveStrategyProjectLink']],
    ] as const) {
      assert.deepEqual(profile.operations.filter(operation => operation.owner === owner).map(operation => operation.id), expected);
      assert.deepEqual(Object.keys(plugin.operations!.bind(ctx, {})), expected);
    }
  } finally {
    await ctx.fiber.dispose();
  }
});

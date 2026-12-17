import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Context } from 'cordis';
import { resolveLockedProfile } from '@fractalsynapse/treeseed/profile';
import { fileURLToPath } from 'node:url';
import projects from '../src/projects-plugin.ts';
import projectLinks from '../src/project-links-plugin.ts';

test('projects and project links contribute their own locked operations', async () => {
  const profile = await resolveLockedProfile(fileURLToPath(new URL('../../../profiles/cooperative/cordis.yml', import.meta.url)));
  const ctx = new Context();
  ctx.provide('teamseedPool', { query() { throw new Error('Registration must not query the database.'); } });
  try {
    for (const [owner, plugin, expected] of [
      ['teamseed-projects', projects, ['listProjects', 'getProject', 'createProject', 'updateProject']],
      ['teamseed-project-links', projectLinks, ['listProjectStrategies', 'saveStrategyProjectLink']],
    ] as const) {
      assert.deepEqual(profile.operations.filter(operation => operation.owner === owner).map(operation => operation.id), expected);
      assert.deepEqual(Object.keys(plugin.operations!.bind(ctx, {})), expected);
    }
  } finally {
    await ctx.fiber.dispose();
  }
});

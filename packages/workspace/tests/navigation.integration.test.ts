import { OperationProblem } from '../../runtime/src/problem.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import { supplierFixture } from '../../../tests/fixtures/supplier-onboarding.ts';
import { searchWorkspace } from '../src/search.ts';
import { teamDirectory } from '../src/teams.ts';
import type { Principal } from '../../access/src/principal.ts';

const skip = process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1';
const employee: Principal = {
  kind: 'human', id: 'employee-author', workspaceId: supplierFixture().workspace,
  teamIds: ['team_operations', 'team_supplier_operations'], capabilities: ['workspace:read', 'knowledge:read', 'progress:read'],
};
const supplier = { ...employee, id: 'supplier-delegate', teamIds: ['team_supplier_operations'] };

test('search only returns visible editions and cannot replay a cursor under different filters or authority', { skip }, async () => {
  const pool = await createTestPool();
  const at = new Date();
  try {
    const privateHit = await searchWorkspace(publishing, pool, employee, { q: 'handoff procedure', teamId: 'team_operations' }, at);
    assert.deepEqual(privateHit.items.map(({ target }) => target.versionId), ['ver_supplier_review_handoff_1']);
    assert.deepEqual(await searchWorkspace(publishing, pool, supplier, { q: 'handoff procedure' }, at), { items: [], nextCursor: null });
    const measure = await searchWorkspace(publishing, pool, employee, { q: 'Application review time', kind: 'measure', edition: 'draft' }, at);
    assert.equal(measure.items[0].target.id, 'measure_supplier_review_duration');
    const strategyMeasures = await searchWorkspace(publishing, pool, employee, { q: 'Supplier onboarding', kind: 'measure' }, at);
    assert.ok(strategyMeasures.items.some(({ target }) => target.id === measure.items[0].target.id));
    const versions = await searchWorkspace(publishing, pool, employee, { q: 'Supplier onboarding', kind: 'document', edition: 'any', limit: 100 }, at);
    assert.deepEqual(versions.items.filter(({ target }) => target.id === 'doc_supplier_onboarding' &&
      (target.versionId === 'ver_supplier_onboarding_3' || target.versionId === 'ver_supplier_onboarding_2'))
      .map(({ target }) => target.versionId), ['ver_supplier_onboarding_3', 'ver_supplier_onboarding_2']);
    const { nextCursor } = await searchWorkspace(publishing, pool, employee, { q: 'supplier', limit: 1 }, at);
    assert.ok(nextCursor);
    await assert.rejects(searchWorkspace(publishing, pool, supplier, { q: 'supplier', cursor: nextCursor, limit: 1 }, at), { status: 400 });
    await assert.rejects(searchWorkspace(publishing, pool, employee, { q: 'supplier', cursor: nextCursor, edition: 'historical', limit: 1 }, at), { status: 400 });
  } finally {
    await pool.end();
  }
});

test('team visibility applies before pagination and denied detail does not expose a team', { skip }, async () => {
  const pool = await createTestPool();
  const directory = teamDirectory(publishing, pool);
  const errors = {
    invalidCursor: () => new OperationProblem(400, 'invalid_input', 'The cursor is invalid.'),
    unavailable: () => new OperationProblem(503, 'unavailable', 'Teams are unavailable.'),
  };
  try {
    assert.deepEqual((await directory.page(supplier, { limit: 1 }, errors)).items.map(({ id }) => id), ['team_supplier_operations']);
    await assert.rejects(directory.get(supplier, 'team_operations'), { status: 404 });
    const page = await directory.page(employee, { limit: 1 }, errors);
    assert.ok(page.nextCursor);
    await assert.rejects(directory.page(supplier, { limit: 1, cursor: page.nextCursor }, errors), { status: 400 });
    assert.deepEqual((await directory.page(employee, { limit: 1, cursor: page.nextCursor }, errors)).items.map(({ id }) => id), ['team_supplier_operations']);
  } finally {
    await pool.end();
  }
});

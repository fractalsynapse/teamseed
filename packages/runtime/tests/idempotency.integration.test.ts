import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { PoolClient } from 'pg';
import { commitIntent, IdempotencyConflict } from '../src/idempotency.ts';
import { createTestPool, publishing } from './selected-test-database.ts';

test('PostgreSQL commits a write and its retry receipt together', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run the integration suite in the isolated Compose project.');
  const pool = await createTestPool();
  const workspace = `test_${randomUUID()}`;
  const intent = {
    workspaceId: workspace, actorId: 'integration', operationId: 'fixture_test', targetId: 'fixture',
    idempotencyKey: 'concurrent', normalizedInput: { target: 10, unit: 'days' },
  };
  const insert = async (transaction: PoolClient) => {
    await transaction.query('INSERT INTO local_fixture_manifests (workspace_id, manifest) VALUES ($1, $2)', [workspace, intent.normalizedInput]);
    return { id: workspace };
  };
  const allow = async () => {};

  try {
    await assert.rejects(commitIntent(publishing, pool, intent, {
      authorize: allow,
      async execute(transaction) {
        await insert(transaction);
        throw new Error('operation interrupted');
      },
    }), /operation interrupted/);
    assert.equal((await pool.query('SELECT 1 FROM local_fixture_manifests WHERE workspace_id=$1', [workspace])).rowCount, 0);
    assert.equal((await pool.query('SELECT 1 FROM idempotent_writes WHERE workspace_id=$1', [workspace])).rowCount, 0);

    const actions = { authorize: allow, execute: insert };
    const [first, replay] = await Promise.all([
      commitIntent(publishing, pool, intent, actions),
      commitIntent(publishing, pool, { ...intent, normalizedInput: { unit: 'days', target: 10 } }, actions),
    ]);
    assert.deepEqual(first, replay);
    await assert.rejects(commitIntent(publishing, pool, { ...intent, normalizedInput: { target: 15, unit: 'days' } }, actions), IdempotencyConflict);
    await assert.rejects(commitIntent(publishing, pool, intent, {
      ...actions, authorize: async () => { throw new Error('access revoked'); },
    }), /access revoked/);
    assert.equal((await pool.query('SELECT 1 FROM idempotent_writes WHERE workspace_id=$1', [workspace])).rowCount, 1);
  } finally {
    try {
      await pool.query('DELETE FROM idempotent_writes WHERE workspace_id=$1', [workspace]);
      await pool.query('DELETE FROM local_fixture_manifests WHERE workspace_id=$1', [workspace]);
    } finally {
      await pool.end();
    }
  }
});

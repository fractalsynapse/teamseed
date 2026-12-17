import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { readLocalConfig } from '../../runtime/src/local-config.ts';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import { changeIdentityConnection } from '../src/identity-connections.ts';
import type { Principal } from '../src/principal.ts';

test('broker settings must match the deployed adapter before they can be saved', {
  skip: process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1',
}, async () => {
  const pool = await createTestPool();
  const id = `connection_${randomUUID()}`;
  const workspaceId = `workspace_${randomUUID()}`;
  const actor: Principal = { id: 'governance-operator', workspaceId, kind: 'human', teamIds: [], capabilities: ['identity:admin'] };
  const issuer = 'https://identity.example.invalid/realms/platfolio-local';
  const clientId = 'teamseed-broker';
  const credentialRef = 'platfolio_broker_secret';
  const config = readLocalConfig({
    TEAMSEED_OIDC_ISSUER: 'https://identity.example.invalid/realms/teamseed',
    TEAMSEED_OIDC_BROKERS: JSON.stringify({ platfolio: { issuer, clientId, credentialRef, label: 'Platfolio' } }),
  });
  const settings = { issuer, clientId, credentialRef, expectedRevision: 1 };
  const save = (values = settings, key = randomUUID()) => changeIdentityConnection(publishing, pool, actor, id,
    { operation: 'saveIdentityConnection', settings: values }, key, config);

  try {
    await pool.query(`INSERT INTO identity_connections (id, workspace_id, provider, issuer, client_id, credential_ref, state, enabled)
      VALUES ($1,$2,'platfolio',$3,$4,$5,'verified',TRUE)`, [id, workspaceId, issuer, clientId, credentialRef]);
    await assert.rejects(save({ ...settings, credentialRef: 'unprovisioned_reference' }), { status: 422 });
    await assert.rejects(save({ ...settings, issuer: 'https://other.example.invalid/realm' }), { status: 422 });
    await assert.rejects(save({ ...settings, clientId: 'unprovisioned-client' }), { status: 422 });

    const key = randomUUID();
    const saved = await save(settings, key);
    assert.deepEqual(saved, { id, provider: 'platfolio', issuer, clientId, revision: 2, state: 'configured', checkedAt: null });
    assert.deepEqual(await save(settings, key), saved);
    assert.equal((await pool.query('SELECT enabled FROM identity_connections WHERE id = $1', [id])).rows[0].enabled, false);
  } finally {
    await pool.query('DELETE FROM idempotent_writes WHERE workspace_id = $1', [workspaceId]);
    await pool.query('DELETE FROM work_events WHERE workspace_id = $1', [workspaceId]);
    await pool.query('DELETE FROM identity_connections WHERE id = $1', [id]);
    await pool.end();
  }
});

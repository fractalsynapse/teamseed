import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Principal } from '../../access/src/principal.ts';
import { requireInstallationWorkspace } from '../../runtime/src/installation.ts';
import { readLocalConfig } from '../../runtime/src/local-config.ts';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import { readOrganizationSettings, saveOrganizationSettings } from '../src/organization.ts';

test('one settings revision, audit event and retry receipt commit across concurrent operators', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run this test in the isolated Compose audit.');
  const pool = await createTestPool();
  const config = readLocalConfig();
  try {
    const workspace = await requireInstallationWorkspace(publishing, pool);
    const workspaceId = workspace.id;
    const actor: Principal = { id: 'settings-test-operator', workspaceId, kind: 'human', teamIds: [], capabilities: ['authority:admin'] };
    const alternate = { ...actor, id: 'settings-test-alternate' };
    const before = await readOrganizationSettings(publishing, pool, config, actor);
    const key = randomUUID();
    const input = { name: '  Riverbend Cooperative  ', publicReaderMode: 'built_in' as const, expectedRevision: before.revision };
    const sameIntent = () => saveOrganizationSettings(publishing, pool, config, actor, input, key);
    const concurrent = await Promise.allSettled([sameIntent(), sameIntent(),
      saveOrganizationSettings(publishing, pool, config, alternate, { ...input, name: 'Alternate Cooperative' }, randomUUID())]);
    const committed = await readOrganizationSettings(publishing, pool, config, actor);
    try {
      assert.equal(committed.revision, before.revision + 1);
      const winners = concurrent.filter(({ status }) => status === 'fulfilled');
      assert.equal(winners.length, committed.profile.name === 'Riverbend Cooperative' ? 2 : 1);
      for (const result of concurrent) {
        if (result.status === 'fulfilled') assert.deepEqual(result.value, committed);
        else assert.equal(result.reason.code, 'version_conflict');
      }
      const { rows: events } = await pool.query(`SELECT revision, actor_id, name, public_reader_mode FROM organization_settings_events
        WHERE workspace_id = $1 AND revision > $2`, [workspaceId, before.revision]);
      const winner = committed.profile.name === 'Riverbend Cooperative' ? actor.id : alternate.id;
      assert.deepEqual(events, [{ revision: committed.revision, actor_id: winner, name: committed.profile.name, public_reader_mode: 'built_in' }]);
      const receipts = await pool.query(`SELECT 1 FROM idempotent_writes WHERE workspace_id = $1 AND actor_id = ANY($2)
        AND operation_id = 'saveOrganizationSettings' AND (result->>'revision')::integer = $3`, [workspaceId, [actor.id, alternate.id], committed.revision]);
      assert.equal(receipts.rowCount, 1);
      await assert.rejects(saveOrganizationSettings(publishing, pool, config, { ...actor, workspaceCapabilities: [] }, input, key), { code: 'not_authorized' });
    } finally {
      await saveOrganizationSettings(publishing, pool, config, actor, {
        name: before.profile.name, publicReaderMode: before.profile.publicReaderMode, expectedRevision: committed.revision,
      }, randomUUID());
    }
  } finally { await pool.end(); }
});

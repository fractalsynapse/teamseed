import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPool } from '../../runtime/src/postgres.ts';
import type { Principal } from '../../access/src/principal.ts';
import { readBooks } from '../src/books.ts';
import { projectEdition, projectRelationships } from '../src/projection.ts';

test('PostgreSQL preserves historical wording and exact parent pins as the governing edition advances', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run the integration suite in the isolated Compose project.');
  const pool = createPool();
  const principal: Principal = { id: 'employee-author', kind: 'human', workspaceId: 'ws_fractal_synapse', teamIds: [], capabilities: ['knowledge:read'] };
  const id = 'doc_supplier_onboarding';
  try {
    const then = await readBooks(pool, principal, new Date('2026-10-15T12:00:00Z'));
    const now = await readBooks(pool, principal, new Date('2026-11-10T12:00:00Z'));
    assert.equal(then.effective(id)?.id, 'ver_supplier_onboarding_2');
    const inForce = now.effective(id);
    const prior = now.exact(id, 'ver_supplier_onboarding_2');
    assert.ok(inForce && prior);
    assert.equal(inForce.id, 'ver_supplier_onboarding_3');
    const history = projectEdition(now, now.book(id), prior);
    assert.equal(history.status, 'historical');
    assert.match(history.bodyMarkdown, /20 business days/);
    assert.equal(history.ogsm?.parent?.versionId, 'ver_supplier_participation_1');
    assert.equal(projectRelationships(now, inForce, 'current').parent?.versionId, 'ver_improve_supplier_participation_1');

    const otherWorkspace = await readBooks(pool, { ...principal, workspaceId: 'hidden_workspace' }, now.at);
    assert.throws(() => otherWorkspace.book(id), /record is unavailable/);
  } finally {
    await pool.end();
  }
});

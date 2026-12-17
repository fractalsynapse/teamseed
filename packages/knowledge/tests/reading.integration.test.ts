import assert from 'node:assert/strict';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import type { Principal } from '../../access/src/principal.ts';
import { readBooks } from '../src/books.ts';
import { projectEdition, projectRelationships } from '../src/projection.ts';

test('PostgreSQL preserves historical wording and exact parent pins as the governing edition advances', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run the integration suite in the isolated Compose project.');
  const pool = await createTestPool();
  const principal: Principal = { id: 'employee-author', kind: 'human', workspaceId: 'ws_fractal_synapse', teamIds: [], capabilities: ['knowledge:read'] };
  const id = 'doc_supplier_onboarding';
  try {
    const then = await readBooks(publishing, pool, principal, new Date('2026-10-15T12:00:00Z'));
    const now = await readBooks(publishing, pool, principal, new Date('2026-11-10T12:00:00Z'));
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

    const otherWorkspace = await readBooks(publishing, pool, { ...principal, workspaceId: 'hidden_workspace' }, now.at);
    assert.throws(() => otherWorkspace.book(id), /record is unavailable/);
  } finally {
    await pool.end();
  }
});

test('a later parent changes current traversal without changing authored historical pins', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run the integration suite in the isolated Compose project.');
  const pool = await createTestPool();
  const connection = await pool.connect();
  const namespace = randomUUID();
  const objective = `${namespace}_objective`;
  const goal = `${namespace}_goal`;
  const first = `${objective}_1`;
  const second = `${objective}_2`;
  const child = `${goal}_1`;
  const principal: Principal = { id: 'fixture', kind: 'human', workspaceId: namespace, teamIds: [], capabilities: ['knowledge:read'] };
  try {
    await connection.query('BEGIN');
    await connection.query(`INSERT INTO documents (id, workspace_id, document_type, title, visibility)
      VALUES ($1,$3,'objective','Objective','organization'), ($2,$3,'goal','Goal','organization')`, [objective, goal, namespace]);
    for (const [id, document, number, date] of [[first, objective, 1, '2026-01-01'], [second, objective, 2, '2026-03-01'], [child, goal, 1, '2026-02-01']] as const) {
      const content = { title: document === goal ? 'Goal' : 'Objective', bodyMarkdown: 'Fixture body.', summary: 'Fixture.', measureTargets: [],
        links: document === goal ? [{ relation: 'serves_objective', target: { type: 'document', id: objective, versionId: first } }] : [] };
      await connection.query('INSERT INTO document_editions (id, document_id, number, created_at, content) VALUES ($1,$2,$3,$4,$5)', [id, document, number, date, content]);
      await connection.query('WITH fixture(version_id,document_id,decision_id,effective_at) AS (VALUES ($1,$2,$3,$4)), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING', [id, document, `${id}_decision`, date]);
    }
    const snapshot = await readBooks(publishing, connection, principal, new Date('2026-04-01T00:00:00Z'));
    const goalEdition = snapshot.exact(goal, child);
    const oldParent = snapshot.exact(objective, first);
    const currentParent = snapshot.effective(objective);
    assert.ok(goalEdition && oldParent && currentParent);
    assert.equal(projectRelationships(snapshot, goalEdition, 'current').parent?.versionId, second);
    assert.equal(projectRelationships(snapshot, goalEdition, 'exact').parent?.versionId, first);
    assert.deepEqual(projectRelationships(snapshot, currentParent, 'exact').children, []);
    assert.deepEqual(projectRelationships(snapshot, oldParent, 'exact').children.map((section) => section.versionId), [child]);
  } finally {
    await connection.query('ROLLBACK').finally(() => connection.release());
    await pool.end();
  }
});

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Principal } from '../../access/src/principal.ts';
import { listAuditEvents } from '../../governance/src/argument-audit.ts';
import { recordProgressUpdate } from '../../progress/src/updates.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import { queuedNoticeDelivery } from '@fractalsynapse/treeseed/workspace/notice-feed';
import { workEventNoticeSource } from '../../runtime/src/work-events.ts';

const projectPendingNotices = queuedNoticeDelivery(workEventNoticeSource);
import { getNoticePreferences, listNotices, markNoticeRead, saveNoticePreferences, unreadNoticeCount } from '../src/notices.ts';

test('queued notices survive failure, project once, and remain scoped on reads and retries', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const pool = await createTestPool();
  const workspaceId = `notice_${randomUUID()}`;
  const documentId = `${workspaceId}_goal`, versionId = `${documentId}_v1`;
  const actor: Principal = { workspaceId, id: 'reporter', kind: 'human', teamIds: ['reporting-team'],
    capabilities: ['account:read', 'account:write', 'audit:read', 'knowledge:read', 'progress:read', 'progress:update'] };
  const other = { ...actor, id: 'other', teamIds: [] };
  try {
    await pool.query("INSERT INTO workspaces (id, name) VALUES ($1, 'Acceptance cooperative')", [workspaceId]);
    await pool.query('INSERT INTO library_cursor_keys (workspace_id) VALUES ($1)', [workspaceId]);
    await pool.query(`INSERT INTO documents (id, workspace_id, document_type, title, visibility, team_id)
      VALUES ($1,$2,'goal','Reporting goal','team','reporting-team')`, [documentId, workspaceId]);
    await pool.query(`INSERT INTO document_editions (id, document_id, number, created_at, author_id, content)
      VALUES ($1,$2,1,now(),$3,'{"title":"Goal","summary":"Test goal","bodyMarkdown":"Approved.","measureTargets":[],"links":[]}')`,
    [versionId, documentId, actor.id]);
    await pool.query('WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ($1,$2,$3,now())), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING', [documentId, versionId, `${versionId}_decision`]);

    const key = randomUUID(), input = { versionId, title: 'Private results', note: 'Report to the team.', evidence: [] };
    const update = await recordProgressUpdate(publishing, pool, actor, documentId, input, key);
    assert.deepEqual(await recordProgressUpdate(publishing, pool, actor, documentId, input, key), update);
    assert.deepEqual((await listNotices(publishing, pool, actor, {})).items, []);
    assert.deepEqual((await listAuditEvents(publishing, pool, actor, {})).items.map(({ target }) => target), [{ kind: 'progress_update', id: update.id, versionId }]);
    assert.deepEqual((await listAuditEvents(publishing, pool, other, {})).items, []);
    await assert.rejects(inTransaction(pool, async (transaction) => {
      assert.equal(await projectPendingNotices(transaction, workspaceId), 1);
      throw new Error('Simulated interruption');
    }), /Simulated interruption/);
    assert.deepEqual((await listNotices(publishing, pool, actor, {})).items, []);
    assert.equal((await Promise.all([projectPendingNotices(pool, workspaceId), projectPendingNotices(pool, workspaceId)])).reduce((sum, count) => sum + count), 1);
    const inbox = (await listNotices(publishing, pool, actor, {})).items;
    assert.equal(inbox.length, 1);
    assert.equal(inbox[0].path, update.path);
    assert.equal(inbox[0].readAt, null);
    assert.equal(await unreadNoticeCount(publishing, pool, actor), 1);
    assert.equal(await unreadNoticeCount(publishing, pool, other), 0);
    assert.deepEqual((await listNotices(publishing, pool, other, {})).items, []);
    await assert.rejects(markNoticeRead(publishing, pool, other, inbox[0].id, randomUUID()), { status: 404 });

    const readKey = randomUUID();
    const read = await markNoticeRead(publishing, pool, actor, inbox[0].id, readKey);
    assert.ok(read.readAt);
    assert.equal(await unreadNoticeCount(publishing, pool, actor), 0);
    assert.deepEqual(await markNoticeRead(publishing, pool, actor, inbox[0].id, readKey), read);
    assert.deepEqual(await markNoticeRead(publishing, pool, actor, inbox[0].id, randomUUID()), read);
    const original = await getNoticePreferences(pool, actor);
    await saveNoticePreferences(publishing, pool, actor, { enabledTopics: [] }, randomUUID());
    assert.deepEqual((await listNotices(publishing, pool, actor, {})).items, []);
    await assert.rejects(markNoticeRead(publishing, pool, actor, inbox[0].id, readKey), { status: 404 });
    assert.deepEqual(await getNoticePreferences(pool, other), original);
    await saveNoticePreferences(publishing, pool, actor, original, randomUUID());
    assert.deepEqual((await listNotices(publishing, pool, actor, {})).items, [read]);
  } finally { await pool.end(); }
});

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Principal } from '../../access/src/principal.ts';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import { createMeasure } from '../src/measures.ts';
import { getProgressUpdate, listProgressUpdates, recordProgressUpdate } from '../src/updates.ts';

test('reports retain historical editions, scope, evidence, and attribution across adoption and grant changes', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const pool = await createTestPool();
  const workspaceId = `updates_${randomUUID()}`;
  const actor: Principal = { id: 'reporting-operator', kind: 'human', workspaceId, teamIds: ['reporting-team'],
    capabilities: ['knowledge:read', 'progress:read', 'progress:manage', 'progress:update'] };
  const reader = { ...actor, id: 'reader', teamIds: [] };
  const goal = `goal_${workspaceId}`, strategy = `strategy_${workspaceId}`, evidenceDoc = `report_${workspaceId}`;
  const start = new Date('2026-11-18T12:00:00Z'), change = new Date('2026-11-25T12:00:00Z');
  const later = new Date('2026-11-26T12:00:00Z');
  const grantId = `grant_${workspaceId}`;
  const agent: Principal = { ...actor, id: 'sponsored-drafter', kind: 'agent', grants: [{ id: grantId, sponsorId: actor.id,
    scopes: actor.capabilities, teamId: null, targetIds: [goal, strategy, evidenceDoc], visibleTeams: actor.teamIds }] };
  async function edition(documentId: string, number: number, effectiveAt?: Date) {
    const id = `${documentId}_${number}`;
    await pool.query(`INSERT INTO document_editions (id, document_id, number, created_at, author_id, content)
      VALUES ($1,$2,$3,$4,$5,'{"title":"Record","summary":"Review evidence","bodyMarkdown":"Text","links":[],"measureTargets":[]}')`,
    [id, documentId, number, start, actor.id]);
    if (effectiveAt) await pool.query('WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ($1,$2,$3,$4)), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING', [documentId, id, `decision_${id}`, effectiveAt]);
    return id;
  }
  try {
    await pool.query("INSERT INTO workspaces (id, name) VALUES ($1, 'Acceptance cooperative')", [workspaceId]);
    await pool.query('INSERT INTO library_cursor_keys (workspace_id) VALUES ($1)', [workspaceId]);
    await pool.query(`INSERT INTO documents (id, workspace_id, document_type, title, team_id, visibility)
      VALUES ($1,$4,'goal','Goal',NULL,'organization'),($2,$4,'strategy','Strategy',NULL,'organization'),($3,$4,'report','Report','reporting-team','team')`,
    [goal, strategy, evidenceDoc, workspaceId]);
    await pool.query(`INSERT INTO agent_grants (id, workspace_id, agent_id, sponsor_id, scopes, target_ids, expires_at)
      VALUES ($1,$2,$3,$4,$5,$6,now() + interval '1 hour')`, [grantId, workspaceId, agent.id, actor.id, actor.capabilities, [goal, strategy, evidenceDoc]]);

    const registration = { title: 'Review time', unit: 'days' };
    const measureKey = randomUUID();
    const reportOnly = { ...agent, grants: agent.grants!.map((grant) => ({ ...grant, scopes: ['progress:update'] })) };
    await assert.rejects(createMeasure(publishing, pool, reportOnly, strategy, registration, randomUUID(), later), { status: 404 });
    const measure = await createMeasure(publishing, pool, agent, strategy, registration, measureKey, later);
    assert.equal(measure.target, null);
    assert.deepEqual(await createMeasure(publishing, pool, agent, strategy, registration, measureKey, later), measure);
    const goalV1 = await edition(goal, 1, start);
    const draft = await edition(goal, 2);
    const goalV3 = await edition(goal, 3, change);
    const strategyV1 = await edition(strategy, 1, start);
    const evidenceVersion = await edition(evidenceDoc, 1, start);
    const future = await edition(goal, 4, new Date('2026-11-27T12:00:00Z'));

    const key = randomUUID();
    const input = { versionId: goalV1, title: 'First results', note: 'Four reviews met their target.',
      evidence: [{ type: 'document' as const, id: evidenceDoc, versionId: evidenceVersion }] };
    await assert.rejects(recordProgressUpdate(publishing, pool, actor, goal, { ...input, versionId: draft }, randomUUID(), later), { status: 422 });
    await assert.rejects(recordProgressUpdate(publishing, pool, actor, goal, { ...input, versionId: future }, randomUUID(), later), { status: 422 });
    await assert.rejects(recordProgressUpdate(publishing, pool, actor, goal, { ...input, versionId: strategyV1 }, randomUUID(), later), { status: 404 });
    await assert.rejects(recordProgressUpdate(publishing, pool, reader, goal, input, randomUUID(), later), { status: 404 });
    const first = await recordProgressUpdate(publishing, pool, agent, goal, input, key, later);
    assert.equal(first.versionId, goalV1);
    assert.equal(first.sponsorId, actor.id);
    assert.equal(first.actorId, agent.id);
    assert.deepEqual(await recordProgressUpdate(publishing, pool, agent, goal, input, key, later), first);
    await assert.rejects(recordProgressUpdate(publishing, pool, agent, goal, { ...input, note: 'Revised results.' }, key, later), { status: 409 });
    const second = await recordProgressUpdate(publishing, pool, actor, goal, { ...input, versionId: goalV3 }, randomUUID(), later);
    const third = await recordProgressUpdate(publishing, pool, actor, strategy, { ...input, versionId: strategyV1 }, randomUUID(), start);
    const ordered = [first, second].sort((left, right) => left.id < right.id ? 1 : -1);
    const initial = await listProgressUpdates(publishing, pool, actor, { documentId: goal, limit: 1 }, later);
    assert.deepEqual(initial.items, [ordered[0]]);
    assert.ok(initial.nextCursor);
    assert.deepEqual((await listProgressUpdates(publishing, pool, actor, { documentId: goal, limit: 1, cursor: initial.nextCursor }, later)).items, [ordered[1]]);
    await assert.rejects(listProgressUpdates(publishing, pool, actor, { documentId: strategy, limit: 1, cursor: initial.nextCursor }, later), { status: 400 });
    await assert.rejects(listProgressUpdates(publishing, pool, actor, { versionId: goalV1 }, later), { status: 400 });
    assert.deepEqual((await listProgressUpdates(publishing, pool, actor, { documentId: goal, versionId: goalV1 }, later)).items, [first]);
    assert.deepEqual((await listProgressUpdates(publishing, pool, actor, {}, later)).items, [...ordered, third]);
    assert.deepEqual(await getProgressUpdate(publishing, pool, reader, goal, first.id, later), { ...first, evidence: [] });
    await assert.rejects(getProgressUpdate(publishing, pool, reader, strategy, first.id, later), { status: 404 });
    await pool.query('UPDATE agent_grants SET revoked_at = now() WHERE id = $1', [grantId]);
    await assert.rejects(recordProgressUpdate(publishing, pool, agent, goal, input, key, later), { status: 404 });
    await assert.rejects(createMeasure(publishing, pool, agent, strategy, registration, measureKey, later), { status: 404 });
    assert.deepEqual(await getProgressUpdate(publishing, pool, actor, goal, first.id, later), first);
  } finally { await pool.end(); }
});

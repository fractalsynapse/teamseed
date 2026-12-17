import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Principal } from '../../access/src/principal.ts';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import { createMeasure, getMeasure, listMeasureStrategyOptions, listMeasures } from '../src/measures.ts';
import { getObservation, listObservations, recordObservation } from '../src/observations.ts';

test('a late observation pins the historical measure target and remains accessible by its scoped exact citation', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const pool = await createTestPool();
  const workspaceId = `progress_${randomUUID()}`;
  const documentId = `doc_${workspaceId}`;
  const actor: Principal = { id: 'reporting-operator', kind: 'human', workspaceId, teamIds: ['test-team'],
    capabilities: ['progress:manage', 'progress:update', 'progress:read', 'knowledge:read'] };
  const start = new Date('2026-11-18T14:00:00.000Z');
  const change = new Date('2026-11-25T14:00:00.000Z');
  const later = new Date('2026-11-27T14:00:00.000Z');
  try {
    await pool.query("INSERT INTO workspaces (id, name) VALUES ($1, 'Acceptance cooperative')", [workspaceId]);
    await pool.query('INSERT INTO library_cursor_keys (workspace_id) VALUES ($1)', [workspaceId]);
    await pool.query("INSERT INTO documents (id, workspace_id, document_type, title, visibility, team_id) VALUES ($1,$2,'strategy','Onboarding','team','test-team')",
      [documentId, workspaceId]);
    const registration = { title: ' Application review time ', unit: 'business days', reportingSourceLabel: ' Operations reporting ',
      measurementInstructions: ' Count business days from receipt.\r\nUse the reporting calendar. ' };
    const createKey = randomUUID();
    const measure = await createMeasure(publishing, pool, actor, documentId, registration, createKey, later, 'api');
    assert.equal(measure.title, 'Application review time');
    assert.equal(measure.strategyVersionId, null);
    assert.equal(measure.reportingSourceLabel, 'Operations reporting');
    assert.equal(measure.measurementInstructions, 'Count business days from receipt.\nUse the reporting calendar.');
    assert.equal(measure.registeredVia, 'api');
    assert.deepEqual(await createMeasure(publishing, pool, actor, documentId,
      { ...registration, measurementInstructions: measure.measurementInstructions }, createKey, later, 'mcp'), measure);
    assert.equal(measure.comparisonStatus, 'awaiting_target');
    assert.equal(measure.target, null);
    assert.deepEqual(await createMeasure(publishing, pool, actor, documentId, registration, createKey, later), measure);
    const legacyRegistration = { title: 'No target', unit: 'reviews' };
    const legacyKey = randomUUID();
    const second = await createMeasure(publishing, pool, actor, documentId, legacyRegistration, legacyKey, later);
    assert.equal(second.measurementInstructions, null);
    assert.equal(second.registeredVia, null);
    await pool.query(`UPDATE idempotent_writes SET result = result - 'measurementInstructions' - 'registeredVia'
      WHERE workspace_id = $1 AND operation_id = 'createMeasure' AND idempotency_key = $2`, [workspaceId, legacyKey]);
    assert.deepEqual(await createMeasure(publishing, pool, actor, documentId, legacyRegistration, legacyKey, later, 'mcp'), second);
    async function adopt(number: number, effectiveAt: Date | string, target: string) {
      const versionId = `ver_${workspaceId}_${number}`;
      await pool.query("INSERT INTO document_editions (id, document_id, number, created_at, author_id, content) VALUES ($1,$2,$3,$4,$5,$6)",
        [versionId, documentId, number, effectiveAt, actor.id, JSON.stringify({
          title: 'Onboarding', summary: 'Supplier onboarding', bodyMarkdown: 'Approved strategy.',
          measureTargets: [{ measureId: measure.id, target, comparison: 'at_most' }], links: [],
        })]);
      await pool.query('WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ($1,$2,$3,$4)), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING', [documentId, versionId, `decision_${versionId}`, effectiveAt]);
      return versionId;
    }
    const v3 = await adopt(3, start, '15');
    const v4 = await adopt(4, change, '10');
    const before = new Date(change.getTime() - 1);
    assert.equal((await getMeasure(publishing, pool, actor, measure.id, before)).target, '15');
    assert.equal((await getMeasure(publishing, pool, actor, measure.id, change)).target, '10');
    const key = randomUUID();
    const lateInput = { value: '13.25', observedAt: before.toISOString(), evidence: [{ type: 'document', id: documentId, versionId: v3 }] };
    const late = await recordObservation(publishing, pool, actor, measure.id, lateInput, key, later, 'api');
    assert.equal(late.recordedVia, 'api');
    assert.equal(late.targetAtObservation, '15');
    assert.equal(late.targetComparisonAtObservation, 'at_most');
    assert.equal(late.targetResultAtObservation, 'within_target');
    assert.equal(late.reportingSourceLabelAtObservation, 'Operations reporting');
    assert.equal((await getMeasure(publishing, pool, actor, measure.id, later)).comparisonStatus, 'above_target');
    assert.equal(late.strategyVersionId, v3);
    assert.equal(late.observedAt, before.toISOString());
    assert.equal(late.recordedAt, later.toISOString());
    assert.equal(late.value, '13.25');
    assert.deepEqual(await recordObservation(publishing, pool, actor, measure.id, lateInput, key, later, 'mcp'), late);
    await assert.rejects(recordObservation(publishing, pool, actor, measure.id, { ...lateInput, value: '9' }, key, later), { status: 409 });
    await assert.rejects(recordObservation(publishing, pool, actor, second.id, lateInput, randomUUID(), later), { status: 422 });
    await assert.rejects(async () => recordObservation(publishing, pool, actor, measure.id, { ...lateInput, observedAt: '2026-12-26T12:00:00Z' },
      randomUUID(), later), { status: 422 });
    const atChange = await recordObservation(publishing, pool, actor, measure.id, { value: '11', observedAt: change.toISOString(), evidence: [] }, randomUUID(), later);
    assert.equal(atChange.targetAtObservation, '10');
    assert.equal(atChange.strategyVersionId, v4);
    assert.equal(atChange.targetResultAtObservation, 'above_target');
    assert.equal(atChange.recordedVia, null);
    const current = await getMeasure(publishing, pool, actor, measure.id, later);
    assert.equal(current.target, '10');
    assert.equal(current.registeredVia, 'api');
    assert.deepEqual(current.latestObservation, atChange);
    const page = await listObservations(publishing, pool, actor, measure.id, { limit: 1 }, later);
    assert.deepEqual(page.items, [atChange]);
    assert.ok(page.nextCursor);
    const next = await listObservations(publishing, pool, actor, measure.id, { limit: 1, cursor: page.nextCursor }, later);
    assert.deepEqual(next.items, [late]);
    assert.deepEqual(await getObservation(publishing, pool, actor, measure.id, late.id, later), late);
    await assert.rejects(getObservation(publishing, pool, actor, second.id, late.id, later), { status: 404 });
    const outsider = { ...actor, id: 'unrelated-participant', teamIds: [] };
    await assert.rejects(getObservation(publishing, pool, outsider, measure.id, late.id, later), { status: 404 });
    assert.deepEqual((await listMeasures(publishing, pool, outsider, {}, later)).items, []);
    assert.deepEqual((await listMeasureStrategyOptions(publishing, pool, actor, { q: ' ONBOARDING ' }, later)).items, [{ id: documentId, title: 'Onboarding' }]);
    assert.deepEqual((await listMeasureStrategyOptions(publishing, pool, outsider, {}, later)).items, []);
    await assert.rejects(listMeasureStrategyOptions(publishing, pool, outsider, { strategyId: documentId }, later), { status: 404 });
    const redacted = await getObservation(publishing, pool, { ...actor, capabilities: ['progress:read'] }, measure.id, late.id, later);
    assert.deepEqual(redacted.evidence, []);

    const grantId = `grant_${randomUUID()}`;
    const scopes = ['progress:update', 'progress:read'];
    const sponsored: Principal = { ...actor, id: 'sponsored-drafter', kind: 'agent', capabilities: scopes,
      grants: [{ id: grantId, sponsorId: actor.id, scopes, teamId: 'test-team', targetIds: [documentId], visibleTeams: ['test-team'] }],
    };
    await pool.query(`INSERT INTO agent_grants (id, workspace_id, agent_id, sponsor_id, scopes, team_id, target_ids, expires_at)
      VALUES ($1,$2,$3,$4,$5,'test-team',$6,now() + interval '5 minutes')`, [grantId, workspaceId, sponsored.id, actor.id, scopes, [documentId]]);
    const agentInput = { value: '12.5', observedAt: before.toISOString(), evidence: [] };
    const agentKey = randomUUID();
    const report = await recordObservation(publishing, pool, sponsored, measure.id, agentInput, agentKey, later);
    assert.equal(report.actorId, sponsored.id);
    const { rows: [source] } = await pool.query('SELECT sponsor_id, grant_id FROM strategy_observations WHERE id = $1', [report.id]);
    assert.deepEqual(source, { sponsor_id: actor.id, grant_id: grantId });
    await pool.query('UPDATE agent_grants SET revoked_at = now() WHERE id = $1', [grantId]);
    await assert.rejects(recordObservation(publishing, pool, sponsored, measure.id, agentInput, agentKey, later), { status: 404 });

    const preciseCutoff = '2026-11-26T14:00:00.000500Z';
    const v5 = await adopt(5, preciseCutoff, '9');
    assert.equal((await getMeasure(publishing, pool, actor, measure.id, new Date('2026-11-26T14:00:00.000Z'))).target, '10');
    const preciseInput = { value: '12.5', observedAt: '2026-11-26T14:00:00.000499999Z', evidence: [] };
    const preciseKey = randomUUID();
    const prior = await recordObservation(publishing, pool, actor, measure.id, preciseInput, preciseKey, later);
    assert.equal(prior.targetAtObservation, '10');
    assert.equal(prior.strategyVersionId, v4);
    assert.equal(prior.observedAt, preciseInput.observedAt);
    assert.deepEqual(await recordObservation(publishing, pool, actor, measure.id, {
      ...preciseInput, observedAt: '2026-11-26T14:00:00.0004999990Z',
    }, preciseKey, later), prior);
    const timely = await recordObservation(publishing, pool, actor, measure.id, { ...preciseInput, observedAt: preciseCutoff }, randomUUID(), later);
    assert.equal(timely.strategyVersionId, v5);
    assert.equal(timely.targetAtObservation, '9');
    const older = await recordObservation(publishing, pool, actor, measure.id, {
      ...preciseInput, observedAt: '2026-11-26T14:00:00.000499998Z',
    }, randomUUID(), new Date(later.getTime() + 1));
    assert.equal((await getMeasure(publishing, pool, actor, measure.id, later)).latestObservation?.id, timely.id);
    const afterCutoff = await listObservations(publishing, pool, actor, measure.id, { limit: 1 }, later);
    assert.deepEqual(afterCutoff.items, [timely]);
    assert.ok(afterCutoff.nextCursor);
    const beforeCutoff = await listObservations(publishing, pool, actor, measure.id, { limit: 1, cursor: afterCutoff.nextCursor }, later);
    assert.deepEqual(beforeCutoff.items, [prior]);
    assert.ok(beforeCutoff.nextCursor);
    assert.deepEqual((await listObservations(publishing, pool, actor, measure.id, { limit: 1, cursor: beforeCutoff.nextCursor }, later)).items, [older]);
    assert.deepEqual(await getObservation(publishing, pool, actor, measure.id, prior.id, later), prior);
    await assert.rejects(async () => recordObservation(publishing, pool, actor, measure.id, {
      ...preciseInput, observedAt: later.toISOString().replace(/Z$/, '001Z'),
    }, randomUUID(), later), { status: 422 });
  } finally { await pool.end(); }
});

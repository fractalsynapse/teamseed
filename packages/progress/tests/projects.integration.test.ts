import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { Principal } from '../../access/src/principal.ts';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import { createProject, getProject, listProjects, listProjectStrategies, saveStrategyProjectLink, updateProject } from '../src/projects.ts';
import { getProgressUpdate, listProgressUpdates, recordProgressUpdate } from '../src/updates.ts';

test('project links, visibility, reports and lifecycle stay consistent in PostgreSQL', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const pool = await createTestPool();
  const workspaceId = `projects_${randomUUID()}`;
  const actor: Principal = { id: 'project-operator', workspaceId, kind: 'human', teamIds: ['team_operations'],
    capabilities: ['progress:read', 'progress:manage', 'progress:update'] };
  const scoped: Principal = { ...actor, id: 'scoped-reader', capabilities: ['progress:read'], workspaceCapabilities: [],
    teamCapabilities: { team_operations: ['progress:read'] } };
  const outsider: Principal = { ...scoped, id: 'unrelated-reader', teamIds: [], teamCapabilities: {} };
  const first = workspaceId + '_first', second = workspaceId + '_second', goal = workspaceId + '_goal';
  const now = new Date('2026-12-29T13:15:00Z');
  const input = { title: 'Application intake automation', summary: 'Route complete applications.',
    trackerUrl: 'https://example.invalid/projects/intake', teamId: 'team_operations', overviewMarkdown: '### Scope\n\n- Route intake.' };
  const link = (strategy: string, project: string, contribution: string, sequence = 0) =>
    saveStrategyProjectLink(publishing, pool, actor, strategy, project, { expectedRevision: null, state: 'linked', contribution },
      randomUUID(), new Date(now.getTime() + sequence));
  try {
    await pool.query('INSERT INTO workspaces (id,name) VALUES ($1,$2)', [workspaceId, 'Integration cooperative']);
    await publishing.workspaces.saveWorkspaceGroup(pool, workspaceId, { id: 'team_operations', name: 'Operations', description: '' }, 0);
    await pool.query('INSERT INTO library_cursor_keys (workspace_id) VALUES ($1)', [workspaceId]);
    for (const [id, title, kind, team] of [[first, 'Supplier onboarding', 'strategy', 'team_operations'],
      [second, 'Membership quality', 'strategy', 'team_supplier_operations'], [goal, 'Participation', 'goal', null]]) {
      await pool.query("INSERT INTO documents (id,workspace_id,document_type,title,team_id,visibility) VALUES ($1,$2,$3,$4,$5,'organization')",
        [id, workspaceId, kind, title, team]);
      await pool.query(`INSERT INTO document_editions (id,document_id,number,created_at,author_id,content)
        VALUES ($1,$2,1,$3,$4,$5::jsonb)`, [id + '_v1', id, now, actor.id,
        JSON.stringify({ title, summary: 'Purpose', bodyMarkdown: 'Scope', links: [], measureTargets: [] })]);
      await pool.query('WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ($1,$2,$3,$4)), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING',
        [id, id + '_v1', id + '_decision', now]);
    }

    const createKey = randomUUID();
    const project = await createProject(publishing, pool, actor, input, createKey);
    assert.equal(project.revision, 1);
    assert.deepEqual(await createProject(publishing, pool, actor, input, createKey), project);
    await assert.rejects(getProject(publishing, pool, scoped, project.id, now), { status: 404 });
    await assert.rejects(createProject(publishing, pool, scoped, input, randomUUID()), { status: 403 });
    await assert.rejects(getProject(publishing, pool, { ...actor, workspaceId: workspaceId + '_other' }, project.id, now), { status: 404 });
    assert.equal((await getProject(publishing, pool, actor, project.id, now)).overviewMarkdown, input.overviewMarkdown);

    const extra = await createProject(publishing, pool, actor, { ...input, title: 'Supplier status dashboard' }, randomUUID());
    const directory = await listProjects(publishing, pool, actor, { limit: 1, query: '  A  ' }, now);
    assert.deepEqual(directory.items.map(item => item.project.id), [project.id]);
    assert.equal(directory.items[0].project.overviewMarkdown, undefined);
    assert.ok(directory.nextCursor);
    assert.deepEqual((await listProjects(publishing, pool, actor, { limit: 1, query: 'a', cursor: directory.nextCursor }, now))
      .items.map(item => item.project.id), [extra.id]);
    await assert.rejects(listProjects(publishing, pool, actor, { limit: 1, query: 'supplier', cursor: directory.nextCursor }, now), { status: 400 });

    const primary = await link(first, project.id, 'Route complete applications to a named reviewer.');
    await link(first, extra.id, 'Show application status.', 1);
    await link(second, project.id, 'Validate applications for consistency.', 2);
    assert.equal((await listProjects(publishing, pool, actor, { strategyId: first }, now)).items.length, 2);
    assert.deepEqual((await listProjectStrategies(publishing, pool, actor, project.id, {}, now)).items.map(item => item.title),
      ['Membership quality', 'Supplier onboarding']);
    const chronological = await listProjectStrategies(publishing, pool, actor, project.id, { order: 'link_added', limit: 1 }, now);
    assert.deepEqual(chronological.items.map(item => item.title), ['Supplier onboarding']);
    assert.ok(chronological.nextCursor);
    assert.deepEqual((await listProjectStrategies(publishing, pool, actor, project.id, { order: 'link_added', limit: 1, cursor: chronological.nextCursor }, now))
      .items.map(item => item.title), ['Membership quality']);
    await assert.rejects(listProjectStrategies(publishing, pool, actor, project.id, { limit: 1, cursor: chronological.nextCursor }, now), { status: 400 });
    await assert.rejects(listProjects(publishing, pool, actor, { order: 'link_added' }, now), { status: 400 });
    await assert.rejects(listProjects(publishing, pool, actor, { order: 'link_added', strategyId: first, includeHistorical: true }, now), { status: 400 });
    assert.deepEqual((await listProjectStrategies(publishing, pool, scoped, project.id, {}, now)).items.map(item => item.title), ['Supplier onboarding']);
    await assert.rejects(getProject(publishing, pool, outsider, project.id, now), { status: 404 });
    assert.equal((await getProject(publishing, pool, scoped, project.id, now)).canManage, false);

    const reportKey = randomUUID();
    const report = { versionId: first + '_v1', title: 'Pilot results', note: 'Twelve applications were routed.', evidence: [], projectId: project.id };
    const stored = await recordProgressUpdate(publishing, pool, actor, first, report, reportKey, now, 'api');
    assert.equal(stored.sourceProject?.recordedTitle, input.title);
    await assert.rejects(recordProgressUpdate(publishing, pool, actor, goal, { ...report, versionId: goal + '_v1' }, randomUUID(), now), { status: 422 });

    const renamed = await updateProject(publishing, pool, actor, project.id, { expectedRevision: project.revision, title: 'Intake automation', overviewMarkdown: null },
      randomUUID(), now);
    assert.equal(renamed.overviewMarkdown, undefined);
    await assert.rejects(updateProject(publishing, pool, actor, project.id, { expectedRevision: project.revision, title: 'Stale' }, randomUUID(), now), { status: 409 });
    const unlinked = await saveStrategyProjectLink(publishing, pool, actor, first, project.id,
      { expectedRevision: primary.revision, state: 'unlinked' }, randomUUID(), now);
    assert.equal(unlinked.contribution, primary.contribution);
    assert.equal((await listProjectStrategies(publishing, pool, actor, project.id, {}, now)).items.length, 1);
    assert.equal((await getProject(publishing, pool, scoped, project.id, now)).lastReportAt, now.toISOString());
    assert.deepEqual((await listProgressUpdates(publishing, pool, scoped, { projectId: project.id, documentId: first }, now)).items, [stored]);
    await assert.rejects(recordProgressUpdate(publishing, pool, actor, first, report, randomUUID(), now), { status: 409 });
    assert.deepEqual(await recordProgressUpdate(publishing, pool, actor, first, report, reportKey, now, 'mcp'), stored);

    const archiveInput = { expectedRevision: renamed.revision, state: 'archived' as const };
    const results = await Promise.allSettled([updateProject(publishing, pool, actor, project.id, archiveInput, randomUUID(), now),
      updateProject(publishing, pool, actor, project.id, archiveInput, randomUUID(), now)]);
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    const archived = await getProject(publishing, pool, actor, project.id, now);
    assert.equal(archived.state, 'archived');
    assert.equal(archived.canReport, false);
    assert.deepEqual(await getProgressUpdate(publishing, pool, scoped, first, stored.id, now), stored);
    assert.deepEqual((await listProjects(publishing, pool, scoped, { strategyId: first, state: 'all', includeHistorical: true }, now))
      .items.find(item => item.project.id === project.id)?.link, undefined);
    await updateProject(publishing, pool, actor, project.id, { expectedRevision: archived.revision, state: 'active' }, randomUUID(), now);
    assert.equal((await getProject(publishing, pool, actor, project.id, now)).canReport, true);
    const relinked = await saveStrategyProjectLink(publishing, pool, actor, first, project.id,
      { expectedRevision: unlinked.revision, state: 'linked', contribution: 'Resume complete application review.' },
      randomUUID(), new Date(now.getTime() + 3));
    await saveStrategyProjectLink(publishing, pool, actor, first, extra.id,
      { expectedRevision: 1, state: 'linked', contribution: 'Keep applicants informed.' }, randomUUID(), new Date(now.getTime() + 4));
    const ordered = { strategyId: first, order: 'link_added' as const };
    assert.deepEqual((await listProjects(publishing, pool, actor, ordered, now)).items.map(item => item.project.id), [extra.id, project.id]);
    assert.equal((await listProjects(publishing, pool, actor, ordered, now)).items[1].link?.revision, relinked.revision);

    const events = await pool.query('SELECT event FROM work_events WHERE workspace_id = $1 AND target_id = $2', [workspaceId, project.id]);
    assert(events.rows.some(({ event }) => event === 'project.archived'));
    assert(events.rows.some(({ event }) => event === 'project.strategy_link_saved'));
  } finally { await pool.end(); }
});

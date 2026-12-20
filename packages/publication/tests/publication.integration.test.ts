import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtempDisposable, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Principal } from '../../access/src/principal.ts';
import { listAuditEvents } from '../../governance/src/argument-audit.ts';
import { localArtifacts } from '@fractalsynapse/treeseed/artifacts';
import { readBooks, type DocumentType, type EditionContent } from '../../knowledge/src/books.ts';
import { createExports } from './markdown-export-fixture.ts';
import { createTestPool, publishing } from '../../runtime/tests/selected-test-database.ts';
import { createPublicationPreview, getPublicationPreview, listPublications, publishEdition, withdrawEdition } from './publication-workflow-fixture.ts';
import { listCursor } from '../../knowledge/src/cursors.ts';
import { listPublicRecords, openPublicRecord } from '../src/public-records.ts';
import { downloadPublicKnowledgeExport } from './public-export-fixture.ts';
import { publicEditionPaths } from '../src/editions.ts';

type Pool = Awaited<ReturnType<typeof createTestPool>>;
const at = (minute: number) => new Date(Date.UTC(2026, 11, 5, 12, minute));
const publicOrigin = new URL('https://fractal.example');
const exportProfile = async () => ({ name: 'Acceptance cooperative', publicRecordOrigin: publicOrigin.origin });

async function scenario(pool: Pool) {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run in the isolated Compose project.');
  const workspaceId = `publication_${randomUUID()}`;
  const actor: Principal = { id: 'publication-operator', workspaceId, kind: 'human', teamIds: [],
    capabilities: ['publication:manage', 'publication:withdraw', 'decisions:read', 'audit:read'] };
  await pool.query("INSERT INTO workspaces (id, name) VALUES ($1, 'Acceptance cooperative')", [workspaceId]);
  await pool.query('INSERT INTO library_cursor_keys (workspace_id) VALUES ($1)', [workspaceId]);

  async function book(name: string, type: DocumentType) {
    const documentId = `${workspaceId}_${name}`;
    await pool.query("INSERT INTO documents (id, workspace_id, document_type, title, visibility) VALUES ($1,$2,$3,$4,'organization')",
      [documentId, workspaceId, type, name]);
    return documentId;
  }

  async function version(documentId: string, number: number, content: Partial<EditionContent>, effectiveAt?: Date) {
    const versionId = `${documentId}_${number}`;
    await pool.query("INSERT INTO document_editions (id, document_id, number, created_at, author_id, content) VALUES ($1,$2,$3,$4,$5,$6)",
      [versionId, documentId, number, at(-60), actor.id, JSON.stringify({
        title: 'Supplier onboarding', summary: 'Review complete applications', bodyMarkdown: '## Scope\n\nReview applications within 15 business days.',
        measureTargets: [], links: [], ...content,
      })]);
    if (effectiveAt) await pool.query('WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ($1,$2,$3,$4)), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING', [documentId, versionId, `decision_${versionId}`, effectiveAt]);
    return { kind: 'document' as const, documentId, versionId };
  }

  async function publish(source: Awaited<ReturnType<typeof version>>, slug: string, when = at(0)) {
    const preview = await createPublicationPreview(publishing, pool, actor, { source, slug }, randomUUID(), when);
    assert.equal(preview.canPublish, true, preview.blockers.join(', '));
    return publishEdition(publishing, pool, actor, preview.id, { digest: preview.digest }, randomUUID(), when);
  }

  return { actor, workspaceId, book, version, publish };
}

test('publication pins exact text and requires fresh review after effectiveness, changed links, or expiry', async () => {
  const pool = await createTestPool();
  try {
    const { actor, workspaceId, book, version, publish } = await scenario(pool);
    const documentId = await book('supplier', 'strategy');
    const objective = await version(await book('objective', 'objective'), 1, { title: 'Supplier participation' }, at(-25));
    const goal = await version(await book('goal', 'goal'), 1, { successCriterion: 'Complete reviews on time',
      links: [{ relation: 'serves_objective', target: { type: 'document', id: objective.documentId, versionId: objective.versionId } }] }, at(-20));
    const links = [{ relation: 'serves_goal', target: { type: 'document', id: goal.documentId, versionId: goal.versionId } }];
    const v3 = await version(documentId, 3, { links }, at(-10));
    const v4 = await version(documentId, 4, { links, bodyMarkdown: '## Scope\n\nReview applications within 10 business days.' }, at(10));
    const slug = 'supplier-onboarding';

    const initial = await publish(v3, slug);
    assert.equal(initial.edition.editionNumber, 3);
    const pending = await createPublicationPreview(publishing, pool, actor, { source: v4, slug }, randomUUID(), at(2));
    assert.match(pending.blockers[0], /takes effect/);
    assert.match(pending.edition.bodyMarkdown, /10 business days/);
    assert.equal(pending.edition.editionNumber, 4);
    assert.equal((await openPublicRecord(publishing, pool, workspaceId, slug)).versionId, v3.versionId);
    assert.equal(pending.sourceDetails.effectiveAt, at(10).toISOString());
    await assert.rejects(publishEdition(publishing, pool, actor, pending.id, { digest: pending.digest }, randomUUID(), at(10)),
      { status: 409, details: { publicationReviewReason: 'review_required' } });
    const fresh = await createPublicationPreview(publishing, pool, actor, { source: v4, slug }, randomUUID(), at(10));
    await publish(objective, 'supplier-participation', at(10));
    await publish(goal, 'supplier-goal', at(10));
    await assert.rejects(publishEdition(publishing, pool, actor, fresh.id, { digest: fresh.digest }, randomUUID(), at(11)),
      { status: 409, details: { publicationReviewReason: 'projection_changed' } });
    const reviewed = await createPublicationPreview(publishing, pool, actor, { source: v4, slug }, randomUUID(), at(11));
    assert.equal(reviewed.edition.ogsm?.parent?.versionId, goal.versionId);
    assert.deepEqual(await getPublicationPreview(publishing, pool, actor, reviewed.id, at(11)), reviewed);
    await assert.rejects(getPublicationPreview(publishing, pool, { ...actor, id: 'another-operator' }, reviewed.id, at(12)), { status: 404 });
    await assert.rejects(getPublicationPreview(publishing, pool, actor, reviewed.id, at(41)), {
      status: 410, headers: { 'Cache-Control': 'private, no-store' },
      recovery: { id: reviewed.id, source: v4, title: reviewed.edition.title, slug, editionNumber: 4, editionPath: reviewed.edition.editionPath,
        expiresAt: reviewed.expiresAt, sourceDetails: reviewed.sourceDetails },
    });
    await assert.rejects(getPublicationPreview(publishing, pool, { ...actor, id: 'another-operator' }, reviewed.id, at(41)), { status: 404 });
    await assert.rejects(publishEdition(publishing, pool, actor, reviewed.id, { digest: reviewed.digest }, randomUUID(), at(41)),
      { status: 409, details: { publicationReviewReason: 'preview_expired' } });
    await assert.rejects(publishEdition(publishing, pool, actor, reviewed.id, { digest: `sha256:${'0'.repeat(64)}` }, randomUUID(), at(12)),
      { status: 409, details: { publicationReviewReason: 'review_required' } });

    const key = randomUUID();
    const input = { digest: reviewed.digest };
    const [saved, replay] = await Promise.all([publishEdition(publishing, pool, actor, reviewed.id, input, key, at(12)),
      publishEdition(publishing, pool, actor, reviewed.id, input, key, at(12))]);
    assert.deepEqual(saved, replay);
    assert.deepEqual(await getPublicationPreview(publishing, pool, actor, reviewed.id, at(12)), { ...reviewed, canPublish: false, publication: saved, publicSeriesState: 'current' });
    const series = (await listPublications(publishing, pool, actor, {})).items.filter((record) => record.edition.slug === slug);
    assert.deepEqual(series.map((record) => [record.publicSeriesState, record.withdrawnAt]), [['current', null], ['earlier', null]]);
    const result = await openPublicRecord(publishing, pool, workspaceId, slug, v4.versionId);
    assert.deepEqual({ ...result, publishedAt: null }, reviewed.edition);
    assert.equal((await openPublicRecord(publishing, pool, workspaceId, slug)).versionId, v4.versionId);
    const current = await openPublicRecord(publishing, pool, workspaceId, slug);
    assert.equal(current.editionNumber, 4);
    assert.ok(current.links.some(({ path, title }) => path === `/record/${slug}/versions/${v3.versionId}` && title === 'Read earlier edition 3'));
    assert.equal((await openPublicRecord(publishing, pool, workspaceId, slug, v3.versionId)).editionNumber, 3);
    assert.equal((await openPublicRecord(publishing, pool, workspaceId, 'supplier-goal')).successCriterion, 'Complete reviews on time');
    const page = await listPublicRecords(publishing, pool, workspaceId, { type: 'strategy', objectiveSlug: 'supplier-participation', goalSlug: 'supplier-goal' }, scope => listCursor('fixtures', scope));
    assert.equal(page.items[0].ogsmParent?.slug, 'supplier-goal');
    assert.equal(page.items[0].editionNumber, 4);
    assert.equal('successCriterion' in page.items[0], false);
    const goals = await (await downloadPublicKnowledgeExport(publishing, pool, workspaceId, exportProfile, ['goals'])).text();
    assert.match(goals, /Complete reviews on time/);
    assert.ok(goals.includes(`https://fractal.example/record/supplier-participation/versions/${objective.versionId}`));
    assert.ok(goals.includes(`https://fractal.example/record/supplier-onboarding/versions/${v4.versionId}`));
    assert.doesNotMatch(goals, /Review applications within 10 business days/);
    await assert.rejects(withdrawEdition(publishing, pool, actor, saved.id, { versionId: v3.versionId, reason: 'Withdraw test edition.' }, randomUUID(), at(15)), { status: 409 });
    const withdrawal = { versionId: v4.versionId, reason: 'Withdraw test edition.' };
    const withdrawKey = randomUUID();
    const withdrawn = await withdrawEdition(publishing, pool, actor, saved.id, withdrawal, withdrawKey, at(15));
    assert.equal(withdrawn.state, 'withdrawn');
    assert.equal(withdrawn.withdrawnAt, at(15).toISOString());
    assert.deepEqual(await withdrawEdition(publishing, pool, actor, saved.id, withdrawal, withdrawKey, at(15)), withdrawn);
    const reread = await getPublicationPreview(publishing, pool, actor, reviewed.id, at(16));
    assert.equal(reread.publication, null);
    assert.equal(reread.publicSeriesState, undefined);
    assert.equal(reread.canPublish, false);
    const duplicate = await createPublicationPreview(publishing, pool, actor, { source: v4, slug }, randomUUID(), at(16));
    assert.equal(duplicate.canPublish, false);
    assert.match(duplicate.blockers.join(' '), /already has a publication record/);
    await assert.rejects(openPublicRecord(publishing, pool, workspaceId, slug), { status: 404 });
    await assert.rejects(openPublicRecord(publishing, pool, workspaceId, slug, v4.versionId), { status: 404 });
    assert.equal((await openPublicRecord(publishing, pool, workspaceId, slug, v3.versionId)).bodyMarkdown, initial.edition.bodyMarkdown);
    assert.equal((await openPublicRecord(publishing, pool, workspaceId, slug, v3.versionId)).editionNumber, 3);
    assert.equal((await openPublicRecord(publishing, pool, workspaceId, 'supplier-goal')).ogsm?.children.length, 0);
    assert.equal((await listPublicRecords(publishing, pool, workspaceId, { type: 'strategy' }, scope => listCursor('fixtures', scope))).items.length, 0);
    assert.equal((await readBooks(publishing, pool, actor, at(15))).effective(documentId)?.id, v4.versionId);
    const first = await listPublications(publishing, pool, actor, { limit: 1 });
    assert.equal(first.items[0].state, 'withdrawn');
    assert.equal(first.items[0].publicSeriesState, 'withdrawn');
    assert.equal(first.items[0].withdrawnAt, withdrawn.withdrawnAt);
    assert.equal((await listPublications(publishing, pool, actor, {})).items.find(({ edition }) => edition.versionId === v3.versionId)?.publicSeriesState, 'earlier');
    assert.ok(first.nextCursor);
    assert.notEqual((await listPublications(publishing, pool, actor, { limit: 1, cursor: first.nextCursor })).items[0].id, first.items[0].id);
    const audit = await listAuditEvents(publishing, pool, actor, {});
    assert.equal(audit.items[0].target.versionId, v4.versionId);
    assert.equal(audit.items[0].reason, withdrawal.reason);
    await pool.query("UPDATE documents SET visibility = 'team', team_id = 'private-team' WHERE id = $1", [documentId]);
    await assert.rejects(getPublicationPreview(publishing, pool, actor, reviewed.id, at(41)), { status: 404 });
    await assert.rejects(publishEdition(publishing, pool, actor, reviewed.id, input, randomUUID(), at(41)), { status: 404 });
  } finally {
    await pool.end();
  }
});

test('older publication metadata recovers only the exact source ordinal and preserves review receipts', async () => {
  const pool = await createTestPool();
  const db = await pool.connect();
  try {
    const { actor, workspaceId, book, version } = await scenario(pool);
    const source = await version(await book('legacy', 'guide'), 7, {}, at(-10));
    const slug = 'legacy-edition';
    const previewKey = randomUUID();
    const publishKey = randomUUID();
    const preview = await createPublicationPreview(publishing, pool, actor, { source, slug }, previewKey, at(0));
    const input = { digest: preview.digest };
    const published = await publishEdition(publishing, pool, actor, preview.id, input, publishKey, at(1));
    const lostSource = await version(await book('unrecoverable', 'guide'), 12, {}, at(-10));
    const lostPreview = await createPublicationPreview(publishing, pool, actor, { source: lostSource, slug: 'missing-source' }, randomUUID(), at(0));
    await publishEdition(publishing, pool, actor, lostPreview.id, { digest: lostPreview.digest }, randomUUID(), at(1));

    await db.query('BEGIN');
    await db.query('DELETE FROM effective_editions WHERE version_id = $1', [lostSource.versionId]);
    await db.query('DELETE FROM document_editions WHERE id = $1', [lostSource.versionId]);
    await db.query("UPDATE publications SET payload = payload #- '{edition,editionNumber}' WHERE workspace_id = $1", [workspaceId]);
    await db.query("UPDATE publication_previews SET preview = preview #- '{edition,editionNumber}' WHERE workspace_id = $1", [workspaceId]);
    await db.query("UPDATE idempotent_writes SET result = result #- '{edition,editionNumber}' WHERE workspace_id = $1", [workspaceId]);
    await db.query(await readFile(new URL('../../../tests/fixtures/039_public_edition_numbers.sql', import.meta.url), 'utf8'));

    assert.deepEqual(await getPublicationPreview(publishing, db, actor, preview.id, at(2)), { ...preview, canPublish: false, publication: published, publicSeriesState: 'current' });
    assert.deepEqual(await openPublicRecord(publishing, db, workspaceId, slug), published.edition);
    assert.equal((await openPublicRecord(publishing, db, workspaceId, 'missing-source')).editionNumber, null);
    const { rows } = await db.query('SELECT result FROM idempotent_writes WHERE idempotency_key = ANY($1) ORDER BY operation_id', [[previewKey, publishKey]]);
    assert.deepEqual(rows.map((row) => row.result), [preview, published]);
  } finally {
    await db.query('ROLLBACK');
    db.release();
    await pool.end();
  }
});

test('public and workspace packs follow their own cutoffs while a saved workspace pack keeps exact bytes', async (context) => {
  const pool = await createTestPool();
  try {
    const { actor, workspaceId, book, version, publish } = await scenario(pool);
    const reader = { ...actor, capabilities: ['knowledge:read', 'knowledge:export'] };
    const documentId = await book('supplier', 'strategy');
    const v3 = await version(documentId, 3, {}, at(-10));
    const v4 = await version(documentId, 4, { bodyMarkdown: '## Scope\n\nReview applications within 10 business days.' }, at(10));
    const slug = 'supplier-onboarding';
    await publish(v3, slug, at(0));
    const publicPack = () => downloadPublicKnowledgeExport(publishing, pool, workspaceId, exportProfile, ['strategies']);
    const originalPublic = await (await publicPack()).text();
    assert.match(originalPublic, /15 business days/);
    assert.ok(originalPublic.includes(`https://fractal.example/record/${slug}/versions/${v3.versionId}`));

    await using directory = await mkdtempDisposable(join(tmpdir(), 'teamseed-publication-export-'));
    const packs = createExports(publishing, pool, localArtifacts(directory.path), (id) => ({
      downloadPath: `/api/v1/knowledge-exports/${id}/file`, resourceUri: `teamseed://knowledge-exports/${id}`,
    }));
    const clock = context.mock.timers;
    clock.enable({ apis: ['Date'], now: at(0) });
    const firstKey = randomUUID();
    const original = await packs.create(reader, [documentId], firstKey);
    const saved = await packs.read(reader, original.exportId);
    assert.equal(saved.editions[0].versionId, v3.versionId);
    assert.match(saved.markdown, /15 business days/);
    assert.ok(saved.markdown.includes(`teamseed://documents/${documentId}/versions/${v3.versionId}`));

    async function assertCurrentPack(minute: number) {
      clock.setTime(at(minute).getTime());
      const receipt = await packs.create(reader, [documentId], randomUUID());
      const snapshot = await packs.read(reader, receipt.exportId);
      assert.equal(snapshot.receipt.asOf, at(minute).toISOString());
      assert.equal(snapshot.editions[0].versionId, v4.versionId);
      assert.match(snapshot.markdown, /10 business days/);
      assert.ok(snapshot.markdown.includes(`teamseed://documents/${documentId}/versions/${v4.versionId}`));
    }

    await assertCurrentPack(10);
    assert.equal((await openPublicRecord(publishing, pool, workspaceId, slug)).versionId, v3.versionId);
    assert.match(await (await publicPack()).text(), /15 business days/);
    const published = await publish(v4, slug, at(12));
    await assertCurrentPack(12);
    assert.equal((await openPublicRecord(publishing, pool, workspaceId, slug)).versionId, v4.versionId);
    const inFlight = await publicPack();
    await withdrawEdition(publishing, pool, actor, published.id, { versionId: v4.versionId, reason: 'Withdraw test edition.' }, randomUUID(), at(15));
    const publishedPack = await inFlight.text();
    assert.match(publishedPack, /10 business days/);
    assert.ok(publishedPack.includes(`https://fractal.example/record/${slug}/versions/${v4.versionId}`));
    assert.doesNotMatch(publishedPack, /15 business days/);
    assert.doesNotMatch(await (await publicPack()).text(), /Supplier onboarding|business days/);
    await assertCurrentPack(15);
    await assert.rejects(openPublicRecord(publishing, pool, workspaceId, slug), { status: 404 });
    assert.equal((await openPublicRecord(publishing, pool, workspaceId, slug, v3.versionId)).versionId, v3.versionId);

    assert.deepEqual(await packs.create(reader, [documentId], firstKey), original);
    assert.deepEqual(await packs.read(reader, original.exportId), saved);
    const download = await packs.download(reader, original.exportId);
    const bytes = Buffer.from(await download.arrayBuffer());
    assert.deepEqual(bytes, Buffer.from(saved.markdown));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), original.sha256);
    const cancelled = await publicPack();
    assert.equal(pool.totalCount - pool.idleCount, 1);
    await cancelled.body?.cancel();
    assert.equal(pool.totalCount - pool.idleCount, 0);
  } finally {
    await pool.end();
  }
});

test('public pack streams complete text beyond the current library page and omits decision bodies', async () => {
  const pool = await createTestPool();
  try {
    const { workspaceId, book, version, publish } = await scenario(pool);
    const decisionId = `decision_${workspaceId}`;
    const marker = 'Long public governance evidence. ';
    const editionSize = 80_000;
    for (let index = 1; index <= 31; index++) {
      const slug = `public-guide-${String(index).padStart(2, '0')}`;
      const document = await book(slug, 'guide');
      const content = marker.repeat(Math.ceil(editionSize / marker.length)) + `END ${slug}`;
      const links = index === 1 ? [{ relation: 'decided_by', target: { type: 'decision', id: decisionId } }] : [];
      const edition = await version(document, 1, { title: slug, bodyMarkdown: content, links }, at(-10));
      await publish(edition, slug);
    }
    await pool.query(`INSERT INTO publication_series (workspace_id, slug, source_kind, source_id)
      VALUES ($1,'test-decision','decision',$2)`, [workspaceId, decisionId]);
    await pool.query(`INSERT INTO publication_previews (id, workspace_id, creator_id, expires_at, preview)
      VALUES ($1,$2,'fixture',now(),'{}'::jsonb)`, [`preview_${workspaceId}`, workspaceId]);
    const decision = {
      source: { kind: 'decision', decisionId: decisionId },
      edition: { kind: 'decision', documentType: null, slug: 'test-decision', title: 'Decision fixture',
        versionId: null, editionNumber: null, summary: 'Fixture decision.', ...publicEditionPaths('test-decision', null), bodyMarkdown: 'DECISION BODY OUTSIDE THE PACK' },
      targets: [],
    };
    await pool.query(`INSERT INTO publications (id, workspace_id, slug, preview_id, payload, created_at)
      VALUES ($1,$2,'test-decision',$3,$4,now())`, [`record_${workspaceId}`, workspaceId, `preview_${workspaceId}`, JSON.stringify(decision)]);
    const response = await downloadPublicKnowledgeExport(publishing, pool, workspaceId, exportProfile, ['other_documents']);
    assert.equal(response.headers.has('content-length'), false);
    const markdown = await response.text();
    assert.ok(Buffer.byteLength(markdown) > 2 * 1024 * 1024);
    assert.equal(markdown.match(/^### public-guide-/gm)?.length, 31);
    assert.match(markdown, /END public-guide-31/);
    assert.doesNotMatch(markdown, /DECISION BODY OUTSIDE THE PACK/);
    assert.ok(markdown.includes('- Decision fixture · <https://fractal.example/record/test-decision>'),
      'The exported guide includes the independently published decision as a citation.');
    assert.ok(markdown.indexOf('### public-guide-01') < markdown.indexOf('### public-guide-31'));
  } finally {
    await pool.end();
  }
});

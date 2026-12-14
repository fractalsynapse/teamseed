import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { foundingAuditStack } from './founding-test-identity.mts';
import { read, browserOperation } from './founding-governance.mts';
import { readKnowledgeFile } from '../../packages/knowledge/src/xml/read-template.ts';
import { provisionNeutralMcpToken } from './neutral-fixture.ts';
import { sandboxMcpClient } from './live-clients.ts';
import { captureXml } from '../visual/knowledge-xml-gate.mts';
import { sql } from '../visual/db.mts';
import { withReferenceTime } from '../visual/reference-time.mts';
import { historicalReference } from './historical-xml-fixture.mts';

const dir = process.env.TEAMSEED_HISTORICAL_AUDIT_DIR;
const mode = process.env.TEAMSEED_HISTORICAL_RESTORE_MODE;
const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

test(`Historical knowledge restores the exact graph and retained bytes in ${mode} mode`, {
  skip: !dir || !origin || !process.env.TEAMSEED_AUDIT_PROJECT, timeout: 180000,
}, async () => {
  assert.ok(dir && origin && (mode === 'recovery' || mode === 'test_copy'));
  const source = JSON.parse(await readFile(join(dir, 'source.json'), 'utf8'));
  const bytes = await readFile(join(dir, 'source.xml'));
  assert.equal(sha(bytes), source.second.snapshot.sha256);
  const provider = await import('../visual/scenarios/provider-fixture.mts');
  const account = await provider.addUser('teamseed', { nickname: 'restored-' + mode });
  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  try {
    const context = await browser.newContext({ baseURL: origin, timezoneId: 'America/New_York', locale: 'en-US',
      colorScheme: 'light', deviceScaleFactor: 1, viewport: mode === 'test_copy' ? { width: 390, height: 844 } : { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.goto('/setup');
    await page.getByRole('link', { name: 'Verify founding account' }).click();
    await provider.signIntoProvider(page, account);
    await page.getByLabel('Setup credential').fill(foundingAuditStack('exec', '-T', 'app', 'node', 'scripts/setup-credential.ts'));
    await page.getByRole('button', { name: 'Claim and continue' }).click();
    await expect(page.getByRole('heading', { name: 'Start your cooperative' })).toBeVisible();
    await page.mouse.move(0, 0);
    if (mode === 'test_copy') await captureXml(page, 'setup-start', 'Verified founder', 'Fresh claimed installation');
    await page.getByRole('radio', { name: /Restore Historical knowledge/ }).check();
    await page.mouse.move(0, 0);
    if (mode === 'test_copy') await captureXml(page, 'setup-restore', 'Verified founder', 'Fresh claimed installation');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Choose a knowledge XML file' })).toBeVisible();
    if (mode === 'test_copy') await captureXml(page, 'setup-upload', 'Verified founder', 'Fresh claimed installation');

    async function upload(buffer: Buffer, expected: number) {
      await page.getByLabel('Choose file').setInputFiles({ name: 'workspace.xml', mimeType: 'application/xml', buffer });
      const [response] = await Promise.all([
        page.waitForResponse(reply => reply.url().endsWith('/knowledge-imports') && reply.request().method() === 'POST'),
        page.getByRole('button', { name: 'Validate file' }).click(),
      ]);
      assert.equal(response.status(), expected, response.ok() ? undefined : await response.text());
      return response.json();
    }
    const tampered = Buffer.from(bytes.toString().replace(source.outcome.organizationName, 'Unverified archive title'));
    assert.notEqual(sha(tampered), sha(bytes));
    await upload(tampered, 422);
    await upload(Buffer.from('<?xml version="1.0"?><knowledge xmlns="urn:teamseed:knowledge:1" version="1" profile="current_edition" snapshotId="sample" asOf="2026-12-13T15:30:00Z"><source>Riverbend Cooperative</source></knowledge>'), 422);
    await page.mouse.move(0, 0);
    if (mode === 'test_copy') await captureXml(page, 'setup-invalid', 'Verified founder', 'Current edition supplied to verified setup');
    assert.equal(sql('SELECT count(*) FROM governance_books'), '0');
    if (mode === 'test_copy' && process.env.TEAMSEED_XML_VISUAL_OUT) {
      const expired = await upload(bytes, 201);
      await expect(page.getByRole('heading', { name: 'Review workspace restore' })).toBeVisible();
      assert.match(expired.importId, /^xml_import_[a-z0-9-]+$/);
      sql(`UPDATE knowledge_xml_imports SET expires_at=clock_timestamp() - interval '1 second' WHERE id='${expired.importId}'`);
      await page.reload();
      await expect(page.getByRole('heading', { name: 'Review no longer current' })).toBeVisible();
      await captureXml(page, 'setup-stale', 'Verified founder', 'Historical import staged review expired before reopening');
      await page.getByRole('link', { name: 'Choose file again' }).click();
    }
    const review = await upload(bytes, 201);
    assert.equal(review.profile, 'historical_knowledge');
    assert.equal(review.fileSha256, sha(bytes));
    assert.deepEqual(review.eligibleAdministrators.map(actor => actor.participantId), [source.outcome.recordedById]);
    await expect(page.getByRole('heading', { name: 'Review workspace restore' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Review workspace restore' })).toBeVisible();
    await page.getByRole('radio', { name: mode === 'test_copy' ? /^Test copy/ : /^Recovery/ }).check();
    await page.mouse.move(0, 0);
    if (mode === 'test_copy') await captureXml(page, 'setup-restore-review', 'Verified founder', 'Historical knowledge test copy review');
    if (mode === 'test_copy' && process.env.TEAMSEED_XML_VISUAL_OUT) {
      await page.route('**/knowledge-imports/*/commit', route => route.abort('connectionreset'), { times: 1 });
      await page.getByRole('button', { name: 'Restore workspace' }).click();
      await expect(page.getByRole('heading', { name: 'Resume import review' })).toBeVisible();
      await captureXml(page, 'setup-interrupted', 'Verified founder', 'Historical restore connection interrupted after staging');
      await page.getByRole('button', { name: 'Resume review' }).click();
      await expect(page.getByRole('radio', { name: /^Test copy/ })).toBeChecked();
    }
    const confirmRestore = () => Promise.all([
      page.waitForResponse(response => response.url().endsWith('/commit') && response.request().method() === 'POST'),
      page.getByRole('button', { name: 'Restore workspace' }).click(),
    ]);
    const pinnedReceipt = mode === 'test_copy' && Boolean(process.env.TEAMSEED_XML_VISUAL_OUT);
    const [commit] = pinnedReceipt ? await withReferenceTime(historicalReference.completedAt, confirmRestore) : await confirmRestore();
    assert.equal(commit.status(), 200, commit.ok() ? undefined : await commit.text());
    const submitted = commit.request().postDataJSON();
    const originalHeaders = commit.request().headers();
    await expect(page.getByRole('heading', { name: 'Workspace restored' })).toBeVisible();
    const receipt = await read(context, 'getKnowledgeXmlImportReceipt', { path: { importId: review.importId } });
    assert.equal(receipt.profile, 'historical_knowledge');
    if (pinnedReceipt) assert.equal(receipt.completedAt, historicalReference.completedAt);
    assert.equal(receipt.integrationDeliveryPaused, true);
    assert.equal(receipt.fileSha256, sha(bytes));
    await expect(page.getByText(mode === 'test_copy' ? 'Test copy' : 'Recovery', { exact: true })).toBeVisible();
    if (mode === 'test_copy') await captureXml(page, 'setup-restore-complete', 'Restored administrator', 'Historical knowledge test copy');
    assert.equal(sql('SELECT mode FROM knowledge_xml_restoration'), mode);
    assert.equal(sql('SELECT count(*) FROM invitation_account_deliveries'), '0');
    assert.equal(sql('SELECT count(*) FROM participant_identities WHERE NOT restore_detached'), '1');
    const replay = await page.request.post(commit.url(), { data: submitted, headers: {
      Origin: new URL(origin).origin, 'X-CSRF-Token': originalHeaders['x-csrf-token'], 'Idempotency-Key': originalHeaders['idempotency-key'],
    } });
    assert.equal(replay.status(), 200, replay.ok() ? undefined : await replay.text());
    assert.deepEqual(await replay.json(), receipt);

    const rebound = await read(context, 'getSession');
    assert.equal(rebound.participantId, source.outcome.recordedById);
    const ordinarySession = await browser.newContext({ baseURL: origin });
    await ordinarySession.addCookies((await context.cookies()).filter(cookie => cookie.name === 'teamseed_session'));
    assert.deepEqual(await read(ordinarySession, 'getKnowledgeXmlImportReceipt', { path: { importId: review.importId } }), receipt);
    const refused = await fetch(new URL(commit.url().replace(/\/commit$/, '/receipt'), origin));
    assert.equal(refused.status, 404);
    if (source.project) {
      const project = await read(context, 'getProject', { path: { projectId: source.project.id } });
      assert.equal(project.overviewMarkdown, source.project.overviewMarkdown);
      const draft = await read(context, 'getDocumentVersion', { path: { documentId: source.outcome.bylaws.documentId, versionId: source.draft.id } });
      assert.equal(draft.bodyMarkdown, source.draft.bodyMarkdown);
      assert.equal((await fetch(origin + '/api/v1/public/records/riverbend-archive-bylaws?versionId=' + source.outcome.bylaws.versionId)).status, 404);
    }
    const bylaws = await read(context, 'getDocumentVersion', { path: { documentId: source.outcome.bylaws.documentId,
      versionId: source.outcome.bylaws.versionId } });
    assert.match(bylaws.bodyMarkdown, /Members join under the recorded admission rules/);
    const last = await read(context, 'getKnowledgeXmlSeries', { path: { seriesId: source.series } });
    assert.equal(last.head.snapshotId, source.second.snapshot.snapshotId);
    assert.equal(sha(await (await page.request.get(last.xmlUrl)).body()), source.second.snapshot.sha256);
    assert.equal(sha(await (await page.request.get(source.older.snapshot.exactXmlUrl)).body()), source.older.snapshot.sha256);
    assert.equal(sha(await (await page.request.get(source.pack.downloadPath)).body()), source.pack.sha256);
    assert.equal(sha(await (await page.request.get(source.retainedTemplate.exactXmlUrl)).body()), source.retainedTemplate.sha256);
    const bundle = await (await browserOperation(context, 'startKnowledgeXmlBackup', { expected: 202, data: {} })).json();
    await expect.poll(async () => (await read(context, 'getKnowledgeXmlBackup', { path: { backupId: bundle.backupId } })).state,
      { timeout: 20000 }).toMatch(/^(ready|failed)$/);
    const next = await read(context, 'getKnowledgeXmlBackup', { path: { backupId: bundle.backupId } });
    assert.equal(next.state, 'ready', JSON.stringify(next.problem));
    const previousArchive = await readKnowledgeFile(new Blob([new Uint8Array(bytes)]).stream());
    const nextFile = await (await page.request.get(next.snapshot.exactXmlUrl)).body();
    const nextArchive = await readKnowledgeFile(new Blob([new Uint8Array(nextFile)]).stream());
    const history = new Map(nextArchive.records.map(record => [record.props.key, record.props.digest]));
    const exceptions = new Set(['backup','knowledge_xml_series']);
    for (const record of previousArchive.records) {
      if (exceptions.has(record.props.kind)) continue;
      assert.equal(history.get(record.props.key), record.props.digest, record.props.kind + ' ' + record.props.id);
    }
    if (mode === 'recovery') {
      const token = await provisionNeutralMcpToken();
      const paused = sandboxMcpClient(token);
      try { await assert.rejects(paused.client.connect(paused.transport)); }
      finally { await paused.client.close(); }
      // This disposable recovery run explicitly enables locally provisioned integrations after review.
      sql('UPDATE knowledge_xml_restoration SET integration_delivery_paused=false');
      await browserOperation(context, 'createAgentGrant', { expected: 201, data: { agentId: 'sponsored-drafter',
        scopes: ['knowledge:read', 'knowledge:export'], targetIds: [source.outcome.bylaws.documentId],
        expiresAt: new Date(Date.now() + 600000).toISOString(),
      } });
      const mcp = sandboxMcpClient(token);
      try {
        await mcp.client.connect(mcp.transport);
        const record = await mcp.client.readResource({ uri: bylaws.citationUri });
        assert.equal(JSON.parse(record.contents[0].text).bodyMarkdown, bylaws.bodyMarkdown);
        assert.ok((await mcp.client.listTools()).tools.every(tool => !/backup|restore/.test(tool.name)));
      } finally { await mcp.client.close(); }
    }
    if (mode === 'test_copy') {
      foundingAuditStack('restart', 'app');
      foundingAuditStack('up', '--wait', '--wait-timeout', '60', '--no-deps', 'app');
      assert.equal(sql('SELECT integration_delivery_paused FROM knowledge_xml_restoration'), 't');
      assert.deepEqual(await read(ordinarySession, 'getKnowledgeXmlImportReceipt', { path: { importId: review.importId } }), receipt);
    }
    await page.getByRole('link', { name: 'Open workspace' }).click();
    await expect(page).toHaveURL(new URL('/work', origin).href);
  } finally {
    await browser.close();
  }
});

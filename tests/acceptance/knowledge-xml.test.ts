import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';
import { signIn } from './browser/sign-in.ts';
import { sql } from '../visual/db.mts';
import { withReferenceTime } from '../visual/reference-time.mts';
import { foundingAuditStack as stack } from './founding-test-identity.mts';
import { pinTemplateAddress, pinVisualSnapshot, siteTemplate, templateSnapshot } from './template-visual-fixture.mts';
import { capturePublicCurrent, captureWithdrawnPublicCurrent, pinnedPublicCurrent } from './public-current-visual.mts';
import { csrfForRequest } from '../../packages/access/src/browser-sessions.ts';

const captureXml = async (...args: Parameters<typeof import('../visual/knowledge-xml-gate.mts').captureXml>) => {
  if (process.env.TEAMSEED_XML_VISUAL_OUT) await (await import('../visual/knowledge-xml-gate.mts')).captureXml(...args);
};

const hash = (bytes: string) => createHash('sha256').update(bytes).digest('hex');

test('current XML publishes stable links and reopens exact metadata through scoped API and MCP', async () => {
  const apiToken = await sandboxToken('api');
  const authorization = { Authorization: `Bearer ${apiToken}` };
  const key = randomUUID();
  const documents = ['doc_supplier_onboarding'];
  const create = () => fetch(origin.origin + '/api/v1/knowledge-xml/current', { method: 'POST',
    headers: { ...authorization, 'Idempotency-Key': key, 'Content-Type': 'application/json' }, body: JSON.stringify({ documentIds: documents }) });
  const response = await create();
  assert.equal(response.status, 201, response.status === 201 ? undefined : await response.text());
  const link = await response.json();
  assert.equal(link.profile, 'current_edition');
  assert.equal(link.scope.mode, 'selected_documents');
  assert.deepEqual(await (await create()).json(), link);
  assert.ok(!('manifest' in link.head));
  const raw = await fetch(link.xmlUrl, { headers: authorization });
  assert.equal(raw.status, 200);
  assert.match(raw.headers.get('content-type') ?? '', /^application\/xml/);
  const xml = await raw.text();
  assert.equal(hash(xml), link.head.sha256);
  assert.match(xml, /ver_supplier_onboarding_3/);
  assert.match(xml, /15 business days/);
  const conditional = { 'If-None-Match': raw.headers.get('ETag')! };
  assert.equal((await fetch(link.xmlUrl, { headers: { ...conditional, ...authorization } })).status, 304);
  assert.equal((await fetch(link.xmlUrl, { headers: conditional })).status, 401);
  assert.equal(await (await fetch(link.head.exactXmlUrl, { headers: authorization })).text(), xml);

  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const result = await client.callTool({ name: 'teamseed_export_current_knowledge_xml',
      arguments: { idempotencyKey: randomUUID(), documentIds: documents } });
    const data = result.structuredContent as { ok: boolean; result: typeof link };
    assert.equal(data.ok, true);
    const mcp = await client.readResource({ uri: `teamseed://knowledge-xml/snapshots/${data.result.head.snapshotId}` });
    const content = mcp.contents[0];
    assert.ok('text' in content && typeof content.text === 'string');
    assert.deepEqual(JSON.parse(content.text), data.result.head);
  } finally { await client.close(); }
});

test('public XML streams identical bytes through the website, with no record details in the preview', {
  skip: !process.env.WEBSITE_ORIGIN,
}, async () => {
  const website = process.env.WEBSITE_ORIGIN!;
  const path = '/api/v1/public/knowledge-xml/current/preview?shelves=purpose_and_objectives';
  const preview = await fetch(website + path);
  assert.equal(preview.status, 200, preview.status === 200 ? undefined : await preview.text());
  const data = await preview.json();
  assert.equal(new URL(data.xmlUrl).origin, website);
  assert.ok(!('manifest' in data.head));
  const rawPath = new URL(data.xmlUrl);
  const downstream = await fetch(rawPath);
  const upstream = await fetch(origin.origin + rawPath.pathname + rawPath.search);
  assert.equal(downstream.status, 200);
  assert.equal(upstream.status, 200);
  const xml = await downstream.text();
  assert.equal(xml, await upstream.text());
  assert.match(xml, /Individual ownership/);
  assert.equal(hash(xml), downstream.headers.get('Teamseed-SHA256'));
  assert.equal((await fetch(rawPath, { headers: { 'If-None-Match': downstream.headers.get('ETag')! } })).status, 304);
  assert.equal((await fetch(website + '/api/v1/public/knowledge-xml/snapshots/xml_missing/file')).status, 404);

  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  try {
    const page = await browser.newPage({ baseURL: origin.origin, viewport: { width: 390, height: 844 } });
    await signIn(page, '/work/knowledge', 'operator');
    const menu = await page.getByRole('button', { name: 'Menu' }).boundingBox();
    const exportAction = await page.locator('summary[aria-label=Export]').boundingBox();
    assert.ok(menu && exportAction && Math.abs(menu.y - exportAction.y) < 12, 'Menu and Export share the compact header row.');
    await page.locator('summary[aria-label=Export]').click();
    await captureXml(page, 'selector', 'Governance operator', 'Fractal Synapse combined audit workspace');
    await page.getByRole('link', { name: /^Current edition/ }).click();
    await captureXml(page, 'current-scope', 'Governance operator', 'Fractal Synapse combined audit workspace');
    await page.getByRole('button', { name: 'Create XML link' }).click();
    await expect(page.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Export totals' })).toBeVisible();
    await expect(page.getByText('Included editions', { exact: true })).toHaveCount(0);
    await captureXml(page, 'current-all', 'Governance operator', 'Fractal Synapse combined audit workspace');
    if (process.env.TEAMSEED_XML_VISUAL_OUT) {
      await page.context().grantPermissions(['clipboard-read','clipboard-write']);
      await page.getByRole('button', { name: 'Copy XML link' }).click();
      await expect(page.getByText('XML link copied.')).toBeVisible();
      await captureXml(page, 'current-copied', 'Governance operator', 'Fractal Synapse combined audit workspace');
      await page.getByRole('link', { name: 'Export history' }).click();
      await expect(page.getByRole('heading', { name: 'Current edition snapshots' })).toBeVisible();
      await captureXml(page, 'current-history', 'Governance operator', 'Fractal Synapse combined audit workspace');
      await page.getByRole('button', { name: 'Open snapshot' }).click();
      await expect(page.getByRole('link', { name: 'Download this snapshot' })).toBeVisible();
      const exact = page.url();
      await captureXml(page, 'current-exact', 'Governance operator', 'Fractal Synapse combined audit workspace');
      await page.getByRole('link', { name: 'Return to latest' }).click();
      const stablePreview = page.url();
      const raw = page.getByRole('link', { name: 'Download XML' });
      const file = await raw.getAttribute('href');
      assert.ok(file);
      await page.route(file, route => route.abort('connectionreset'), { times: 1 });
      await raw.click();
      await expect(page.getByText('Download interrupted', { exact: true })).toBeVisible();
      await captureXml(page, 'current-interrupted', 'Governance operator', 'Exact Current edition transfer interrupted');
      const started = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Retry download' }).click();
      assert.equal(await (await started).failure(), null);

      await page.getByRole('link', { name: 'Change scope' }).click();
      const picker = page.getByRole('searchbox', { name: 'Find a document' });
      for (const name of ['Supplier onboarding', 'Fractal Synapse bylaws']) {
        await picker.fill(name);
        await picker.press('Enter');
        await page.getByRole('checkbox', { name, exact: true }).check();
      }
      await expect(page.getByText('2 documents selected', { exact: true })).toBeVisible();
      await captureXml(page, 'current-scope', 'Governance operator', 'Document picker retains selections across title searches');
      await page.getByRole('button', { name: 'Create XML link' }).click();
      await expect(page.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
      await expect(page.getByText('Selected documents', { exact: true })).toBeVisible();
      await captureXml(page, 'current-selected', 'Governance operator', 'Scoped Current edition link with two saved documents');

      sql(`INSERT INTO document_editions (id, document_id, number, parent_version_id, created_at, content)
        SELECT 'ver_supplier_onboarding_xml_audit', document_id, 900, id, '2026-12-14T13:00:00Z',
          jsonb_set(content, '{summary}', '"Revised application review cutoff"')
        FROM document_editions WHERE id='ver_supplier_onboarding_3';
        WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('doc_supplier_onboarding','ver_supplier_onboarding_xml_audit',
          'fixture_audit_xml_head','2026-12-14T13:00:00Z')), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;`);
      try {
        await withReferenceTime('2026-12-14T13:00:00Z', async () => {
          await page.goto(stablePreview);
          await expect(page.getByText('Snapshot updated', { exact: true })).toBeVisible();
          await captureXml(page, 'current-newer', 'Governance operator', 'Supplier onboarding activates a newer exact edition at unchanged URL');
        });
      } finally {
        sql("DELETE FROM effective_editions WHERE version_id='ver_supplier_onboarding_xml_audit'; DELETE FROM document_editions WHERE id='ver_supplier_onboarding_xml_audit'");
      }
      sql("UPDATE documents SET visibility='team',team_id='team_xml_hidden' WHERE id='doc_supplier_onboarding'");
      try {
        assert.equal((await page.goto(exact))?.status(), 404);
        await expect(page.getByRole('heading', { name: 'Snapshot unavailable' })).toBeVisible();
        await captureXml(page, 'current-denied', 'Governance operator', 'Saved snapshot contains an edition the viewer can no longer read');
      } finally {
        sql("UPDATE documents SET visibility='organization',team_id=NULL WHERE id='doc_supplier_onboarding'");
      }
    }
    await page.goto(website + '/record?export=preview&shelves=purpose_and_objectives');
    await expect(page.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'XML excerpt' })).toHaveCount(0);
  } finally { await browser.close(); }
});

test('public XML advances after withdrawal and blocks the withdrawn exact file', {
  skip: !process.env.WEBSITE_ORIGIN || !process.env.TEAMSEED_AUDIT_PROJECT,
}, async () => {
  const website = process.env.WEBSITE_ORIGIN!;
  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  try {
    const page = await browser.newPage({ baseURL: origin.origin });
    await signIn(page, '/work/knowledge', 'operator');
    const cookie = (await page.context().cookies()).map(({ name, value }) => name + '=' + value).join('; ');
    const csrf = csrfForRequest(new Request(origin, { headers: { Cookie: cookie } }));
    assert.ok(csrf);
    async function post(path: string, data: object, expected: number) {
      const response = await page.request.post('/api/v1' + path, { data, headers: {
        Origin: origin.origin, 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf!,
      } });
      assert.equal(response.status(), expected, response.ok() ? undefined : await response.text());
      return response.json();
    }
    const versionId = 'ver_fractal_synapse_bylaws_1';
    const documentId = 'doc_fractal_synapse_bylaws';
    const list = await page.request.get('/api/v1/publications?limit=100');
    assert.equal(list.status(), 200);
    const publications = await list.json();
    let publication = publications.items.find((item: { source: { versionId?: string }; publicSeriesState: string }) =>
      item.source.versionId === versionId && item.publicSeriesState === 'current');
    if (!publication) {
      const preview = await post('/publication-previews', {
        slug: 'bylaws', source: { kind: 'document', documentId, versionId },
      }, 201);
      assert.equal(preview.canPublish, true, JSON.stringify(preview.blockers));
      publication = await post('/publication-previews/' + preview.id + '/publish', { digest: preview.digest }, 201);
    }

    const previewUrl = website + '/api/v1/public/knowledge-xml/current/preview?shelves=bylaws';
    const visitor = await browser.newPage({ timezoneId: 'America/New_York', locale: 'en-US', colorScheme: 'light', deviceScaleFactor: 1 });
    const visual = Boolean(process.env.TEAMSEED_XML_VISUAL_OUT);
    const before = visual ? await pinnedPublicCurrent(visitor.request, website, 'website', 'before') : await (await fetch(previewUrl)).json();
    if (visual) await capturePublicCurrent(visitor, website, 'website', before.xmlUrl);
    const first = await fetch(before.xmlUrl);
    assert.equal(first.status, 200);
    assert.ok((await first.text()).includes(versionId));
    const validator = first.headers.get('ETag')!;
    await post('/publications/' + publication.id + '/withdraw', {
      versionId, reason: 'Recheck XML access after withdrawing this exact publication.',
    }, 200);

    if (visual) await pinnedPublicCurrent(visitor.request, website, 'website', 'after');
    const updated = await fetch(before.xmlUrl, { headers: { 'If-None-Match': validator } });
    assert.equal(updated.status, 200);
    assert.notEqual(updated.headers.get('Teamseed-Snapshot-Id'), before.head.snapshotId);
    assert.ok(!(await updated.text()).includes(versionId));
    const exact = await fetch(before.head.exactXmlUrl, { headers: { 'If-None-Match': validator } });
    assert.equal(exact.status, 404);
    assert.equal((await (await fetch(previewUrl)).json()).xmlUrl, before.xmlUrl);
    if (visual) await captureWithdrawnPublicCurrent(visitor, website, 'website');
    await visitor.close();
  } finally { await browser.close(); }
});

test('the website serves an approved template, blocks it after withdrawal, and renders a retryable upstream outage', {
  skip: !process.env.TEAMSEED_XML_VISUAL_OUT || !process.env.WEBSITE_ORIGIN,
}, async () => {
  const website = process.env.WEBSITE_ORIGIN!;
  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  try {
    const operator = await browser.newPage({ baseURL: origin.origin });
    await signIn(operator, '/work/knowledge', 'operator');
    const cookie = (await operator.context().cookies()).map(({ name, value }) => name + '=' + value).join('; ');
    const csrf = csrfForRequest(new Request(origin, { headers: { Cookie: cookie } }));
    assert.ok(csrf);
    const chamberIds = sql("SELECT id FROM workspace_chambers WHERE state='active' ORDER BY id").split('\n');
    assert.ok(chamberIds.length > 1);
    async function write(path: string, method: 'POST' | 'PUT', data: object, expected: number) {
      const reply = await operator.request.fetch('/api/v1/knowledge-xml' + path, { method, data, headers: {
        Origin: origin.origin, 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf!,
      } });
      assert.equal(reply.status(), expected, reply.ok() ? undefined : await reply.text());
      return reply.json();
    }
    const title = 'Cooperative bylaws and voting rules';
    const payload = { title, sourceBylawVersionId: 'ver_fractal_synapse_bylaws_1',
      sourceVotingPolicyVersionId: 'ver_cooperative_voting_policy_1', chamberIds };
    const initial = await write('/templates', 'POST', payload, 201);
    pinTemplateAddress(initial.templateId, siteTemplate);
    const path = '/templates/' + siteTemplate;
    const revised = await write(path, 'PUT', { ...payload, guidanceMarkdown: 'Review these rules with your members.',
      expectedRevision: initial.revision }, 200);
    const pin = { expectedRevision: revised.revision, snapshotId: revised.privateSeries.head.snapshotId };
    const published = await withReferenceTime('2026-12-13T15:30:00Z', async () => {
      const preview = await write(path + '/publication-preview', 'POST', pin, 201);
      return write(path + '/publication', 'PUT', {
        ...pin, state: 'published', previewId: preview.previewId, sha256: preview.sha256,
      }, 200);
    });
    const visitor = await browser.newPage({ timezoneId: 'America/New_York', locale: 'en-US', colorScheme: 'light', deviceScaleFactor: 1 });
    const snapshot = templateSnapshot('2301');
    await pinVisualSnapshot(visitor.request, published.publicSeries.head, snapshot);
    await visitor.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await visitor.goto(website + '/record?export=templates');
    const open = visitor.getByRole('link', { name: 'Open template: ' + title });
    await expect(open).toBeVisible();
    await captureXml(visitor, 'website-templates', 'Anonymous visitor', 'Fractal Synapse published template catalog');
    await open.click();
    const templateUrl = visitor.url();
    await expect(visitor.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
    await captureXml(visitor, 'website-template', 'Anonymous visitor', 'Fractal Synapse exact approved template revision');
    const urn = new URL(published.publicSeries.xmlUrl);
    const relay = new URL(urn.pathname + urn.search, website).href;
    await visitor.getByRole('button', { name: 'Copy XML link' }).click();
    await expect(visitor.getByText('XML link copied.', { exact: true })).toBeVisible();
    assert.equal(await visitor.evaluate(() => navigator.clipboard.readText()), relay);
    const downstream = await visitor.request.get(relay);
    const upstream = await visitor.request.get(new URL(urn.pathname + urn.search, origin).href);
    assert.equal(downstream.status(), 200);
    assert.deepEqual(await downstream.body(), await upstream.body());
    assert.equal(downstream.headers()['teamseed-snapshot-id'], snapshot);
    assert.equal(downstream.headers()['teamseed-sha256'], createHash('sha256').update(await downstream.body()).digest('hex'));
    await write(path + '/publication', 'PUT', {
      state: 'withdrawn', expectedRevision: published.revision, snapshotId: snapshot,
    }, 200);
    assert.equal((await visitor.request.get(relay)).status(), 404);
    assert.equal((await visitor.goto(templateUrl))?.status(), 404);
    await expect(visitor.getByText('This template is no longer published.')).toBeVisible();
    await captureXml(visitor, 'website-template-withdrawn', 'Anonymous visitor', 'Fractal Synapse withdrawal of a previously published template');

    stack('stop', 'app');
    try {
      assert.equal((await visitor.goto(website + '/record?export=preview&shelves=bylaws'))?.status(), 503);
      await expect(visitor.getByText('Teamseed is temporarily unavailable')).toBeVisible();
      await expect(visitor.getByRole('checkbox', { name: /Bylaws/ })).toBeChecked();
      await captureXml(visitor, 'website-unavailable', 'Anonymous visitor', 'Upstream Teamseed stopped while the website remains reachable');
    } finally {
      stack('up', '--wait', '--wait-timeout', '60', '--no-deps', 'app');
    }
    await visitor.getByRole('button', { name: 'Retry preview' }).click();
    await expect(visitor.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
  } finally {
    await browser.close();
  }
});

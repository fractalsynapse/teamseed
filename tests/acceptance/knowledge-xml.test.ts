import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';
import { signIn } from './browser/sign-in.ts';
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

test('public XML streams identical bytes through the website, with no record details in the preview', async () => {
  const website = process.env.WEBSITE_ORIGIN;
  assert.ok(website);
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
      await expect(page.getByRole('heading', { name: 'Exact snapshots' })).toBeVisible();
      await captureXml(page, 'current-history', 'Governance operator', 'Fractal Synapse combined audit workspace');
      await page.getByRole('link', { name: /^xml_snapshot_/ }).first().click();
      await expect(page.getByRole('link', { name: 'Download this snapshot' })).toBeVisible();
      await captureXml(page, 'current-exact', 'Governance operator', 'Fractal Synapse combined audit workspace');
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
    const before = await (await fetch(previewUrl)).json();
    if (process.env.TEAMSEED_XML_VISUAL_OUT) {
      const visitor = await browser.newPage({ timezoneId: 'America/New_York', locale: 'en-US', colorScheme: 'light', deviceScaleFactor: 1 });
      await visitor.context().grantPermissions(['clipboard-read','clipboard-write']);
      await visitor.goto(website + '/record?export=choose&shelves=bylaws');
      await expect(visitor.getByRole('button', { name: 'Preview XML export' })).toBeVisible();
      await captureXml(visitor, 'website-shelves', 'Anonymous visitor', 'Fractal Synapse combined audit publication');
      await visitor.getByRole('button', { name: 'Preview XML export' }).click();
      await expect(visitor.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
      await captureXml(visitor, 'website-preview', 'Anonymous visitor', 'Fractal Synapse combined audit publication');
      await visitor.getByRole('button', { name: 'Copy XML link' }).click();
      await expect(visitor.getByText('XML link copied.')).toBeVisible();
      assert.equal(await visitor.evaluate(() => navigator.clipboard.readText()), before.xmlUrl);
      await captureXml(visitor, 'website-copied', 'Anonymous visitor', 'Fractal Synapse combined audit publication');
      await visitor.close();
    }
    const first = await fetch(before.xmlUrl);
    assert.equal(first.status, 200);
    assert.ok((await first.text()).includes(versionId));
    const validator = first.headers.get('ETag')!;
    await post('/publications/' + publication.id + '/withdraw', {
      versionId, reason: 'Recheck XML access after withdrawing this exact publication.',
    }, 200);

    const updated = await fetch(before.xmlUrl, { headers: { 'If-None-Match': validator } });
    assert.equal(updated.status, 200);
    assert.notEqual(updated.headers.get('Teamseed-Snapshot-Id'), before.head.snapshotId);
    assert.ok(!(await updated.text()).includes(versionId));
    const exact = await fetch(before.head.exactXmlUrl, { headers: { 'If-None-Match': validator } });
    assert.equal(exact.status, 404);
    assert.equal((await (await fetch(previewUrl)).json()).xmlUrl, before.xmlUrl);
    if (process.env.TEAMSEED_XML_VISUAL_OUT) {
      const visitor = await browser.newPage({ timezoneId: 'America/New_York', locale: 'en-US', colorScheme: 'light', deviceScaleFactor: 1 });
      await visitor.goto(website + '/record?export=preview&shelves=bylaws');
      await expect(visitor.getByRole('button', { name: 'Copy XML link' })).toBeVisible();
      await captureXml(visitor, 'website-withdrawal', 'Anonymous visitor', 'Fractal Synapse withdrawn Bylaws shelf');
      await visitor.close();
    }
  } finally { await browser.close(); }
});

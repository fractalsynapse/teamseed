import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { chromium, expect } from '@playwright/test';
import { publicEditions } from '../fixtures/public-editions.ts';
import { signIn } from './browser/sign-in.ts';
import { captureInstallationSnapshot, restoreInstallationSnapshot } from './installation-snapshot.ts';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';

const project = process.env.TEAMSEED_AUDIT_PROJECT;
const baseline = process.env.TEAMSEED_PROJECT_BASELINE_IMAGE;
const restored = process.env.TEAMSEED_PROJECT_RESTORE;
const run = promisify(execFile);

test('the project migration preserves exact reports and packs, persists projects on restart, and restores the prior installation',
  { skip: !baseline }, async () => {
    assert.match(project ?? '', /^teamseed-audit-\d+$/);
    assert.equal(baseline, project + ':project-baseline');
    assert.equal(restored, project + '-restored');
    const compose = (args: string[], stack = project!, image?: string) =>
      run('docker', ['compose', '-p', stack, ...args], {
        timeout: 170_000, env: image ? { ...process.env, TEAMSEED_IMAGE: image } : process.env,
      });
    const start = (stack?: string, image?: string) => compose(['up', '--no-build', '--wait', '--wait-timeout', '150'], stack, image);
    const strategy = 'doc_supplier_onboarding';
    const read = async (path: string, headers?: HeadersInit) => {
      const response = await fetch(new URL(path, origin), { headers });
      assert.equal(response.status, 200, path + ': ' + (response.ok ? '' : await response.text()));
      return response;
    };
    const send = async (path: string, value: object, status: number) => {
      const response = await fetch(new URL(path, origin), { method: 'POST', headers: {
        Authorization: `Bearer ${await sandboxToken('api')}`, 'Idempotency-Key': randomUUID(), 'Content-Type': 'application/json',
      }, body: JSON.stringify(value) });
      assert.equal(response.status, status, await response.clone().text());
      return response.json();
    };
    const ledger = async (stack: string) => (await compose(['exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'teamseed',
      '-Atqc', 'SELECT name FROM schema_migrations ORDER BY name'], stack)).stdout;
    const publicPath = (entry: { slug: string; versionId: string }) => `/api/v1/public/records/${entry.slug}?versionId=${entry.versionId}`;
    const { purpose, objectives } = publicEditions();
    const publicRecords = () => Promise.all([purpose, ...objectives].map(async edition => (await read(publicPath(edition))).json()));

    await start(project!, baseline);
    const headers = { Authorization: `Bearer ${await sandboxToken('api')}` };
    const current = await (await read(`/api/v1/documents/${strategy}`, headers)).json();
    const update = await send(`/api/v1/documents/${strategy}/progress-updates`, {
      versionId: current.effectiveVersion.id, title: 'Legacy intake report', note: 'Evidence recorded before Projects.', evidence: [],
    }, 201);
    const exactPath = `/api/v1/documents/${strategy}/progress-updates/${update.id}`;
    const pack = await send('/api/v1/knowledge-exports', { documentIds: [strategy] }, 201);
    const bytes = Buffer.from(await (await read(pack.downloadPath, headers)).arrayBuffer());
    assert.equal(createHash('sha256').update(bytes).digest('hex'), pack.sha256);
    const beforeBooks = await publicRecords();
    const beforeLedger = await ledger(project!);
    const snapshot = await captureInstallationSnapshot(project!, baseline);

    const verifyLegacy = async () => {
      const auth = { Authorization: `Bearer ${await sandboxToken('api')}` };
      assert.deepEqual(await (await read(exactPath, auth)).json(), update);
      assert.deepEqual(Buffer.from(await (await read(pack.downloadPath, auth)).arrayBuffer()), bytes);
      assert.deepEqual(await publicRecords(), beforeBooks);
      const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
      try {
        await client.connect(transport);
        const { contents: [entry] } = await client.readResource({ uri: update.citationUri });
        assert('text' in entry);
        assert.deepEqual(JSON.parse(entry.text), update);
      } finally { await client.close(); }
    };

    await compose(['down'], project!, baseline);
    await start();
    assert.equal((await ledger(project!)).trim(), (beforeLedger + '056_progress_projects.sql').trim());
    await verifyLegacy();

    const browser = await chromium.launch();
    let exactProject: string;
    try {
      const page = await browser.newPage({ baseURL: origin.origin });
      await signIn(page, '/work/progress/projects/new', 'operator');
      await page.getByRole('textbox', { name: 'Project name' }).fill('Persisted project after upgrade');
      await page.getByRole('textbox', { name: 'What does this project deliver?' }).fill('Confirm the workspace upgrade.');
      await page.getByRole('textbox', { name: 'Project tracker URL' }).fill('https://example.invalid/tracker');
      await page.locator('.project-overview-editor [contenteditable=true]').fill('This overview survives restart.');
      await page.getByRole('button', { name: 'Create project' }).click();
      await expect(page.getByRole('heading', { name: 'Persisted project after upgrade' })).toBeVisible();
      exactProject = '/api/v1' + new URL(page.url()).pathname.replace('/work/progress', '');
    } finally { await browser.close(); }
    await compose(['down']);
    await start();
    const saved = await (await read(exactProject, { Authorization: `Bearer ${await sandboxToken('api')}` })).json();
    assert.equal(saved.title, 'Persisted project after upgrade');
    assert.equal(saved.overviewMarkdown.trim(), 'This overview survives restart.');
    await verifyLegacy();

    await compose(['down']);
    await restoreInstallationSnapshot(restored!, snapshot, baseline);
    await start(restored!, baseline);
    assert.equal(await ledger(restored!), beforeLedger);
    await verifyLegacy();
  });

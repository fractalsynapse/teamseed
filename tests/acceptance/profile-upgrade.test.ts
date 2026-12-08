import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { chromium } from '@playwright/test';
import legacyEditions from '../../fixtures/fractal-synapse-public-editions.json' with { type: 'json' };
import { signIn } from './browser/sign-in.ts';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';

const baselineImage = process.env.TEAMSEED_UPGRADE_BASELINE_IMAGE;
const project = process.env.TEAMSEED_AUDIT_PROJECT;
const run = promisify(execFile);

test('Phase 1 preserves the released workspace, published editions, identities, and saved pack across migration', { skip: !baselineImage }, async () => {
  assert.match(project ?? '', /^teamseed-audit-\d+$/);
  assert.equal(baselineImage, `${project}:phase-1-baseline`);
  const compose = (args: string[], image?: string) => run('docker', ['compose', '-p', project!, ...args], {
    timeout: 170_000, env: image ? { ...process.env, TEAMSEED_IMAGE: image } : process.env,
  });
  const start = (image?: string) => compose(['up', '--no-build', '--wait', '--wait-timeout', '150'], image);
  const hash = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
  const read = async (path: string, headers?: HeadersInit) => {
    const response = await fetch(new URL(path, origin), { headers });
    assert.equal(response.status, 200, path);
    return response;
  };
  const identity = async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ baseURL: origin.href });
      await signIn(page, '/work/account/membership', 'supplier');
      const response = await page.request.get('/api/v1/me');
      assert.equal(response.status(), 200);
      const { participantId, sessionIdentityId, memberships, membershipParticipation } = await response.json();
      assert.ok(sessionIdentityId);
      return { participantId, sessionIdentityId, membershipParticipation,
        memberships: memberships.map(({ chamberName: _label, ...membership }: Record<string, unknown>) => membership) };
    } finally { await browser.close(); }
  };
  const publicBooks = async () => Promise.all([legacyEditions.purpose, ...legacyEditions.objectives].map(async ({ slug, versionId, markdownSha256 }) => {
    const book = await (await read(`/api/v1/public/records/${slug}?versionId=${versionId}`)).json();
    assert.equal(hash(book.bodyMarkdown), markdownSha256);
    return book;
  }));
  const sql = async (statement: string) => (await compose(['exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'teamseed',
    '-v', 'ON_ERROR_STOP=1', '-Atqc', statement])).stdout.trim();

  await start(baselineImage);
  const accounts = await identity();
  const books = await publicBooks();
  const policy = await sql("SELECT document_id FROM cooperative_voting_policies WHERE workspace_id = 'ws_fractal_synapse'");
  const cursorKey = await sql("SELECT signing_key FROM library_cursor_keys WHERE workspace_id = 'ws_fractal_synapse'");
  const token = await sandboxToken('api');
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() };
  const created = await fetch(new URL('/api/v1/knowledge-exports', origin), { method: 'POST', headers,
    body: JSON.stringify({ documentIds: ['doc_supplier_onboarding'] }) });
  assert.equal(created.status, 201);
  const receipt = await created.json();
  const oldBytes = new Uint8Array(await (await read(receipt.downloadPath, headers)).arrayBuffer());
  assert.equal(hash(oldBytes), receipt.sha256);

  await compose(['down'], baselineImage);
  await start();
  assert.equal(await sql('SELECT workspace_id FROM installation_workspace'), 'ws_fractal_synapse');
  assert.equal(await sql('SELECT count(*) FROM imported_public_editions'), '4');
  assert.equal(await sql("SELECT document_id FROM cooperative_voting_policies WHERE workspace_id = 'ws_fractal_synapse'"), policy);
  assert.equal(await sql("SELECT signing_key FROM library_cursor_keys WHERE workspace_id = 'ws_fractal_synapse'"), cursorKey);
  assert.deepEqual(await identity(), accounts);
  assert.deepEqual(await publicBooks(), books);
  const restored = await read(receipt.downloadPath, { Authorization: `Bearer ${await sandboxToken('api')}` });
  assert.equal(restored.headers.get('content-disposition'), `attachment; filename="${receipt.filename}"`);
  assert.deepEqual(new Uint8Array(await restored.arrayBuffer()), oldBytes);
  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const { contents: [pack] } = await client.readResource({ uri: receipt.resourceUri });
    assert.ok('text' in pack);
    const saved = JSON.parse(pack.text);
    assert.deepEqual(saved.receipt, receipt);
    assert.equal(hash(saved.markdown), receipt.sha256);
  } finally { await client.close(); }
  await compose(['run', '--rm', 'migrate']);
  assert.equal(await sql('SELECT count(*) FROM imported_public_editions'), '4');
});

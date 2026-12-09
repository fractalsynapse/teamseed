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
import { readReleasedGovernance, recordReleasedGovernance } from './released-governance.ts';
import { verifyMigratedWebsite } from './website-upgrade.ts';

const legacyEditions = publicEditions();
const baselineImage = process.env.TEAMSEED_UPGRADE_BASELINE_IMAGE;
const project = process.env.TEAMSEED_AUDIT_PROJECT;
const rollbackProject = process.env.TEAMSEED_UPGRADE_RESTORE_PROJECT;
const websiteAudit = process.env.TEAMSEED_WEBSITE_AUDIT === '1';
const run = promisify(execFile);

// Switch the restored deployment through its existing settings UI and read the public API anonymously.
async function externalReaderHandoff(canonicalOrigin: string, savedPackPath: string, savedPackBytes: Uint8Array) {
  const read = async (path: string) => {
    const response = await fetch(new URL(path, origin));
    assert.equal(response.status, 200, path);
    return response;
  };
  const library = '/api/v1/public/records?type=objective';
  const preview = '/api/v1/public/knowledge-export/preview?shelves=purpose_and_objectives';
  const downloadPath = '/api/v1/public/knowledge-export?shelves=purpose_and_objectives';
  const { slug, versionId } = legacyEditions.objectives[0];
  const currentReader = `/api/v1/public/records/${slug}`;
  const exactReader = `${currentReader}?versionId=${versionId}`;
  const readProjections = () => Promise.all([library, currentReader, exactReader].map(async path => (await read(path)).json()));
  const before = await readProjections();
  const beforeManifest = await (await read(preview)).json();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ baseURL: origin.href });
    await signIn(page, '/work/admin/organization', 'operator');
    await page.getByRole('radio', { name: /^Use your website/ }).check();
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByRole('status')).toContainText('Organization settings saved');
    await expect(page.getByRole('link', { name: 'Open public library' })).toHaveAttribute('href', `${canonicalOrigin}/record`);
  } finally { await browser.close(); }

  const profile = await (await read('/api/v1/public/workspace')).json();
  assert.equal(profile.publicReaderMode, 'external');
  assert.equal(profile.publicRecordOrigin, canonicalOrigin);
  const handoffBrowser = await chromium.launch();
  try {
    const page = await handoffBrowser.newPage({ baseURL: origin.href });
    await page.goto('/sign-in');
    await expect(page.getByRole('link', { name: 'Public site' })).toHaveAttribute('href', `${canonicalOrigin}/`);
    await expect(page.getByRole('link', { name: 'Fractal Synapse' })).toHaveAttribute('href', `${canonicalOrigin}/`);
    await page.goto('/sign-in/recovery?linked=1');
    await expect(page.getByRole('link', { name: 'Contact Fractal Synapse' })).toHaveAttribute('href',
      `${canonicalOrigin}/get-involved?topic=account_access#contact`);
    await expect(page.getByRole('link', { name: 'Back to sign in', exact: true }).first()).toHaveAttribute('href', '/sign-in');
    await signIn(page, '/work/account/membership', 'operator');
    await expect(page.getByRole('link', { name: 'Learn about investor membership' })).toHaveAttribute('href',
      `${canonicalOrigin}/cooperative/membership/investors`);
    await expect(page.getByRole('link', { name: 'View investor invitations' })).toHaveAttribute('href', '/work/account/invitations');
  } finally { await handoffBrowser.close(); }
  assert.deepEqual(await readProjections(), before);
  const manifest = await (await read(preview)).json();
  assert.deepEqual(manifest.editions, beforeManifest.editions);
  assert.deepEqual(manifest.shelves, ['purpose_and_objectives']);
  assert.equal((await fetch(new URL(`${currentReader}?versionId=ver_unknown`, origin))).status, 404);

  const download = await read(downloadPath);
  assert.equal(download.headers.get('content-type'), 'text/markdown; charset=utf-8');
  assert.equal(download.headers.get('content-disposition'), 'attachment; filename="teamseed-public-knowledge.md"');
  assert.equal(download.headers.get('cache-control'), 'no-store');
  const body = await download.text();
  for (const { slug, versionId } of [legacyEditions.purpose, ...legacyEditions.objectives]) {
    const exactPath = `/record/${slug}/versions/${versionId}`;
    assert.ok(body.includes(`Citation: <${canonicalOrigin}${exactPath}>`), exactPath);
    assert.ok(!body.includes(`${origin.origin}${exactPath}`), exactPath);
  }

  const oldPack = await fetch(new URL(savedPackPath, origin), { headers: { Authorization: `Bearer ${await sandboxToken('api')}` } });
  assert.equal(oldPack.status, 200);
  assert.deepEqual(new Uint8Array(await oldPack.arrayBuffer()), savedPackBytes);
}

test('Phase 1 preserves the released workspace, published editions, identities, and saved pack across migration', { skip: !baselineImage }, async () => {
  assert.match(project ?? '', /^teamseed-audit-\d+$/);
  assert.equal(baselineImage, `${project}:phase-1-baseline`);
  if (rollbackProject) assert.equal(rollbackProject, `${project}-restored`);
  const compose = (args: string[], image?: string, name = project!) => run('docker', ['compose', '-p', name, ...args], {
    timeout: 170_000, env: image ? {
      ...process.env, TEAMSEED_IMAGE: image, COMPOSE_FILE: process.env.TEAMSEED_UPGRADE_BASELINE_COMPOSE,
    } : process.env,
  });
  const start = (image?: string, name?: string) => compose(['up', '--no-build', '--wait', '--wait-timeout', '150'], image, name);
  const hash = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
  const read = async (path: string, headers?: HeadersInit) => {
    const response = await fetch(new URL(path, origin), { headers });
    assert.equal(response.status, 200, path);
    return response;
  };
  const identity = async (account: 'operator' | 'supplier') => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ baseURL: origin.href });
      await signIn(page, '/work/account/membership', account);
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
  const sql = async (statement: string, name?: string) => (await compose(['exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'teamseed',
    '-v', 'ON_ERROR_STOP=1', '-Atqc', statement], undefined, name)).stdout.trim();

  await start(baselineImage);
  const supplier = await identity('supplier');
  const checkHistory = rollbackProject || websiteAudit;
  const operator = checkHistory ? await identity('operator') : undefined;
  const books = await publicBooks();
  const policy = await sql("SELECT document_id FROM cooperative_voting_policies WHERE workspace_id = 'ws_fractal_synapse'");
  const cursorKey = await sql("SELECT signing_key FROM library_cursor_keys WHERE workspace_id = 'ws_fractal_synapse'");
  const records = checkHistory ? await recordReleasedGovernance(async ballotId => {
    assert.match(ballotId, /^ballot_[a-f\d-]+$/);
    const changed = await sql(`UPDATE ballots SET mode = 'binding' WHERE id = '${ballotId}' AND mode = 'sandbox' RETURNING id`);
    assert.equal(changed, ballotId);
  }) : undefined;
  const historicalGovernance = records && await readReleasedGovernance(records, 'released');
  const token = await sandboxToken('api');
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() };
  const createPack = (requestHeaders: HeadersInit) => fetch(new URL('/api/v1/knowledge-exports', origin), { method: 'POST', headers: requestHeaders,
    body: JSON.stringify({ documentIds: ['doc_supplier_onboarding'] }) });
  const created = await createPack(headers);
  assert.equal(created.status, 201);
  const receipt = await created.json();
  const oldBytes = new Uint8Array(await (await read(receipt.downloadPath, headers)).arrayBuffer());
  assert.equal(hash(oldBytes), receipt.sha256);
  const migrationLedger = 'SELECT name, checksum FROM schema_migrations ORDER BY name';
  const releasedLedger = rollbackProject ? await sql(migrationLedger) : undefined;
  const snapshot = rollbackProject ? await captureInstallationSnapshot(project!, baselineImage) : undefined;

  const verifySavedPack = async () => {
    const response = await read(receipt.downloadPath, { Authorization: `Bearer ${await sandboxToken('api')}` });
    assert.equal(response.headers.get('content-disposition'), `attachment; filename="${receipt.filename}"`);
    assert.deepEqual(new Uint8Array(await response.arrayBuffer()), oldBytes);
    const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
    try {
      await client.connect(transport);
      const { contents: [pack] } = await client.readResource({ uri: receipt.resourceUri });
      assert.ok('text' in pack);
      const saved = JSON.parse(pack.text);
      assert.deepEqual(saved.receipt, receipt);
      assert.equal(hash(saved.markdown), receipt.sha256);
    } finally { await client.close(); }
  };

  await compose(['down'], baselineImage);
  await start();
  assert.equal(await sql('SELECT workspace_id FROM installation_workspace'), 'ws_fractal_synapse');
  assert.equal(await sql('SELECT count(*) FROM imported_public_editions'), '4');
  assert.equal(await sql("SELECT document_id FROM cooperative_voting_policies WHERE workspace_id = 'ws_fractal_synapse'"), policy);
  assert.equal(await sql("SELECT signing_key FROM library_cursor_keys WHERE workspace_id = 'ws_fractal_synapse'"), cursorKey);
  assert.deepEqual(await identity('supplier'), supplier);
  if (operator) assert.deepEqual(await identity('operator'), operator);
  assert.deepEqual(await publicBooks(), books);
  if (records) assert.deepEqual(await readReleasedGovernance(records, 'upgraded'), historicalGovernance);
  await verifySavedPack();
  await compose(['run', '--rm', 'migrate']);
  assert.equal(await sql('SELECT count(*) FROM imported_public_editions'), '4');
  if (process.env.TEAMSEED_PUBLIC_READER_ORIGIN) {
    const canonicalOrigin = new URL(process.env.TEAMSEED_PUBLIC_READER_ORIGIN).origin;
    await externalReaderHandoff(canonicalOrigin, receipt.downloadPath, oldBytes);
    if (websiteAudit) {
      await verifyMigratedWebsite(canonicalOrigin);
      assert.ok(records);
      assert.deepEqual(await readReleasedGovernance(records, 'upgraded', canonicalOrigin), historicalGovernance);
    }
    console.log('The external reader switch retained the public projections and original saved pack.');
  }
  if (snapshot && rollbackProject) {
    assert.notEqual(await sql(migrationLedger), releasedLedger);
    await compose(['down']);
    await restoreInstallationSnapshot(rollbackProject, snapshot, baselineImage);
    await start(baselineImage, rollbackProject);
    assert.equal(await sql(migrationLedger, rollbackProject), releasedLedger);
    assert.deepEqual(await identity('supplier'), supplier);
    assert.deepEqual(await identity('operator'), operator);
    assert.deepEqual(await publicBooks(), books);
    if (records) assert.deepEqual(await readReleasedGovernance(records, 'restored'), historicalGovernance);
    await verifySavedPack();
    headers.Authorization = `Bearer ${await sandboxToken('api')}`;
    const replay = await createPack(headers);
    assert.equal(replay.status, 201);
    assert.deepEqual(await replay.json(), receipt);
    console.log('The released build reopened both identities, exact editions, and the original pack and retry receipt after rollback.');
  }
});

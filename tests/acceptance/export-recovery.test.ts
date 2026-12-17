import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { chromium, type Page } from '@playwright/test';
import { apiEndpoint } from '../../packages/ui/src/site/api-client.ts';
import { signIn } from './browser/sign-in.ts';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';
import { captureInstallationSnapshot, restoreInstallationSnapshot } from './installation-snapshot.ts';

const project = process.env.TEAMSEED_ACCEPTANCE_EXPORT_PROJECT;
const run = promisify(execFile);

async function linkedAccount(page: Page, expectedProvider: 'teamseed' | 'platfolio') {
  const response = await page.request.get(apiEndpoint('getSession'));
  assert.equal(response.status(), 200);
  const { participantId, identities, sessionIdentityId, memberships, membershipParticipation } = await response.json();
  assert.ok(participantId && sessionIdentityId);
  const identity = identities.find(({ id }: { id: string }) => id === sessionIdentityId);
  assert.equal(identity?.provider, expectedProvider);
  return { participantId, identity, memberships, membershipParticipation };
}

test('a saved pack survives a new governing edition, restart, and restoration', { skip: !project }, async () => {
  assert.match(project!, /^teamseed-audit-\d+$/);
  const compose = (args: string[], input?: Buffer | string) => execFileSync('docker', ['compose', '-p', project!, ...args], {
    input, timeout: 90_000, stdio: ['pipe', 'pipe', 'pipe'],
  });
  const db = (sql: string) => compose(['exec', '-T', 'postgres', 'psql', '-v', 'ON_ERROR_STOP=1', '-U', 'postgres', '-d', 'teamseed'], sql);
  let token = await sandboxToken('api');
  const submit = (key: string) => fetch(new URL('/api/v1/knowledge-exports', origin), {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Idempotency-Key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentIds: ['doc_supplier_onboarding'] }),
  });
  const create = async (key = randomUUID()) => {
    const response = await submit(key);
    assert.equal(response.status, 201);
    return response.json();
  };
  const read = (id: string) => fetch(new URL(`/api/v1/knowledge-exports/${id}`, origin), { headers: { Authorization: `Bearer ${token}` } });

  const firstKey = randomUUID();
  const first = await create(firstKey);
  const before = await (await read(first.exportId)).json();
  assert.match(before.markdown, /15 business days/);

  // The isolated fixture advances the edition clock without emulating a governed ballot.
  db(`
    INSERT INTO document_editions (id, document_id, number, parent_version_id, created_at, content)
    SELECT 'ver_supplier_onboarding_4', document_id, 4, id, now(),
      jsonb_set(jsonb_set(content, '{bodyMarkdown}', to_jsonb(replace(content->>'bodyMarkdown', '15 business days', '10 business days'))), '{measureTargets,0,target}', '"10"')
    FROM document_editions WHERE id = 'ver_supplier_onboarding_3';
    WITH fixture(document_id,version_id,decision_id,effective_at) AS (VALUES ('doc_supplier_onboarding', 'ver_supplier_onboarding_4', 'fixture_export_transition', now())), pinned AS (INSERT INTO effective_editions (document_id, version_id, effective_at) SELECT document_id::text, version_id::text, effective_at::timestamptz FROM fixture ON CONFLICT(version_id) DO NOTHING RETURNING version_id) INSERT INTO edition_effective_evidence (version_id, decision_id) SELECT pinned.version_id, fixture.decision_id::text FROM pinned JOIN fixture ON fixture.version_id=pinned.version_id WHERE fixture.decision_id IS NOT NULL ON CONFLICT(version_id) DO NOTHING;
  `);
  const second = await create();
  assert.match((await (await read(second.exportId)).json()).markdown, /10 business days/);
  assert.deepEqual(await (await read(first.exportId)).json(), before);

  db("UPDATE documents SET visibility='team',team_id='team_export_hidden' WHERE id='doc_supplier_onboarding'");
  try {
    assert.equal((await read(first.exportId)).status, 404);
    assert.equal((await submit(firstKey)).status, 404);
    assert.equal((await fetch(new URL(first.downloadPath, origin), { headers: { Authorization: `Bearer ${token}` } })).status, 404);
    const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
    try {
      await client.connect(transport);
      await assert.rejects(client.readResource({ uri: first.resourceUri }), /unavailable/);
    } finally { await client.close(); }
  } finally {
    db("UPDATE documents SET visibility='organization',team_id=NULL WHERE id='doc_supplier_onboarding'");
  }

  assert.match(first.exportId, /^pack_[A-Za-z0-9_-]+$/);
  const artifact = `/var/lib/treeseed/exports/${first.exportId}.md`;
  const backup = compose(['exec', '-T', 'app', 'cat', artifact]);
  assert.equal(createHash('sha256').update(backup).digest('hex'), first.sha256);
  // Keep the event loop running while the old HTTP listener closes its connections.
  await run('docker', ['compose', '-p', project!, 'down'], { timeout: 90_000 });
  await run('docker', ['compose', '-p', project!, 'up', '--wait', '--wait-timeout', '90'], { timeout: 100_000 });
  token = await sandboxToken('api');
  assert.deepEqual(await (await read(first.exportId)).json(), before);

  compose(['exec', '-T', 'app', 'rm', artifact]);
  try {
    assert.equal((await read(first.exportId)).status, 503);
  } finally {
    compose(['exec', '-T', 'app', 'sh', '-c', 'umask 077; cat > "$1"', 'restore', artifact], backup);
  }
  assert.deepEqual(await (await read(first.exportId)).json(), before);
});

test('a disposable Compose restore keeps both sign-in methods, exact citations, and saved exports', { skip: !project }, async () => {
  assert.match(project!, /^teamseed-audit-\d+$/);
  const restored = `${project}-restored`;
  const composeAsync = (name: string, args: string[]) => run('docker', ['compose', '-p', name, ...args], { timeout: 160_000 });
  const initialToken = await sandboxToken('api');
  const authorization = { Authorization: `Bearer ${initialToken}` };
  const documentId = 'doc_supplier_onboarding', measureId = 'measure_supplier_review_duration';
  const versionId = 'ver_supplier_onboarding_4';
  const publicPath = `/api/v1/public/records/supplier-onboarding?versionId=${versionId}`;
  const post = (path: string, key: string, body: object) => fetch(new URL(path, origin), {
    method: 'POST', headers: { ...authorization, 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify(body),
  });
  const packKey = randomUUID(), packInput = { documentIds: [documentId] };
  const packResponse = await post('/api/v1/knowledge-exports', packKey, packInput);
  assert.equal(packResponse.status, 201);
  const pack = await packResponse.json();
  const streamPack = (headers: Record<string, string>) => fetch(new URL(pack.downloadPath, origin), { headers });
  const initialStream = await streamPack(authorization);
  assert.equal(initialStream.status, 200);
  const initialBytes = Buffer.from(await initialStream.arrayBuffer());
  const observationKey = randomUUID(), observationInput = { observedAt: '2026-11-28T13:00:00.000000042Z', value: '12', evidence: [] };
  const observationPath = `/api/v1/measures/${measureId}/observations`;
  const observationResponse = await post(observationPath, observationKey, observationInput);
  assert.equal(observationResponse.status, 201);
  const observation = await observationResponse.json();

  const browser = await chromium.launch();
  let bundledAccount: Awaited<ReturnType<typeof linkedAccount>>;
  let brokeredAccount: Awaited<ReturnType<typeof linkedAccount>>;
  try {
    const operator = await browser.newPage({ baseURL: origin.href });
    await signIn(operator, '/work/account', 'operator');
    bundledAccount = await linkedAccount(operator, 'teamseed');
    const csrf = await operator.locator('input[name="csrf"]').inputValue();
    const headers = () => ({ 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf });
    const prepared = await operator.request.post('/api/v1/publication-previews', { headers: headers(),
      data: { source: { kind: 'document', documentId, versionId }, slug: 'supplier-onboarding' } });
    assert.equal(prepared.status(), 201);
    const preview = await prepared.json();
    assert.equal(preview.canPublish, true);
    const recorded = await operator.request.post(`/api/v1/publication-previews/${preview.id}/publish`, { headers: headers(),
      data: { digest: preview.digest } });
    assert.equal(recorded.status(), 201);
    const supplier = await browser.newPage({ baseURL: origin.href });
    await signIn(supplier, '/work/account/membership', 'supplier');
    brokeredAccount = await linkedAccount(supplier, 'platfolio');
    const holding = brokeredAccount.memberships.find(({ organizationId }: { organizationId: string }) => organizationId === 'org_fixture_supplier');
    assert.equal(holding?.class, 'supplier');
    assert.ok(brokeredAccount.membershipParticipation.some(({ membershipId, capacity }: { membershipId: string; capacity: string }) =>
      membershipId === holding.id && capacity === 'authorized_representative'));
  } finally { await browser.close(); }

  const published = await fetch(new URL(publicPath, origin));
  assert.equal(published.status, 200);
  const publicEdition = await published.json();

  const snapshot = await captureInstallationSnapshot(project!);
  await composeAsync(project!, ['down']);

  try {
    await restoreInstallationSnapshot(restored, snapshot);
    await composeAsync(restored, ['up', '--wait', '--wait-timeout', '120']);

    assert.equal((await fetch(new URL('/readyz', origin))).status, 200);
    const restoredBrowser = await chromium.launch();
    try {
      const operator = await restoredBrowser.newPage({ baseURL: origin.href });
      await signIn(operator, '/work/account', 'operator');
      assert.deepEqual(await linkedAccount(operator, 'teamseed'), bundledAccount);
      const supplier = await restoredBrowser.newPage({ baseURL: origin.href });
      await signIn(supplier, '/work/account/membership', 'supplier');
      assert.deepEqual(await linkedAccount(supplier, 'platfolio'), brokeredAccount);
    } finally { await restoredBrowser.close(); }
    assert.deepEqual(await (await post('/api/v1/knowledge-exports', packKey, packInput)).json(), pack);
    assert.deepEqual(await (await post(observationPath, observationKey, observationInput)).json(), observation);
    const exact = `${observationPath}/${observation.id}`;
    assert.equal((await fetch(new URL(exact, origin))).status, 401);
    const currentToken = await sandboxToken('api');
    const headers = { Authorization: `Bearer ${currentToken}` };
    assert.deepEqual(await (await fetch(new URL(exact, origin), { headers })).json(), observation);
    assert.deepEqual(await (await fetch(new URL(publicPath, origin))).json(), publicEdition);
    const stream = await streamPack(headers);
    assert.equal(stream.status, 200);
    assert.equal(stream.headers.get('content-disposition'), `attachment; filename="${pack.filename}"`);
    const buffer = Buffer.from(await stream.arrayBuffer());
    assert.deepEqual(buffer, initialBytes);
    assert.equal(createHash('sha256').update(buffer).digest('hex'), pack.sha256);

    const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
    try {
      await client.connect(transport);
      const citable = await client.readResource({ uri: `teamseed://measures/${measureId}/observations/${observation.id}` });
      const restoredPack = await client.readResource({ uri: pack.resourceUri });
      const recorded = citable.contents[0], exported = restoredPack.contents[0];
      assert.ok('text' in recorded && 'text' in exported);
      assert.deepEqual(JSON.parse(recorded.text), observation);
      assert.equal(JSON.parse(exported.text).markdown, buffer.toString('utf8'));
      assert.equal((await fetch(new URL(exact, origin), { headers: { Authorization: `Bearer ${await sandboxToken('mcp')}` } })).status, 401);
    } finally { await client.close(); }
  } finally {
    await composeAsync(restored, ['down', '--volumes']);
  }
});

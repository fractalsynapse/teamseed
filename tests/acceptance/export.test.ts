import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';

const hash = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');

test('selected exports replay, stream, and reopen the same complete artifact through MCP', async () => {
  const apiToken = await sandboxToken('api');
  const authorization = { Authorization: `Bearer ${apiToken}` };
  const key = randomUUID();
  const create = (documentIds: string[]) => fetch(new URL('/api/v1/knowledge-exports', origin), {
    method: 'POST', headers: { ...authorization, 'Idempotency-Key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ documentIds }),
  });
  const ids = ['doc_supplier_onboarding', 'doc_improve_supplier_participation'];
  const requested = await create(ids);
  assert.equal(requested.status, 201);
  assert.equal(requested.headers.get('cache-control'), 'no-store');
  const receipt = await requested.json();
  assert.deepEqual(await (await create([...ids].reverse())).json(), receipt);
  assert.equal((await create(ids.slice(0, 1))).status, 409);
  assert.equal(receipt.documentCount, 2);
  assert.equal(receipt.selection, 'selected_documents');
  assert.equal(receipt.origin, 'api');

  const snapshotResponse = await fetch(new URL(`/api/v1/knowledge-exports/${receipt.exportId}`, origin), { headers: authorization });
  assert.equal(snapshotResponse.status, 200);
  assert.equal(snapshotResponse.headers.get('cache-control'), 'no-store');
  const saved = await snapshotResponse.json();
  assert.match(saved.markdown, /15 business days/);
  assert.match(saved.markdown, /## Record handling/);
  assert.match(saved.markdown, /Success criterion/);
  assert.ok(saved.editions.some((edition: { versionId: string }) => edition.versionId === 'ver_supplier_onboarding_3'));
  assert.equal(hash(saved.markdown), receipt.sha256);

  const interrupted = await fetch(new URL(receipt.downloadPath, origin), { headers: authorization });
  assert.equal(interrupted.status, 200);
  await interrupted.body?.cancel();
  const download = await fetch(new URL(receipt.downloadPath, origin), { headers: authorization });
  assert.equal(download.headers.get('cache-control'), 'no-store');
  assert.equal(download.headers.get('content-disposition'), `attachment; filename="${receipt.filename}"`);
  assert.match(download.headers.get('content-type') ?? '', /^text\/markdown;.*charset=utf-8/);
  assert.equal(hash(new Uint8Array(await download.arrayBuffer())), receipt.sha256);

  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const resource = await client.readResource({ uri: receipt.resourceUri });
    const result = resource.contents[0];
    assert.ok('text' in result && typeof result.text === 'string');
    assert.deepEqual(JSON.parse(result.text), saved);
  } finally { await client.close(); }
});

test('the MCP export tool can select all approved books without a page limit', async () => {
  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const tool = await client.callTool({ name: 'teamseed_export_knowledge', arguments: { idempotencyKey: randomUUID() } });
    const data = tool.structuredContent as { ok: boolean; result: { documentCount: number; resourceUri: string; sha256: string; origin: string; selection: string } };
    assert.equal(data.ok, true);
    assert.ok(data.result.documentCount > 30);
    assert.equal(data.result.origin, 'mcp');
    assert.equal(data.result.selection, 'all_authorized');
    const resource = await client.readResource({ uri: data.result.resourceUri });
    const content = resource.contents[0];
    assert.ok('text' in content && typeof content.text === 'string');
    const pack = JSON.parse(content.text);
    assert.equal(pack.editions.length, data.result.documentCount);
    assert.equal(hash(pack.markdown), data.result.sha256);
    assert.doesNotMatch(pack.markdown, /Restricted fixture objective/);
    if (process.env.TEAMSEED_ACCEPTANCE_EXPECT_LARGE === '1') {
      assert.ok(Buffer.byteLength(pack.markdown) > 2 * 1024 * 1024);
      const headers = { Authorization: `Bearer ${await sandboxToken('api')}` };
      const file = new URL(pack.receipt.downloadPath, origin);
      const interrupted = await fetch(file, { headers });
      assert.equal(interrupted.status, 200);
      const reader = interrupted.body!.getReader();
      assert.ok((await reader.read()).value?.byteLength);
      await reader.cancel();
      const retried = await fetch(file, { headers });
      assert.equal(retried.status, 200);
      assert.equal(hash(new Uint8Array(await retried.arrayBuffer())), data.result.sha256);
    }
  } finally { await client.close(); }
});

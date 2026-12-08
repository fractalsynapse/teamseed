import assert from 'node:assert/strict';
import { test } from 'node:test';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';

const documentId = 'doc_supplier_onboarding';
const versionId = 'ver_supplier_onboarding_3';

test('HTTP and the exact MCP edition resource return the same saved book', async () => {
  const apiToken = await sandboxToken('api');
  const path = `/api/v1/documents/${documentId}/versions/${versionId}`;
  const response = await fetch(new URL(path, origin), { headers: { Authorization: `Bearer ${apiToken}` } });
  assert.equal(response.status, 200);
  const edition = await response.json();
  assert.equal(edition.id, versionId);
  assert.equal(edition.title, 'Supplier onboarding');
  assert.match(edition.bodyMarkdown, /15 business days/);
  assert.equal(edition.ogsm.parent.documentId, 'doc_improve_supplier_participation');

  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const tool = await client.callTool({ name: 'teamseed_get_document_version', arguments: { documentId, versionId } });
    assert.deepEqual(tool.structuredContent, { ok: true, result: edition });
    const resource = await client.readResource({ uri: edition.citationUri });
    const content = resource.contents[0];
    assert.ok('text' in content && typeof content.text === 'string');
    assert.deepEqual(JSON.parse(content.text), edition);
  } finally {
    await client.close();
  }
});

test('an exact read does not fall back to the current edition or accept the MCP audience over HTTP', async () => {
  const wrongAudience = await sandboxToken('mcp');
  const exact = new URL(`/api/v1/documents/${documentId}/versions/${versionId}`, origin);
  assert.equal((await fetch(exact, { headers: { Authorization: `Bearer ${wrongAudience}` } })).status, 401);
  const apiToken = await sandboxToken('api');
  const missing = new URL(`/api/v1/documents/${documentId}/versions/ver_nonexistent`, origin);
  assert.equal((await fetch(missing, { headers: { Authorization: `Bearer ${apiToken}` } })).status, 404);
});

test('visible OGSM filters apply before paging and a cursor stays bound to those filters', async () => {
  const apiToken = await sandboxToken('api');
  const list = new URL('/api/v1/documents?types=strategy&goalId=doc_improve_supplier_participation&limit=4', origin);
  const headers = { Authorization: `Bearer ${apiToken}` };
  const firstResponse = await fetch(list, { headers });
  assert.equal(firstResponse.status, 200);
  const first = await firstResponse.json();
  assert.equal(first.items.length, 4);
  assert.ok(first.nextCursor);
  for (const item of first.items) {
    assert.equal(item.ogsmParent.documentId, 'doc_improve_supplier_participation');
    assert.equal(item.successCriterion, undefined);
  }

  list.searchParams.set('cursor', first.nextCursor);
  const second = await (await fetch(list, { headers })).json();
  assert.equal(second.items.length, 4);
  assert.ok(second.items.every((item: { id: string }) => !first.items.some((prior: { id: string }) => prior.id === item.id)));
  list.searchParams.set('q', 'onboarding');
  assert.equal((await fetch(list, { headers })).status, 400);

  const hidden = new URL('/api/v1/documents?objectiveId=doc_restricted_objective', origin);
  assert.equal((await fetch(hidden, { headers })).status, 404);
  const intersection = new URL('/api/v1/documents?types=strategy&objectiveId=doc_public_benefit&goalId=doc_improve_supplier_participation', origin);
  assert.deepEqual(await (await fetch(intersection, { headers })).json(), { items: [], nextCursor: null, total: 0 });
});

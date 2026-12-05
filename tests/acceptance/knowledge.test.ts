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

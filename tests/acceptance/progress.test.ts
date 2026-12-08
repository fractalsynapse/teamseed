import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';

const measureId = 'measure_supplier_review_duration';
const measurePath = `/api/v1/measures/${measureId}`;

test('API and MCP agree on the recorded observation, exact citation, and target in force', async () => {
  const headers = { Authorization: `Bearer ${await sandboxToken('api')}`, 'Content-Type': 'application/json' };
  const request = (path: string, options?: RequestInit) => fetch(new URL(path, origin), { ...options, headers: { ...headers, ...options?.headers } });
  const current = await request(measurePath);
  assert.equal(current.status, 200);
  const currentMeasure = await current.json();
  assert.equal(currentMeasure.target, '15');
  assert.equal(currentMeasure.registeredVia, null);
  const payload = { value: '12', observedAt: '2026-11-28T13:00:00.000000042Z', evidence: [] };
  const idempotency = randomUUID();
  const record = (input: object, key: string) => request(`${measurePath}/observations`, {
    method: 'POST', headers: { 'Idempotency-Key': key, 'X-Teamseed-Recorded-Via': 'mcp' }, body: JSON.stringify(input),
  });
  assert.equal((await record({ ...payload, recordedVia: 'mcp' }, randomUUID())).status, 422);
  const first = await record(payload, idempotency);
  assert.equal(first.status, 201);
  const observation = await first.json();
  assert.equal(observation.recordedVia, 'api');
  assert.deepEqual(await (await record(payload, idempotency)).json(), observation);
  assert.equal(observation.targetAtObservation, '15');
  assert.equal(observation.targetComparisonAtObservation, 'at_most');
  assert.equal(observation.targetResultAtObservation, 'within_target');
  assert.equal(observation.reportingSourceLabelAtObservation, 'Operations reporting');
  assert.equal(observation.strategyVersionId, 'ver_supplier_onboarding_3');
  assert.equal(observation.observedAt, payload.observedAt);
  assert.deepEqual(await (await request(`${measurePath}/observations/${observation.id}`)).json(), observation);
  assert.equal((await request(`/api/v1/measures/measure_unknown/observations/${observation.id}`)).status, 404);

  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const options = '/api/v1/progress/strategy-options?q=supplier&limit=2';
    const apiChoices = await request(options);
    assert.equal(apiChoices.status, 200);
    assert.equal(apiChoices.headers.get('Cache-Control'), 'private, no-store');
    const page = await apiChoices.json();
    assert.equal(page.items.length, 2);
    assert.ok(page.nextCursor);
    const toolChoices = await client.callTool({ name: 'teamseed_list_measure_strategies', arguments: { q: 'supplier', limit: 2 } });
    assert.deepEqual(toolChoices.structuredContent, { ok: true, result: page });
    assert.equal((await request('/api/v1/progress/strategy-options?strategyId=doc_supplier_onboarding&q=supplier')).status, 400);
    const resource = await client.readResource({ uri: `teamseed://measures/${measureId}/observations/${observation.id}` });
    const content = resource.contents[0];
    assert.ok('text' in content);
    assert.deepEqual(JSON.parse(content.text), observation);

    const writeThroughMcp = (input: typeof payload, key: string) => client.callTool({
      name: 'teamseed_record_observation', arguments: { measureId, ...input, idempotencyKey: key },
    });
    const mcpRetry = await writeThroughMcp(payload, idempotency);
    assert.deepEqual(mcpRetry.structuredContent, { ok: true, result: observation });

    const mcpKey = randomUUID();
    const mcpWrite = await writeThroughMcp(payload, mcpKey);
    const apiRetry = await record(payload, mcpKey);
    assert.equal(apiRetry.status, 201);
    const mcpObservation = await apiRetry.json();
    assert.equal(mcpObservation.recordedVia, 'mcp');
    assert.deepEqual(mcpWrite.structuredContent, { ok: true, result: mcpObservation });
    assert.equal((await record({ ...payload, value: '10' }, mcpKey)).status, 409);

    const concurrentKey = randomUUID();
    const [apiRace, mcpRace] = await Promise.all([record(payload, concurrentKey), writeThroughMcp(payload, concurrentKey)]);
    assert.equal(apiRace.status, 201);
    const committed = await apiRace.json();
    assert.ok(['api', 'mcp'].includes(committed.recordedVia));
    assert.deepEqual(mcpRace.structuredContent, { ok: true, result: committed });
    const exact = await client.readResource({ uri: `teamseed://measures/${measureId}/observations/${committed.id}` });
    const stored = exact.contents[0];
    assert.ok('text' in stored);
    assert.deepEqual(JSON.parse(stored.text), committed);
    const old = await request(`${measurePath}/observations/obs_supplier_review_duration_sample`);
    assert.equal(old.status, 200);
    assert.equal((await old.json()).recordedVia, null);
  } finally {
    await client.close();
  }
});

test('API and MCP reopen the same version-pinned goal update and find it through the exact edition filter', async () => {
  const documentId = 'doc_improve_supplier_participation';
  const versionId = 'ver_improve_supplier_participation_1';
  const key = randomUUID();
  const payload = { versionId, title: `Supplier participation ${key}`, note: 'Four of six reviews met the applicable target.',
    evidence: [{ type: 'measure', id: measureId }] };
  const auth = { Authorization: `Bearer ${await sandboxToken('api')}` };
  const headers = { ...auth, 'Content-Type': 'application/json', 'Idempotency-Key': key };
  const endpoint = new URL(`/api/v1/documents/${documentId}/progress-updates`, origin);
  const query = new URLSearchParams({ documentId, versionId, limit: '1' });
  const response = await fetch(endpoint, { method: 'POST', headers, body: JSON.stringify(payload) });
  assert.equal(response.status, 201);
  const saved = await response.json();
  assert.equal(saved.versionId, versionId);
  assert.equal(saved.documentType, 'goal');
  assert.equal(saved.editionNumber, 1);
  assert.equal(saved.documentTitle, 'Improve supplier participation');
  assert.equal(saved.recordedVia, 'api');
  assert.equal(saved.actorId, 'sandbox-drafter');
  assert.equal(saved.sponsorId, null);
  assert.deepEqual(saved.evidence, payload.evidence);
  assert.deepEqual(await (await fetch(`${endpoint}/${saved.id}`, { headers: auth })).json(), saved);
  assert.equal((await fetch(new URL(`/api/v1/documents/doc_supplier_onboarding/progress-updates/${saved.id}`, origin), { headers: auth })).status, 404);
  const listed = await (await fetch(new URL(`/api/v1/progress/updates?${query}`, origin), { headers: auth })).json();
  assert.deepEqual(listed.items, [saved]);

  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const replay = await client.callTool({ name: 'teamseed_record_progress_update', arguments: { documentId, ...payload, idempotencyKey: key } });
    assert.deepEqual(replay.structuredContent, { ok: true, result: saved });
    const listedByMcp = await client.callTool({ name: 'teamseed_list_progress_updates', arguments: { documentId, versionId, limit: 1 } });
    assert.deepEqual(listedByMcp.structuredContent, { ok: true, result: listed });
    const resource = await client.readResource({ uri: saved.citationUri });
    const content = resource.contents[0];
    assert.ok('text' in content);
    assert.deepEqual(JSON.parse(content.text), saved);
    assert.ok((await client.listResourceTemplates()).resourceTemplates.some(({ uriTemplate }) => uriTemplate.endsWith('/progress-updates/{updateId}')));
    assert.ok((await client.listTools()).tools.every(({ name }) => !name.includes('_action')));
  } finally {
    await client.close();
  }
  assert.equal((await fetch(new URL('/api/v1/actions', origin), { headers: auth })).status, 404);
});

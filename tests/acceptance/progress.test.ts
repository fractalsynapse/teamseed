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
  assert.equal((await current.json()).target, '15');
  const payload = { value: '12', observedAt: '2026-11-28T13:00:00.000000042Z', evidence: [] };
  const idempotency = randomUUID();
  const record = () => request(`${measurePath}/observations`, {
    method: 'POST', headers: { 'Idempotency-Key': idempotency }, body: JSON.stringify(payload),
  });
  const first = await record();
  assert.equal(first.status, 201);
  const observation = await first.json();
  assert.deepEqual(await (await record()).json(), observation);
  assert.equal(observation.targetAtObservation, '15');
  assert.equal(observation.strategyVersionId, 'ver_supplier_onboarding_3');
  assert.equal(observation.observedAt, payload.observedAt);
  assert.deepEqual(await (await request(`${measurePath}/observations/${observation.id}`)).json(), observation);
  assert.equal((await request(`/api/v1/measures/measure_unknown/observations/${observation.id}`)).status, 404);

  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const resource = await client.readResource({ uri: `teamseed://measures/${measureId}/observations/${observation.id}` });
    const content = resource.contents[0];
    assert.ok('text' in content);
    assert.deepEqual(JSON.parse(content.text), observation);
  } finally {
    await client.close();
  }
});

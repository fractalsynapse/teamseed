import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { setTimeout } from 'node:timers/promises';
import { test } from 'node:test';
import { apiEndpoint } from '../../apps/web/src/api-client.ts';
import { origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';

const endpoint = new URL(apiEndpoint('submitPublicInquiry'), origin);
const mail = new URL(process.env.TEAMSEED_ACCEPTANCE_MAIL ?? 'http://127.0.0.1:18084');

async function xhr() {
  const form = await fetch(new URL('/get-involved', origin));
  assert.equal(form.status, 200);
  const token = /data-csrf="([A-Za-z0-9_-]{43})"/.exec(await form.text())?.[1];
  const cookie = form.headers.getSetCookie().find((value) => value.startsWith('teamseed_browser='))?.split(';')[0];
  assert.ok(token && cookie);
  return (body: object, key: string, extra: Record<string, string> = {}) => fetch(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key, 'X-CSRF-Token': token,
      Origin: origin.origin, Cookie: cookie, ...extra }, body: JSON.stringify(body),
  });
}

test('live inquiry intake validates browser proof and fields, preserves receipts, and limits new submissions', async () => {
  const post = await xhr();
  const body = { topic: 'investor', name: 'Inquiry acceptance', email: `${randomUUID()}@example.invalid` };
  const key = randomUUID();
  assert.equal((await post(body, key, { Origin: 'https://other.example.invalid' })).status, 403);
  assert.equal((await post(body, key, { 'X-CSRF-Token': 'a'.repeat(43) })).status, 403);
  assert.equal((await post({ ...body, topic: 'general', message: ' ' }, key)).status, 422);
  const response = await post(body, key);
  assert.equal(response.status, 201);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const receipt = await response.json();
  assert.deepEqual(Object.keys(receipt).sort(), ['id', 'receivedAt']);
  assert.equal((await post({ ...body, name: 'Changed' }, key)).status, 409);
  for (let sent = 0; sent < 4; sent++) assert.equal((await post({ ...body, name: `Local sample ${sent}` }, randomUUID())).status, 201);
  const throttled = await post(body, randomUUID());
  assert.equal(throttled.status, 429);
  assert.ok(Number(throttled.headers.get('retry-after')) > 0);
  assert.deepEqual(await (await post(body, key)).json(), receipt);
});

test('the live MCP catalog offers neither browser-only recovery nor public inquiry operations', async () => {
  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  await client.connect(transport);
  try {
    const [tools, templates] = await Promise.all([client.listTools(), client.listResourceTemplates()]);
    assert.ok(tools.tools.length > 0);
    assert.equal(tools.tools.some(({ name }) => /inquir|recovery|prospectus/.test(name)), false);
    assert.equal(templates.resourceTemplates.some(({ uriTemplate }) => /inquir|recovery|prospectus/.test(uriTemplate)), false);
  } finally {
    await client.close();
  }
});

async function until(check: () => Promise<boolean>, duration = 15_000) {
  const deadline = Date.now() + duration;
  while (Date.now() < deadline && !await check()) await setTimeout(250);
  assert.ok(await check(), 'Expected observable delivery state did not appear.');
}

const project = process.env.TEAMSEED_INQUIRY_RECOVERY_PROJECT;
test('the assembled app saves a durable receipt during local mail unavailability and delivers when the sink returns', { skip: !project }, async () => {
  assert.match(project!, /^teamseed-[a-z0-9-]+$/);
  const compose = (...args: string[]) => execFileSync('docker', ['compose', '-p', project!, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const ps = JSON.parse(compose('ps', 'app', '--format', 'json'));
  assert.equal(ps.Publishers.some(({ PublishedPort }: { PublishedPort: number }) => PublishedPort === Number(origin.port)), true);
  const post = await xhr();
  const body = { topic: 'investor', name: 'Local delivery recovery', email: `${randomUUID()}@example.invalid` };
  const key = randomUUID();
  let receipt: { id: string; receivedAt: string };
  compose('stop', 'mail');
  try {
    const response = await post(body, key);
    assert.equal(response.status, 201);
    receipt = await response.json();
    assert.match(receipt.id, /^inquiry_[a-f0-9-]+$/);
    await until(async () => compose('exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'teamseed', '-tAc',
      `SELECT attempts >= 1 AND delivered_at IS NULL FROM public_inquiry_deliveries WHERE inquiry_id = '${receipt.id}'`).trim() === 't');
  } finally {
    compose('start', 'mail');
  }
  await until(async () => {
    try {
      const response = await fetch(new URL(`/api/v1/search?${new URLSearchParams({ query: `subject:${receipt.id}` })}`, mail));
      const { messages } = await response.json();
      return messages?.length === 1 && messages[0].To.some(({ Address }: { Address: string }) => Address === 'investors@example.invalid');
    } catch { return false; }
  });
  assert.deepEqual(await (await post(body, key)).json(), receipt);
});

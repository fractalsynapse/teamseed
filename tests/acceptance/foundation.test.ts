import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadContracts } from '../../packages/runtime/src/product-catalog.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { clientCredentialsToken, endpoint, issuer, origin, sandboxMcpClient, sandboxToken } from './live-clients.ts';

test('Compose reports ready after migrations, fixtures and OIDC discovery', async () => {
  const health = await fetch(new URL('/readyz', origin));
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ready' });

  const discovery = await fetch(`${issuer.href}/.well-known/openid-configuration`);
  assert.equal(discovery.status, 200);
  const metadata = await discovery.json();
  assert.equal(metadata.issuer, issuer.href);
  assert.equal(new URL(metadata.authorization_endpoint).origin, issuer.origin);
});

test('the live API handles its own unavailable paths', async () => {
  const response = await fetch(new URL('/api/v1/unknown-operation', origin));
  assert.equal(response.status, 404);
  assert.match(response.headers.get('content-type') ?? '', /^application\/json/);
  assert.equal((await response.json()).code, 'not_found');
});

test('every protected contract operation is mounted and denies anonymous access', async () => {
  const { operations } = loadContracts();
  for (const [id, entry] of operations) {
    if (['public', 'browser_context'].includes(entry.operation['x-policy'].actor)) continue;
    const params = Object.fromEntries([...entry.path.matchAll(/\{([^}]+)\}/g)].map(([, key]) => [key, 'release_contract_probe']));
    const response = await fetch(new URL(`/api/v1${expandPath(entry.path, params)}`, origin), {
      method: entry.method.toUpperCase(),
      ...(['post', 'put', 'patch'].includes(entry.method.toLowerCase()) ? { body: '{}', headers: { 'Content-Type': 'application/json' } } : {}),
    });
    assert.equal(response.status, 401, id);
    assert.equal((await response.json()).code, 'unauthenticated', id);
  }
});

test('HTTP validates the declared JSON representation and numeric query parameters', async () => {
  const endpoint = new URL('/api/v1/measures/measure_supplier_review_duration/observations', origin);
  const request = (headers: Record<string, string>, body: string) => fetch(endpoint, { method: 'POST', headers, body });
  const malformedAnonymous = await request({ 'Content-Type': 'application/json' }, '{');
  assert.equal(malformedAnonymous.status, 401);

  const auth = { Authorization: `Bearer ${await sandboxToken('api')}`, 'Idempotency-Key': 'http-representation-audit' };
  const malformed = await request({ ...auth, 'Content-Type': 'application/json' }, '{');
  assert.equal(malformed.status, 400);
  const body = JSON.stringify({ value: '12', observedAt: '2026-11-28T13:00:00Z', evidence: [] });
  assert.equal((await request({ ...auth, 'Content-Type': 'text/plain' }, body)).status, 400);

  const invalidLimit = await fetch(new URL('/api/v1/public/records?limit=0x10', origin));
  assert.equal(invalidLimit.status, 400);
  assert.equal((await invalidLimit.json()).code, 'invalid_request');
  assert.equal((await fetch(new URL('/api/v1/public/records?limit=16', origin))).status, 200);
});

test('the live MCP endpoint requires authorization and advertises its audience', async () => {
  const rejected = await fetch(endpoint, { method: 'POST' });
  assert.equal(rejected.status, 401);
  assert.match(rejected.headers.get('www-authenticate') ?? '', /resource_metadata=/);

  const metadata = await fetch(new URL('/.well-known/oauth-protected-resource/mcp', origin));
  assert.equal(metadata.status, 200);
  const resource = await metadata.json();
  assert.equal(resource.resource, endpoint.href);
  assert.deepEqual(resource.authorization_servers, [issuer.href]);
});

test('a local authorized client negotiates through the live MCP SDK', async () => {
  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    assert.equal(client.getNegotiatedProtocolVersion(), '2026-07-28');
    assert.equal(client.getProtocolEra(), 'modern');
    assert.equal(client.getServerVersion()?.name, 'teamseed');
    const tools = (await client.listTools()).tools;
    const resources = (await client.listResourceTemplates()).resourceTemplates;
    assert.ok(tools.length);
    assert.ok(resources.length);
    const catalog = JSON.stringify([tools, resources]).toLowerCase().replace(/[_\s-]/g, '');
    for (const operation of ['getaccountsignindetails', 'saveaccountsignindetails', 'reauthenticateaccountsignindetails', 'beginaccountsigninchange', 'confirmaccountsigninchange']) {
      assert.ok(!catalog.includes(operation), operation);
    }
    assert.equal((await fetch(new URL('/api/v1/account/sign-in-details', origin), {
      headers: { Authorization: `Bearer ${await sandboxToken('api')}` },
    })).status, 403);
  } finally {
    await client.close();
  }
});

test('MCP rejects a real API-audience token, browser cookies alone, and untrusted origins', async () => {
  const apiToken = await sandboxToken('api');
  const credentials = [new Headers({ Authorization: `Bearer ${apiToken}` }), new Headers({ Cookie: 'teamseed_session=isolated-browser-fixture' })];
  for (const headers of credentials) {
    assert.equal((await fetch(endpoint, { method: 'POST', headers })).status, 401);
  }
  assert.equal((await fetch(endpoint, { method: 'POST', headers: { Origin: 'https://unknown.example.invalid' } })).status, 403);
});

test('the live MCP gateway rejects a matching audience and client ID signed by the upstream realm', async () => {
  const upstream = new URL('/realms/platfolio-local', issuer);
  const token = await clientCredentialsToken(upstream, 'teamseed-sponsored-mcp',
    process.env.TEAMSEED_ACCEPTANCE_FOREIGN_ISSUER_SECRET ?? 'local-foreign-issuer-fixture');
  const response = await fetch(endpoint, { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  assert.equal(response.status, 401);
});

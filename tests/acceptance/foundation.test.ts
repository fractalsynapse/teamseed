import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

const origin = new URL(process.env.TEAMSEED_ACCEPTANCE_ORIGIN ?? 'http://127.0.0.1:4321');
const issuer = new URL(process.env.TEAMSEED_ACCEPTANCE_ISSUER ?? 'http://127.0.0.1:18081/realms/teamseed');
const endpoint = new URL('/mcp', origin);

async function tokenFor(clientId: string, secret: string): Promise<string> {
  const response = await fetch(`${issuer.href}/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: secret }),
  });
  assert.equal(response.status, 200);
  return (await response.json()).access_token;
}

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
  const token = await tokenFor('teamseed-sandbox-mcp', process.env.TEAMSEED_ACCEPTANCE_MCP_SECRET ?? 'local-sandbox-mcp-fixture');
  const client = new Client({ name: 'teamseed-acceptance', version: '1.0.0' }, {
    versionNegotiation: { mode: { pin: '2026-07-28' } },
  });
  try {
    await client.connect(new StreamableHTTPClientTransport(endpoint, {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
    }));
    assert.equal(client.getNegotiatedProtocolVersion(), '2026-07-28');
    assert.equal(client.getProtocolEra(), 'modern');
    assert.equal(client.getServerVersion()?.name, 'teamseed');
  } finally {
    await client.close();
  }
});

test('MCP rejects a real API-audience token, browser cookies alone, and untrusted origins', async () => {
  const apiToken = await tokenFor('teamseed-sandbox-api', process.env.TEAMSEED_ACCEPTANCE_API_SECRET ?? 'local-sandbox-api-fixture');
  const credentials = [new Headers({ Authorization: `Bearer ${apiToken}` }), new Headers({ Cookie: 'teamseed_session=isolated-browser-fixture' })];
  for (const headers of credentials) {
    assert.equal((await fetch(endpoint, { method: 'POST', headers })).status, 401);
  }
  assert.equal((await fetch(endpoint, { method: 'POST', headers: { Origin: 'https://unknown.example.invalid' } })).status, 403);
});

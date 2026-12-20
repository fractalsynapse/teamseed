import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { createTestPool, sessionStorage } from '../../runtime/tests/selected-test-database.ts';
import { readLocalConfig } from '../../runtime/src/local-config.ts';
import { createBrowserSessions, sessionCookie, validCsrf } from '../src/browser-sessions.ts';
import { createServiceIdentity } from '@fractalsynapse/treeseed/identity/service';

test('browser sessions, API tokens, and MCP tokens stay in their own credential lanes', async () => {
  if (process.env.TEAMSEED_ISOLATED_ACCEPTANCE !== '1') throw new Error('Run the integration suite in the isolated Compose project.');
  const pool = await createTestPool();
  const config = readLocalConfig();
  const identity = createServiceIdentity(config.issuer, config.identityOrigin);
  const sandboxGrantSubject = async (authorization: string, audience: string, client: string) => {
    const token = await identity.serviceToken(authorization, audience);
    return token?.client === client ? token.subject : null;
  };
  const sessions = createBrowserSessions(pool, sessionStorage);
  const audience = (path: string) => new URL(path, config.origin).href;
  const expiresAt = new Date(Date.now() + 60_000);
  const session = await sessions.issue('fixture_employee', expiresAt);

  async function requestToken(client: string, secret: string): Promise<string> {
    const endpoint = new URL(`${config.issuer.pathname}/protocol/openid-connect/token`, config.identityOrigin);
    const response = await fetch(endpoint, {
      method: 'POST',
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: client, client_secret: secret }),
    });
    assert.equal(response.status, 200);
    return (await response.json()).access_token;
  }

  try {
    const api = 'teamseed-sandbox-api';
    const mcp = 'teamseed-sandbox-mcp';
    const [apiToken, mcpToken] = await Promise.all([
      requestToken(api, process.env.TEAMSEED_ACCEPTANCE_API_SECRET ?? 'local-sandbox-api-fixture'),
      requestToken(mcp, process.env.TEAMSEED_ACCEPTANCE_MCP_SECRET ?? 'local-sandbox-mcp-fixture'),
    ]);
    const cookie = `${sessionCookie}=${session.identifier}`;
    assert.deepEqual(await sessions.resolve(cookie), { participantId: 'fixture_employee', expiresAt, csrfToken: session.csrfToken,
      sessionDigest: createHash('sha256').update(session.identifier).digest('hex') });
    assert.ok(validCsrf(session.csrfToken, session.csrfToken));
    assert.ok(!validCsrf(session.csrfToken, session.identifier));
    assert.ok(await sandboxGrantSubject(`Bearer ${apiToken}`, audience('/api/v1'), api));
    assert.ok(await sandboxGrantSubject(`Bearer ${mcpToken}`, audience('/mcp'), mcp));
    assert.equal(await sandboxGrantSubject(`Bearer ${apiToken}`, audience('/mcp'), mcp), null);
    assert.equal(await sandboxGrantSubject(`Bearer ${mcpToken}`, audience('/api/v1'), api), null);
    assert.equal(await sandboxGrantSubject(`Bearer ${session.identifier}`, audience('/mcp'), mcp), null);
    assert.equal(await sessions.resolve(`${sessionCookie}=${apiToken}`), null);
    assert.equal(await sessions.resolve(`${sessionCookie}=${mcpToken}`), null);
    await sessions.revoke(session.identifier);
    assert.equal(await sessions.resolve(cookie), null);
  } finally {
    try {
      await sessions.revoke(session.identifier);
    } finally {
      await pool.end();
    }
  }
});

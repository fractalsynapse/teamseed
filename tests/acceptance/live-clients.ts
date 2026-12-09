import assert from 'node:assert/strict';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

export const origin = new URL(process.env.TEAMSEED_ACCEPTANCE_ORIGIN ?? 'http://127.0.0.1:4321');
export const issuer = new URL(process.env.TEAMSEED_ACCEPTANCE_ISSUER ?? 'http://127.0.0.1:18081/realms/teamseed');
export const endpoint = new URL('/mcp', origin);

export async function clientCredentialsToken(provider: URL, clientId: string, secret: string): Promise<string> {
  const response = await fetch(`${provider.href}/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: secret }),
  });
  assert.equal(response.status, 200);
  return (await response.json()).access_token;
}

export function sandboxToken(gateway: 'api' | 'mcp'): Promise<string> {
  const secret = gateway === 'api'
    ? process.env.TEAMSEED_ACCEPTANCE_API_SECRET ?? 'local-sandbox-api-fixture'
    : process.env.TEAMSEED_ACCEPTANCE_MCP_SECRET ?? 'local-sandbox-mcp-fixture';
  return clientCredentialsToken(issuer, `teamseed-sandbox-${gateway}`, secret);
}

export async function sponsoredToken(gateway: 'api' | 'mcp'): Promise<string> {
  const secret = gateway === 'api'
    ? process.env.TEAMSEED_ACCEPTANCE_SPONSORED_API_SECRET ?? 'local-sponsored-api-fixture'
    : process.env.TEAMSEED_ACCEPTANCE_SPONSORED_MCP_SECRET ?? 'local-sponsored-mcp-fixture';
  return clientCredentialsToken(issuer, `teamseed-sponsored-${gateway}`, secret);
}

export function sandboxMcpClient(token: string, resource = endpoint) {
  const client = new Client({ name: 'teamseed-acceptance', version: '1.0.0' }, {
    versionNegotiation: { mode: { pin: '2026-07-28' } },
  });
  const transport = new StreamableHTTPClientTransport(resource, {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  return { client, transport };
}

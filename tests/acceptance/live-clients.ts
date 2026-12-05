import assert from 'node:assert/strict';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';

export const origin = new URL(process.env.TEAMSEED_ACCEPTANCE_ORIGIN ?? 'http://127.0.0.1:4321');
export const issuer = new URL(process.env.TEAMSEED_ACCEPTANCE_ISSUER ?? 'http://127.0.0.1:18081/realms/teamseed');
export const endpoint = new URL('/mcp', origin);

export async function sandboxToken(gateway: 'api' | 'mcp'): Promise<string> {
  const secret = gateway === 'api'
    ? process.env.TEAMSEED_ACCEPTANCE_API_SECRET ?? 'local-sandbox-api-fixture'
    : process.env.TEAMSEED_ACCEPTANCE_MCP_SECRET ?? 'local-sandbox-mcp-fixture';
  const response = await fetch(`${issuer.href}/protocol/openid-connect/token`, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'client_credentials', client_id: `teamseed-sandbox-${gateway}`, client_secret: secret }),
  });
  assert.equal(response.status, 200);
  return (await response.json()).access_token;
}

export function sandboxMcpClient(token: string) {
  const client = new Client({ name: 'teamseed-acceptance', version: '1.0.0' }, {
    versionNegotiation: { mode: { pin: '2026-07-28' } },
  });
  const transport = new StreamableHTTPClientTransport(endpoint, {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  return { client, transport };
}

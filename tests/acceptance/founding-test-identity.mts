import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

export function foundingAuditStack(...args: string[]) {
  const project = process.env.TEAMSEED_AUDIT_PROJECT ?? '';
  assert.match(project, /^teamseed-audit-\d+$/);
  assert.equal(project, process.env.TEAMSEED_ACCEPTANCE_PROJECT);
  return execFileSync('docker', ['compose', '-p', project, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

export async function provisionFoundingService(admin: (path: string, init?: RequestInit) => Promise<Response>, options: {
  scope: string; environment: string; id: string; label: string;
}) {
  const { scope, environment, id, label } = options;
  const realm = '/admin/realms/teamseed';
  const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN!;
  const clientId = 'founding-audit-' + randomUUID().slice(0, 8);
  const scopes: Record<string, string> = {};
  for (const name of [scope, clientId + '-api', clientId + '-mcp']) {
    const gateway = name === scope ? undefined : name.slice(-3);
    const mapper = { name: 'gateway-audience', protocol: 'openid-connect', protocolMapper: 'oidc-audience-mapper',
      config: { 'included.custom.audience': origin + (gateway === 'api' ? '/api/v1' : '/mcp'), 'access.token.claim': 'true' } };
    const result = await admin(realm + '/client-scopes', { method: 'POST', body: JSON.stringify({ name,
      protocol: 'openid-connect', attributes: { 'include.in.token.scope': 'true' }, protocolMappers: gateway ? [mapper] : [] }) });
    assert.equal(result.status, 201, await result.text());
    scopes[name] = new URL(result.headers.get('location')!).pathname.split('/').at(-1)!;
  }
  const result = await admin(realm + '/clients', { method: 'POST', body: JSON.stringify({ clientId, publicClient: false, clientAuthenticatorType: 'client-secret',
    enabled: true, protocol: 'openid-connect', serviceAccountsEnabled: true, standardFlowEnabled: false, directAccessGrantsEnabled: false }) });
  assert.equal(result.status, 201, await result.text());
  const path = new URL(result.headers.get('location')!).pathname;
  for (const value of Object.values(scopes)) {
    const assignment = await admin(path + '/optional-client-scopes/' + value, { method: 'PUT' });
    assert.equal(assignment.status, 204);
  }
  const account = await (await admin(path + '/service-account-user')).json();
  const { value: secret } = await (await admin(path + '/client-secret')).json();
  assert.ok(secret);
  process.env[environment] = JSON.stringify([{ id, label, clientId, subject: account.id, enabled: true }]);
  foundingAuditStack('up', '--wait', '--wait-timeout', '45', '--no-deps', '--force-recreate', 'app');
  async function token(gateway: 'api' | 'mcp', includeScope = true) {
    const response = await fetch(process.env.TEAMSEED_ACCEPTANCE_ISSUER + '/protocol/openid-connect/token', { method: 'POST',
      body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: secret,
        scope: (includeScope ? scope + ' ' : '') + clientId + '-' + gateway }) });
    const body = await response.json();
    assert.equal(response.status, 200, body.error_description ?? body.error);
    return body.access_token as string;
  }
  return { api: await token('api'), mcp: await token('mcp'), wrongScope: await token('api', false) };
}

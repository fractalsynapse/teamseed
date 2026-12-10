import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { clientCredentialsToken, endpoint, issuer } from './live-clients.ts';

async function neutralAuditIdentity() {
  const isolated = process.env.TEAMSEED_AUDIT_PROJECT;
  assert.match(isolated ?? '', /^teamseed-audit-\d+$/);
  assert.equal(isolated, process.env.TEAMSEED_ACCEPTANCE_PROJECT);
  const token = await fetch(new URL('/realms/master/protocol/openid-connect/token', issuer), { method: 'POST', body: new URLSearchParams({
    grant_type: 'password', client_id: 'admin-cli', username: 'local-admin',
    password: process.env.TEAMSEED_KEYCLOAK_ADMIN_PASSWORD ?? 'local-keycloak-admin',
  }) });
  assert.equal(token.status, 200);
  const { access_token: access } = await token.json();
  return { isolated: isolated!, headers: { Authorization: `Bearer ${access}`, 'Content-Type': 'application/json' } };
}

export async function provisionNeutralMcpToken() {
  const { isolated, headers } = await neutralAuditIdentity();
  const clientId = 'teamseed-sponsored-mcp', secret = randomUUID();
  const clients = new URL('/admin/realms/teamseed/clients', issuer);
  const created = await fetch(clients, { method: 'POST', headers, body: JSON.stringify({
    clientId, secret, publicClient: false, standardFlowEnabled: false, directAccessGrantsEnabled: false, serviceAccountsEnabled: true,
    attributes: { teamseedAuditProject: isolated },
    protocolMappers: [{ name: 'Audit MCP audience', protocol: 'openid-connect', protocolMapper: 'oidc-audience-mapper', config: {
      'included.custom.audience': endpoint.href, 'access.token.claim': 'true', 'id.token.claim': 'false',
    } }],
  }) });
  if (created.status !== 409) {
    assert.equal(created.status, 201);
    return clientCredentialsToken(issuer, clientId, secret);
  }

  // Keycloak stays up when the runner restores Teamseed's database between pages.
  const lookup = new URL(clients);
  lookup.searchParams.set('clientId', clientId);
  const existing = await fetch(lookup, { headers });
  assert.equal(existing.status, 200);
  const matching = (await existing.json()).filter((client: { clientId: string }) => client.clientId === clientId);
  assert.equal(matching.length, 1);
  const [client] = matching;
  assert.equal(client.attributes?.teamseedAuditProject, isolated);
  assert.match(client.id, /^[a-f0-9-]{36}$/i);
  const credential = await fetch(new URL(`${clients.pathname}/${client.id}/client-secret`, issuer), { headers });
  assert.equal(credential.status, 200);
  const { value } = await credential.json();
  assert.ok(typeof value === 'string' && value.length > 0);
  return clientCredentialsToken(issuer, clientId, value);
}

export async function provisionNeutralParticipant({ firstName, lastName, operator = false, verifiedEmail }: {
  firstName: string; lastName: string; operator?: boolean; verifiedEmail?: string;
}) {
  const { isolated, headers } = await neutralAuditIdentity();
  const username = `riverbend-${randomUUID()}`, password = randomUUID();
  const email = verifiedEmail ?? `${username}@example.invalid`;
  const created = await fetch(new URL('/admin/realms/teamseed/users', issuer), { method: 'POST', headers,
    body: JSON.stringify({ username, email, firstName, lastName, enabled: true,
    emailVerified: true, credentials: [{ type: 'password', value: password, temporary: false }] }) });
  assert.equal(created.status, 201);
  const subject = new URL(created.headers.get('location')!).pathname.split('/').at(-1)!;
  assert.match(subject, /^[a-f0-9-]{36}$/i);
  execFileSync('docker', ['compose', '-p', isolated, 'exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'teamseed',
    '-v', 'ON_ERROR_STOP=1', '-v', `subject=${subject}`, '-v', `issuer=${issuer.href}`, '-v', `name=${firstName} ${lastName}`], {
    input: `BEGIN;
      INSERT INTO workspace_participants (id, workspace_id, display_name)
        SELECT 'riverbend_' || :'subject', workspace_id, :'name' FROM installation_workspace;
      INSERT INTO participant_identities (id, participant_id, provider, issuer, subject)
        VALUES ('identity_riverbend_' || :'subject', 'riverbend_' || :'subject', 'teamseed', :'issuer', :'subject');
      ${operator ? `INSERT INTO authority_grants (id, workspace_id, participant_id, capabilities, issued_by, reason)
        SELECT 'authority_riverbend_' || :'subject', workspace_id, 'riverbend_' || :'subject', ARRAY[
          'workspace:read','knowledge:read','knowledge:export','proposals:read','progress:read',
          'authority:admin','membership:admin','identity:admin','policies:read','publication:manage','publication:withdraw','audit:read'
        ], 'audit-fixture', 'Disposable audit'
        FROM installation_workspace;` : ''}
      COMMIT;`, stdio: ['pipe', 'pipe', 'pipe'],
  });
  return { username, password, email, subject, participantId: `riverbend_${subject}` };
}

export function provisionNeutralOperator() {
  return provisionNeutralParticipant({ firstName: 'Jordan', lastName: 'Rivera', operator: true });
}

export async function enterNeutralProvider(page: Page) {
  await expect(page.getByRole('banner').getByText('Riverbend Cooperative')).toBeVisible();
  await expect(page.getByRole('link', { name: /Continue with Platfolio/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Use your cooperative account' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in to your account' })).toBeVisible();
  await expect(page.getByText('Sign in with the account Riverbend Cooperative set up for you.')).toBeVisible();
}

export async function completeNeutralSignIn(page: Page, participant: { username: string; password: string }) {
  await page.getByLabel('Username or email').fill(participant.username);
  await page.getByLabel('Password', { exact: true }).fill(participant.password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
}

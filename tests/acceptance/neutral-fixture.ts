import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { issuer } from './live-clients.ts';

export async function provisionNeutralOperator() {
  const isolated = process.env.TEAMSEED_AUDIT_PROJECT;
  assert.match(isolated ?? '', /^teamseed-audit-\d+$/);
  assert.equal(isolated, process.env.TEAMSEED_ACCEPTANCE_PROJECT);
  const token = await fetch(new URL('/realms/master/protocol/openid-connect/token', issuer), { method: 'POST', body: new URLSearchParams({
    grant_type: 'password', client_id: 'admin-cli', username: 'local-admin',
    password: process.env.TEAMSEED_KEYCLOAK_ADMIN_PASSWORD ?? 'local-keycloak-admin',
  }) });
  assert.equal(token.status, 200);
  const access = (await token.json()).access_token;
  const username = `operator-${randomUUID()}`, password = randomUUID();
  const created = await fetch(new URL('/admin/realms/teamseed/users', issuer), { method: 'POST', headers: {
    Authorization: `Bearer ${access}`, 'Content-Type': 'application/json',
  }, body: JSON.stringify({ username, email: `${username}@example.invalid`, firstName: 'Jordan', lastName: 'Rivera', enabled: true,
    emailVerified: true, credentials: [{ type: 'password', value: password, temporary: false }] }) });
  assert.equal(created.status, 201);
  const subject = new URL(created.headers.get('location')!).pathname.split('/').at(-1)!;
  assert.match(subject, /^[a-f0-9-]{36}$/i);
  execFileSync('docker', ['compose', '-p', isolated!, 'exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'teamseed',
    '-v', 'ON_ERROR_STOP=1', '-v', `subject=${subject}`, '-v', `issuer=${issuer.href}`], {
    input: `BEGIN;
      INSERT INTO workspace_participants (id, workspace_id, display_name)
        SELECT 'riverbend_' || :'subject', workspace_id, 'Jordan Rivera' FROM installation_workspace;
      INSERT INTO participant_identities (id, participant_id, provider, issuer, subject)
        VALUES ('identity_riverbend_' || :'subject', 'riverbend_' || :'subject', 'teamseed', :'issuer', :'subject');
      INSERT INTO authority_grants (id, workspace_id, participant_id, capabilities, issued_by, reason)
        SELECT 'authority_riverbend_' || :'subject', workspace_id, 'riverbend_' || :'subject', ARRAY[
          'workspace:read','knowledge:read','knowledge:export','proposals:read','progress:read',
          'authority:admin','membership:admin','identity:admin','policies:read','publication:manage','publication:withdraw','audit:read'
        ], 'audit-fixture', 'Disposable audit'
        FROM installation_workspace;
      COMMIT;`, stdio: ['pipe', 'pipe', 'pipe'],
  });
  return { username, password, participantId: `riverbend_${subject}` };
}

export async function enterNeutralProvider(page: Page) {
  await expect(page.getByRole('banner').getByText('Riverbend Cooperative')).toBeVisible();
  await expect(page.getByRole('link', { name: /Continue with Platfolio/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Use your Teamseed account' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in to your account' })).toBeVisible();
  await expect(page.getByText('Sign in with the account Riverbend Cooperative set up for you.')).toBeVisible();
}

export async function completeNeutralSignIn(page: Page, operator: Awaited<ReturnType<typeof provisionNeutralOperator>>) {
  await page.getByLabel('Username or email').fill(operator.username);
  await page.getByLabel('Password', { exact: true }).fill(operator.password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
}

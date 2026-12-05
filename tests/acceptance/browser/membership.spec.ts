import { expect, test } from '@playwright/test';
import { apiEndpoint } from '../../../apps/web/src/api-client.ts';
import { expandPath } from '../../../packages/contracts/src/path.ts';
import { randomUUID } from 'node:crypto';
import { endpoint, sandboxMcpClient, sponsoredToken } from '../live-clients.ts';
import { signIn } from './sign-in.ts';

test('an admitted investor sees their organization membership in Account and Membership', async ({ page }) => {
  await signIn(page, '/work/account', 'investor');
  await expect(page.getByRole('region', { name: 'Memberships' }).getByText('Juniper Capital')).toBeVisible();
  await page.getByRole('link', { name: 'View membership' }).click();
  await expect(page.getByRole('heading', { name: 'Membership', exact: true })).toBeVisible();
  await expect(page.getByText('Juniper Capital', { exact: true })).toBeVisible();
  await expect(page.getByText('Active', { exact: true })).toBeVisible();
});

test('an operator inspects the organization holder and its representative separately', async ({ page }) => {
  await signIn(page, '/work/admin/memberships', 'operator');
  await page.getByRole('link', { name: 'Northline Systems', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Northline Systems', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'People and representation' })).toBeVisible();
  await expect(page.getByText('supplier-delegate', { exact: true })).toBeVisible();
});

test('an authority grant opens only the named team and revocation removes that access', async ({ page, browser, isMobile }) => {
  test.skip(isMobile || process.env.TEAMSEED_ADMIN_MUTATIONS !== '1', 'Run the scoped grant proof after browser regression checks to preserve the supplier’s starting access.');
  await signIn(page, '/work/admin/authority', 'operator');
  const origin = new URL(page.url()).origin;
  const supplier = await browser.newPage({ baseURL: origin });
  try {
    await signIn(supplier, '/work', 'supplier');
    const teamPath = expandPath(apiEndpoint('getTeam'), { teamId: 'team_operations' });
    expect((await supplier.request.get(teamPath)).status()).toBe(404);
    await page.getByText('Add authority grant', { exact: true }).click();
    await page.getByLabel('Participant ID').fill('supplier-delegate');
    await page.getByRole('combobox', { name: 'Scope', exact: true }).selectOption('team_operations');
    await page.getByLabel('Read knowledge', { exact: true }).check();
    await page.getByLabel('Draft documents', { exact: true }).check();
    await page.getByLabel('Grant reason').fill('Allow this delegate to prepare documents only within Operations.');
    await page.getByRole('button', { name: 'Grant authority' }).click();
    await expect(page.getByText('Authority change recorded.')).toBeVisible();
    expect((await supplier.request.get(teamPath)).status()).toBe(200);
    await supplier.goto('/work/account');
    const csrf = await supplier.locator('input[name="csrf"]').inputValue();
    const outOfScope = await supplier.request.post(apiEndpoint('createDocument'), {
      headers: { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf },
      data: { title: 'Outside the team', type: 'guide' },
    });
    expect(outOfScope.status()).toBe(404);
    const created = await supplier.request.post(apiEndpoint('createAgentGrant'), {
      headers: { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf },
      data: { agentId: 'sponsored-drafter', teamId: 'team_operations', targetIds: ['doc_supplier_review_handoff'],
        scopes: ['knowledge:read'], expiresAt: new Date(Date.now() + 30 * 60_000).toISOString() },
    });
    expect(created.status()).toBe(201);
    const grant = await created.json();
    const token = await sponsoredToken('mcp');
    const { client, transport } = sandboxMcpClient(token);
    try {
      await client.connect(transport);
      const read = await client.callTool({ name: 'teamseed_get_document_version', arguments: {
        documentId: 'doc_supplier_review_handoff', versionId: 'ver_supplier_review_handoff_1',
      } });
      expect(read.structuredContent).toMatchObject({ ok: true, result: { id: 'ver_supplier_review_handoff_1' } });
    } finally {
      await client.close();
    }
    await page.getByText('Revoke authority grant', { exact: true }).first().click();
    await page.getByLabel('Revocation reason').first().fill('The scoped work is complete.');
    await page.getByRole('button', { name: 'Revoke grant' }).first().click();
    await expect(page.getByText('Operations · revoked')).toBeVisible();
    expect((await supplier.request.get(teamPath)).status()).toBe(404);
    expect((await fetch(endpoint, { method: 'POST', headers: { Authorization: `Bearer ${token}` } })).status).toBe(401);
    const revokedGrant = await supplier.request.post(expandPath(apiEndpoint('revokeAgentGrant'), { grantId: grant.id }), {
      headers: { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf }, data: { expectedRevision: grant.revision, reason: 'Complete fixture cleanup.' },
    });
    expect(revokedGrant.status()).toBe(200);
  } finally {
    await supplier.close();
  }
});

test('an investor invitation needs verified acceptance before an independent admission decision', async ({ page, browser, isMobile }) => {
  test.skip(isMobile, 'The transition proof uses one dedicated investor applicant.');
  await signIn(page, '/work/admin/memberships', 'operator');
  await page.getByRole('link', { name: 'Investor invitations' }).click();
  await page.getByRole('button', { name: 'New investor invitation' }).click();
  await page.getByLabel('Recipient email').fill('investor-applicant@example.invalid');
  await page.getByRole('button', { name: 'Create invitation' }).click();
  const link = page.getByRole('link', { name: 'Invitation link' });
  await expect(link).toBeVisible();
  const origin = new URL(page.url()).origin;
  const recipient = await browser.newPage({ baseURL: origin });
  try {
    await signIn(recipient, (await link.getAttribute('href'))!, 'applicant');
    await recipient.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(recipient.getByText('Pending admission', { exact: true })).toBeVisible();
    expect((await recipient.request.get(apiEndpoint('listMemberships'))).status()).toBe(403);
    await page.goto('/work/admin/memberships?class=investor&state=pending');
    await page.getByRole('link', { name: 'investor-applicant', exact: true }).click();
    await page.getByLabel('Decision reason').fill('Governance reviewed this local fixture.');
    await page.getByRole('button', { name: 'Record admission' }).click();
    await expect(page.getByText('Membership decision recorded.')).toBeVisible();
    await recipient.reload();
    await expect(recipient.getByText('Active', { exact: true })).toBeVisible();
    const records = await (await page.request.get(`${apiEndpoint('listMemberships')}?class=investor`)).json();
    const admitted = records.items.find((item: { participantId: string }) => item.participantId === 'investor-applicant');
    const csrf = await page.locator('[data-csrf]').getAttribute('data-csrf');
    const replay = await page.request.post(expandPath(apiEndpoint('decideMembership'), { membershipId: admitted.id }), {
      headers: { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf! },
      data: { decision: 'admit', expectedRevision: admitted.revision - 1, reason: 'Reject the stale state.' },
    });
    expect(replay.status()).toBe(409);
  } finally {
    await recipient.close();
  }
});

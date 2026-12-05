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

test('a supplier sees dated verified activity after a delayed Platfolio sync', async ({ page }) => {
  await signIn(page, '/work/account/membership', 'supplier');
  await expect(page.getByRole('heading', { name: 'Platfolio activity is delayed' })).toBeVisible();
  await expect(page.getByText('6,120.00 USD', { exact: true })).toBeVisible();
  await expect(page.getByText('Sample Level 2', { exact: true })).toBeVisible();
  const read = await page.request.get(apiEndpoint('getSession'));
  expect(read.status()).toBe(200);
  const account = await read.json();
  expect(account.platfolioActivity).toEqual({ state: 'delayed', checkedAt: '2026-12-04T16:00:00.000Z' });
  expect(account.memberships).toEqual([expect.objectContaining({ class: 'supplier', source: 'platfolio', organizationId: 'org_fixture_supplier',
    effectiveAt: '2026-08-12T12:00:00.000Z', pendingSince: null, activity: expect.objectContaining({
      asOf: '2026-12-04T14:10:00.000Z', netSpend: null, netIncome: [{ amount: '6120.00', currency: 'USD' }], publicContributions: 12,
      level: expect.objectContaining({ policyVersionId: 'fixture_membership_mapping_v1' }),
    }) })]);
});

test('an operator inspects the organization holder and its representative separately', async ({ page }) => {
  await signIn(page, '/work/admin/memberships', 'operator');
  await page.getByRole('link', { name: 'Northline Systems', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Northline Systems', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'People and representation' })).toBeVisible();
  await expect(page.getByText('supplier-delegate', { exact: true })).toBeVisible();
  await expect(page.getByText('Member since', { exact: true })).toBeVisible();
  const evidence = await page.request.get(`${apiEndpoint('listRepresentations')}?membershipId=mem_fixture_supplier`);
  expect(evidence.status()).toBe(200);
  expect((await evidence.json()).items).toContainEqual(expect.objectContaining({ participantId: 'supplier-delegate',
    verifiedRole: { source: 'platfolio', state: 'active', verifiedAt: '2026-08-12T12:00:00.000Z' } }));
});

test('authority review keeps the selected participant through sign-in and supports clearing the filter', async ({ page }) => {
  await signIn(page, '/work/admin/authority?participantId=supplier-delegate', 'operator');
  const filter = page.getByRole('search', { name: 'Filter authority grants' });
  await expect(filter.getByLabel('Participant ID')).toHaveValue('supplier-delegate');
  const read = page.waitForResponse((response) => response.request().isNavigationRequest()
    && new URL(response.url()).searchParams.get('participantId') === 'no-matching-participant');
  await filter.getByLabel('Participant ID').fill('no-matching-participant');
  await filter.getByRole('button', { name: 'Filter' }).click();
  expect((await read).status()).toBe(200);
  await expect(page.getByText('No grants match this participant.')).toBeVisible();
  await filter.getByRole('link', { name: 'Clear filter' }).click();
  await expect(page).toHaveURL(/\/work\/admin\/authority$/);
  await expect(filter.getByLabel('Participant ID')).toHaveValue('');
});

test('the invitation receipt can be shared and the operator can revoke it using the locked revision input', async ({ page }) => {
  await signIn(page, '/work/admin/memberships?view=invitations', 'operator');
  const hub = page.url();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'New investor invitation' }).click();
  await page.getByLabel('Recipient email').fill(`invite-proof-${randomUUID()}@example.invalid`);
  const issued = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === apiEndpoint('createInvitation'));
  await page.getByRole('button', { name: 'Create invitation' }).click();
  const created = await issued;
  expect(created.status()).toBe(201);
  const invitation = await created.json();
  const link = new URL(invitation.path, hub).href;
  await expect(page.getByRole('link', { name: 'Invitation link', exact: true })).toHaveAttribute('href', link);
  await expect(page).toHaveURL(hub);
  await page.getByRole('button', { name: 'Copy invitation link' }).click();
  await expect(page.getByText('Invitation link copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  await page.getByRole('link', { name: 'View managed invitations' }).click();
  const row = page.getByRole('listitem').filter({ has: page.locator(`a[href="${invitation.path}"]`) });
  await row.locator('summary').filter({ hasText: 'Revoke invitation' }).click();
  const revoke = expandPath(apiEndpoint('revokeInvitation'), { invitationId: invitation.id });
  const responsePromise = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === revoke);
  await row.getByRole('button', { name: 'Revoke invitation', exact: true }).click();
  const response = await responsePromise;
  expect(response.request().postDataJSON()).toEqual({ expectedRevision: invitation.revision });
  expect(response.status()).toBe(200);
  await expect(page.getByText('Invitation revoked.', { exact: true })).toBeVisible();
  const headers = response.request().headers();
  const replay = await page.request.post(revoke, {
    headers: { 'Idempotency-Key': headers['idempotency-key'], 'X-CSRF-Token': headers['x-csrf-token'] },
    data: { expectedRevision: invitation.revision },
  });
  expect(replay.status()).toBe(200);
  expect(await replay.json()).toMatchObject({ id: invitation.id, state: 'revoked', revision: invitation.revision + 1 });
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
    const addGrant = page.getByText('Add authority grant', { exact: true });
    await addGrant.click();
    const editor = page.locator('details').filter({ has: addGrant });
    await editor.getByLabel('Participant ID').fill('supplier-delegate');
    await editor.getByRole('combobox', { name: 'Scope', exact: true }).selectOption('team_operations');
    await editor.getByLabel('Read knowledge', { exact: true }).check();
    await editor.getByLabel('Draft documents', { exact: true }).check();
    await editor.getByLabel('Grant reason').fill('Allow this delegate to prepare documents only within Operations.');
    await editor.getByRole('button', { name: 'Grant authority' }).click();
    await expect(page.getByText('Authority change recorded.')).toBeVisible();
    expect((await supplier.request.get(teamPath)).status()).toBe(200);
    const filter = page.getByRole('search', { name: 'Filter authority grants' });
    await filter.getByLabel('Participant ID').fill('supplier-delegate');
    await filter.getByRole('button', { name: 'Filter' }).click();
    await expect(page).toHaveURL(/\?participantId=supplier-delegate$/);
    const selected = page.getByRole('listitem').filter({ hasText: 'Operations · active' });
    await expect(selected.getByText('supplier-delegate', { exact: true })).toBeVisible();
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
    await selected.getByText('Revoke authority grant', { exact: true }).click();
    await selected.getByLabel('Revocation reason').fill('The scoped work is complete.');
    await selected.getByRole('button', { name: 'Revoke grant' }).click();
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

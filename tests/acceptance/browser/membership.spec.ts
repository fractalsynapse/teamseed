import { expect, test } from '@playwright/test';
import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { randomUUID } from 'node:crypto';
import { endpoint, sandboxMcpClient, sponsoredToken } from '../live-clients.ts';
import { signIn } from './sign-in.ts';

test('an admitted investor sees their organization membership in Account and Membership', async ({ page }) => {
  await signIn(page, '/work/account', 'investor');
  await expect(page.getByRole('region', { name: 'Memberships' }).getByText('Juniper Capital')).toBeVisible();
  await page.getByRole('link', { name: 'View membership' }).click();
  await expect(page.getByRole('heading', { name: 'Membership', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Your memberships' })
    .getByText('Juniper Capital · Organization', { exact: true })).toBeVisible();
  await expect(page.getByText('Active', { exact: true })).toBeVisible();
});

test('a supplier sees dated verified activity after a delayed Platfolio sync', async ({ page }) => {
  await signIn(page, '/work/account/membership', 'supplier');
  await expect(page.getByRole('heading', { name: 'Platfolio activity is delayed' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Last verified activity' }).getByText('Awaiting sync', { exact: true })).toBeVisible();
  const activity = page.getByRole('region', { name: 'Last verified activity' });
  await expect(activity.getByText('$6,120', { exact: true })).toBeVisible();
  await expect(activity.getByText('Public contributions', { exact: true }).locator('..')).toContainText('12');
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

test('a verified Platfolio check can complete with no cooperative membership', async ({ page }) => {
  await signIn(page, '/work/account/membership', 'observer');
  await expect(page.getByRole('heading', { name: 'Platfolio membership check' })).toBeVisible();
  await expect(page.getByText('Activity checked', { exact: true })).toBeVisible();
  await expect(page.getByText('No qualifying activity yet')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Explore Platfolio' })).toBeVisible();
  const session = await page.request.get('/api/v1/me');
  expect(session.status()).toBe(200);
  expect(await session.json()).toMatchObject({ memberships: [], platfolioActivity: {
    state: 'current', checkedAt: '2026-12-04T14:10:00.000Z',
  } });
  await page.getByRole('link', { name: 'View investor invitations' }).click();
  await expect(page.getByRole('region', { name: 'Your invitations' })).toContainText('You have no invitations.');
  await expect(page.getByRole('navigation', { name: 'Account' }).getByRole('link', { name: 'Membership' }))
    .toHaveAttribute('aria-current', 'page');
});

test('an operator inspects the organization holder and its representative separately', async ({ page }) => {
  await signIn(page, '/work/admin/memberships?view=memberships', 'operator');
  await page.getByRole('link', { name: 'Northline Systems', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Northline Systems', exact: true })).toBeVisible();
  await expect(page.getByText('Last successful sync', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Review representation', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'People and representation' })).toBeVisible();
  await expect(page.getByText('Sam Supplier', { exact: true })).toBeVisible();
  const evidence = await page.request.get(`${apiEndpoint('listRepresentations')}?membershipId=mem_fixture_supplier`);
  expect(evidence.status()).toBe(200);
  expect((await evidence.json()).items).toContainEqual(expect.objectContaining({ participantId: 'supplier-delegate',
    verifiedRole: { source: 'platfolio', state: 'active', verifiedAt: '2026-08-12T12:00:00.000Z' } }));
});

test('authority review keeps a direct participant filter through sign-in and supports clearing it', async ({ page }) => {
  await signIn(page, '/work/admin/authority?participantId=no-matching-participant', 'operator');
  const filter = page.getByRole('search', { name: 'Filter authority grants' });
  await expect(filter.getByRole('button', { name: 'Participant: Unavailable participant' })).toBeVisible();
  await expect(page.getByText('No grants match this participant.')).toBeVisible();
  await filter.getByRole('link', { name: 'Clear filter' }).click();
  await expect(page).toHaveURL(/\/work\/admin\/authority$/);
  await expect(filter.getByRole('button', { name: 'Participant: All participants' })).toBeVisible();
});

test('the invitation receipt can be shared and the operator can revoke it using the locked revision input', async ({ page }) => {
  await signIn(page, '/work/admin/memberships?view=invitations', 'operator');
  const hub = page.url();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('link', { name: 'Create investor invitation' }).click();
  await page.getByLabel('Recipient email').fill(`invite-proof-${randomUUID()}@example.invalid`);
  const issued = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === apiEndpoint('createInvitation'));
  await page.getByRole('button', { name: 'Create investor invitation' }).click();
  const created = await issued;
  expect(created.status()).toBe(201);
  const invitation = await created.json();
  const link = new URL(invitation.path, hub).href;
  await expect(page.getByRole('link', { name: 'Invitation link', exact: true })).toHaveAttribute('href', link);
  await expect(page).toHaveURL(hub + '&new=1');
  await page.getByRole('button', { name: 'Copy invitation link' }).click();
  await expect(page.getByText('Invitation link copied.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  await page.getByRole('link', { name: 'View managed invitations' }).click();
  const control = page.getByRole('link', { name: 'Review revocation' }).and(page.locator(`a[href$="revoke=${invitation.id}"]`));
  const managed = page.getByRole('region', { name: 'Investor invitations' });
  const pending = managed.getByRole('listitem').filter({ has: control });
  await pending.getByRole('button', { name: 'Copy link', exact: true }).click();
  await expect(pending.getByText('Invitation link copied.', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await control.click();
  const revoke = expandPath(apiEndpoint('revokeInvitation'), { invitationId: invitation.id });
  const responsePromise = page.waitForResponse((response) => response.request().method() === 'POST' && new URL(response.url()).pathname === revoke);
  await page.getByRole('region', { name: 'Review invitation revocation' }).getByRole('button', { name: 'Revoke invitation', exact: true }).click();
  const response = await responsePromise;
  expect(response.request().postDataJSON()).toEqual({ expectedRevision: invitation.revision });
  expect(response.status()).toBe(200);
  await expect(page.getByRole('status').filter({ hasText: 'Investor invitation revoked' })).toBeVisible();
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
    await page.getByRole('link', { name: 'Add grant', exact: true }).click();
    const editor = page.getByRole('region', { name: 'Add authority grant' });
    await editor.getByRole('button', { name: 'Participant: Choose a person' }).click();
    await editor.getByRole('searchbox', { name: 'Search participant options' }).fill('Sam Supplier');
    await editor.getByRole('button', { name: 'Sam Supplier', exact: true }).click();
    await editor.getByRole('combobox', { name: 'Working group or workspace scope', exact: true }).selectOption('team_operations');
    await editor.getByLabel('Read knowledge', { exact: true }).check();
    await editor.getByLabel('Draft official documents', { exact: true }).check();
    await editor.getByLabel('Reason for the grant').fill('Allow this delegate to prepare documents only within Operations.');
    await editor.getByRole('button', { name: 'Grant authority' }).click();
    await expect(page.getByText('Authority change recorded.')).toBeVisible();
    expect((await supplier.request.get(teamPath)).status()).toBe(200);
    const filter = page.getByRole('search', { name: 'Filter authority grants' });
    await filter.getByRole('button', { name: 'Participant: All participants' }).click();
    await filter.getByRole('button', { name: 'Sam Supplier', exact: true }).click();
    await expect(page).toHaveURL(/\?participantId=supplier-delegate$/);
    const scopedRows = page.getByRole('listitem').filter({ has: page.getByText('Operations', { exact: true }) });
    const selected = scopedRows.filter({ has: page.getByText('Active', { exact: true }) });
    await expect(selected.getByText('Sam Supplier', { exact: true })).toBeVisible();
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
    await supplier.goto('/work/account/agents');
    const activeGrants = supplier.getByRole('region', { name: 'Active grants' });
    await expect(activeGrants.getByRole('link', { name: 'Supplier review handoff' })).toHaveAttribute('href', '/work/knowledge/doc_supplier_review_handoff');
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
    await selected.getByRole('link', { name: 'Revoke Sam Supplier’s authority grant', exact: true }).click();
    const revocation = page.getByRole('region', { name: 'Revoke authority grant' });
    await revocation.getByLabel('Reason for revocation').fill('The scoped work is complete.');
    await revocation.getByRole('button', { name: 'Revoke grant' }).click();
    await expect(scopedRows.getByText('Revoked', { exact: true }).first()).toBeVisible();
    expect((await supplier.request.get(teamPath)).status()).toBe(404);
    await supplier.reload();
    await expect(activeGrants).toContainText('doc_supplier_review_handoff');
    await expect(activeGrants.getByRole('link', { name: 'Supplier review handoff' })).toHaveCount(0);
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
  await page.getByRole('navigation', { name: 'People and membership views' }).getByRole('link', { name: 'Invitations', exact: true }).click();
  await page.getByRole('link', { name: 'Create investor invitation' }).click();
  await page.getByLabel('Recipient email').fill('investor-applicant@example.invalid');
  await page.getByRole('button', { name: 'Create investor invitation' }).click();
  const link = page.getByRole('link', { name: 'Invitation link' });
  await expect(link).toBeVisible();
  const origin = new URL(page.url()).origin;
  const recipient = await browser.newPage({ baseURL: origin });
  try {
    const invitationPath = new URL((await link.getAttribute('href'))!, origin).pathname;
    await signIn(recipient, invitationPath, 'applicant');
    await expect(recipient.getByText('Ready to accept', { exact: true })).toBeVisible();
    await recipient.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(recipient.getByText('Pending admission', { exact: true })).toBeVisible();
    await recipient.getByRole('link', { name: 'View investor invitations', exact: true }).click();
    await expect(recipient.getByRole('heading', { name: 'Invitations', exact: true })).toBeVisible();
    await expect(recipient.getByRole('region', { name: 'Your invitations' }).getByText('Accepted', { exact: true })).toBeVisible();
    await expect(recipient.getByRole('navigation', { name: 'Account' }).getByRole('link', { name: 'Membership' }))
      .toHaveAttribute('aria-current', 'page');
    await recipient.locator(`a[href="${invitationPath}"]`).click();
    await expect(recipient.getByText('You accepted this invitation.', { exact: false })).toBeVisible();
    await recipient.getByRole('link', { name: 'View membership', exact: true }).click();
    expect((await recipient.request.get(apiEndpoint('listMemberships'))).status()).toBe(403);
    const queueEndpoint = apiEndpoint('listMemberships');
    expect((await page.request.get(`${queueEndpoint}?order=oldest_pending`)).status()).toBe(400);
    const queue = await page.request.get(`${queueEndpoint}?class=investor&state=pending&order=oldest_pending&limit=1`);
    expect(queue.status()).toBe(200);
    const { items: [pending] } = await queue.json();
    expect(pending.holderDisplayName).toBe('Riley Applicant');
    await page.goto('/work/admin');
    const priority = page.getByRole('region', { name: 'Investor admission to review' });
    await expect(priority).toContainText('Riley Applicant · Pending admission');
    const review = priority.getByRole('link', { name: 'Review membership' });
    await expect(review).toHaveAttribute('href', `/work/admin/memberships/${pending.id}`);
    const desktop = page.viewportSize();
    await page.setViewportSize({ width: 393, height: 852 });
    await expect(review).toBeVisible();
    if (desktop) await page.setViewportSize(desktop);
    await review.click();
    const csrf = await page.locator('[data-csrf]').getAttribute('data-csrf');
    await page.getByLabel('Reason for the record').fill('Governance reviewed this local fixture.');
    await page.getByRole('button', { name: 'Record admission' }).click();
    await expect(page.getByRole('status')).toContainText('Admission recorded');
    await recipient.reload();
    await expect(recipient.getByText('Active', { exact: true })).toBeVisible();
    const records = await (await page.request.get(`${apiEndpoint('listMemberships')}?class=investor`)).json();
    const admitted = records.items.find((item: { participantId: string }) => item.participantId === 'investor-applicant');
    const replay = await page.request.post(expandPath(apiEndpoint('decideMembership'), { membershipId: admitted.id }), {
      headers: { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf! },
      data: { decision: 'admit', expectedRevision: admitted.revision - 1, reason: 'Reject the stale state.' },
    });
    expect(replay.status()).toBe(409);
    await page.goto('/work/admin');
    await expect(priority).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'People & memberships', exact: true })).toBeVisible();
  } finally {
    await recipient.close();
  }
});

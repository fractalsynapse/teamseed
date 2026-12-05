import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { apiEndpoint } from '../../../apps/web/src/api-client.ts';
import { expandPath } from '../../../packages/contracts/src/path.ts';
import { endpoint, sandboxMcpClient, sponsoredToken } from '../live-clients.ts';
import { signIn } from './sign-in.ts';

test('the grant editor shows record scope and usable controls on compact and wide screens', async ({ page }) => {
  await signIn(page, '/work/account/agents?documentId=doc_supplier_onboarding');
  await expect(page.getByRole('heading', { name: 'Agent grants' })).toBeVisible();
  await expect(page.getByLabel('Record IDs')).toHaveValue('doc_supplier_onboarding');
  await expect(page.getByLabel('Read documents')).toBeChecked();
  await expect(page.getByLabel('Expires in your local time')).toBeVisible();
});

test('the sponsor’s grant controls the same exact record on the live API and MCP and can be revoked', async ({ page, isMobile }) => {
  test.skip(isMobile, 'This proof creates an active grant for one dedicated OAuth agent.');
  await signIn(page, '/work/account/agents');
  await page.getByText('New grant', { exact: true }).click();
  const instant = new Date(Date.now() + 70 * 60 * 1000);
  const local = new Date(instant.getTime() - instant.getTimezoneOffset() * 60_000);
  await page.getByLabel('Expires in your local time').fill(local.toISOString().slice(0, 16));
  const documentId = 'doc_supplier_onboarding';
  const versionId = 'ver_supplier_onboarding_3';
  await page.getByLabel('Record IDs').fill(`${documentId}, doc_improve_supplier_participation`);
  await page.getByLabel('Draft revisions').check();
  await page.getByRole('button', { name: 'Create grant', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Grant created' })).toBeVisible();
  const grantId = new URL(page.url()).searchParams.get('grant')!;
  await expect(page.getByLabel('Brief for the agent')).toHaveValue(new RegExp(grantId));

  const [api, mcp] = await Promise.all([sponsoredToken('api'), sponsoredToken('mcp')]);
  const { client, transport } = sandboxMcpClient(mcp);
  const authorization = { Authorization: `Bearer ${api}` };
  const versionPath = expandPath(apiEndpoint('getDocumentVersion'), { documentId, versionId });
  try {
    expect((await page.request.get(versionPath, { headers: authorization })).status()).toBe(200);
    expect((await fetch(endpoint, { method: 'POST', headers: authorization })).status).toBe(401);
    const outside = expandPath(apiEndpoint('getDocument'), { documentId: 'doc_fractal_synapse_bylaws' });
    expect((await page.request.get(outside, { headers: authorization })).status()).toBe(404);
    await client.connect(transport);
    const edition = await client.callTool({ name: 'teamseed_get_document_version', arguments: { documentId, versionId } });
    expect(edition.structuredContent).toMatchObject({ ok: true, result: { id: versionId } });
    expect((await client.callTool({ name: 'teamseed_get_document_version', arguments: { documentId: 'doc_fractal_synapse_bylaws', versionId: 'ver_fractal_synapse_bylaws_1' } })).isError).toBe(true);

    const key = randomUUID();
    const input = { baseVersionId: versionId, title: 'Supplier onboarding', summary: 'Documented by a scoped local grant.',
      bodyMarkdown: '## Commitment\n\nReview applications within 15 business days.',
      links: [{ relation: 'serves_goal', target: { type: 'document', id: 'doc_improve_supplier_participation', versionId: 'ver_improve_supplier_participation_1' } }] };
    const written = await client.callTool({ name: 'teamseed_draft_version', arguments: { ...input, documentId, idempotencyKey: key } });
    expect(written.structuredContent).toMatchObject({ ok: true, result: { status: 'draft', authorId: 'sponsored-drafter' } });
    const saved = await page.request.post(expandPath(apiEndpoint('createDocumentVersion'), { documentId }), {
      headers: { ...authorization, 'Idempotency-Key': key }, data: input,
    });
    expect(saved.status()).toBe(201);
    expect({ ok: true, result: await saved.json() }).toEqual(written.structuredContent);
  } finally {
    await client.close();
    await page.getByRole('region', { name: 'Active grants' }).getByText('Revoke', { exact: true }).first().click();
    await page.getByLabel('Revocation reason').fill('The scoped acceptance work is complete.');
    await page.getByRole('button', { name: 'Revoke grant', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Previous grants' }).getByText('revoked', { exact: true }).first()).toBeVisible();
  }
  expect((await page.request.get(versionPath, { headers: authorization })).status()).toBe(401);
  expect((await fetch(endpoint, { method: 'POST', headers: { Authorization: `Bearer ${mcp}` } })).status).toBe(401);
});

test('a valid OAuth token stops authorizing requests when the underlying grant expires', async ({ page, isMobile }) => {
  test.skip(isMobile, 'This proof sets a short deadline on one dedicated OAuth agent.');
  await signIn(page, '/work/account');
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  const token = await sponsoredToken('api');
  const created = await page.request.post(apiEndpoint('createAgentGrant'), {
    headers: { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf },
    data: { agentId: 'sponsored-drafter', targetIds: ['doc_supplier_onboarding'], scopes: ['knowledge:read'],
      expiresAt: new Date(Date.now() + 5000).toISOString() },
  });
  expect(created.status()).toBe(201);
  const path = expandPath(apiEndpoint('getDocument'), { documentId: 'doc_supplier_onboarding' });
  const status = async () => (await page.request.get(path, { headers: { Authorization: `Bearer ${token}` } })).status();
  expect(await status()).toBe(200);
  await expect.poll(status, { timeout: 11000, intervals: [500, 1000] }).toBe(401);
});

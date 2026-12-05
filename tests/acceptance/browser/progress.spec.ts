import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { apiEndpoint } from '../../../apps/web/src/api-client.ts';
import { expandPath } from '../../../packages/contracts/src/path.ts';
import { sandboxMcpClient, sandboxToken, sponsoredToken } from '../live-clients.ts';
import { signIn } from './sign-in.ts';

test('a member follows progress into the current measure and its strategy edition', async ({ page }) => {
  await signIn(page, '/work/progress');
  await expect(page.getByRole('heading', { name: 'Progress', exact: true })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Measures', exact: true }).click();
  await page.getByRole('link', { name: 'Application review time' }).click();
  await expect(page.getByRole('heading', { name: 'Application review time', exact: true })).toBeVisible();
  await expect(page.getByText('15 business days', { exact: true }).first()).toBeVisible();
  await page.getByRole('link', { name: 'Strategy progress' }).click();
  await expect(page.getByRole('heading', { name: 'Commitments in force' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Application review time' })).toBeVisible();
});

test('an exact observation opens in context and can be cited in a new proposal', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'The desktop run creates a proposal using the exact evidence.');
  const measureId = 'measure_supplier_review_duration';
  const observationId = 'obs_supplier_review_duration_sample';
  const citation = `teamseed://measures/${measureId}/observations/${observationId}`;
  await signIn(page, `/work/progress/measures/${measureId}?observationId=${observationId}`);
  const evidence = page.getByRole('article', { name: 'Cited observation' });
  await expect(evidence).toBeFocused();
  await expect(evidence.getByText('15 business days', { exact: false })).toBeVisible();
  await evidence.getByRole('link', { name: 'Use in revision' }).click();
  await expect(page.getByRole('textbox', { name: 'Proposal rationale' })).toHaveValue(new RegExp(citation));
  await page.getByRole('button', { name: 'Review proposal' }).click();
  const link = page.getByRole('link', { name: citation, exact: true });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.getByRole('article', { name: 'Cited observation' })).toBeFocused();
});

test('a connected system registers a measure and a strategy author sets its first target in a draft', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'The desktop run registers a test measure and saves a strategy draft.');
  const strategyId = 'doc_supplier_onboarding';
  const strategy = `/work/knowledge/${strategyId}`;
  await signIn(page, '/work/account', 'operator');
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  await page.goto(`/work/account/agents?documentId=${strategyId}`);
  await expect(page.getByLabel('Register strategy measures')).toBeVisible();
  const grantHeaders = () => ({ 'X-CSRF-Token': csrf, 'Idempotency-Key': randomUUID() });
  const granted = await page.request.post(apiEndpoint('createAgentGrant'), { headers: grantHeaders(), data: {
    agentId: 'sponsored-drafter', targetIds: [strategyId], scopes: ['progress:manage', 'progress:read', 'progress:update'],
    expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
  } });
  expect(granted.status()).toBe(201);
  const grant = await granted.json();
  const title = `Application confirmation time ${randomUUID().slice(0, 8)}`;
  const key = randomUUID();
  const { client, transport } = sandboxMcpClient(await sponsoredToken('mcp'));
  try {
    await client.connect(transport);
    const command = await client.callTool({ name: 'teamseed_create_measure', arguments: { strategyId, title, unit: 'hours', idempotencyKey: key } });
    expect(command.isError).not.toBe(true);
    const receipt = await page.request.post(`/api/v1/strategies/${strategyId}/measures`, {
      headers: { Authorization: `Bearer ${await sponsoredToken('api')}`, 'Idempotency-Key': key }, data: { title, unit: 'hours' },
    });
    expect(receipt.status()).toBe(201);
    expect(command.structuredContent).toEqual({ ok: true, result: await receipt.json() });
    const report = await client.callTool({ name: 'teamseed_record_progress_update', arguments: {
      documentId: strategyId, versionId: 'ver_supplier_onboarding_3', title: 'Onboarding review results',
      note: 'The connected reporter verified the review cycle.', evidence: [], idempotencyKey: randomUUID(),
    } });
    expect(report.structuredContent).toMatchObject({ ok: true, result: { sponsorId: 'governance-operator' } });
    const { result: update } = report.structuredContent as { result: { path: string } };
    await page.goto(update.path);
    const cited = page.getByRole('article', { name: 'Cited update' });
    await expect(cited).toBeFocused();
    await expect(cited.getByText('Sponsored by governance-operator', { exact: false })).toBeVisible();
    await expect(cited.getByRole('link', { name: 'Read exact strategy edition' })).toHaveAttribute('href', `${strategy}/versions/ver_supplier_onboarding_3`);
  } finally {
    await client.close();
    const revoke = await page.request.post(expandPath(apiEndpoint('revokeAgentGrant'), { grantId: grant.id }), { headers: grantHeaders(),
      data: { expectedRevision: grant.revision, reason: 'Reporting acceptance completed.' } });
    expect(revoke.ok()).toBe(true);
  }
  await page.goto(`${strategy}/progress`);
  await expect(page.getByText('Register a measure', { exact: true })).toHaveCount(0);
  const row = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: title }) });
  await expect(row).toContainText('Target pending');
  await page.goto(`${strategy}/revise`);
  await page.getByText(`Set draft target for ${title}`, { exact: true }).click();
  await page.getByRole('textbox', { name: 'Proposed target in hours' }).fill('2');
  await page.getByRole('button', { name: 'Apply to draft' }).click();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/versions\/ver_/);
  const versionId = new URL(page.url()).pathname.split('/').at(-1);
  const saved = await page.request.get(`/api/v1/documents/doc_supplier_onboarding/versions/${versionId}`);
  expect(saved.ok()).toBe(true);
  const draft = await saved.json();
  expect(draft.measureTargets).toContainEqual(expect.objectContaining({ target: '2' }));
});

test('a reader follows a reported goal update to its exact edition and evidence', async ({ page }, testInfo) => {
  const documentId = 'doc_improve_supplier_participation';
  const versionId = 'ver_improve_supplier_participation_1';
  const title = `Supplier participation report ${testInfo.project.name} ${randomUUID().slice(0, 8)}`;
  const response = await page.request.post(`/api/v1/documents/${documentId}/progress-updates`, {
    headers: { Authorization: `Bearer ${await sandboxToken('api')}`, 'Idempotency-Key': randomUUID() },
    data: { versionId, title, note: 'Four of six complete reviews met the applicable target.',
      evidence: [{ type: 'measure', id: 'measure_supplier_review_duration' }] },
  });
  expect(response.status()).toBe(201);
  const { path, id } = await response.json();
  await signIn(page, path);
  const cited = page.getByRole('article', { name: 'Cited update' });
  await expect(cited).toBeFocused();
  await expect(cited.getByRole('heading', { name: title })).toBeVisible();
  await expect(cited.getByRole('link', { name: /measure · measure_supplier_review_duration/ })).toBeVisible();
  await cited.getByRole('link', { name: 'Read exact goal edition' }).click();
  await expect(page.getByRole('heading', { name: 'Success criterion' })).toBeVisible();
  await page.getByRole('link', { name: 'Updates', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/versions/${versionId}\\?tab=updates$`));
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await page.goto('/work/progress');
  await page.getByRole('link', { name: title, exact: true }).click();
  await expect(page).toHaveURL((url) => url.searchParams.get('updateId') === id);
  await expect(page.getByRole('article', { name: 'Cited update' })).toBeFocused();
  expect((await page.goto('/work/progress/actions'))?.status()).toBe(404);
});

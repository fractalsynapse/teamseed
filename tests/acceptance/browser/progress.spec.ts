import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { sitePath } from '../../../packages/ui/src/site/routes.ts';
import { sandboxMcpClient, sandboxToken, sponsoredToken } from '../live-clients.ts';
import { signIn } from './sign-in.ts';

test('a member follows progress into the current measure and its strategy edition', async ({ page }) => {
  await signIn(page, '/work/progress');
  await page.goto('/work/progress?strategyId=doc_without_measures');
  await expect(page.getByRole('heading', { name: 'Progress', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Measures to review' }).getByRole('link', { name: 'Supplier feedback response rate' })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Measures', exact: true }).click();
  const measurePath = sitePath('measure', { measureId: 'measure_supplier_review_duration' });
  await page.getByRole('link', { name: 'Application review time', exact: true })
    .and(page.locator(`a[href="${measurePath}"]`)).click();
  await expect(page.getByRole('heading', { name: 'Application review time', exact: true })).toBeVisible();
  const performance = page.getByRole('region', { name: 'Current performance' });
  await expect(performance.getByText('Current target', { exact: true }).locator('..')).toContainText('≤ 15 business days');
  await expect(performance.getByRole('link', { name: 'Read exact strategy' }))
    .toHaveAttribute('href', '/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3');
  await performance.getByRole('link', { name: 'Read exact strategy' }).click();
  await expect(page.getByRole('heading', { name: 'Supplier onboarding', exact: true })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: 'Progress', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Commitments in force' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Strategy sections' }).getByText('Progress', { exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('link', { name: 'Export this strategy' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Application review time' })).toBeVisible();
});

test('the strategy Measures view shows its current target beside the latest report and clears the filter', async ({ page }) => {
  await signIn(page, '/work/knowledge/doc_supplier_onboarding/progress');
  await page.getByRole('link', { name: 'Browse in Measures', exact: true }).click();
  await expect(page).toHaveURL(/\/work\/progress\/measures\?strategyId=doc_supplier_onboarding$/);
  await expect(page.getByRole('heading', { name: 'Strategy measures' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Strategy: Supplier onboarding', exact: true })).toBeVisible();
  const measure = page.getByRole('listitem').filter({ has: page.getByRole('link', { name: 'Application review time', exact: true }) });
  await expect(measure).toContainText('Latest reported');
  await expect(measure).toContainText('Current target');
  await expect(measure).toContainText('15 business days');
  await page.getByRole('link', { name: 'Clear filter' }).click();
  await expect(page).toHaveURL(/\/work\/progress\/measures$/);
  await expect(page.getByRole('link', { name: 'Clear filter' })).toHaveCount(0);
});

test('an exact observation opens in context and can be cited in a new proposal', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'The desktop run creates a proposal using the exact evidence.');
  const measureId = 'measure_supplier_review_duration';
  const observationId = 'obs_supplier_review_duration_sample';
  const citation = `teamseed://measures/${measureId}/observations/${observationId}`;
  await signIn(page, `/work/progress/measures/${measureId}?observationId=${observationId}`);
  const evidence = page.getByRole('article', { name: 'Cited observation' });
  await expect(evidence).toBeFocused();
  await expect(evidence.getByText('Target at observation', { exact: true }).locator('..')).toContainText('≤ 15 business days');
  await expect(evidence.getByRole('link', { name: 'Exact strategy edition', exact: true }))
    .toHaveAttribute('href', '/work/knowledge/doc_supplier_onboarding/versions/ver_supplier_onboarding_3');
  await expect(evidence.getByRole('heading', { name: 'Cited observation', exact: true })).toBeVisible();
  const legacy = page.getByRole('region', { name: 'Observation history' }).getByRole('listitem')
    .filter({ has: page.locator(`a[href$="observationId=${observationId}"]`) });
  await expect(legacy.getByText('Channel unavailable', { exact: true }).first()).toBeVisible();
  await evidence.getByRole('link', { name: 'Use in revision' }).click();
  await expect(page.getByRole('textbox', { name: 'Why are you proposing this?' })).toHaveValue(new RegExp(citation));
  await page.getByRole('button', { name: 'Send for review' }).click();
  await page.getByRole('link', { name: 'View review' }).click();
  const link = page.getByRole('link', { name: citation, exact: true });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.getByRole('article', { name: 'Cited observation' })).toBeFocused();
});

test('observation history and exact citations show the original API and MCP channels', async ({ page, request }) => {
  const measureId = 'measure_supplier_review_duration';
  const report = { value: '12', observedAt: '2026-12-01T15:00:00Z', evidence: [] };
  const apiWrite = await request.post(`/api/v1/measures/${measureId}/observations`, {
    headers: { Authorization: `Bearer ${await sandboxToken('api')}`, 'Idempotency-Key': randomUUID() }, data: report,
  });
  expect(apiWrite.status()).toBe(201);
  const apiObservation: { id: string } = await apiWrite.json();

  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  let mcpObservation: { id: string };
  try {
    await client.connect(transport);
    const write = await client.callTool({ name: 'teamseed_record_observation', arguments: {
      measureId, ...report, idempotencyKey: randomUUID(),
    } });
    expect(write.isError).not.toBe(true);
    mcpObservation = (write.structuredContent as { result: { id: string } }).result;
  } finally {
    await client.close();
  }

  const path = `/work/progress/measures/${measureId}`;
  await signIn(page, `${path}?observationId=${mcpObservation.id}`);
  const cited = page.getByRole('article', { name: 'Cited observation' });
  await expect(cited.getByRole('heading', { name: 'Observation received via MCP' })).toBeVisible();
  const history = page.getByRole('region', { name: 'Observation history' });
  for (const [id, channel] of [[apiObservation.id, 'API'], [mcpObservation.id, 'MCP']]) {
    const row = history.getByRole('listitem').filter({ has: page.locator(`a[href$="observationId=${id}"]`) });
    await expect(row.getByText(channel, { exact: true }).first()).toBeVisible();
    await row.getByText('Source details', { exact: true }).click();
    const source = row.locator('details[open]');
    await expect(source.getByText('Channel', { exact: true }).locator('..')).toContainText(channel);
    await expect(source.getByText('Target applied', { exact: true }).locator('..')).toContainText('≤ 15 business days');
    await expect(source.getByRole('link', { name: 'Open exact observation' })).toHaveAttribute('href', `${path}?observationId=${id}`);
  }
  await page.goto(`${path}?observationId=${apiObservation.id}`);
  await expect(cited.getByRole('heading', { name: 'Observation received via API' })).toBeVisible();
});

test('a connected system registers a measure and a strategy author sets its first target in a draft', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'The desktop run registers a test measure and saves a strategy draft.');
  const strategyId = 'doc_supplier_onboarding';
  const strategy = `/work/knowledge/${strategyId}`;
  await signIn(page, '/work/account', 'operator');
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  await page.goto(`/work/account/agents?documentId=${strategyId}`);
  await page.getByText('More permissions', { exact: true }).click();
  await expect(page.getByLabel('Register strategy measures')).toBeVisible();
  const grantHeaders = () => ({ 'X-CSRF-Token': csrf, 'Idempotency-Key': randomUUID() });
  const granted = await page.request.post(apiEndpoint('createAgentGrant'), { headers: grantHeaders(), data: {
    agentId: 'sponsored-drafter', targetIds: [strategyId], scopes: ['progress:manage', 'progress:read', 'progress:update'],
    expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
  } });
  expect(granted.status()).toBe(201);
  const grant = await granted.json();
  const title = `Application confirmation time ${randomUUID().slice(0, 8)}`;
  const instructions = 'Count hours until confirmation.\nPreserve <strong>source timestamps</strong>.';
  const key = randomUUID();
  const { client, transport } = sandboxMcpClient(await sponsoredToken('mcp'));
  try {
    await client.connect(transport);
    const command = await client.callTool({ name: 'teamseed_create_measure', arguments: {
      strategyId, title, unit: 'hours', idempotencyKey: key, measurementInstructions: '  ' + instructions.replaceAll('\n', '\r\n') + '  ',
    } });
    expect(command.isError).not.toBe(true);
    const receipt = await page.request.post(`/api/v1/strategies/${strategyId}/measures`, {
      headers: { Authorization: `Bearer ${await sponsoredToken('api')}`, 'Idempotency-Key': key }, data: { title, unit: 'hours', measurementInstructions: instructions },
    });
    expect(receipt.status()).toBe(201);
    const registration = await receipt.json();
    expect(registration.measurementInstructions).toBe(instructions);
    expect(registration.registeredVia).toBe('mcp');
    expect(command.structuredContent).toEqual({ ok: true, result: registration });
    const report = await client.callTool({ name: 'teamseed_record_progress_update', arguments: {
      documentId: strategyId, versionId: 'ver_supplier_onboarding_3', title: 'Onboarding review results',
      note: 'The connected reporter verified the review cycle.', evidence: [], idempotencyKey: randomUUID(),
    } });
    expect(report.structuredContent).toMatchObject({ ok: true, result: { sponsorId: 'governance-operator' } });
    const { result: update } = report.structuredContent as { result: { path: string } };
    await page.goto(update.path);
    const cited = page.getByRole('article', { name: 'Cited update' });
    await expect(cited).toBeFocused();
    await expect(cited.getByText('Sponsored by Alex Operator', { exact: false })).toBeVisible();
    await expect(cited.getByText(/· sponsored-drafter · MCP ·/)).toBeVisible();
    await expect(cited.getByRole('link', { name: 'Strategy v3', exact: true })).toHaveAttribute('href', `${strategy}/versions/ver_supplier_onboarding_3`);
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
  await row.getByRole('link', { name: title }).click();
  await expect(page.getByRole('heading', { name: 'Measure registered' })).toBeVisible();
  await expect(page.getByText('MCP', { exact: true })).toBeVisible();
  const method = page.getByRole('region', { name: 'How it’s measured' });
  expect(await method.locator('p').textContent()).toBe(instructions);
  await expect(method.locator('strong')).toHaveCount(0);
  await page.goto(`${strategy}/revise`);
  await page.getByText('Summary and related records', { exact: true }).click();
  await page.getByText(`Set draft target for ${title}`, { exact: true }).click();
  await page.getByRole('textbox', { name: 'Proposed target in hours' }).fill('2');
  await page.getByRole('combobox', { name: 'Target comparison', exact: true }).selectOption('at_most');
  await page.getByRole('button', { name: 'Apply to draft' }).click();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/versions\/ver_/);
  const versionId = new URL(page.url()).pathname.split('/').at(-1);
  const saved = await page.request.get(`/api/v1/documents/doc_supplier_onboarding/versions/${versionId}`);
  expect(saved.ok()).toBe(true);
  const draft = await saved.json();
  expect(draft.measureTargets).toContainEqual(expect.objectContaining({ target: '2', comparison: 'at_most' }));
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

test('the Measures picker searches beyond the current results and displays a strategy with no measures', async ({ page }) => {
  await signIn(page, '/work/progress/measures');
  await expect(page.getByText('Supplier onboarding · Operations reporting', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('Within target', { exact: true }).first()).toBeVisible();
  const picker = page.getByRole('button', { name: 'Strategy: All strategies', exact: true });
  await picker.click();
  const field = page.getByRole('searchbox', { name: 'Search strategy options' });
  await expect(field).toBeFocused();
  await field.fill('Supplier strategy 36');
  await page.getByRole('button', { name: 'Supplier strategy 36', exact: true }).click();
  await expect(page).toHaveURL(/strategyId=doc_supplier_strategy_36$/);
  await expect(page.getByRole('button', { name: 'Strategy: Supplier strategy 36' })).toBeVisible();
  await expect(page.getByText('No measures in this view.')).toBeVisible();
  await page.getByRole('link', { name: 'Clear filter' }).click();
  await expect(picker).toBeVisible();
});

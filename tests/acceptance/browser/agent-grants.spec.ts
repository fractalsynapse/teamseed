import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { compileSchema, loadContracts } from '../../../packages/runtime/src/product-catalog.ts';
import { endpoint, sandboxMcpClient, sponsoredToken } from '../live-clients.ts';
import { signIn } from './sign-in.ts';

test('the fully scoped local agent discovers every approved tool and resource template within its authority', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The catalog proof creates one disposable grant for the local OAuth client.');
  await signIn(page, '/work/account', 'operator');
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  const headers = () => ({ 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf });
  const { tools, resources, operations, bundle } = loadContracts();
  const resourceCapability = (resource: (typeof resources)[string]) => operations.get(resource.operationId)!.operation['x-policy'].capability;
  const grantScope = compileSchema(bundle({ $ref: '#/components/schemas/GrantScope' }));
  const scopes = [...new Set([...Object.values(tools).map(tool => tool.policy.capability),
    ...Object.values(resources).map(resourceCapability)])].filter(scope => grantScope(scope));
  const capabilities = new Set(scopes);
  if (capabilities.has('knowledge:export')) capabilities.add('knowledge:xml_read');
  const expectedTools = Object.entries(tools).filter(([, tool]) => capabilities.has(tool.policy.capability));
  const expectedResources = Object.values(resources).filter(resource => capabilities.has(resourceCapability(resource)));
  const created = await page.request.post(apiEndpoint('createAgentGrant'), { headers: headers(),
    data: { agentId: 'sponsored-drafter', scopes, expiresAt: new Date(Date.now() + 120_000).toISOString() } });
  expect(created.status()).toBe(201);
  const grant = await created.json();
  const { client, transport } = sandboxMcpClient(await sponsoredToken('mcp'));
  try {
    await client.connect(transport);
    const advertised = (await client.listTools()).tools;
    expect(advertised.map(({ name }) => name).sort()).toEqual(expectedTools.map(([name]) => name).sort());
    for (const tool of advertised) {
      const contract = tools[tool.name];
      expect(tool.annotations, tool.name).toEqual(contract.annotations);
      expect(tool.description, tool.name).toBe(contract.description);
      expect(tool.inputSchema, tool.name).toEqual(bundle(contract.inputSchema));
      expect(tool.outputSchema, tool.name).toEqual(bundle(contract.outputSchema));
    }
    const templates = (await client.listResourceTemplates()).resourceTemplates;
    expect(templates.map(({ uriTemplate }) => uriTemplate).sort())
      .toEqual(expectedResources.map(({ uriTemplate }) => uriTemplate).sort());
    for (const resource of expectedResources) {
      expect(templates.find(({ uriTemplate }) => uriTemplate === resource.uriTemplate)).toMatchObject({ name: resource.name, mimeType: resource.mimeType });
    }
    const unavailable = await client.callTool({ name: 'teamseed_get_document', arguments: { documentId: 'doc_unknown' } });
    expect(unavailable.isError).toBe(true);
    expect(compileSchema(bundle(tools.teamseed_get_document.outputSchema))(unavailable.structuredContent)).toBe(true);
    expect(unavailable.structuredContent).toMatchObject({ ok: false, problem: { code: 'not_found' } });
  } finally {
    await client.close();
    const revoked = await page.request.post(expandPath(apiEndpoint('revokeAgentGrant'), { grantId: grant.id }), {
      headers: headers(), data: { expectedRevision: grant.revision, reason: 'Complete the local release catalog verification.' },
    });
    expect(revoked.ok()).toBe(true);
  }
});

test('the grant editor shows record scope and usable controls on compact and wide screens', async ({ page }) => {
  await signIn(page, '/work/account/agents?documentId=doc_supplier_onboarding');
  await expect(page.getByRole('heading', { name: 'Agent grants' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Selected documents' }).getByRole('link', { name: 'Supplier onboarding' }))
    .toHaveAttribute('href', '/work/knowledge/doc_supplier_onboarding');
  await expect(page.getByRole('region', { name: 'Review access' })).toContainText('Supplier onboarding');
  await expect(page.getByLabel('Read documents')).toBeChecked();
  await expect(page.getByRole('button', { name: 'Create grant' })).toBeDisabled();
  await page.getByLabel('Agent ID').fill('sponsored-drafter');
  await expect(page.getByRole('region', { name: 'Review access' })).toContainText('sponsored-drafter');
  const expiry = '2090-12-12T17:00';
  await page.getByLabel('Expires in your local time').fill(expiry);
  const reviewedExpiry = page.getByRole('region', { name: 'Review access' }).locator('time');
  await expect(reviewedExpiry).toHaveAttribute('datetime', expiry);
  await expect(reviewedExpiry).toContainText('2090');
  await expect(page.getByRole('region', { name: 'Review access' })).toContainText('A person reviews and sends any proposal the agent prepares.');
  const navigation = page.getByRole('navigation', { name: 'Account' });
  await expect(navigation.getByRole('link')).toHaveText(['Overview', 'Membership', 'Notices', 'Agent grants']);
  expect(await navigation.evaluate((nav) => nav.scrollWidth <= nav.clientWidth)).toBe(true);
  expect(await navigation.getByRole('link').evaluateAll((links) => new Set(links.map((link) => link.getBoundingClientRect().top)).size)).toBe(1);
  await page.goto('/work/account/agents?documentId=doc_missing_scope');
  await expect(page.getByText('The requested document is unavailable.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create grant' })).toBeDisabled();
});

test('a saved grant links a readable draft-only document to its exact edition', async ({ page }) => {
  await signIn(page, '/work/account');
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  async function post(operation: string, data: object, path: Record<string, string> = {}) {
    const response = await page.request.post(expandPath(apiEndpoint(operation), path), {
      data, headers: { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf },
    });
    expect(response.ok()).toBe(true);
    return response.json();
  }
  const title = `Draft scope ${randomUUID()}`;
  const book = await post('createDocument', { title, type: 'guide' });
  const edition = await post('createDocumentVersion', { baseVersionId: null, title, summary: 'Draft scope fixture.',
    bodyMarkdown: '## Scope\n\nThis draft has no effective edition.', links: [] }, { documentId: book.id });
  const grant = await post('createAgentGrant', { agentId: 'sponsored-drafter', scopes: ['knowledge:read'], targetIds: [book.id],
    expiresAt: new Date(Date.now() + 120_000).toISOString() });
  try {
    await page.goto('/work/account/agents');
    const link = page.getByRole('region', { name: 'Active grants' }).getByRole('link', { name: title, exact: true });
    await expect(link).toHaveAttribute('href', edition.path);
    await link.click();
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  } finally {
    await post('revokeAgentGrant', { expectedRevision: grant.revision, reason: 'Draft scope acceptance is complete.' }, { grantId: grant.id });
  }
});

test('the sponsor’s grant controls the same exact record on the live API and MCP and can be revoked', async ({ page, isMobile }) => {
  test.skip(isMobile, 'This proof creates an active grant for one dedicated OAuth agent.');
  await signIn(page, '/work/account/agents');
  await page.getByText('New grant', { exact: true }).click();
  await page.getByLabel('Agent ID').fill('sponsored-drafter');
  const instant = new Date(Date.now() + 70 * 60 * 1000);
  const local = new Date(instant.getTime() - instant.getTimezoneOffset() * 60_000);
  await page.getByLabel('Expires in your local time').fill(local.toISOString().slice(0, 16));
  const documentId = 'doc_supplier_onboarding';
  const versionId = 'ver_supplier_onboarding_3';
  for (const title of ['Supplier onboarding', 'Improve supplier participation']) {
    await page.getByRole('button', { name: 'Record: Choose a document' }).click();
    await page.getByRole('searchbox', { name: 'Search record options' }).fill(title);
    const id = title === 'Supplier onboarding' ? documentId : 'doc_improve_supplier_participation';
    await page.getByRole('button', { name: title, exact: true }).or(page.getByRole('button', { name: `${title} ${id}`, exact: true })).click();
  }
  await page.getByLabel('Draft revisions').check();
  await page.getByRole('button', { name: 'Create grant', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Grant created' })).toBeVisible();
  const grantId = new URL(page.url()).searchParams.get('grant')!;
  const created = (await (await page.request.get(apiEndpoint('listAgentGrants'))).json()).items
    .find(({ id }: { id: string }) => id === grantId);
  expect(created?.agentId).toBe('sponsored-drafter');
  await expect(page.getByRole('region', { name: 'Active grants' }).getByRole('link', { name: 'Supplier onboarding' }))
    .toHaveAttribute('href', '/work/knowledge/doc_supplier_onboarding');
  await page.getByRole('link', { name: 'View agent brief' }).click();
  await expect(page.getByLabel('Brief for the agent')).toHaveValue(new RegExp(grantId));
  await expect(page.getByRole('region', { name: 'Grant details' }).getByRole('link', { name: 'Supplier onboarding' }))
    .toHaveAttribute('href', '/work/knowledge/doc_supplier_onboarding');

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
    await page.getByRole('link', { name: 'Revoke access', exact: true }).click();
    await page.getByLabel('Reason for revoking').fill('The scoped acceptance work is complete.');
    await page.getByRole('button', { name: 'Revoke grant', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Past grants' }).getByText('revoked', { exact: true }).first()).toBeVisible();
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

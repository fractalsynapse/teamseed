import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { apiEndpoint } from '../../../apps/web/src/api-client.ts';
import { expandPath } from '../../../packages/contracts/src/path.ts';
import { sandboxMcpClient, sponsoredToken } from '../live-clients.ts';
import { signIn } from './sign-in.ts';

const documentId = 'doc_supplier_onboarding';
const baseVersionId = 'ver_supplier_onboarding_3';

test('a scoped agent hands the exact candidate to its sponsor and a reviewer returns and opens that candidate', async ({ page, browser, baseURL, isMobile }) => {
  test.skip(isMobile, 'This end-to-end proof writes with one dedicated sponsored OAuth client.');
  await signIn(page, '/work/account');
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  const writeHeaders = { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf };
  const grantResponse = await page.request.post(apiEndpoint('createAgentGrant'), {
    headers: writeHeaders, data: { agentId: 'sponsored-drafter', targetIds: [documentId, 'doc_improve_supplier_participation'],
      scopes: ['knowledge:draft', 'proposals:read', 'proposals:draft'], expiresAt: new Date(Date.now() + 60_000 * 15).toISOString() },
  });
  expect(grantResponse.status()).toBe(201);
  const grant = await grantResponse.json();
  const { client, transport } = sandboxMcpClient(await sponsoredToken('mcp'));
  const sponsor = await browser.newPage({ baseURL });
  const reviewer = await browser.newPage({ baseURL });
  const member = await browser.newPage({ baseURL });
  try {
    await client.connect(transport);
    const edition = await client.callTool({ name: 'teamseed_draft_version', arguments: {
      documentId, baseVersionId, idempotencyKey: randomUUID(), title: 'Supplier onboarding', summary: 'Clarify handoffs and reporting.',
      bodyMarkdown: '## Onboarding commitment\n\nReview complete applications within 15 business days.\n\n## Application follow-up\n\nConfirm receipt within two business days.\n\n## Measurement and reporting\n\nUse the target that applied at the time of the observation.',
      measureTargetChanges: [{ measureId: 'measure_supplier_review_duration', target: '10' }],
      links: [{ relation: 'serves_goal', target: { type: 'document', id: 'doc_improve_supplier_participation', versionId: 'ver_improve_supplier_participation_1' } }],
    } });
    expect(edition.isError).not.toBe(true);
    const { result: saved } = edition.structuredContent as { result: { id: string } };
    const draft = await client.callTool({ name: 'teamseed_draft_proposal', arguments: {
      documentId, baseVersionId, candidateVersionId: saved.id, idempotencyKey: randomUUID(), title: 'Supplier onboarding review',
      rationale: 'Show an exact candidate and give reviewers enough context to examine the changes.',
    } });
    expect(draft.isError).not.toBe(true);
    const { result: proposal } = draft.structuredContent as { result: { id: string; candidateVersionId: string; reviewPath: string; path: string } };
    expect(proposal.candidateVersionId).toBe(saved.id);
    await signIn(member, '/work/account', 'supplier');
    const detailPath = expandPath(apiEndpoint('getProposal'), { proposalId: proposal.id });
    const versionPath = (versionId: string) => expandPath(apiEndpoint('getDocumentVersion'), { documentId, versionId });
    const agentRead = await client.callTool({ name: 'teamseed_get_proposal', arguments: { proposalId: proposal.id } });
    expect(agentRead.isError).not.toBe(true);
    const httpRead = await page.request.get(detailPath, { headers: { Authorization: `Bearer ${await sponsoredToken('api')}` } });
    expect(httpRead.status()).toBe(200);
    expect(agentRead.structuredContent).toEqual({ ok: true, result: await httpRead.json() });
    expect((await member.request.get(detailPath)).status()).toBe(404);
    expect((await member.request.get(versionPath(saved.id))).status()).toBe(404);
    await signIn(sponsor, proposal.reviewPath);
    await expect(sponsor.getByRole('heading', { name: 'Review proposal' })).toBeVisible();
    await expect(sponsor.getByRole('heading', { name: 'Application follow-up', exact: true })).toBeVisible();
    await sponsor.getByRole('link', { name: 'Full document' }).click();
    await expect(sponsor.getByText('Confirm receipt within two business days.', { exact: true })).toBeVisible();
    await sponsor.getByRole('button', { name: 'Send for review' }).click();
    await expect(sponsor.getByText('In review', { exact: true })).toBeVisible();

    await signIn(reviewer, proposal.reviewPath, 'operator');
    await reviewer.getByText('Request changes', { exact: true }).click();
    await reviewer.getByLabel('Review note').fill('Keep the observation date next to the governing target.');
    await reviewer.getByRole('button', { name: 'Record review note' }).click();
    await expect(reviewer.getByText('Keep the observation date next to the governing target.')).toBeVisible();
    await sponsor.reload();
    await expect(sponsor.getByText('Keep the observation date next to the governing target.')).toBeVisible();
    await sponsor.getByRole('link', { name: 'Revise candidate' }).click();
    await expect(sponsor.getByRole('heading', { name: 'Revise candidate' })).toBeVisible();
    await sponsor.getByLabel('Section to edit').selectOption({ label: '3. Measurement and reporting' });
    await sponsor.getByLabel('Section text').fill('Keep the observation date and the governing target together.');
    await sponsor.getByLabel('Proposal rationale').fill('Clarify what operators retain with each observation.');
    await sponsor.getByRole('button', { name: 'Save and replace candidate' }).click();
    await expect(sponsor.getByRole('heading', { name: 'Review proposal' })).toBeVisible();
    await expect(sponsor.getByText('Clarify what operators retain with each observation.')).toBeVisible();
    const replacementPath = new URL(sponsor.url()).pathname + new URL(sponsor.url()).search;
    const replacementId = new URL(sponsor.url()).searchParams.get('candidateVersionId')!;
    expect(replacementId).not.toBe(saved.id);
    await sponsor.goto(proposal.reviewPath);
    await expect(sponsor.getByRole('heading', { name: 'This link names a different candidate' })).toBeVisible();
    await expect(sponsor.getByRole('button', { name: 'Send for review' })).toHaveCount(0);
    await sponsor.getByRole('link', { name: 'Open current candidate' }).click();
    await expect(sponsor).toHaveURL(replacementPath);
    await sponsor.getByRole('button', { name: 'Send for review' }).click();
    await expect(sponsor.getByText('In review', { exact: true })).toBeVisible();
    expect((await member.request.get(versionPath(replacementId))).status()).toBe(404);
    await reviewer.goto('/work');
    const queueLink = reviewer.getByRole('link', { name: 'Supplier onboarding review', exact: true }).and(reviewer.locator(`a[href="${replacementPath}"]`));
    await expect(queueLink).toBeVisible();
    await queueLink.click();
    await expect(reviewer).toHaveURL(replacementPath);
    await reviewer.getByRole('button', { name: 'Open deliberation' }).click();
    await expect(reviewer).toHaveURL(proposal.path);
    await expect(reviewer.getByText('In deliberation', { exact: true })).toBeVisible();
    const detail = await reviewer.request.get(detailPath);
    expect(detail.status()).toBe(200);
    expect((await detail.json()).proposal).toMatchObject({ candidateVersionId: replacementId, state: 'deliberation' });
    expect((await member.request.get(versionPath(replacementId))).status()).toBe(200);
    expect((await member.request.get(versionPath(saved.id))).status()).toBe(404);
  } finally {
    await client.close();
    await page.request.post(expandPath(apiEndpoint('revokeAgentGrant'), { grantId: grant.id }), {
      headers: { ...writeHeaders, 'Idempotency-Key': randomUUID() }, data: { expectedRevision: grant.revision, reason: 'End the proposal fixture grant.' },
    });
    await Promise.all([sponsor.close(), reviewer.close(), member.close()]);
  }
});

test('the proposals list pages within the selected document and stage', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The seeded list pagination is verified on desktop.');
  await signIn(page, '/work/account');
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  async function create(operation: string, data: object, params = {}) {
    const response = await page.request.post(expandPath(apiEndpoint(operation), params), {
      data, headers: { 'X-CSRF-Token': csrf, 'Idempotency-Key': randomUUID() },
    });
    expect(response.status()).toBe(201);
    return response.json();
  }
  const book = await create('createDocument', { type: 'guide', title: 'Proposal list fixture' });
  const edition = await create('createDocumentVersion', {
    baseVersionId: null, title: 'Proposal list fixture', summary: 'Page the proposal list.', bodyMarkdown: 'Example guide.', links: [],
  }, { documentId: book.id });
  for (let index = 1; index <= 14; index += 1) {
    await create('createProposal', { documentId: book.id, baseVersionId: null, candidateVersionId: edition.id,
      title: `Supplier guide option ${index}`, rationale: `Consider guide option ${index}.` });
  }
  await page.goto(`/work/governance/proposals?state=draft&documentId=${book.id}`);
  await expect(page.getByRole('link', { name: /^Supplier guide option/ })).toHaveCount(12);
  await expect(page.getByRole('link', { name: 'Supplier guide option 14', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Next page' }).click();
  await expect(page.getByRole('link', { name: /^Supplier guide option/ })).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Supplier guide option 1', exact: true })).toBeVisible();
  await expect(page.getByLabel('Stage')).toHaveValue('draft');
  await page.getByRole('link', { name: 'First page' }).click();
  await expect(page.getByRole('link', { name: /^Supplier guide option/ })).toHaveCount(12);
});

test('an employee creates a document and reviews the proposed first edition in one flow', async ({ page }) => {
  await signIn(page, '/work/knowledge/new');
  const title = `Supplier support ${randomUUID().slice(0, 8)}`;
  await page.getByLabel('Document type').selectOption('guide');
  await page.getByLabel('Title').fill(title);
  await page.getByLabel('Section heading').fill('Assistance with applications');
  await page.getByLabel('Section text').fill('Contact the review team for help submitting records.');
  await page.getByLabel('Revision summary').fill('How suppliers get support.');
  await page.getByLabel('Proposal rationale').fill('Give suppliers a clear point of contact.');
  await page.getByRole('button', { name: 'Review proposal' }).click();
  await expect(page.getByRole('heading', { name: 'Review proposal' })).toBeVisible();
  await expect(page.getByText(title, { exact: false })).toBeVisible();
  await expect(page.getByText('Give suppliers a clear point of contact.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Send for review' }).click();
  await expect(page.getByText('In review', { exact: true })).toBeVisible();
});

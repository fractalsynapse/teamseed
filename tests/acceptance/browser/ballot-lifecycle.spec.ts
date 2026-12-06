import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { apiEndpoint } from '../../../apps/web/src/api-client.ts';
import { expandPath } from '../../../packages/contracts/src/path.ts';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import { sandboxMcpClient, sponsoredToken } from '../live-clients.ts';
import { signIn } from './sign-in.ts';

const operation = (id: string, parameters: Record<string, string>) => expandPath(apiEndpoint(id), parameters);

async function deliberation(author: Page, operator: Page, title: string) {
  await signIn(author, '/work/knowledge/new');
  await author.getByLabel('Document type').selectOption('guide');
  await author.getByLabel('Title', { exact: true }).fill(title);
  await author.getByLabel('Section text').fill('Give new applicants a single point of contact.');
  await author.getByLabel('Summary', { exact: true }).fill('Explain the onboarding contact.');
  await author.getByLabel('Why are you proposing this?').fill('Let members review this guide.');
  await author.getByRole('button', { name: 'Send for review' }).click();
  await expect(author.getByText('In review', { exact: true })).toBeVisible();
  const review = new URL(author.url());
  const proposalId = review.pathname.split('/').at(-2)!;
  const candidateVersionId = review.searchParams.get('candidateVersionId')!;
  const reviewPath = review.pathname + review.search;
  await signIn(operator, reviewPath, 'operator');
  await operator.getByRole('button', { name: 'Open deliberation' }).click();
  await expect(operator.getByText('In deliberation', { exact: true })).toBeVisible();
  return { proposalId, candidateVersionId, reviewPath };
}

async function browserTime(page: Page, ahead: number) {
  return page.evaluate((milliseconds) => {
    const date = new Date(Date.now() + milliseconds);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }, ahead);
}

test('a supplier casts through the ballot reader, opens a private receipt, and retains it after cancellation', async ({ page, browser, baseURL, isMobile }) => {
  test.skip(isMobile, 'This exercises one live ballot, with both widths reviewed on its member page.');
  const operator = await browser.newPage({ baseURL });
  const supplier = await browser.newPage({ baseURL });
  try {
    const title = `Onboarding contact ${randomUUID().slice(0, 8)}`;
    const proposal = await deliberation(page, operator, title);
    await operator.goto(proposal.reviewPath);
    await operator.getByRole('link', { name: 'Prepare ballot' }).click();
    await operator.getByRole('radio', { name: 'Open now' }).check();
    await operator.getByLabel('Voting closes', { exact: true }).fill(await browserTime(operator, 3_600_000));
    await operator.getByLabel('Effective if adopted', { exact: true }).fill(await browserTime(operator, 7_200_000));
    await operator.getByRole('button', { name: 'Open ballot', exact: true }).click();
    await expect(operator.getByRole('heading', { name: 'Manage ballot' })).toBeVisible();
    const tally = '1 section affected · 0 changed · 1 added · 0 removed · 0 moved';
    await expect(operator.getByRole('region', { name: 'Pinned candidate' })).toContainText(tally);
    const ballot = new URL(operator.url());
    const ballotId = ballot.pathname.split('/').at(-1)!;
    await signIn(supplier, '/work/account', 'supplier');
    const priority = supplier.getByRole('region', { name: `Vote on the ${title} revision` });
    await expect(priority.getByRole('link', { name: 'Review ballot' })).toHaveAttribute('href', ballot.pathname);
    await expect(priority.locator('time')).toBeVisible();
    await expect(priority).toContainText('Supplier chamber · Northline Systems');
    await supplier.setViewportSize({ width: 390, height: 844 });
    await supplier.goto('/work');
    const homePriority = supplier.getByRole('region', { name: 'Voting open' });
    await expect(homePriority).toContainText('Candidate v1 · Supplier chamber · Northline Systems');
    await homePriority.getByRole('link', { name: 'Review ballot' }).click();
    await expect(supplier.getByRole('link', { name: '← Proposal', exact: true }))
      .toHaveAttribute('href', sitePath('proposal', { proposalId: proposal.proposalId }));
    const candidate = supplier.getByRole('region', { name: 'What you’re voting on' });
    await expect(candidate).toContainText(tally);
    await candidate.getByRole('link', { name: 'Review the section change', exact: true }).click();
    await expect(supplier).toHaveURL(new RegExp(`/versions/${proposal.candidateVersionId}\\?tab=changes$`));
    await expect(supplier.getByRole('region', { name: 'Document changes' })).toContainText(tally);
    await supplier.goBack();
    await expect(supplier.getByRole('region', { name: 'Your vote' })).toContainText('Northline Systems · 1 weight within chamber');
    await expect(supplier.getByRole('region', { name: 'Your vote' })).toContainText('Chamber share of the combined result · 40%');
    await supplier.setViewportSize({ width: 390, height: 844 });
    await supplier.getByRole('radio', { name: 'Approve v1' }).check();
    await supplier.getByRole('button', { name: 'Cast vote' }).click();
    await expect(supplier.getByRole('status')).toContainText('Vote received');
    await supplier.getByRole('link', { name: 'Open vote receipt' }).click();
    await expect(supplier.getByRole('heading', { name: 'Vote receipt' })).toBeVisible();
    await expect(supplier.getByRole('region', { name: 'Private receipt' })).toContainText('Supplier chamber · Northline Systems');
    const receipt = new URL(supplier.url());
    await supplier.goto('/work/account');
    await expect(priority).toHaveCount(0);
    await supplier.goto(receipt.pathname);
    await expect(supplier.getByRole('link', { name: 'Return to ballot' })).toHaveAttribute('href', ballot.pathname);
    const receiptId = receipt.pathname.split('/').at(-1)!;
    const receiptEndpoint = operation('getVoteReceipt', { ballotId, receiptId });
    const own = await supplier.request.get(receiptEndpoint);
    expect(own.status()).toBe(200);
    expect(await own.json()).not.toHaveProperty('choice');
    expect((await operator.request.get(receiptEndpoint)).status()).toBe(404);
    await operator.getByText('Cancel ballot', { exact: true }).click();
    await operator.getByLabel('Reason for cancellation').fill('Check an intervening representation change.');
    await operator.getByRole('button', { name: 'Confirm cancellation' }).click();
    await expect(operator.getByText('In deliberation', { exact: true })).toBeVisible();
    await supplier.reload();
    await expect(supplier.getByRole('heading', { name: 'Vote receipt' })).toBeVisible();
    expect((await (await operator.request.get(operation('getBallot', { ballotId }))).json()).ballot.state).toBe('cancelled');
    await supplier.goto('/work/governance/ballots');
    await supplier.getByLabel('Ballot state').selectOption('cancelled');
    await expect(supplier).toHaveURL(/\?state=cancelled$/);
    await expect(supplier.getByRole('link', { name: title, exact: true })).toBeVisible();
  } finally { await Promise.all([operator.close(), supplier.close()]); }
});

test('finalizing a closed sandbox ballot binds the exact read across browser, HTTP and MCP', async ({ page, browser, baseURL, isMobile }) => {
  test.skip(isMobile, 'This uses one dedicated sponsored MCP client.');
  const operator = await browser.newPage({ baseURL });
  const { client, transport } = sandboxMcpClient(await sponsoredToken('mcp'));
  try {
    const title = `Sample no-quorum guide ${randomUUID().slice(0, 8)}`;
    const proposal = await deliberation(page, operator, title);
    const { proposal: stored } = await (await operator.request.get(operation('getProposal', { proposalId: proposal.proposalId }))).json();
    const preview = await (await operator.request.get(`${operation('previewBallot', { proposalId: proposal.proposalId })}?${new URLSearchParams({
      candidateVersionId: proposal.candidateVersionId,
    })}`)).json();
    await operator.goto('/work/account');
    const headers = { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': await operator.locator('input[name="csrf"]').inputValue() };
    const opensAt = new Date();
    const closesAt = new Date(opensAt.getTime() + 3_000);
    const opened = await operator.request.post(operation('openBallot', { proposalId: proposal.proposalId }), { headers,
      data: { candidateVersionId: proposal.candidateVersionId, policyVersionId: preview.policy.id, opensAt: opensAt.toISOString(),
        closesAt: closesAt.toISOString(), effectiveAtIfAdopted: closesAt.toISOString() } });
    expect(opened.status()).toBe(201);
    const ballot = await opened.json();
    const exactBallot = operation('getBallot', { ballotId: ballot.id });
    await expect.poll(async () => (await (await operator.request.get(exactBallot)).json()).ballot?.state, { timeout: 10_000 }).toBe('closed');
    await operator.goto(ballot.path);
    await expect(operator.getByRole('region', { name: 'Frozen tally' })).toContainText('No quorum');
    await operator.getByRole('button', { name: 'Finalize ballot' }).click();
    await expect(operator.getByRole('region', { name: 'Recorded outcome' })).toContainText('sandbox decision');
    await expect(operator.getByRole('region', { name: 'Vote result' })).toContainText('Below quorum');
    await expect(operator.getByRole('region', { name: 'Decision record' }).getByRole('link', { name: 'Proposal and changes' }))
      .toHaveAttribute('href', new RegExp(`${proposal.proposalId}\\?candidateVersionId=${proposal.candidateVersionId}$`));
    const decisionId = new URL(operator.url()).pathname.split('/').at(-1)!;
    const decision = await (await operator.request.get(operation('getDecision', { decisionId }))).json();
    expect(decision).toMatchObject({ candidateVersionId: proposal.candidateVersionId, mode: 'sandbox', outcome: 'no_quorum', adoptedVersionId: null });
    const search = await operator.request.get(`${apiEndpoint('search')}?${new URLSearchParams({ kind: 'decision', q: title })}`);
    expect(search.status()).toBe(200);
    expect((await search.json()).items).toContainEqual(expect.objectContaining({ path: decision.path, target: { type: 'decision', id: decisionId } }));
    await page.goto('/work/account');
    const authorHeaders = { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': await page.locator('input[name="csrf"]').inputValue() };
    const granted = await page.request.post(apiEndpoint('createAgentGrant'), { headers: authorHeaders,
      data: { agentId: 'sponsored-drafter', targetIds: [stored.documentId], scopes: ['decisions:read'], expiresAt: new Date(Date.now() + 120_000).toISOString() } });
    expect(granted.status()).toBe(201);
    const grant = await granted.json();
    try {
      await client.connect(transport);
      const listed = await client.callTool({ name: 'teamseed_list_decisions', arguments: { documentId: stored.documentId } });
      expect(listed.structuredContent).toMatchObject({ ok: true, result: { items: [decision] } });
      const read = await client.readResource({ uri: decision.citationUri });
      const content = read.contents[0];
      if (!content || !('text' in content)) throw new Error('Expected a JSON decision resource.');
      expect(JSON.parse(content.text)).toEqual(decision);
    } finally {
      await page.request.post(operation('revokeAgentGrant', { grantId: grant.id }), { headers: { ...authorHeaders, 'Idempotency-Key': randomUUID() },
        data: { expectedRevision: grant.revision, reason: 'End the decision read fixture.' } });
    }
  } finally { await Promise.all([operator.close(), client.close()]); }
});

test('Home and Account defer the choice when a participant has multiple voting capacities', async ({ page, browser, baseURL, isMobile }) => {
  const project = process.env.TEAMSEED_ACCEPTANCE_PROJECT;
  test.skip(isMobile || !project?.startsWith('teamseed-audit-'), 'A single disposable ballot freezes the added membership.');
  const representationId = `repr_parity_${randomUUID()}`;
  const sql = (command: string) => execFileSync('docker', ['compose', '-p', project!, 'exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'teamseed',
    '-v', 'ON_ERROR_STOP=1', '-c', command], { timeout: 10_000 });
  const operator = await browser.newPage({ baseURL });
  const supplier = await browser.newPage({ baseURL });
  try {
    sql(`INSERT INTO verified_organization_roles (organization_id, participant_id, evidence_ref, verified_at, verified_source)
      VALUES ('org_fixture_customer', 'supplier-delegate', '${representationId}', now() - interval '1 minute', 'platfolio');
      INSERT INTO membership_representations (id, membership_id, organization_id, participant_id, created_by, reason, created_at)
      VALUES ('${representationId}', 'mem_fixture_customer', 'org_fixture_customer', 'supplier-delegate', 'local-fixtures',
        'Verify a second eligible capacity.', now() - interval '1 minute')`);
    const title = `Capacity guide ${randomUUID().slice(0, 8)}`;
    const proposal = await deliberation(page, operator, title);
    await operator.goto(proposal.reviewPath);
    await operator.getByRole('link', { name: 'Prepare ballot' }).click();
    await operator.getByRole('radio', { name: 'Open now' }).check();
    await operator.getByLabel('Voting closes', { exact: true }).fill(await browserTime(operator, 3_600_000));
    await operator.getByLabel('Effective if adopted', { exact: true }).fill(await browserTime(operator, 7_200_000));
    await operator.getByRole('button', { name: 'Open ballot', exact: true }).click();
    await expect(operator.getByRole('heading', { name: 'Manage ballot' })).toBeVisible();
    await signIn(supplier, '/work/account', 'supplier');
    await expect(supplier.getByRole('region', { name: `Vote on the ${title} revision` })).toContainText('Choose your voting capacity on the ballot');
    await supplier.goto('/work');
    const card = supplier.getByRole('region', { name: 'Voting open' });
    await expect(card).toContainText('Choose your voting capacity on the ballot');
    await card.getByRole('link', { name: 'Review ballot' }).click();
    const ballot = supplier.getByRole('region', { name: 'Your vote' });
    await expect(ballot).toContainText('Customer chamber');
    await expect(ballot).toContainText('Supplier chamber');
    await operator.getByText('Cancel ballot', { exact: true }).click();
    await operator.getByLabel('Reason for cancellation').fill('Finish the multiple capacity acceptance fixture.');
    await operator.getByRole('button', { name: 'Confirm cancellation' }).click();
    await expect(operator.getByText('In deliberation', { exact: true })).toBeVisible();
  } finally {
    sql(`DELETE FROM membership_representations WHERE id = '${representationId}';
      DELETE FROM verified_organization_roles WHERE evidence_ref = '${representationId}'`);
    await Promise.all([operator.close(), supplier.close()]);
  }
});

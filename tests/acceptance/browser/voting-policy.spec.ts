import { expect, test } from '@playwright/test';
import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { signIn } from './sign-in.ts';
import { capturePolicyReader } from '../../visual/policy-reader-captures.mts';
import { sql } from '../../visual/db.mts';
import { clearUnreadFixture, markExistingRead, showTwoUnreadPublications } from '../../visual/notice-count-fixture.mts';

const policyReaderGate = process.env.TEAMSEED_POLICY_READER_GATE === '1';

test.afterEach(() => {
  if (policyReaderGate) clearUnreadFixture();
});


test('an operator reads the local policy edition and evaluates the mockup sample from the browser', async ({ page, isMobile }) => {
  await signIn(page, '/work/admin', 'operator');
  await page.getByRole('link', { name: 'Voting policy', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Policy in force' })).toContainText('60% combined approval');
  await expect(page.getByRole('link', { name: 'Read exact policy edition' }))
    .toHaveAttribute('href', '/work/knowledge/doc_cooperative_voting_policy/versions/ver_cooperative_voting_policy_1');
  const path = expandPath(apiEndpoint('getVotingPolicy'), { policyVersionId: 'ver_cooperative_voting_policy_1' });
  const policy = await (await page.request.get(path)).json();
  expect(policy).toMatchObject({ state: 'effective', documentId: 'doc_cooperative_voting_policy',
    rules: { aggregation: { approval: { basisPoints: 6000 } } } });
  await page.getByRole('button', { name: 'Test policy', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Adopted in this test');
  await expect(page.getByRole('status')).toContainText('18 of 25 voted');
  await page.getByRole('group', { name: 'Supplier', exact: true }).getByLabel('Eligible slots').fill('50');
  await page.getByRole('button', { name: 'Test policy', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Quorum was not met in this test');
  if (policyReaderGate) {
    const operator = 'governance-operator';
    if (isMobile) showTwoUnreadPublications(operator);
    else sql(markExistingRead(operator));
  }
  await page.getByRole('link', { name: 'Read exact policy edition' }).click();
  await expect(page.getByRole('heading', { name: 'Cooperative voting policy', level: 1, exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Policy in force' })).toContainText('60% combined approval');
  const shares = page.getByRole('region', { name: 'Chambers', exact: true }).getByRole('list', { name: 'Chamber shares' });
  await expect(shares.getByRole('listitem')).toHaveCount(4);
  if (policyReaderGate) {
    const notices = isMobile ? 'Notices, 2 unread' : 'Notices';
    await expect(page.getByRole('link', { name: notices, exact: true })).toBeVisible();
    await page.setViewportSize(isMobile ? { width: 390, height: 854 } : { width: 1440, height: 868 });
    const reference = 'docs/mockups/work/knowledge/doc_cooperative_voting_policy/versions/ver_cooperative_voting_policy_1/'
      + (isMobile ? 'mobile.png' : 'index.png');
    const evidence = await capturePolicyReader(page, reference, 'weighted-policy', 'operator', 'seeded Fractal Synapse');
    expect(evidence.comparison.matches, `Weighted policy differs from ${reference}. See ${evidence.diff}`).toBe(true);
  }
  const supplier = shares.locator('summary').filter({ hasText: 'Supplier' });
  await supplier.press('Enter');
  await expect(shares.locator('details[open]')).toHaveCount(1);
  await expect(shares.locator('details[open]').getByText('Share of the combined result', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Version history', exact: true })).toBeVisible();
  await page.locator('summary').filter({ has: page.getByText('Full document', { exact: true }) }).click();
  await expect(page.getByRole('heading', { name: 'Decision rule', exact: true })).toBeVisible();
});

test('a policy amendment uses the policy already in force and previews only aggregate eligibility', async ({ page, browser, baseURL, isMobile }) => {
  test.skip(isMobile, 'The amendment uses the same preview on both browser widths.');
  await signIn(page, '/work/admin/policies', 'operator');
  await page.getByRole('link', { name: 'Draft an amendment' }).click();
  await expect(page.getByRole('heading', { name: 'Draft a voting policy amendment' })).toBeVisible();
  await page.getByLabel('Combined approval (%)', { exact: true }).fill('65');
  await expect(page.getByRole('heading', { name: 'Raise the threshold to 65%' })).toBeVisible();
  await page.getByRole('button', { name: 'Chamber-consent example' }).click();
  await expect(page.getByRole('group', { name: 'Required chambers' }).getByLabel('Supplier')).toBeChecked();
  await page.getByRole('button', { name: 'Weighted-share example' }).click();
  await expect(page.getByLabel('Combined approval (%)', { exact: true })).toHaveValue('65');
  await page.getByText('Policy document text', { exact: true }).click();
  await page.getByLabel('Revision summary').fill('Require broader support.');
  await page.getByLabel('Why propose this change?').fill('Use a 65% weighted threshold.');
  await page.getByRole('button', { name: 'Test draft with sample votes' }).click();
  const sandbox = page.getByRole('region', { name: 'Draft policy sandbox' });
  await expect(sandbox.getByRole('status')).toContainText('72.5% weighted approval');
  await sandbox.getByRole('button', { name: 'Send for review' }).click();
  await page.getByRole('link', { name: 'View review' }).click();
  await expect(page.getByLabel('Voting rule changes')).toContainText('65% combined approval');
  await page.getByRole('button', { name: 'Open deliberation' }).click();
  await expect(page.getByText('In deliberation', { exact: true })).toBeVisible();
  const overview = new URL(page.url());
  const proposalId = overview.pathname.split('/').at(-1)!;
  const read = await page.request.get(expandPath(apiEndpoint('getProposal'), { proposalId }));
  expect(read.status()).toBe(200);
  const { proposal } = await read.json();
  await page.goto(proposal.reviewPath);
  await page.getByRole('link', { name: 'Prepare ballot', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Prepare ballot', exact: true })).toBeVisible();
  const pinned = page.getByRole('region', { name: 'Candidate and policy' });
  await expect(pinned).toContainText('60% weighted approval and quorum in all four chambers');
  await expect(pinned.getByRole('link', { name: 'Cooperative voting policy · v1' }))
    .toHaveAttribute('href', '/work/knowledge/doc_cooperative_voting_policy/versions/ver_cooperative_voting_policy_1');
  const region = page.getByRole('region', { name: 'Electorate preview' });
  await expect(region).toContainText('Supplier');
  await expect(region).not.toContainText('Northline Systems');
  const endpoint = expandPath(apiEndpoint('previewBallot'), { proposalId });
  const exact = `${endpoint}?${new URLSearchParams({ candidateVersionId: proposal.candidateVersionId })}`;
  const response = await page.request.get(exact);
  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toBe('private, no-store');
  expect(await response.json()).toMatchObject({ policy: { id: 'ver_cooperative_voting_policy_1' }, electorate: { status: 'projected' } });
  expect((await page.request.get(`${endpoint}?candidateVersionId=wrong_candidate`)).status()).toBe(409);
  const supplier = await browser.newPage({ baseURL });
  try {
    await signIn(supplier, '/work/account', 'supplier');
    expect((await supplier.request.get(exact)).status()).toBe(403);
  } finally {
    await supplier.close();
  }
});

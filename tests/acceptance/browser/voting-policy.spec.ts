import { expect, test } from '@playwright/test';
import { apiEndpoint } from '../../../apps/web/src/api-client.ts';
import { expandPath } from '../../../packages/contracts/src/path.ts';
import { signIn } from './sign-in.ts';

test('an operator reads the local policy edition and evaluates the mockup sample from the browser', async ({ page }) => {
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
  await page.getByRole('link', { name: 'Read exact policy edition' }).click();
  await expect(page.getByRole('heading', { name: 'Cooperative voting policy' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Voting rules' })).toContainText('60% combined approval');
});

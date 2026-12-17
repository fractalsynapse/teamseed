import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { signIn } from './sign-in.ts';

test('a supplier can find their own capacity and browse all four chambers', async ({ page, isMobile }) => {
  await signIn(page, '/work/governance', 'supplier');
  await expect(page.getByRole('link', { name: 'All chambers', exact: true })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Your chambers' }).getByRole('link', { name: 'Supplier chamber' })).toBeVisible();
  await page.getByRole('link', { name: 'Chambers', exact: true }).click();
  const cards = page.getByRole('list', { name: 'Cooperative chambers' }).locator(':scope > li');
  await expect(cards).toHaveCount(4);
  for (const [index, chamber] of ['Employee', 'Customer', 'Supplier', 'Investor'].entries()) {
    await expect(cards.nth(index).getByRole('heading', { name: `${chamber} chamber`, exact: true })).toBeVisible();
  }
  const employee = cards.nth(0);
  const customer = cards.nth(1);
  if (isMobile) expect((await employee.boundingBox())!.y).toBeLessThan((await customer.boundingBox())!.y);
  else expect((await employee.boundingBox())!.x).toBeLessThan((await customer.boundingBox())!.x);
  await page.getByRole('link', { name: 'Supplier chamber', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Supplier chamber' })).toBeVisible();
  const membership = page.getByRole('region', { name: 'Your membership' });
  await expect(membership.getByText(/Northline Systems/)).toBeVisible();
  await expect(membership.getByText('Active', { exact: true })).toBeVisible();
  await expect(membership.getByRole('link', { name: 'View membership' })).toHaveAttribute('href', '/work/account/membership');
  const route = expandPath(apiEndpoint('getChamber'), { chamberId: 'chamber_supplier' });
  const response = await page.request.get(route);
  expect(response.status()).toBe(200);
  const result = await response.json();
  expect(result.chamber.memberships).toContainEqual(expect.objectContaining({ organizationName: 'Northline Systems', class: 'supplier' }));
  expect(result.roster).toBeUndefined();
  const first = await (await page.request.get(`${apiEndpoint('listChambers')}?limit=1`)).json();
  expect(first.items.map(({ id }: { id: string }) => id)).toEqual(['chamber_employee']);
  const next = await (await page.request.get(`${apiEndpoint('listChambers')}?${new URLSearchParams({ limit: '1', cursor: first.nextCursor })}`)).json();
  expect(next.items.map(({ id }: { id: string }) => id)).toEqual(['chamber_customer']);
  expect((await page.request.get(expandPath(apiEndpoint('getChamber'), { chamberId: 'chamber_missing' }))).status()).toBe(404);
  await membership.getByRole('link', { name: 'View membership' }).click();
  await expect(page).toHaveURL(/\/work\/account\/membership$/);
  await expect(page.getByRole('region', { name: 'Last verified activity' })).toContainText('Northline Systems');
});

test('an operator evaluates sample votes over live HTTP without adopting a policy or opening a ballot', async ({ page, browser, baseURL, isMobile }) => {
  test.skip(isMobile, 'The authorized HTTP sample operation is exercised once.');
  await signIn(page, '/work/account', 'operator');
  const endpoint = apiEndpoint('evaluateVotingPolicy');
  const rule = { class: 'supplier', weightBy: 'eligible_member', quorumBy: 'eligible_slots', approvalDenominator: 'decisive_cast_weight',
    quorum: { basisPoints: 5000, comparison: 'at_least' }, approval: { basisPoints: 6500, comparison: 'at_least' } };
  const data = { rules: { chambers: [rule], aggregation: { method: 'chamber_consent', requiredClasses: ['supplier'] },
    multiClass: 'one_slot_total', allowAbstention: true, tallyVisibility: 'operator_only', effectiveTiming: 'on_finalization' },
  chambers: [{ class: 'supplier', eligibleSlots: 10, eligibleWeight: '10', castSlots: 6, approve: '4', reject: '2', abstain: '0' }] };
  const headers = { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': await page.locator('input[name="csrf"]').inputValue() };
  const response = await page.request.post(endpoint, { data, headers });
  expect(response.status()).toBe(200);
  const result = await response.json();
  expect(result).toMatchObject({ sandbox: true, outcome: 'adopted', classTallies: [{ class: 'supplier', quorumMet: true, approvalMet: true }] });
  expect(result).not.toHaveProperty('ballotId');
  expect(result).not.toHaveProperty('decisionId');
  expect(await (await page.request.post(endpoint, { data, headers })).json()).toEqual(result);
  const member = await browser.newPage({ baseURL });
  try {
    await signIn(member, '/work/account', 'supplier');
    const csrf = await member.locator('input[name="csrf"]').inputValue();
    expect((await member.request.post(endpoint, { data, headers: { ...headers, 'X-CSRF-Token': csrf } })).status()).toBe(403);
  } finally {
    await member.close();
  }
});

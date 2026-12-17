import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { signIn, submitProvider, submitProviderPassword } from './sign-in.ts';

test('two existing participants verify provider control and an operator records a separate-account disposition', async ({ page, browser, baseURL, isMobile }) => {
  test.skip(isMobile, 'A single case uses two shared provider fixture accounts.');
  const secondary = await browser.newPage({ baseURL });
  const operator = await browser.newPage({ baseURL });
  try {
    await signIn(secondary, '/work/account', 'customer');
    const secondaryBefore = await (await secondary.request.get(apiEndpoint('getSession'))).json();
    expect(secondaryBefore.memberships).toContainEqual(expect.objectContaining({ class: 'customer', state: 'active' }));
    await signIn(page, '/work/account', 'investor');
    const original = async () => (await page.request.get(apiEndpoint('getSession'))).json();
    const prior = await original();
    await page.getByRole('button', { name: 'Link Platfolio', exact: true }).click();
    await page.getByRole('button', { name: 'Continue with Platfolio' }).click();
    await expect(page).toHaveURL(/\/realms\/platfolio-local\//);
    await submitProvider(page, 'customer');
    await expect(page.getByRole('heading', { name: 'Identity recovery' })).toBeVisible();
    const data = await original();
    expect(data.identities).toEqual(prior.identities);
    const openCases = data.identityRecoveries.filter(({ state }: { state: string }) => state !== 'resolved');
    expect(openCases).toEqual([expect.objectContaining({ state: 'proof_required', proofRequired: true })]);
    const [{ id }] = openCases;
    const recovery = `/work/admin/identity/recoveries/${id}`;
    const recoveryPath = expandPath(apiEndpoint('getIdentityRecoveryCase'), { recoveryId: id });
    const disposition = expandPath(apiEndpoint('recordIdentityRecoveryDisposition'), { recoveryId: id });
    await signIn(operator, recovery, 'operator');
    const reading = await operator.request.get(recoveryPath);
    expect(reading.status()).toBe(200);
    const review = await reading.json();
    expect(review.proofs.every(({ verifiedAt }: { verifiedAt: string | null }) => verifiedAt === null)).toBe(true);
    expect((await page.request.get(recoveryPath)).status()).toBe(403);
    await operator.goto('/work/account');
    const csrf = await operator.locator('input[name="csrf"]').inputValue();
    expect((await operator.request.post(disposition, { headers: { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf },
      data: { expectedRevision: review.revision, decision: 'keep_separate', reason: 'Verify both identities before recording.',
        reviewedCategories: review.impacts.map(({ kind }: { kind: string }) => kind) } })).status()).toBe(409);
    await page.getByRole('button', { name: 'Verify Fractal Synapse' }).click();
    await submitProvider(page, 'investor');
    await expect(page.getByText('Your proof is recorded.')).toBeVisible();
    await secondary.reload();
    const broker = secondary.waitForRequest((request) => {
      const target = new URL(request.url());
      return target.pathname === '/realms/platfolio-local/protocol/openid-connect/auth' && target.searchParams.get('max_age') === '0';
    });
    await secondary.getByRole('button', { name: 'Verify Platfolio' }).click();
    await broker;
    await expect(secondary).toHaveURL(/\/realms\/platfolio-local\//);
    await expect(secondary.getByText('Please re-authenticate to continue')).toBeVisible();
    await submitProviderPassword(secondary, 'customer');
    await expect(secondary.getByText('Ready for administrator review.')).toBeVisible();

    await operator.goto(recovery);
    const records = operator.getByRole('group', { name: 'Records reviewed' });
    for (const label of ['Membership and representation', 'Ballot eligibility and receipts', 'Authority and agent grants', 'Document ownership']) {
      await records.getByRole('checkbox', { name: label }).check();
    }
    await operator.getByLabel('Reason for disposition').fill('Both verified accounts will remain separate.');
    await operator.getByRole('button', { name: 'Keep accounts separate' }).click();
    await expect(operator.getByRole('heading', { name: 'Disposition recorded' })).toBeVisible();
    await expect(operator.getByText('Keep accounts separate', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('Administrator review is complete.').first()).toBeVisible();
    const primary = await original();
    expect(primary.identities).toEqual(prior.identities);
    expect(primary.identityRecoveries).toContainEqual({ id, state: 'resolved', proofRequired: false });
    const after = await (await secondary.request.get(apiEndpoint('getSession'))).json();
    expect(after.participantId).toBe('customer-delegate');
    expect(after.memberships).toEqual(secondaryBefore.memberships);
    expect(after.identities).toEqual(secondaryBefore.identities);
  } finally {
    await Promise.all([secondary.close(), operator.close()]);
  }
});

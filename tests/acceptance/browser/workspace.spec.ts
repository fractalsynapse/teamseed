import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { apiEndpoint } from '../../../packages/ui/src/site/api-client.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import { sitePath } from '../../../packages/ui/src/site/routes.ts';
import { signIn } from './sign-in.ts';

test('workspace navigation follows the compact and wide mockups while keeping Export available', async ({ page, isMobile }) => {
  await signIn(page, '/work');
  const nav = page.getByRole('navigation', { name: 'Workspace', exact: true });
  const header = page.getByRole('banner');
  const exportMenu = header.locator('summary[aria-label="Export"]');
  await exportMenu.click();
  await expect(header.getByRole('navigation', { name: 'Export choices' }).getByRole('link', { name: /^Current edition/ }))
    .toHaveAttribute('href', sitePath('knowledge-xml'));
  await exportMenu.click();
  const toggle = header.getByRole('button', { name: 'Menu' });
  if (isMobile) {
    await expect(nav).toBeHidden();
    await toggle.focus();
    await toggle.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  } else {
    await expect(toggle).toBeHidden();
  }
  await expect(nav.getByRole('link', { name: 'Home' })).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('link', { name: 'Knowledge', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Knowledge', exact: true })).toBeVisible();
  await expect(header.getByRole('link', { name: /^Account for / })).toBeVisible();
  if (isMobile) {
    await expect(nav).toBeHidden();
    await toggle.click();
  }
  await expect(nav.getByRole('link', { name: 'Governance', exact: true })).toBeVisible();
  await expect(nav.getByRole('link', { name: 'Progress', exact: true })).toBeVisible();
  const query = page.getByRole('searchbox', { name: 'Find a document' });
  await query.press('/');
  await expect(query).toHaveValue('/');
  await page.locator('h1').click();
  await page.keyboard.press('/');
  await expect(page).toHaveURL(/\/work\/search$/);
});

test('Search finds an exact measure even when document editions are filtered to drafts', async ({ page }) => {
  await signIn(page, '/work/search?q=Application+review+time&kind=measure&edition=draft');
  await expect(page.getByRole('heading', { name: 'Measures', exact: true })).toBeVisible();
  const measure = page.getByRole('link', { name: 'Application review time', exact: true });
  await expect(measure).toHaveAttribute('href', '/work/progress/measures/measure_supplier_review_duration');
  await measure.click();
  await expect(page.getByRole('heading', { name: 'Application review time', exact: true })).toBeVisible();
});

test('Home opens Operations and preserves the working group when entering Search and Knowledge', async ({ page }) => {
  await signIn(page, '/work');
  await expect(page.getByRole('heading', { name: 'Home', exact: true })).toBeVisible();
  await page.getByRole('region', { name: 'Your working groups' }).getByRole('link', { name: 'Open Operations', exact: true }).click();
  const groupHeading = page.getByRole('heading', { name: 'Operations', exact: true });
  await expect(groupHeading).toBeVisible();
  const groupHeadingSize = await groupHeading.evaluate(heading => getComputedStyle(heading).fontSize);
  await expect(page.getByRole('heading', { name: 'Operations documents' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Supplier review handoff' })).toHaveAttribute('href', /versions\/ver_supplier_review_handoff_1$/);
  await expect(page.getByText('Guide · v1 in force', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Search Operations' }).click();
  await expect(page.getByRole('heading', { name: 'Search', exact: true })).toHaveCSS('font-size', groupHeadingSize);
  await expect(page.getByLabel('Scope')).toHaveValue('team_operations');
  await page.getByRole('searchbox', { name: 'Search workspace' }).fill('supplier review handoff');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  const hit = page.getByRole('link', { name: 'Supplier review handoff' });
  await expect(hit).toHaveAttribute('href', /versions\/ver_supplier_review_handoff_1$/);
  await hit.click();
  await expect(page.getByRole('heading', { name: 'Handoff procedure' })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel('Scope')).toHaveValue('team_operations');
  await expect(page.getByRole('searchbox', { name: 'Search workspace' })).toHaveValue('supplier review handoff');
  await page.goto('/work/teams/team_operations');
  await page.getByRole('link', { name: 'Browse in Knowledge' }).click();
  await expect(page).toHaveURL(/teamId=team_operations/);
});

test('Account keeps the last usable sign-in method and returns to Teamseed sign-in after logout', async ({ page }) => {
  await signIn(page, '/work/account', 'customer');
  const signedOutDestination = new URL(sitePath('sign-in'), page.url()).href;
  await expect(page.getByRole('heading', { name: 'Sign-in methods' })).toBeVisible();
  const session = await (await page.request.get(apiEndpoint('getSession'))).json();
  expect(session.participantId).toBe('customer-delegate');
  expect(session.identities).toHaveLength(1);
  expect(session.sessionIdentityId).toBe(session.identities[0].id);
  await expect(page.getByRole('region', { name: 'Sign-in methods' }).getByText('In use')).toBeVisible();
  const csrf = await page.locator('input[name="csrf"]').inputValue();
  const rejected = await page.request.post(expandPath(apiEndpoint('unlinkIdentity'), { identityId: session.identities[0].id }), {
    headers: { 'Idempotency-Key': randomUUID(), 'X-CSRF-Token': csrf },
  });
  expect(rejected.status()).toBe(409);
  await expect(page.getByRole('region', { name: 'Sign-in methods' }).getByRole('button', { name: 'Unlink Platfolio' })).toHaveCount(0);
  const overview = page.getByRole('navigation', { name: 'Account' }).getByRole('link', { name: 'Overview' });
  await page.getByRole('link', { name: 'Review sign-in protection' }).click();
  await expect(page.getByRole('heading', { name: 'Platfolio is your only sign-in method' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Memberships', exact: true })).toBeHidden();
  await overview.click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(signedOutDestination);
  expect((await page.request.get(apiEndpoint('getSession'))).status()).toBe(401);
});

test('a freshly verified Platfolio sign-in can open the existing participant until it is unlinked', async ({ page, browser, isMobile }) => {
  test.skip(isMobile, 'The link and unlink test shares one dedicated local secondary identity.');
  await signIn(page, '/work/account');
  const confirm = async () => {
    const unlink = page.getByRole('button', { name: 'Unlink Platfolio', exact: true });
    await unlink.click();
    await expect(page.getByRole('heading', { name: 'Unlink Platfolio?', exact: true })).toBeFocused();
    await expect(page.getByRole('region', { name: 'Memberships', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Review details' }).click();
    await expect(page.getByRole('heading', { name: 'Remove Platfolio sign-in?' })).toBeFocused();
    await expect(page.getByRole('region', { name: 'Memberships', exact: true })).toBeHidden();
    await page.getByRole('button', { name: 'Keep Platfolio linked' }).click();
    await expect(unlink).toBeFocused();
    await unlink.click();
    await expect(page.getByText("You'll use Teamseed to sign in to this account.", { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Confirm unlink' }).click();
    await expect(page.getByRole('status')).toContainText('Platfolio sign-in removed');
  };
  if (await page.getByRole('button', { name: 'Unlink Platfolio', exact: true }).isVisible()) await confirm();
  await page.getByRole('button', { name: 'Link Platfolio', exact: true }).click();
  await page.getByRole('button', { name: 'Continue with Platfolio' }).click();
  await expect(page).toHaveURL(/\/realms\/platfolio-local\//);
  async function fillSecondary(target: typeof page) {
    await target.getByLabel('Username or email').fill('secondary-fixture');
    await target.getByLabel('Password', { exact: true }).fill('local-secondary-fixture');
    await target.getByRole('button', { name: 'Sign In' }).click();
  }
  await fillSecondary(page);
  await expect(page.getByRole('status')).toContainText('Platfolio is linked');
  const other = await browser.newPage();
  try {
    const origin = new URL(page.url()).origin;
    await other.goto(`${origin}/sign-in?continue=%2Fwork%2Faccount`);
    await other.getByRole('link', { name: 'Continue with Platfolio', exact: true }).click();
    await fillSecondary(other);
    await expect(other.getByRole('heading', { name: 'Account', exact: true })).toBeVisible();
    await expect(other.getByText('Morgan Author · Fractal Synapse')).toBeVisible();
    const overview = page.getByRole('navigation', { name: 'Account' }).getByRole('link', { name: 'Overview' });
    await overview.click();
    await confirm();
    expect((await other.request.get(`${origin}${apiEndpoint('getSession')}`)).status()).toBe(401);
    await overview.click();
    await expect(page.getByRole('button', { name: 'Link Platfolio', exact: true })).toBeVisible();
  } finally {
    await other.close();
  }
});

test('Search and team details apply the same visibility for a supplier', async ({ page }) => {
  await signIn(page, '/work/search', 'supplier');
  await page.getByRole('searchbox', { name: 'Search workspace' }).fill('supplier review handoff');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'No results match this search' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Supplier review handoff' })).toHaveCount(0);
  await page.goto('/work/teams/team_operations');
  await expect(page.getByRole('heading', { name: /Page not found/ })).toBeVisible();
  await expect(page.getByText('Supplier review handoff')).toHaveCount(0);
});

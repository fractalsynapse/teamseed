import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { foundingAuditStack } from './founding-test-identity.mts';

const setupApi = '/api/v1/installation/setup';

async function sessionDigest(context: BrowserContext, origin: string) {
  const session = (await context.cookies(origin)).find(cookie => cookie.name === 'teamseed_setup_session');
  assert.ok(session);
  assert.ok(session.expires - Date.now() / 1000 > 7.9 * 60 * 60, 'Expected an eight-hour browser cookie');
  return createHash('sha256').update(session.value).digest('hex');
}

export async function verifyFoundingSession(page: Page, origin: string, password: string) {
  const context = page.context();
  const editing = await context.newPage();
  const step = origin + '/setup?step=purpose-objectives';
  const session = await sessionDigest(context, origin);
  const match = "identifier_digest = '" + session + "'";
  const sql = (statement: string) => foundingAuditStack('exec', '-T', 'postgres', 'psql', '-U', 'postgres', '-d', 'teamseed',
    '-v', 'ON_ERROR_STOP=1', '-tAc', statement);
  const secondsLeft = () => Number(sql('SELECT floor(extract(epoch FROM expires_at - clock_timestamp())) FROM founding_browser_sessions WHERE ' + match));
  try {
    await editing.goto(step);
    const heading = editing.getByRole('heading', { name: 'Purpose & objectives', exact: true });
    await expect(heading).toBeVisible();
    await editing.clock.install();
    // Set a near-term deadline without changing the browser cookie or the founder's saved data.
    sql("UPDATE founding_browser_sessions SET expires_at = clock_timestamp() + interval '2 minutes' WHERE " + match);
    await editing.clock.fastForward(70_000);
    assert.ok(secondsLeft() <= 120, 'An idle editor must not renew its session');
    const activeRead = editing.waitForResponse(response => response.url().endsWith(setupApi));
    await heading.click();
    assert.equal((await activeRead).status(), 200);
    assert.ok(secondsLeft() > 59 * 60, 'Editing activity must extend the server-side expiry');

    sql(`UPDATE founding_browser_sessions SET expires_at = clock_timestamp() + interval '2 minutes',
      absolute_expires_at = clock_timestamp() + interval '4 minutes' WHERE ${match}`);
    assert.equal((await context.request.get(origin + setupApi)).status(), 200);
    assert.equal(sql('SELECT absolute_expires_at = expires_at FROM founding_browser_sessions WHERE ' + match), 't');

    sql("UPDATE founding_browser_sessions SET expires_at = clock_timestamp() - interval '1 second' WHERE " + match);
    await editing.emulateMedia({ colorScheme: 'dark' });
    await editing.clock.fastForward(70_000);
    assert.ok(secondsLeft() < 0, 'An idle editor must not make background renewal requests');
    await heading.click();
    const signIn = editing.getByRole('link', { name: 'Sign in again', exact: true });
    await expect(signIn).toBeVisible();
    await signIn.click();

    const username = editing.locator('.pf-v5-c-form-control').filter({ has: editing.locator('#kc-attempted-username') });
    const banner = editing.locator('.pf-v5-c-alert').filter({ hasText: 'Please re-authenticate to continue' });
    const restart = editing.getByRole('button', { name: 'Restart login', exact: true });
    for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 854 }, { width: 320, height: 854 }]) {
      await editing.setViewportSize(viewport);
      for (const control of [username, banner, restart]) {
        await expect(control).toBeVisible();
        await expect(control).toHaveCSS('background-color', 'rgb(241, 241, 233)');
      }
      assert.ok((await restart.boundingBox())!.height >= 44);
      await restart.hover();
      await expect(restart.locator('.kc-tooltip-text')).toBeVisible();
      const scrollWidth = await editing.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(scrollWidth <= viewport.width, `Restart login overflows viewport: ${scrollWidth} > ${viewport.width}`);
    }
    await editing.getByLabel('Password', { exact: true }).fill(password);
    await editing.getByRole('button', { name: /^sign in$/i }).click();
    await expect(editing).toHaveURL(step);
    await expect(heading).toBeVisible();
    assert.notEqual(await sessionDigest(context, origin), session);
  } finally {
    await editing.close();
  }
}

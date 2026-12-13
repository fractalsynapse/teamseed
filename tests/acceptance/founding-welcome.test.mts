import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { foundingCaptures } from '../visual/founding-captures.mts';

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;

test('the founding welcome asks for a purpose and offers guided drafting', {
  skip: !process.env.TEAMSEED_AUDIT_PROJECT || !origin,
}, async () => {
  const visuals = await foundingCaptures('founding-setup', 'phase-3', ['welcome']);
  const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
  let passed = false;
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 868 }, locale: 'en-US', timezoneId: 'America/New_York' });
    await page.goto(origin + '/setup');
    await expect(page.getByRole('heading', { name: 'Set up Teamseed' })).toBeVisible();
    await expect(page.locator('main')).toContainText('Teamseed guides you through defining objectives, drafting bylaws, setting up chambers, and refining voting rules.');
    await expect(page.getByRole('listitem')).toHaveText([
      'A short statement of why your cooperative exists',
      'A Teamseed account you can verify',
      'The setup credential from your Teamseed installation',
    ]);
    await expect(page.getByRole('link', { name: 'Verify founding account' })).toHaveAttribute('href', /\/sign-in\?.*provider=teamseed/);
    await visuals.capture(page, 'welcome', 'visitor', 'Read first-run requirements and locate bundled sign-in');
    passed = true;
  } finally {
    await browser.close();
    await visuals.finish(passed);
  }
});

import { expect } from '@playwright/test';
import { capturePublicReaders, publicUnavailable } from '../publication/reader.mjs';
import { websiteVisualOrigin } from '../session.mjs';

const path = '/no-such-mockup-parity-page';
await capturePublicReaders('unknown-address', [{
  ...publicUnavailable('not-found', path),
  async after(page) {
    await page.getByRole('link', { name: 'Back to homepage' }).click();
    await expect(page).toHaveURL('/');
    expect((await page.goto(path))?.status()).toBe(404);
    await page.getByRole('link', { name: 'Browse governance documents' }).click();
    await expect(page).toHaveURL('/record');
  },
}], {
  slug: 'public-fallback', desktop: [1440, 900], mobileHeight: 820, partialRaster: !websiteVisualOrigin(),
});

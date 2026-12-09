import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium, expect } from '@playwright/test';
import { compareImages } from './images.mjs';
import { visualEnvironment, websiteVisualOrigin } from './session.mjs';

const { origin, root } = visualEnvironment();
const website = websiteVisualOrigin();
const profile = website ? 'fractal-synapse' : 'riverbend';
const name = website ? 'Fractal Synapse' : 'Riverbend Cooperative';
const references = resolve('docs/split-mockups/phase-6/404');
const evidence = resolve(root, 'phase-6-fallback');
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ args: ['--disable-partial-raster'] });
try {
  for (const [width, height, size] of [[1440, 900, 'desktop'], [390, 820, 'mobile']]) {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    for (const [state, path] of [['retired', '/what-we-do'], ['unknown', '/page-not-found'],
      ['hidden-edition', '/record/individual-ownership/versions/ver_unavailable']]) {
      assert.equal((await page.goto(new URL(path, origin).href))?.status(), 404, path);
      await expect(page).toHaveURL(new URL(path, origin).href);
      await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      await expect(page.getByRole('link', { name, exact: true })).toHaveAttribute('href', new URL('/record', website ?? origin).href);
      const capture = resolve(evidence, `${profile}-${size}-${state}.png`);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: capture, animations: 'disabled' });
      const comparison = await compareImages(resolve(references, `${profile}-${size}.png`), capture,
        resolve(evidence, `${profile}-${size}-${state}-diff.png`));
      console.log(`${profile} ${size} ${state}: ${comparison.changed} changed pixels`);
      assert.equal(comparison.matches, true, `${profile} ${size} ${state} · ${comparison.changed} changed pixels`);
    }
    await page.getByRole('link', { name: 'Back to Teamseed' }).click();
    await expect(page).toHaveURL(new URL('/sign-in', origin).href);
    await page.goto(new URL('/page-not-found', origin).href);
    await page.getByRole('link', { name: 'Browse governance documents' }).click();
    await expect(page).toHaveURL(new URL('/record', website ?? origin).href);
    await page.close();
  }
} finally { await browser.close(); }

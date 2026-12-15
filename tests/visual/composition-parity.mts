import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { signIn } from '../acceptance/browser/sign-in.ts';
import { compareImages } from './images.mts';

const [mode, folder, candidate] = process.argv.slice(2).filter(argument => argument !== '--workspace');
const workspace = process.argv.includes('--workspace');
const supplier = '/work/knowledge/doc_supplier_onboarding';
const edition = supplier + '/versions/ver_supplier_onboarding_3';
const pages = workspace ? [
  { key: 'supplier-edition', path: edition },
  { key: 'supplier-comparison', path: edition + '?tab=changes&baseVersionId=ver_supplier_onboarding_2' },
  { key: 'supplier-revision', path: supplier + '/revise' },
] : [
  { key: 'library', path: '/record' },
  { key: 'ownership-exact', path: '/record/individual-ownership/versions/ver_individual_ownership_1' },
];
const sizes = [{ width: 1440, height: 868 }, { width: 390, height: 844 }];
const files = pages.flatMap(page => sizes.map(({ width }) => `${page.key}-${width}.png`));
assert.ok(folder, 'Select an evidence directory.');

if (mode === 'compare') {
  assert.ok(candidate);
  for (const filename of files) {
    const outcome = await compareImages(resolve(folder, filename), resolve(candidate, filename), resolve(candidate, 'diff-' + filename));
    assert.ok(outcome.matches, `${filename}: ${JSON.stringify(outcome)}`);
    console.log(`${filename}: zero differing pixels`);
  }
} else {
  assert.equal(mode, 'capture');
  const name = process.env.TEAMSEED_AUDIT_PROJECT;
  const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
  assert.ok(name && /^teamseed-audit-\d+$/.test(name) && name === process.env.TEAMSEED_ACCEPTANCE_PROJECT);
  assert.ok(origin && new URL(origin).hostname === '127.0.0.1');
  await mkdir(folder, { recursive: true });
  const browser = await chromium.launch({ channel: 'chromium' });
  try {
    for (const viewport of sizes) {
      const page = await browser.newPage({ baseURL: origin, viewport, deviceScaleFactor: 1, locale: 'en-US', timezoneId: 'America/New_York' });
      if (workspace) await signIn(page, edition, 'employee');
      for (const item of pages) {
        const response = await page.goto(item.path);
        assert.equal(response?.status(), 200, item.path);
        assert.equal(page.url(), new URL(item.path, origin).href);
        await page.getByRole('main').getByRole('heading', { level: 1 }).waitFor();
        await page.evaluate(() => document.fonts.ready);
        await page.screenshot({ animations: 'disabled', fullPage: true, path: resolve(folder, `${item.key}-${viewport.width}.png`) });
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

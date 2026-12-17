import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { compareImages } from '../visual/images.mts';
import { sql } from '../visual/db.mts';

const origin = process.env.TEAMSEED_ACCEPTANCE_ORIGIN;
const output = resolve(process.env.TEAMSEED_BRANDING_CAPTURES ?? '.teamseed/branding-sign-in-acceptance');
const approved = new URL('../../docs/branding-split-mockups/', import.meta.url);

test('the Fractal Synapse deployment matches both approved sign-in references', { skip: !origin }, async () => {
  await mkdir(output, { recursive: true });
  const workspace = 'WHERE id = (SELECT workspace_id FROM installation_workspace)';
  const mode = sql('SELECT public_reader_mode FROM workspaces ' + workspace);
  assert.ok(mode === 'built_in' || mode === 'external');
  const browser = await chromium.launch();
  try {
    sql(`UPDATE workspaces SET public_reader_mode = 'external' ${workspace}`);
    for (const [width, height, suffix] of [[1440, 900, ''], [390, 844, '-mobile']]) {
      const page = await browser.newPage({ viewport: { width, height } });
      await page.goto(`${origin}/sign-in`);
      await page.evaluate(() => document.fonts.ready);
      await page.locator('.wordmark').evaluate(image => image.decode());
      const capture = resolve(output, `sign-in-${width}.png`);
      const diff = resolve(output, `diff-${width}.png`);
      await page.screenshot({ path: capture, fullPage: true });
      const result = await compareImages(fileURLToPath(new URL(`sign-in${suffix}.png`, approved)), capture, diff);
      assert.ok(result.matches, `${width} × ${height}: ${result.changed} pixels differ. See ${diff}`);
      await page.close();
    }
  } finally {
    try { sql(`UPDATE workspaces SET public_reader_mode = '${mode}' ${workspace}`); }
    finally { await browser.close(); }
  }
});

import { mkdir, writeFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { readReference } from './catalog.mts';
import { compareImages } from './images.mts';
import { artifacts } from './session.mts';

export async function capturePolicyReader(page: Page, mockup: string, state: string, role: string, fixture: string) {
  const viewport = page.viewportSize();
  if (!viewport) throw new Error('The voting policy capture requires a pinned viewport.');
  const output = artifacts(`captures/document-version/${state}-${viewport.width}/`);
  const reference = await readReference(mockup);
  const actual = new URL('reader.png', output).pathname;
  const diff = new URL('diff.png', output).pathname;
  await mkdir(output, { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
  await page.screenshot({ path: actual, animations: 'disabled', fullPage: true, scale: 'css' });
  const comparison = await compareImages(mockup, actual, diff);
  const evidence = { state, role, fixture, path: new URL(page.url()).pathname, mockup, viewport, actual,
    referenceDigest: reference.digest, comparison, ...(comparison.matches ? {} : { diff }) };
  await writeFile(new URL('results.json', output), JSON.stringify([evidence], null, 2) + '\n');
  return evidence;
}

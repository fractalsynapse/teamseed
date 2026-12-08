import { chromium, devices, expect } from '@playwright/test';
import { readReference } from '../catalog.mjs';
import { paintWorkspaceAtReferenceWidths } from '../scenarios/screen.mjs';
import { signIn } from '../../acceptance/browser/sign-in.ts';

export const publicationBrowser = () => chromium.launch({ channel: 'chromium', args: ['--hide-scrollbars','--disable-gpu','--disable-partial-raster'] });

export async function publisherView(browser, baseURL, width) {
  const page = await browser.newPage({ ...devices['Desktop Chrome'], viewport: { width, height: width === 1440 ? 868 : 844 },
    deviceScaleFactor: 1, baseURL, locale: 'en-US', timezoneId: 'America/New_York' });
  await signIn(page, '/work/account', 'operator');
  return { width, page };
}

export async function capturePublication({state, context, reference, browser, output, facts}) {
  for (const {width, page} of context) {
    const {height} = await readReference(reference(width));
    await page.evaluate(() => {
      document.activeElement?.blur();
      window.scrollTo(0, 0);
    });
    await page.mouse.move(0, 0);
    await page.setViewportSize({width,height});
    await page.evaluate(() => document.fonts.ready);
    await paintWorkspaceAtReferenceWidths(page);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    const contentHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    const renderedHeight = Math.max(height, contentHeight);
    if (renderedHeight !== height) await page.setViewportSize({ width, height: renderedHeight });
    await page.screenshot({ path: new URL(`${state}-${width}.png`, output).pathname, animations: 'disabled', caret: 'hide' });
    facts.push({ state, width, height: renderedHeight, location: new URL(page.url()).pathname + new URL(page.url()).search,
      renderer: {channel: 'chromium', version: browser.version(), partialRaster: false} });
  }
}
export async function navigate(path, contexts) {
  for (const {page} of contexts) expect((await page.goto(path)).status()).toBe(200);
}

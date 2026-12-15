import { chromium, devices, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { signIn } from '../../acceptance/browser/sign-in.ts';
import { readReference } from '../catalog.mts';
import { compareImages } from '../images.mts';
import { artifacts, visualEnvironment, websiteVisualOrigin } from '../session.mts';

const corporatePages = new Set(['corporate-home', 'what-we-do', 'purpose', 'cooperative', 'membership', 'public-record',
  'public-edition', 'public-version', 'get-involved', 'investor-inquiries', 'public-fallback']);

export async function stableImage(page, fullPage, region, clip) {
  const options = { animations: 'disabled', caret: 'hide', scale: 'css' };
  let previous;
  for (let attempt = 0; attempt < 6; attempt++) {
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const next = region && !clip ? await region.screenshot(options) : await page.screenshot({ ...options, fullPage, clip });
    if (previous?.equals(next)) return next;
    previous = next;
  }
  throw new Error('The rendered state changed between captures.');
}

async function pinContentHeight(page, pageEnd) {
  const viewport = page.viewportSize();
  const scrollHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  const lastPixel = pageEnd ? await pageEnd.evaluate((element) =>
    Math.ceil(scrollY + element.getBoundingClientRect().bottom + Number.parseFloat(getComputedStyle(element).marginBottom))) : 0;
  const height = Math.max(scrollHeight, lastPixel);
  if (height > viewport.height) await page.setViewportSize({ width: viewport.width, height });
}

async function pixelBounds(region) {
  const { x, y, width, height } = await region.boundingBox();
  const left = Math.round(x);
  const top = Math.round(y);
  return { x: left, y: top, width: Math.round(x + width) - left, height: Math.round(y + height) - top };
}

async function warmCapture(page, viewport, pageEnd) {
  await page.setViewportSize(viewport);
  await page.evaluate(() => document.fonts.ready);
  await pinContentHeight(page, pageEnd);
  await page.screenshot({ animations: 'disabled', caret: 'hide', scale: 'css' });
}

export async function paintWorkspaceAtReferenceWidths(page) {
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 740 });
  await page.setViewportSize({ width: 1440, height: 850 });
  await page.screenshot({ animations: 'disabled', caret: 'hide' });
  if (viewport.width < 600) await page.setViewportSize({ width: viewport.width, height: 780 });
  await page.setViewportSize(viewport);
}

export async function expectViewportContent(page, content) {
  const bounds = await content.boundingBox();
  expect(bounds, 'The referenced content is visible').not.toBeNull();
  expect(bounds.y + bounds.height, 'The reference viewport includes the content').toBeLessThanOrEqual(page.viewportSize().height);
}

export async function verifyCopiedCitation(page, region, expected, {
  label = 'Copy citation', confirmation = 'Citation copied.',
} = {}) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await region.getByRole('button', { name: label, exact: true }).click();
  await expect(region.getByText(confirmation, { exact: true })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(expected);
}

export async function verify({ slug, variant = process.argv[3] ?? 'default', cases, desktop = [1440, 868],
  mobileHeight = 844, ignoreHTTPSErrors = false, desktopChromium = false, desktopContext = desktopChromium, partialRaster = true, authenticate = signIn }) {
  const { origin } = visualEnvironment();
  const website = corporatePages.has(slug) && websiteVisualOrigin();
  const baseURL = website || origin;
  const output = artifacts(`captures/${slug}/${variant}/`);
  await mkdir(output, { recursive: true });
  const args = desktopChromium ? ['--hide-scrollbars', '--disable-gpu'] : [];
  if (!partialRaster) args.push('--disable-partial-raster');
  const browser = await chromium.launch({ ...(desktopChromium && { channel: 'chromium' }), args });
  const rows = [];

  try {
    // The fixture assertions may depend on the wide case running first.
    for (const profile of ['desktop', 'mobile']) {
      const nominal = profile === 'desktop' ? desktop[0] : 390;
      const { defaultBrowserType, ...device } = devices[profile === 'desktop' || desktopContext ? 'Desktop Chrome' : 'Pixel 7'];
      const pages = new Map();
      try {
        for (const item of cases) {
          if (item.width && item.width !== nominal) continue;
          const role = item.role ?? 'visitor';
          const mockup = item.mockup?.[nominal];
          const reference = mockup && await readReference(mockup);
          const width = item.region ? nominal : reference?.width ?? nominal;
          const captureHeight = item.region ? Infinity : reference?.height ?? Infinity;
          const height = item.viewportHeight ?? Math.min(captureHeight, profile === 'desktop' ? desktop[1] : mobileHeight);
          const key = `${role}:${width}:${height}${item.isolated ? ':' + item.state : ''}`;
          const row = { state: item.state, role, mockup, viewport: { width, height }, fixture: variant,
            scenario: process.env.TEAMSEED_VISUAL_SCENARIO, path: item.reportPath ?? item.path,
            renderer: { channel: desktopChromium ? 'chromium' : 'chromium headless shell', version: browser.version(),
              ...(!partialRaster && { partialRaster: false }) } };
          rows.push(row);

          try {
            let page = pages.get(key);
            if (!page) {
              page = await browser.newPage({ ...device, viewport: { width, height }, baseURL, deviceScaleFactor: 1,
                locale: 'en-US', timezoneId: 'America/New_York', ignoreHTTPSErrors });
              page.setDefaultTimeout(10_000);
              if (role !== 'visitor') await authenticate(page, website ? new URL('/work/account', origin).href : '/work/account', item.signInAs ?? role);
              pages.set(key, page);
            }
            const parameters = { width, variant };
            const warmDesktop = profile === 'mobile' && item.warmDesktop;
            const wideViewport = { width: desktop[0], height: desktop[1] };
            if (item.warmPath) {
              await page.setViewportSize(wideViewport);
              const warmResponse = await page.goto(item.warmPath);
              expect(warmResponse?.status(), item.warmPath).toBe(200);
              const pageEnd = item.pageEnd?.(page);
              const warmEnd = await pageEnd?.count() === 1 ? pageEnd : undefined;
              await warmCapture(page, wideViewport, warmEnd);
              await warmCapture(page, { width: 390, height: mobileHeight }, warmEnd);
              row.renderer.warmPath = item.warmPath;
            } else if (warmDesktop) {
              await page.setViewportSize(wideViewport);
            }
            await item.before?.(page, parameters);
            const response = await page.goto(item.path);
            expect(response?.status(), row.path).toBe(item.status ?? 200);
            if (warmDesktop) {
              // Reproduce the mockup renderer's wide-to-compact resize before rasterizing bitmap assets.
              await warmCapture(page, wideViewport, item.pageEnd?.(page));
              row.renderer.warmedAtWidth = desktop[0];
            }
            if (warmDesktop || item.warmPath) await page.setViewportSize({ width, height });
            await item.check(page, parameters);
            await page.evaluate(() => document.fonts.ready);
            await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
              .toBeLessThanOrEqual(0);
            row.status = response.status();
            row.location = new URL(page.url()).pathname;
            if (reference) {
              await item.prepareImage?.(page, parameters);
              const path = new URL(`${item.state}-${width}.png`, output);
              const diff = new URL(`${item.state}-${width}-diff.png`, output);
              const region = item.region?.(page);
              const fullPage = item.viewportCapture !== true && item.viewportCapture !== profile && !region;
              const pinHeight = desktopChromium && (fullPage || region);
              if (pinHeight) await pinContentHeight(page, item.pageEnd?.(page));
              try {
                const clip = desktopChromium && region ? await pixelBounds(region) : undefined;
                await writeFile(path, await stableImage(page, fullPage && !desktopChromium, region, clip));
              } finally {
                if (pinHeight) await page.setViewportSize({ width, height });
              }
              row.actual = path.pathname;
              row.comparison = await compareImages(mockup, path.pathname, diff.pathname);
              row.referenceDigest = reference.digest;
              if (!row.comparison.matches) row.diff = diff.pathname;
            }
            await item.after?.(page, parameters);
          } catch (error) {
            row.error = item.reportPath ? String(error).replaceAll(item.path, item.reportPath) : String(error);
            console.error(slug, item.state, role, width, row.error);
          }
        }
      } finally {
        await Promise.all([...pages.values()].map((page) => page.context().close()));
      }
    }
  } finally {
    await browser.close();
    await writeFile(new URL('results.json', output), JSON.stringify(rows, null, 2) + '\n');
  }
  const failed = rows.filter((row) => row.error).length;
  if (failed) throw new Error(`${failed} ${slug} interactions failed.`);
  return rows;
}

import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { stableImage } from './scenarios/screen.mts';

const folder = process.env.TEAMSEED_AMENDMENT_MOCKUPS;

export async function captureAmendment(page: Page, state: string) {
  if (!folder) return;
  await mkdir(folder, { recursive: true });
  const original = page.viewportSize();
  try {
    for (const [profile, viewport] of [
      ['desktop', { width: 1440, height: 868 }],
      ['mobile', { width: 390, height: 854 }],
    ] as const) {
      await page.setViewportSize(viewport);
      await page.evaluate(async () => {
        await document.fonts.ready;
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        window.scrollTo(0, 0);
      });
      await page.mouse.move(0, 0);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
        .toBeLessThanOrEqual(0);
      await writeFile(join(folder, `${state}-${profile}.png`), await stableImage(page, true, undefined, undefined));
    }
  } finally {
    if (original) await page.setViewportSize(original);
  }
}

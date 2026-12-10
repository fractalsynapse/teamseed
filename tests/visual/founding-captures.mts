import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { expect } from '@playwright/test';
import { isFoundingReference, readCatalog } from './catalog.mts';
import { compareImages } from './images.mts';
import { evaluatePage } from './report.mts';
import { visualEnvironment } from './session.mts';

const pageIds = ['founding-setup', 'provider-required-action', 'proposal-review'];
const visibleState = file => basename(file, '.png').replace(/-mobile$/, '');

export async function foundingCaptures(id) {
  if (!process.env.TEAMSEED_FOUNDING_VISUAL) return { capture: async () => {}, finish: async () => {} };
  if (!pageIds.includes(id)) throw new Error(`Unknown founding acceptance page: ${id}`);
  const catalog = await readCatalog();
  const page = catalog.find(entry => entry.id === id);
  const expected = { ...page, screens: page.screens.filter(isFoundingReference) };
  const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
  const root = join(visualEnvironment().root, 'founding', id);
  await mkdir(root, { recursive: true });
  const rows = [];
  return {
    async capture(browserPage, state, role, interaction, { path = '/setup' } = {}) {
      const screens = expected.screens.filter(({ file }) => visibleState(file) === state);
      if (screens.length !== 2) throw new Error(`Add both indexed references for ${id}, ${state}.`);
      const viewport = browserPage.viewportSize();
      try {
        for (const screen of screens) {
          const provider = id === 'provider-required-action';
          const width = screen.viewport === 'Mobile' ? 390 : provider ? 1280 : 1440;
          const viewport = { width, height: provider ? 750 : screen.viewport === 'Mobile' ? 854 : 868 };
          await browserPage.setViewportSize(viewport);
          await browserPage.evaluate(() => document.fonts.ready);
          await expect.poll(() => browserPage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
            .toBeLessThanOrEqual(0);
          const actual = join(root, `${state}-${width}.png`);
          const diff = join(root, `${state}-${width}-diff.png`);
          await browserPage.screenshot({ path: actual, animations: 'disabled', caret: 'hide', fullPage: true, scale: 'css' });
          const comparison = await compareImages(screen.file, actual, diff);
          rows.push({ state, mockup: screen.file, referenceDigest: screen.digest, viewport,
            role, fixture: 'riverbend-founding', path, interaction, actual, comparison, ...(!comparison.matches && { diff }) });
        }
      } finally {
        await browserPage.setViewportSize(viewport);
      }
    },
    async finish(interactionsPassed) {
      const result = evaluatePage(expected, rows, interactionsPassed, exceptions);
      await writeFile(join(root, 'report.json'), JSON.stringify({ ...result, rows }, null, 2) + '\n');
      if (process.env.TEAMSEED_FOUNDING_VISUAL === 'gate') {
        expect(result.closes, `Every indexed Phase 3 reference must close for ${id}. See ${root}/report.json`).toBe(true);
      }
    },
  };
}

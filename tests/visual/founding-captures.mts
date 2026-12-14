import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { expect } from '@playwright/test';
import { isChamberAdmissionReference, isFoundingReceiptReference, isFoundingRedesignReference, isFoundingReference, isFoundingLongDraftReference, isFoundingHandoffReference, readCatalog } from './catalog.mts';
import { compareImages } from './images.mts';
import { evaluatePage } from './report.mts';
import { visualEnvironment } from './session.mts';

const pageIds = ['founding-setup', 'provider-required-action', 'proposal-review'];
const visibleState = file => basename(file, '.png').replace(/-(?:desktop|mobile)$/, '');

export async function foundingCaptures(id, family = 'phase-3', states?: readonly string[]) {
  const choices = {
    'phase-3': [process.env.TEAMSEED_FOUNDING_VISUAL, isFoundingReference, 'riverbend-founding'],
    admissions: [process.env.TEAMSEED_FOUNDING_ADMISSIONS, isChamberAdmissionReference, 'riverbend-chamber-admissions'],
    'long-drafts': [process.env.TEAMSEED_FOUNDING_DRAFT_VISUAL, isFoundingLongDraftReference, 'fractal-synapse-founding-long-drafts'],
    'agent-handoff': [process.env.TEAMSEED_FOUNDING_HANDOFF_VISUAL, isFoundingHandoffReference, 'riverbend-founding-handoff'],
    receipt: [process.env.TEAMSEED_FOUNDING_RECEIPT_VISUAL, isFoundingReceiptReference, 'fractal-synapse-founding-receipt'],
    redesign: [process.env.TEAMSEED_FOUNDING_REDESIGN_VISUAL, isFoundingRedesignReference, 'fractal-synapse-founding-redesign'],
  };
  const [mode, filter, fixture] = choices[family];
  if (!mode) return { capture: async () => {}, finish: async () => {} };
  if (!pageIds.includes(id)) throw new Error(`Unknown founding acceptance page: ${id}`);
  const catalog = await readCatalog();
  const page = catalog.find(entry => entry.id === id);
  const expected = { ...page, screens: page.screens.filter(screen => filter(screen) && (!states || states.includes(visibleState(screen.file)))) };
  const exceptions = JSON.parse(await readFile('tests/visual/exceptions.json', 'utf8'));
  const root = join(visualEnvironment().root, family === 'receipt' ? 'founding-receipt' : family === 'redesign' ? 'founding-redesign' : 'founding', id);
  await mkdir(root, { recursive: true });
  const rows = [];
  return {
    async capture(browserPage, state, role, interaction, { path = '/setup', prepare }: {
      path?: string; prepare?: (viewport: { width: number; height: number }, previous: boolean) => Promise<void>;
    } = {}) {
      const screens = expected.screens.filter(({ file }) => visibleState(file) === state);
      if (screens.length !== 2) throw new Error(`Add both indexed references for ${id}, ${state}.`);
      const viewport = browserPage.viewportSize();
      try {
        for (const [index, screen] of screens.entries()) {
          const provider = id === 'provider-required-action';
          const width = screen.viewport === 'Mobile' ? 390 : provider ? 1280 : 1440;
          const viewport = { width, height: provider ? 750 : screen.viewport === 'Mobile' ? 854 : 868 };
          await browserPage.setViewportSize(viewport);
          if (prepare) await prepare(viewport, index > 0);
          if (family !== 'phase-3') await browserPage.evaluate(() => window.scrollTo(0, 0));
          await browserPage.evaluate(() => document.fonts.ready);
          await expect.poll(() => browserPage.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
            .toBeLessThanOrEqual(0);
          const actual = join(root, `${state}-${width}.png`);
          const diff = join(root, `${state}-${width}-diff.png`);
          await browserPage.screenshot({ path: actual, animations: 'disabled', caret: 'hide', fullPage: true, scale: 'css' });
          const comparison = await compareImages(screen.file, actual, diff);
          rows.push({ state, mockup: screen.file, referenceDigest: screen.digest, viewport,
            role, fixture, path, interaction, actual, comparison, ...(!comparison.matches && { diff }) });
        }
      } finally {
        await browserPage.setViewportSize(viewport);
      }
    },
    async finish(interactionsPassed) {
      const result = evaluatePage(expected, rows, interactionsPassed, exceptions);
      await writeFile(join(root, 'report.json'), JSON.stringify({ ...result, rows }, null, 2) + '\n');
      if (mode === 'gate') {
        expect(result.closes, `Every indexed founding reference must close for ${id}. See ${root}/report.json`).toBe(true);
      }
    },
  };
}

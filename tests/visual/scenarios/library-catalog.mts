import { expect } from '@playwright/test';
import { verify } from './screen.mts';
import { openPublicExport } from './public-export-controls.mts';

const layout = { path: '/record', warmDesktop: true, warmPath: '/', pageEnd: (page) => page.getByRole('contentinfo') };
const deployment = 'Guide teams through self-hosted deployment';
const objective = 'individual-ownership';
const goal = 'catalog-goal-01';
const goalTitle = 'Help teams run software on their own infrastructure';
const filteredPath = '/record?' + new URLSearchParams({ type: 'strategy', objectiveSlug: objective, goalSlug: goal });
const list = (page, name) => page.getByRole('region', { name, exact: true });
const filter = (page, name) => page.getByRole('combobox', { name, exact: true });

await verify({ slug: 'public-record', variant: 'published-library', desktopChromium: true, cases: [{
  ...layout,
  state: 'default',
  mockup: { 1440: 'docs/mockups/record/index.png', 390: 'docs/mockups/record/mobile.png' },
  async check(page, { width }) {
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { name: 'Governance documents', level: 1 })).toBeVisible();
    await expect(main.getByRole('heading', { level: 2 })).toHaveText(['Bylaws', 'Purpose and objectives', 'Goals', 'Strategies']);
    await expect(main.getByRole('search', { name: 'Governance library' })).toBeVisible();
    await expect(list(page, 'Bylaws').getByRole('article')).toHaveCount(1);
    await expect(list(page, 'Purpose and objectives').getByRole('article')).toHaveCount(4);
    await expect(list(page, 'Goals').getByRole('article')).toHaveCount(8);
    await expect(list(page, 'Strategies').getByRole('article')).toHaveCount(12);
    await expect(main.getByText('Sample publications for review')).toHaveCount(0);
    const objectives=list(page, 'Purpose and objectives');
    await expect(objectives.getByRole('heading', { level: 3 })).toHaveText([
      'Why we exist', 'Individual ownership', 'Environment and communities', 'Accessible AI',
    ]);
    await expect(objectives.getByRole('link', { name: 'Read edition 1 of Individual ownership' })).toHaveAttribute('href',
      '/record/individual-ownership/versions/ver_individual_ownership_1');
    await expect(list(page, 'Goals').getByRole('heading', {name:goalTitle})).toBeVisible();
    await expect(main.getByRole('button', { name: 'Export knowledge' })).toHaveCSS('min-height', '48px');

    const card = list(page, 'Strategies').getByRole('article').first();
    await expect(card.getByRole('link', { name: deployment, exact: true })).toHaveAttribute('href', '/record/catalog-strategy-01');
    await expect(card.getByRole('link', { name: `Read edition 1 of ${deployment}` })).toHaveAttribute('href',
      '/record/catalog-strategy-01/versions/ver_visual_library_catalog_strategy_01_1');
    await expect(card.getByRole('link', { name: goalTitle })).toHaveAttribute('href', `/record/${goal}`);

    const positions = await list(page, 'Strategies').getByRole('article').evaluateAll((cards) =>
      cards.slice(0, 5).map((card) => ({ x: card.offsetLeft, y: card.offsetTop })));
    expect(new Set(positions.map(({ x }) => x)).size).toBe(width === 390 ? 1 : 4);
    expect(positions[4].y).toBeGreaterThan(positions[0].y);
  },
  async after(page) {
    const picker = await openPublicExport(page);
    await expect(page).toHaveURL((url) => url.pathname === '/record' && url.searchParams.get('export') === 'choose');
    await expect(picker.getByRole('button', { name: 'Preview XML export' })).toBeEnabled();
    await picker.getByRole('link', { name: 'Cancel', exact: true }).click();
    await expect(page).toHaveURL(/\/record$/);
    await expect(picker).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Export knowledge', exact: true })).toBeVisible();
  },
}, {
  ...layout,
  path: filteredPath,
  state: 'filtered-strategies',
  mockup: { 1440: 'docs/mockups/record/filtered-strategies.png', 390: 'docs/mockups/record/filtered-strategies-mobile.png' },
  async check(page) {
    await expect(filter(page, 'Shelf')).toHaveValue('strategy');
    await expect(filter(page, 'Objective')).toHaveValue(objective);
    await expect(filter(page, 'Goal')).toHaveValue(goal);
    await expect(filter(page, 'Goal').locator('option:checked')).toHaveText(goalTitle);
    await expect(page.getByText(`2 strategies for ${goalTitle}`)).toHaveCSS('font-size', '13px');
    const cards = list(page, 'Strategies').getByRole('article');
    await expect(cards.getByRole('heading', { level: 3 })).toHaveText([deployment, 'Offer assisted setup for pilot teams']);
    for (const card of await cards.all()) {
      await expect(card.getByRole('link', { name: goalTitle })).toHaveAttribute('href', `/record/${goal}`);
    }
  },
  async after(page) {
    const filtered = page.url();
    const picker = await openPublicExport(page);
    await expect(picker.getByRole('button', { name: 'Preview XML export' })).toBeEnabled();
    await page.keyboard.press('Escape');
    await expect(picker).not.toBeVisible();
    await expect(page.getByRole('button', { name: 'Export knowledge', exact: true })).toBeFocused();
    await expect(page).toHaveURL(filtered);
    await page.getByRole('link', { name: deployment, exact: true }).click();
    await expect(page).toHaveURL(/\/record\/catalog-strategy-01$/);
    await page.goBack();
    await expect(page).toHaveURL(filtered);
    await expect(filter(page, 'Shelf')).toHaveValue('strategy');
    await expect(filter(page, 'Objective')).toHaveValue(objective);
    await expect(filter(page, 'Goal')).toHaveValue(goal);
    await page.getByRole('link', { name: 'Clear filters' }).click();
    await expect(page).toHaveURL(/\/record$/);
    await filter(page, 'Shelf').selectOption('strategy');
    await filter(page, 'Objective').selectOption(objective);
    await expect(filter(page, 'Goal').locator('option[value="catalog-goal-04"]')).toBeDisabled();
    await filter(page, 'Goal').selectOption(goal);
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL((url) => url.pathname === '/record' && url.searchParams.get('type') === 'strategy'
      && url.searchParams.get('objectiveSlug') === objective && url.searchParams.get('goalSlug') === goal);
  },
}] });

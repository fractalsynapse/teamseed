import { expect } from '@playwright/test';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mjs';
import { observationPath } from '../../../packages/contracts/src/observation-links.ts';
import { sql } from '../db.mjs';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mjs';
import { progressOverviewTime, progressProfiles, stageMeasuresList } from './progress-reporting-fixture.mjs';

const path = '/work/progress/measures';
const folder = 'docs/mockups/work/progress/measures';
const mock = (desktop, mobile = desktop + '-mobile') => ({ 1440: `${folder}/${desktop}.png`, 390: `${folder}/${mobile}.png` });
const list = page => page.getByRole('region', { name: 'Strategy measures' });
const pager = page => page.getByRole('navigation', { name: 'Measures pages' });
const picker = page => page.getByRole('button', { name: /^Strategy:/ });
const image = { viewportCapture: true, prepareImage: paintWorkspaceAtReferenceWidths };

async function selectStrategy(page, title, id) {
  await picker(page).click();
  await page.getByRole('searchbox', { name: 'Search strategy options' }).fill(title);
  await page.getByRole('button', { name: title, exact: true }).click();
  await expect(page).toHaveURL(path + '?strategyId=' + id);
  await expect(picker(page)).toHaveAccessibleName('Strategy: ' + title);
}

function measureRow(page, name) {
  return list(page).getByRole('listitem').filter({ has: page.getByRole('link', { name, exact: true }) });
}

await withProfileNames({
  ...progressProfiles, 'supplier-delegate': { displayName: 'Avery Chen', teamIds: [] },
}, async () => {
  const { strategyId, empty, observation, acknowledgement, deployment } = await stageMeasuresList();
  const observations = [
    { title: 'Application review time', value: '11 business days · Dec 28', target: '≤ 10 business days', status: 'Above target', record: observation },
    { title: 'Application acknowledgement time', value: '1 business day · Dec 28', target: '≤ 2 business days', status: 'Within target', record: acknowledgement },
    { title: 'Verified self-hosted deployments', value: '82% · Dec 28', target: '≥ 80%', status: 'Within target', record: deployment },
  ];
  const titles = ['Application review time', 'Application acknowledgement time', 'Supplier feedback response rate'];
  async function checkRows(page, filtered) {
    await expect(list(page).getByRole('heading', { level: 3 })).toHaveText(filtered ? titles : [...titles, 'Verified self-hosted deployments']);
    for (const item of filtered ? observations.slice(0, 2) : observations) {
      const row = measureRow(page, item.title);
      await expect(row.getByText(item.target, { exact: true })).toBeVisible();
      await expect(row.getByText(item.status, { exact: true })).toBeVisible();
      await expect(row.getByRole('link', { name: item.value })).toHaveAttribute('href', observationPath(item.record.measureId, item.record.id));
    }
    const pending = measureRow(page, 'Supplier feedback response rate');
    await expect(pending).toContainText('First report pending');
    await expect(pending).toContainText('Target pending');
    await expect(pending).toContainText('Awaiting target');
  }
  await withReferenceTime(progressOverviewTime, () => verify({
    slug: 'measures', variant: 'catalog', desktopChromium: true, partialRaster: false, desktop: [1440, 1050], mobileHeight: 1300,
    cases: [
      { state: 'default', role: 'employee', path, mockup: mock('index', 'mobile'), ...image, async check(page) {
        await expect(picker(page)).toHaveAccessibleName('Strategy: All strategies');
        await checkRows(page, false);
      }, async after(page) {
        await measureRow(page, observations[0].title).getByRole('link', { name: observations[0].value }).click();
        await expect(page).toHaveURL(observationPath(observation.measureId, observation.id));
        await expect(page.getByRole('heading', { name: observations[0].title, exact: true, level: 1 })).toBeVisible();
      }},
      { state: 'supplier-onboarding', role: 'supplier', path, mockup: mock('supplier-onboarding'), ...image, async check(page) {
        await selectStrategy(page, 'Supplier onboarding', strategyId);
        await checkRows(page, true);
        await expect(page.getByRole('link', { name: 'Clear filter' })).toHaveAttribute('href', path);
      }, async after(page) {
        await page.getByRole('link', { name: 'Clear filter' }).click();
        await expect(page).toHaveURL(path);
        await expect(picker(page)).toHaveAccessibleName('Strategy: All strategies');
      }},
      { state: 'no-measures', role: 'employee', path, async check(page) {
        await selectStrategy(page, empty.title, empty.id);
        await expect(list(page)).toContainText('No measures in this view.');
        const exact = await page.goto(path + '?strategyId=' + empty.id);
        expect(exact?.status()).toBe(200);
        await expect(picker(page)).toHaveAccessibleName('Strategy: ' + empty.title);
      }},
      { state: 'reset-cursor', role: 'employee', path, async check(page) {
        sql(`INSERT INTO strategy_measures (id,document_id,title,unit)
          SELECT 'visual_measure_archive_'||n, '${strategyId}', 'Archived test measure '||n, 'business days'
          FROM generate_series(1, 31) n;`);
        try {
          await page.reload();
          await pager(page).getByRole('link', { name: 'Next page' }).click();
          await expect(page).toHaveURL(/\?cursor=/);
          await selectStrategy(page, 'Supplier onboarding', strategyId);
          await pager(page).getByRole('link', { name: 'Next page' }).click();
          await expect(pager(page).getByText('Page 2')).toBeVisible();
          await page.getByRole('link', { name: 'Clear filter' }).click();
          await expect(page).toHaveURL(path);
        } finally {
          sql("DELETE FROM strategy_measures WHERE starts_with(id, 'visual_measure_archive_');");
        }
      }},
      { state: 'unknown-strategy', role: 'employee', path: path + '?strategyId=missing_strategy_fixture', status: 404, async check(page) {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      }},
      { state: 'unauthorized', role: 'applicant', path, status: 404, async check(page) {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      }},
    ],
  }));
});

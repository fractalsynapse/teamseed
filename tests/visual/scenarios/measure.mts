import { expect } from '@playwright/test';
import { observationCitation, observationPath } from '../../../packages/contracts/src/observation-links.ts';
import { paintWorkspaceAtReferenceWidths, verify, verifyCopiedCitation } from './screen.mts';
import { sql } from '../db.mts';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mts';
import {
  evidenceTitle, feedbackMethod, measureReferenceTime, reviewMethod, stageMeasureDetail, stageObservationArchive,
} from './measure-detail-fixture.mts';

const base = '/work/progress/measures/';
const folder = 'docs/mockups/work/progress/measures/';
const refs = (id, wide, compact = wide + '-mobile') => ({ 1440: folder + id + '/' + wide + '.png', 390: folder + id + '/' + compact + '.png' });
const performance = page => page.getByRole('region', { name: 'Current performance' });
const history = page => page.getByRole('region', { name: 'Observation history' });
const image = { viewportCapture: true, prepareImage: paintWorkspaceAtReferenceWidths };

await withProfileNames({ 'employee-author': 'Avery Chen', 'supplier-delegate': 'Avery Chen' }, async () => {
  const { measureId, pending, latest, late, evidence, version, baseVersionId } = await stageMeasureDetail();
  const path = base + measureId;
  const version3 = version.path.slice(0, version.path.lastIndexOf('/') + 1) + baseVersionId;
  const evidencePath = '/work/knowledge/' + evidence.id + '/versions/' + evidence.versionId;
  const citePath = observationPath(measureId, late.id);
  const citation = observationCitation(measureId, late.id);
  async function checkPeriod(page) {
    await expect(page.getByRole('navigation', { name: 'Progress pages' }).getByRole('link', { name: 'Projects' }))
      .toHaveAttribute('href', '/work/progress/projects');
    await expect(performance(page)).toContainText('≤ 10 business days');
    await expect(performance(page)).toContainText('11 business days · Dec 28');
    await expect(performance(page)).toContainText('Dec 29, 2026 · 8:05 a.m. ET · API');
    await expect(performance(page).getByRole('link', { name: 'Read exact strategy' })).toHaveAttribute('href', version.path);
    await expect(page.getByRole('region', { name: 'How it’s measured' })).toContainText(reviewMethod);
    const chart = page.getByRole('region', { name: 'Review times and targets' });
    await expect(chart.getByRole('img')).toHaveAccessibleName(/Latest result 11 business days/);
    await expect(chart.locator('.measure-dot')).toHaveCount(7);
    await expect(chart).toContainText('Target moved from 15 to 10 business days.');
    await expect(history(page).getByRole('listitem').filter({ has: page.getByText('Target at observation', { exact: true }) })).toHaveCount(7);
  }
  const exactObservation = page => page.getByRole('article', { name: 'Cited observation' });
  const lateRow = page => history(page).getByRole('listitem').filter({ has: page.getByText('Dec 11, 2026', { exact: true }) }).first();
  await withReferenceTime(measureReferenceTime, () => verify({
    slug: 'measure', variant: 'catalog', desktopChromium: true, partialRaster: false, desktop: [1440, 2800], mobileHeight: 3400,
    cases: [
      { state: 'feedback-pending', role: 'supplier', path: pending.path,
        mockup: refs('measure_supplier_feedback_response','index','mobile'), ...image, async check(page) {
          const registered = page.getByRole('region', { name: 'Measure registered' });
          await expect(registered).toContainText('Awaiting target');
          await expect(registered).toContainText('First report pending');
          await expect(registered).toContainText('Operations reporting · API');
          await expect(registered.getByRole('link', { name: 'Supplier onboarding v4' })).toHaveAttribute('href', version.path);
          await expect(page.getByRole('region', { name: 'How it’s measured' })).toContainText(feedbackMethod);
        }},
      { state: 'default', role: 'employee', path, mockup: refs('measure_supplier_review_duration','index','mobile'), ...image, check: checkPeriod },
      { state: 'agent-observation', role: 'employee', path: citePath,
        mockup: refs('measure_supplier_review_duration','agent-observation'), ...image, async check(page) {
          const article = exactObservation(page);
          await expect(article).toBeFocused();
          await expect(article).toContainText('Observation received via MCP');
          await expect(article).toContainText('≤ 15 business days');
          await expect(article).toContainText('Within target');
          await expect(article).toContainText(late.actorId);
          await expect(article.getByRole('link', { name: 'Exact strategy edition' })).toHaveAttribute('href', version3);
          await expect(article.getByRole('link', { name: evidenceTitle })).toHaveAttribute('href', evidencePath);
          await checkPeriod(page);
        }, async after(page) {
          const article = exactObservation(page);
          await verifyCopiedCitation(page, article, citation);
          await article.getByRole('link', { name: 'Use in revision' }).click();
          await expect(page.getByRole('textbox', { name: 'Why are you proposing this?' })).toHaveValue('Evidence from Application review time: ' + citation);
        }},
      { state: 'late-observation', role: 'supplier', path, mockup: refs('measure_supplier_review_duration','late-observation'), ...image, async check(page) {
        await checkPeriod(page);
        const row = lateRow(page);
        await row.getByText('Source details', { exact: true }).click();
        await expect(row).toContainText('≤ 15 business days');
        await expect(row.locator('details').getByText('MCP', { exact: true })).toBeVisible();
        await expect(row.getByRole('link', { name: 'Open exact observation' })).toHaveAttribute('href', citePath);
        await expect(row.getByRole('link', { name: 'Use in revision' })).toHaveCount(0);
      }, async after(page) {
        await lateRow(page).getByRole('link', { name: 'Open exact observation' }).click();
        await expect(exactObservation(page)).toBeFocused();
      }},
      { state: 'cited-outside-first-page', role: 'employee', path: citePath, async check(page) {
        stageObservationArchive(latest);
        try {
          await page.reload();
          await expect(history(page).getByText('Dec 11, 2026', { exact: true })).toHaveCount(0);
          await expect(exactObservation(page)).toBeFocused();
          await expect(exactObservation(page)).toContainText('≤ 15 business days');
        } finally {
          sql("DELETE FROM strategy_observations WHERE starts_with(id, 'visual_observation_archive_');");
        }
      }},
      { state: 'different-measure', role: 'supplier', path: pending.path + '?observationId=' + late.id, status: 404, async check(page) {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      }},
      { state: 'unauthorized', role: 'applicant', path, status: 404, async check(page) {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      }},
    ],
  }));
});

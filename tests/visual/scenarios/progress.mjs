import { expect } from '@playwright/test';
import { paintWorkspaceAtReferenceWidths, verify } from './screen.mjs';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mjs';
import { progressOverviewTime, progressProfiles, stageProgressOverview } from './progress-reporting-fixture.mjs';
import { observationPath } from '../../../packages/contracts/src/observation-links.ts';

const path = '/work/progress';
const updates = page => page.getByRole('region', { name: 'Latest updates' });
const measures = page => page.getByRole('region', { name: 'Measures to review' });

await withProfileNames(progressProfiles, async () => {
  const { update, goalReport, measureId, observation, strategyVersion } = await stageProgressOverview();
  const latestPath = observationPath(measureId, observation.id);
  const exactGoal = '/work/knowledge/' + goalReport.documentId + '/versions/' + goalReport.versionId;
  const check = async page => {
    const reports = updates(page);
    await expect(reports.getByRole('listitem')).toHaveCount(2);
    await expect(reports.getByRole('link', { name: update.title })).toHaveAttribute('href', update.path);
    await expect(reports.getByRole('link', { name: goalReport.title })).toHaveAttribute('href', goalReport.path);
    await expect(reports.getByRole('link', { name: 'Supplier onboarding v4' })).toHaveAttribute('href', strategyVersion.path);
    await expect(reports.getByRole('link', { name: 'Improve supplier participation v1' })).toHaveAttribute('href', exactGoal);
    await expect(reports).toContainText('Operations reporting via API');
    await expect(reports).toContainText('Governance reporting agent via MCP');
    const review = measures(page);
    await expect(review.getByRole('listitem')).toHaveCount(2);
    await expect(review.getByRole('link', { name: '11 business days · Dec 28' })).toHaveAttribute('href', latestPath);
    await expect(review.getByText('≤ 10 business days', { exact: true })).toBeVisible();
    await expect(review.getByText('Above target', { exact: true })).toBeVisible();
    await expect(review.getByText('Awaiting target', { exact: true })).toBeVisible();
    await expect(review.getByRole('link', { name: 'Browse measures' })).toHaveAttribute('href', path + '/measures');
  };
  await withReferenceTime(progressOverviewTime, () => verify({
    slug: 'progress', variant: 'catalog', desktopChromium: true, partialRaster: false, desktop: [1440, 1030], mobileHeight: 1270,
    cases: [
      { state: 'default', role: 'employee', path, check, viewportCapture: true, prepareImage: paintWorkspaceAtReferenceWidths,
        mockup: { 1440: 'docs/mockups/work/progress/index.png', 390: 'docs/mockups/work/progress/mobile.png' },
        async after(page) {
          await updates(page).getByRole('link', { name: goalReport.title }).click();
          await expect(page.getByRole('article', { name: 'Cited update' })).toContainText(goalReport.note);
          await page.goBack();
          await measures(page).getByRole('link', { name: '11 business days · Dec 28' }).click();
          await expect(page).toHaveURL(latestPath);
          await expect(page.getByRole('heading', { name: 'Application review time', exact: true, level: 1 })).toBeVisible();
        },
      },
      { state: 'supplier', role: 'supplier', path, check },
      { state: 'unauthorized', role: 'applicant', path, status: 404, async check(page) {
        await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
      }},
    ],
  }));
});

import { chromium, expect } from '@playwright/test';
import { sandboxMcpClient, sandboxToken } from '../../acceptance/live-clients.ts';
import { observationPath } from '../../../packages/contracts/src/observation-links.ts';
import { sql } from '../db.mjs';
import { showThreeUnread } from '../notice-count-fixture.mjs';
import { withProfileNames } from '../profile-names.ts';
import { withReferenceTime } from '../reference-time.mjs';
import { adoptedStrategy } from './document-adoption-fixture.mjs';
import { session } from './governance-fixture.mjs';
import { decemberOnboardingObservations, progressOverviewTime, progressProfiles, sandboxApi } from './progress-reporting-fixture.mjs';
import { paintWorkspaceAtReferenceWidths, verify, verifyCopiedCitation } from './screen.mjs';

const folder = 'docs/mockups/work/knowledge/doc_supplier_onboarding/progress';
const commitments = page => page.getByRole('region', { name: 'Commitments in force' });
const measures = page => page.getByRole('region', { name: 'Measures for this strategy' });
const updates = page => page.getByRole('region', { name: 'Strategy updates' });

async function stageStrategy() {
  const api = await sandboxApi();
  const browser = await chromium.launch();
  try {
    const author = await session(browser, 'employee');
    const operator = await session(browser, 'operator');
    const copy = await adoptedStrategy(browser, author, operator, '2026-12-18T17:00:00.000Z');
    const document = await operator.write('createDocument', { type: 'report', title: 'December review report' }, {}, 201);
    const evidenceEdition = await operator.write('createDocumentVersion', {
      title: document.title, baseVersionId: null, summary: 'Evidence for the December supplier onboarding update.',
      bodyMarkdown: '## December reviews\n\nTwo of the first three application reviews exceeded the target.', links: [],
    }, { documentId: document.id }, 201);
    sql(`UPDATE governance_editions SET participant_visible=true WHERE id='${evidenceEdition.id}';`);
    const measureId = copy.documentId + '_measure_supplier_review_duration';
    for (const [instant, value] of [['2026-12-21T17:00:00.000Z', '12'], ['2026-12-23T17:00:00.000Z', '9']]) {
      await withReferenceTime(instant, () => api.post('/api/v1/measures/' + measureId + '/observations', { observedAt: instant, value, evidence: [] }));
    }
    const { observation, acknowledgement } = await decemberOnboardingObservations(api, copy);
    const measureEvidence = { type: 'measure', id: measureId };
    const reportEvidence = { type: 'document', id: document.id, versionId: evidenceEdition.id };
    const write = (at, title, note, evidence) => withReferenceTime(at, () => operator.write('recordProgressUpdate', {
      versionId: copy.version.id, title, note, evidence,
    }, { documentId: copy.documentId }, 201));
    const previous = await write('2026-12-23T21:30:00Z', 'First reviews under v4',
      'The first two completed reviews under v4 took 12 and 9 business days.', [measureEvidence]);
    const latest = await write('2026-12-29T13:15:00Z', 'December onboarding results',
      'The latest completed review took 11 business days. Two of the three completed reviews since v4 took effect exceeded the 10-day target.',
      [measureEvidence, reportEvidence]);
    for (const report of [latest, previous]) {
      expect(report).toMatchObject({ editionNumber: 4, recordedVia: 'api', actorLabel: 'Operations reporting' });
    }
    for (const person of ['employee-author', 'supplier-delegate']) {
      showThreeUnread(person, 'doc_cooperative_voting_policy', 'ver_cooperative_voting_policy_1');
    }
    return { ...copy, measureId, observation, acknowledgement, evidenceEdition, latest, previous };
  } finally {
    await browser.close();
  }
}

await withProfileNames(progressProfiles, async () => {
  const data = await stageStrategy();
  const { documentId, version, decision, measureId, observation, acknowledgement, evidenceEdition, latest, previous } = data;
  const path = '/work/knowledge/' + documentId + '/progress';
  const observationHref = observationPath(measureId, observation.id);
  await withReferenceTime(progressOverviewTime, async () => {
    const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
    try {
      await client.connect(transport);
      const result = await client.callTool({ name: 'teamseed_get_progress', arguments: { strategyId: documentId } });
      expect(result.isError, JSON.stringify(result.structuredContent)).not.toBe(true);
      expect(result.structuredContent.result.items).toContainEqual(expect.objectContaining({
        id: measureId, target: '10', comparisonStatus: 'above_target', latestObservation: expect.objectContaining({ id: observation.id }),
      }));
      const exact = await client.readResource({ uri: latest.citationUri });
      expect(JSON.stringify(exact.contents)).toContain(latest.id);
    } finally {
      await client.close();
    }
    await verify({
      slug: 'strategy-progress', variant: 'catalog', desktopChromium: true, partialRaster: false,
      desktop: [1440, 1500], mobileHeight: 2300, cases: [
        { state: 'default', role: 'employee', path, mockup: { 1440: folder + '/index.png', 390: folder + '/mobile.png' },
          viewportCapture: true, prepareImage: paintWorkspaceAtReferenceWidths, async check(page) {
            await expect(page.getByRole('navigation', { name: 'Strategy sections' }).getByRole('link', { name: 'Document' })).toHaveAttribute('href', version.path);
            await expect(commitments(page)).toContainText('Version 4 · Effective Dec 18, 2026');
            await expect(commitments(page)).toContainText('Application review time · ≤ 10 business days');
            await expect(commitments(page)).toContainText('Application acknowledgement time · ≤ 2 business days');
            await expect(commitments(page).getByRole('link', { name: 'Read Supplier onboarding v4' })).toHaveAttribute('href', version.path);
            await expect(commitments(page).getByRole('link', { name: 'View adoption decision' })).toHaveAttribute('href', '/work/governance/decisions/' + decision.id);
            await expect(commitments(page).getByRole('link', { name: 'Export this strategy' })).toHaveAttribute('href', '/work/knowledge?export=new&documentId=' + documentId);
            await expect(commitments(page).getByRole('link', { name: 'Improve supplier participation' })).toHaveAttribute('href', '/work/knowledge/doc_improve_supplier_participation');
            await expect(measures(page).getByRole('link', { name: 'Browse in Measures' })).toHaveAttribute('href', '/work/progress/measures?strategyId=' + documentId);
            await expect(measures(page).getByRole('link', { name: '11 business days · Dec 28' })).toHaveAttribute('href', observationHref);
            await expect(measures(page).getByRole('link', { name: '1 business day · Dec 28' })).toHaveAttribute('href', observationPath(acknowledgement.measureId, acknowledgement.id));
            await expect(measures(page)).toContainText('Awaiting target');
            for (const report of [latest, previous]) {
              const item = updates(page).getByRole('article').filter({ has: page.getByRole('heading', { name: report.title }) });
              await expect(item).toContainText('Operations reporting · API');
              await expect(item.getByRole('link', { name: 'Strategy v4' })).toHaveAttribute('href', version.path);
              await expect(item.getByRole('link', { name: 'Open exact update' })).toHaveAttribute('href', report.path);
              await expect(item.getByRole('button', { name: 'Copy citation' })).toBeVisible();
              await expect(item.getByRole('link', { name: 'Application review time' })).toHaveAttribute('href', '/work/progress/measures/' + measureId);
            }
            await expect(updates(page).getByRole('link', { name: 'December review report' })).toHaveAttribute('href', evidenceEdition.path);
          }, async after(page) {
            await updates(page).getByRole('link', { name: 'Open exact update' }).first().click();
            const exact = page.getByRole('article', { name: 'Cited update' });
            await expect(exact).toBeFocused();
            await verifyCopiedCitation(page, exact, latest.citationUri);
            await measures(page).getByRole('link', { name: '11 business days · Dec 28' }).click();
            await expect(page).toHaveURL(observationHref);
          },
        },
        { state: 'exact-report', role: 'supplier', path: previous.path, async check(page) {
          const cited = page.getByRole('article', { name: 'Cited update' });
          await expect(cited).toBeFocused();
          await expect(cited.getByRole('link', { name: 'Strategy v4' })).toHaveAttribute('href', version.path);
          await expect(cited).toContainText(previous.note);
          await expect(cited).toContainText('Operations reporting · API');
        }},
        { state: 'rejected-record-type', role: 'employee', path: '/work/knowledge/doc_improve_supplier_participation/progress', status: 404, async check(page) {
          await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        }},
        { state: 'unauthorized', role: 'applicant', path, status: 404, async check(page) {
          await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
        }},
        { state: 'paged-measures', role: 'employee', width: 390, path, async before() {
          sql(`INSERT INTO strategy_measures (id,document_id,title,unit)
            SELECT 'aaa_visual_strategy_measure_'||n,'${documentId}','Archived comparison '||n,'days' FROM generate_series(1,31) n;`);
        }, async check(page) {
          await expect(commitments(page)).toContainText('Application review time · ≤ 10 business days');
          await expect(measures(page).getByRole('link', { name: 'Application review time' })).toHaveCount(0);
          await measures(page).getByRole('link', { name: 'Next page' }).click();
          await expect(commitments(page)).toContainText('Application review time · ≤ 10 business days');
          await expect(measures(page).getByRole('link', { name: 'Application review time' })).toBeVisible();
        }},
      ],
    });
  });
});

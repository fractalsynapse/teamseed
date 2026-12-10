import { chromium, expect } from '@playwright/test';
import { sandboxMcpClient, sandboxToken } from '../../acceptance/live-clients.ts';
import { sql } from '../db.mts';
import { showThreeUnread } from '../notice-count-fixture.mts';
import { withReferenceTime } from '../reference-time.mts';
import { adoptedStrategy } from './document-adoption-fixture.mts';
import { session } from './governance-fixture.mts';
import { sandboxApi } from './progress-reporting-fixture.mts';

export const measureReferenceTime = '2026-12-29T19:00:00.000Z';
export const evidenceTitle = 'November–December review log';
export const reviewMethod = 'Count business days from receipt of a complete application to the review decision. Shorter reviews meet the target when they finish within the time limit.';
export const feedbackMethod = 'Divide supplier feedback responses by requests for feedback in the same reporting period. Express the result as a percentage.';
const effectiveAt = '2026-12-18T17:00:00.000Z';
const sampleDates = [
  ['2026-11-27', '2026-11-28T17:00:00.000Z', '14'],
  ['2026-12-04', '2026-12-04T18:00:00.000Z', '13'],
  ['2026-12-17', '2026-12-18T16:00:00.000Z', '14'],
  ['2026-12-21', '2026-12-21T18:00:00.000Z', '12'],
  ['2026-12-23', '2026-12-23T18:00:00.000Z', '9'],
  ['2026-12-28', '2026-12-29T13:05:00.000Z', '11'],
];

export async function stageMeasureDetail() {
  const browser = await chromium.launch();
  let copy, pending, evidence;
  try {
    const author = await session(browser, 'employee');
    const operator = await session(browser, 'operator');
    copy = await adoptedStrategy(browser, author, operator, effectiveAt);
    const document = await operator.write('createDocument', { type: 'report', title: evidenceTitle }, {}, 201);
    const edition = await operator.write('createDocumentVersion', {
      title: document.title, baseVersionId: null, summary: 'Evidence for completed application reviews.',
      bodyMarkdown: '## December reviews\n\nThe November and December review log preserves the dates of completed reviews.',
      links: [],
    }, { documentId: document.id }, 201);
    sql(`BEGIN;
      UPDATE governance_editions SET participant_visible=true WHERE id='${edition.id}';
      DELETE FROM strategy_measures WHERE id='${copy.documentId}_measure_supplier_feedback_response';
      UPDATE strategy_measures SET measurement_instructions='${reviewMethod}' WHERE id='${copy.documentId}_measure_supplier_review_duration';
      COMMIT;`);
    pending = await operator.write('createMeasure', {
      title: 'Supplier feedback response rate', unit: '%', reportingSourceLabel: 'Operations reporting', measurementInstructions: feedbackMethod,
    }, { strategyId: copy.documentId }, 201);
    expect(pending).toMatchObject({ target: null, registeredVia: 'api', measurementInstructions: feedbackMethod });
    evidence = { type: 'document', id: document.id, versionId: edition.id };
  } finally {
    await browser.close();
  }
  const api = await sandboxApi();
  const measureId = copy.documentId + '_measure_supplier_review_duration';
  let latest;
  for (const [observedOn, recordedAt, value] of sampleDates) {
    latest = await withReferenceTime(recordedAt, () => api.post('/api/v1/measures/' + measureId + '/observations', {
      value, observedAt: observedOn + 'T17:00:00.000Z', evidence: [],
    }));
  }
  expect(latest).toMatchObject({ strategyVersionId: copy.version.id, targetAtObservation: '10', recordedVia: 'api', targetResultAtObservation: 'above_target' });
  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  let late;
  try {
    await client.connect(transport);
    late = await withReferenceTime('2026-12-21T19:00:00.000Z', async () => {
      const response = await client.callTool({ name: 'teamseed_record_observation', arguments: {
        measureId, value: '11', observedAt: '2026-12-11T17:00:00.000Z', evidence: [evidence], idempotencyKey: crypto.randomUUID(),
      } });
      expect(response.isError, JSON.stringify(response.structuredContent)).not.toBe(true);
      const record = response.structuredContent.result;
      expect(record).toMatchObject({ strategyVersionId: copy.baseVersionId, targetAtObservation: '15', recordedVia: 'mcp',
        targetResultAtObservation: 'within_target', reportingSourceLabelAtObservation: 'Operations reporting' });
      const uri = `teamseed://measures/${measureId}/observations/${record.id}`;
      const result = await client.readResource({ uri });
      expect(JSON.stringify(result.contents)).toContain(record.id);
      return record;
    });
  } finally {
    await client.close();
  }
  for (const person of ['employee-author', 'supplier-delegate']) {
    showThreeUnread(person, 'doc_cooperative_voting_policy', 'ver_cooperative_voting_policy_1');
  }
  return { measureId, pending, latest, late, evidence, version: copy.version, baseVersionId: copy.baseVersionId };
}

export function stageObservationArchive(latest) {
  sql(`INSERT INTO strategy_observations
    (id,measure_id,document_id,strategy_version_id,value,target_at_observation,unit,observed_at,observed_at_utc,recorded_at,
      actor_id,evidence,reporting_source_label_at_observation,target_comparison_at_observation,target_result_at_observation,recorded_via)
    SELECT 'visual_observation_archive_'||n,measure_id,document_id,strategy_version_id,value,target_at_observation,unit,
      observed_at - interval '1 second' * n, to_char((observed_at - interval '1 second' * n) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS'),
      recorded_at,actor_id,evidence,reporting_source_label_at_observation,target_comparison_at_observation,target_result_at_observation,recorded_via
    FROM strategy_observations CROSS JOIN generate_series(1,31) n WHERE id='${latest.id}';`);
}

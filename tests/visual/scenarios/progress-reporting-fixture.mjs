import { chromium, expect } from '@playwright/test';
import { origin, sandboxToken, sandboxMcpClient } from '../../acceptance/live-clients.ts';
import { sql } from '../db.mjs';
import { showThreeUnread } from '../notice-count-fixture.mjs';
import { withReferenceTime } from '../reference-time.mjs';
import { adoptedStrategy } from './document-adoption-fixture.mjs';
import { session } from './governance-fixture.mjs';

const strategy = 'doc_supplier_onboarding';
const goal = 'doc_improve_supplier_participation';
const within = 'aaa_parity_within';
const needsReview = 'bbb_parity_needs_review';
const strategyTitle = 'December onboarding results';
const goalTitle = 'December supplier participation update';
const strategyNote = 'Track the latest review cycle against the strategy in force.';
const goalNote = 'Reviewed the participation goal and shared implementation evidence.';
const observationTime = '2026-12-28T17:00:00.000Z';
const observationRecordedAt = '2026-12-28T18:00:00.000Z';
export const progressOverviewTime = '2026-12-29T19:00:00.000Z';
export const progressProfiles = {
  'employee-author': { displayName: 'Avery Chen', teamIds: [] },
  'supplier-delegate': { teamIds: [] },
  'governance-operator': 'Operations reporting',
  'sandbox-drafter': 'Governance reporting agent',
};

export async function sandboxApi() {
  const headers = { Authorization: 'Bearer ' + await sandboxToken('api') };
  return {
    read: path => fetch(new URL(path, origin), { headers }),
    async post(path, data) {
      const response = await fetch(new URL(path, origin), {
        method: 'POST', headers: { ...headers, 'Idempotency-Key': crypto.randomUUID(), 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      expect(response.status, await response.clone().text()).toBe(201);
      return response.json();
    },
  };
}

async function verifyReviewPagination(api) {
  sql(`INSERT INTO strategy_measures (id,document_id,title,unit) VALUES
      ('${within}','${strategy}','Current successful measure','business days'),
      ('${needsReview}','${strategy}','Awaiting a target','business days');
    UPDATE governance_editions SET content=jsonb_set(content,'{measureTargets}',
      content->'measureTargets' || jsonb_build_array(jsonb_build_object('measureId','${within}','target','15','comparison','at_most')))
    WHERE id='ver_supplier_onboarding_3';`);
  await withReferenceTime('2026-12-04T15:15:00Z', () => api.post('/api/v1/measures/' + within + '/observations',
    { observedAt: '2026-12-04T14:15:00Z', value: '10', evidence: [] }));
  const listing = '/api/v1/measures?strategyId=' + strategy + '&limit=1';
  const unfiltered = await api.read(listing + '&needsReview=false');
  expect(unfiltered.status).toBe(200);
  expect((await unfiltered.json()).items[0]).toMatchObject({ id: within, comparisonStatus: 'within_target' });
  const filtered = await api.read(listing + '&needsReview=true');
  expect(filtered.status).toBe(200);
  const page = await filtered.json();
  expect(page.items).toHaveLength(1);
  expect(page.items[0].id).toBe(needsReview);
  expect(page.nextCursor).toBeTruthy();
  const cursor = '&cursor=' + encodeURIComponent(page.nextCursor);
  expect((await api.read(listing + cursor)).status).toBe(400);
  const next = await api.read(listing + '&needsReview=true' + cursor);
  expect(next.status).toBe(200);
  expect((await next.json()).items[0].id).not.toBe(page.items[0].id);
  sql(`BEGIN;
    DELETE FROM strategy_observations WHERE measure_id='${within}';
    UPDATE governance_editions SET content=jsonb_set(content,'{measureTargets}',(SELECT jsonb_agg(value)
      FROM jsonb_array_elements(content->'measureTargets') WHERE value->>'measureId' <> '${within}')) WHERE id='ver_supplier_onboarding_3';
    DELETE FROM strategy_measures WHERE id IN ('${within}','${needsReview}');
    COMMIT;`);
}

async function recordGoalReport(measureId) {
  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const response = await withReferenceTime('2026-12-29T15:00:00Z', () => client.callTool({
      name: 'teamseed_record_progress_update', arguments: {
        documentId: goal, versionId: 'ver_improve_supplier_participation_1', title: goalTitle, note: goalNote,
        evidence: [{ type: 'measure', id: measureId }], idempotencyKey: crypto.randomUUID(),
      },
    }));
    expect(response.isError, JSON.stringify(response.structuredContent)).not.toBe(true);
    const report = response.structuredContent.result;
    expect(report).toMatchObject({ editionNumber: 1, recordedVia: 'mcp', actorLabel: 'Governance reporting agent' });
    const listing = await client.callTool({ name: 'teamseed_list_progress_updates', arguments: { documentId: goal } });
    expect(listing.isError).not.toBe(true);
    expect(listing.structuredContent.result.items).toContainEqual(expect.objectContaining({ id: report.id, citationUri: report.citationUri }));
    const exact = await client.readResource({ uri: report.citationUri });
    expect(JSON.stringify(exact.contents)).toContain(report.id);
    return report;
  } finally {
    await client.close();
  }
}

export async function decemberOnboardingObservations(api, copy) {
  const measureId = copy.documentId + '_measure_supplier_review_duration';
  return withReferenceTime(observationRecordedAt, async () => {
    const observation = await api.post('/api/v1/measures/' + measureId + '/observations',
      { observedAt: observationTime, value: '11', evidence: [] });
    const acknowledgement = await api.post('/api/v1/measures/' + copy.documentId + '_measure_supplier_acknowledgement_duration/observations',
      { observedAt: observationTime, value: '1', evidence: [] });
    expect(observation).toMatchObject({ recordedVia: 'api', observedAt: observationTime, targetAtObservation: '10',
      strategyVersionId: copy.version.id });
    return { measureId, observation, acknowledgement };
  });
}

export async function stageMeasuresList() {
  const api = await sandboxApi();
  const browser = await chromium.launch();
  let copy;
  let empty;
  try {
    const author = await session(browser, 'employee');
    const operator = await session(browser, 'operator');
    copy = await adoptedStrategy(browser, author, operator);
    empty = await operator.write('createDocument', { type: 'strategy', title: 'Strategy with no measures' }, {}, 201);
  } finally {
    await browser.close();
  }
  const { observation, acknowledgement } = await decemberOnboardingObservations(api, copy);
  const deployment = await withReferenceTime(observationRecordedAt, () => api.post(
    '/api/v1/measures/measure_verified_self_hosted_deployments/observations', { observedAt: observationTime, value: '82', evidence: [] }));
  sql(`UPDATE governance_books SET visibility='team',team_id='team_supplier_operations' WHERE id='${strategy}';`);
  for (const person of ['employee-author', 'supplier-delegate']) {
    showThreeUnread(person, 'doc_cooperative_voting_policy', 'ver_cooperative_voting_policy_1');
  }
  const { client, transport } = sandboxMcpClient(await sandboxToken('mcp'));
  try {
    await client.connect(transport);
    const response = await client.callTool({ name: 'teamseed_list_measure_strategies', arguments: { strategyId: empty.id } });
    expect(response.structuredContent).toMatchObject({ ok: true, result: { items: [{ id: empty.id, title: empty.title }], nextCursor: null } });
  } finally {
    await client.close();
  }
  return { strategyId: copy.documentId, empty, observation, acknowledgement, deployment };
}

export async function stageProgressOverview() {
  const api = await sandboxApi();
  await verifyReviewPagination(api);
  const browser = await chromium.launch();
  let copy;
  let update;
  try {
    const author = await session(browser, 'employee');
    const operator = await session(browser, 'operator');
    copy = await adoptedStrategy(browser, author, operator);
    update = await withReferenceTime('2026-12-29T16:00:00Z', () => operator.write('recordProgressUpdate', {
      versionId: copy.version.id, title: strategyTitle, note: strategyNote, evidence: [],
    }, { documentId: copy.documentId }, 201));
  } finally {
    await browser.close();
  }
  expect(update).toMatchObject({ editionNumber: 4, actorLabel: 'Operations reporting', recordedVia: 'api' });
  const { measureId, observation } = await decemberOnboardingObservations(api, copy);
  const goalReport = await recordGoalReport(measureId);
  // The isolated visual runner restores earlier records when it finishes.
  sql(`BEGIN;
    UPDATE governance_books SET visibility='team',team_id='team_supplier_operations'
      WHERE id IN (SELECT DISTINCT document_id FROM strategy_measures) AND id <> '${copy.documentId}';
    DELETE FROM progress_updates WHERE id NOT IN ('${update.id}', '${goalReport.id}');
    COMMIT;`);
  showThreeUnread('employee-author', 'doc_cooperative_voting_policy', 'ver_cooperative_voting_policy_1');
  return { update, goalReport, measureId, observation, strategyVersion: copy.version };
}

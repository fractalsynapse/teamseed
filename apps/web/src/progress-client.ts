import { fetchOperation } from './api-client.ts';
import { selectedOption } from './named-picker.ts';
import { workspaceEntry } from './workspace-entry.ts';
import type { Measure } from '../../../packages/progress/src/measures.ts';
import type { Observation } from '../../../packages/progress/src/observations.ts';
import type { ProgressUpdate } from '../../../packages/progress/src/updates.ts';

export type ProgressPage<T> = { items: T[]; nextCursor: string | null };

export async function loadStrategyMeasures(request: Request, strategyId: string, fromProgress = false) {
  const items: Measure[] = [];
  const query = new URLSearchParams({ limit: '100', ...(!fromProgress && { strategyId }) });
  for (;;) {
    const response = fromProgress
      ? await fetchOperation(request, 'getStrategyProgress', { strategyId }, query)
      : await fetchOperation(request, 'listMeasures', {}, query);
    if (!response.ok) return { status: response.status, items };
    const page: ProgressPage<Measure> = await response.json();
    items.push(...page.items);
    if (!page.nextCursor) return { status: response.status, items };
    query.set('cursor', page.nextCursor);
  }
}

export async function loadReportEvidenceTitles(request: Request, reports: Awaited<ReturnType<typeof loadProgressReports>>,
  { readMeasures = false } = {}) {
  const evidence = [...(reports.page?.items ?? []), ...(reports.cited ? [reports.cited] : [])].flatMap((report) => report.evidence);
  const versions = new Map(evidence.flatMap(({ type, id, versionId }) => type === 'document' && versionId ? [[versionId, id]] : []));
  const measureIds = new Set(readMeasures ? evidence.filter(({ type }) => type === 'measure').map(({ id }) => id) : []);
  const documentTitles = [...versions].map(async ([versionId, documentId]) => {
    const response = await fetchOperation(request, 'getDocument', { documentId }, new URLSearchParams({ versionId }));
    const detail = response.ok ? await response.json() as { selectedVersion: { title: string } | null } : undefined;
    return [versionId, detail?.selectedVersion?.title] as const;
  });
  const measureTitles = [...measureIds].map(async (measureId) => {
    const response = await fetchOperation(request, 'getMeasure', { measureId });
    const measure: Measure | undefined = response.ok ? await response.json() : undefined;
    return [measureId, measure?.title] as const;
  });
  return Object.fromEntries(await Promise.all([...documentTitles, ...measureTitles]));
}

export async function loadMeasureCollection(request: Request, url: URL, section: 'progress' | 'measures') {
  const entry = await workspaceEntry(request, url);
  if (entry.redirect || !entry.account?.capabilities.includes('progress:read')) return { entry };
  const query = new URLSearchParams();
  for (const key of section === 'measures' ? ['strategyId', 'cursor'] : ['cursor']) {
    const value = url.searchParams.get(key);
    if (value) query.set(key, value);
  }
  const [response, selection] = await Promise.all([
    fetchOperation(request, 'listMeasures', {}, section === 'progress' ? new URLSearchParams({ ...Object.fromEntries(query), needsReview: 'true' }) : query),
    selectedOption(request, 'listMeasureStrategyOptions', 'strategyId', query.get('strategyId')),
  ]);
  const page: ProgressPage<Measure> | undefined = response.ok ? await response.json() : undefined;
  return { entry, page, query, selection };
}

export async function loadExactObservation(request: Request, measureId: string, observationId: string) {
  const response = await fetchOperation(request, 'getObservation', { measureId, observationId });
  return response.ok ? await response.json() as Observation : undefined;
}

export async function loadProgressReports(request: Request, url: URL,
  filter: { documentId?: string; versionId?: string; projectId?: string; limit?: string } = {}) {
  const cursor = url.searchParams.get('updatesCursor');
  const updateId = filter.documentId ? url.searchParams.get('updateId') : null;
  const query = new URLSearchParams({ ...filter, ...(cursor ? { cursor } : {}) });
  const [list, exact] = await Promise.all([
    fetchOperation(request, 'listProgressUpdates', {}, query),
    updateId ? fetchOperation(request, 'getProgressUpdate', { documentId: filter.documentId!, updateId }) : undefined,
  ]);
  const page: ProgressPage<ProgressUpdate> | undefined = list.ok ? await list.json() : undefined;
  const report: ProgressUpdate | undefined = exact?.ok ? await exact.json() : undefined;
  const cited = report && (!filter.versionId || report.versionId === filter.versionId) &&
    (!filter.projectId || report.sourceProject?.projectId === filter.projectId) ? report : undefined;
  return { page, cited, missingCitation: Boolean(updateId && !cited) };
}

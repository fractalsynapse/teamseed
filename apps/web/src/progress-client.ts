import { fetchOperation } from './api-client.ts';
import { workspaceEntry } from './workspace-entry.ts';
import type { Measure } from '../../../packages/progress/src/measures.ts';
import type { Observation } from '../../../packages/progress/src/observations.ts';
import type { ProgressUpdate } from '../../../packages/progress/src/updates.ts';

export type ProgressPage<T> = { items: T[]; nextCursor: string | null };

export async function loadMeasureCollection(request: Request, url: URL) {
  const entry = await workspaceEntry(request, url);
  if (entry.redirect || !entry.account?.capabilities.includes('progress:read')) return { entry };
  const query = new URLSearchParams();
  for (const key of ['strategyId', 'cursor']) {
    const value = url.searchParams.get(key);
    if (value) query.set(key, value);
  }
  const response = await fetchOperation(request, 'listMeasures', {}, query);
  const page: ProgressPage<Measure> | undefined = response.ok ? await response.json() : undefined;
  const strategyId = query.get('strategyId');
  const strategy = strategyId ? await fetchOperation(request, 'getDocument', { documentId: strategyId }) : undefined;
  const title: string | undefined = strategy?.ok ? (await strategy.json()).document.title : undefined;
  return { entry, page, query, title };
}

export async function loadExactObservation(request: Request, measureId: string, observationId: string) {
  const response = await fetchOperation(request, 'getObservation', { measureId, observationId });
  return response.ok ? await response.json() as Observation : undefined;
}

export async function loadProgressReports(request: Request, url: URL, filter: { documentId?: string; versionId?: string } = {}) {
  const cursor = url.searchParams.get('updatesCursor');
  const updateId = filter.documentId ? url.searchParams.get('updateId') : null;
  const query = new URLSearchParams({ ...filter, ...(cursor ? { cursor } : {}) });
  const [list, exact] = await Promise.all([
    fetchOperation(request, 'listProgressUpdates', {}, query),
    updateId ? fetchOperation(request, 'getProgressUpdate', { documentId: filter.documentId!, updateId }) : undefined,
  ]);
  const page: ProgressPage<ProgressUpdate> | undefined = list.ok ? await list.json() : undefined;
  const report: ProgressUpdate | undefined = exact?.ok ? await exact.json() : undefined;
  const cited = report && (!filter.versionId || report.versionId === filter.versionId) ? report : undefined;
  return { page, cited, missingCitation: Boolean(updateId && !cited) };
}

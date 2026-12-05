import { fetchOperation } from './api-client.ts';
import { workspaceEntry } from './workspace-entry.ts';
import type { Measure } from '../../../packages/progress/src/measures.ts';
import type { Observation } from '../../../packages/progress/src/observations.ts';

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

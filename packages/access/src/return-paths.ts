import { readApprovedFile } from '../../contracts/src/files.ts';
import type { SiteRoute } from '../../contracts/src/approved.ts';
import { sitePath } from '../../contracts/src/site.ts';

const sitemap = readApprovedFile<{ address: { allowedContinuationTargets: string[] }; routes: Record<string, SiteRoute> }>('sitemap.yaml');
const allowed = sitemap.address.allowedContinuationTargets.map((routeId) => {
  const path = sitemap.routes[routeId].path;
  const params = Array.from(path.matchAll(/\{([^}]+)\}/g), (match) => match[1]);
  return { routeId, params, pathname: new RegExp(`^${path.replace(/\{[^}]+\}/g, '([A-Za-z0-9_-]+)')}$`) };
});
const filters = new Set(['export', 'documentId', 'q', 'kind', 'types', 'teamId', 'edition', 'objectiveId', 'goalId', 'cursor', 'tab']);
const routeFilters: Record<string, readonly string[]> = {
  notices: ['view'],
  'admin-memberships': ['view', 'class', 'state'],
  'admin-authority': ['participantId'],
  'admin-publications': ['source', 'sourceCursor', 'versionId', 'decisionId', 'slug'],
  'publication-preview': ['review'],
  proposals: ['state'],
  ballots: ['state'],
  proposal: ['candidateVersionId', 'position', 'sectionId', 'argumentId', 'argumentRevisionId'],
  'proposal-review': ['candidateVersionId'],
  measure: ['observationId'],
  measures: ['strategyId'],
  progress: ['updatesCursor'],
  'strategy-progress': ['updateId', 'updatesCursor'],
  document: ['updateId', 'updatesCursor'],
  'document-version': ['updateId', 'updatesCursor'],
  'document-revision': ['measureId', 'observationId'],
};

export function identifyResume(path: string) {
  for (const route of allowed) {
    const values = route.pathname.exec(path);
    if (values) return { routeId: route.routeId, params: Object.fromEntries(route.params.map((name, index) => [name, values[index + 1]])) };
  }
  return undefined;
}

export function resolveResume(routeId: string, params: Record<string, string>) {
  const route = allowed.find((entry) => entry.routeId === routeId);
  if (!route || Object.keys(params).length !== route.params.length || route.params.some((name) => !params[name])) return undefined;
  return sitePath(routeId, params);
}

export function safeResume(entry: string | undefined | null, origin: URL) {
  const home = sitePath('workspace');
  if (!entry?.startsWith('/') || entry.length > 1024) return home;
  let target: URL;
  try {
    target = new URL(entry, origin);
  } catch {
    return home;
  }
  const route = identifyResume(target.pathname);
  if (target.origin !== origin.origin || !route || target.hash) return home;
  if (Array.from(target.searchParams.keys()).some((key) => !filters.has(key) && !routeFilters[route.routeId]?.includes(key))) return home;
  return target.pathname + target.search;
}

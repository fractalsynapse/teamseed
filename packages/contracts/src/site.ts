import { readApprovedFile } from './files.ts';
import { expandPath } from './path.ts';
import type { SiteRoute } from './approved.ts';

const { routes: routeTable } = readApprovedFile<{ routes: Record<string, SiteRoute> }>('sitemap.yaml');

export function sitePath(id: string, parameters: Record<string, string> = {}) {
  const route = routeTable[id];
  if (!route) throw new Error(`Unknown sitemap route ${id}.`);
  return expandPath(route.path, parameters);
}

export function proposalDiscussionPath(proposalId: string, candidateVersionId: string) {
  return `${sitePath('proposal', { proposalId })}?${new URLSearchParams({ tab: 'arguments', candidateVersionId })}`;
}

export const publicPageLinks = ['what-we-do', 'purpose', 'cooperative', 'public-record'].map((id) => ({
  label: id === 'public-record' ? 'Governance documents' : routeTable[id].label,
  href: sitePath(id),
}));

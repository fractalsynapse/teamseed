import { readApprovedFile } from '../../../runtime/src/catalog-files.ts';
import { expandPath } from '@fractalsynapse/treeseed/web/paths';
import type { SiteRoute } from '../../../runtime/src/product-catalog.ts';

const { routes: routeTable, navigation } = readApprovedFile<{
  routes: Record<string, SiteRoute>;
  navigation: { account: string[] };
}>('sitemap.yaml');

export function sitePath(id: string, parameters: Record<string, string> = {}) {
  const route = routeTable[id];
  if (!route) throw new Error(`Unknown sitemap route ${id}.`);
  return expandPath(route.path, parameters);
}

export function proposalDiscussionPath(proposalId: string, candidateVersionId: string) {
  return `${sitePath('proposal', { proposalId })}?${new URLSearchParams({ tab: 'arguments', candidateVersionId })}`;
}

const accountLabels: Record<string, string> = { account: 'Overview', 'membership-request': 'Membership' };
export const accountPageLinks = navigation.account.map((id) => ({
  id, label: accountLabels[id] ?? routeTable[id].label, href: sitePath(id),
}));

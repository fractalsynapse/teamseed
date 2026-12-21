import { continuationPaths } from '@fractalsynapse/treeseed/identity/continuation-paths';
import { readApprovedFile } from '../../runtime/src/catalog-files.ts';
import type { SiteRoute } from '../../runtime/src/product-catalog.ts';
import { sitePath } from '../../ui/src/site/routes.ts';

const sitemap = readApprovedFile<{ address: { allowedContinuationTargets: string[] }; routes: Record<string, SiteRoute> }>('sitemap.yaml');
const filters = new Set(['export', 'documentId', 'q', 'kind', 'types', 'teamId', 'edition', 'objectiveId', 'goalId', 'cursor', 'tab']);
const routeFilters: Record<string, readonly string[]> = {
  notices: ['view'],
  'knowledge-xml': ['profile', 'series', 'snapshot', 'view'],
  'knowledge-xml-admin': ['view', 'template', 'backup'],
  'founding-setup': ['step', 'document', 'view', 'draft', 'from', 'to', 'handoff', 'verification', 'configuration', 'import', 'mode'],
  'membership-request': ['membershipId', 'outcomeId'],
  'admin-chamber': ['view'],
  'admin-memberships': ['view', 'class', 'state', 'invitation', 'holderKind', 'new', 'kind'],
  'admin-membership-subject': ['view', 'chamberId', 'decisionCursor'],
  'admin-member': ['view', 'decision', 'representation', 'representationId'],
  'admin-policies': ['test'],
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
  'document-revision': ['measureId', 'observationId', 'draftVersionId', 'review'],
};

/** Omitted IDs select the membership overview. An incomplete or invalid pair has no reader. */
export function membershipOutcomeTarget(params: URLSearchParams) {
  const memberships = params.getAll('membershipId');
  const outcomes = params.getAll('outcomeId');
  if (!memberships.length && !outcomes.length) return undefined;
  const [membershipId] = memberships;
  const [outcomeId] = outcomes;
  if (memberships.length !== 1 || outcomes.length !== 1 ||
    ![membershipId, outcomeId].every((id) => /^[A-Za-z0-9_-]{1,128}$/.test(id))) return null;
  return { membershipId, outcomeId };
}

export const { identifyResume, resolveResume, safeResume } = continuationPaths({
  routes: sitemap.routes, allowed: sitemap.address.allowedContinuationTargets,
  path: sitePath, home: 'workspace', validate(routeId, target) {
    if (target.hash && (routeId !== 'founding-setup' || !/^#clause_[A-Za-z0-9_-]{1,100}$/.test(target.hash))) return false;
    if (Array.from(target.searchParams.keys()).some((key) => !filters.has(key) && !routeFilters[routeId]?.includes(key))) return false;
    if (routeId === 'admin-chamber' && target.searchParams.has('view') &&
      target.searchParams.getAll('view').join(' ') !== 'admissions') return false;
    if (routeId === 'membership-request' && membershipOutcomeTarget(target.searchParams) === null) return false;
    if (routeId === 'document-revision' && target.searchParams.has('review') &&
      (target.searchParams.get('review') !== '1' || !/^[A-Za-z0-9_-]{1,128}$/.test(target.searchParams.get('draftVersionId') ?? ''))) return false;
    return true;
  },
});

import type { SharedPageContext, MarkdownExportPresentation } from '@fractalsynapse/treeseed/web/shared-pages';
import { knowledgeShelves } from '../../../knowledge/src/shelves.ts';
import { membershipDate, membershipDeadline } from '../work/membership-labels.ts';
import { loadExportPage } from './export-page.ts';
import { loadGuideGovernance, loadLibraryPage, loadTeamScopes } from './library-page.ts';
import { sitePath } from './routes.ts';

const editionStatus: Record<string, string> = { draft: 'Draft', proposed: 'Proposed', adopted: 'Adopted', in_force: 'in force', historical: 'Earlier edition' };

export const cooperativeLibrary: SharedPageContext['library'] = {
  path: sitePath('knowledge'), storageKey: 'teamseed.page', createPath: sitePath('document-new'), defaultEdition: 'effective',
  types: [['bylaw', 'Bylaws'], ['purpose', 'Purpose'], ['objective', 'Objectives'], ['goal', 'Goals'],
    ['strategy', 'Strategies'], ['guide', 'Guides'], ['policy', 'Policies'], ['report', 'Reports']],
  editions: [['effective', 'In force'], ['draft', 'Drafts'], ['historical', 'Earlier editions'], ['any', 'All visible editions']],
  featuredType: { id: 'strategy', rangeId: 'strategy-range', singular: 'strategy', plural: 'strategies' },
  canDraft: account => account.capabilities.includes('knowledge:draft'),
  canListScopes: account => account.capabilities.includes('workspace:read'),
  scopes: loadTeamScopes,
  async read(request) {
    const page = await loadLibraryPage(request);
    const governing = await loadGuideGovernance(request, (page.groups ?? []).flatMap(group => group.page.items));
    return {
      ...page,
      relationships: [
        { type: 'goal', id: 'document-objective', name: 'objectiveId', label: 'Objective', empty: 'All visible objectives', options: page.objectives ?? [] },
        { type: 'strategy', id: 'document-goal', name: 'goalId', label: 'Goal', empty: 'All goals', options: page.goals ?? [] },
      ],
      groups: page.groups?.map(group => ({
        label: group.label, link: group.link,
        ...(group.label === 'Goals' || group.label === 'Strategies' ? { moreLabel: group.label.toLowerCase() } : {}),
        drafts: group.label === 'Draft documents',
        page: { ...group.page, items: group.page.items.map(item => {
          const edition = item.listedEdition;
          const label = item.type === 'bylaw' ? 'Bylaws' : item.type[0].toUpperCase() + item.type.slice(1);
          const related = item.ogsmParent ? { ...item.ogsmParent, label: item.ogsmParent.documentType === 'objective' ? 'Objective' : 'Goal' } : governing.get(item.id);
          const editionLabel = !edition ? undefined : edition.status === 'draft' ? `Draft v${edition.number}`
            : `v${edition.number}${edition.status === 'in_force' ? ' ' : ' · '}${editionStatus[edition.status]}`;
          return { title: item.title, path: item.path, label, scopeId: item.teamId, related, editionLabel };
        }) },
      })),
    };
  },
  async export(request, id) {
    const { snapshot, excerpt, form, manifestMetadata, unavailableSnapshot, superseded, ...status } = await loadExportPage(request, id);
    const presentation: MarkdownExportPresentation = { form, unavailableSnapshot, superseded };
    if (snapshot) {
      const first = snapshot.editions[0];
      const cutoff = membershipDeadline(snapshot.receipt.asOf).replace(' at ', ' · ');
      const selection = snapshot.receipt.selection === 'selected_documents'
        ? snapshot.editions.length === 1 && first
          ? `Selected ${excerpt?.type === 'strategy' ? 'strategy' : 'document'} · ${first.title}` : 'Selected documents'
        : snapshot.receipt.selection === 'all_authorized' ? 'All approved documents' : 'Approved workspace editions';
      const editions = snapshot.editions.map(({ documentId, versionId, title }) => ({
        documentId, path: sitePath('document-version', { documentId, versionId }), title,
        type: manifestMetadata?.[documentId]?.type, number: manifestMetadata?.[documentId]?.number,
      }));
      const grouped = knowledgeShelves.map(({ label, types }) => ({ label, editions: editions.filter(({ type }) => type && types.includes(type)) }));
      const other = editions.filter(({ type }) => !type || !knowledgeShelves.some(({ types }) => types.includes(type)));
      const manifestGroups = [...grouped, { label: 'Other included editions', editions: other }].filter(group => group.editions.length > 0);
      presentation.snapshot = { receipt: snapshot.receipt, markdown: snapshot.markdown, editions, manifestGroups, cutoff, selection };
    }
    if (excerpt) {
      const { bodyMarkdown, title, number, effectiveAt, measureTargets } = excerpt.edition;
      presentation.excerpt = { type: excerpt.type, bodyMarkdown, title, number,
        effectiveOn: effectiveAt ? membershipDate(effectiveAt) : undefined,
        additionalMarkdown: measureTargets.length && snapshot
          ? /\n### Measure targets\n\n((?:- [^\n]+\n)+)/.exec(snapshot.markdown.split('\n---\n', 1)[0] ?? '')?.[1] : undefined };
    }
    return { ...status, unavailableSnapshot, presentation };
  },
};

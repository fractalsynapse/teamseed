import type { SharedPageContext } from '@fractalsynapse/treeseed/web/shared-pages';
import type { PublicBooks } from '../../../publication/src/public-records.ts';
import { publicShelves } from '../../../publication/src/shelves.ts';
import type { PublicWorkspaceProfile } from '../../../runtime/src/installation.ts';
import { publicTypeLabel, publicTypes } from '../public/public-record-labels.ts';
import { fetchOperation } from './api-client.ts';
import { publicFilterChoices } from './public-library.ts';
import { sitePath } from './routes.ts';

const shelfAppearance: Partial<Record<string, Record<string, string>>> = {
  bylaw: { '--book-color': '#1e3d30', '--book-border': '#3c6d55', '--book-spine': '#98bda5', '--book-label': 'var(--surface)', '--book-text': 'var(--surface)' },
  purpose: { '--book-color': 'var(--surface)' },
  goal: { '--book-color': '#e9edf9', '--book-border': '#c8d2e9', '--book-spine': '#526d9c', '--book-label': '#334f80' },
  strategy: { '--book-color': '#f4ead5', '--book-border': '#e2d4b7', '--book-spine': '#976d39', '--book-label': 'var(--attention-text)' },
};

export function cooperativePublicLibrary(profile: PublicWorkspaceProfile): SharedPageContext['publicLibrary'] {
  return {
    path: sitePath('public-record'), home: sitePath('home'), signIn: sitePath('sign-in'),
    title: 'Governance documents', searchLabel: 'Governance library', pageLabel: 'Governance document pages',
    introduction: 'Read and cite the cooperative’s published bylaws, purpose, goals, and strategies.',
    xmlIntroduction: 'Read published governance records and fetch them as XML.',
    emptyPublishedLabel: 'No governance documents are published.',
    unavailableLabel: 'Governance documents are unavailable right now.',
    templates: {
      title: 'Cooperative templates', scope: 'Cooperative template', empty: 'No cooperative templates are published.',
      countLabels: { bylaw: 'Bylaw books', chamber: 'Chambers', voting_rule: 'Voting rules' }, downloadPrefix: 'teamseed',
      async read(request, cursor) {
        const result = await fetchOperation(request, 'listPublicKnowledgeXmlTemplates', {}, new URLSearchParams(cursor ? { cursor } : {}));
        return result.ok ? result.json() : null;
      },
    },
    productName: 'Teamseed', profile, filters: ['q', 'type', 'kind', 'objectiveSlug', 'goalSlug', 'cursor'],
    shelves: publicShelves.map(shelf => ({ ...shelf, chooserLabel: shelf.id === 'other_documents' ? shelf.exportLabel : shelf.title })),
    async read(request, filter) {
      const response = await fetchOperation(request, 'listPublicRecords', {}, filter.size ? filter : undefined);
      const listing: PublicBooks = response.ok ? await response.json() : { items: [], nextCursor: null };
      return { status: response.status, nextCursor: listing.nextCursor, items: listing.items.map(book => ({
        title: book.title, publicPath: book.publicPath, editionPath: book.editionPath, versionId: book.versionId, editionNumber: book.editionNumber,
        variant: book.documentType ?? 'decision', appearance: shelfAppearance[book.documentType ?? ''], label: publicTypeLabel(book.documentType),
        parent: book.ogsmParent ? { ...book.ogsmParent, label: publicTypeLabel(book.ogsmParent.documentType) } : undefined,
        shelfIds: publicShelves.filter(({ id, types }) => types.some(type => type === book.documentType)
          || (id === 'other_documents' && book.kind === 'decision')).map(({ id }) => id),
      })) };
    },
    async facets(request) {
      const [objectives, goals] = await Promise.all([publicFilterChoices(request, 'objective'), publicFilterChoices(request, 'goal')]);
      return [
        { name: 'type', id: 'record-shelf', label: 'Shelf', empty: 'All shelves',
          options: Object.entries(publicTypes).map(([value, label]) => ({
            value, label: publicShelves.find(({ types }) => types.length === 1 && types[0] === value)?.title ?? label,
          })) },
        { name: 'objectiveSlug', id: 'record-objective', label: 'Objective', empty: 'All objectives',
          options: objectives.map(book => ({ value: book.slug, label: book.title })) },
        { name: 'goalSlug', id: 'record-goal', compact: true, label: 'Goal', empty: 'All goals', parentFilter: 'objectiveSlug',
          options: goals.map(book => ({ value: book.slug, label: book.title, parent: book.ogsmParent?.slug ?? '' })) },
      ];
    },
    countLabel(filters, facets, count, paged) {
      if (filters.get('type') !== 'strategy') return;
      const goal = facets.find(facet => facet.name === 'goalSlug')?.options.find(option => option.value === filters.get('goalSlug'));
      return goal ? `${count} ${count === 1 ? 'strategy' : 'strategies'} for ${goal.label}${paged ? ' on this page' : ''}` : undefined;
    },
    async preview(request, selected) {
      const selection = new URLSearchParams(selected.map(shelf => ['shelves', shelf]));
      const result = await fetchOperation(request, 'previewPublicKnowledgeXml', {}, selection);
      return result.ok ? result.json() : null;
    },
    scopeLabel(selected) {
      return selected.length === publicShelves.length ? 'All published shelves'
        : selected.length === 1 && selected[0].id === 'bylaws' ? 'Bylaws shelf' : selected.map(({ title }) => title).join(', ');
    },
  };
}

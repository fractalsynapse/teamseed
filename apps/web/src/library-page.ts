import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { LibraryPage } from '../../../packages/knowledge/src/library.ts';
import { fetchKnowledge } from './knowledge-client.ts';

export const shelves = [
  { label: 'Bylaws', types: ['bylaw'] },
  { label: 'Purpose and objectives', types: ['purpose', 'objective'] },
  { label: 'Goals', types: ['goal'] },
  { label: 'Strategies', types: ['strategy'] },
  { label: 'Policies and guides', types: ['policy', 'guide', 'report'] },
];

const knowledgePath = sitePath('knowledge');
const allowedFilters = new Set(['q', 'types', 'teamId', 'edition', 'objectiveId', 'goalId', 'cursor']);

function typeQuery(types: string[], limit: number) {
  const query = new URLSearchParams({ limit: String(limit) });
  for (const type of types) query.append('types', type);
  return query;
}

export async function loadLibraryPage(request: Request) {
  const filters = new URLSearchParams();
  for (const [key, val] of new URL(request.url).searchParams) {
    if (allowedFilters.has(key) && val.trim()) filters.append(key, val.trim());
  }
  const list = (params: URLSearchParams) => fetchKnowledge(request, 'listDocuments', {}, params);
  async function loadPage(params: URLSearchParams) {
    const response = await list(params);
    if (!response.ok) throw new Error(`The library read returned ${response.status}.`);
    return await response.json() as LibraryPage;
  }
  const defaultView = !filters.size || (filters.size === 1 && filters.get('edition') === 'effective');
  const firstQuery = defaultView ? typeQuery(shelves[0].types, 3) : new URLSearchParams(filters);
  if (!defaultView) firstQuery.set('limit', '12');
  const first = await list(firstQuery);
  if (first.status === 401) return { signIn: `${sitePath('sign-in')}?${new URLSearchParams({ continue: knowledgePath })}` };
  if (first.status === 404) return { unavailable: true };
  if (!first.ok) return { filters, error: 'These filters or this page link are unavailable.' };

  const firstPage: LibraryPage = await first.json();
  const { nextCursor } = firstPage;
  const next = new URLSearchParams(filters);
  if (nextCursor) next.set('cursor', nextCursor);
  const firstLink = new URLSearchParams(filters);
  firstLink.delete('cursor');

  try {
    const [groups, objectives, goals] = await Promise.all([
      defaultView
        ? Promise.all(shelves.map(async (shelf, index) => ({
          label: shelf.label, link: `${knowledgePath}?${new URLSearchParams(shelf.types.map((type) => ['types', type]))}`,
          page: index === 0 ? firstPage : await loadPage(typeQuery(shelf.types, 3)),
        })))
        : [{ label: 'Documents', link: null, page: firstPage }],
      loadPage(typeQuery(['objective'], 100)),
      loadPage(typeQuery(['goal'], 100)),
    ]);
    return {
      filters, groups, objectives: objectives.items, goals: goals.items,
      nextPage: !defaultView && nextCursor ? `${knowledgePath}?${next}` : null,
      firstPage: filters.has('cursor') ? `${knowledgePath}?${firstLink}` : null,
    };
  } catch {
    return { filters, error: 'The library is unavailable. Try again in a moment.' };
  }
}

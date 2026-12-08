import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { LibraryPage } from '../../../packages/knowledge/src/library.ts';
import { knowledgeShelves as shelves } from '../../../packages/knowledge/src/shelves.ts';
import type { pageTeams } from '../../../packages/workspace/src/teams.ts';
import { fetchOperation } from './api-client.ts';
import type { Detail } from './knowledge-client.ts';

const knowledgePath = sitePath('knowledge');
const allowedFilters = new Set(['q', 'types', 'teamId', 'edition', 'objectiveId', 'goalId', 'cursor']);

export async function loadTeamScopes(request: Request) {
  type TeamPage = Awaited<ReturnType<typeof pageTeams>>;
  const teams: TeamPage['items'] = [];
  const query = new URLSearchParams({ limit: '100' });
  do {
    const response = await fetchOperation(request, 'listTeams', {}, query);
    if (!response.ok) return null;
    const page: TeamPage = await response.json();
    teams.push(...page.items);
    if (!page.nextCursor) return teams;
    query.set('cursor', page.nextCursor);
  } while (true);
}

function typeQuery(types: string[], limit: number) {
  const query = new URLSearchParams({ limit: String(limit) });
  for (const type of types) query.append('types', type);
  return query;
}

export async function loadGuideGovernance(request: Request, items: LibraryPage['items']) {
  const details = new Map<string, Promise<Detail | undefined>>();
  function read(id: string, versionId?: string) {
    const key = `${id}/${versionId ?? ''}`;
    const existing = details.get(key);
    if (existing) return existing;
    const query = versionId ? new URLSearchParams({ versionId }) : undefined;
    const pending = fetchOperation(request, 'getDocument', { documentId: id }, query).then(async (response) =>
      response.ok ? await response.json() as Detail : undefined).catch(() => undefined);
    details.set(key, pending);
    return pending;
  }
  const governing = new Map<string, { label: string; title: string; path: string }>();
  const guides = items.filter((item) => item.type === 'guide' && item.listedEdition);
  await Promise.all(guides.map(async (item) => {
    const detail = await read(item.id, item.listedEdition?.versionId);
    if (detail?.selectedVersion?.id !== item.listedEdition?.versionId) return;
    const relation = detail?.selectedVersion?.links.find((link) => link.relation === 'governed_by');
    if (!relation) return;
    const target = await read(relation.target.id, relation.target.versionId);
    if (!target) return;
    governing.set(item.id, { label: target.document.type === 'strategy' ? 'Governing strategy' : 'Governed by',
      title: relation.title, path: relation.path });
  }));
  return governing;
}

export async function loadLibraryPage(request: Request) {
  const filters = new URLSearchParams();
  const url = new URL(request.url);
  for (const [key, val] of url.searchParams) {
    if (allowedFilters.has(key) && val.trim()) filters.append(key, val.trim());
  }
  const list = (params: URLSearchParams) => fetchOperation(request, 'listDocuments', {}, params);
  async function loadPage(params: URLSearchParams) {
    const response = await list(params);
    if (!response.ok) throw new Error(`The library read returned ${response.status}.`);
    return await response.json() as LibraryPage;
  }
  const defaultView = !filters.size || (filters.size === 1 && filters.get('edition') === 'effective');
  const firstQuery = defaultView ? typeQuery(shelves[0].types, 3) : new URLSearchParams(filters);
  if (!defaultView) firstQuery.set('limit', filters.getAll('types').join() === 'strategy' ? '9' : '12');
  const first = await list(firstQuery);
  if (first.status === 401) return { signIn: `${sitePath('sign-in')}?${new URLSearchParams({ continue: url.pathname + url.search })}` };
  if (first.status === 403 || first.status === 404) return { unavailable: true };
  if (!first.ok) return { filters, error: 'These filters or this page link are unavailable.' };

  const firstPage: LibraryPage = await first.json();
  const { nextCursor } = firstPage;
  const scopeShelves = !defaultView && filters.has('teamId') && !filters.has('types') && !filters.has('q') && !filters.has('cursor');
  const filteredTypes = filters.getAll('types');
  const category = shelves.find((shelf) => filteredTypes.length && filteredTypes.every((type) => shelf.types.includes(type)));

  try {
    const [groups, objectives, goals] = await Promise.all([
      defaultView
        ? Promise.all(shelves.map(async (shelf, index) => ({
          label: shelf.label, link: `${knowledgePath}?${new URLSearchParams(shelf.types.map((type) => ['types', type]))}`,
          page: index === 0 ? firstPage : await loadPage(typeQuery(shelf.types, 3)),
        })))
        : scopeShelves
          ? shelves.map((shelf) => ({ label: shelf.label, link: null,
            page: { items: firstPage.items.filter(({ type }) => shelf.types.includes(type)), total: undefined, nextCursor: null } }))
          : [{ label: filters.get('edition') === 'draft' ? 'Draft documents' : category?.label ?? 'Documents', link: null, page: firstPage }],
      loadPage(typeQuery(['objective'], 100)),
      loadPage(typeQuery(['goal'], 100)),
    ]);
    return {
      filters, groups, objectives: objectives.items, goals: goals.items,
      nextCursor: defaultView ? null : nextCursor,
    };
  } catch {
    return { filters, error: 'The library is unavailable. Try again in a moment.' };
  }
}

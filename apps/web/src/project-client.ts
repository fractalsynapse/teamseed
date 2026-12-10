import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { Project, ProjectPage } from '../../../packages/progress/src/project-records.ts';
import type { ProjectStrategyPage } from '../../../packages/progress/src/projects.ts';
import { fetchOperation } from './api-client.ts';
import type { Detail } from './knowledge-client.ts';

export function strategyProjectPath(documentId: string, params: Record<string, string> = {}) {
  return `${sitePath('strategy-progress', { documentId })}?${new URLSearchParams({ tab: 'projects', ...params })}`;
}

export async function readProject(request: Request, projectId: string) {
  const response = await fetchOperation(request, 'getProject', { projectId });
  return { status: response.status, data: response.ok ? await response.json() as Project : undefined };
}

export async function readProjectList(request: Request, query = new URLSearchParams()) {
  const response = await fetchOperation(request, 'listProjects', {}, query);
  return response.ok ? await response.json() as ProjectPage : undefined;
}

export async function readProjectStrategies(request: Request, projectId: string, cursor?: string | null) {
  const response = await fetchOperation(request, 'listProjectStrategies', { projectId },
    new URLSearchParams({ order: 'link_added', ...(cursor && { cursor }) }));
  return response.ok ? await response.json() as ProjectStrategyPage : undefined;
}

export async function readAllStrategyProjects(request: Request, strategyId: string, historical = false) {
  const items: ProjectPage['items'] = [];
  const query = new URLSearchParams({ strategyId, state: 'all', limit: '100', ...(historical && { includeHistorical: 'true' }) });
  const load = () => readProjectList(request, query);
  let page = await load();
  while (page) {
    items.push(...page.items);
    if (!page.nextCursor) return items;
    query.set('cursor', page.nextCursor);
    page = await load();
  }
  return undefined;
}

export async function projectCreationReturn(request: Request, value: string | null) {
  if (!value || !/^[A-Za-z0-9_-]{1,128}$/.test(value)) return;
  const query = new URLSearchParams({ strategyId: value, limit: '1' });
  const [document, projects] = await Promise.all([fetchOperation(request, 'getDocument', { documentId: value }), readProjectList(request, query)]);
  const detail = document.ok ? await document.json() as Detail : undefined;
  if (detail?.document.type === 'strategy' && projects?.canManageStrategyLinks) return value;
}

export async function projectTeams(request: Request) {
  const response = await fetchOperation(request, 'listTeams', {}, new URLSearchParams({ limit: '100' }));
  return response.ok ? (await response.json() as { items: { id: string; name: string }[] }).items : [];
}

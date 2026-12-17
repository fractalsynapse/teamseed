import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { scopedCapability } from '../../access/src/authority.ts';
import { selectRecordAuthority } from '../../access/src/agent-grants.ts';
import type { Executor, PageInput } from '../../access/src/membership/records.ts';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { availableTeams } from '../../workspace/src/teams.ts';
import { hasProgressAccess, progressBooks } from './records.ts';

export type ProjectState = 'active' | 'archived';
export type LinkState = 'linked' | 'unlinked';
export type ProjectRow = {
  id: string; title: string; summary: string; overview_markdown: string | null; tracker_url: string;
  team_id: string | null; state: ProjectState; revision: number;
};
export type LinkRow = { strategy_id: string; project_id: string; contribution: string; state: LinkState; revision: number };
type ReadRow = ProjectRow & { link: LinkRow | null; link_added_at: string | null; last_report_at: Date | null; can_report: boolean };
export type ProjectOrder = PageInput & { order?: 'title' | 'link_added' };
export type ProjectFilter = ProjectOrder & {
  query?: string; state?: ProjectState | 'all'; strategyId?: string; includeHistorical?: boolean;
};

export const canManageProjects = (actor: Principal) => actor.kind === 'human' && scopedCapability(actor, 'progress:manage', null);
export const projectLinkOrderKey = `to_char(link.linked_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS.US') AS link_added_at`;
export const projectPath = (projectId: string) => sitePath('project', { projectId });
export const projectLink = (row: LinkRow) => ({
  strategyId: row.strategy_id, projectId: row.project_id, contribution: row.contribution, state: row.state, revision: row.revision,
});
export type StrategyProjectLink = ReturnType<typeof projectLink>;

export async function projectReadScope(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, at: Date) {
  const books = await progressBooks(publishing, db, actor, 'progress:read', at);
  const strategies = [...books.books.values()].filter(book => book.document_type === 'strategy' && hasProgressAccess(actor, book, 'progress:read'));
  const reportIds = strategies.filter(book => hasProgressAccess(actor, book, 'progress:update') &&
    (!actor.grants || selectRecordAuthority(actor, 'progress:update', book.id, book.team_id, book.visibility))).map(book => book.id);
  const workspaceRead = scopedCapability(actor, 'progress:read', null) &&
    (!actor.grants || actor.grants.some(grant => grant.scopes.includes('progress:read') && !grant.teamId && !grant.targetIds.length));
  return { books, readIds: strategies.map(book => book.id), reportIds, workspaceRead };
}

type ProjectScope = Awaited<ReturnType<typeof projectReadScope>>;

export async function readableProjectRows(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Executor, actor: Principal, scope: ProjectScope, at: Date,
  filter: ProjectFilter & { projectId?: string; detail?: boolean }) {
  const { rows } = await db.query<ReadRow>(`
    SELECT p.id, p.title, p.summary, CASE WHEN $10::boolean THEN p.overview_markdown END AS overview_markdown,
      p.tracker_url, p.team_id, p.state, p.revision, to_jsonb(link) AS link, ${projectLinkOrderKey}, historical.last_report_at,
      p.state = 'active' AND EXISTS (
        SELECT 1 FROM strategy_project_links report_link
        WHERE report_link.project_id = p.id AND report_link.strategy_id = ANY($7::text[]) AND report_link.state = 'linked'
      ) AS can_report
    FROM progress_projects p
    LEFT JOIN strategy_project_links link ON link.project_id = p.id AND link.strategy_id = $5 AND link.state = 'linked'
    LEFT JOIN LATERAL (
      SELECT max(up.recorded_at) AS last_report_at,
        coalesce(bool_or(up.document_id = $5), false) AS matches_strategy
      FROM progress_updates up JOIN ${publishing.readProjection('effectiveEdition')} ad ON ad.version_id = up.version_id
      WHERE up.project_id = p.id AND up.document_id = ANY($6::text[]) AND ad.effective_at <= $9
    ) historical ON true
    WHERE p.workspace_id = $1 AND ($2::text IS NULL OR p.id = $2) AND ($3::text = 'all' OR p.state = $3)
      AND ($4::boolean OR historical.last_report_at IS NOT NULL OR EXISTS (
        SELECT 1 FROM strategy_project_links visible_link
        WHERE visible_link.project_id = p.id AND visible_link.strategy_id = ANY($6::text[]) AND visible_link.state = 'linked'
      ))
      AND ($5::text IS NULL OR link.project_id IS NOT NULL OR ($8::boolean AND historical.matches_strategy))`,
  [actor.workspaceId, filter.projectId ?? null, filter.state ?? 'active', scope.workspaceRead, filter.strategyId ?? null,
    scope.readIds, scope.reportIds, filter.includeHistorical ?? false, at, filter.detail ?? false]);
  return rows;
}

export function projectView(actor: Principal, row: ProjectRow &
  Partial<Pick<ReadRow, 'last_report_at' | 'can_report'>>) {
  const team = availableTeams(actor).find(item => item.id === row.team_id);
  return { id: row.id, title: row.title, summary: row.summary, trackerUrl: row.tracker_url,
    ...(row.overview_markdown && { overviewMarkdown: row.overview_markdown }),
    ...(team && { teamId: team.id, teamName: team.name }),
    state: row.state, revision: row.revision, path: projectPath(row.id), lastReportAt: row.last_report_at?.toISOString() ?? null,
    canManage: canManageProjects(actor), canReport: row.can_report ?? false };
}

export type Project = ReturnType<typeof projectView>;
export type ProjectPage = { items: { project: Project; link?: StrategyProjectLink }[]; nextCursor: string | null;
  canCreate: boolean; canManageStrategyLinks?: boolean };

export async function requireReadableProject(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, id: string, at: Date,
  scope?: ProjectScope, detail = false) {
  const [result] = await readableProjectRows(publishing, db, actor, scope ?? await projectReadScope(publishing, db, actor, at), at,
    { projectId: id, state: 'all', detail });
  if (!result) throw unavailableRecord();
  return result;
}

export async function lockProject(db: Executor, actor: Principal, id: string) {
  const { rows: [row] } = await db.query<ProjectRow>(
    'SELECT * FROM progress_projects WHERE workspace_id = $1 AND id = $2 FOR UPDATE', [actor.workspaceId, id]);
  if (!row) throw unavailableRecord();
  return row;
}

export async function findProjectLink(db: Executor, projectId: string, strategyId: string) {
  const { rows: [row] } = await db.query<LinkRow>(
    'SELECT * FROM strategy_project_links WHERE project_id = $1 AND strategy_id = $2', [projectId, strategyId]);
  return row;
}

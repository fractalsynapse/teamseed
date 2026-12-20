import { workspaceProjects, type ProjectPolicy } from '@fractalsynapse/treeseed/workspace/project-workflow';
import type { ProjectReadPolicy } from '@fractalsynapse/treeseed/workspace/project-reader';
import { type ProjectFields, type ProjectPatch } from '@fractalsynapse/treeseed/workspace/projects';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { namedChoice, namedChoiceErrors, namedChoices } from '../../access/src/named-choices.ts';
import { conflict, invalid, type Executor } from '../../access/src/membership/records.ts';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { commitIntent, IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { teamDirectory } from '../../workspace/src/teams.ts';
import { hasProgressAccess, progressBooks, progressStrategy } from './records.ts';
import { canManageProjects, findProjectLink, lockProject, projectLink, projectLinkOrderKey, projectReadScope, projectView, projectContributions,
  requireReadableProject, type LinkRow, type LinkState, type ReadRow, type ProjectFilter, type ProjectOrder, type ProjectPage, type ProjectRow,
  type StrategyProjectLink } from './project-records.ts';

type ProjectBrowseData = Pick<PublishingDataAccess, 'readProjection' | 'versions' | 'workspaces' | 'projects'>;
type ProjectQuery = ProjectFilter & { q?: string };

export function cooperativeProjectReader(publishing: ProjectBrowseData, db: Executor, now: () => Date):
ProjectReadPolicy<Principal, ProjectQuery, ReadRow, ReturnType<typeof projectView>, ProjectPage['items'][number]> {
  return {
    async select(actor: Principal, filter: ProjectQuery) {
      if (filter.includeHistorical && !filter.strategyId) throw new OperationProblem(400, 'invalid_request', 'Choose a strategy for historical projects.');
      const chronological = filter.order === 'link_added';
      if (chronological && (!filter.strategyId || filter.includeHistorical)) {
        throw new OperationProblem(400, 'invalid_request', 'Link order requires a strategy and current links.');
      }
      const at = now();
      const scope = await projectReadScope(publishing, db, actor, at);
      const book = filter.strategyId ? progressStrategy(scope.books, actor, filter.strategyId, 'progress:read') : undefined;
      const teams = await teamDirectory(publishing, db).list(actor);
      return {
        scope: [filter.strategyId ?? null, filter.includeHistorical ?? false, actor.grants ?? [], scope.readIds,
          ...(chronological ? ['link_added'] : [])],
        narrow: (rows: ProjectRow[]) => projectContributions(publishing, db, scope, at, filter, rows),
        group: row => chronological ? row.link_added_at ?? '' : undefined,
        project: row => projectView(actor, row, teams),
        item: row => ({ project: projectView(actor, row, teams), ...(row.link && { link: projectLink(row.link) }) }),
        fields: { canCreate: canManageProjects(actor), ...(book && { canManageStrategyLinks: actor.kind === 'human' &&
          Boolean(scope.books.effective(book.id)) && hasProgressAccess(actor, book, 'progress:manage') }) },
      };
    },
  };
}

function projectDirectory(publishing: ProjectBrowseData, db: Executor, now: () => Date) {
  const directory = publishing.projects.directory(db, namedChoiceErrors, cooperativeProjectReader(publishing, db, now));
  return {
    page: (actor: Principal, filter: ProjectFilter) => directory.page(actor, { ...filter, q: filter.query }) as Promise<ProjectPage>,
    detail: (actor: Principal, id: string) => directory.detail(actor, id, {}) as Promise<ReturnType<typeof projectView>>,
  };
}

export function listProjects(publishing: ProjectBrowseData, db: Executor, actor: Principal, filter: ProjectFilter, at: Date) {
  return projectDirectory(publishing, db, () => at).page(actor, filter);
}

export function getProject(publishing: ProjectBrowseData, db: Executor, actor: Principal, id: string, at: Date) {
  return projectDirectory(publishing, db, () => at).detail(actor, id);
}

export type ProjectStrategyPage = { items: { title: string; path: string; link: StrategyProjectLink; versionId: string;
  editionNumber: number; teamName?: string }[]; nextCursor: string | null };

export async function listProjectStrategies(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions' | 'workspaces' | 'projects'>, db: Executor, actor: Principal, id: string, page: ProjectOrder, at: Date): Promise<ProjectStrategyPage> {
  const scope = await projectReadScope(publishing, db, actor, at);
  await requireReadableProject(publishing, db, actor, id, at, scope);
  const { rows } = await db.query<LinkRow & { link_added_at: string | null }>(`
    SELECT link.*, ${projectLinkOrderKey} FROM strategy_project_links link
    WHERE project_id = $1 AND strategy_id = ANY($2::text[]) AND state = 'linked'`, [id, scope.readIds]);
  const teams = new Map((await teamDirectory(publishing, db).list(actor)).map(team => [team.id, team.name]));
  const chronological = page.order === 'link_added';
  return namedChoices(publishing.workspaces, db, actor, page, ['project-strategies', id, actor.grants ?? [], scope.readIds,
    ...(chronological ? ['link_added'] : [])], undefined, async () => rows.flatMap(row => {
    const edition = scope.books.effective(row.strategy_id);
    if (!edition) return [];
    const team = scope.books.book(row.strategy_id).team_id;
    const teamName = team ? teams.get(team) : undefined;
    return [namedChoice(row.strategy_id, edition.content.title, {
      title: edition.content.title, path: sitePath('strategy-progress', { documentId: row.strategy_id }), link: projectLink(row),
      versionId: edition.id, editionNumber: edition.number, ...(teamName && { teamName }),
    }, chronological ? row.link_added_at ?? '' : undefined)];
  }));
}

function requireManager(actor: Principal) {
  if (!canManageProjects(actor)) throw new OperationProblem(403, 'not_authorized', 'Only a workspace progress manager can maintain project profiles.');
}

type ProjectData = Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions' | 'workspaces' | 'projects'>;

export function cooperativeProjectWrites(publishing: ProjectData, now: () => Date): ProjectPolicy<Principal, ReturnType<typeof projectView>> {
  return {
    authorizeManager: requireManager,
    authorizeTeam: (db, actor, team) => teamDirectory(publishing, db).get(actor, team),
    async project(db, actor, row) { return projectView(actor, row, await teamDirectory(publishing, db).list(actor)); },
    async updatedView(db, actor, saved) {
      const at = now();
      const scope = await projectReadScope(publishing, db, actor, at);
      const projects = await publishing.projects.rows(db, actor.workspaceId, { id: saved.id, state: 'all', detail: true });
      const [row] = await projectContributions(publishing, db, { ...scope, workspaceRead: true }, at, {}, projects);
      return projectView(actor, row ?? saved, await teamDirectory(publishing, db).list(actor));
    },
    async replay(db, actor, result) {
      if (!result.teamId || (await teamDirectory(publishing, db).list(actor)).some(team => team.id === result.teamId)) return result;
      const { teamId, teamName, ...visible } = result;
      return visible;
    },
    changed(db, actor, result, previous) {
      const event = !previous ? 'project.created' : previous.state === result.state ? 'project.updated'
        : result.state === 'archived' ? 'project.archived' : 'project.restored';
      return appendWorkEvent(db, actor.workspaceId, actor.id, { event, target: { kind: 'project', id: result.id }, result: result.state });
    },
    unavailable: unavailableRecord, invalid, conflict, idempotencyConflict: message => new IdempotencyConflict(message),
  };
}

export function createProject(publishing: ProjectData, pool: Pool, actor: Principal, input: ProjectFields, key: string) {
  return workspaceProjects(publishing, pool, cooperativeProjectWrites(publishing, () => new Date())).create(actor, input, key);
}

export function updateProject(publishing: ProjectData, pool: Pool, actor: Principal, id: string, input: ProjectPatch, key: string, at: Date) {
  return workspaceProjects(publishing, pool, cooperativeProjectWrites(publishing, () => at)).update(actor, id, input, key);
}

type LinkInput = { state: LinkState; expectedRevision: number | null; contribution?: string };
export function saveStrategyProjectLink(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions' | 'projects'>, pool: Pool, actor: Principal, strategyId: string, id: string, input: LinkInput, key: string, at: Date) {
  const contribution = input.contribution?.trim();
  if (input.state === 'linked' && !contribution) throw invalid('Describe how the project supports this strategy.');
  let versionId: string;
  let project: ProjectRow;
  return commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'saveStrategyProjectLink',
    targetId: `${strategyId}:${id}`, idempotencyKey: key,
    normalizedInput: { state: input.state, expectedRevision: input.expectedRevision, ...(contribution && { contribution }) } }, {
    async authorize(db) {
      if (actor.kind !== 'human') throw unavailableRecord();
      const books = await progressBooks(publishing, db, actor, 'progress:manage', at);
      progressStrategy(books, actor, strategyId, 'progress:manage');
      const edition = books.effective(strategyId);
      if (!edition) throw invalid('This strategy must have an edition in force.');
      versionId = edition.id;
      project = await lockProject(publishing, db, actor, id);
      await requireReadableProject(publishing, db, actor, id, at);
    },
    async execute(db) {
      const link = await findProjectLink(db, id, strategyId);
      if ((link?.revision ?? null) !== input.expectedRevision) {
        throw new OperationProblem(409, 'transition_conflict', 'This project link changed. Review the saved link before retrying.',
          link && { currentRevision: link.revision });
      }
      if (input.state === 'unlinked' && link?.state !== 'linked') throw conflict('This project is not currently linked.');
      if (input.state === 'linked' && project.state !== 'active') throw conflict('Restore the archived project before linking it.');
      const wording = input.state === 'linked' ? contribution : link?.contribution;
      if (!wording) throw invalid('Describe how the project supports this strategy.');
      const { rows: [row] } = await db.query<LinkRow>(`INSERT INTO strategy_project_links
        (workspace_id, project_id, strategy_id, contribution, state, linked_at) VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT (project_id, strategy_id) DO UPDATE SET contribution = EXCLUDED.contribution, state = EXCLUDED.state,
          linked_at = CASE WHEN strategy_project_links.state = 'unlinked' AND EXCLUDED.state = 'linked'
            THEN EXCLUDED.linked_at ELSE strategy_project_links.linked_at END,
          revision = strategy_project_links.revision + 1 RETURNING *`,
      [actor.workspaceId, id, strategyId, wording, input.state, at]);
      return projectLink(row);
    },
    workEvent: (result) => ({ event: 'project.strategy_link_saved', target: { kind: 'project', id, versionId }, documentId: strategyId, result: result.state }),
  });
}

import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { namedChoice, namedChoices } from '../../access/src/named-choices.ts';
import { checkRevision, conflict, invalid, type Executor } from '../../access/src/membership/records.ts';
import type { Principal } from '../../access/src/principal.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { availableTeams, getTeam } from '../../workspace/src/teams.ts';
import { hasProgressAccess, progressBooks, progressStrategy } from './records.ts';
import { canManageProjects, findProjectLink, lockProject, projectLink, projectLinkOrderKey, projectReadScope, projectView, readableProjectRows,
  requireReadableProject, type LinkRow, type LinkState, type ProjectFilter, type ProjectOrder, type ProjectPage, type ProjectRow,
  type ProjectState, type StrategyProjectLink } from './project-records.ts';

export async function listProjects(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, filter: ProjectFilter, at: Date): Promise<ProjectPage> {
  if (filter.includeHistorical && !filter.strategyId) throw new OperationProblem(400, 'invalid_request', 'Choose a strategy for historical projects.');
  const chronological = filter.order === 'link_added';
  if (chronological && (!filter.strategyId || filter.includeHistorical)) {
    throw new OperationProblem(400, 'invalid_request', 'Link order requires a strategy and current links.');
  }
  const scope = await projectReadScope(publishing, db, actor, at);
  const book = filter.strategyId ? progressStrategy(scope.books, actor, filter.strategyId, 'progress:read') : undefined;
  const page = await namedChoices(db, actor, { ...filter, q: filter.query },
    ['projects', filter.state ?? 'active', filter.strategyId ?? null, filter.includeHistorical ?? false, actor.grants ?? [], scope.readIds,
      ...(chronological ? ['link_added'] : [])], undefined,
    async () => (await readableProjectRows(publishing, db, actor, scope, at, filter)).map(row =>
      namedChoice(row.id, row.title, { project: projectView(actor, row), ...(row.link && { link: projectLink(row.link) }) },
        chronological ? row.link_added_at ?? '' : undefined)));
  return { ...page, canCreate: canManageProjects(actor), ...(book && { canManageStrategyLinks: actor.kind === 'human' &&
    Boolean(scope.books.effective(book.id)) && hasProgressAccess(actor, book, 'progress:manage') }) };
}

export async function getProject(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, id: string, at: Date) {
  return projectView(actor, await requireReadableProject(publishing, db, actor, id, at, undefined, true));
}

export type ProjectStrategyPage = { items: { title: string; path: string; link: StrategyProjectLink; versionId: string;
  editionNumber: number; teamName?: string }[]; nextCursor: string | null };

export async function listProjectStrategies(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, id: string, page: ProjectOrder, at: Date): Promise<ProjectStrategyPage> {
  const scope = await projectReadScope(publishing, db, actor, at);
  await requireReadableProject(publishing, db, actor, id, at, scope);
  const { rows } = await db.query<LinkRow & { link_added_at: string | null }>(`
    SELECT link.*, ${projectLinkOrderKey} FROM strategy_project_links link
    WHERE project_id = $1 AND strategy_id = ANY($2::text[]) AND state = 'linked'`, [id, scope.readIds]);
  const teams = new Map(availableTeams(actor).map(team => [team.id, team.name]));
  const chronological = page.order === 'link_added';
  return namedChoices(db, actor, page, ['project-strategies', id, actor.grants ?? [], scope.readIds,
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

type ProjectFields = { title: string; summary: string; trackerUrl: string; teamId?: string | null; overviewMarkdown?: string | null };
type ProjectPatch = Partial<ProjectFields> & { expectedRevision: number; state?: ProjectState };

function normalizeFields(input: Partial<ProjectFields>) {
  const fields = { ...input };
  if (fields.title !== undefined) {
    fields.title = fields.title.trim();
    if (!fields.title) throw invalid('Enter a project name.');
  }
  if (fields.summary !== undefined) {
    fields.summary = fields.summary.trim();
    if (!fields.summary) throw invalid('Describe what the project delivers.');
  }
  if (fields.trackerUrl !== undefined) {
    const address = URL.parse(fields.trackerUrl);
    if (!address || address.protocol !== 'https:' || !address.hostname || address.username || address.password) {
      throw invalid('Enter an HTTPS project tracker address without credentials.');
    }
  }
  if (fields.overviewMarkdown !== undefined && !fields.overviewMarkdown?.trim()) fields.overviewMarkdown = null;
  return fields;
}

function requireManager(actor: Principal) {
  if (!canManageProjects(actor)) throw new OperationProblem(403, 'not_authorized', 'Only a workspace progress manager can maintain project profiles.');
}

export function createProject(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, actor: Principal, input: ProjectFields, key: string) {
  const fields = normalizeFields(input);
  return commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createProject',
    targetId: actor.workspaceId, idempotencyKey: key, normalizedInput: fields }, {
    async authorize() {
      requireManager(actor);
      if (fields.teamId) getTeam(actor, fields.teamId);
    },
    async execute(db) {
      const { rows: [row] } = await db.query<ProjectRow>(`INSERT INTO progress_projects
        (id, workspace_id, title, summary, tracker_url, team_id, overview_markdown) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [`project_${randomUUID()}`, actor.workspaceId, fields.title, fields.summary, fields.trackerUrl, fields.teamId ?? null, fields.overviewMarkdown ?? null]);
      return projectView(actor, row);
    },
    replay: async (_db, result) => visibleProjectTeam(actor, result),
    workEvent: (result) => ({ event: 'project.created', target: { kind: 'project', id: result.id }, result: result.state }),
  });
}

function visibleProjectTeam(actor: Principal, record: ReturnType<typeof projectView>) {
  if (!record.teamId || availableTeams(actor).some(team => team.id === record.teamId)) return record;
  const { teamId, teamName, ...visible } = record;
  return visible;
}

export function updateProject(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions'>, pool: Pool, actor: Principal, id: string, input: ProjectPatch, key: string, at: Date) {
  const { expectedRevision, state, ...values } = input;
  const fields = normalizeFields(values);
  let current: ProjectRow;
  return commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'updateProject',
    targetId: id, idempotencyKey: key, normalizedInput: { ...fields, expectedRevision, ...(state && { state }) } }, {
    async authorize(db) {
      requireManager(actor);
      current = await lockProject(db, actor, id);
      if (fields.teamId) getTeam(actor, fields.teamId);
    },
    async execute(db) {
      checkRevision(current.revision, expectedRevision);
      const { rows: [saved] } = await db.query<ProjectRow>(`UPDATE progress_projects
        SET title = $2, summary = $3, tracker_url = $4, team_id = $5, overview_markdown = $6, state = $7,
          revision = revision + 1 WHERE id = $1 RETURNING *`,
      [id, fields.title ?? current.title, fields.summary ?? current.summary, fields.trackerUrl ?? current.tracker_url,
        fields.teamId === undefined ? current.team_id : fields.teamId,
        fields.overviewMarkdown === undefined ? current.overview_markdown : fields.overviewMarkdown, state ?? current.state]);
      const scope = await projectReadScope(publishing, db, actor, at);
      const [read] = await readableProjectRows(publishing, db, actor, { ...scope, workspaceRead: true }, at, { projectId: id, state: 'all', detail: true });
      return projectView(actor, read ?? saved);
    },
    replay: async (_db, result) => visibleProjectTeam(actor, result),
    workEvent: (result) => ({ event: current.state === result.state ? 'project.updated' : result.state === 'archived' ? 'project.archived' : 'project.restored',
      target: { kind: 'project', id }, result: result.state }),
  });
}

type LinkInput = { state: LinkState; expectedRevision: number | null; contribution?: string };
export function saveStrategyProjectLink(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions'>, pool: Pool, actor: Principal, strategyId: string, id: string, input: LinkInput, key: string, at: Date) {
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
      project = await lockProject(db, actor, id);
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

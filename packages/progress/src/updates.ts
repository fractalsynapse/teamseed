import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { requireActiveGrant, selectRecordAuthority, type GrantAuthority } from '../../access/src/agent-grants.ts';
import { conflict, invalid, membershipPage, type Executor, type PageInput } from '../../access/src/membership/records.ts';
import { participantName } from '../../access/src/local-accounts.ts';
import type { Principal } from '../../access/src/principal.ts';
import { progressUpdateCitation, progressUpdatesPath } from './progress-links.ts';
import { filterEvidence, type Evidence } from '../../governance/src/argument-records.ts';
import type { Book, BookSnapshot, Edition } from '../../knowledge/src/books.ts';
import type { OperationChannel } from '../../runtime/src/operations.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { hasProgressAccess, progressBooks, type ProgressCapability } from './records.ts';
import { findProjectLink, lockProject, projectPath, requireReadableProject } from './project-records.ts';

type DocumentType = 'goal' | 'strategy';
type UpdateInput = { versionId: string; title: string; note: string; evidence: Evidence[]; projectId?: string };
export type ProgressUpdate = Omit<UpdateInput, 'projectId'> & { id: string; documentId: string; documentType: DocumentType;
  actorId: string; sponsorId: string | null; recordedAt: string; path: string; citationUri: string;
  sourceProject?: { projectId: string; recordedTitle: string; path: string };
  editionNumber?: number; documentTitle?: string; recordedVia?: OperationChannel; actorLabel?: string; sponsorLabel?: string };
type UpdateRow = { id: string; document_id: string; version_id: string; title: string; note: string; evidence: Evidence[];
  actor_id: string; sponsor_id: string | null; recorded_at: Date; recorded_via: OperationChannel | null;
  project_id: string | null; project_title: string | null };
type UpdateFilter = PageInput & { documentId?: string; versionId?: string; projectId?: string };

function updateBook(books: BookSnapshot, actor: Principal, id: string, capability: ProgressCapability) {
  const book = books.book(id);
  if (!hasProgressAccess(actor, book, capability)) throw unavailableRecord();
  return book;
}

function projectUpdate(row: UpdateRow, book: Book, evidence: Evidence[], edition?: Edition): ProgressUpdate {
  const documentType = book.document_type as DocumentType;
  const actorLabel = participantName(row.actor_id);
  const sponsorLabel = row.sponsor_id ? participantName(row.sponsor_id) : undefined;
  return { id: row.id, documentId: row.document_id, documentType, versionId: row.version_id,
    title: row.title, note: row.note, evidence, actorId: row.actor_id, sponsorId: row.sponsor_id,
    recordedAt: row.recorded_at.toISOString(),
    path: progressUpdatesPath(documentType, book.id, { updateId: row.id, projectId: row.project_id ?? undefined }),
    citationUri: progressUpdateCitation(book.id, row.id),
    // Reading this historical report also grants access to its project, even after unlink or archive.
    ...(row.project_id && row.project_title && { sourceProject: {
      projectId: row.project_id, recordedTitle: row.project_title, path: projectPath(row.project_id),
    } }),
    ...(edition && { editionNumber: edition.number, documentTitle: edition.content.title }),
    ...(row.recorded_via && { recordedVia: row.recorded_via }), ...(actorLabel && { actorLabel }), ...(sponsorLabel && { sponsorLabel }) };
}

export async function getProgressUpdate(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, documentId: string, id: string, at = new Date()) {
  const books = await progressBooks(publishing, db, actor, 'progress:read', at);
  const book = updateBook(books, actor, documentId, 'progress:read');
  const { rows: [row] } = await db.query<UpdateRow>(`SELECT u.* FROM progress_updates u JOIN ${publishing.readProjection('effectiveEdition')} a ON a.version_id = u.version_id
    WHERE u.id = $1 AND u.document_id = $2 AND a.effective_at <= $3`, [id, documentId, at]);
  const edition = row ? books.exact(documentId, row.version_id) : undefined;
  if (!row || !edition) throw unavailableRecord();
  return projectUpdate(row, book, await filterEvidence(publishing, db, actor, row.evidence), edition);
}

export async function listProgressUpdates(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions' | 'projects'>, db: Executor, actor: Principal, input: UpdateFilter, at = new Date()) {
  const { documentId, versionId, projectId } = input;
  if (versionId && !documentId) throw new OperationProblem(400, 'invalid_request', 'An edition filter requires a document.');
  const books = await progressBooks(publishing, db, actor, 'progress:read', at);
  if (versionId && !books.exact(documentId!, versionId)) throw unavailableRecord();
  const visible = documentId ? [updateBook(books, actor, documentId, 'progress:read').id]
    : [...books.books.values()].filter((book) => hasProgressAccess(actor, book, 'progress:read')).map(({ id }) => id);
  if (projectId) {
    await requireReadableProject(publishing, db, actor, projectId, at);
    if (documentId) {
      const { rowCount } = await db.query(`SELECT 1 WHERE EXISTS (
          SELECT 1 FROM strategy_project_links WHERE project_id = $1 AND strategy_id = $2 AND state = 'linked'
        ) OR EXISTS (
          SELECT 1 FROM progress_updates u JOIN ${publishing.readProjection('effectiveEdition')} a ON a.version_id = u.version_id
          WHERE u.project_id = $1 AND u.document_id = $2 AND a.effective_at <= $3
        )`, [projectId, documentId, at]);
      if (!rowCount) throw unavailableRecord();
    }
  }
  const cursorScope = ['progress-updates', documentId ?? null, versionId ?? null, visible, actor.grants ?? [], ...(projectId ? [projectId] : [])];
  return membershipPage(db, actor, input, cursorScope, async (after, limit) => {
    const { rows } = await db.query<UpdateRow>(`SELECT u.* FROM progress_updates u JOIN ${publishing.readProjection('effectiveEdition')} a ON a.version_id = u.version_id
      LEFT JOIN progress_updates previous ON previous.id = $3 AND previous.document_id = ANY($1::text[])
      WHERE u.document_id = ANY($1::text[]) AND ($2::text IS NULL OR u.version_id = $2) AND a.effective_at <= $5
      AND ($6::text IS NULL OR u.project_id = $6)
      AND (previous.id IS NULL OR (u.recorded_at, u.id COLLATE "C") < (previous.recorded_at, previous.id COLLATE "C"))
      ORDER BY u.recorded_at DESC, u.id COLLATE "C" DESC LIMIT $4`, [visible, versionId ?? null, after, limit, at, projectId ?? null]);
    return Promise.all(rows.map(async (row) => projectUpdate(row, books.book(row.document_id), await filterEvidence(publishing, db, actor, row.evidence), books.exact(row.document_id, row.version_id))));
  });
}

export function recordProgressUpdate(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions' | 'projects' | 'sponsoredGrants'>, pool: Pool, actor: Principal, documentId: string, input: UpdateInput, key: string, at = new Date(), channel?: OperationChannel) {
  const title = input.title.trim(), note = input.note.trim();
  if (!title || !note) throw invalid('Enter a title and note for the update.');
  let book: Book;
  let grant: GrantAuthority | undefined;
  let edition: Edition | undefined;
  return commitIntent<ProgressUpdate>(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'recordProgressUpdate', targetId: documentId,
    normalizedInput: { ...input, title, note }, idempotencyKey: key,
  }, {
    async authorize(transaction, replay) {
      const books = await progressBooks(publishing, transaction, actor, 'progress:update', at);
      book = updateBook(books, actor, documentId, 'progress:update');
      grant = selectRecordAuthority(actor, 'progress:update', documentId, book.team_id, book.visibility, replay?.sponsorId);
      await requireActiveGrant(publishing, transaction, actor, grant);
      edition = books.exact(documentId, input.versionId);
      if (!edition) throw unavailableRecord();
      if (!books.effectiveHistory(documentId).some(({ id }) => id === input.versionId)) throw invalid('Choose an edition that has taken effect.');
      if ((await filterEvidence(publishing, transaction, actor, input.evidence)).length !== input.evidence.length) throw unavailableRecord();
      if (input.projectId && book.document_type !== 'strategy') throw invalid('Only strategy updates can cite a project.');
      if (replay?.sourceProject) {
        await requireReadableProject(publishing, transaction, actor, replay.sourceProject.projectId, at);
        const readable = await progressBooks(publishing, transaction, actor, 'progress:read', at);
        const current = updateBook(readable, actor, documentId, 'progress:read');
        if (!readable.exact(current.id, replay.versionId)) throw unavailableRecord();
      }
    },
    async execute(transaction) {
      let sourceTitle: string | null = null;
      if (input.projectId) {
        // Linking, archiving and reporting serialize on the same workspace project row.
        const project = await lockProject(publishing, transaction, actor, input.projectId);
        await requireReadableProject(publishing, transaction, actor, input.projectId, at);
        if (project.state !== 'active' || (await findProjectLink(transaction, input.projectId, documentId))?.state !== 'linked') {
          throw conflict('The selected project must be active and linked to this strategy.');
        }
        sourceTitle = project.title;
      }
      const { rows: [row] } = await transaction.query<UpdateRow>(`INSERT INTO progress_updates
        (id, document_id, version_id, title, note, evidence, recorded_at, actor_id, sponsor_id, grant_id, recorded_via, project_id, project_title)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [`update_${randomUUID()}`, documentId, input.versionId, title, note, JSON.stringify(input.evidence), at, actor.id,
        grant?.sponsorId ?? null, grant?.id ?? null, channel ?? null, input.projectId ?? null, sourceTitle]);
      return projectUpdate(row, book, input.evidence, edition);
    },
    workEvent: (update) => ({ event: 'progress_update.recorded', documentId, sponsorId: update.sponsorId, result: 'recorded',
      target: { kind: 'progress_update', id: update.id, versionId: update.versionId },
      notice: { topic: 'progress_update', title: update.title, path: update.path, capability: 'progress:read' } }),
  });
}

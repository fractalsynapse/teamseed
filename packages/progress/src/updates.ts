import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { requireActiveGrant, selectRecordAuthority, type GrantAuthority } from '../../access/src/agent-grants.ts';
import { invalid, membershipPage, type Executor, type PageInput } from '../../access/src/membership/records.ts';
import type { Principal } from '../../access/src/principal.ts';
import { progressUpdateCitation, progressUpdatesPath } from '../../contracts/src/progress-links.ts';
import { filterEvidence, type Evidence } from '../../governance/src/argument-records.ts';
import type { Book, BookSnapshot } from '../../knowledge/src/books.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { hasProgressAccess, progressBooks, type ProgressCapability } from './records.ts';

type DocumentType = 'goal' | 'strategy';
type UpdateInput = { versionId: string; title: string; note: string; evidence: Evidence[] };
export type ProgressUpdate = UpdateInput & { id: string; documentId: string; documentType: DocumentType;
  actorId: string; sponsorId: string | null; recordedAt: string; path: string; citationUri: string };
type UpdateRow = { id: string; document_id: string; version_id: string; title: string; note: string; evidence: Evidence[];
  actor_id: string; sponsor_id: string | null; recorded_at: Date };
type UpdateFilter = PageInput & { documentId?: string; versionId?: string };

function updateBook(books: BookSnapshot, actor: Principal, id: string, capability: ProgressCapability) {
  const book = books.book(id);
  if (!hasProgressAccess(actor, book, capability)) throw unavailableRecord();
  return book;
}

function projectUpdate(row: UpdateRow, book: Book, evidence: Evidence[]): ProgressUpdate {
  const documentType = book.document_type as DocumentType;
  return { id: row.id, documentId: row.document_id, documentType, versionId: row.version_id,
    title: row.title, note: row.note, evidence, actorId: row.actor_id, sponsorId: row.sponsor_id,
    recordedAt: row.recorded_at.toISOString(), path: progressUpdatesPath(documentType, book.id, { updateId: row.id }),
    citationUri: progressUpdateCitation(book.id, row.id) };
}

export async function getProgressUpdate(db: Executor, actor: Principal, documentId: string, id: string, at = new Date()) {
  const books = await progressBooks(db, actor, 'progress:read', at);
  const book = updateBook(books, actor, documentId, 'progress:read');
  const { rows: [row] } = await db.query<UpdateRow>(`SELECT u.* FROM progress_updates u JOIN governance_adoptions a ON a.version_id = u.version_id
    WHERE u.id = $1 AND u.document_id = $2 AND a.effective_at <= $3`, [id, documentId, at]);
  if (!row || !books.exact(documentId, row.version_id)) throw unavailableRecord();
  return projectUpdate(row, book, await filterEvidence(db, actor, row.evidence));
}

export async function listProgressUpdates(db: Executor, actor: Principal, input: UpdateFilter, at = new Date()) {
  const { documentId, versionId } = input;
  if (versionId && !documentId) throw new OperationProblem(400, 'invalid_request', 'An edition filter requires a document.');
  const books = await progressBooks(db, actor, 'progress:read', at);
  if (versionId && !books.exact(documentId!, versionId)) throw unavailableRecord();
  const visible = documentId ? [updateBook(books, actor, documentId, 'progress:read').id]
    : [...books.books.values()].filter((book) => hasProgressAccess(actor, book, 'progress:read')).map(({ id }) => id);
  return membershipPage(db, actor, input, ['progress-updates', documentId ?? null, versionId ?? null, visible, actor.grants ?? []], async (after, limit) => {
    const { rows } = await db.query<UpdateRow>(`SELECT u.* FROM progress_updates u JOIN governance_adoptions a ON a.version_id = u.version_id
      LEFT JOIN progress_updates previous ON previous.id = $3 AND previous.document_id = ANY($1::text[])
      WHERE u.document_id = ANY($1::text[]) AND ($2::text IS NULL OR u.version_id = $2) AND a.effective_at <= $5
      AND (previous.id IS NULL OR (u.recorded_at, u.id COLLATE "C") < (previous.recorded_at, previous.id COLLATE "C"))
      ORDER BY u.recorded_at DESC, u.id COLLATE "C" DESC LIMIT $4`, [visible, versionId ?? null, after, limit, at]);
    return Promise.all(rows.map(async (row) => projectUpdate(row, books.book(row.document_id), await filterEvidence(db, actor, row.evidence))));
  });
}

export function recordProgressUpdate(pool: Pool, actor: Principal, documentId: string, input: UpdateInput, key: string, at = new Date()) {
  const title = input.title.trim(), note = input.note.trim();
  if (!title || !note) throw invalid('Enter a title and note for the update.');
  let book: Book;
  let grant: GrantAuthority | undefined;
  return commitIntent<ProgressUpdate>(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'recordProgressUpdate', targetId: documentId,
    normalizedInput: { ...input, title, note }, idempotencyKey: key,
  }, {
    async authorize(transaction, replay) {
      const books = await progressBooks(transaction, actor, 'progress:update', at);
      book = updateBook(books, actor, documentId, 'progress:update');
      grant = selectRecordAuthority(actor, 'progress:update', documentId, book.team_id, book.visibility, replay?.sponsorId);
      await requireActiveGrant(transaction, actor, grant);
      if (!books.exact(documentId, input.versionId)) throw unavailableRecord();
      if (!books.effectiveHistory(documentId).some(({ id }) => id === input.versionId)) throw invalid('Choose an edition that has taken effect.');
      if ((await filterEvidence(transaction, actor, input.evidence)).length !== input.evidence.length) throw unavailableRecord();
    },
    async execute(transaction) {
      const { rows: [row] } = await transaction.query<UpdateRow>(`INSERT INTO progress_updates
        (id, document_id, version_id, title, note, evidence, recorded_at, actor_id, sponsor_id, grant_id)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [`update_${randomUUID()}`, documentId, input.versionId, title, note, JSON.stringify(input.evidence), at, actor.id,
        grant?.sponsorId ?? null, grant?.id ?? null]);
      return projectUpdate(row, book, input.evidence);
    },
    workEvent: (update) => ({ event: 'progress_update.recorded', documentId, sponsorId: update.sponsorId, result: 'recorded',
      target: { kind: 'progress_update', id: update.id, versionId: update.versionId },
      notice: { topic: 'progress_update', title: update.title, path: update.path, capability: 'progress:read' } }),
  });
}

import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Principal } from '../../access/src/principal.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import { readBooks, type Book, type BookSnapshot } from '../../knowledge/src/books.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import type { Executor } from '../../access/src/membership/records.ts';
import type { OperationChannel } from '../../runtime/src/operations.ts';

export type MeasureRow = {
  id: string; document_id: string; title: string; unit: string;
  reporting_source_label: string | null; measurement_instructions: string | null;
  registered_via: OperationChannel | null;
};
export type ProgressCapability = 'progress:read' | 'progress:manage' | 'progress:update';

export function hasProgressAccess(actor: Principal, book: Book, capability: ProgressCapability) {
  return (book.document_type === 'strategy' || book.document_type === 'goal') && scopedCapability(actor, capability, book.team_id);
}

export function progressBooks(publishing: Pick<PublishingDataAccess, 'versions'>, db: Executor, actor: Principal, capability: ProgressCapability, at = new Date(), cutoff?: string) {
  return readBooks(publishing, db, { ...actor, operationCapability: capability }, at, cutoff);
}

export function progressStrategy(books: BookSnapshot, actor: Principal, id: string, capability: ProgressCapability) {
  const book = books.book(id);
  if (book.document_type !== 'strategy' || !hasProgressAccess(actor, book, capability)) throw unavailableRecord();
  return book;
}

export async function readMeasure(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, id: string, capability: ProgressCapability, at = new Date(), cutoff?: string) {
  const { rows: [measure] } = await db.query<MeasureRow>(`SELECT m.* FROM strategy_measures m
    JOIN ${publishing.readProjection('document')} b ON b.id = m.document_id WHERE m.id = $1 AND b.workspace_id = $2`, [id, actor.workspaceId]);
  if (!measure) throw unavailableRecord();
  const books = await progressBooks(publishing, db, actor, capability, at, cutoff);
  const book = progressStrategy(books, actor, measure.document_id, capability);
  return { measure, book, books };
}

export function admittedVersions(books: BookSnapshot, documentId: string) {
  return books.effectiveHistory(documentId).map(({ id }) => id);
}

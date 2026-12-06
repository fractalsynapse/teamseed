import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import type { DraftReviewContext, Edition } from './books.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';

export type AuthorizeDraftReview = (db: Pick<Pool, 'query'>, author: Principal, documentId: string,
  context: DraftReviewContext, mode: 'save' | 'read') => Promise<void>;

export async function readableDraftReview(db: Pick<Pool, 'query'>, author: Principal, edition: Edition, authorize: AuthorizeDraftReview) {
  const context = edition.content.draftReviewContext;
  if (!context || author.kind !== 'human' || edition.author_id !== author.id || edition.effectiveAt || edition.review_visible) return undefined;
  try {
    await authorize(db, author, edition.document_id, context, 'read');
    return context;
  } catch (error) {
    if (error instanceof OperationProblem && error.status === 404) return undefined;
    throw error;
  }
}

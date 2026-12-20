import { type WorkspaceNoticePolicy } from '@fractalsynapse/treeseed/workspace/notice-workflow';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { scopedCapability } from '../../access/src/authority.ts';
import { accountMemberships } from '../../access/src/membership/memberships.ts';
import { membershipPageErrors, type Executor } from '../../access/src/membership/records.ts';
import type { Principal } from '../../access/src/principal.ts';
import { ballotById } from '../../governance/src/ballot-records.ts';
import { readAuthorizedDecision } from '../../governance/src/decision-records.ts';
import { getProposal } from '../../governance/src/proposal-records.ts';
import { readBooks, type BookSnapshot } from '../../knowledge/src/books.ts';
import { getProgressUpdate } from '../../progress/src/updates.ts';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { noticeTopics, workEventNoticeSource, type NoticeTopic } from '../../runtime/src/work-events.ts';

import { agentDraftAttribution } from './agent-draft.ts';

type NoticeRow = { id: string; notice_topic: NoticeTopic; notice_title: string; notice_path: string; occurred_at: Date;
  target_id: string; document_id: string | null; version_id: string | null; recipient_capability: string | null; read_at: Date | null };
export type CooperativeNoticePage = { items: ReturnType<typeof project>[]; nextCursor: string | null };
function project(row: NoticeRow, books: BookSnapshot) {
  const candidate = row.document_id && row.version_id && ['proposal', 'ballot', 'decision'].includes(row.notice_topic)
    ? books.exact(row.document_id, row.version_id) : undefined;
  const agentDraft = candidate && row.notice_topic === 'proposal' ? agentDraftAttribution(candidate) : undefined;
  return { id: row.id, topic: row.notice_topic, title: row.notice_title, path: row.notice_path,
    createdAt: row.occurred_at.toISOString(), readAt: row.read_at?.toISOString() ?? null,
    ...(candidate ? { candidateNumber: candidate.number } : {}), ...(agentDraft ? { agentDraft } : {}) };
}

async function permittedNotice(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions' | 'notices'>, db: Executor, actor: Principal, row: NoticeRow, books: BookSnapshot) {
  const book = row.document_id ? books.books.get(row.document_id) : undefined;
  if (row.document_id && !book) return false;
  if (row.recipient_capability && !scopedCapability(actor, row.recipient_capability, book?.team_id ?? null)) return false;
  try {
    switch (row.notice_topic) {
      case 'progress_update': await getProgressUpdate(publishing, db, actor, row.document_id!, row.target_id, books.at); break;
      case 'proposal': await getProposal(publishing, db, actor, row.target_id, row.version_id ?? undefined, books.at); break;
      case 'ballot': await ballotById(publishing, db, actor, row.target_id, 'ballots:read', books.at); break;
      case 'decision': await readAuthorizedDecision(publishing, db, actor, row.target_id, books.at); break;
      case 'publication': return Boolean(book && scopedCapability(actor, 'knowledge:read', book.team_id)
        && row.version_id && books.exact(book.id, row.version_id));
      case 'membership': return (await accountMemberships(db, actor)).some(({ id }) => id === row.target_id);
    }
    return true;
  } catch (error) {
    if (error instanceof OperationProblem && error.status === 404) return false;
    throw error;
  }
}

export function cooperativeNoticePolicy(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions' | 'notices'>):
WorkspaceNoticePolicy<Principal, NoticeTopic, NoticeRow, ReturnType<typeof project>> {
  return {
    topics: noticeTopics, source: workEventNoticeSource,
    authorizePreferences(actor: Principal) {
      if (!actor.capabilities.includes('account:write')) throw unavailableRecord();
    },
    async resolve(db, actor) {
      const books = await readBooks(publishing, db, actor, new Date());
      return {
        visible: row => permittedNotice(publishing, db, actor, row, books),
        project: row => project(row, books),
      };
    },
    pageErrors: membershipPageErrors,
    unavailable: unavailableRecord,
    unreadUnavailable: () => new OperationProblem(503, 'unavailable', 'The unread notice count is unavailable.'),
    conflict: message => new IdempotencyConflict(message),
  };
}

import { workspaceNotices } from '@fractalsynapse/treeseed/workspace/notice-workflow';
import { noticePreferences } from '@fractalsynapse/treeseed/workspace/notice-preferences';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { scopedCapability } from '../../access/src/authority.ts';
import { accountMemberships } from '../../access/src/membership/memberships.ts';
import { membershipPageErrors, type Executor, type PageInput } from '../../access/src/membership/records.ts';
import type { Principal } from '../../access/src/principal.ts';
import { ballotById } from '../../governance/src/ballot-records.ts';
import { readAuthorizedDecision } from '../../governance/src/decision-records.ts';
import { getProposal } from '../../governance/src/proposal-records.ts';
import { readBooks, type BookSnapshot } from '../../knowledge/src/books.ts';
import { getProgressUpdate } from '../../progress/src/updates.ts';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { noticeTopics, type NoticeTopic } from '../../runtime/src/work-events.ts';

import { agentDraftAttribution } from './agent-draft.ts';

type NoticeRow = { id: string; notice_topic: NoticeTopic; notice_title: string; notice_path: string; occurred_at: Date;
  target_id: string; document_id: string | null; version_id: string | null; recipient_capability: string | null; read_at: Date | null };
export type NoticePreferences = { enabledTopics: NoticeTopic[] };
function project(row: NoticeRow, books: BookSnapshot) {
  const candidate = row.document_id && row.version_id && ['proposal', 'ballot', 'decision'].includes(row.notice_topic)
    ? books.exact(row.document_id, row.version_id) : undefined;
  const agentDraft = candidate && row.notice_topic === 'proposal' ? agentDraftAttribution(candidate) : undefined;
  return { id: row.id, topic: row.notice_topic, title: row.notice_title, path: row.notice_path,
    createdAt: row.occurred_at.toISOString(), readAt: row.read_at?.toISOString() ?? null,
    ...(candidate ? { candidateNumber: candidate.number } : {}), ...(agentDraft ? { agentDraft } : {}) };
}

const preferenceStore = noticePreferences('notice_preferences', noticeTopics);

export function getNoticePreferences(db: Executor, actor: Principal): Promise<NoticePreferences> {
  return preferenceStore.read(db, actor.workspaceId, actor.id);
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

const noticeScope = `e.workspace_id = $1 AND e.delivered_at IS NOT NULL AND e.notice_topic = ANY($3::text[])
  AND (e.recipient_id IS NULL OR e.recipient_id = $2)`;

export function cooperativeNoticeWorkflow(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions' | 'notices'>) {
  return workspaceNotices(publishing, {
    topics: noticeTopics,
    preferences: 'notice_preferences',
    readMarks: 'notice_reads',
    authorizePreferences(actor: Principal) {
      if (!actor.capabilities.includes('account:write')) throw unavailableRecord();
    },
    async resolve(db, actor, enabledTopics) {
      const books = await readBooks(publishing, db, actor, new Date());
      return {
        async query({ after, limit, unreadOnly, id }) {
          const { rows } = await db.query<NoticeRow>(`SELECT e.*, r.read_at FROM work_events e
            LEFT JOIN ${publishing.readProjection('noticeRead')} r ON r.event_id = e.id AND r.participant_id = $2
            LEFT JOIN work_events previous ON previous.id = $4 AND previous.workspace_id = $1
            WHERE ${noticeScope} AND (NOT $6::boolean OR r.read_at IS NULL)
              AND (previous.id IS NULL OR (e.occurred_at, e.id COLLATE "C") < (previous.occurred_at, previous.id COLLATE "C"))
              AND ($7::text IS NULL OR e.id = $7)
            ORDER BY e.occurred_at DESC, e.id COLLATE "C" DESC LIMIT $5`,
          [actor.workspaceId, actor.id, enabledTopics, after, limit, unreadOnly, id ?? null]);
          return rows;
        },
        visible: row => permittedNotice(publishing, db, actor, row, books),
        project: row => project(row, books),
      };
    },
    pageErrors: membershipPageErrors,
    unavailable: unavailableRecord,
    unreadUnavailable: () => new OperationProblem(503, 'unavailable', 'The unread notice count is unavailable.'),
    conflict: message => new IdempotencyConflict(message),
  });
}

type NoticeData = Parameters<typeof cooperativeNoticeWorkflow>[0];

export function saveNoticePreferences(publishing: NoticeData, pool: Pool, actor: Principal, input: NoticePreferences, key: string) {
  return cooperativeNoticeWorkflow(publishing).save(pool, actor, input, key);
}
export function listNotices(publishing: NoticeData, db: Executor, actor: Principal, input: PageInput) {
  return cooperativeNoticeWorkflow(publishing).list(db, actor, input);
}
export function unreadNoticeCount(publishing: NoticeData, db: Executor, actor: Principal) {
  return cooperativeNoticeWorkflow(publishing).unread(db, actor);
}
export function markNoticeRead(publishing: NoticeData, pool: Pool, actor: Principal, id: string, key: string) {
  return cooperativeNoticeWorkflow(publishing).markRead(pool, actor, id, key);
}

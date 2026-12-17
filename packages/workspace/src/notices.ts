import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { scopedCapability } from '../../access/src/authority.ts';
import { accountMemberships } from '../../access/src/membership/memberships.ts';
import { membershipPage, type Executor, type PageInput } from '../../access/src/membership/records.ts';
import type { Principal } from '../../access/src/principal.ts';
import { ballotById } from '../../governance/src/ballot-records.ts';
import { readAuthorizedDecision } from '../../governance/src/decision-records.ts';
import { getProposal } from '../../governance/src/proposal-records.ts';
import { readBooks, type BookSnapshot } from '../../knowledge/src/books.ts';
import { getProgressUpdate } from '../../progress/src/updates.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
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

export async function getNoticePreferences(db: Executor, actor: Principal): Promise<NoticePreferences> {
  const { rows: [row] } = await db.query<{ enabled_topics: NoticeTopic[] }>(`SELECT enabled_topics FROM notice_preferences
    WHERE workspace_id = $1 AND participant_id = $2`, [actor.workspaceId, actor.id]);
  return { enabledTopics: row?.enabled_topics ?? [...noticeTopics] };
}

export function saveNoticePreferences(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, actor: Principal, input: NoticePreferences, key: string) {
  const enabledTopics = noticeTopics.filter((topic) => input.enabledTopics.includes(topic));
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, targetId: actor.id, operationId: 'saveNoticePreferences',
    normalizedInput: { enabledTopics }, idempotencyKey: key,
  }, {
    async authorize() { if (!actor.capabilities.includes('account:write')) throw unavailableRecord(); },
    async execute(transaction) {
      await transaction.query(`INSERT INTO notice_preferences (workspace_id, participant_id, enabled_topics)
        VALUES ($1,$2,$3) ON CONFLICT (workspace_id, participant_id) DO UPDATE SET enabled_topics = EXCLUDED.enabled_topics`,
      [actor.workspaceId, actor.id, enabledTopics]);
      return { enabledTopics };
    },
  });
}

async function permittedNotice(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, row: NoticeRow, books: BookSnapshot) {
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

const noticeSelect = `SELECT e.*, r.read_at FROM work_events e LEFT JOIN notice_reads r ON r.event_id = e.id AND r.participant_id = $2`;
const noticeScope = `e.workspace_id = $1 AND e.delivered_at IS NOT NULL AND e.notice_topic = ANY($3::text[])
  AND (e.recipient_id IS NULL OR e.recipient_id = $2)`;

async function noticeReader(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal) {
  const { enabledTopics } = await getNoticePreferences(db, actor);
  const books = await readBooks(publishing, db, actor, new Date());
  async function read(after: string, limit: number, unreadOnly: boolean) {
    const items: ReturnType<typeof project>[] = [];
    while (items.length < limit) {
      const { rows }: { rows: NoticeRow[] } = await db.query<NoticeRow>(`${noticeSelect}
        LEFT JOIN work_events previous ON previous.id = $4 AND previous.workspace_id = $1
        WHERE ${noticeScope} AND (NOT $6::boolean OR r.read_at IS NULL) AND (previous.id IS NULL OR (e.occurred_at, e.id COLLATE "C") < (previous.occurred_at, previous.id COLLATE "C"))
        ORDER BY e.occurred_at DESC, e.id COLLATE "C" DESC LIMIT $5`, [actor.workspaceId, actor.id, enabledTopics, after, limit, unreadOnly]);
      for (const row of rows) {
        if (await permittedNotice(publishing, db, actor, row, books)) items.push(project(row, books));
        if (items.length === limit) break;
      }
      if (rows.length < limit) break;
      after = rows[rows.length - 1].id;
    }
    return items;
  }
  return { enabledTopics, read };
}

export async function listNotices(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal, input: PageInput) {
  const { enabledTopics, read } = await noticeReader(publishing, db, actor);
  return membershipPage(db, actor, input, ['notices', enabledTopics], (after, limit) => read(after, limit, false));
}

export async function unreadNoticeCount(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions'>, db: Executor, actor: Principal) {
  try {
    const { read } = await noticeReader(publishing, db, actor);
    const batchSize = 100;
    let after = '';
    let count = 0;
    for (;;) {
      const batch = await read(after, batchSize, true);
      count += batch.length;
      if (batch.length < batchSize) return count;
      after = batch[batch.length - 1].id;
    }
  } catch (error) {
    console.error('Could not read the unread notice count.', error);
    throw new OperationProblem(503, 'unavailable', 'The unread notice count is unavailable.');
  }
}

export function markNoticeRead(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'readProjection' | 'versions'>, pool: Pool, actor: Principal, id: string, key: string) {
  let notice: NoticeRow;
  let books: BookSnapshot;
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, targetId: id, operationId: 'markNoticeRead', normalizedInput: {}, idempotencyKey: key,
  }, {
    async authorize(transaction) {
      const { enabledTopics } = await getNoticePreferences(transaction, actor);
      const { rows: [row] } = await transaction.query<NoticeRow>(`${noticeSelect} WHERE ${noticeScope} AND e.id = $4`,
        [actor.workspaceId, actor.id, enabledTopics, id]);
      if (!row) throw unavailableRecord();
      books = await readBooks(publishing, transaction, actor, new Date());
      if (!await permittedNotice(publishing, transaction, actor, row, books)) throw unavailableRecord();
      notice = row;
    },
    async execute(transaction) {
      const { rows: [read] } = await transaction.query<{ read_at: Date }>(`INSERT INTO notice_reads (event_id, participant_id) VALUES ($1,$2)
        ON CONFLICT (event_id, participant_id) DO UPDATE SET read_at = notice_reads.read_at RETURNING read_at`, [id, actor.id]);
      return project({ ...notice, read_at: read.read_at }, books);
    },
  });
}

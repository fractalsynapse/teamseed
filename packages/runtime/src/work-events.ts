import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';

export const noticeTopics = ['proposal', 'ballot', 'decision', 'publication', 'progress_update', 'membership'] as const;
export type NoticeTopic = typeof noticeTopics[number];
export type WorkEvent = {
  event: string;
  target: { kind: 'document' | 'proposal' | 'decision' | 'ballot' | 'publication' | 'measure' | 'observation' | 'progress_update'
    | 'membership' | 'invitation' | 'representation' | 'authority_grant' | 'agent_grant' | 'identity_connection' | 'chamber'
    | 'membership_organization' | 'project'; id: string; versionId?: string | null };
  documentId?: string;
  sponsorId?: string | null;
  result: string;
  chamberName?: string;
  notice?: { topic: NoticeTopic; title: string; path: string; recipientId?: string | null; capability?: string };
};

export async function appendWorkEvent(db: Pick<Pool, 'query'>, workspaceId: string, actorId: string, work: WorkEvent) {
  const { event, target, documentId, sponsorId, result, notice } = work;
  await db.query(`INSERT INTO work_events (id, workspace_id, event, target_kind, target_id, version_id, document_id,
    actor_id, sponsor_id, result, notice_topic, notice_title, notice_path, recipient_id, recipient_capability, chamber_name)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
  [`event_${randomUUID()}`, workspaceId, event, target.kind, target.id, target.versionId ?? null, documentId ?? null,
    actorId, sponsorId ?? null, result, notice?.topic ?? null, notice?.title ?? null, notice?.path ?? null,
    notice?.recipientId ?? null, notice?.capability ?? null, work.chamberName ?? null]);
}

export async function projectPendingNotices(db: Pick<Pool, 'query'>, workspaceId: string) {
  const { rowCount } = await db.query(`WITH pending AS (
      SELECT id FROM work_events WHERE workspace_id = $1 AND notice_topic IS NOT NULL AND delivered_at IS NULL
      ORDER BY occurred_at, id COLLATE "C" LIMIT 50 FOR UPDATE SKIP LOCKED
    ) UPDATE work_events SET delivered_at = clock_timestamp() FROM pending WHERE work_events.id = pending.id`, [workspaceId]);
  return rowCount ?? 0;
}

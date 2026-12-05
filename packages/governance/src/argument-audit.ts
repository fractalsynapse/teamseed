import type { Principal } from '../../access/src/principal.ts';
import { membershipPage, type PageInput } from '../../access/src/membership/records.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import { scopedCapability } from '../../access/src/authority.ts';
import type { WorkEvent } from '../../runtime/src/work-events.ts';
import { canWriteProposal, type Executor } from './proposal-records.ts';

type AuditRow = { id: string; target_kind: WorkEvent['target']['kind'] | 'argument' | 'argument_comment'; target_id: string; version_id: string | null;
  actor_id: string; sponsor_id: string | null; event: string; result: string; recorded_at: Date; reason: string | null };

export async function listAuditEvents(db: Executor, actor: Principal, input: PageInput) {
  const books = await readBooks(db, actor, new Date());
  const bookIds = [...books.books.values()].filter((book) => canWriteProposal(actor, book, 'audit:read')).map(({ id }) => id);
  const publicationScope = scopedCapability(actor, 'audit:read', null);
  return membershipPage(db, actor, input, ['audit', bookIds, publicationScope], async (after, limit) => {
    const { rows } = await db.query<AuditRow>(`WITH moderation AS (
        SELECT id, 'argument' AS target_kind, argument_id AS target_id, argument_revision_id, actor_id, visibility, reason, recorded_at
        FROM proposal_argument_moderation
        UNION ALL SELECT id, 'argument_comment', comment_id, argument_revision_id, actor_id, visibility, reason, recorded_at
        FROM proposal_argument_thread_moderation
      ), events AS (
        SELECT m.id, m.target_kind, m.target_id, m.argument_revision_id AS version_id, m.actor_id, NULL::text AS sponsor_id, m.recorded_at, m.reason,
          m.target_kind || '.visibility_changed' AS event, m.visibility AS result
        FROM moderation m JOIN proposal_argument_revisions r ON r.id = m.argument_revision_id
        JOIN proposal_arguments a ON a.id = r.argument_id JOIN proposals p ON p.id = a.proposal_id
        WHERE p.workspace_id = $1 AND p.document_id = ANY($2::text[])
        UNION ALL
        SELECT e.id, 'publication', p.id, p.version_id, e.actor_id, NULL, e.recorded_at, e.reason, 'publication.' || e.operation, e.operation
        FROM publication_audit e JOIN publications p ON p.id = e.publication_id WHERE p.workspace_id = $1 AND $5::boolean
        UNION ALL
        SELECT id, target_kind, target_id, version_id, actor_id, sponsor_id, occurred_at, NULL, event, result
        FROM work_events WHERE workspace_id = $1 AND target_kind <> 'publication'
        AND (document_id = ANY($2::text[]) OR (document_id IS NULL AND $5::boolean))
      ) SELECT e.* FROM events e LEFT JOIN events previous ON previous.id = $3
      WHERE (previous.id IS NULL OR (e.recorded_at, e.id COLLATE "C") < (previous.recorded_at, previous.id COLLATE "C"))
      ORDER BY e.recorded_at DESC, e.id COLLATE "C" DESC LIMIT $4`, [actor.workspaceId, bookIds, after, limit, publicationScope]);
    return rows.map((row) => ({ id: row.id, event: row.event, result: row.result,
      target: { kind: row.target_kind, id: row.target_id, ...(row.version_id ? { versionId: row.version_id } : {}) },
      actorId: row.actor_id, ...(row.reason ? { reason: row.reason } : {}),
      onBehalfOfId: row.sponsor_id, occurredAt: row.recorded_at.toISOString() }));
  });
}

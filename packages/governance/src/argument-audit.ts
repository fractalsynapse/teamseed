import type { Principal } from '../../access/src/principal.ts';
import { membershipPage, type PageInput } from '../../access/src/membership/records.ts';
import { readBooks } from '../../knowledge/src/books.ts';
import type { Visibility } from './argument-records.ts';
import { canWriteProposal, type Executor } from './proposal-records.ts';

type ModerationEvent = { id: string; argument_id: string; argument_revision_id: string; actor_id: string; visibility: Visibility; recorded_at: Date };

export async function listAuditEvents(db: Executor, actor: Principal, input: PageInput) {
  const books = await readBooks(db, actor, new Date());
  const bookIds = [...books.books.values()].filter((book) => canWriteProposal(actor, book, 'audit:read')).map(({ id }) => id);
  return membershipPage(db, actor, input, ['argument-audit'], async (after, limit) => {
    const { rows } = await db.query<ModerationEvent>(`SELECT m.* FROM proposal_argument_moderation m
      JOIN proposal_arguments a ON a.id = m.argument_id JOIN proposals p ON p.id = a.proposal_id
      LEFT JOIN proposal_argument_moderation previous ON previous.id = $3
      WHERE p.workspace_id = $1 AND p.document_id = ANY($2::text[])
      AND (previous.id IS NULL OR (m.recorded_at, m.id COLLATE "C") < (previous.recorded_at, previous.id COLLATE "C"))
      ORDER BY m.recorded_at DESC, m.id COLLATE "C" DESC LIMIT $4`, [actor.workspaceId, bookIds, after, limit]);
    return rows.map((row) => ({ id: row.id, event: 'argument.visibility_changed', result: row.visibility,
      target: { kind: 'argument', id: row.argument_id, versionId: row.argument_revision_id }, actorId: row.actor_id,
      onBehalfOfId: null, occurredAt: row.recorded_at.toISOString() }));
  });
}

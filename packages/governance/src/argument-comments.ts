import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { participantName } from '../../access/src/local-accounts.ts';
import { membershipPage, requireReason, type ChamberClass, type PageInput } from '../../access/src/membership/records.ts';
import { matchesReaderPassage, type PassageAnchor } from '../../knowledge/src/reader-markdown.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { argumentById, proposalDiscussion, readVisibleArgument, type Visibility } from './argument-records.ts';
import { checkWritableRevision, lockArgumentForWriter } from './argument-writes.ts';
import type { Executor } from './proposal-records.ts';

type CommentInput = { argumentRevisionId: string; bodyMarkdown: string; parentId?: string; anchor?: PassageAnchor };
type ThreadInput = { argumentRevisionId: string; reason: string; visibility: Visibility; expectedVisibility: Visibility };
type CommentRow = { id: string; argument_revision_id: string; parent_id: string | null; root_id: string; author_id: string;
  author_class: ChamberClass | null; body_markdown: string; anchor: PassageAnchor | null; visibility: Visibility;
  author_chamber_name: string | null; author_display_name: string | null;
  root_visibility: Visibility; created_at: Date; reply_count: number };

const selectComments = `SELECT c.*, root.visibility AS root_visibility,
    (SELECT count(*)::int FROM proposal_argument_comments reply WHERE reply.parent_id = c.id) AS reply_count
  FROM proposal_argument_comments c JOIN proposal_argument_comments root ON root.id = c.root_id`;

async function labelComments(data: Pick<PublishingDataAccess, 'workspaces'>, db: Executor, workspace: string, rows: CommentRow[]) {
  const labels = await data.workspaces.participantDisplayNames(db, workspace, rows.map(row => row.author_id));
  return rows.map(row => ({ ...row, author_display_name: labels.get(row.author_id) ?? null }));
}

function projectComment(row: CommentRow, moderator: boolean, showAuthor = true) {
  const showAttribution = showAuthor && row.root_visibility === 'visible';
  const authorLabel = showAttribution ? row.author_display_name ?? participantName(row.author_id) : undefined;
  return { id: row.id, argumentRevisionId: row.argument_revision_id, parentId: row.parent_id, replyCount: row.reply_count,
    authorId: row.author_id, ...(row.author_class ? { authorClass: row.author_class } : {}), bodyMarkdown: row.body_markdown,
    ...(authorLabel && { authorLabel }),
    ...(showAttribution && row.author_chamber_name && { authorChamberName: row.author_chamber_name }),
    createdAt: row.created_at.toISOString(), ...(row.anchor ? { anchor: row.anchor } : {}),
    ...(moderator ? { visibility: row.root_visibility } : {}) };
}

async function commentById(db: Executor, revisionId: string, commentId: string, moderator: boolean) {
  const { rows: [row] } = await db.query<CommentRow>(`${selectComments} WHERE c.argument_revision_id = $1
    AND c.id = $2 AND ($3::boolean OR root.visibility = 'visible')`, [revisionId, commentId, moderator]);
  if (!row) throw unavailableRecord();
  return row;
}

export async function listArgumentComments(publishing: Pick<PublishingDataAccess, 'versions' | 'workspaces'>, db: Executor, actor: Principal, proposalId: string, argumentId: string,
  input: PageInput & { argumentRevisionId: string; parentId?: string }) {
  const { moderator, row: argument } = await readVisibleArgument(publishing, db, actor, proposalId, argumentId, input.argumentRevisionId);
  if (input.parentId) await commentById(db, input.argumentRevisionId, input.parentId, moderator);
  return membershipPage(db, actor, input,
    ['argument-comments', proposalId, argumentId, input.argumentRevisionId, input.parentId ?? null, moderator, actor.grants ?? []],
    async (after, limit) => {
      const { rows } = await db.query<CommentRow>(`${selectComments}
        JOIN proposal_argument_revisions revision ON revision.id = c.argument_revision_id
        JOIN proposal_arguments argument ON argument.id = revision.argument_id
        LEFT JOIN proposal_argument_comments previous ON previous.id = $4
        WHERE c.argument_revision_id = $1 AND c.parent_id IS NOT DISTINCT FROM $2::text
        AND ($3::boolean OR (root.visibility = 'visible' AND argument.visibility = 'visible'))
        AND (previous.id IS NULL OR (c.created_at, c.id COLLATE "C") > (previous.created_at, previous.id COLLATE "C"))
        ORDER BY c.created_at ASC, c.id COLLATE "C" ASC LIMIT $5`,
      [input.argumentRevisionId, input.parentId ?? null, moderator, after, limit]);
      return (await labelComments(publishing, db, actor.workspaceId, rows)).map((row) => projectComment(row, moderator, argument.visibility === 'visible'));
    });
}

export async function postArgumentComment(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions' | 'workspaces'>, pool: Pool, actor: Principal, proposalId: string, argumentId: string, input: CommentInput, key: string) {
  const bodyMarkdown = input.bodyMarkdown.trim();
  if (!bodyMarkdown) throw new OperationProblem(422, 'invalid_input', 'Enter a comment.');
  return commitIntent<ReturnType<typeof projectComment>>(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'postArgumentComment',
    targetId: argumentId, idempotencyKey: key, normalizedInput: { ...input, bodyMarkdown, proposalId } }, {
    async authorize(transaction, replay) {
      await lockArgumentForWriter(publishing, transaction, actor, proposalId, argumentId);
      if (replay) await commentById(transaction, input.argumentRevisionId, replay.id, false);
    },
    async execute(transaction) {
      const context = await lockArgumentForWriter(publishing, transaction, actor, proposalId, argumentId);
      checkWritableRevision(context, input.argumentRevisionId);
      const { anchor } = input;
      if (anchor && (input.parentId || anchor.sourceType !== 'argument' || anchor.sourceId !== argumentId
        || anchor.versionId !== input.argumentRevisionId || !matchesReaderPassage(context.row.body_markdown, anchor))) {
        throw new OperationProblem(422, 'invalid_input', 'Select wording from this exact argument revision when starting a thread.');
      }
      const parent = input.parentId ? await commentById(transaction, input.argumentRevisionId, input.parentId, false) : undefined;
      const id = `comment_${randomUUID()}`;
      await transaction.query(`INSERT INTO proposal_argument_comments
        (id, argument_revision_id, parent_id, root_id, author_id, author_class, author_chamber_name, body_markdown, anchor)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [id, input.argumentRevisionId, parent?.id ?? null, parent?.root_id ?? id,
        actor.id, context.member.authorClass, context.member.authorChamberName, bodyMarkdown, anchor ? JSON.stringify(anchor) : null]);
      const [comment] = await labelComments(publishing, transaction, actor.workspaceId, [await commentById(transaction, input.argumentRevisionId, id, false)]);
      return projectComment(comment, false);
    },
  });
}

export async function moderateArgumentThread(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions' | 'workspaces'>, pool: Pool, actor: Principal, proposalId: string, argumentId: string,
  commentId: string, input: ThreadInput, key: string) {
  const reason = requireReason(input.reason);
  async function lockThread(transaction: Executor) {
    if (actor.kind !== 'human') throw unavailableRecord();
    await proposalDiscussion(publishing, transaction, actor, proposalId, 'arguments:moderate', true);
    await argumentById(transaction, proposalId, argumentId, true, input.argumentRevisionId);
    const record = await commentById(transaction, input.argumentRevisionId, commentId, true);
    if (record.parent_id) throw unavailableRecord();
    return record;
  }
  return commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'moderateArgumentThread',
    targetId: commentId, idempotencyKey: key, normalizedInput: { ...input, reason, proposalId, argumentId } }, {
    async authorize(transaction) { await lockThread(transaction); },
    async execute(transaction) {
      const record = await lockThread(transaction);
      if (record.visibility !== input.expectedVisibility || record.visibility === input.visibility)
        throw new OperationProblem(409, 'transition_conflict', 'This thread’s visibility changed. Reload and review the thread before continuing.');
      const at = new Date();
      await transaction.query('UPDATE proposal_argument_comments SET visibility = $2 WHERE id = $1', [commentId, input.visibility]);
      await transaction.query(`INSERT INTO proposal_argument_thread_moderation
        (id, argument_revision_id, comment_id, actor_id, visibility, reason, recorded_at, previous_visibility) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [`audit_${randomUUID()}`, input.argumentRevisionId, commentId, actor.id, input.visibility, reason, at, record.visibility]);
      return { commentId, argumentRevisionId: input.argumentRevisionId, recordedAt: at.toISOString(), visibility: input.visibility };
    },
  });
}

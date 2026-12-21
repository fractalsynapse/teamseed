import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { requireReason, type ChamberClass } from '../../access/src/membership/records.ts';
import { matchesReaderPassage, type PassageAnchor } from '../../knowledge/src/reader-markdown.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { activeArgumentMember, argumentById, discussionSources, filterEvidence, projectArgument, labelArguments, proposalDiscussion,
  visibleArgument, type ArgumentRow, type Evidence, type Visibility } from './argument-records.ts';

type ArgumentInput = { candidateVersionId: string; position: ArgumentRow['position']; title: string; bodyMarkdown: string;
  evidence: Evidence[]; anchor?: PassageAnchor };
type Wording = Pick<ArgumentInput, 'title' | 'bodyMarkdown' | 'evidence'>;
type RevisionInput = Wording & { expectedArgumentRevisionId: string };
type UpvoteInput = { argumentRevisionId: string; upvoted: boolean };

function normalizeWording(input: Wording) {
  const title = input.title.trim();
  const bodyMarkdown = input.bodyMarkdown.trim();
  if (!title || !bodyMarkdown) throw new OperationProblem(422, 'invalid_input', 'Enter an argument title and the full argument.');
  return { title, bodyMarkdown, evidence: input.evidence };
}

async function validateEvidence(publishing: Pick<PublishingDataAccess, 'versions'>, transaction: PoolClient, actor: Principal, evidence: Evidence[]) {
  if ((await filterEvidence(publishing, transaction, actor, evidence)).length !== evidence.length) throw unavailableRecord();
}

async function recordRevision(transaction: PoolClient, argumentId: string, number: number, wording: Wording) {
  await transaction.query(`INSERT INTO proposal_argument_revisions (id, argument_id, revision, title, body_markdown, evidence)
    VALUES ($1,$2,$3,$4,$5,$6)`, [`argrev_${randomUUID()}`, argumentId, number, wording.title, wording.bodyMarkdown, JSON.stringify(wording.evidence)]);
}

export async function postArgument(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions' | 'workspaces'>, pool: Pool, actor: Principal, proposalId: string, input: ArgumentInput, key: string) {
  const wording = normalizeWording(input);
  let authorClass: ChamberClass | null = null;
  let authorChamberName: string | null = null;
  return commitIntent<ReturnType<typeof projectArgument>>(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'postArgument', targetId: proposalId, idempotencyKey: key,
    normalizedInput: { ...input, ...wording },
  }, {
    async authorize(transaction, replay) {
      if (actor.kind !== 'human') throw unavailableRecord();
      const { moderator, book } = await proposalDiscussion(publishing, transaction, actor, proposalId, 'arguments:post', true);
      if (replay && !moderator && (await argumentById(transaction, proposalId, replay.id)).visibility === 'restricted') throw unavailableRecord();
      if (replay?.anchor && !(await discussionSources(publishing, transaction, actor, book.id, input.candidateVersionId))
        .some(({ id }) => id === replay.anchor?.versionId)) throw unavailableRecord();
      await validateEvidence(publishing, transaction, actor, wording.evidence);
      const member = await activeArgumentMember(transaction, actor);
      if (!member) throw unavailableRecord();
      authorClass = member.authorClass;
      authorChamberName = member.authorChamberName;
    },
    async execute(transaction) {
      const { proposal } = await proposalDiscussion(publishing, transaction, actor, proposalId, 'arguments:post', true);
      if (proposal.state !== 'deliberation' || proposal.candidate_version_id !== input.candidateVersionId)
        throw new OperationProblem(409, 'transition_conflict', 'Open the active candidate before posting an argument.');
      const { anchor } = input;
      if (anchor) {
        const sources = await discussionSources(publishing, transaction, actor, proposal.document_id, input.candidateVersionId);
        const edition = anchor.sourceType === 'document' && anchor.sourceId === proposal.document_id
          ? sources.find(({ id }) => id === anchor.versionId) : undefined;
        if (!edition || !matchesReaderPassage(edition.content.bodyMarkdown, anchor))
          throw new OperationProblem(422, 'invalid_input', 'Select wording from the exact candidate or its governing base.');
      }
      const id = `arg_${randomUUID()}`;
      await transaction.query(`INSERT INTO proposal_arguments (id, proposal_id, candidate_version_id, position, author_id, author_class, author_chamber_name, anchor)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [id, proposalId, input.candidateVersionId, input.position, actor.id, authorClass,
        authorChamberName, anchor ? JSON.stringify(anchor) : null]);
      await recordRevision(transaction, id, 1, wording);
      const [argument] = await labelArguments(publishing, transaction, actor.workspaceId, [await argumentById(transaction, proposalId, id)]);
      return projectArgument(argument);
    },
  });
}

export async function lockArgumentForWriter(publishing: Pick<PublishingDataAccess, 'versions'>, transaction: PoolClient, actor: Principal, proposalId: string, argumentId: string) {
  const member = await activeArgumentMember(transaction, actor);
  if (!member) throw unavailableRecord();
  const { proposal } = await proposalDiscussion(publishing, transaction, actor, proposalId, 'arguments:post', true);
  const row = await argumentById(transaction, proposalId, argumentId, true);
  if (row.visibility !== 'visible') throw unavailableRecord();
  return { proposal, row, member };
}

export function checkWritableRevision({ proposal, row }: Awaited<ReturnType<typeof lockArgumentForWriter>>, revisionId: string) {
  if (proposal.state !== 'deliberation' || proposal.candidate_version_id !== row.candidate_version_id || row.revision_id !== revisionId) {
    throw new OperationProblem(409, 'transition_conflict', 'Open the current argument revision on the active candidate before proceeding.');
  }
}

export async function setArgumentUpvote(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions'>, pool: Pool, actor: Principal, proposalId: string, argumentId: string, input: UpvoteInput, key: string) {
  return commitIntent(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'setArgumentUpvote',
    targetId: argumentId, idempotencyKey: key, normalizedInput: { ...input, proposalId } }, {
    async authorize(transaction) { await lockArgumentForWriter(publishing, transaction, actor, proposalId, argumentId); },
    async execute(transaction) {
      checkWritableRevision(await lockArgumentForWriter(publishing, transaction, actor, proposalId, argumentId), input.argumentRevisionId);
      const params = [input.argumentRevisionId, actor.id];
      if (input.upvoted) await transaction.query('INSERT INTO proposal_argument_upvotes VALUES ($1,$2) ON CONFLICT DO NOTHING', params);
      else await transaction.query('DELETE FROM proposal_argument_upvotes WHERE argument_revision_id = $1 AND participant_id = $2', params);
      const row = await argumentById(transaction, proposalId, argumentId);
      return { argumentId, argumentRevisionId: row.revision_id, upvoted: input.upvoted, upvoteCount: row.upvote_count };
    },
  });
}

export async function reviseArgument(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions' | 'workspaces'>, pool: Pool, actor: Principal, proposalId: string, argumentId: string, input: RevisionInput, key: string) {
  const wording = normalizeWording(input);
  return commitIntent<ReturnType<typeof projectArgument>>(publishing, pool, { workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'reviseArgument',
    targetId: argumentId, idempotencyKey: key, normalizedInput: { ...input, ...wording, proposalId } }, {
    async authorize(transaction, replay) {
      const { row, proposal } = await lockArgumentForWriter(publishing, transaction, actor, proposalId, argumentId);
      if (row.author_id !== actor.id) throw unavailableRecord();
      if (replay?.anchor && !(await discussionSources(publishing, transaction, actor, proposal.document_id, row.candidate_version_id))
        .some(({ id }) => id === replay.anchor?.versionId)) throw unavailableRecord();
      await validateEvidence(publishing, transaction, actor, wording.evidence);
    },
    async execute(transaction) {
      const context = await lockArgumentForWriter(publishing, transaction, actor, proposalId, argumentId);
      checkWritableRevision(context, input.expectedArgumentRevisionId);
      await recordRevision(transaction, argumentId, context.row.revision + 1, wording);
      const [argument] = await labelArguments(publishing, transaction, actor.workspaceId, [await argumentById(transaction, proposalId, argumentId)]);
      return visibleArgument(publishing, transaction, actor, argument, context.proposal.document_id);
    },
  });
}

export async function moderateArgument(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions'>, pool: Pool, actor: Principal, proposalId: string, argumentId: string, input: { reason: string; visibility: Visibility }, key: string, at?: Date) {
  const reason = requireReason(input.reason);
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'moderateArgument', targetId: argumentId, idempotencyKey: key,
    normalizedInput: { ...input, proposalId, reason },
  }, {
    async authorize(transaction) {
      if (actor.kind !== 'human') throw unavailableRecord();
      await proposalDiscussion(publishing, transaction, actor, proposalId, 'arguments:moderate', true);
      await argumentById(transaction, proposalId, argumentId, true);
    },
    async execute(transaction) {
      const record = await argumentById(transaction, proposalId, argumentId, true);
      if (record.visibility === input.visibility) throw new OperationProblem(409, 'transition_conflict', 'The argument already has that visibility.');
      const recordedAt = at ?? new Date();
      await transaction.query('UPDATE proposal_arguments SET visibility = $2 WHERE id = $1', [argumentId, input.visibility]);
      await transaction.query(`INSERT INTO proposal_argument_moderation
        (id, argument_id, argument_revision_id, actor_id, visibility, reason, recorded_at, previous_visibility)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [`audit_${randomUUID()}`, argumentId, record.revision_id, actor.id, input.visibility, reason, recordedAt, record.visibility]);
      return { argumentId, visibility: input.visibility, recordedAt: recordedAt.toISOString() };
    },
  });
}

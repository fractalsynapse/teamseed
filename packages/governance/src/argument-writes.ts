import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { Principal } from '../../access/src/principal.ts';
import { accountMemberships } from '../../access/src/membership/memberships.ts';
import { requireReason, type ChamberClass } from '../../access/src/membership/records.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { argumentById, filterEvidence, projectArgument, proposalDiscussion, type ArgumentRow, type Evidence, type Visibility } from './argument-records.ts';

type ArgumentInput = { candidateVersionId: string; position: ArgumentRow['position']; title: string; bodyMarkdown: string; evidence: Evidence[] };

export async function postArgument(pool: Pool, actor: Principal, proposalId: string, input: ArgumentInput, key: string) {
  const title = input.title.trim();
  const bodyMarkdown = input.bodyMarkdown.trim();
  let authorClass: ChamberClass | null = null;
  if (!title || !bodyMarkdown) throw new OperationProblem(422, 'invalid_input', 'Enter an argument title and the full argument.');
  return commitIntent<ReturnType<typeof projectArgument>>(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'postArgument', targetId: proposalId, idempotencyKey: key,
    normalizedInput: { ...input, title, bodyMarkdown },
  }, {
    async authorize(transaction, replay) {
      if (actor.kind !== 'human') throw unavailableRecord();
      const { moderator } = await proposalDiscussion(transaction, actor, proposalId, 'arguments:post', true);
      if (replay && !moderator && (await argumentById(transaction, proposalId, replay.id)).visibility === 'restricted') throw unavailableRecord();
      if ((await filterEvidence(transaction, actor, input.evidence)).length !== input.evidence.length) throw unavailableRecord();
      const classes = [...new Set((await accountMemberships(transaction, actor)).filter(({ state }) => state === 'active').map((record) => record.class))];
      if (!classes.length) throw unavailableRecord();
      authorClass = classes.length === 1 ? classes[0] : null;
    },
    async execute(transaction) {
      const { proposal } = await proposalDiscussion(transaction, actor, proposalId, 'arguments:post', true);
      if (proposal.state !== 'deliberation' || proposal.candidate_version_id !== input.candidateVersionId)
        throw new OperationProblem(409, 'transition_conflict', 'Open the active candidate before posting an argument.');
      const id = `arg_${randomUUID()}`;
      await transaction.query(`INSERT INTO proposal_arguments (id, proposal_id, candidate_version_id, position, author_id, author_class)
        VALUES ($1,$2,$3,$4,$5,$6)`, [id, proposalId, input.candidateVersionId, input.position, actor.id, authorClass]);
      await transaction.query(`INSERT INTO proposal_argument_revisions (id, argument_id, revision, title, body_markdown, evidence)
        VALUES ($1,$2,1,$3,$4,$5)`, [`argrev_${randomUUID()}`, id, title, bodyMarkdown, JSON.stringify(input.evidence)]);
      return projectArgument(await argumentById(transaction, proposalId, id));
    },
  });
}

export async function moderateArgument(pool: Pool, actor: Principal, proposalId: string, argumentId: string, input: { reason: string; visibility: Visibility }, key: string) {
  const reason = requireReason(input.reason);
  return commitIntent(pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'moderateArgument', targetId: argumentId, idempotencyKey: key,
    normalizedInput: { ...input, proposalId, reason },
  }, {
    async authorize(transaction) {
      if (actor.kind !== 'human') throw unavailableRecord();
      await proposalDiscussion(transaction, actor, proposalId, 'arguments:moderate', true);
      await argumentById(transaction, proposalId, argumentId, true);
    },
    async execute(transaction) {
      const record = await argumentById(transaction, proposalId, argumentId, true);
      if (record.visibility === input.visibility) throw new OperationProblem(409, 'transition_conflict', 'The argument already has that visibility.');
      const at = new Date();
      await transaction.query('UPDATE proposal_arguments SET visibility = $2 WHERE id = $1', [argumentId, input.visibility]);
      await transaction.query(`INSERT INTO proposal_argument_moderation (id, argument_id, argument_revision_id, actor_id, visibility, reason, recorded_at)
        VALUES ($1,$2,$3,$4,$5,$6,$7)`, [`audit_${randomUUID()}`, argumentId, record.revision_id, actor.id, input.visibility, reason, at]);
      return { argumentId, visibility: input.visibility, recordedAt: at.toISOString() };
    },
  });
}

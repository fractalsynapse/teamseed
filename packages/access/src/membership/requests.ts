import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { readBooks } from '../../../knowledge/src/books.ts';
import { commitIntent } from '../../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import type { Principal } from '../principal.ts';
import { membershipById, projectMembership } from './memberships.ts';
import { conflict, invalid, type ChamberClass } from './records.ts';

type Request = { class: ChamberClass; organizationId?: string; statement: string; evidence?: { type: string; id: string; versionId?: string }[] };

export async function requestMembership(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'versions'>, pool: Pool, actor: Principal, input: Request, key: string, now: Date) {
  if (input.class !== 'investor') throw new OperationProblem(403, 'not_authorized', 'This membership is managed by its designated source.');
  const statement = input.statement.trim();
  const organization = input.organizationId ?? null;
  if (!statement) throw invalid('Enter the admission information requested by the inviter.');
  const evidence = input.evidence ?? [];
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'requestMembership', targetId: organization ?? actor.id,
    idempotencyKey: key, normalizedInput: { ...input, organization, statement, evidence },
  }, {
    async authorize(transaction) {
      const { rowCount } = await transaction.query(`SELECT 1 FROM memberships m WHERE m.workspace_id = $1 AND m.participant_id = $2
        AND m.organization_id IS NOT DISTINCT FROM $3 AND m.class = 'investor' AND EXISTS (
          SELECT 1 FROM membership_invitations i WHERE i.accepted_membership_id = m.id AND i.state = 'accepted'
        )`, [actor.workspaceId, actor.id, organization]);
      if (!rowCount) throw unavailableRecord();
      if (!evidence.length) return;
      const books = await readBooks(publishing, transaction, actor, now);
      for (const target of evidence) {
        if (target.type !== 'document' || !actor.capabilities.includes('knowledge:read')) throw unavailableRecord();
        books.book(target.id);
        if (target.versionId && !books.exact(target.id, target.versionId)) throw unavailableRecord();
      }
    },
    async execute(transaction) {
      const { rows: [member] } = await transaction.query<{ id: string }>(`SELECT id FROM memberships WHERE workspace_id = $1 AND participant_id = $2
        AND organization_id IS NOT DISTINCT FROM $3 AND class = 'investor' AND state = 'pending' FOR UPDATE`, [actor.workspaceId, actor.id, organization]);
      if (!member) throw conflict('Admission information can only be updated while a decision is pending.');
      await transaction.query(`INSERT INTO membership_request_evidence (membership_id, participant_id, statement, evidence)
        VALUES ($1,$2,$3,$4) ON CONFLICT (membership_id, participant_id) DO UPDATE
        SET statement = EXCLUDED.statement, evidence = EXCLUDED.evidence, recorded_at = now()`, [member.id, actor.id, statement, JSON.stringify(evidence)]);
      return projectMembership(await membershipById(transaction, actor.workspaceId, member.id));
    },
  });
}

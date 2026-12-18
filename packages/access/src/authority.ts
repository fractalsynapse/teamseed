import { capabilityGrantStore, scopedCapability, withCapabilityGrants, type CapabilityGrant } from '@fractalsynapse/treeseed/workspace/capability-grants';
export { scopedCapability } from '@fractalsynapse/treeseed/workspace/capability-grants';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { checkRevision, conflict, membershipPage, requireReason, type Executor, type PageInput, type ReasonedRevision } from './membership/records.ts';
import { namedChoices, namedChoice, type ChoiceQuery } from './named-choices.ts';
import { localAccounts, participantName } from './local-accounts.ts';
import type { Principal } from './principal.ts';
import { teamGrantCapabilities, workspaceGrantCapabilities } from './authority-capabilities.ts';
import { getTeam } from '../../workspace/src/teams.ts';

const store = capabilityGrantStore();
const project = (row: CapabilityGrant) => ({ id: row.id, participantId: row.participant_id, teamId: row.team_id, capabilities: row.capabilities,
  revision: row.revision, state: row.revoked_at ? 'revoked' : 'active' });

export function canReadProposalReview(actor: Principal, teamId: string | null) {
  return actor.kind === 'human' && (scopedCapability(actor, 'proposals:review', teamId)
    || (teamId !== null && actor.teamCapabilities?.[teamId]?.includes('proposals:read_review') === true));
}

export function authorityDelegationOptions(actor: Principal, teamId: string | null) {
  if (actor.kind !== 'human' || !scopedCapability(actor, 'authority:admin', null)) throw unavailableRecord();
  if (teamId) getTeam(actor, teamId);
  const supported = teamId ? teamGrantCapabilities : workspaceGrantCapabilities;
  return { capabilities: [...supported].filter((capability) => scopedCapability(actor, capability, teamId)).sort() };
}

export async function effectiveAuthority(db: Executor, principal: Principal) {
  return withCapabilityGrants(principal, await store.active(db, principal.workspaceId, principal.id));
}

export async function listAuthorityGrants(db: Executor, actor: Principal, input: PageInput & { participantId?: string }) {
  return membershipPage(db, actor, input, ['authority', input.participantId ?? null], async (after, limit) => {
    return (await store.list(db, actor.workspaceId, after, limit, input.participantId)).map(project);
  });
}

export function listAuthorityParticipantOptions(db: Executor, actor: Principal,
  input: ChoiceQuery & { participantId?: string; purpose: 'filter' | 'grant' }) {
  return namedChoices(db, actor, input, ['authority-participants', input.purpose], input.participantId, async () => {
    const { rows } = await db.query<{ participant_id: string; display_name: string | null }>(input.purpose === 'grant'
      ? 'SELECT id AS participant_id, display_name FROM workspace_participants WHERE workspace_id=$1'
      : `SELECT DISTINCT g.participant_id, p.display_name FROM authority_grants g
         LEFT JOIN workspace_participants p ON (p.id,p.workspace_id)=(g.participant_id,g.workspace_id) WHERE g.workspace_id=$1`, [actor.workspaceId]);
    const people = new Map(rows.map(row => [row.participant_id, row.display_name]));
    if (input.purpose === 'grant' && actor.workspaceId === process.env.TEAMSEED_DEMO_WORKSPACE_ID) {
      for (const id of Object.keys(localAccounts)) if (!people.has(id)) people.set(id, null);
    }
    return [...people].flatMap(([id, label]) => {
      const displayName = label ?? participantName(id);
      return displayName ? [namedChoice(id, displayName, { id, displayName })] : [];
    });
  });
}

type GrantInput = { participantId: string; teamId?: string; capabilities: string[]; reason: string };

export async function createAuthorityGrant(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, actor: Principal, input: GrantInput, key: string) {
  const teamId = input.teamId ?? null;
  const reason = requireReason(input.reason);
  const capabilities = [...input.capabilities].sort();
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'createAuthorityGrant', targetId: input.participantId, idempotencyKey: key,
    normalizedInput: { ...input, teamId, capabilities, reason },
  }, {
    async authorize(transaction) {
      const fixture = actor.workspaceId === process.env.TEAMSEED_DEMO_WORKSPACE_ID && participantName(input.participantId);
      const { rowCount } = await transaction.query('SELECT 1 FROM workspace_participants WHERE workspace_id=$1 AND id=$2',
        [actor.workspaceId, input.participantId]);
      if (!fixture && !rowCount) throw unavailableRecord();
      const allowed = authorityDelegationOptions(actor, teamId).capabilities;
      if (capabilities.some((capability) => !allowed.includes(capability))) {
        throw new OperationProblem(403, 'not_authorized', 'This operator cannot delegate the selected capabilities in this scope.');
      }
    },
    async execute(transaction) {
      const row = await store.create(transaction, { workspace: actor.workspaceId, participant: input.participantId,
        team: teamId, capabilities, actor: actor.id, reason });
      return project(row);
    },
    workEvent: (grant) => ({ event: 'authority_grant.created', target: { kind: 'authority_grant', id: grant.id }, result: grant.state }),
  });
}

async function authorityById(db: Executor, workspace: string, id: string) {
  const row = await store.lock(db, workspace, id);
  if (!row) throw unavailableRecord();
  return row;
}

export async function revokeAuthorityGrant(publishing: Pick<PublishingDataAccess, 'commitIntent'>, pool: Pool, actor: Principal, id: string, input: ReasonedRevision, key: string) {
  const reason = requireReason(input.reason);
  return commitIntent(publishing, pool, {
    workspaceId: actor.workspaceId, actorId: actor.id, operationId: 'revokeAuthorityGrant', targetId: id, idempotencyKey: key, normalizedInput: { ...input, reason },
  }, {
    async authorize(transaction) { await authorityById(transaction, actor.workspaceId, id); },
    async execute(transaction) {
      const active = await authorityById(transaction, actor.workspaceId, id);
      checkRevision(active.revision, input.expectedRevision);
      if (active.revoked_at) throw conflict('This authority grant was already revoked.');
      const row = await store.revoke(transaction, id, actor.id, reason);
      return project(row);
    },
    workEvent: (grant) => ({ event: 'authority_grant.revoked', target: { kind: 'authority_grant', id: grant.id }, result: grant.state }),
  });
}

import { scopedCapability, withCapabilityGrants } from '@fractalsynapse/treeseed/workspace/capability-grants';
export { scopedCapability } from '@fractalsynapse/treeseed/workspace/capability-grants';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { conflict, invalid, membershipPageErrors, type Executor, type PageInput } from './membership/records.ts';
import { namedChoices, namedChoice, type ChoiceQuery } from './named-choices.ts';
import { localAccounts, participantName } from './local-accounts.ts';
import type { Principal } from './principal.ts';
import { teamGrantCapabilities, workspaceGrantCapabilities } from './authority-capabilities.ts';
import { teamDirectory } from '../../workspace/src/teams.ts';
import { capabilityGrantWorkflow, type CapabilityGrantInput, type ReasonedRevision } from '@fractalsynapse/treeseed/workspace/capability-grant-workflow';
import { appendWorkEvent } from '../../runtime/src/work-events.ts';

export function canReadProposalReview(actor: Principal, teamId: string | null) {
  return actor.kind === 'human' && (scopedCapability(actor, 'proposals:review', teamId)
    || (teamId !== null && actor.teamCapabilities?.[teamId]?.includes('proposals:read_review') === true));
}

export async function authorityDelegationOptions(publishing: Pick<PublishingDataAccess, 'workspaces'>, db: Executor, actor: Principal, teamId: string | null) {
  if (actor.kind !== 'human' || !scopedCapability(actor, 'authority:admin', null)) throw unavailableRecord();
  if (teamId) await teamDirectory(publishing, db).get(actor, teamId);
  const supported = teamId ? teamGrantCapabilities : workspaceGrantCapabilities;
  return { capabilities: [...supported].filter((capability) => scopedCapability(actor, capability, teamId)).sort() };
}

export async function effectiveAuthority(publishing: Pick<PublishingDataAccess, 'capabilityGrants'>, db: Executor, principal: Principal) {
  return withCapabilityGrants(principal, await publishing.capabilityGrants.active(db, principal.workspaceId, principal.id));
}

export function listAuthorityParticipantOptions(publishing: Pick<PublishingDataAccess, 'workspaces'>, db: Executor, actor: Principal,
  input: ChoiceQuery & { participantId?: string; purpose: 'filter' | 'grant' }) {
  return namedChoices(publishing.workspaces, db, actor, input, ['authority-participants', input.purpose], input.participantId, async () => {
    const rows = await publishing.workspaces.participantChoices(db, actor.workspaceId, input.purpose === 'filter');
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

export function authorityGrants(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'workspaces' | 'capabilityGrants'>, pool: Pool) {
  const workflow = capabilityGrantWorkflow<Principal>(publishing.capabilityGrants, {
    async authorize(db, actor, recipient, team, capabilities) {
      const fixture = actor.workspaceId === process.env.TEAMSEED_DEMO_WORKSPACE_ID && participantName(recipient);
      if (!fixture && !await publishing.workspaces.participantExists(db, actor.workspaceId, recipient)) throw unavailableRecord();
      const { capabilities: allowed } = await authorityDelegationOptions(publishing, db, actor, team);
      if (capabilities.some(capability => !allowed.includes(capability))) {
        throw new OperationProblem(403, 'not_authorized', 'This operator cannot delegate the selected capabilities in this scope.');
      }
    },
    changed: (db, actor, grant, action) => appendWorkEvent(db, actor.workspaceId, actor.id, {
      event: `authority_grant.${action}`, target: { kind: 'authority_grant', id: grant.id }, result: grant.state,
    }),
    unavailable: unavailableRecord, invalid, conflict, pageErrors: membershipPageErrors,
    idempotencyConflict: message => new IdempotencyConflict(message),
  });
  return {
    unavailable: unavailableRecord,
    list: (actor: Principal, query: PageInput & { participantId?: string }) => workflow.list(pool, actor, query),
    participants: (actor: Principal, query: Parameters<typeof listAuthorityParticipantOptions>[3]) =>
      listAuthorityParticipantOptions(publishing, pool, actor, query),
    delegation: (actor: Principal, teamId: string | null) => authorityDelegationOptions(publishing, pool, actor, teamId),
    create: (actor: Principal, input: CapabilityGrantInput, key: string) => workflow.create(publishing, pool, actor, input, key),
    revoke: (actor: Principal, id: string, input: ReasonedRevision, key: string) => workflow.revoke(publishing, pool, actor, id, input, key),
  };
}

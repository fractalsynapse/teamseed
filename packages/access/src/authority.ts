import { scopedCapability, withCapabilityGrants } from '@fractalsynapse/treeseed/workspace/capability-grants';
export { scopedCapability } from '@fractalsynapse/treeseed/workspace/capability-grants';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { conflict, invalid, membershipPageErrors, type Executor } from './membership/records.ts';
import { namedChoiceErrors } from './named-choices.ts';
import { participantName } from './local-accounts.ts';
import type { ParticipantSource, Principal } from './principal.ts';
import { teamGrantCapabilities, workspaceGrantCapabilities } from './authority-capabilities.ts';
import { teamDirectory } from '../../workspace/src/teams.ts';
import type { CapabilityGrantExtension } from '@fractalsynapse/treeseed/workspace/capability-grant-operations';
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

export function cooperativeAuthorityPolicy(publishing: Pick<PublishingDataAccess, 'workspaces'>, directory?: ParticipantSource['directory']): CapabilityGrantExtension<Principal> {
  return {
    participantLabel: participantName,
    additionalParticipants: actor => directory?.(actor.workspaceId) ?? new Map(),
    invalidChoice: namedChoiceErrors.invalid,
    delegation: (db, actor, teamId) => authorityDelegationOptions(publishing, db, actor, teamId),
    async authorize(db, actor, recipient, team, capabilities) {
      if (!directory?.(actor.workspaceId).has(recipient) && !await publishing.workspaces.participantExists(db, actor.workspaceId, recipient)) throw unavailableRecord();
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
  };
}

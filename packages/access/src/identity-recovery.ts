import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { RecoveryPolicy, RecoveryProof, workspaceRecovery } from '@fractalsynapse/treeseed/identity/recovery';
import { sitePath } from '../../ui/src/site/routes.ts';
import { ballotParticipationPresent } from '../../governance/src/ballot-records.ts';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { participantName } from './local-accounts.ts';
import { conflict, invalid, membershipPageErrors, type Executor } from './membership/records.ts';
import type { Principal } from './principal.ts';
import { scopedCapability } from './authority.ts';
import { accountMemberships } from './membership/memberships.ts';
import { accountMembershipParticipation } from './membership/participation.ts';

type Choice = 'keep_separate' | 'refer_to_source';
export const recoveryKinds = ['membership_and_representation', 'ballot_eligibility_and_receipts', 'authority_and_agent_grants', 'document_ownership'] as const;
type Kind = typeof recoveryKinds[number];
type RecoveryService = ReturnType<typeof workspaceRecovery<Principal, Kind, Choice>>;
export type RecoveryList = Awaited<ReturnType<RecoveryService['list']>>;
export type RecoveryDetail = Omit<Awaited<ReturnType<RecoveryService['read']>>, 'proofs'> & {
  proofs: (Omit<Awaited<ReturnType<RecoveryService['read']>>['proofs'][number], 'accountSummary'> & { accountSummary?: Awaited<ReturnType<typeof projectProvenAccount>> })[];
};

export { freshAuthentication } from '@fractalsynapse/treeseed/identity/recovery';

export function cooperativeRecovery(data: Pick<PublishingDataAccess, 'versions' | 'participantGrantImpact'>): RecoveryPolicy<Principal, Kind, Choice> {
  return {
    categories: recoveryKinds,
    choices: ['keep_separate', 'refer_to_source'],
    mayAdminister: actor => actor.kind === 'human' && scopedCapability(actor, 'identity:admin', null),
    path: id => sitePath('admin-identity-recovery', { recoveryId: id }),
    unavailable: unavailableRecord, invalid, conflict, pageErrors: membershipPageErrors,
    idempotencyConflict: message => new IdempotencyConflict(message),
    projectAccount: projectProvenAccount,
    async impacts(db, workspace, participants) {
      const [{ rows: [row] }, ballots, grants, documents] = await Promise.all([
        db.query<{ present: boolean }>(`SELECT EXISTS (SELECT 1 FROM memberships WHERE workspace_id = $1 AND participant_id = ANY($2))
          OR EXISTS (SELECT 1 FROM membership_representations r JOIN memberships m ON m.id = r.membership_id
            WHERE m.workspace_id = $1 AND r.participant_id = ANY($2)) AS present`, [workspace, participants]),
        ballotParticipationPresent(data, db, workspace, participants),
        data.participantGrantImpact(db, workspace, participants),
        data.versions.authoredEditionsPresent(db, workspace, participants),
      ]);
      const values = [row.present, ballots, grants, documents];
      return recoveryKinds.map((kind, index) => ({ kind, state: values[index] ? 'present' : 'none' }));
    },
  };
}

async function projectProvenAccount(db: Executor, viewer: Principal, proof: RecoveryProof) {
  const displayName = participantName(proof.participant_id);
  if (!scopedCapability(viewer, 'membership:admin', null)) return displayName ? { displayName } : undefined;
  const holder = { ...viewer, id: proof.participant_id };
  const memberships = await accountMemberships(db, holder);
  const { membershipParticipation, membershipAffiliations } = await accountMembershipParticipation(db, holder, memberships);
  const capacities = new Map(membershipParticipation.map(({ membershipId, capacity }) => [membershipId, capacity]));
  const holdings = memberships.flatMap((membership) => {
    const capacity = capacities.get(membership.id);
    return capacity ? [{ class: membership.class, state: membership.state, capacity,
      ...(membership.organizationName && { organizationName: membership.organizationName }) }] : [];
  });
  for (const affiliation of membershipAffiliations) holdings.push({ class: affiliation.class, state: 'active',
    capacity: 'affiliation_only', organizationName: affiliation.organizationName });
  return { ...(displayName && { displayName }), holdings };
}

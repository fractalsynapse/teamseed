import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { latestMembershipOutcomes } from '../../access/src/membership/outcomes.ts';
import { accountMembershipParticipation } from '../../access/src/membership/participation.ts';
import { authorizedAffiliationActivity } from '../../access/src/membership/activity.ts';
import { identityOrganizationLabel, readAccount } from '../../access/src/identity-management.ts';
import type { Principal } from '../../access/src/principal.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { formerRepresentativeReceipts } from '../../governance/src/former-representative-receipts.ts';
import { unreadNoticeCount } from './notices.ts';

export async function workspaceSession(publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions' | 'workspaces' | 'identities' | 'notices' | 'commitIntent'>, pool: Pool, principal: Principal) {
  return inTransaction(pool, async (transaction) => {
    await transaction.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const account = await readAccount(publishing, transaction, principal);
    const active = account.identities.find(({ id }) => id === principal.sessionIdentityId);
    const identities = await Promise.all(account.identities.map(async (identity) => {
      const organizationLabel = identity.provider === 'platfolio' ? await identityOrganizationLabel(publishing, transaction, principal, identity.id) : undefined;
      return { ...identity, ...(organizationLabel ? { organizationLabel } : {}) };
    }));
    const [{ membershipParticipation, membershipAffiliations: affiliations }, membershipOutcomeLinks, unreadNotices] = await Promise.all([
      accountMembershipParticipation(transaction, principal, account.memberships),
      latestMembershipOutcomes(transaction, principal),
      unreadNoticeCount(publishing, transaction, principal),
    ]);
    const endedHoldings = affiliations.filter(({ representationEndedAt }) => representationEndedAt).map(({ membershipId }) => membershipId);
    const [activity, receipts] = await Promise.all([
      authorizedAffiliationActivity(transaction, principal, endedHoldings),
      formerRepresentativeReceipts(publishing, transaction, principal, endedHoldings),
    ]);
    const membershipAffiliations = affiliations.map((affiliation) => {
      const platfolioActivity = activity.get(affiliation.membershipId);
      const priorVoteReceipt = receipts.get(affiliation.membershipId);
      return { ...affiliation, ...(platfolioActivity && { platfolioActivity }), ...(priorVoteReceipt && { priorVoteReceipt }) };
    });
    return { ...account, identities, ...(active && { sessionIdentityId: active.id }),
      membershipParticipation, membershipAffiliations, membershipOutcomeLinks, unreadNoticeCount: unreadNotices };
  });
}

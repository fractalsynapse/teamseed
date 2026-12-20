import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { WorkspaceSessionProjection } from '@fractalsynapse/treeseed/identity/workspace-account';
import type { PoolClient } from 'pg';
import { latestMembershipOutcomes } from '../../access/src/membership/outcomes.ts';
import { accountMembershipParticipation } from '../../access/src/membership/participation.ts';
import { authorizedAffiliationActivity } from '../../access/src/membership/activity.ts';
import type { readCooperativeAccount } from '../../access/src/identity-management.ts';
import type { Principal } from '../../access/src/principal.ts';
import { formerRepresentativeReceipts } from '../../governance/src/former-representative-receipts.ts';
import type { Context } from 'cordis';
import type {} from '@fractalsynapse/treeseed/workspace/notice-operations';

export async function cooperativeSessionDetails(
  publishing: Pick<PublishingDataAccess, 'readProjection' | 'versions' | 'workspaces' | 'notices' | 'commitIntent'>,
  noticeFeed: Pick<Context['workspaceNoticeFeed'], 'unread'>, transaction: PoolClient, principal: Principal, account: Awaited<ReturnType<typeof readCooperativeAccount>>,
) {
  const [{ membershipParticipation, membershipAffiliations: affiliations }, membershipOutcomeLinks, unreadNotices] = await Promise.all([
    accountMembershipParticipation(transaction, principal, account.memberships),
    latestMembershipOutcomes(transaction, principal),
    noticeFeed.unread(transaction, principal as never),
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
  return { membershipParticipation, membershipAffiliations, membershipOutcomeLinks, unreadNoticeCount: unreadNotices };
}

export type CooperativeAccount = Awaited<ReturnType<typeof readCooperativeAccount>>;
export type CooperativeSession = WorkspaceSessionProjection<
  CooperativeAccount, Awaited<ReturnType<typeof cooperativeSessionDetails>>, { organizationLabel?: string }>;

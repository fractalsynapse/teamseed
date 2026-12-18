import type { BrowserSessionStorage } from '@fractalsynapse/treeseed/identity/browser-sessions';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import type { Pool } from 'pg';
import { sitePath } from '../../ui/src/site/routes.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { localAccounts, participantName, verifiedSubject, type IdentityProof, type IdentityProvider } from './local-accounts.ts';
import type { Principal } from './principal.ts';
import { accountMemberships } from './membership/memberships.ts';
import { readAccountActivity } from './membership/activity.ts';
import { accountRecoveries, mayProveRecovery } from './identity-recovery.ts';
import { requireInstallationWorkspace } from '../../runtime/src/installation.ts';

export async function readAccount(publishing: Pick<PublishingDataAccess, 'workspaces' | 'identities'>, pool: Pick<Pool, 'query'>, principal: Principal) {
  const displayName = principal.displayName ?? participantName(principal.id);
  if (!displayName) throw unavailableRecord();
  const identities = await publishing.identities.list(pool, principal.id);
  const memberships = await accountMemberships(pool, principal);
  const organizationName = (await requireInstallationWorkspace(publishing, pool)).name;
  return {
    participantId: principal.id, displayName, capabilities: principal.capabilities,
    identities: identities.map((item) => ({ id: item.id, provider: item.provider,
      label: item.provider === 'teamseed' ? organizationName : item.provider === 'platfolio' ? 'Platfolio' : item.provider,
      linkedAt: item.linked_at.toISOString() })),
    memberships, nextPath: sitePath('workspace'),
    platfolioActivity: await readAccountActivity(pool, principal.workspaceId, principal.id,
      identities.some(({ provider }) => provider === 'platfolio'), memberships.flatMap(({ activity }) => activity ? [activity] : [])),
    identityRecoveries: await accountRecoveries(pool, principal),
  };
}

export async function identityOrganizationLabel(publishing: Pick<PublishingDataAccess, 'readProjection'>, db: Pick<Pool, 'query'>, actor: Principal, identityId: string) {
  // The product source attests the current linked identity. Earlier evidence is insufficient after relinking.
  const { rows } = await db.query<{ name: string }>(`
    SELECT DISTINCT o.id, o.name FROM ${publishing.readProjection('linkedIdentity')} i
    JOIN verified_organization_roles v ON v.participant_id = i.participant_id
      AND v.revoked_at IS NULL AND v.verified_source = 'platfolio' AND v.verified_at >= i.linked_at
    JOIN membership_organizations o ON o.id = v.organization_id
    WHERE i.id = $1 AND i.participant_id = $2 AND i.provider = 'platfolio' AND i.revoked_at IS NULL
      AND o.workspace_id = $3
    LIMIT 2`, [identityId, actor.id, actor.workspaceId]);
  return rows.length === 1 ? rows[0].name : undefined;
}

const identityConflict = (message: string) => new OperationProblem(409, 'transition_conflict', message);
const accountPath = sitePath('account');

export async function beginIdentityLink(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'workspaces' | 'identities' | 'accountIntents'>, pool: Pool, principal: Principal, provider: IdentityProvider, idempotencyKey: string, recoveryId?: string) {
  if (!principal.csrfToken) throw unavailableRecord();
  const browserProof = principal.csrfToken;
  return commitIntent(publishing, pool, {
    workspaceId: principal.workspaceId, actorId: principal.id, operationId: recoveryId ? 'beginIdentityRecoveryProof' : 'beginIdentityLink',
    targetId: recoveryId ?? provider, idempotencyKey,
    normalizedInput: { provider, browserProof },
  }, {
    async authorize(transaction) {
      if (recoveryId) return mayProveRecovery(transaction, principal, recoveryId, provider);
      const account = await readAccount(publishing, transaction, principal);
      if (account.identities.some((identity) => identity.provider === provider)) throw identityConflict('This provider is already connected.');
    },
    async execute(transaction) {
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      const id = await publishing.accountIntents.createLink(transaction, { participantId: principal.id, provider, sessionProof: browserProof, expiresAt, recoveryId });
      return { expiresAt: expiresAt.toISOString(), nextPath: `${sitePath('sign-in')}?${new URLSearchParams({ provider, link: id })}` };
    },
  });
}

export async function completeIdentityLink(service: PublishingDataAccess['identities'], pool: Pool, principalId: string, provider: IdentityProvider, issuer: string, claims: IdentityProof) {
  const subject = verifiedSubject(provider, claims);
  if (!subject) return false;
  const anotherAccount = Object.values(localAccounts).find((account) => account.provider === provider && account.email === claims.email);
  if (anotherAccount && anotherAccount.username !== principalId) return false;

  return inTransaction(pool, async (transaction) => {
    await service.lockLinks(transaction, principalId);
    return Boolean(await service.insert(transaction, { participantId: principalId, provider, issuer, subject }, 'relink'));
  }).catch((failure: unknown) => {
    if ((failure as { code?: string })?.code === '23505') return false;
    throw failure;
  });
}

export async function unlinkIdentity(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'workspaces' | 'identities' | 'identityConnections'>, storage: BrowserSessionStorage, pool: Pool, principal: Principal, identityId: string, idempotencyKey: string) {
  return commitIntent(publishing, pool, {
    workspaceId: principal.workspaceId, actorId: principal.id, operationId: 'unlinkIdentity', targetId: identityId,
    idempotencyKey, normalizedInput: {},
  }, {
    async authorize(transaction) {
      await publishing.identities.lockLinks(transaction, principal.id);
      if (!await publishing.identities.owned(transaction, identityId, principal.id)) throw unavailableRecord();
    },
    async execute(transaction) {
      const account = await readAccount(publishing, transaction, principal);
      if (!account.identities.some((identity) => identity.id === identityId)) return account;
      const remaining = account.identities.filter((identity) => identity.id !== identityId);
      const verified = await publishing.identityConnections.lockVerifiedProviders(transaction, principal.workspaceId);
      if (!remaining.some(({ provider }) => provider === 'teamseed' || verified.includes(provider))) throw identityConflict('Keep at least one usable sign-in method.');
      await publishing.identities.revoke(transaction, identityId);
      await storage.revokeIdentity(transaction, identityId);
      return { ...await readAccount(publishing, transaction, principal), nextPath: accountPath };
    },
  });
}

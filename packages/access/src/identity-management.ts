import type { BrowserSessionStorage } from '@fractalsynapse/treeseed/identity/browser-sessions';
import type { PublishingDataAccess } from '@fractalsynapse/treeseed/publishing/data-access';
import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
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

export async function readAccount(publishing: Pick<PublishingDataAccess, 'workspaces'>, pool: Pick<Pool, 'query'>, principal: Principal) {
  const displayName = principal.displayName ?? participantName(principal.id);
  if (!displayName) throw unavailableRecord();
  const query = await pool.query<{ id: string; provider: IdentityProvider; linked_at: Date }>(`
    SELECT id, provider, linked_at FROM participant_identities WHERE participant_id = $1 AND revoked_at IS NULL AND NOT restore_detached ORDER BY provider, id
  `, [principal.id]);
  const memberships = await accountMemberships(pool, principal);
  const organizationName = (await requireInstallationWorkspace(publishing, pool)).name;
  return {
    participantId: principal.id, displayName, capabilities: principal.capabilities,
    identities: query.rows.map((item) => ({ id: item.id, provider: item.provider,
      label: item.provider === 'teamseed' ? organizationName : item.provider === 'platfolio' ? 'Platfolio' : item.provider,
      linkedAt: item.linked_at.toISOString() })),
    memberships, nextPath: sitePath('workspace'),
    platfolioActivity: await readAccountActivity(pool, principal.workspaceId, principal.id,
      query.rows.some(({ provider }) => provider === 'platfolio'), memberships.flatMap(({ activity }) => activity ? [activity] : [])),
    identityRecoveries: await accountRecoveries(pool, principal),
  };
}

export async function identityOrganizationLabel(db: Pick<Pool, 'query'>, actor: Principal, identityId: string) {
  // The product source attests the current linked identity. Earlier evidence is insufficient after relinking.
  const { rows } = await db.query<{ name: string }>(`
    SELECT DISTINCT o.id, o.name FROM participant_identities i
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

async function lockIdentities(transaction: PoolClient, participantId: string) {
  await transaction.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`identity-links:${participantId}`]);
}

export async function beginIdentityLink(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'workspaces'>, pool: Pool, principal: Principal, provider: IdentityProvider, idempotencyKey: string, recoveryId?: string) {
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
      const id = `link_${randomUUID()}`;
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      await transaction.query('DELETE FROM identity_link_intents WHERE expires_at <= now()');
      await transaction.query(`INSERT INTO identity_link_intents (id, participant_id, provider, session_proof, expires_at, recovery_id)
        VALUES ($1, $2, $3, $4, $5, $6)`, [id, principal.id, provider, browserProof, expiresAt, recoveryId ?? null]);
      return { expiresAt: expiresAt.toISOString(), nextPath: `${sitePath('sign-in')}?${new URLSearchParams({ provider, link: id })}` };
    },
  });
}

export async function consumeLinkIntent(pool: Pool, input: { id: string; participantId: string; provider: IdentityProvider; sessionProof: string }) {
  const { rows: [intent] } = await pool.query<{ recoveryId: string | null }>(`DELETE FROM identity_link_intents
    WHERE id = $1 AND participant_id = $2 AND provider = $3 AND session_proof = $4 AND expires_at > now() RETURNING recovery_id AS "recoveryId"`,
  [input.id, input.participantId, input.provider, input.sessionProof]);
  return intent;
}

export async function completeIdentityLink(pool: Pool, principalId: string, provider: IdentityProvider, issuer: string, claims: IdentityProof) {
  const subject = verifiedSubject(provider, claims);
  if (!subject) return false;
  const anotherAccount = Object.values(localAccounts).find((account) => account.provider === provider && account.email === claims.email);
  if (anotherAccount && anotherAccount.username !== principalId) return false;

  return inTransaction(pool, async (transaction) => {
    await lockIdentities(transaction, principalId);
    const { rowCount } = await transaction.query(`INSERT INTO participant_identities (id, participant_id, provider, issuer, subject)
      VALUES ($1, $2, $3, $4, $5) ON CONFLICT (issuer, subject) WHERE NOT restore_detached DO UPDATE SET revoked_at = NULL, linked_at = now()
      WHERE participant_identities.participant_id = EXCLUDED.participant_id AND participant_identities.provider = EXCLUDED.provider
        AND participant_identities.revoked_at IS NOT NULL`, [`identity_${randomUUID()}`, principalId, provider, issuer, subject]);
    return rowCount === 1;
  }).catch((failure: unknown) => {
    if ((failure as { code?: string })?.code === '23505') return false;
    throw failure;
  });
}

export async function unlinkIdentity(publishing: Pick<PublishingDataAccess, 'commitIntent' | 'workspaces'>, storage: BrowserSessionStorage, pool: Pool, principal: Principal, identityId: string, idempotencyKey: string) {
  return commitIntent(publishing, pool, {
    workspaceId: principal.workspaceId, actorId: principal.id, operationId: 'unlinkIdentity', targetId: identityId,
    idempotencyKey, normalizedInput: {},
  }, {
    async authorize(transaction) {
      await lockIdentities(transaction, principal.id);
      const { rowCount } = await transaction.query('SELECT 1 FROM participant_identities WHERE id = $1 AND participant_id = $2', [identityId, principal.id]);
      if (!rowCount) throw unavailableRecord();
    },
    async execute(transaction) {
      const account = await readAccount(publishing, transaction, principal);
      if (!account.identities.some((identity) => identity.id === identityId)) return account;
      const remaining = account.identities.filter((identity) => identity.id !== identityId);
      const { rows } = await transaction.query<{ provider: string }>(`SELECT provider FROM identity_connections
        WHERE workspace_id = $1 AND enabled AND state = 'verified' FOR SHARE`, [principal.workspaceId]);
      if (!remaining.some(({ provider }) => provider === 'teamseed' || rows.some(row => row.provider === provider))) throw identityConflict('Keep at least one usable sign-in method.');
      await transaction.query('UPDATE participant_identities SET revoked_at = now() WHERE id = $1', [identityId]);
      await storage.revokeIdentity(transaction, identityId);
      return { ...await readAccount(publishing, transaction, principal), nextPath: accountPath };
    },
  });
}

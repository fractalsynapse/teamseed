import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { sitePath } from '../../contracts/src/site.ts';
import { commitIntent } from '../../runtime/src/idempotency.ts';
import { inTransaction } from '../../runtime/src/postgres.ts';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { localAccounts, verifiedSubject, type IdentityProof, type IdentityProvider } from './local-accounts.ts';
import type { Principal } from './principal.ts';
import { accountMemberships } from './membership/memberships.ts';

export async function readAccount(pool: Pick<Pool, 'query'>, principal: Principal) {
  if (!Object.hasOwn(localAccounts, principal.id)) throw unavailableRecord();
  const account = localAccounts[principal.id];
  const query = await pool.query<{ id: string; provider: IdentityProvider; linked_at: Date }>(`
    SELECT id, provider, linked_at FROM participant_identities WHERE participant_id = $1 AND revoked_at IS NULL ORDER BY provider, id
  `, [principal.id]);
  return {
    participantId: principal.id, displayName: account.displayName, capabilities: principal.capabilities,
    identities: query.rows.map((item) => ({ id: item.id, provider: item.provider, label: item.provider === 'platfolio' ? 'Platfolio' : 'Fractal Synapse', linkedAt: item.linked_at.toISOString() })),
    memberships: await accountMemberships(pool, principal), nextPath: sitePath('workspace'),
  };
}

const identityConflict = (message: string) => new OperationProblem(409, 'transition_conflict', message);
const accountPath = sitePath('account');

async function lockIdentities(transaction: PoolClient, participantId: string) {
  await transaction.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`identity-links:${participantId}`]);
}

export async function beginIdentityLink(pool: Pool, principal: Principal, provider: IdentityProvider, idempotencyKey: string) {
  if (!principal.csrfToken) throw unavailableRecord();
  const browserProof = principal.csrfToken;
  return commitIntent(pool, {
    workspaceId: principal.workspaceId, actorId: principal.id, operationId: 'beginIdentityLink', targetId: provider, idempotencyKey,
    normalizedInput: { provider, browserProof },
  }, {
    async authorize(transaction) {
      const account = await readAccount(transaction, principal);
      if (account.identities.some((identity) => identity.provider === provider)) throw identityConflict('This provider is already connected.');
    },
    async execute(transaction) {
      const id = `link_${randomUUID()}`;
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      await transaction.query('DELETE FROM identity_link_intents WHERE expires_at <= now()');
      await transaction.query(`INSERT INTO identity_link_intents (id, participant_id, provider, session_proof, expires_at)
        VALUES ($1, $2, $3, $4, $5)`, [id, principal.id, provider, browserProof, expiresAt]);
      return { expiresAt: expiresAt.toISOString(), nextPath: `${sitePath('sign-in')}?${new URLSearchParams({ provider, link: id })}` };
    },
  });
}

export async function consumeLinkIntent(pool: Pool, input: { id: string; participantId: string; provider: IdentityProvider; sessionProof: string }) {
  const { rowCount } = await pool.query(`DELETE FROM identity_link_intents
    WHERE id = $1 AND participant_id = $2 AND provider = $3 AND session_proof = $4 AND expires_at > now()`,
  [input.id, input.participantId, input.provider, input.sessionProof]);
  return rowCount === 1;
}

export async function completeIdentityLink(pool: Pool, principalId: string, provider: IdentityProvider, issuer: string, claims: IdentityProof) {
  const subject = verifiedSubject(provider, claims);
  if (!subject) return false;
  const anotherAccount = Object.values(localAccounts).find((account) => account.provider === provider && account.email === claims.email);
  if (anotherAccount && anotherAccount.username !== principalId) return false;

  return inTransaction(pool, async (transaction) => {
    await lockIdentities(transaction, principalId);
    const { rowCount } = await transaction.query(`INSERT INTO participant_identities (id, participant_id, provider, issuer, subject)
      VALUES ($1, $2, $3, $4, $5) ON CONFLICT (issuer, subject) DO UPDATE SET revoked_at = NULL, linked_at = now()
      WHERE participant_identities.participant_id = EXCLUDED.participant_id AND participant_identities.provider = EXCLUDED.provider
        AND participant_identities.revoked_at IS NOT NULL`, [`identity_${randomUUID()}`, principalId, provider, issuer, subject]);
    return rowCount === 1;
  }).catch((failure: unknown) => {
    if ((failure as { code?: string })?.code === '23505') return false;
    throw failure;
  });
}

export async function unlinkIdentity(pool: Pool, principal: Principal, identityId: string, idempotencyKey: string) {
  return commitIntent(pool, {
    workspaceId: principal.workspaceId, actorId: principal.id, operationId: 'unlinkIdentity', targetId: identityId,
    idempotencyKey, normalizedInput: {},
  }, {
    async authorize(transaction) {
      await lockIdentities(transaction, principal.id);
      const { rowCount } = await transaction.query('SELECT 1 FROM participant_identities WHERE id = $1 AND participant_id = $2', [identityId, principal.id]);
      if (!rowCount) throw unavailableRecord();
    },
    async execute(transaction) {
      const account = await readAccount(transaction, principal);
      if (!account.identities.some((identity) => identity.id === identityId)) return account;
      const remaining = account.identities.filter((identity) => identity.id !== identityId);
      const { rowCount } = await transaction.query(`SELECT 1 FROM identity_connections WHERE provider = 'platfolio' AND workspace_id = $1 AND enabled FOR SHARE`, [principal.workspaceId]);
      if (!remaining.some(({ provider }) => provider === 'teamseed' || Boolean(rowCount))) throw identityConflict('Keep at least one usable sign-in method.');
      await transaction.query('UPDATE participant_identities SET revoked_at = now() WHERE id = $1', [identityId]);
      await transaction.query('DELETE FROM browser_sessions WHERE identity_id = $1', [identityId]);
      return { ...account, identities: remaining, nextPath: accountPath };
    },
  });
}

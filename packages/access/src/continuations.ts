import { createHash, randomBytes } from 'node:crypto';
import type { Pool } from 'pg';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';

const digest = (value: string) => createHash('sha256').update(value).digest('hex');
type Intent = { state: string; verifier: string; nonce: string; destination: string; provider: string;
  linkParticipantId?: string; linkSessionProof?: string; afterProviderLogout?: boolean;
  connectionCheckId?: string; connectionCheckRevision?: number; recoveryId?: string; reauthenticationIdentityId?: string };

export function createContinuations(pool: Pool) {
  return {
    async issue(intent: Intent) {
      const proof = randomBytes(32).toString('base64url');
      await inTransaction(pool, async (transaction) => {
        await transaction.query('DELETE FROM local_sign_in_continuations WHERE expires_at <= now()');
        await transaction.query(`
          INSERT INTO local_sign_in_continuations (state, browser_digest, verifier, nonce, destination, provider, link_participant_id,
            link_session_proof, after_provider_logout, connection_check_id, connection_check_revision, recovery_id, reauthentication_identity_id, expires_at)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, now() + interval '10 minutes')
        `, [intent.state, digest(proof), intent.verifier, intent.nonce, intent.destination, intent.provider,
          intent.linkParticipantId ?? null, intent.linkSessionProof ?? null, intent.afterProviderLogout ?? false,
          intent.connectionCheckId ?? null, intent.connectionCheckRevision ?? null, intent.recoveryId ?? null, intent.reauthenticationIdentityId ?? null]);
      });
      return proof;
    },
    async consume(state: string, proof: string) {
      const { rows: [intent] } = await pool.query<Omit<Intent, 'state'> & { issuedAt: Date }>(`
        DELETE FROM local_sign_in_continuations WHERE state = $1 AND browser_digest = $2 AND expires_at > now()
        RETURNING verifier, nonce, destination, provider, link_participant_id AS "linkParticipantId", link_session_proof AS "linkSessionProof",
          after_provider_logout AS "afterProviderLogout", connection_check_id AS "connectionCheckId", connection_check_revision AS "connectionCheckRevision",
          recovery_id AS "recoveryId", reauthentication_identity_id AS "reauthenticationIdentityId", expires_at - interval '10 minutes' AS "issuedAt"
      `, [state, digest(proof)]);
      return intent;
    },
  };
}

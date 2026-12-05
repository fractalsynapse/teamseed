import { createHash, randomBytes } from 'node:crypto';
import type { Pool } from 'pg';
import { inTransaction } from '../../runtime/src/postgres.ts';

const digest = (value: string) => createHash('sha256').update(value).digest('hex');
type Intent = { state: string; verifier: string; nonce: string; destination: string };

export function createContinuations(pool: Pool) {
  return {
    async issue(intent: Intent) {
      const proof = randomBytes(32).toString('base64url');
      await inTransaction(pool, async (transaction) => {
        await transaction.query('DELETE FROM local_sign_in_continuations WHERE expires_at <= now()');
        await transaction.query(`
          INSERT INTO local_sign_in_continuations (state, browser_digest, verifier, nonce, destination, expires_at)
          VALUES ($1, $2, $3, $4, $5, now() + interval '10 minutes')
        `, [intent.state, digest(proof), intent.verifier, intent.nonce, intent.destination]);
      });
      return proof;
    },
    async consume(state: string, proof: string) {
      const { rows: [intent] } = await pool.query<Omit<Intent, 'state'>>(`
        DELETE FROM local_sign_in_continuations WHERE state = $1 AND browser_digest = $2 AND expires_at > now()
        RETURNING verifier, nonce, destination
      `, [state, digest(proof)]);
      return intent;
    },
  };
}

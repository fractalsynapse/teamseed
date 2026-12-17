import type { BrowserSessionStorage } from '@fractalsynapse/treeseed/identity/browser-sessions';
import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { sitePath } from '../../../ui/src/site/routes.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { OperationProblem } from '../../../runtime/src/problem.ts';
import type { Principal } from '../principal.ts';
import { ownAccountIdentity, type ProtectedEditor } from './identity.ts';

type Intent = { id: string; editor: ProtectedEditor; expires_at: Date; used_at: Date | null };

export async function beginAccountReauthentication(storage: BrowserSessionStorage, pool: Pool, issuer: string, actor: Principal, editor: ProtectedEditor, requestKey: string) {
  return inTransaction(pool, async db => {
    const identity = await ownAccountIdentity(storage, db, actor, issuer, true);
    await db.query(`DELETE FROM account_reauthentication_intents WHERE session_digest = $1 AND expires_at <= clock_timestamp()`, [identity.session]);
    const { rows: [intent] } = await db.query<Intent>(`INSERT INTO account_reauthentication_intents
      (id, identity_id, session_digest, request_key, editor, expires_at)
      VALUES ($1,$2,$3,$4,$5,clock_timestamp() + interval '10 minutes')
      ON CONFLICT (session_digest, request_key) DO UPDATE SET request_key = EXCLUDED.request_key
      RETURNING id, editor, expires_at, used_at`, [`reauth_${randomUUID()}`, identity.id, identity.session, requestKey, editor]);
    if (intent.editor !== editor || intent.used_at) throw new OperationProblem(409, 'idempotency_conflict', 'Start a new sign-in verification.');
    const query = new URLSearchParams({ provider: 'teamseed', reauthenticate: intent.id });
    return { expiresAt: intent.expires_at.toISOString(), nextPath: `${sitePath('sign-in')}?${query}` };
  });
}

export async function consumeAccountReauthentication(pool: Pool, id: string, identityId: string, sessionDigest: string) {
  const { rows: [intent] } = await pool.query<{ editor: ProtectedEditor }>(`UPDATE account_reauthentication_intents
    SET used_at = clock_timestamp() WHERE id = $1 AND identity_id = $2 AND session_digest = $3
      AND used_at IS NULL AND expires_at > clock_timestamp() RETURNING editor`, [id, identityId, sessionDigest]);
  return intent?.editor;
}

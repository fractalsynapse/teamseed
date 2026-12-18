import type { BrowserSessionStorage } from '@fractalsynapse/treeseed/identity/browser-sessions';
import type { Pool } from 'pg';
import { sitePath } from '../../../ui/src/site/routes.ts';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';
import { OperationProblem } from '../../../runtime/src/problem.ts';
import type { Principal } from '../principal.ts';
import { ownAccountIdentity, type ProtectedEditor } from './identity.ts';

export async function beginAccountReauthentication(storage: BrowserSessionStorage, pool: Pool, issuer: string, actor: Principal, editor: ProtectedEditor, requestKey: string) {
  return inTransaction(pool, async db => {
    const identity = await ownAccountIdentity(storage, db, actor, issuer, true);
    const intent = await storage.intents.startReauthentication(db, identity, editor, requestKey);
    if (intent.editor !== editor || intent.used_at) throw new OperationProblem(409, 'idempotency_conflict', 'Start a new sign-in verification.');
    const query = new URLSearchParams({ provider: 'teamseed', reauthenticate: intent.id });
    return { expiresAt: intent.expires_at.toISOString(), nextPath: `${sitePath('sign-in')}?${query}` };
  });
}

export function consumeAccountReauthentication(storage: BrowserSessionStorage, pool: Pool, id: string, identityId: string, sessionDigest: string) {
  return storage.intents.consumeReauthentication(pool, id, identityId, sessionDigest);
}

import type { BrowserSessionStorage } from '@fractalsynapse/treeseed/identity/browser-sessions';
import type { Pool } from 'pg';
import { sitePath } from '../../../ui/src/site/routes.ts';
import { startAccountReauthentication } from '@fractalsynapse/treeseed/identity/account-workflow';
import { OperationProblem } from '../../../runtime/src/problem.ts';
import type { Principal } from '../principal.ts';
import { ownAccountIdentity, type ProtectedEditor } from './identity.ts';

export async function beginAccountReauthentication(storage: BrowserSessionStorage, pool: Pool, issuer: string, actor: Principal, editor: ProtectedEditor, requestKey: string) {
  const intent = await startAccountReauthentication(storage, pool, editor, requestKey, db => ownAccountIdentity(storage, db, actor, issuer, true),
    () => new OperationProblem(409, 'idempotency_conflict', 'Start a new sign-in verification.'));
  const query = new URLSearchParams({ provider: 'teamseed', reauthenticate: intent.id });
  return { expiresAt: intent.expiresAt, nextPath: `${sitePath('sign-in')}?${query}` };
}

export function consumeAccountReauthentication(storage: BrowserSessionStorage, pool: Pool, id: string, identityId: string, sessionDigest: string) {
  return storage.intents.consumeReauthentication(pool, id, identityId, sessionDigest);
}

import type { BrowserSessionStorage } from '@fractalsynapse/treeseed/identity/browser-sessions';
import { accountSignInChanges as createSignInChanges } from '@fractalsynapse/treeseed/identity/sign-in-changes';
import type { Pool } from 'pg';
import { OperationProblem, unavailableRecord } from '../../../runtime/src/problem.ts';
import type { Principal } from '../principal.ts';
import { saveBundledVerifiedAddress } from '../membership/invited-identity.ts';
import { ownAccountIdentity } from './identity.ts';
import type { accountSignInProvider } from './provider.ts';

export function accountSignInChanges({ pool, storage, issuer, provider, send, secret, now }: {
  pool: Pool; storage: BrowserSessionStorage; issuer: string; provider: ReturnType<typeof accountSignInProvider>;
  send(address: string, code?: string): Promise<boolean>; secret?: string; now?: () => Date;
}) {
  return createSignInChanges<Principal>({
    pool, provider, send, secret, now, product: 'Teamseed', table: 'account_sign_in_changes', unavailableRecord,
    problem: (...args) => new OperationProblem(...args),
    resolveAccount: (db, actor, lock) => ownAccountIdentity(storage, db, actor, issuer, lock),
    onVerifiedEmail: (db, actor, identity, address) => saveBundledVerifiedAddress(db, identity.id, actor.workspaceId, address),
    onUnconfirmedEmail: (db, _actor, identity) => db.query('DELETE FROM bundled_verified_addresses WHERE identity_id = $1', [identity.id]),
  });
}

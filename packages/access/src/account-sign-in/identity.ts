import type { BrowserSessionStorage } from '@fractalsynapse/treeseed/identity/browser-sessions';
import type { Pool } from 'pg';
import type { Principal } from '../principal.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import { sitePath } from '../../../ui/src/site/routes.ts';

export type ProtectedEditor = 'email' | 'password';
export type AccountIdentity = { id: string; subject: string; session: string; authenticatedAt: Date | null };

export function signInDetailsPath(editor?: ProtectedEditor, verificationFailed = false) {
  const query = new URLSearchParams({ profile: '1' });
  if (editor) query.set('edit', editor);
  if (verificationFailed) query.set('verification', 'failed');
  return `${sitePath('account')}?${query}`;
}

export { authenticatedAt, hasRecentAuthentication } from '@fractalsynapse/treeseed/identity/sign-in-changes';

export async function ownAccountIdentity(storage: BrowserSessionStorage, db: Pick<Pool, 'query'>, actor: Principal, issuer: string, lock = false): Promise<AccountIdentity> {
  if (actor.kind !== 'human' || !actor.sessionIdentityId || !actor.sessionDigest) throw unavailableRecord();
  const identity = await storage.identities.accountSubject(db, actor.sessionIdentityId, actor.id, issuer, 'teamseed', lock);
  if (!identity) throw unavailableRecord();
  const session = await storage.read(db, actor.sessionDigest, undefined, lock);
  if (!session || session.principalId !== actor.id || session.identityId !== identity.id) throw unavailableRecord();
  return { ...identity, session: actor.sessionDigest, authenticatedAt: session.authenticatedAt };
}

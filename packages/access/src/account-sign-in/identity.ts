import type { BrowserSessionStorage } from '@fractalsynapse/treeseed/identity/browser-sessions';
import type { Pool } from 'pg';
import { resolveBrowserAccount } from '@fractalsynapse/treeseed/identity/account-workflow';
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
  return resolveBrowserAccount(storage, db, actor, { issuer, provider: 'teamseed' }, unavailableRecord, lock);
}

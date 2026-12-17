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

export function authenticatedAt(authTime: unknown, now: Date) {
  if (typeof authTime !== 'number' || !Number.isSafeInteger(authTime) || authTime <= 0 || authTime > Math.floor(now.getTime() / 1000)) return undefined;
  return new Date(authTime * 1000);
}

export function hasRecentAuthentication(authTime: Date | null, now: Date) {
  return authTime !== null && authTime <= now && now.getTime() - authTime.getTime() <= 15 * 60_000;
}

export async function ownAccountIdentity(storage: BrowserSessionStorage, db: Pick<Pool, 'query'>, actor: Principal, issuer: string, lock = false): Promise<AccountIdentity> {
  if (actor.kind !== 'human' || !actor.sessionIdentityId || !actor.sessionDigest) throw unavailableRecord();
  const { rows: [identity] } = await db.query<{ id: string; subject: string }>(`SELECT id, subject
    FROM participant_identities WHERE participant_id = $1 AND id = $2 AND issuer = $3
      AND provider = 'teamseed' AND revoked_at IS NULL ${lock ? 'FOR SHARE' : ''}`,
  [actor.id, actor.sessionIdentityId, issuer]);
  if (!identity) throw unavailableRecord();
  const session = await storage.read(db, actor.sessionDigest, undefined, lock);
  if (!session || session.principalId !== actor.id || session.identityId !== identity.id) throw unavailableRecord();
  return { ...identity, session: actor.sessionDigest, authenticatedAt: session.authenticatedAt };
}

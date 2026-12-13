import type { Pool } from 'pg';
import type { Principal } from '../principal.ts';
import { unavailableRecord } from '../../../runtime/src/problem.ts';
import { sitePath } from '../../../contracts/src/site.ts';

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

export async function ownAccountIdentity(db: Pick<Pool, 'query'>, actor: Principal, issuer: string, lock = false): Promise<AccountIdentity> {
  if (actor.kind !== 'human' || !actor.sessionIdentityId || !actor.sessionDigest) throw unavailableRecord();
  const { rows: [identity] } = await db.query<AccountIdentity>(`SELECT i.id, i.subject, s.identifier_digest AS session,
    s.authenticated_at AS "authenticatedAt"
    FROM browser_sessions s JOIN participant_identities i ON i.id = s.identity_id AND i.participant_id = s.participant_id
    WHERE s.identifier_digest = $1 AND s.participant_id = $2 AND s.identity_id = $3 AND s.expires_at > clock_timestamp()
      AND i.issuer = $4 AND i.provider = 'teamseed' AND i.revoked_at IS NULL ${lock ? 'FOR SHARE OF i, s' : ''}`,
  [actor.sessionDigest, actor.id, actor.sessionIdentityId, issuer]);
  if (!identity) throw unavailableRecord();
  return identity;
}

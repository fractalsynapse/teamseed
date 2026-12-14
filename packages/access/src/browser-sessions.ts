import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Pool } from 'pg';

export const sessionCookie = 'teamseed_session';
const sessionIdentifier = /^[A-Za-z0-9_-]{43}$/;

const digest = (identifier: string) => createHash('sha256').update(identifier).digest('hex');
const csrfFor = (identifier: string) => createHash('sha256').update(`teamseed-csrf\0${identifier}`).digest('base64url');

function cookieIdentifier(cookies: string | null) {
  const matches = cookies?.split(';').map((cookie) => cookie.trim()).filter((cookie) => cookie.startsWith(`${sessionCookie}=`));
  if (matches?.length !== 1) return undefined;
  const value = matches[0].slice(sessionCookie.length + 1);
  return sessionIdentifier.test(value) ? value : undefined;
}

export function csrfForRequest(request: Request) {
  const identifier = cookieIdentifier(request.headers.get('cookie'));
  return identifier ? csrfFor(identifier) : undefined;
}

export function createBrowserSessions(pool: Pool, now: () => Date = () => new Date()) {
  return {
    async issue(participantId: string, expiresAt: Date, identity?: { id: string; logoutHint: string; authenticatedAt?: Date }) {
      if (!participantId || expiresAt <= now() || !Number.isFinite(expiresAt.valueOf())) throw new Error('Invalid browser session expiry or participant.');
      const identifier = randomBytes(32).toString('base64url');
      const { rowCount } = await pool.query(`INSERT INTO browser_sessions (identifier_digest, participant_id, expires_at, identity_id, oidc_logout_hint, authenticated_at)
        SELECT $1, $2, $3, $4, $5, $6 WHERE $4::text IS NULL OR EXISTS (
          SELECT 1 FROM participant_identities WHERE id = $4 AND participant_id = $2 AND revoked_at IS NULL AND NOT restore_detached FOR UPDATE
        )`, [digest(identifier), participantId, expiresAt, identity?.id ?? null, identity?.logoutHint ?? null, identity?.authenticatedAt ?? null]);
      if (!rowCount) throw new Error('The sign-in identity is unavailable.');
      return { identifier, csrfToken: csrfFor(identifier), expiresAt };
    },
    async reauthenticate(sessionDigest: string, identityId: string, issuer: string, subject: string, authenticatedAt: Date, logoutHint: string) {
      const identifier = randomBytes(32).toString('base64url');
      const { rows: [session] } = await pool.query<{ expires_at: Date }>(`UPDATE browser_sessions s
        SET identifier_digest = $1, authenticated_at = $2, oidc_logout_hint = $3
        WHERE s.identifier_digest = $4 AND s.identity_id = $5 AND s.expires_at > $6
          AND EXISTS (SELECT 1 FROM participant_identities i WHERE i.id = s.identity_id AND i.participant_id = s.participant_id
            AND i.issuer = $7 AND i.subject = $8 AND i.provider = 'teamseed' AND i.revoked_at IS NULL AND NOT i.restore_detached FOR SHARE)
        RETURNING s.expires_at`, [digest(identifier), authenticatedAt, logoutHint, sessionDigest, identityId, now(), issuer, subject]);
      return session ? { identifier, expiresAt: session.expires_at } : undefined;
    },
    async resolve(cookies: string | null) {
      const identifier = cookieIdentifier(cookies);
      if (!identifier) return null;

      const { rows: [session] } = await pool.query<{ participant_id: string; expires_at: Date; identity_id: string | null }>(`
        SELECT participant_id, expires_at, identity_id FROM browser_sessions WHERE identifier_digest = $1 AND expires_at > $2
      `, [digest(identifier), now()]);
      return session ? { participantId: session.participant_id, expiresAt: session.expires_at, csrfToken: csrfFor(identifier), sessionDigest: digest(identifier),
        ...(session.identity_id ? { identityId: session.identity_id } : {}) } : null;
    },
    async revoke(identifier: string) {
      if (sessionIdentifier.test(identifier)) await pool.query('DELETE FROM browser_sessions WHERE identifier_digest = $1', [digest(identifier)]);
    },
    async providerLogoutHint(request: Request) {
      const identifier = cookieIdentifier(request.headers.get('cookie'));
      if (!identifier) return undefined;
      const { rows: [row] } = await pool.query<{ oidc_logout_hint: string | null }>(`SELECT oidc_logout_hint FROM browser_sessions
        WHERE identifier_digest = $1 AND expires_at > $2`, [digest(identifier), now()]);
      return row?.oidc_logout_hint ?? undefined;
    },
    async updateProviderLogoutHint(request: Request, idToken: string) {
      const identifier = cookieIdentifier(request.headers.get('cookie'));
      if (!identifier) return;
      await pool.query(`UPDATE browser_sessions SET oidc_logout_hint = $2 WHERE identifier_digest = $1 AND expires_at > $3`,
        [digest(identifier), idToken, now()]);
    },
    async end(request: Request, csrf: string | null) {
      const identifier = cookieIdentifier(request.headers.get('cookie'));
      if (!identifier || !validCsrf(csrfFor(identifier), csrf)) return false;
      await pool.query('DELETE FROM browser_sessions WHERE identifier_digest = $1', [digest(identifier)]);
      return true;
    },
  };
}

export function validCsrf(expected: string, submitted: string | null) {
  if (!submitted || !sessionIdentifier.test(submitted)) return false;
  const allowed = Buffer.from(expected);
  const actual = Buffer.from(submitted);
  return allowed.length === actual.length && timingSafeEqual(allowed, actual);
}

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
    async issue(participantId: string, expiresAt: Date) {
      if (!participantId || expiresAt <= now() || !Number.isFinite(expiresAt.valueOf())) throw new Error('Invalid browser session expiry or participant.');
      const identifier = randomBytes(32).toString('base64url');
      await pool.query('INSERT INTO browser_sessions (identifier_digest, participant_id, expires_at) VALUES ($1, $2, $3)',
        [digest(identifier), participantId, expiresAt]);
      return { identifier, csrfToken: csrfFor(identifier), expiresAt };
    },
    async resolve(cookies: string | null) {
      const identifier = cookieIdentifier(cookies);
      if (!identifier) return null;

      const { rows: [session] } = await pool.query<{ participant_id: string; expires_at: Date }>(`
        SELECT participant_id, expires_at FROM browser_sessions WHERE identifier_digest = $1 AND expires_at > $2
      `, [digest(identifier), now()]);
      return session ? { participantId: session.participant_id, expiresAt: session.expires_at, csrfToken: csrfFor(identifier) } : null;
    },
    async revoke(identifier: string) {
      if (sessionIdentifier.test(identifier)) await pool.query('DELETE FROM browser_sessions WHERE identifier_digest = $1', [digest(identifier)]);
    },
  };
}

export function validCsrf(expected: string, submitted: string | null) {
  if (!submitted || !sessionIdentifier.test(submitted)) return false;
  const allowed = Buffer.from(expected);
  const actual = Buffer.from(submitted);
  return allowed.length === actual.length && timingSafeEqual(allowed, actual);
}

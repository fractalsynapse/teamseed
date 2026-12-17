import { browserSessionTokens, digestBrowserToken as digest, isBrowserToken, issueBrowserToken, validBrowserCsrf } from '@fractalsynapse/treeseed/identity/session-tokens';
import type { BrowserSessionStorage } from '@fractalsynapse/treeseed/identity/browser-sessions';
import type { Pool } from 'pg';
import { inTransaction } from '@fractalsynapse/treeseed/postgres';

export const sessionCookie = 'teamseed_session';
const { fromCookie: cookieIdentifier, csrf: csrfFor } = browserSessionTokens(sessionCookie, 'teamseed-csrf');

export function csrfForRequest(request: Request) {
  const identifier = cookieIdentifier(request.headers.get('cookie'));
  return identifier ? csrfFor(identifier) : undefined;
}

export function createBrowserSessions(pool: Pool, storage: BrowserSessionStorage, now: () => Date = () => new Date()) {
  return {
    async issue(participantId: string, expiresAt: Date, identity?: { id: string; logoutHint: string; authenticatedAt?: Date }) {
      if (!participantId || expiresAt <= now() || !Number.isFinite(expiresAt.valueOf())) throw new Error('Invalid browser session expiry or participant.');
      const identifier = issueBrowserToken();
      await inTransaction(pool, async db => {
        if (identity) {
          const { rowCount } = await db.query(`SELECT 1 FROM participant_identities WHERE id = $1 AND participant_id = $2
            AND revoked_at IS NULL AND NOT restore_detached FOR UPDATE`, [identity.id, participantId]);
          if (!rowCount) throw new Error('The sign-in identity is unavailable.');
        }
        await storage.insert(db, digest(identifier), { principalId: participantId, expiresAt,
          identityId: identity?.id, logoutHint: identity?.logoutHint, authenticatedAt: identity?.authenticatedAt });
      });
      return { identifier, csrfToken: csrfFor(identifier), expiresAt };
    },
    async reauthenticate(sessionDigest: string, identityId: string, issuer: string, subject: string, authenticatedAt: Date, logoutHint: string) {
      return inTransaction(pool, async db => {
        const { rows: [identity] } = await db.query<{ participant_id: string }>(`SELECT participant_id FROM participant_identities
          WHERE id = $1 AND issuer = $2 AND subject = $3 AND provider = 'teamseed'
            AND revoked_at IS NULL AND NOT restore_detached FOR SHARE`, [identityId, issuer, subject]);
        if (!identity) return undefined;
        const session = await storage.read(db, sessionDigest, now());
        if (session?.principalId !== identity.participant_id) return undefined;
        const identifier = issueBrowserToken();
        const rotated = await storage.rotate(db, sessionDigest, identityId, digest(identifier), authenticatedAt, logoutHint, now());
        return rotated ? { identifier, expiresAt: rotated.expiresAt } : undefined;
      });
    },
    async resolve(cookies: string | null) {
      const identifier = cookieIdentifier(cookies);
      if (!identifier) return null;
      const sessionDigest = digest(identifier);
      const session = await storage.read(pool, sessionDigest, now());
      return session ? { participantId: session.principalId, expiresAt: session.expiresAt, csrfToken: csrfFor(identifier), sessionDigest,
        ...(session.identityId ? { identityId: session.identityId } : {}) } : null;
    },
    async revoke(identifier: string) {
      if (isBrowserToken(identifier)) await storage.revoke(pool, digest(identifier));
    },
    async providerLogoutHint(request: Request) {
      const identifier = cookieIdentifier(request.headers.get('cookie'));
      if (!identifier) return undefined;
      return (await storage.read(pool, digest(identifier), now()))?.logoutHint ?? undefined;
    },
    async updateProviderLogoutHint(request: Request, idToken: string) {
      const identifier = cookieIdentifier(request.headers.get('cookie'));
      if (identifier) await storage.updateLogoutHint(pool, digest(identifier), idToken, now());
    },
    async end(request: Request, csrf: string | null) {
      const identifier = cookieIdentifier(request.headers.get('cookie'));
      if (!identifier || !validBrowserCsrf(csrfFor(identifier), csrf)) return false;
      await storage.revoke(pool, digest(identifier));
      return true;
    },
  };
}

export type BrowserSessions = ReturnType<typeof createBrowserSessions>;
export { validBrowserCsrf as validCsrf };

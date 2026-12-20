import { browserSessionTokens, validBrowserCsrf } from '@fractalsynapse/treeseed/identity/session-tokens';
import { createBrowserSessions as createSessions } from '@fractalsynapse/treeseed/identity/session-workflow';

export const sessionCookie = 'teamseed_session';
export const sessionPolicy = { cookieName: sessionCookie, csrfScope: 'teamseed-csrf', localProvider: 'teamseed' };
const { fromCookie: cookieIdentifier, csrf: csrfFor } = browserSessionTokens(sessionPolicy.cookieName, sessionPolicy.csrfScope);

export function csrfForRequest(request: Request) {
  const identifier = cookieIdentifier(request.headers.get('cookie'));
  return identifier ? csrfFor(identifier) : undefined;
}

export function createBrowserSessions(pool: Parameters<typeof createSessions>[0], storage: Parameters<typeof createSessions>[1], now?: () => Date) {
  return createSessions(pool, storage, sessionPolicy, now);
}

export type { BrowserSessions } from '@fractalsynapse/treeseed/identity/session-workflow';
export { validBrowserCsrf as validCsrf };

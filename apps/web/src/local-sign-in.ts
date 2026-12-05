import type { Context } from 'cordis';
import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import * as oidc from 'openid-client';
import { createContinuations } from '../../../packages/access/src/continuations.ts';
import { createBrowserSessions, sessionCookie } from '../../../packages/access/src/browser-sessions.ts';
import { employeeFixtureId } from '../../../packages/access/src/principal.ts';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { LocalConfig } from '../../../packages/runtime/src/local-config.ts';

const proofCookie = 'teamseed_oidc_proof';
const signInPath = sitePath('sign-in');
const returnPath = sitePath('identity-return');
const knowledgePath = sitePath('knowledge');
const safeDestination = /^\/work\/knowledge(?:\/[A-Za-z0-9_-]+(?:\/revise|\/versions\/[A-Za-z0-9_-]+)?)?$/;
const continuationFilters = new Set(['export', 'documentId', 'q', 'types', 'teamId', 'edition', 'objectiveId', 'goalId', 'cursor', 'tab']);

function safeResume(entry: string | undefined, origin: URL) {
  if (!entry?.startsWith('/') || entry.length > 1024) return knowledgePath;
  const target = new URL(entry, origin);
  if (target.origin !== origin.origin || !safeDestination.test(target.pathname) || target.hash) return knowledgePath;
  if (Array.from(target.searchParams.keys()).some((key) => !continuationFilters.has(key))) return knowledgePath;
  return target.pathname + target.search;
}

export const localSignInGateway = {
  inject: ['teamseedMounts', 'teamseedPool'],
  async apply(ctx: Context, config: LocalConfig) {
    const oidcConfig = await oidc.discovery(config.issuer, 'teamseed-web', { token_endpoint_auth_method: 'none' }, oidc.None(), {
      execute: config.issuer.protocol === 'http:' ? [oidc.allowInsecureRequests, oidc.enableNonRepudiationChecks] : [oidc.enableNonRepudiationChecks],
      [oidc.customFetch]: (input, init) => {
        const advertised = new URL(input);
        if (advertised.origin !== config.issuer.origin) throw new Error('Unexpected OIDC backchannel origin.');
        return fetch(new URL(advertised.pathname + advertised.search, config.identityOrigin), {
          ...init, body: init.body instanceof Uint8Array ? new Uint8Array(init.body) : init.body,
        });
      },
    });
    const continuations = createContinuations(ctx.teamseedPool);
    const sessions = createBrowserSessions(ctx.teamseedPool);
    const app = new Hono();
    const callback = new URL(returnPath, config.origin);
    const cookies = { path: '/', secure: config.origin.protocol === 'https:', httpOnly: true, sameSite: 'Lax' as const };

    app.get(signInPath, async (c) => {
      const destination = safeResume(c.req.query('continue'), config.origin);
      const state = oidc.randomState();
      const verifier = oidc.randomPKCECodeVerifier();
      const nonce = oidc.randomNonce();
      const proof = await continuations.issue({ state, verifier, nonce, destination });
      setCookie(c, proofCookie, proof, { ...cookies, maxAge: 600 });
      return c.redirect(oidc.buildAuthorizationUrl(oidcConfig, {
        redirect_uri: callback.href, scope: 'openid profile email', state, nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method: 'S256',
      }).href);
    });

    app.get(returnPath, async (c) => {
      const proof = getCookie(c, proofCookie);
      const state = c.req.query('state');
      setCookie(c, proofCookie, '', { ...cookies, maxAge: 0 });
      const intent = proof && state ? await continuations.consume(state, proof) : undefined;
      if (!intent || !state) return c.text('This sign-in request is unavailable. Return to sign in and try again.', 400);

      try {
        const received = new URL(callback);
        received.search = new URL(c.req.url).search;
        const tokens = await oidc.authorizationCodeGrant(oidcConfig, received, {
          pkceCodeVerifier: intent.verifier, expectedState: state, expectedNonce: intent.nonce, idTokenExpected: true,
        });
        const claims = tokens.claims();
        // This local fixture account is mapped by the bundled realm. Other users have no seeded participation.
        if (claims?.preferred_username !== employeeFixtureId || claims.email_verified !== true) {
          return c.text('There is no local Teamseed account for this sign-in.', 403);
        }
        const session = await sessions.issue(employeeFixtureId, new Date(Date.now() + 8 * 60 * 60 * 1000));
        setCookie(c, sessionCookie, session.identifier, { ...cookies, expires: session.expiresAt });
        return c.redirect(intent.destination, 303);
      } catch {
        return c.text('The provider response could not be verified. Return to sign in and try again.', 400);
      }
    });

    for (const path of [signInPath, returnPath]) ctx.effect(() => ctx.teamseedMounts.register(path, app.fetch, true));
  },
};

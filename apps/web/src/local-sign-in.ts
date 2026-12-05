import type { Context } from 'cordis';
import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import * as oidc from 'openid-client';
import { createContinuations } from '../../../packages/access/src/continuations.ts';
import { createBrowserSessions, sessionCookie } from '../../../packages/access/src/browser-sessions.ts';
import { linkLocalSubject } from '../../../packages/access/src/local-accounts.ts';
import { consumeBrowserIntent, readBrowserCookie } from '../../../packages/access/src/browser-intents.ts';
import { safeResume } from '../../../packages/access/src/return-paths.ts';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import type { LocalConfig } from '../../../packages/runtime/src/local-config.ts';

const proofCookie = 'teamseed_oidc_proof';
const signInPath = sitePath('sign-in');
const returnPath = sitePath('identity-return');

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
      const provider = c.req.query('provider');
      if (provider !== 'teamseed' && provider !== 'platfolio') return c.redirect(`${signInPath}?issue=provider`);
      const intentId = c.req.query('intent');
      const stored = intentId ? await consumeBrowserIntent(ctx.teamseedPool, intentId, readBrowserCookie(c.req.header('cookie') ?? null)) : undefined;
      if (intentId && !stored) return c.redirect(`${signInPath}?issue=expired`);
      const destination = safeResume(stored ?? c.req.query('continue'), config.origin);
      const state = oidc.randomState();
      const verifier = oidc.randomPKCECodeVerifier();
      const nonce = oidc.randomNonce();
      const proof = await continuations.issue({ state, verifier, nonce, destination, provider });
      setCookie(c, proofCookie, proof, { ...cookies, maxAge: 600 });
      return c.redirect(oidc.buildAuthorizationUrl(oidcConfig, {
        redirect_uri: callback.href, scope: 'openid profile email', state, nonce,
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method: 'S256',
        ...(provider === 'platfolio' ? { kc_idp_hint: 'platfolio' } : {}),
        ...(c.req.query('recover') === '1' && provider === 'teamseed' ? { kc_action: 'UPDATE_PASSWORD' } : {}),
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
        const participant = claims ? await linkLocalSubject(ctx.teamseedPool, intent.provider, config.issuer.href, claims) : null;
        if (!participant) return c.redirect(`${signInPath}?issue=account`, 303);
        const session = await sessions.issue(participant, new Date(Date.now() + 8 * 60 * 60 * 1000));
        setCookie(c, sessionCookie, session.identifier, { ...cookies, expires: session.expiresAt });
        return c.redirect(intent.destination, 303);
      } catch {
        return c.text('The provider response could not be verified. Return to sign in and try again.', 400);
      }
    });

    ctx.effect(() => ctx.teamseedMounts.register(signInPath, app.fetch, { exact: true, matches: (url) => url.searchParams.has('provider') }));
    ctx.effect(() => ctx.teamseedMounts.register(returnPath, app.fetch, { exact: true }));
  },
};

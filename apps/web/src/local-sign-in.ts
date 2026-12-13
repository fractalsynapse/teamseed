import type { Context } from 'cordis';
import { Hono, type Context as HonoContext } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import * as oidc from 'openid-client';
import { createContinuations } from '../../../packages/access/src/continuations.ts';
import { createBrowserSessions, sessionCookie } from '../../../packages/access/src/browser-sessions.ts';
import { linkLocalSubject, verifiedSubject, type IdentityProvider } from '../../../packages/access/src/local-accounts.ts';
import { beginConnectionCheck, brokerAvailable, reportConnectionCheck } from '../../../packages/access/src/identity-connections.ts';
import { completeIdentityLink, consumeLinkIntent } from '../../../packages/access/src/identity-management.ts';
import { freshAuthentication, openIdentityRecovery, recordRecoveryProof } from '../../../packages/access/src/identity-recovery.ts';
import { consumeBrowserIntent, readBrowserCookie } from '../../../packages/access/src/browser-intents.ts';
import { identifyResume, safeResume } from '../../../packages/access/src/return-paths.ts';
import { recordVerifiedInvitationIdentity } from '../../../packages/access/src/membership/invited-identity.ts';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import { issueFoundingProof, revokeFoundingProof, setupCookie, setupSessionSeconds } from '../../../packages/founding/src/proof.ts';
import type { LocalConfig } from '../../../packages/runtime/src/local-config.ts';
import { normalizeOrganizationName } from '../../../packages/runtime/src/installation.ts';
import { authenticatedAt, signInDetailsPath } from '../../../packages/access/src/account-sign-in/identity.ts';
import { consumeAccountReauthentication } from '../../../packages/access/src/account-sign-in/reauthentication.ts';

const proofCookie = 'teamseed_oidc_proof';
const signInPath = sitePath('sign-in');
const returnPath = sitePath('identity-return');
const accountPath = sitePath('account');
const adminIdentityPath = sitePath('admin-identity');

export const localSignInGateway = {
  inject: ['teamseedMounts', 'teamseedPool', 'teamseedPrincipals', 'teamseedInstallation'],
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
    const useLegacyAccounts = ctx.teamseedInstallation.workspaceId === config.demoWorkspaceId;
    const app = new Hono();
    const callback = new URL(returnPath, config.origin);
    const cookies = { path: '/', secure: config.origin.protocol === 'https:', httpOnly: true, sameSite: 'Lax' as const };
    async function clearFoundingProof(c: HonoContext) {
      if (!getCookie(c, setupCookie)) return;
      await revokeFoundingProof(ctx.teamseedPool, ctx.teamseedInstallation.workspaceId, c.req.raw);
      setCookie(c, setupCookie, '', { ...cookies, maxAge: 0 });
    }
    function providerRecovery(destination?: string, provider?: IdentityProvider) {
      const query = new URLSearchParams({ issue: 'provider' });
      const resume = safeResume(destination, config.origin);
      if (resume !== sitePath('workspace')) query.set('continue', resume);
      if (provider && Object.hasOwn(config.brokers, provider)) query.set('unavailable', provider);
      return `${signInPath}?${query}`;
    }

    async function startProvider(c: HonoContext, input: {
      provider: IdentityProvider; destination: string; recover?: boolean; logoutHint?: string; verifyFounding?: boolean;
      linkParticipantId?: string; linkSessionProof?: string; connectionCheckId?: string; connectionCheckRevision?: number; recoveryId?: string;
      reauthenticationIdentityId?: string;
    }) {
      const { provider, recover, logoutHint, verifyFounding, ...handoff } = input;
      if (provider !== 'teamseed' && !Object.hasOwn(config.brokers, provider)) return c.redirect(providerRecovery(handoff.destination), 303);
      const state = oidc.randomState();
      const verifier = oidc.randomPKCECodeVerifier();
      const nonce = oidc.randomNonce();
      const proof = await continuations.issue({ ...handoff, state, verifier, nonce, provider, afterProviderLogout: Boolean(logoutHint) });
      setCookie(c, proofCookie, proof, { ...cookies, maxAge: 600 });
      c.header('Cache-Control', 'private, no-store');
      c.header('Referrer-Policy', 'no-referrer');
      if (logoutHint) return c.redirect(oidc.buildEndSessionUrl(oidcConfig, {
        id_token_hint: logoutHint, post_logout_redirect_uri: callback.href, state,
      }).href);
      return c.redirect(oidc.buildAuthorizationUrl(oidcConfig, {
        redirect_uri: callback.href, scope: 'openid profile email', state, nonce, prompt: 'login',
        code_challenge: await oidc.calculatePKCECodeChallenge(verifier), code_challenge_method: 'S256',
        ...(provider === 'teamseed' || handoff.recoveryId ? { max_age: '0' } : {}),
        ...(provider !== 'teamseed' ? { kc_idp_hint: config.brokers[provider].alias } : {}),
        ...(recover && provider === 'teamseed' ? { kc_action: 'UPDATE_PASSWORD' } : {}),
        ...(verifyFounding ? { kc_action: 'VERIFY_EMAIL' } : {}),
      }).href);
    }

    app.post(signInPath, async (c) => {
      if (c.req.query('sign-out') !== '1' || c.req.header('origin') !== config.origin.origin) return c.body(null, 403);
      const csrf = (await c.req.formData()).get('csrf');
      const logoutHint = await sessions.providerLogoutHint(c.req.raw);
      if (!await sessions.end(c.req.raw, typeof csrf === 'string' ? csrf : null)) return c.body(null, 403);
      await clearFoundingProof(c);
      setCookie(c, sessionCookie, '', { ...cookies, maxAge: 0 });
      const resume = safeResume(c.req.query('continue'), config.origin);
      const destination = identifyResume(resume)?.routeId === 'invitation'
        ? `${signInPath}?${new URLSearchParams({ provider: 'teamseed', continue: resume })}`
        : sitePath('home');
      if (logoutHint) return startProvider(c, { provider: 'teamseed', destination, logoutHint });
      return c.redirect(destination, 303);
    });

    app.get(signInPath, async (c) => {
      const provider = c.req.query('provider');
      if (await ctx.teamseedInstallation.setupRequired()) {
        const setup = sitePath('founding-setup');
        const resume = new URL(safeResume(c.req.query('continue'), config.origin), config.origin);
        const destination = resume.pathname === setup ? resume : new URL(setup, config.origin);
        if (provider !== 'teamseed') {
          destination.searchParams.set('verification', 'required');
          return c.redirect(destination.pathname + destination.search + destination.hash, 303);
        }
        await clearFoundingProof(c);
        const recover = c.req.query('recover') === '1';
        return startProvider(c, { provider, destination: destination.pathname + destination.search + destination.hash,
          recover, verifyFounding: !recover });
      }
      if (provider !== 'teamseed' && (!provider || !Object.hasOwn(config.brokers, provider))) return c.redirect(providerRecovery(c.req.query('continue')));
      const reauthentication = c.req.query('reauthenticate');
      if (reauthentication) {
        const session = await sessions.resolve(c.req.header('cookie') ?? null);
        const editor = provider === 'teamseed' && session?.identityId
          ? await consumeAccountReauthentication(ctx.teamseedPool, reauthentication, session.identityId, session.sessionDigest) : undefined;
        if (!editor || !session?.identityId) return c.redirect(signInDetailsPath(undefined, true), 303);
        return startProvider(c, { provider: 'teamseed', destination: signInDetailsPath(editor), linkParticipantId: session.participantId,
          linkSessionProof: session.csrfToken, reauthenticationIdentityId: session.identityId });
      }
      const requestedLink = c.req.query('link');
      const check = c.req.query('test-connection');
      const linkSession = requestedLink || check ? await sessions.resolve(c.req.header('cookie') ?? null) : null;
      if (check) {
        const admin = await ctx.teamseedPrincipals.api(c.req.raw);
        if (!admin || !linkSession || provider === 'teamseed' || requestedLink) return c.redirect(`${adminIdentityPath}?test=unavailable`);
        try {
          const configuration = await beginConnectionCheck(ctx.teamseedPool, admin, check, config);
          if (configuration.provider !== provider) return c.redirect(`${adminIdentityPath}?test=unavailable`);
          const resume = c.req.query('continue');
          const destination = resume === `${sitePath('admin-organization')}?tab=sign-in` || resume === `${adminIdentityPath}?view=sign-in`
            ? resume : adminIdentityPath;
          return startProvider(c, { destination, logoutHint: await sessions.providerLogoutHint(c.req.raw),
            linkParticipantId: linkSession.participantId, linkSessionProof: linkSession.csrfToken, ...configuration });
        } catch { return c.redirect(`${adminIdentityPath}?test=unavailable`); }
      }
      if (provider !== 'teamseed' && !await brokerAvailable(ctx.teamseedPool, config, provider)) return c.redirect(providerRecovery(c.req.query('continue'), provider));
      const link = requestedLink && linkSession ? await consumeLinkIntent(ctx.teamseedPool, {
        id: requestedLink, participantId: linkSession.participantId, provider, sessionProof: linkSession.csrfToken,
      }) : undefined;
      if (requestedLink && !link) return c.redirect(`${accountPath}?issue=expired`);
      const intentId = c.req.query('intent');
      const stored = intentId ? await consumeBrowserIntent(ctx.teamseedPool, intentId, readBrowserCookie(c.req.header('cookie') ?? null)) : undefined;
      if (intentId && !stored) return c.redirect(`${signInPath}?issue=expired`);
      const destination = linkSession ? accountPath : safeResume(stored ?? c.req.query('continue'), config.origin);
      return startProvider(c, { provider, destination, recover: c.req.query('recover') === '1',
        logoutHint: linkSession ? await sessions.providerLogoutHint(c.req.raw) : undefined,
        linkParticipantId: linkSession?.participantId, linkSessionProof: linkSession?.csrfToken, recoveryId: link?.recoveryId ?? undefined });
    });

    app.get(returnPath, async (c) => {
      const proof = getCookie(c, proofCookie);
      const state = c.req.query('state');
      setCookie(c, proofCookie, '', { ...cookies, maxAge: 0 });
      const intent = proof && state ? await continuations.consume(state, proof) : undefined;
      if (!intent || !state) return c.text('This sign-in request is unavailable. Return to sign in and try again.', 400);
      const failedReauthentication = `${intent.destination}&verification=failed`;

      try {
        const current = intent.linkParticipantId ? await sessions.resolve(c.req.header('cookie') ?? null) : null;
        if (intent.linkParticipantId && (!current || current.participantId !== intent.linkParticipantId || current.csrfToken !== intent.linkSessionProof)) {
          return c.redirect(intent.reauthenticationIdentityId ? failedReauthentication : `${accountPath}?issue=expired`, 303);
        }
        if (intent.afterProviderLogout && current) return startProvider(c, {
          provider: intent.provider, destination: intent.destination, linkParticipantId: current.participantId, linkSessionProof: current.csrfToken,
          connectionCheckId: intent.connectionCheckId ?? undefined, connectionCheckRevision: intent.connectionCheckRevision ?? undefined,
          recoveryId: intent.recoveryId ?? undefined,
        });
        if (intent.afterProviderLogout) return c.redirect(intent.destination, 303);
        const received = new URL(callback);
        received.search = new URL(c.req.url).search;
        const tokens = await oidc.authorizationCodeGrant(oidcConfig, received, {
          pkceCodeVerifier: intent.verifier, expectedState: state, expectedNonce: intent.nonce, idTokenExpected: true,
          ...(intent.recoveryId || intent.reauthenticationIdentityId ? { maxAge: 600 } : {}),
        });
        const claims = tokens.claims();
        const now = new Date();
        const authentication = intent.provider === 'teamseed' && claims?.iss === config.issuer.href ? authenticatedAt(claims.auth_time, now) : undefined;
        if (intent.reauthenticationIdentityId) {
          if (!current || current.identityId !== intent.reauthenticationIdentityId || !authentication || !tokens.id_token ||
            typeof claims?.sub !== 'string' || claims.teamseed_provider !== undefined || !freshAuthentication(claims.auth_time, intent.issuedAt, now)) {
            return c.redirect(failedReauthentication, 303);
          }
          const refreshed = await sessions.reauthenticate(current.sessionDigest, current.identityId, config.issuer.href,
            claims.sub, authentication, tokens.id_token);
          if (!refreshed) return c.redirect(failedReauthentication, 303);
          setCookie(c, sessionCookie, refreshed.identifier, { ...cookies, expires: refreshed.expiresAt });
          return c.redirect(intent.destination, 303);
        }
        if (await ctx.teamseedInstallation.setupRequired()) {
          const setup = sitePath('founding-setup');
          const requested = new URL(intent.destination, config.origin);
          const destination = requested.pathname === setup ? requested : new URL(setup, config.origin);
          const subject = intent.provider === 'teamseed' && claims?.iss === config.issuer.href && verifiedSubject('teamseed', claims);
          const email = typeof claims?.email === 'string' && normalizeOrganizationName(claims.email);
          if (!subject || !email || !tokens.id_token) {
            destination.searchParams.set('verification', 'required');
            return c.redirect(destination.pathname + destination.search + destination.hash, 303);
          }
          destination.searchParams.delete('verification');
          const displayName = typeof claims?.name === 'string' && normalizeOrganizationName(claims.name);
          const cookie = await issueFoundingProof(ctx.teamseedPool, ctx.teamseedInstallation.workspaceId, {
            issuer: config.issuer.href, subject, email, display_name: displayName || email, logout_hint: tokens.id_token,
          });
          setCookie(c, setupCookie, cookie, { ...cookies, maxAge: setupSessionSeconds });
          return c.redirect(destination.pathname + destination.search + destination.hash, 303);
        }
        if (intent.connectionCheckId && intent.connectionCheckRevision && current) {
          const admin = await ctx.teamseedPrincipals.api(c.req.raw);
          if (!admin) return c.redirect(`${adminIdentityPath}?test=unavailable`, 303);
          const passed = Boolean(claims && verifiedSubject(intent.provider, claims));
          const saved = await reportConnectionCheck(ctx.teamseedPool, admin, intent.connectionCheckId, intent.connectionCheckRevision, passed);
          if (tokens.id_token) await sessions.updateProviderLogoutHint(c.req.raw, tokens.id_token);
          const result = new URL(intent.destination, config.origin);
          result.searchParams.set('test', saved && passed ? 'passed' : 'failed');
          if (result.searchParams.has('tab') || result.searchParams.has('view')) result.searchParams.set('tested', intent.connectionCheckId);
          return c.redirect(result.pathname + result.search, 303);
        }
        if (intent.provider !== 'teamseed' && !await brokerAvailable(ctx.teamseedPool, config, intent.provider)) return c.redirect(providerRecovery(intent.destination, intent.provider), 303);
        if (intent.recoveryId && current) {
          const actor = await ctx.teamseedPrincipals.api(c.req.raw);
          const now = new Date();
          const proved = actor && claims && freshAuthentication(claims.auth_time, intent.issuedAt, now)
            && await recordRecoveryProof(ctx.teamseedPool, actor, intent.recoveryId, intent.provider, config.issuer.href, claims);
          if (proved && tokens.id_token) await sessions.updateProviderLogoutHint(c.req.raw, tokens.id_token);
          return c.redirect(`${accountPath}?${proved ? 'recovery=verified' : 'issue=recovery'}`, 303);
        }
        if (current) {
          const bound = claims && await linkLocalSubject(ctx.teamseedPool, intent.provider, config.issuer.href, claims, useLegacyAccounts);
          if (bound && bound.participantId !== current.participantId && current.identityId) {
            const actor = await ctx.teamseedPrincipals.api(c.req.raw);
            if (!actor) return c.redirect(`${accountPath}?issue=link`, 303);
            await openIdentityRecovery(ctx.teamseedPool, actor.workspaceId, { id: current.identityId, participantId: current.participantId }, bound);
            if (tokens.id_token) await sessions.updateProviderLogoutHint(c.req.raw, tokens.id_token);
            return c.redirect(`${accountPath}?recovery=opened`, 303);
          }
          const linked = claims && await completeIdentityLink(ctx.teamseedPool, current.participantId, intent.provider, config.issuer.href, claims);
          if (linked && tokens.id_token) await sessions.updateProviderLogoutHint(c.req.raw, tokens.id_token);
          return c.redirect(`${accountPath}?${linked ? `connected=${intent.provider}` : 'issue=link'}`, 303);
        }
        const existing = claims ? await linkLocalSubject(ctx.teamseedPool, intent.provider, config.issuer.href, claims, useLegacyAccounts) : null;
        const resume = identifyResume(new URL(intent.destination, config.origin).pathname);
        const identity = claims ? await recordVerifiedInvitationIdentity(ctx.teamseedPool, {
          workspaceId: ctx.teamseedInstallation.workspaceId, invitationId: resume?.routeId === 'invitation' ? resume.params.invitationId : undefined,
          existing, provider: intent.provider, issuer: config.issuer.href, claims,
        }) : null;
        if (!identity || !tokens.id_token) return c.redirect(`${signInPath}?issue=account`, 303);
        const session = await sessions.issue(identity.participantId, new Date(Date.now() + 8 * 60 * 60 * 1000),
          { id: identity.id, logoutHint: tokens.id_token, authenticatedAt: authentication });
        setCookie(c, sessionCookie, session.identifier, { ...cookies, expires: session.expiresAt });
        return c.redirect(intent.destination, 303);
      } catch {
        if (intent.reauthenticationIdentityId) return c.redirect(failedReauthentication, 303);
        return c.text('The provider response could not be verified. Return to sign in and try again.', 400);
      }
    });

    ctx.effect(() => ctx.teamseedMounts.register(signInPath, app.fetch, { exact: true,
      matches: (url) => url.searchParams.has('provider') || url.searchParams.has('sign-out') }));
    ctx.effect(() => ctx.teamseedMounts.register(returnPath, app.fetch, { exact: true }));
  },
};

import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { Context } from 'cordis';
import { browserAction } from '@fractalsynapse/treeseed/identity/browser';
import type {} from '@fractalsynapse/treeseed/publishing/identity';
import type {} from '@fractalsynapse/treeseed/identity/oidc-handoffs';
import { sessionCookie } from './browser-sessions.ts';
import { linkLocalSubject, verifiedSubject, type IdentityProvider } from './local-accounts.ts';
import { beginConnectionCheck, brokerAvailable, reportConnectionCheck } from './identity-connections.ts';
import { completeIdentityLink } from './identity-management.ts';
import { freshAuthentication, openIdentityRecovery, recordRecoveryProof } from './identity-recovery.ts';
import { consumeBrowserIntent, readBrowserCookie } from './browser-intents.ts';
import { identifyResume, safeResume } from './return-paths.ts';
import { recordVerifiedInvitationIdentity } from './membership/invited-identity.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { issueFoundingProof, revokeFoundingProof, setupCookie, setupSessionSeconds } from '../../founding/src/proof.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { normalizeOrganizationName } from '../../runtime/src/installation.ts';
import { authenticatedAt, signInDetailsPath } from './account-sign-in/identity.ts';
import { consumeAccountReauthentication } from './account-sign-in/reauthentication.ts';

const proofCookie = 'teamseed_oidc_proof';
const signInPath = sitePath('sign-in');
const returnPath = sitePath('identity-return');
const accountPath = sitePath('account');
const adminIdentityPath = sitePath('admin-identity');

type BrowserAction = ReturnType<typeof browserAction>;

async function signInActions(ctx: Context, config: LocalConfig) {
    const continuations = ctx.oidcHandoffs<{
      destination: string; provider: string; linkParticipantId?: string; linkSessionProof?: string; afterProviderLogout: boolean;
      connectionCheckId?: string; connectionCheckRevision?: number; recoveryId?: string; reauthenticationIdentityId?: string;
    }>('cooperative');
    const sessions = ctx.teamseedBrowserSessions;
    const useFixtureAccounts = ctx.teamseedInstallation.workspaceId === config.demoWorkspaceId;
    const browser = await ctx.browserIdentity({ issuer: config.issuer, backchannel: config.identityOrigin,
      clientId: 'teamseed-web', callback: new URL(returnPath, config.origin), nonRepudiation: true });
    const cookies = { path: '/', secure: config.origin.protocol === 'https:', httpOnly: true, sameSite: 'Lax' as const };
    async function clearFoundingProof(c: BrowserAction) {
      if (!c.cookie(setupCookie)) return;
      await revokeFoundingProof(ctx.teamseedPool, ctx.teamseedInstallation.workspaceId, c.request);
      c.setCookie(setupCookie, '', { ...cookies, maxAge: 0 });
    }
    function providerRecovery(destination?: string, provider?: IdentityProvider) {
      const query = new URLSearchParams({ issue: 'provider' });
      const resume = safeResume(destination, config.origin);
      if (resume !== sitePath('workspace')) query.set('continue', resume);
      if (provider && Object.hasOwn(config.brokers, provider)) query.set('unavailable', provider);
      return `${signInPath}?${query}`;
    }

    async function startProvider(c: BrowserAction, input: {
      provider: IdentityProvider; destination: string; recover?: boolean; logoutHint?: string; verifyFounding?: boolean;
      linkParticipantId?: string; linkSessionProof?: string; connectionCheckId?: string; connectionCheckRevision?: number; recoveryId?: string;
      reauthenticationIdentityId?: string;
    }) {
      const { provider, recover, logoutHint, verifyFounding, ...handoff } = input;
      if (provider !== 'teamseed' && !Object.hasOwn(config.brokers, provider)) return c.redirect(providerRecovery(handoff.destination), 303);
      const challenge = browser.proof();
      const proof = await continuations.issue(challenge, { ...handoff, provider, afterProviderLogout: Boolean(logoutHint) });
      c.setCookie(proofCookie, proof, { ...cookies, maxAge: 600 });
      c.header('Cache-Control', 'private, no-store');
      c.header('Referrer-Policy', 'no-referrer');
      if (logoutHint) return c.redirect(browser.signOut(logoutHint, challenge.state).href);
      return c.redirect((await browser.authorize(challenge, { scope: 'openid profile email', prompt: 'login',
        ...(provider === 'teamseed' || handoff.recoveryId ? { max_age: '0' } : {}),
        ...(provider !== 'teamseed' ? { kc_idp_hint: config.brokers[provider].alias } : {}),
        ...(recover && provider === 'teamseed' ? { kc_action: 'UPDATE_PASSWORD' } : {}),
        ...(verifyFounding ? { kc_action: 'VERIFY_EMAIL' } : {}),
      })).href);
    }

    async function signOut(c: BrowserAction) {
      if (c.query('sign-out') !== '1' || c.request.headers.get('origin') !== config.origin.origin) return c.body(null, 403);
      const csrf = (await c.request.formData()).get('csrf');
      const logoutHint = await sessions.providerLogoutHint(c.request);
      if (!await sessions.end(c.request, typeof csrf === 'string' ? csrf : null)) return c.body(null, 403);
      await clearFoundingProof(c);
      c.setCookie(sessionCookie, '', { ...cookies, maxAge: 0 });
      const resume = safeResume(c.query('continue'), config.origin);
      const destination = identifyResume(resume)?.routeId === 'invitation'
        ? `${signInPath}?${new URLSearchParams({ provider: 'teamseed', continue: resume })}`
        : sitePath('home');
      if (logoutHint) return startProvider(c, { provider: 'teamseed', destination, logoutHint });
      return c.redirect(destination, 303);
    }

    async function begin(c: BrowserAction) {
      const provider = c.query('provider');
      if (await ctx.teamseedInstallation.setupRequired()) {
        const setup = sitePath('founding-setup');
        const resume = new URL(safeResume(c.query('continue'), config.origin), config.origin);
        const destination = resume.pathname === setup ? resume : new URL(setup, config.origin);
        if (provider !== 'teamseed') {
          destination.searchParams.set('verification', 'required');
          return c.redirect(destination.pathname + destination.search + destination.hash, 303);
        }
        await clearFoundingProof(c);
        const recover = c.query('recover') === '1';
        return startProvider(c, { provider, destination: destination.pathname + destination.search + destination.hash,
          recover, verifyFounding: !recover });
      }
      if (provider !== 'teamseed' && (!provider || !Object.hasOwn(config.brokers, provider))) return c.redirect(providerRecovery(c.query('continue')));
      const reauthentication = c.query('reauthenticate');
      if (reauthentication) {
        const session = await sessions.resolve(c.request.headers.get('cookie') ?? null);
        const editor = provider === 'teamseed' && session?.identityId
          ? await consumeAccountReauthentication(ctx.browserSessionStorage, ctx.teamseedPool, reauthentication, session.identityId, session.sessionDigest) : undefined;
        if (!editor || !session?.identityId) return c.redirect(signInDetailsPath(undefined, true), 303);
        return startProvider(c, { provider: 'teamseed', destination: signInDetailsPath(editor), linkParticipantId: session.participantId,
          linkSessionProof: session.csrfToken, reauthenticationIdentityId: session.identityId });
      }
      const requestedLink = c.query('link');
      const check = c.query('test-connection');
      const linkSession = requestedLink || check ? await sessions.resolve(c.request.headers.get('cookie') ?? null) : null;
      if (check) {
        const admin = await ctx.teamseedPrincipals.api(c.request);
        if (!admin || !linkSession || provider === 'teamseed' || requestedLink) return c.redirect(`${adminIdentityPath}?test=unavailable`);
        try {
          const configuration = await beginConnectionCheck(ctx.teamseedPool, admin, check, config);
          if (configuration.provider !== provider) return c.redirect(`${adminIdentityPath}?test=unavailable`);
          const resume = c.query('continue');
          const destination = resume === `${sitePath('admin-organization')}?tab=sign-in` || resume === `${adminIdentityPath}?view=sign-in`
            ? resume : adminIdentityPath;
          return startProvider(c, { destination, logoutHint: await sessions.providerLogoutHint(c.request),
            linkParticipantId: linkSession.participantId, linkSessionProof: linkSession.csrfToken, ...configuration });
        } catch { return c.redirect(`${adminIdentityPath}?test=unavailable`); }
      }
      if (provider !== 'teamseed' && !await brokerAvailable(ctx.publishingDataAccess, ctx.teamseedPool, config, provider)) return c.redirect(providerRecovery(c.query('continue'), provider));
      const link = requestedLink && linkSession ? await ctx.publishingDataAccess.accountIntents.consumeLink(ctx.teamseedPool, {
        id: requestedLink, participantId: linkSession.participantId, provider, sessionProof: linkSession.csrfToken,
      }) : undefined;
      if (requestedLink && !link) return c.redirect(`${accountPath}?issue=expired`);
      const intentId = c.query('intent');
      const stored = intentId ? await consumeBrowserIntent(ctx.teamseedPool, intentId, readBrowserCookie(c.request.headers.get('cookie') ?? null)) : undefined;
      if (intentId && !stored) return c.redirect(`${signInPath}?issue=expired`);
      const destination = linkSession ? accountPath : safeResume(stored ?? c.query('continue'), config.origin);
      return startProvider(c, { provider, destination, recover: c.query('recover') === '1',
        logoutHint: linkSession ? await sessions.providerLogoutHint(c.request) : undefined,
        linkParticipantId: linkSession?.participantId, linkSessionProof: linkSession?.csrfToken, recoveryId: link?.recoveryId ?? undefined });
    }

    async function complete(c: BrowserAction) {
      const proof = c.cookie(proofCookie);
      const state = c.query('state');
      c.setCookie(proofCookie, '', { ...cookies, maxAge: 0 });
      const handoff = proof && state ? await continuations.consume(state, proof) : undefined;
      const intent = handoff && { ...handoff, ...handoff.payload };
      if (!intent || !state) return c.text('This sign-in request is unavailable. Return to sign in and try again.', 400);
      const failedReauthentication = `${intent.destination}&verification=failed`;

      try {
        const current = intent.linkParticipantId ? await sessions.resolve(c.request.headers.get('cookie') ?? null) : null;
        if (intent.linkParticipantId && (!current || current.participantId !== intent.linkParticipantId || current.csrfToken !== intent.linkSessionProof)) {
          return c.redirect(intent.reauthenticationIdentityId ? failedReauthentication : `${accountPath}?issue=expired`, 303);
        }
        if (intent.afterProviderLogout && current) return startProvider(c, {
          provider: intent.provider, destination: intent.destination, linkParticipantId: current.participantId, linkSessionProof: current.csrfToken,
          connectionCheckId: intent.connectionCheckId ?? undefined, connectionCheckRevision: intent.connectionCheckRevision ?? undefined,
          recoveryId: intent.recoveryId ?? undefined,
        });
        if (intent.afterProviderLogout) return c.redirect(intent.destination, 303);
        const tokens = await browser.complete(c.request.url, { state, verifier: intent.verifier, nonce: intent.nonce },
          intent.recoveryId || intent.reauthenticationIdentityId ? 600 : undefined);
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
          c.setCookie(sessionCookie, refreshed.identifier, { ...cookies, expires: refreshed.expiresAt });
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
          c.setCookie(setupCookie, cookie, { ...cookies, maxAge: setupSessionSeconds });
          return c.redirect(destination.pathname + destination.search + destination.hash, 303);
        }
        if (intent.connectionCheckId && intent.connectionCheckRevision && current) {
          const admin = await ctx.teamseedPrincipals.api(c.request);
          if (!admin) return c.redirect(`${adminIdentityPath}?test=unavailable`, 303);
          const passed = Boolean(claims && verifiedSubject(intent.provider, claims));
          const saved = await reportConnectionCheck(ctx.teamseedPool, admin, intent.connectionCheckId, intent.connectionCheckRevision, passed);
          if (tokens.id_token) await sessions.updateProviderLogoutHint(c.request, tokens.id_token);
          const result = new URL(intent.destination, config.origin);
          result.searchParams.set('test', saved && passed ? 'passed' : 'failed');
          if (result.searchParams.has('tab') || result.searchParams.has('view')) result.searchParams.set('tested', intent.connectionCheckId);
          return c.redirect(result.pathname + result.search, 303);
        }
        if (intent.provider !== 'teamseed' && !await brokerAvailable(ctx.publishingDataAccess, ctx.teamseedPool, config, intent.provider)) return c.redirect(providerRecovery(intent.destination, intent.provider), 303);
        if (intent.recoveryId && current) {
          const actor = await ctx.teamseedPrincipals.api(c.request);
          const now = new Date();
          const proved = actor && claims && freshAuthentication(claims.auth_time, intent.issuedAt, now)
            && await recordRecoveryProof(ctx.teamseedPool, actor, intent.recoveryId, intent.provider, config.issuer.href, claims);
          if (proved && tokens.id_token) await sessions.updateProviderLogoutHint(c.request, tokens.id_token);
          return c.redirect(`${accountPath}?${proved ? 'recovery=verified' : 'issue=recovery'}`, 303);
        }
        if (current) {
          const bound = claims && await linkLocalSubject(ctx.publishingDataAccess.identities, ctx.teamseedPool, intent.provider, config.issuer.href, claims, useFixtureAccounts);
          if (bound && bound.participantId !== current.participantId && current.identityId) {
            const actor = await ctx.teamseedPrincipals.api(c.request);
            if (!actor) return c.redirect(`${accountPath}?issue=link`, 303);
            await openIdentityRecovery(ctx.teamseedPool, actor.workspaceId, { id: current.identityId, participantId: current.participantId }, bound);
            if (tokens.id_token) await sessions.updateProviderLogoutHint(c.request, tokens.id_token);
            return c.redirect(`${accountPath}?recovery=opened`, 303);
          }
          const linked = claims && await completeIdentityLink(ctx.publishingDataAccess.identities, ctx.teamseedPool, current.participantId, intent.provider, config.issuer.href, claims);
          if (linked && tokens.id_token) await sessions.updateProviderLogoutHint(c.request, tokens.id_token);
          return c.redirect(`${accountPath}?${linked ? `connected=${intent.provider}` : 'issue=link'}`, 303);
        }
        const existing = claims ? await linkLocalSubject(ctx.publishingDataAccess.identities, ctx.teamseedPool, intent.provider, config.issuer.href, claims, useFixtureAccounts) : null;
        const resume = identifyResume(new URL(intent.destination, config.origin).pathname);
        const identity = claims ? await recordVerifiedInvitationIdentity(ctx.publishingDataAccess.identities, ctx.teamseedPool, {
          workspaceId: ctx.teamseedInstallation.workspaceId, invitationId: resume?.routeId === 'invitation' ? resume.params.invitationId : undefined,
          existing, provider: intent.provider, issuer: config.issuer.href, claims,
        }) : null;
        if (!identity || !tokens.id_token) return c.redirect(`${signInPath}?issue=account`, 303);
        const session = await sessions.issue(identity.participantId, new Date(Date.now() + 8 * 60 * 60 * 1000),
          { id: identity.id, logoutHint: tokens.id_token, authenticatedAt: authentication });
        c.setCookie(sessionCookie, session.identifier, { ...cookies, expires: session.expiresAt });
        return c.redirect(intent.destination, 303);
      } catch {
        if (intent.reauthenticationIdentityId) return c.redirect(failedReauthentication, 303);
        return c.text('The provider response could not be verified. Return to sign in and try again.', 400);
      }
    }

    return {
      'teamseed-sign-in': (request: Request) => {
        const action = browserAction(request);
        if (action.query('provider') === undefined && action.query('sign-out') === undefined) return;
        return begin(action);
      },
      'teamseed-sign-out': (request: Request) => signOut(browserAction(request)),
      'identity-return': (request: Request) => complete(browserAction(request)),
    };
}

const actions = new WeakMap<object, Awaited<ReturnType<typeof signInActions>>>();

export default definePlugin({
  native: [
    {id: 'teamseed-sign-in', method: 'GET', path: '/sign-in', fallthrough: true},
    {id: 'teamseed-sign-out', method: 'POST', path: '/sign-in'},
    {id: 'identity-return', method: 'GET', path: '/auth/oidc/callback'},
  ],
  inject: ['browserSessionStorage','oidcHandoffs', 'teamseedConfig','teamseedPool','teamseedPrincipals','teamseedInstallation','browserIdentity','teamseedBrowserSessions','publishingDataAccess'],
  async apply(ctx) {
    actions.set(ctx, await signInActions(ctx, ctx.teamseedConfig));
  },
  nativeHandlers(ctx) {
    return actions.get(ctx)!;
  },
});

import type { Context } from 'cordis';
import type { WorkspaceSignInPolicy } from '@fractalsynapse/treeseed/identity/workspace-sign-in';
import { sessionCookie } from './browser-sessions.ts';
import { linkLocalSubject, verifiedSubject } from './local-accounts.ts';
import { brokerAvailable } from './identity-connections.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { consumeBrowserIntent, readBrowserCookie } from './browser-intents.ts';
import { identifyResume, safeResume } from './return-paths.ts';
import { recordVerifiedInvitationIdentity } from './membership/invited-identity.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { issueFoundingProof, revokeFoundingProof, setupCookie, setupSessionSeconds } from '../../founding/src/proof.ts';
import { normalizeOrganizationName } from '../../runtime/src/installation.ts';
import { signInDetailsPath } from './account-sign-in/identity.ts';

export function cooperativeSignInPolicy(ctx: Context): WorkspaceSignInPolicy {
  const { teamseedConfig: config, teamseedInstallation: installation, publishingDatabase: db, publishingDataAccess: data } = ctx;
  const signIn = sitePath('sign-in');
  const adminIdentity = sitePath('admin-identity');
  const participantSource = () => ctx.get('cooperativeParticipantSource');
  return {
    origin: config.origin, issuer: config.issuer, backchannel: config.identityOrigin,
    clientId: 'teamseed-web', callback: sitePath('identity-return'), scope: 'cooperative',
    cookies: { proof: 'teamseed_oidc_proof', session: sessionCookie }, sessions: ctx.teamseedBrowserSessions,
    localProvider: 'teamseed', providerClaim: 'teamseed_provider',
    aliases: Object.fromEntries(Object.entries(config.brokers).map(([id, { alias }]) => [id, alias])),
    paths: { signIn, account: sitePath('account'), workspace: sitePath('workspace'), identityAdministration: adminIdentity },
    safeResume: path => safeResume(path, config.origin),
    signedOutDestination: resume => identifyResume(resume)?.routeId === 'invitation'
      ? `${signIn}?${new URLSearchParams({ provider: 'teamseed', continue: resume })}` : sitePath('home'),
    accountEditor: signInDetailsPath,
    continuation: (id, request) => consumeBrowserIntent(db, id, readBrowserCookie(request.headers.get('cookie'))),
    providerAvailable: provider => brokerAvailable(data, db, config, provider),
    checkDestination: path => path === `${sitePath('admin-organization')}?tab=sign-in` || path === `${adminIdentity}?view=sign-in`
      ? path : adminIdentity,
    async beginCheck(request, id) {
      const actor = await ctx.teamseedPrincipals.api(request);
      return actor ? ctx.workspaceIdentityConnections.beginCheck(actor as never, id) : undefined;
    },
    async recordCheck(request, id, revision, passed) {
      const actor = await ctx.teamseedPrincipals.api(request);
      return actor ? ctx.workspaceIdentityConnections.reportCheck(actor as never, id, revision, passed) : undefined;
    },
    async recordRecovery(request, id, provider, claims) {
      const actor = await ctx.teamseedPrincipals.api(request);
      if (!actor) return undefined;
      const subject = verifiedSubject(provider, claims);
      return subject ? ctx.workspaceRecovery.prove(actor, id, provider, config.issuer.href, subject, visualReferenceTime() ?? new Date()) : false;
    },
    async openRecovery(request, current, bound) {
      const actor = await ctx.teamseedPrincipals.api(request);
      if (!actor) return false;
      await ctx.workspaceRecovery.open(actor.workspaceId, current, bound);
      return true;
    },
    lookupIdentity: (provider, _subject, claims) => linkLocalSubject(data.identities, db, provider, config.issuer.href, claims,
      participantSource()?.link?.(provider, claims, installation.workspaceId)),
    allowLink: (provider, claims, participant) => participantSource()?.mayLink?.(provider, claims, participant) ?? true,
    resolveSignIn(provider, claims, destination, existing) {
      const resume = identifyResume(new URL(destination, config.origin).pathname);
      return recordVerifiedInvitationIdentity(data.identities, db, {
        workspaceId: installation.workspaceId, invitationId: resume?.routeId === 'invitation' ? resume.params.invitationId : undefined,
        existing: existing ?? null, provider, issuer: config.issuer.href, claims,
      });
    },
    setup: {
      required: installation.setupRequired,
      destination(resume) {
        const path = sitePath('founding-setup');
        const destination = new URL(resume, config.origin);
        return destination.pathname === path ? destination : new URL(path, config.origin);
      },
      proofCookie: { name: setupCookie, lifetime: setupSessionSeconds },
      clearProof: request => revokeFoundingProof(db, installation.workspaceId, request),
      async issueProof(claims, subject, token) {
        const email = typeof claims.email === 'string' && normalizeOrganizationName(claims.email);
        if (!email) return undefined;
        const displayName = typeof claims.name === 'string' && normalizeOrganizationName(claims.name);
        return issueFoundingProof(db, installation.workspaceId, {
          issuer: config.issuer.href, subject, email, display_name: displayName || email, logout_hint: token,
        });
      },
    },
  };
}

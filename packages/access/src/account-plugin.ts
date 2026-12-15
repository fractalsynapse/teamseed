import type { Context } from 'cordis';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import type { IdentityProvider } from './local-accounts.ts';
import { issueBrowserIntent } from './browser-intents.ts';
import { beginIdentityLink, unlinkIdentity } from './identity-management.ts';
import { getIdentityRecovery, listIdentityRecoveries, resolveIdentityRecovery } from './identity-recovery.ts';
import { resolveResume } from './return-paths.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { accountSignInChanges } from './account-sign-in/changes.ts';
import { accountSignInMail, accountSignInProvider, hostedAccountSignInMail, type Confirmation, type DirectChange, type SignInChange } from './account-sign-in/provider.ts';
import { beginAccountReauthentication } from './account-sign-in/reauthentication.ts';
import type { ProtectedEditor } from './account-sign-in/identity.ts';

export const accountPlugin = {
  inject: ['teamseedOperations', 'teamseedPool'],
  apply(ctx: Context, config: LocalConfig) {
    const signInChanges = accountSignInChanges({ pool: ctx.teamseedPool, issuer: config.issuer.href,
      provider: accountSignInProvider(config),
      send: config.hosted
        ? hostedAccountSignInMail(process.env.TEAMSEED_ACCOUNT_SMTP_URL, process.env.TEAMSEED_ACCOUNT_MAIL_FROM)
        : accountSignInMail(process.env.TEAMSEED_ACCOUNT_MAIL_ORIGIN),
      secret: process.env.TEAMSEED_ACCOUNT_CODE_SECRET });
    ctx.effect(() => ctx.teamseedOperations.register('getAccountSignInDetails', (_, principal) => {
      if (!principal) throw unavailableRecord();
      return signInChanges.read(principal);
    }));
    ctx.effect(() => ctx.teamseedOperations.register('saveAccountSignInDetails', ({ body, header }, principal) => {
      if (!principal) throw unavailableRecord();
      return signInChanges.save(principal, body as DirectChange, String(header['Idempotency-Key']));
    }));
    ctx.effect(() => ctx.teamseedOperations.register('reauthenticateAccountSignInDetails', ({ body, header }, principal) => {
      if (!principal) throw unavailableRecord();
      return beginAccountReauthentication(ctx.teamseedPool, config.issuer.href, principal, (body as { kind: ProtectedEditor }).kind,
        String(header['Idempotency-Key']));
    }));
    ctx.effect(() => ctx.teamseedOperations.register('beginAccountSignInChange', ({ body, header }, principal) => {
      if (!principal) throw unavailableRecord();
      return signInChanges.begin(principal, body as SignInChange, String(header['Idempotency-Key']));
    }));
    ctx.effect(() => ctx.teamseedOperations.register('confirmAccountSignInChange', ({ body, header, path }, principal) => {
      if (!principal) throw unavailableRecord();
      return signInChanges.confirm(principal, String(path.changeId), body as Confirmation, String(header['Idempotency-Key']));
    }));
    ctx.effect(() => ctx.teamseedOperations.register('createContinuation', async ({ body, header, browserCookie }) => {
      const requested = body as { routeId: string; params?: Record<string, string> };
      const destination = resolveResume(requested.routeId, requested.params ?? {});
      if (!destination) throw unavailableRecord();
      return issueBrowserIntent(ctx.teamseedPool, {
        cookie: browserCookie, csrf: typeof header['X-CSRF-Token'] === 'string' ? header['X-CSRF-Token'] : null,
        destination, workspaceId: 'local_browser_return', idempotencyKey: String(header['Idempotency-Key']),
      });
    }));
    ctx.effect(() => ctx.teamseedOperations.register('beginIdentityLink', async ({ body, header }, principal) => {
      if (!principal) throw unavailableRecord();
      return beginIdentityLink(ctx.teamseedPool, principal, (body as { provider: IdentityProvider }).provider, String(header['Idempotency-Key']));
    }));
    ctx.effect(() => ctx.teamseedOperations.register('beginIdentityRecoveryProof', ({ body, header, path }, principal) => {
      if (!principal) throw unavailableRecord();
      return beginIdentityLink(ctx.teamseedPool, principal, (body as { provider: IdentityProvider }).provider,
        String(header['Idempotency-Key']), String(path.recoveryId));
    }));
    ctx.effect(() => ctx.teamseedOperations.register('listIdentityRecoveryCases', ({ query }, principal) => {
      if (!principal) throw unavailableRecord();
      return listIdentityRecoveries(ctx.teamseedPool, principal, query);
    }));
    ctx.effect(() => ctx.teamseedOperations.register('getIdentityRecoveryCase', ({ path }, principal) => {
      if (!principal) throw unavailableRecord();
      return getIdentityRecovery(ctx.teamseedPool, principal, String(path.recoveryId));
    }));
    ctx.effect(() => ctx.teamseedOperations.register('recordIdentityRecoveryDisposition', ({ body, header, path }, principal) => {
      if (!principal) throw unavailableRecord();
      return resolveIdentityRecovery(ctx.teamseedPool, principal, String(path.recoveryId), body as Parameters<typeof resolveIdentityRecovery>[3],
        String(header['Idempotency-Key']));
    }));
    ctx.effect(() => ctx.teamseedOperations.register('unlinkIdentity', async ({ path, header }, principal) => {
      if (!principal) throw unavailableRecord();
      return unlinkIdentity(ctx.teamseedPool, principal, String(path.identityId), String(header['Idempotency-Key']));
    }));
  },
};

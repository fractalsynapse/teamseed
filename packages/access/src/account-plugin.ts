import type { Principal } from './principal.ts';
import { definePlugin, defineOperations } from '@fractalsynapse/treeseed/sdk';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import type { IdentityProvider } from './local-accounts.ts';
import { issueBrowserIntent } from './browser-intents.ts';
import { beginIdentityLink, unlinkIdentity } from './identity-management.ts';
import { getIdentityRecovery, listIdentityRecoveries, resolveIdentityRecovery } from './identity-recovery.ts';
import { resolveResume } from './return-paths.ts';
import { accountSignInChanges } from './account-sign-in/changes.ts';
import { accountSignInMail, accountSignInProvider, hostedAccountSignInMail, type Confirmation, type DirectChange, type SignInChange } from './account-sign-in/provider.ts';
import { beginAccountReauthentication } from './account-sign-in/reauthentication.ts';
import type { ProtectedEditor } from './account-sign-in/identity.ts';

export default definePlugin({
  inject: ['teamseedConfig','teamseedPool','identityAccounts','browserSessionStorage','publishingDataAccess'],
  operations: defineOperations<Principal>()(ctx => {
    const config = ctx.teamseedConfig;
    const signInChanges = accountSignInChanges({ pool: ctx.teamseedPool, storage: ctx.browserSessionStorage, issuer: config.issuer.href,
      provider: accountSignInProvider(config, ctx.identityAccounts),
      send: config.hosted
        ? hostedAccountSignInMail(process.env.TEAMSEED_ACCOUNT_SMTP_URL, process.env.TEAMSEED_ACCOUNT_MAIL_FROM)
        : accountSignInMail(process.env.TEAMSEED_ACCOUNT_MAIL_ORIGIN),
      secret: process.env.TEAMSEED_ACCOUNT_CODE_SECRET });
    return { ctx, config, signInChanges };
  }, {
      getAccountSignInDetails: ({ signInChanges }) => (_, principal) => {
          if (!principal) throw unavailableRecord();
          return signInChanges.read(principal);
      },
      saveAccountSignInDetails: ({ signInChanges }) => ({ body, header }, principal) => {
          if (!principal) throw unavailableRecord();
          return signInChanges.save(principal, body as DirectChange, String(header['Idempotency-Key']));
      },
      reauthenticateAccountSignInDetails: ({ ctx, config }) => ({ body, header }, principal) => {
          if (!principal) throw unavailableRecord();
          return beginAccountReauthentication(ctx.browserSessionStorage, ctx.teamseedPool, config.issuer.href, principal, (body as { kind: ProtectedEditor }).kind,
            String(header['Idempotency-Key']));
      },
      beginAccountSignInChange: ({ signInChanges }) => ({ body, header }, principal) => {
          if (!principal) throw unavailableRecord();
          return signInChanges.begin(principal, body as SignInChange, String(header['Idempotency-Key']));
      },
      confirmAccountSignInChange: ({ signInChanges }) => ({ body, header, path }, principal) => {
          if (!principal) throw unavailableRecord();
          return signInChanges.confirm(principal, String(path.changeId), body as Confirmation, String(header['Idempotency-Key']));
      },
      createContinuation: ({ ctx }) => async ({ body, header, browserCookie }) => {
          const requested = body as { routeId: string; params?: Record<string, string> };
          const destination = resolveResume(requested.routeId, requested.params ?? {});
          if (!destination) throw unavailableRecord();
          return issueBrowserIntent(ctx.publishingDataAccess, ctx.teamseedPool, {
            cookie: browserCookie, csrf: typeof header['X-CSRF-Token'] === 'string' ? header['X-CSRF-Token'] : null,
            destination, workspaceId: 'local_browser_return', idempotencyKey: String(header['Idempotency-Key']),
          });
      },
      beginIdentityLink: ({ ctx }) => async ({ body, header }, principal) => {
          if (!principal) throw unavailableRecord();
          return beginIdentityLink(ctx.publishingDataAccess, ctx.teamseedPool, principal, (body as { provider: IdentityProvider }).provider, String(header['Idempotency-Key']));
      },
      beginIdentityRecoveryProof: ({ ctx }) => ({ body, header, path }, principal) => {
          if (!principal) throw unavailableRecord();
          return beginIdentityLink(ctx.publishingDataAccess, ctx.teamseedPool, principal, (body as { provider: IdentityProvider }).provider,
            String(header['Idempotency-Key']), String(path.recoveryId));
      },
      listIdentityRecoveryCases: ({ ctx }) => ({ query }, principal) => {
          if (!principal) throw unavailableRecord();
          return listIdentityRecoveries(ctx.publishingDataAccess, ctx.teamseedPool, principal, query);
      },
      getIdentityRecoveryCase: ({ ctx }) => ({ path }, principal) => {
          if (!principal) throw unavailableRecord();
          return getIdentityRecovery(ctx.publishingDataAccess, ctx.teamseedPool, principal, String(path.recoveryId));
      },
      recordIdentityRecoveryDisposition: ({ ctx }) => ({ body, header, path }, principal) => {
          if (!principal) throw unavailableRecord();
          return resolveIdentityRecovery(ctx.publishingDataAccess, ctx.teamseedPool, principal, String(path.recoveryId), body as Parameters<typeof resolveIdentityRecovery>[4],
            String(header['Idempotency-Key']));
      },
      unlinkIdentity: ({ ctx }) => async ({ path, header }, principal) => {
          if (!principal) throw unavailableRecord();
          return unlinkIdentity(ctx.publishingDataAccess, ctx.browserSessionStorage, ctx.teamseedPool, principal, String(path.identityId), String(header['Idempotency-Key']));
      },
    }),
});

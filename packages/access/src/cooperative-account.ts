import type { Context } from 'cordis';
import type { Principal } from './principal.ts';
import { scopedCapability } from './authority.ts';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { requireInstallationWorkspace } from '../../runtime/src/installation.ts';
import { defineOperations, definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { AccountOperationScope } from '@fractalsynapse/treeseed/identity/account-workflow';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import type { IdentityProvider } from './local-accounts.ts';
import { issueBrowserIntent } from './browser-intents.ts';
import { beginIdentityLink, unlinkIdentity } from './identity-management.ts';
import { getIdentityRecovery, listIdentityRecoveries, resolveIdentityRecovery } from './identity-recovery.ts';
import { resolveResume } from './return-paths.ts';
import { accountSignInChanges } from './account-sign-in/changes.ts';
import { accountSignInMail, accountSignInProvider, hostedAccountSignInMail } from './account-sign-in/provider.ts';
import { beginAccountReauthentication } from './account-sign-in/reauthentication.ts';
import { participantOperation } from '../../runtime/src/operations.ts';

function credentialScope(ctx: Context): AccountOperationScope<Principal> {
    const config = ctx.teamseedConfig;
    const signInChanges = accountSignInChanges({ pool: ctx.teamseedPool, storage: ctx.browserSessionStorage, issuer: config.issuer.href,
      provider: accountSignInProvider(config, ctx.identityAccounts),
      send: config.hosted
        ? hostedAccountSignInMail(process.env.TEAMSEED_ACCOUNT_SMTP_URL, process.env.TEAMSEED_ACCOUNT_MAIL_FROM)
        : accountSignInMail(process.env.TEAMSEED_ACCOUNT_MAIL_ORIGIN),
      secret: process.env.TEAMSEED_ACCOUNT_CODE_SECRET }, ctx.accountWorkflows.accountSignInChanges);
    return { signInChanges, unavailable: unavailableRecord,
      reauthenticate: (actor, editor, key) =>
        beginAccountReauthentication(ctx.browserSessionStorage, ctx.teamseedPool, config.issuer.href, actor, editor, key),
    };
}

function bindAccountSettings(ctx: Context) {
    const config = ctx.teamseedConfig;
    const settings = ctx.accountWorkflows.workspaceSignInSettings<Principal>(ctx.publishingDataAccess, ctx.teamseedPool, {
      async authorize(db, actor) {
        const workspace = await requireInstallationWorkspace(ctx.publishingDataAccess, db);
        if (actor.kind !== 'human' || actor.workspaceId !== workspace.id || !scopedCapability(actor, 'identity:admin', null)) {
          throw new OperationProblem(403, 'not_authorized', 'Sign-in settings require identity administration.');
        }
      },
      providers: new Set(['teamseed', ...Object.keys(config.brokers)]),
      invalid: message => new OperationProblem(422, 'invalid_input', message),
      conflict: revision => new OperationProblem(409, 'version_conflict', 'Sign-in options changed. Review the current settings.', { currentRevision: revision }),
      idempotencyConflict: message => new IdempotencyConflict(message),
    });
    return { ctx, settings };
}

export const cooperativeAccountOperations = defineOperations<Principal>()(bindAccountSettings, {
      getSignInSettings: ({ settings }) => participantOperation((_input, actor) => settings.read(actor)),
      saveSignInSettings: ({ settings }) => participantOperation(({ body }, actor, key) =>
        settings.save(actor, body as Parameters<typeof settings.save>[1], key)),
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
    });

export default definePlugin({
  provides: ['accountOperationScope'],
  inject: ['teamseedConfig','teamseedPool','browserSessionStorage','identityAccounts','accountWorkflows'],
  apply(ctx) { ctx.provide('accountOperationScope', credentialScope(ctx)); },
});

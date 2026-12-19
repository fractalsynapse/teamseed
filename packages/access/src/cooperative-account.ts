import type { Context } from 'cordis';
import type { Principal } from './principal.ts';
import { scopedCapability } from './authority.ts';
import { IdempotencyConflict } from '../../runtime/src/idempotency.ts';
import { requireInstallationWorkspace } from '../../runtime/src/installation.ts';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { AccountOperationScope } from '@fractalsynapse/treeseed/identity/account-workflow';
import { OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import type { IdentityProvider } from './local-accounts.ts';
import { issueBrowserIntent } from './browser-intents.ts';
import { readCooperativeAccount } from './identity-management.ts';
import { getIdentityRecovery, listIdentityRecoveries, mayProveRecovery, resolveIdentityRecovery } from './identity-recovery.ts';
import { resolveResume } from './return-paths.ts';
import { accountSignInChanges } from './account-sign-in/changes.ts';
import { accountSignInMail, accountSignInProvider, hostedAccountSignInMail } from './account-sign-in/provider.ts';
import { beginAccountReauthentication } from './account-sign-in/reauthentication.ts';
import type { SignInSettingsOperations } from '@fractalsynapse/treeseed/identity/sign-in-settings-operations';
import type { IdentityLinkPolicy } from '@fractalsynapse/treeseed/identity/link-operations';

function credentialScope(ctx: Context): AccountOperationScope<Principal> {
    const config = ctx.teamseedConfig;
    const signInChanges = accountSignInChanges({ pool: ctx.publishingDatabase, storage: ctx.browserSessionStorage, issuer: config.issuer.href,
      provider: accountSignInProvider(config, ctx.identityAccounts),
      send: config.hosted
        ? hostedAccountSignInMail(process.env.TEAMSEED_ACCOUNT_SMTP_URL, process.env.TEAMSEED_ACCOUNT_MAIL_FROM)
        : accountSignInMail(process.env.TEAMSEED_ACCOUNT_MAIL_ORIGIN),
      secret: process.env.TEAMSEED_ACCOUNT_CODE_SECRET }, ctx.accountWorkflows.accountSignInChanges);
    return { signInChanges, unavailable: unavailableRecord,
      reauthenticate: (actor, editor, key) =>
        beginAccountReauthentication(ctx.browserSessionStorage, ctx.publishingDatabase, config.issuer.href, actor, editor, key),
    };
}

function signInSettingsPolicy(ctx: Context): SignInSettingsOperations<Principal> {
    const config = ctx.teamseedConfig;
    const settings = ctx.accountWorkflows.workspaceSignInSettings<Principal>(ctx.publishingDataAccess, ctx.publishingDatabase, {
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
    return {
      unavailable: unavailableRecord,
      read: settings.read,
      save: (actor, input, key) => settings.save(actor, input as Parameters<typeof settings.save>[1], key),
      continuation(routeId, params, cookie, csrf, key) {
        const destination = resolveResume(routeId, params);
        if (!destination) throw unavailableRecord();
        return issueBrowserIntent(ctx.publishingDataAccess, ctx.publishingDatabase, {
          cookie, csrf, destination, workspaceId: 'local_browser_return', idempotencyKey: key,
        });
      },
    };
}

function identityLinkPolicy(ctx: Context): IdentityLinkPolicy<Principal> {
  const { publishingDataAccess: data, publishingDatabase: pool, browserSessionStorage: storage } = ctx;
  const links = ctx.accountWorkflows.identityLinkWorkflow<Principal, IdentityProvider, Awaited<ReturnType<typeof readCooperativeAccount>>>(
    data, storage, pool, {
      account: (db, actor) => readCooperativeAccount(data, ctx.accountWorkflows.readParticipantAccount, db, actor),
      authorizeRecovery: mayProveRecovery,
      usable: (provider, verified) => provider === 'teamseed' || verified.includes(provider),
      signInPath: sitePath('sign-in'),
      accountPath: sitePath('account'),
      unavailable: unavailableRecord,
      conflict: message => new OperationProblem(409, 'transition_conflict', message),
      idempotencyConflict: message => new IdempotencyConflict(message),
    });
  return {
    unavailable: unavailableRecord,
    begin: (actor, provider, key, recovery) => links.begin(actor, provider as IdentityProvider, key, recovery),
    recoveryCases: (actor, query) => listIdentityRecoveries(data, pool, actor, query),
    recoveryCase: (actor, id) => getIdentityRecovery(data, pool, actor, id),
    resolveRecovery: (actor, id, input, key) =>
      resolveIdentityRecovery(data, pool, actor, id, input as Parameters<typeof resolveIdentityRecovery>[4], key),
    unlink: links.unlink,
  };
}

export default definePlugin({
  provides: ['accountOperationScope', 'signInSettingsPolicy', 'identityLinkPolicy'],
  inject: ['teamseedConfig', 'publishingDatabase', 'browserSessionStorage', 'identityAccounts', 'accountWorkflows', 'publishingDataAccess'],
  apply(ctx) {
    ctx.provide('accountOperationScope', credentialScope(ctx));
    ctx.provide('signInSettingsPolicy', signInSettingsPolicy(ctx));
    ctx.provide('identityLinkPolicy', identityLinkPolicy(ctx));
  },
});

import type {} from '@fractalsynapse/treeseed/publishing/identity';
import { definePlugin } from '@fractalsynapse/treeseed/sdk';
import type { WorkspaceAccountPolicy } from '@fractalsynapse/treeseed/identity/workspace-account-assembly';
import type { Principal } from './principal.ts';
import { scopedCapability } from './authority.ts';
import { requireInstallationWorkspace } from '../../runtime/src/installation.ts';
import { OperationProblem } from '../../runtime/src/problem.ts';
import { visualReferenceTime } from '../../runtime/src/visual-reference-time.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { issueBrowserIntent } from './browser-intents.ts';
import { readCooperativeAccount } from './identity-management.ts';
import { cooperativeRecovery } from './identity-recovery.ts';
import { resolveResume } from './return-paths.ts';

export default definePlugin({
  provides: ['workspaceAccountPolicy'],
  inject: ['teamseedConfig', 'installedWorkspaceIdentity', 'publishingDatabase', 'accountWorkflows', 'publishingDataAccess'],
  apply(ctx) {
    const { teamseedConfig: config, publishingDataAccess: data, publishingDatabase: pool } = ctx;
    const policy: WorkspaceAccountPolicy<Principal> = {
      credential: {
        issuer: config.issuer.href, provider: 'teamseed', product: 'Teamseed',
        recoveryText: 'contact your cooperative through Teamseed account recovery',
        hosted: config.hosted, admin: ctx.installedWorkspaceIdentity.admin,
        smtp: process.env.TEAMSEED_ACCOUNT_SMTP_URL, from: process.env.TEAMSEED_ACCOUNT_MAIL_FROM,
        mailOrigin: process.env.TEAMSEED_ACCOUNT_MAIL_ORIGIN, secret: process.env.TEAMSEED_ACCOUNT_CODE_SECRET,
        providerUnavailable: () => new OperationProblem(503, 'unavailable', 'Teamseed couldn’t reach your sign-in provider. Try again in a moment.'),
        reauthenticationConflict: () => new OperationProblem(409, 'idempotency_conflict', 'Start a new sign-in verification.'),
        problem: (...args) => new OperationProblem(...args),
      },
      signInPath: sitePath('sign-in'),
      accountPath: sitePath('account'),
      providers: new Set(['teamseed', ...Object.keys(config.brokers)]),
      async authorizeSettings(db, actor) {
        const workspace = await requireInstallationWorkspace(data, db);
        if (actor.kind !== 'human' || actor.workspaceId !== workspace.id || !scopedCapability(actor, 'identity:admin', null)) {
          throw new OperationProblem(403, 'not_authorized', 'Sign-in settings require identity administration.');
        }
      },
      settingsConflict: revision => new OperationProblem(409, 'version_conflict', 'Sign-in options changed. Review the current settings.', { currentRevision: revision }),
      continuation: {
        resolve: resolveResume,
        issue: (destination, cookie, csrf, idempotencyKey) =>
          issueBrowserIntent(data, pool, { cookie, csrf, destination, workspaceId: 'local_browser_return', idempotencyKey }),
      },
      account: (db, actor) => readCooperativeAccount(data, ctx.accountWorkflows.readParticipantAccount, db, actor),
      recovery: cooperativeRecovery(data),
      referenceTime: visualReferenceTime,
    };
    ctx.provide('workspaceAccountPolicy', policy);
  },
});

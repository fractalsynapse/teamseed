import type { Context } from 'cordis';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import type { IdentityProvider } from './local-accounts.ts';
import { issueBrowserIntent } from './browser-intents.ts';
import { beginIdentityLink, readAccount, unlinkIdentity } from './identity-management.ts';
import { getIdentityRecovery, listIdentityRecoveries, resolveIdentityRecovery } from './identity-recovery.ts';
import { resolveResume } from './return-paths.ts';

export const accountPlugin = {
  inject: ['teamseedOperations', 'teamseedPool'],
  apply(ctx: Context) {
    ctx.effect(() => ctx.teamseedOperations.register('createContinuation', async ({ body, header, browserCookie }) => {
      const requested = body as { routeId: string; params?: Record<string, string> };
      const destination = resolveResume(requested.routeId, requested.params ?? {});
      if (!destination) throw unavailableRecord();
      return issueBrowserIntent(ctx.teamseedPool, {
        cookie: browserCookie, csrf: typeof header['X-CSRF-Token'] === 'string' ? header['X-CSRF-Token'] : null,
        destination, workspaceId: 'local_browser_return', idempotencyKey: String(header['Idempotency-Key']),
      });
    }));
    ctx.effect(() => ctx.teamseedOperations.register('getSession', async (_input, principal) => {
      if (!principal) throw unavailableRecord();
      return readAccount(ctx.teamseedPool, principal);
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

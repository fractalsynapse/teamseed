import type { Context } from 'cordis';
import { sitePath } from '../../contracts/src/site.ts';
import { unavailableRecord } from '../../runtime/src/problem.ts';
import { localAccounts } from './local-accounts.ts';
import { issueBrowserIntent } from './browser-intents.ts';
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
      if (!principal || !Object.hasOwn(localAccounts, principal.id)) throw unavailableRecord();
      const account = localAccounts[principal.id];
      const query = await ctx.teamseedPool.query<{ id: string; provider: string; linked_at: Date }>(`
        SELECT id, provider, linked_at FROM participant_identities WHERE participant_id = $1 ORDER BY provider, id
      `, [principal.id]);
      return {
        participantId: principal.id, displayName: account.displayName, capabilities: principal.capabilities,
        identities: query.rows.map((item) => ({ id: item.id, provider: item.provider, label: item.provider === 'platfolio' ? 'Platfolio' : 'Fractal Synapse', linkedAt: item.linked_at.toISOString() })),
        memberships: [], nextPath: sitePath('workspace'),
      };
    }));
  },
};

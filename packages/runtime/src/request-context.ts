import type { Context } from 'cordis';
import { sharedCooperativePages } from '../../ui/src/site/shared-pages.ts';
import { workspaceEntry } from '../../ui/src/site/workspace-entry.ts';
import { apiEndpoint } from '../../ui/src/site/api-client.ts';
import { mcpPath } from './product-catalog.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { brokerAvailable } from '../../access/src/identity-connections.ts';
import type { LocalConfig } from './local-config.ts';
import { readPublicProfile, type PublicWorkspaceProfile } from './installation.ts';

export type WebLocals = { mcpEndpoint: string; platfolioSignIn?: boolean; teamseedPasswordReset?: string;
  signInBrokerLabels?: ReadonlyMap<string, string>;
  publicProfile: PublicWorkspaceProfile; retainedWorkspaceLayout: boolean; wordmarkTreatment?: { brightness: number; contrast: number } };
export function teamSeedPageContext(ctx: Context, config: LocalConfig) {
  const mcpEndpoint = new URL(mcpPath, config.origin).href;
  const passwordReset = new URL(`${config.issuer.pathname}/login-actions/reset-credentials`, config.issuer);
  passwordReset.searchParams.set('client_id', 'teamseed-web');

  const { retainedWorkspaceLayout } = ctx.teamseedInstallation;
  const signInBrokerLabels = new Map(Object.entries(config.brokers).map(([key, { label }]) => [key, label]));
  return async function render(request: Request) {
    const url = new URL(request.url);
    const path = url.pathname;
    if ((path === '/' || path === '/work' || path.startsWith('/work/')) && await ctx.teamseedInstallation.setupRequired()) {
      return new Response(null, { status: 303, headers: { Location: sitePath('founding-setup'), 'Cache-Control': 'no-store' } });
    }
    const showProvider = path === sitePath('sign-in') || path === sitePath('account-recovery');
    const publicProfile = await readPublicProfile(ctx.publishingDataAccess, ctx.publishingDatabase, config);
    const wordmark = publicProfile.branding?.wordmarkPath;
    const digest = wordmark?.split('/').at(-1);
    const treatment = digest ? await ctx.publishingDataAccess.workspaces.brandAssets.treatment(
      ctx.publishingDatabase, ctx.teamseedInstallation.workspaceId, 'wordmark', digest) : undefined;
    const locals: WebLocals = { mcpEndpoint, publicProfile, retainedWorkspaceLayout, wordmarkTreatment: treatment };
    if (showProvider || (!retainedWorkspaceLayout && path === sitePath('membership-request'))) {
      locals.platfolioSignIn = await brokerAvailable(ctx.publishingDataAccess, ctx.publishingDatabase, config, 'platfolio').catch(() => false);
    }
    if (showProvider) {
      locals.teamseedPasswordReset = passwordReset.href;
      locals.signInBrokerLabels = signInBrokerLabels;
    }
    const sharedPages = sharedCooperativePages(locals);
    if (path === sitePath('workspace') || path.startsWith(sitePath('workspace') + '/')) {
      const entry = await workspaceEntry(request, url);
      return { ...locals, sharedPages, workspaceAccount: entry.account, sessionPath: apiEndpoint('getSession') };
    }
    return { ...locals, sharedPages };
  };
}

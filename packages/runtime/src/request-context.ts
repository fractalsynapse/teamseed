import type { Context } from 'cordis';
import { workspacePageContext } from '@fractalsynapse/treeseed/web/workspace-entry';
import { sharedCooperativePages } from '../../ui/src/site/shared-pages.ts';
import { workspaceEntry } from '../../ui/src/site/workspace-entry.ts';
import { apiEndpoint } from '../../ui/src/site/api-client.ts';
import { mcpPath } from './product-catalog.ts';
import { sitePath } from '../../ui/src/site/routes.ts';
import { brokerAvailable } from '../../access/src/identity-connections.ts';
import { participantName } from '../../access/src/local-accounts.ts';
import { visualReferenceTime } from './visual-reference-time.ts';
import type { LocalConfig } from './local-config.ts';
import { readPublicProfile, type PublicWorkspaceProfile } from './installation.ts';

export type WebLocals = { mcpEndpoint: string; platfolioSignIn?: boolean; teamseedPasswordReset?: string;
  signInBrokerLabels?: ReadonlyMap<string, string>;
  referenceTime?: Date;
  participantLabel?: typeof participantName;
  publicProfile: PublicWorkspaceProfile; retainedWorkspaceLayout: boolean; wordmarkTreatment?: { brightness: number; contrast: number } };
export function teamSeedPageContext(ctx: Context, config: LocalConfig) {
  const { retainedWorkspaceLayout } = ctx.teamseedInstallation;
  return workspacePageContext({
    origin: config.origin, issuer: config.issuer, clientId: 'teamseed-web', mcpPath,
    signInPath: sitePath('sign-in'), recoveryPath: sitePath('account-recovery'), workspacePath: sitePath('workspace'),
    sessionPath: apiEndpoint('getSession'), brokerLabels: new Map(Object.entries(config.brokers).map(([key, { label }]) => [key, label])),
  }, {
    async before(path) {
      if ((path === '/' || path === '/work' || path.startsWith('/work/')) && await ctx.teamseedInstallation.setupRequired()) {
        return new Response(null, { status: 303, headers: { Location: sitePath('founding-setup'), 'Cache-Control': 'no-store' } });
      }
    },
    profile: () => readPublicProfile(ctx.publishingDataAccess, ctx.publishingDatabase, config),
    wordmarkTreatment: digest => ctx.publishingDataAccess.workspaces.brandAssets.treatment(
      ctx.publishingDatabase, ctx.teamseedInstallation.workspaceId, 'wordmark', digest),
    workspaceEntry,
    async locals(path, showProvider, passwordReset) {
      const locals: Pick<WebLocals, 'retainedWorkspaceLayout' | 'platfolioSignIn' | 'teamseedPasswordReset' | 'referenceTime' | 'participantLabel'> = {
        retainedWorkspaceLayout, referenceTime: visualReferenceTime(), participantLabel: participantName,
      };
      if (showProvider || (!retainedWorkspaceLayout && path === sitePath('membership-request'))) {
        locals.platfolioSignIn = await brokerAvailable(ctx.publishingDataAccess, ctx.publishingDatabase, config, 'platfolio').catch(() => false);
      }
      if (showProvider) locals.teamseedPasswordReset = passwordReset;
      return locals;
    },
    pages: sharedCooperativePages,
  });
}

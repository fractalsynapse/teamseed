import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { Context } from 'cordis';
import sirv from 'sirv';
import { mcpPath } from '../../../packages/contracts/src/approved.ts';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import { brokerAvailable } from '../../../packages/access/src/identity-connections.ts';
import type { LocalConfig } from '../../../packages/runtime/src/local-config.ts';
import { readPublicProfile, type PublicWorkspaceProfile } from '../../../packages/runtime/src/installation.ts';

type NodeHandler = (request: IncomingMessage, response: ServerResponse) => void | Promise<void>;
export type WebLocals = { mcpEndpoint: string; platfolioSignIn?: boolean; teamseedPasswordReset?: string;
  publicProfile: PublicWorkspaceProfile; fractalSynapseCompatibility: boolean; corporateSiteOrigin?: string };
type AstroHandler = (request: IncomingMessage, response: ServerResponse, next?: undefined, locals?: WebLocals) => Promise<void>;

declare module 'cordis' {
  interface Context {
    teamseedWeb: NodeHandler;
  }
}

export const webGateway = {
  inject: ['teamseedPool', 'teamseedInstallation'],
  async apply(ctx: Context, config: LocalConfig) {
    const dist = new URL('../../../dist/', import.meta.url);
    const { handler }: { handler: AstroHandler } = await import(new URL('server/entry.mjs', dist).href);
    const assets = sirv(fileURLToPath(new URL('client/', dist)));
    const mcpEndpoint = new URL(mcpPath, config.origin).href;
    const passwordReset = new URL(`${config.issuer.pathname}/login-actions/reset-credentials`, config.issuer);
    passwordReset.searchParams.set('client_id', 'teamseed-web');

    const { fractalSynapseCompatibility } = ctx.teamseedInstallation;
    async function render(request: IncomingMessage, response: ServerResponse) {
      const path = new URL(request.url ?? '/', config.origin).pathname;
      if ((path === '/' || path === '/work' || path.startsWith('/work/')) && await ctx.teamseedInstallation.setupRequired()) {
        response.writeHead(303, { Location: sitePath('founding-setup'), 'Cache-Control': 'no-store' }).end();
        return;
      }
      const showProvider = path === sitePath('sign-in') || path === sitePath('account-recovery');
      const publicProfile = await readPublicProfile(ctx.teamseedPool, config);
      const corporateSiteOrigin = fractalSynapseCompatibility && publicProfile.publicReaderMode === 'external'
        ? publicProfile.publicRecordOrigin : undefined;
      const locals: WebLocals = { mcpEndpoint, publicProfile, fractalSynapseCompatibility, corporateSiteOrigin };
      if (showProvider || (!fractalSynapseCompatibility && path === sitePath('membership-request'))) {
        locals.platfolioSignIn = await brokerAvailable(ctx.teamseedPool, config).catch(() => false);
      }
      if (showProvider) locals.teamseedPasswordReset = passwordReset.href;
      await handler(request, response, undefined, locals);
    }

    ctx.provide('teamseedWeb', (request, response) => {
      assets(request, response, () => {
        void render(request, response).catch(() => {
          if (response.headersSent) return response.destroy();
          response.writeHead(503, { 'Cache-Control': 'no-store' }).end('The page is unavailable.');
        });
      });
    });
  },
};

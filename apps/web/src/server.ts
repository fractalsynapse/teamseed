import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { Context } from 'cordis';
import sirv from 'sirv';
import { mcpPath } from '../../../packages/contracts/src/approved.ts';
import { sitePath } from '../../../packages/contracts/src/site.ts';
import { brokerAvailable } from '../../../packages/access/src/identity-connections.ts';
import type { LocalConfig } from '../../../packages/runtime/src/local-config.ts';

type NodeHandler = (request: IncomingMessage, response: ServerResponse) => void | Promise<void>;
export type WebLocals = { mcpEndpoint: string; platfolioSignIn?: boolean; teamseedPasswordReset?: string };
type AstroHandler = (request: IncomingMessage, response: ServerResponse, next?: undefined, locals?: WebLocals) => Promise<void>;

declare module 'cordis' {
  interface Context {
    teamseedWeb: NodeHandler;
  }
}

export const webGateway = {
  inject: ['teamseedPool'],
  async apply(ctx: Context, config: LocalConfig) {
    const dist = new URL('../../../dist/', import.meta.url);
    const { handler }: { handler: AstroHandler } = await import(new URL('server/entry.mjs', dist).href);
    const assets = sirv(fileURLToPath(new URL('client/', dist)));
    const mcpEndpoint = new URL(mcpPath, config.origin).href;
    const passwordReset = new URL(`${config.issuer.pathname}/login-actions/reset-credentials`, config.issuer);
    passwordReset.searchParams.set('client_id', 'teamseed-web');

    ctx.provide('teamseedWeb', async (request, response) => {
      const path = new URL(request.url ?? '/', config.origin).pathname;
      const showProvider = path === sitePath('sign-in') || path === sitePath('account-recovery');
      const locals: WebLocals = { mcpEndpoint };
      if (showProvider) {
        locals.platfolioSignIn = await brokerAvailable(ctx.teamseedPool, config).catch(() => false);
        locals.teamseedPasswordReset = passwordReset.href;
      }
      assets(request, response, () => {
        Promise.resolve(handler(request, response, undefined, locals)).catch(() => {
          if (response.headersSent) return response.destroy();
          response.writeHead(500).end('The page is unavailable.');
        });
      });
    });
  },
};

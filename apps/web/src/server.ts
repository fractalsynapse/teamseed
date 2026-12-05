import type { IncomingMessage, ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import type { Context } from 'cordis';
import sirv from 'sirv';

type NodeHandler = (request: IncomingMessage, response: ServerResponse) => void | Promise<void>;

declare module 'cordis' {
  interface Context {
    teamseedWeb: NodeHandler;
  }
}

export const webGateway = {
  async apply(ctx: Context) {
    const dist = new URL('../../../dist/', import.meta.url);
    const { handler }: { handler: NodeHandler } = await import(new URL('server/entry.mjs', dist).href);
    const assets = sirv(fileURLToPath(new URL('client/', dist)));

    ctx.provide('teamseedWeb', (request, response) => {
      assets(request, response, () => {
        Promise.resolve(handler(request, response)).catch(() => {
          if (response.headersSent) return response.destroy();
          response.writeHead(500).end('The page is unavailable.');
        });
      });
    });
  },
};

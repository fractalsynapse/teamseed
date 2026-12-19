import type { Context } from 'cordis';
import type {} from '@fractalsynapse/treeseed/runtime';
import type { TransportPolicy } from '@fractalsynapse/treeseed/sdk';
import { teamSeedOperationPolicy } from './operations.ts';
import type { Principal } from '../../access/src/principal.ts';
import { RequestProblem } from '@fractalsynapse/treeseed/transport';
import type { MiddlewareHandler } from 'hono';
import { setCookie } from 'hono/cookie';
import { readBrowserCookie } from '../../access/src/browser-intents.ts';
import { sessionCookie } from '../../access/src/browser-sessions.ts';
import { mcpPath } from './product-catalog.ts';
import { canDiscoverFoundingDraft } from '../../founding/src/draft-handoff.ts';
import type { LocalConfig } from '../../runtime/src/local-config.ts';
import { ExpiredRecord, OperationProblem, unavailableRecord } from '../../runtime/src/problem.ts';

const apiPrefix = '/api/v1';
const discoveryPath = '/.well-known/oauth-protected-resource/mcp';

const noStoreRecords: MiddlewareHandler = async (context, next) => {
  await next();
  if (!context.res.headers.has('Cache-Control')) context.header('Cache-Control', 'no-store');
};

const privateAccountRecords: MiddlewareHandler = async (context, next) => {
  context.header('Cache-Control', 'private, no-store');
  await next();
};

export function teamSeedTransport(ctx: Context, config: LocalConfig): TransportPolicy<Principal> {
  const discovery = new URL(discoveryPath, config.origin).href;
  const foundingOperations = new Set(ctx.treeseedProfile.operations
    .filter(({ owner }) => owner === 'teamseed-founding').map(({ id }) => id));
  return {
    origin: config.origin, host: config.host, port: config.port,
    operations: teamSeedOperationPolicy(),
    protectedResource: { path: discoveryPath, issuer: config.issuer },
    http: {
      prefix: apiPrefix,
      notFound: unavailableRecord().toJSON(),
      xmlError: 'Choose a Teamseed XML file.',
      middleware: [
        { path: '/public/workspace', async handle(context, next) {
          await noStoreRecords(context, next);
          if (context.req.header('Origin') === config.issuer.origin) {
            context.header('Access-Control-Allow-Origin', config.issuer.origin);
          }
          context.header('Vary', 'Origin', { append: true });
        } },
        { path: '/public/workspace/brand/*', handle: noStoreRecords },
        { path: '/admin/organization', handle: noStoreRecords },
        { path: '/admin/organization/*', handle: noStoreRecords },
        { path: '/voting-policy/caretaker', handle: noStoreRecords },
        { path: '/voting-policy/caretaker/*', handle: noStoreRecords },
        { path: '/account/sign-in-details', handle: privateAccountRecords },
        { path: '/account/sign-in-details/reauthenticate', handle: privateAccountRecords },
        { path: '/account/sign-in-changes', handle: privateAccountRecords },
        { path: '/account/sign-in-changes/*', handle: privateAccountRecords },
        { path: '/public/knowledge-export', handle: noStoreRecords },
        { path: '/public/knowledge-export/preview', handle: noStoreRecords },
        { path: '/public/knowledge-xml/*', handle: noStoreRecords },
        { path: '/knowledge-xml/*', handle: noStoreRecords },
        { path: '/public/records', handle: noStoreRecords },
        { path: '/public/records/*', handle: noStoreRecords },
        { path: '/publications/*', handle: noStoreRecords },
        { path: '/publications', handle: noStoreRecords },
        { path: '/publication-previews/*', handle: noStoreRecords },
        { path: '/publication-previews', handle: noStoreRecords },
      ],
      problem(error) {
        if (error instanceof RequestProblem) error = new OperationProblem(error.status, error.code, error.message);
        if (!(error instanceof OperationProblem)) return;
        const headers = error.status === 401 ? { 'WWW-Authenticate': 'Bearer', ...error.headers } : error.headers;
        return { status: error.status, body: error instanceof ExpiredRecord ? error.recovery : error.toJSON(), headers };
      },
      async actor(c, id, path) {
        const founding = foundingOperations.has(id);
        if (founding) c.header('Cache-Control', 'private, no-store');
        if (!founding && id !== 'createContinuation' && id !== 'getPublicWorkspaceProfile' && id !== 'getPublicBrandAsset' && await ctx.teamseedInstallation.setupRequired()) {
          throw new OperationProblem(503, 'unavailable', 'This capability is unavailable.');
        }
        const principal = await ctx.teamseedPrincipals.api(c.req.raw, id === 'getVoteReceipt' ? { ballotId: path.ballotId, receiptId: path.receiptId } : undefined);
        if (id === 'recordBylawAmendmentCommencement' && principal?.kind === 'human' && c.req.header('Origin') !== config.origin.origin) {
          throw new OperationProblem(403, 'not_authorized', 'This action requires the Teamseed browser origin.');
        }
        return principal;
      },
      input(c, id, input) {
        input.browserCookie = readBrowserCookie(c.req.raw.headers.get('cookie'));
        if (foundingOperations.has(id)) {
          input.browserRequest = c.req.raw;
          input.setBrowserSession = (value, expires) => setCookie(c, sessionCookie, value, {
            path: '/', expires, httpOnly: true, sameSite: 'Lax', secure: config.origin.protocol === 'https:',
          });
        }
      },
    },
    mcp: {
      path: mcpPath,
      origin: config.origin,
      name: 'teamseed',
      version: '0.1.0',
      discover: (principal, capability) => principal?.capabilities.includes(capability) === true,
      problem: error => error instanceof OperationProblem ? error.toJSON() : undefined,
      async actor(request) {
        const setupRequired = await ctx.teamseedInstallation.setupRequired();
        const principal = await ctx.teamseedPrincipals.mcp(request);
        if (setupRequired && (!principal?.foundingCredential || !await canDiscoverFoundingDraft(ctx.publishingDatabase, principal))) {
          return new Response(null, { status: 503 });
        }
        if (!setupRequired && principal?.foundingCredential) return new Response(null, { status: 404 });
        return principal ?? new Response(null, { status: 401, headers: { 'WWW-Authenticate': `Bearer resource_metadata="${discovery}"` } });
      },
    },
  };
}

import type { Context } from 'cordis';
import { Hono, type MiddlewareHandler } from 'hono';
import { setCookie } from 'hono/cookie';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { readBrowserCookie } from '../../../packages/access/src/browser-intents.ts';
import { sessionCookie } from '../../../packages/access/src/browser-sessions.ts';
import type { ContractMethod } from '../../../packages/contracts/src/method.ts';
import { foundingOperations } from '../../../packages/founding/src/plugin.ts';
import type { LocalConfig } from '../../../packages/runtime/src/local-config.ts';
import type { OperationInput } from '../../../packages/runtime/src/operations.ts';
import { ExpiredRecord, OperationProblem, unavailableRecord } from '../../../packages/runtime/src/problem.ts';

export const apiPrefix = '/api/v1';

const noStoreRecords: MiddlewareHandler = async (context, next) => {
  await next();
  if (!context.res.headers.has('Cache-Control')) context.header('Cache-Control', 'no-store');
};

const privateAccountRecords: MiddlewareHandler = async (context, next) => {
  context.header('Cache-Control', 'private, no-store');
  await next();
};

async function readJson(request: Request): Promise<unknown> {
  const mediaType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    throw new OperationProblem(400, 'invalid_request', 'The request content type must be application/json.');
  }
  try { return await request.json(); }
  catch { throw new OperationProblem(400, 'invalid_request', 'The request body must be JSON.'); }
}

async function readPng(request: Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'image/png') {
    throw new OperationProblem(415, 'invalid_request', 'Choose a PNG image.');
  }
  const reader = request.body?.getReader();
  if (!reader) throw new OperationProblem(422, 'invalid_input', 'Choose a PNG image.');
  let length = 0;
  const chunks: Uint8Array[] = [];
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return Buffer.concat(chunks, length);
      length += value.byteLength;
      if (length > 1_048_576) {
        void reader.cancel().catch(() => {});
        throw new OperationProblem(413, 'invalid_input', 'Choose a PNG up to 1 MiB.');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

const decimal = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;

function decode(request: Request, path: Record<string, string>, method: ContractMethod): OperationInput & { readBody?: () => Promise<unknown> } {
  const parameters = new URL(request.url).searchParams;
  const query = Object.fromEntries(Array.from(new Set(parameters.keys()), (name) => {
    const values = parameters.getAll(name);
    const kind = method.queryTypes.get(name);
    const input = values.length > 1 || kind === 'array' ? values : values[0];
    if (kind === 'boolean' && (input === 'true' || input === 'false')) return [name, input === 'true'];
    const numeric = (kind === 'integer' || kind === 'number') && typeof input === 'string' && decimal.test(input);
    return [name, numeric ? Number(input) : input];
  }));
  const header: Record<string, string | number> = {};
  for (const parameter of method.parameters) {
    if (parameter.in !== 'header') continue;
    const value = request.headers.get(parameter.name);
    if (value === null) continue;
    const kind = method.headerTypes.get(parameter.name);
    header[parameter.name] = (kind === 'integer' || kind === 'number') && decimal.test(value) ? Number(value) : value;
  }

  const xmlBody = () => {
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/xml') {
      throw new OperationProblem(400, 'invalid_request', 'Choose a Teamseed XML file.');
    }
    return request.body ?? undefined;
  };
  const readBody = method.xmlBody ? async () => xmlBody() : method.pngBody ? () => readPng(request)
    : request.body && method.validateBody ? () => readJson(request) : undefined;
  return { path, query, header, readBody,
    browserCookie: readBrowserCookie(request.headers.get('cookie')),
    browserOrigin: request.headers.get('origin') ?? undefined };
}

export const apiGateway = {
  inject: ['teamseedMounts', 'teamseedOperations', 'teamseedPrincipals', 'teamseedInstallation'],
  apply(ctx: Context, config: LocalConfig) {
    const app = new Hono().basePath(apiPrefix);
    app.use('/public/workspace', async (context, next) => {
      await noStoreRecords(context, next);
      if (context.req.header('Origin') === config.issuer.origin) {
        context.header('Access-Control-Allow-Origin', config.issuer.origin);
      }
      context.header('Vary', 'Origin', { append: true });
    });
    app.use('/public/workspace/brand/*', noStoreRecords);
    app.use('/admin/organization', noStoreRecords);
    app.use('/admin/organization/*', noStoreRecords);
    app.use('/voting-policy/caretaker', noStoreRecords);
    app.use('/voting-policy/caretaker/*', noStoreRecords);
    app.use('/account/sign-in-details', privateAccountRecords);
    app.use('/account/sign-in-details/reauthenticate', privateAccountRecords);
    app.use('/account/sign-in-changes', privateAccountRecords);
    app.use('/account/sign-in-changes/*', privateAccountRecords);
    app.use('/public/knowledge-export', noStoreRecords);
    app.use('/public/knowledge-export/preview', noStoreRecords);
    app.use('/public/knowledge-xml/*', noStoreRecords);
    app.use('/knowledge-xml/*', noStoreRecords);
    app.use('/public/records', noStoreRecords);
    app.use('/public/records/*', noStoreRecords);
    app.use('/publications/*', noStoreRecords);
    app.use('/publications', noStoreRecords);
    app.use('/publication-previews/*', noStoreRecords);
    app.use('/publication-previews', noStoreRecords);
    app.notFound((c) => c.json(unavailableRecord().toJSON(), 404));
    app.onError((error, c) => {
      if (error instanceof OperationProblem) {
        const headers = error.status === 401 ? { 'WWW-Authenticate': 'Bearer', ...error.headers } : error.headers;
        return c.json(error instanceof ExpiredRecord ? error.recovery : error.toJSON(), error.status as ContentfulStatusCode, headers);
      }
      console.error('The Teamseed API request failed.', error);
      return c.json({ code: 'unavailable', message: 'This capability is unavailable.' }, 503);
    });

    for (const [id, { method }] of ctx.teamseedOperations.entries()) {
      app.on(method.method, method.path.replace(/\{([^}]+)\}/g, ':$1'), async (c) => {
        const founding = foundingOperations.has(id);
        if (founding) c.header('Cache-Control', 'private, no-store');
        if (!founding && id !== 'createContinuation' && id !== 'getPublicWorkspaceProfile' && id !== 'getPublicBrandAsset' && await ctx.teamseedInstallation.setupRequired()) {
          throw new OperationProblem(503, 'unavailable', 'This capability is unavailable.');
        }
        const path: Record<string, string> = c.req.param();
        const principal = await ctx.teamseedPrincipals.api(c.req.raw, id === 'getVoteReceipt' ? { ballotId: path.ballotId, receiptId: path.receiptId } : undefined);
        if (id === 'recordBylawAmendmentCommencement' && principal?.kind === 'human' && c.req.header('Origin') !== config.origin.origin) {
          throw new OperationProblem(403, 'not_authorized', 'This action requires the Teamseed browser origin.');
        }
        const input = decode(c.req.raw, path, method);
        if (founding) {
          input.browserRequest = c.req.raw;
          input.setBrowserSession = (value, expires) => setCookie(c, sessionCookie, value, {
            path: '/', expires, httpOnly: true, sameSite: 'Lax', secure: config.origin.protocol === 'https:',
          });
        }
        const { result, status } = await ctx.teamseedOperations.invoke(id, input, principal, 'api');
        if (result instanceof Response) {
          for (const [name, value] of Object.entries(method.responseHeaders)) result.headers.set(name, value);
          return result;
        }
        if (status === 204) return c.body(null, 204, method.responseHeaders);
        return c.json(result, status as ContentfulStatusCode, method.responseHeaders);
      });
    }
    ctx.effect(() => ctx.teamseedMounts.register(apiPrefix, app.fetch));
  },
};

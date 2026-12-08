import type { Context } from 'cordis';
import { Hono, type MiddlewareHandler } from 'hono';
import { readBrowserCookie } from '../../../packages/access/src/browser-intents.ts';
import type { ContractMethod } from '../../../packages/contracts/src/method.ts';
import type { OperationInput } from '../../../packages/runtime/src/operations.ts';
import { ExpiredRecord, OperationProblem, unavailableRecord } from '../../../packages/runtime/src/problem.ts';

export const apiPrefix = '/api/v1';

const noStoreRecords: MiddlewareHandler = async (context, next) => {
  await next();
  if (!context.res.headers.has('Cache-Control')) context.header('Cache-Control', 'no-store');
};

async function readJson(request: Request): Promise<unknown> {
  const mediaType = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (mediaType !== 'application/json') {
    throw new OperationProblem(400, 'invalid_request', 'The request content type must be application/json.');
  }
  try { return await request.json(); }
  catch { throw new OperationProblem(400, 'invalid_request', 'The request body must be JSON.'); }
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
  const header: Record<string, string> = {};
  for (const parameter of method.parameters) {
    if (parameter.in !== 'header') continue;
    const value = request.headers.get(parameter.name);
    if (value !== null) header[parameter.name] = value;
  }

  return { path, query, header, readBody: request.body && method.validateBody ? () => readJson(request) : undefined,
    browserCookie: readBrowserCookie(request.headers.get('cookie')),
    browserOrigin: request.headers.get('origin') ?? undefined };
}

export const apiGateway = {
  inject: ['teamseedMounts', 'teamseedOperations', 'teamseedPrincipals'],
  apply(ctx: Context) {
    const app = new Hono().basePath(apiPrefix);
    app.use('/public/workspace', noStoreRecords);
    app.use('/admin/organization', noStoreRecords);
    app.use('/public/knowledge-export', noStoreRecords);
    app.use('/public/knowledge-export/preview', noStoreRecords);
    app.use('/public/records', noStoreRecords);
    app.use('/public/records/*', noStoreRecords);
    app.use('/publications/*', noStoreRecords);
    app.use('/publications', noStoreRecords);
    app.use('/publication-previews/*', noStoreRecords);
    app.use('/publication-previews', noStoreRecords);
    app.notFound((c) => c.json(unavailableRecord().toJSON(), 404));
    app.onError((error) => {
      if (error instanceof OperationProblem) {
        const headers = error.status === 401 ? { 'WWW-Authenticate': 'Bearer', ...error.headers } : error.headers;
        return Response.json(error instanceof ExpiredRecord ? error.recovery : error.toJSON(), { status: error.status, headers });
      }
      console.error('The Teamseed API request failed.', error);
      return Response.json({ code: 'unavailable', message: 'This capability is unavailable.' }, { status: 503 });
    });

    for (const [id, { method }] of ctx.teamseedOperations.entries()) {
      app.on(method.method, method.path.replace(/\{([^}]+)\}/g, ':$1'), async (c) => {
        const principal = await ctx.teamseedPrincipals.api(c.req.raw);
        const input = decode(c.req.raw, c.req.param(), method);
        const { result, status } = await ctx.teamseedOperations.invoke(id, input, principal, 'api');
        if (result instanceof Response) {
          for (const [name, value] of Object.entries(method.responseHeaders)) result.headers.set(name, value);
          return result;
        }
        const init = { status, headers: method.responseHeaders };
        return status === 204 ? new Response(null, init) : Response.json(result, init);
      });
    }
    ctx.effect(() => ctx.teamseedMounts.register(apiPrefix, app.fetch));
  },
};

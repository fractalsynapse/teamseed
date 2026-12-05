import type { Context } from 'cordis';
import { Hono, type MiddlewareHandler } from 'hono';
import { readBrowserCookie } from '../../../packages/access/src/browser-intents.ts';
import type { ContractMethod } from '../../../packages/contracts/src/method.ts';
import type { OperationInput } from '../../../packages/runtime/src/operations.ts';
import { OperationProblem, unavailableRecord } from '../../../packages/runtime/src/problem.ts';

export const apiPrefix = '/api/v1';

const noStoreRecords: MiddlewareHandler = async (context, next) => {
  await next();
  context.header('Cache-Control', 'no-store');
};

async function decode(request: Request, path: Record<string, string>, method: ContractMethod): Promise<OperationInput> {
  const parameters = new URL(request.url).searchParams;
  const query = Object.fromEntries(Array.from(new Set(parameters.keys()), (name) => {
    const values = parameters.getAll(name);
    const schema = method.parameters.find((entry) => entry.in === 'query' && entry.name === name)?.schema;
    const kind = typeof schema === 'object' && schema !== null ? schema.type : undefined;
    const input = values.length > 1 || kind === 'array' ? values : values[0];
    return [name, typeof input === 'string' && ['integer', 'number'].includes(String(kind)) && input !== '' ? Number(input) : input];
  }));
  const header: Record<string, string> = {};
  for (const parameter of method.parameters) {
    if (parameter.in !== 'header') continue;
    const value = request.headers.get(parameter.name);
    if (value !== null) header[parameter.name] = value;
  }

  let body: unknown;
  if (request.body && method.validateBody) {
    try { body = await request.json(); }
    catch { throw new OperationProblem(400, 'invalid_request', 'The request body must be JSON.'); }
  }
  return { path, query, header, body, browserCookie: readBrowserCookie(request.headers.get('cookie')),
    browserOrigin: request.headers.get('origin') ?? undefined };
}

export const apiGateway = {
  inject: ['teamseedMounts', 'teamseedOperations', 'teamseedPrincipals'],
  apply(ctx: Context) {
    const app = new Hono().basePath(apiPrefix);
    app.use('/public/knowledge-export', noStoreRecords);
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
        return Response.json(error.toJSON(), { status: error.status, headers });
      }
      console.error('The Teamseed API request failed.', error);
      return Response.json({ code: 'unavailable', message: 'This capability is unavailable.' }, { status: 503 });
    });

    for (const [id, { method }] of ctx.teamseedOperations.entries()) {
      app.on(method.method, method.path.replace(/\{([^}]+)\}/g, ':$1'), async (c) => {
        const principal = await ctx.teamseedPrincipals.api(c.req.raw);
        const input = await decode(c.req.raw, c.req.param(), method);
        const { result, status } = await ctx.teamseedOperations.invoke(id, input, principal);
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

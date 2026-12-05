import { createServer } from 'node:http';
import { once } from 'node:events';
import { getRequestListener } from '@hono/node-server';
import { Context } from 'cordis';
import { apiGateway, apiPrefix } from '../apps/api/src/gateway.ts';
import { discoveryPath, mcpGateway, mcpPath } from '../apps/mcp/src/gateway.ts';
import { webGateway } from '../apps/web/src/server.ts';
import { createLocalIdentity, type LocalIdentity } from '../packages/access/src/local-identity.ts';
import { readLocalConfig, type LocalConfig } from '../packages/runtime/src/local-config.ts';
import { createMounts, requireServices, type GatewayMounts } from '../packages/runtime/src/mounts.ts';
import { createPool } from '../packages/runtime/src/postgres.ts';

declare module 'cordis' {
  interface Context {
    teamseedIdentity: LocalIdentity;
    teamseedMounts: GatewayMounts;
  }
}

const localServices = {
  async apply(ctx: Context, config: LocalConfig) {
    const identity = createLocalIdentity(config);
    const mounts = createMounts();
    const pool = createPool();
    ctx.effect(() => () => pool.end());

    async function checkDependencies() {
      const [, { rowCount }] = await Promise.all([
        identity.checkDiscovery(),
        pool.query('SELECT 1 FROM local_fixture_manifests LIMIT 1'),
      ]);
      if (rowCount !== 1) throw new Error('The local fixture manifest is missing.');
    }

    await checkDependencies();
    ctx.provide('teamseedIdentity', identity);
    ctx.provide('teamseedMounts', mounts);
    ctx.effect(() => mounts.register('/readyz', async (request) => {
      if (new URL(request.url).pathname !== '/readyz') return new Response(null, { status: 404 });
      try {
        await checkDependencies();
        return Response.json({ status: 'ready' });
      } catch {
        return Response.json({ status: 'unavailable' }, { status: 503 });
      }
    }));
  },
};

const config = readLocalConfig();
const root = new Context();

try {
  await root.use(localServices, config);
  for (const gateway of [apiGateway, mcpGateway]) {
    requireServices(root, gateway.inject);
    await root.use(gateway, config);
  }
  await root.use(webGateway);

  const mounts = root.teamseedMounts;
  const render = root.teamseedWeb;
  for (const path of ['/readyz', apiPrefix, mcpPath, discoveryPath]) {
    if (!mounts.match(path)) throw new Error(`Required Teamseed gateway ${path} is missing.`);
  }
  if (!render) throw new Error('Required Teamseed web gateway is missing.');

  const dispatch = getRequestListener((request) => {
    return mounts.match(new URL(request.url).pathname)?.(request) ?? new Response(null, { status: 404 });
  }, { overrideGlobalObjects: false });

  const server = createServer((req, res) => {
    const pathname = new URL(req.url ?? '/', config.origin).pathname;
    if (mounts.match(pathname)) void dispatch(req, res);
    else void render(req, res);
  });
  server.listen(config.port, config.host);
  await once(server, 'listening');
  console.log(`Teamseed is ready at ${config.origin.origin}.`);

  const stopped = once(server, 'close');
  const stop = () => server.close();
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  try {
    await stopped;
  } finally {
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  }
} finally {
  await root.fiber.dispose();
}
